// Money (Fase 5a, K-42) — tipe & utilitas yang dipakai server dan client.
// Cermin tabel di supabase/migrations/0005_money.sql.

export type Currency = "IDR" | "USD";
export type AccountType = "cash" | "bank" | "ewallet" | "broker" | "deposit";
export type CategoryKind = "income" | "expense" | "savings";
export type ExpenseGroup = "needs" | "wants";
export type TxnType = "income" | "expense" | "transfer" | "adjustment";

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  initial_balance: number;
  liquid: boolean;
  is_custodial: boolean;
  archived: boolean;
  position: number;
  balance: number; // dari view account_balances
};

export type Category = {
  id: string;
  name: string;
  kind: CategoryKind;
  grp: ExpenseGroup | null;
  color: string;
  archived: boolean;
  position: number;
};

export type Transaction = {
  id: string;
  type: TxnType;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  amount: number;
  to_amount: number | null;
  note: string | null;
  occurred_on: string;
  checked: boolean;
  created_at: string;
};

export type MoneySettings = {
  payday_day: number;
  target_needs: number;
  target_wants: number;
  target_savings: number;
};

export const DEFAULT_SETTINGS: MoneySettings = { payday_day: 1, target_needs: 50, target_wants: 30, target_savings: 20 };

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  cash: "Tunai",
  bank: "Bank",
  ewallet: "E-wallet",
  broker: "Broker / exchange",
  deposit: "Deposito",
};

export const TXN_LABEL: Record<TxnType, string> = {
  expense: "Pengeluaran",
  income: "Pemasukan",
  transfer: "Transfer",
  adjustment: "Penyesuaian saldo",
};

export const GROUP_LABEL: Record<ExpenseGroup | "savings", string> = {
  needs: "Kebutuhan",
  wants: "Keinginan",
  savings: "Tabungan",
};

export const KIND_LABEL: Record<CategoryKind, string> = {
  income: "Sumber pemasukan",
  expense: "Pengeluaran",
  savings: "Pos tabungan",
};

const IDR = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

/** "Rp1.500.000" / "$1,613.59" */
export function formatMoney(amount: number, currency: Currency = "IDR"): string {
  return (currency === "USD" ? USD : IDR).format(amount).replace(/ /g, "");
}

/** Versi ringkas untuk kartu kecil: "Rp1,5 jt" */
export function formatCompact(amount: number): string {
  return `Rp${new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 }).format(amount)}`;
}

/**
 * Teks nominal → angka. IDR: semua pemisah dibuang ("25.000" → 25000).
 * USD: tanda terakhir ("." atau ",") diikuti 1–2 digit = desimal ("1.234,50" / "1,234.50" → 1234.5).
 */
export function parseAmount(raw: string, currency: Currency): number | null {
  const s = raw.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  const negative = s.startsWith("-");
  let n: number;
  if (currency === "IDR") {
    n = Number(s.replace(/\D/g, ""));
  } else {
    const m = s.replace("-", "").match(/^(.*?)[.,](\d{1,2})$/);
    n = m ? Number(`${m[1].replace(/\D/g, "") || "0"}.${m[2]}`) : Number(s.replace(/\D/g, ""));
  }
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/** Nilai dalam IDR (rate = USD→IDR; null → USD tidak bisa dikonversi). */
export const toIdr = (amount: number, currency: Currency, rate: number | null) =>
  currency === "IDR" ? amount : rate ? amount * rate : 0;

/** Tanggal gajian berikutnya (tanggal di bulan pendek dibatasi ke hari terakhir). */
export function nextPayday(today: string, day: number): { date: string; daysLeft: number } {
  const [y, m, d] = today.split("-").map(Number);
  const clamp = (yy: number, mm: number) => Math.min(day, new Date(Date.UTC(yy, mm, 0)).getUTCDate());
  let target = new Date(Date.UTC(y, m - 1, clamp(y, m)));
  if (clamp(y, m) < d) {
    const ny = m === 12 ? y + 1 : y;
    const nm = m === 12 ? 1 : m + 1;
    target = new Date(Date.UTC(ny, nm - 1, clamp(ny, nm)));
  }
  const date = target.toISOString().slice(0, 10);
  return { date, daysLeft: Math.round((target.getTime() - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) };
}

// ---------------------------------------------------------------------------
// Fase 5b — rencana bulanan, realisasi, transaksi berulang
// ---------------------------------------------------------------------------

export type BudgetLine = { category_id: string; amount: number; account_id: string | null };

export type Recurring = {
  id: string;
  name: string;
  type: "income" | "expense";
  account_id: string;
  category_id: string | null;
  amount: number;
  day_of_month: number;
  next_on: string;
  active: boolean;
};

/** Status pemakaian pos: aman < 80%, hampir 80–100%, lewat > 100%. */
export type UsageTone = "none" | "ok" | "near" | "over";
export function usageTone(actual: number, planned: number): UsageTone {
  if (planned <= 0) return actual > 0 ? "over" : "none";
  const pct = actual / planned;
  return pct > 1 ? "over" : pct >= 0.8 ? "near" : "ok";
}
export const USAGE_LABEL: Record<UsageTone, string> = { none: "", ok: "Aman", near: "Hampir habis", over: "Lewat budget" };

/**
 * Realisasi per kategori (IDR) dari transaksi: pemasukan per sumber, pengeluaran per kategori,
 * tabungan = transfer yang diberi pos tabungan.
 */
export function actualsByCategory(txns: Transaction[], currencyOf: (accountId: string) => Currency, rate: number | null) {
  const map = new Map<string, number>();
  for (const t of txns) {
    if (!t.category_id || t.type === "adjustment") continue;
    map.set(t.category_id, (map.get(t.category_id) ?? 0) + toIdr(t.amount, currencyOf(t.account_id), rate));
  }
  return map;
}

/** Tanggal berikutnya di bulan setelah `date`, pada `day` (dibatasi ke hari terakhir bulan). */
export function nextMonthlyDate(date: string, day: number): string {
  const [y, m] = date.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** Jatuh tempo pertama mulai hari ini: bulan ini bila tanggalnya belum lewat, selain itu bulan depan. */
export function firstDueDate(today: string, day: number): string {
  const [y, m, d] = today.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const thisMonth = Math.min(day, last);
  return thisMonth >= d ? `${today.slice(0, 7)}-${String(thisMonth).padStart(2, "0")}` : nextMonthlyDate(today, day);
}

/** Pengaruh transaksi terhadap saldo sebuah rekening (dalam mata uang rekening itu). */
export function effectOn(t: Transaction, accountId: string): number {
  let v = 0;
  if (t.account_id === accountId) v += t.type === "income" || t.type === "adjustment" ? t.amount : -t.amount;
  if (t.to_account_id === accountId) v += t.to_amount ?? 0;
  return v;
}
