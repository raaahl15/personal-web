"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getAccounts, getDebts, getInvestHoldings, getUsdRate, getValuations } from "@/lib/data/money";
import { authedClient, dbError, firstError, optionalDate, optionalText, type ActionResult } from "@/lib/lifeos/action-utils";
import { todayWib } from "@/lib/lifeos/dates";
import { computeNetWorth, parseAmount, type Currency } from "@/lib/lifeos/money";

// Money Fase 5c (K-42): aset non-kas, piutang/utang, target, target kekayaan, snapshot bulanan.

const MAX_AMOUNT = 1e15;
const uuid = z.uuid();
const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");
const amountFrom = (fd: FormData, key: string, currency: Currency) => {
  const v = parseAmount(str(fd, key), currency);
  return v == null || v < 0 || v > MAX_AMOUNT ? null : v;
};

// ---------------------------------------------------------------------------
// Aset non-kas
// ---------------------------------------------------------------------------

const valuationSchema = z.object({
  name: z.string().trim().min(1, "Nama aset wajib diisi.").max(80, "Nama maksimal 80 karakter."),
  class: z.enum(["gold", "mutual_fund", "bond", "stock", "crypto", "pension", "property", "other"]),
  currency: z.enum(["IDR", "USD"]),
  liquid: z.boolean(),
  note: optionalText(300),
});

const valuationFromForm = (fd: FormData) => ({
  name: str(fd, "name"),
  class: str(fd, "class") || "other",
  currency: str(fd, "currency") || "IDR",
  liquid: fd.get("liquid") === "on",
  note: fd.get("note") ?? undefined,
});

/** Tambah (id null) atau perbarui nilai aset — tanggal penilaian = hari ini. */
export async function saveValuation(id: string | null, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (id && !uuid.safeParse(id).success) return { error: "Aset tidak ditemukan." };
  const parsed = valuationSchema.safeParse(valuationFromForm(fd));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const value = amountFrom(fd, "value", parsed.data.currency);
  if (value == null) return { error: "Isi nilai aset saat ini." };
  const row = { ...parsed.data, note: parsed.data.note ?? null, value, valued_on: todayWib() };
  const { supabase } = await authedClient();
  const { error } = id ? await supabase.from("valuations").update(row).eq("id", id) : await supabase.from("valuations").insert(row);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function setValuationArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Aset tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("valuations").update({ archived: !!archived }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function deleteValuation(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Aset tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("valuations").delete().eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Piutang & utang
// ---------------------------------------------------------------------------

const debtSchema = z.object({
  direction: z.enum(["receivable", "payable"]),
  person: z.string().trim().min(1, "Isi nama orang / pihaknya.").max(80, "Nama maksimal 80 karakter."),
  currency: z.enum(["IDR", "USD"]),
  due_on: optionalDate,
  note: optionalText(300),
});

export async function createDebt(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = debtSchema.safeParse({
    direction: str(fd, "direction") || "receivable",
    person: str(fd, "person"),
    currency: str(fd, "currency") || "IDR",
    due_on: str(fd, "due_on"),
    note: fd.get("note") ?? undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const amount = amountFrom(fd, "amount", parsed.data.currency);
  if (!amount) return { error: "Isi jumlahnya." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("debts").insert({ ...parsed.data, due_on: parsed.data.due_on ?? null, note: parsed.data.note ?? null, amount });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function setDebtSettled(id: string, settled: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Data tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("debts").update({ settled_on: settled ? todayWib() : null }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function deleteDebt(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Data tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("debts").delete().eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Target
// ---------------------------------------------------------------------------

const goalSchema = z
  .object({
    name: z.string().trim().min(1, "Nama target wajib diisi.").max(80, "Nama maksimal 80 karakter."),
    kind: z.enum(["savings", "income"]),
    start_on: z.iso.date({ error: "Tanggal mulai tidak valid." }),
    deadline: optionalDate,
    account_id: z.uuid().nullable(),
    category_id: z.uuid().nullable(),
  })
  .refine((g) => (g.kind === "savings" ? g.account_id : g.category_id), { error: "Pilih rekening (tabungan) atau sumber pemasukan." })
  .refine((g) => !g.deadline || g.deadline >= g.start_on, { error: "Tenggat harus setelah tanggal mulai." });

export async function createGoal(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const kind = str(fd, "kind") || "savings";
  const parsed = goalSchema.safeParse({
    name: str(fd, "name"),
    kind,
    start_on: str(fd, "start_on") || todayWib(),
    deadline: str(fd, "deadline"),
    account_id: kind === "savings" ? str(fd, "account_id") || null : null,
    category_id: kind === "income" ? str(fd, "category_id") || null : null,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const target = amountFrom(fd, "target", "IDR");
  if (!target) return { error: "Isi nominal target." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("goals").insert({ ...parsed.data, deadline: parsed.data.deadline ?? null, target });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function setGoalArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Target tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("goals").update({ archived: !!archived }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function deleteGoal(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Target tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("goals").delete().eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Target kekayaan & snapshot
// ---------------------------------------------------------------------------

export async function saveWealthTarget(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const raw = str(fd, "wealth_target").trim();
  const target = raw === "" ? null : amountFrom(fd, "wealth_target", "IDR");
  if (raw !== "" && target == null) return { error: "Isi target dengan angka." };
  const { user, supabase } = await authedClient();
  const { error } = await supabase.from("money_settings").upsert({ user_id: user.id, wealth_target: target || null });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

/**
 * Simpan/perbarui snapshot kekayaan bulan berjalan. Nilai dihitung ulang di server (tidak percaya
 * client). Dipanggil otomatis saat halaman Kekayaan dibuka — tanpa refresh agar tidak berputar.
 */
export async function recordSnapshot(): Promise<ActionResult> {
  const { supabase } = await authedClient();
  const [accounts, valuations, debts, rate] = await Promise.all([getAccounts({ includeArchived: true }), getValuations(), getDebts(), getUsdRate()]);
  const invest = await getInvestHoldings(rate?.rate ?? null);
  const nw = computeNetWorth(accounts, valuations, debts, rate?.rate ?? null, invest);
  const { error } = await supabase.from("net_worth_snapshots").upsert(
    {
      period: `${todayWib().slice(0, 7)}-01`,
      net_idr: Math.round(nw.net),
      liquid_idr: Math.round(nw.liquid),
      nonliquid_idr: Math.round(nw.nonliquid),
      payable_idr: Math.round(nw.payable),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,period" },
  );
  if (error) return dbError(error.message);
  return { ok: true };
}
