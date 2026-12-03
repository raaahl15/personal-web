import "server-only";
import { DatabaseNotReadyError, check, db } from "@/lib/data/lifeos";
import { computePositions, investHoldings, type InvestAsset, type Trade } from "@/lib/lifeos/invest";
import {
  DEFAULT_SETTINGS,
  toIdr,
  type Account,
  type BudgetLine,
  type Category,
  type Debt,
  type Goal,
  type MoneySettings,
  type Recurring,
  type Snapshot,
  type Transaction,
  type Valuation,
} from "@/lib/lifeos/money";

/** DAL Money (Fase 5a). Sama seperti lib/data/lifeos.ts: wajib login, RLS membatasi ke pemilik. */

const num = (v: unknown) => (v == null ? 0 : Number(v));

export async function getMoneySettings(): Promise<MoneySettings> {
  const supabase = await db();
  // select("*"): kolom wealth_target baru ada setelah 0007 — jangan gagal sebelum itu.
  const row = check(await supabase.from("money_settings").select("*").maybeSingle<Record<string, unknown>>());
  if (!row) return DEFAULT_SETTINGS;
  return {
    payday_day: num(row.payday_day) || 1,
    target_needs: num(row.target_needs),
    target_wants: num(row.target_wants),
    target_savings: num(row.target_savings),
    wealth_target: row.wealth_target == null ? null : num(row.wealth_target),
  };
}

type AccountRow = Omit<Account, "balance" | "initial_balance"> & { initial_balance: string | number };

export async function getAccounts(opts: { includeArchived?: boolean } = {}): Promise<Account[]> {
  const supabase = await db();
  let q = supabase.from("accounts").select("id,name,type,currency,initial_balance,liquid,is_custodial,archived,position");
  if (!opts.includeArchived) q = q.eq("archived", false);
  const [rows, balances] = await Promise.all([
    q.order("position").order("created_at").returns<AccountRow[]>(),
    supabase.from("account_balances").select("account_id,balance").returns<{ account_id: string; balance: string | number }[]>(),
  ]);
  const byId = new Map(check(balances).map((b) => [b.account_id, num(b.balance)]));
  return check(rows).map((a) => ({ ...a, initial_balance: num(a.initial_balance), balance: byId.get(a.id) ?? num(a.initial_balance) }));
}

export async function getCategories(opts: { includeArchived?: boolean } = {}): Promise<Category[]> {
  const supabase = await db();
  let q = supabase.from("categories").select("id,name,kind,grp,color,archived,position");
  if (!opts.includeArchived) q = q.eq("archived", false);
  return check(await q.order("kind").order("grp", { nullsFirst: true }).order("position").order("name").returns<Category[]>());
}

type TxnRow = Omit<Transaction, "amount" | "to_amount"> & { amount: string | number; to_amount: string | number | null };
const TXN_COLUMNS = "id,type,account_id,to_account_id,category_id,amount,to_amount,note,occurred_on,checked,created_at";

/** Transaksi dalam rentang tanggal (inklusif), terbaru dulu. */
export async function getTransactions(filter: {
  from?: string;
  to?: string;
  accountId?: string;
  categoryId?: string;
  unchecked?: boolean;
  limit?: number;
}): Promise<Transaction[]> {
  const supabase = await db();
  let q = supabase.from("transactions").select(TXN_COLUMNS);
  if (filter.from) q = q.gte("occurred_on", filter.from);
  if (filter.to) q = q.lte("occurred_on", filter.to);
  if (filter.accountId) q = q.or(`account_id.eq.${filter.accountId},to_account_id.eq.${filter.accountId}`);
  if (filter.categoryId) q = q.eq("category_id", filter.categoryId);
  if (filter.unchecked) q = q.eq("checked", false);
  const rows = check(
    await q
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(filter.limit ?? 5000)
      .returns<TxnRow[]>(),
  );
  return rows.map((t) => ({ ...t, amount: num(t.amount), to_amount: t.to_amount == null ? null : num(t.to_amount) }));
}

/** Rencana bulan `period` (YYYY-MM-01). */
export async function getBudget(period: string): Promise<BudgetLine[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("budget_lines")
      .select("category_id,amount,account_id")
      .eq("period", period)
      .returns<(Omit<BudgetLine, "amount"> & { amount: string | number })[]>(),
  );
  return rows.map((r) => ({ ...r, amount: num(r.amount) }));
}

/** Rencana dalam rentang bulan (untuk laporan tahunan). */
export async function getBudgetRange(fromPeriod: string, toPeriod: string): Promise<(BudgetLine & { period: string })[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("budget_lines")
      .select("period,category_id,amount,account_id")
      .gte("period", fromPeriod)
      .lte("period", toPeriod)
      .returns<(Omit<BudgetLine, "amount"> & { amount: string | number; period: string })[]>(),
  );
  return rows.map((r) => ({ ...r, amount: num(r.amount) }));
}

