import "server-only";
import { check, db } from "@/lib/data/lifeos";
import {
  DEFAULT_SETTINGS,
  type Account,
  type BudgetLine,
  type Category,
  type MoneySettings,
  type Recurring,
  type Transaction,
} from "@/lib/lifeos/money";

/** DAL Money (Fase 5a). Sama seperti lib/data/lifeos.ts: wajib login, RLS membatasi ke pemilik. */

const num = (v: unknown) => (v == null ? 0 : Number(v));

export async function getMoneySettings(): Promise<MoneySettings> {
  const supabase = await db();
  const row = check(
    await supabase.from("money_settings").select("payday_day,target_needs,target_wants,target_savings").maybeSingle<MoneySettings>(),
  );
  return row ?? DEFAULT_SETTINGS;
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