export async function getRecurring(): Promise<Recurring[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("recurring")
      .select("id,name,type,account_id,category_id,amount,day_of_month,next_on,active")
      .order("next_on")
      .returns<(Omit<Recurring, "amount"> & { amount: string | number })[]>(),
  );
  return rows.map((r) => ({ ...r, amount: num(r.amount) }));
}

// ---------------------------------------------------------------------------
// Fase 5c — kekayaan
// ---------------------------------------------------------------------------

export async function getValuations(): Promise<Valuation[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("valuations")
      .select("id,name,class,liquid,currency,value,valued_on,note,archived")
      .order("archived")
      .order("value", { ascending: false })
      .returns<(Omit<Valuation, "value"> & { value: string | number })[]>(),
  );
  return rows.map((r) => ({ ...r, value: num(r.value) }));
}

export async function getDebts(): Promise<Debt[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("debts")
      .select("id,direction,person,amount,currency,due_on,settled_on,note")
      .order("settled_on", { nullsFirst: true })
      .order("due_on", { nullsFirst: false })
      .order("created_at", { ascending: false })
      .returns<(Omit<Debt, "amount"> & { amount: string | number })[]>(),
  );
  return rows.map((r) => ({ ...r, amount: num(r.amount) }));
}

export async function getGoals(): Promise<Goal[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("goals")
      .select("id,name,kind,target,start_on,deadline,account_id,category_id,archived")
      .order("archived")
      .order("deadline", { nullsFirst: false })
      .returns<(Omit<Goal, "target"> & { target: string | number })[]>(),
  );
  return rows.map((r) => ({ ...r, target: num(r.target) }));
}

export async function getSnapshots(limit = 24): Promise<Snapshot[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("net_worth_snapshots")
      .select("period,net_idr,liquid_idr,nonliquid_idr,payable_idr")
      .order("period", { ascending: false })
      .limit(limit)
      .returns<Record<keyof Snapshot, string | number>[]>(),
  );
  return rows
    .map((r) => ({ period: String(r.period), net_idr: num(r.net_idr), liquid_idr: num(r.liquid_idr), nonliquid_idr: num(r.nonliquid_idr), payable_idr: num(r.payable_idr) }))
    .reverse();
}

// ---------------------------------------------------------------------------
// Fase 5d — Invest
// ---------------------------------------------------------------------------

export async function getInvestAssets(): Promise<InvestAsset[]> {
  const supabase = await db();
  const rows = check(
    await supabase
      .from("invest_assets")
      .select("id,symbol,name,class,currency,mode,multiplier,last_price,price_updated_at,archived")
      .order("archived")
      .order("symbol")
      .returns<(Omit<InvestAsset, "multiplier" | "last_price"> & { multiplier: string | number; last_price: string | number | null })[]>(),
  );
  return rows.map((r) => ({ ...r, multiplier: num(r.multiplier), last_price: r.last_price == null ? null : num(r.last_price) }));
}

type TradeRow = Omit<Trade, "quantity" | "price" | "fee" | "realized_pnl"> & Record<"quantity" | "price" | "fee" | "realized_pnl", string | number>;
export const TRADE_COLUMNS = "id,account_id,asset_id,side,quantity,price,fee,traded_on,realized_pnl,note,created_at";
export const toTrade = (t: TradeRow): Trade => ({ ...t, quantity: num(t.quantity), price: num(t.price), fee: num(t.fee), realized_pnl: num(t.realized_pnl) });

/** Semua trade (posisi butuh seluruh riwayat), terbaru dulu. */
export async function getTrades(): Promise<Trade[]> {
  const supabase = await db();
  const rows = check(
    await supabase.from("trades").select(TRADE_COLUMNS).order("traded_on", { ascending: false }).order("created_at", { ascending: false }).limit(10000).returns<TradeRow[]>(),
  );
  return rows.map(toTrade);
}

/**
 * Nilai posisi Invest per kelas (IDR) untuk kekayaan bersih. Opsional: sebelum 0008 dijalankan
 * hasilnya kosong supaya Kekayaan tetap jalan.
 */
export async function getInvestHoldings(rate: number | null): Promise<{ label: string; value: number }[]> {
  try {
    const [assets, trades] = await Promise.all([getInvestAssets(), getTrades()]);
    return investHoldings(computePositions(trades, assets), (amount, currency) => toIdr(amount, currency, rate));
  } catch (e) {
    if (e instanceof DatabaseNotReadyError) return [];
    throw e;
  }
}

/** Kurs USD→IDR terbaru yang diisi manual (null bila belum ada). */
export async function getUsdRate(): Promise<{ rate: number; date: string } | null> {
  const supabase = await db();
  const row = check(
    await supabase
      .from("exchange_rates")
      .select("rate,rate_date")
      .order("rate_date", { ascending: false })
      .limit(1)
      .maybeSingle<{ rate: string | number; rate_date: string }>(),
  );
  return row ? { rate: num(row.rate), date: row.rate_date } : null;
}
