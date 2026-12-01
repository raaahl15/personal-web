"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { authedClient, dbError, firstError, type ActionResult } from "@/lib/lifeos/action-utils";
import { addMonths, lastDayOfMonth, todayWib } from "@/lib/lifeos/dates";
import { firstDueDate, nextMonthlyDate, parseAmount, toIdr, type Currency } from "@/lib/lifeos/money";

// Money Fase 5b (K-42): rencana bulanan & transaksi berulang.

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_AMOUNT = 1e15;
const uuid = z.uuid();

/**
 * Simpan seluruh rencana bulan `month` (YYYY-MM). Field form: `amount:<categoryId>` & `account:<categoryId>`.
 * Pos dengan nominal kosong/0 dihapus dari rencana.
 */
export async function saveBudget(month: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!MONTH_RE.test(month)) return { error: "Bulan tidak valid." };
  const period = `${month}-01`;
  const { supabase } = await authedClient();
  const [{ data: cats }, { data: accs }] = await Promise.all([
    supabase.from("categories").select("id"),
    supabase.from("accounts").select("id"),
  ]);
  const catIds = new Set((cats ?? []).map((c) => c.id));
  const accIds = new Set((accs ?? []).map((a) => a.id));

  const upserts: { period: string; category_id: string; amount: number; account_id: string | null }[] = [];
  const removals: string[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("amount:") || typeof value !== "string") continue;
    const categoryId = key.slice(7);
    if (!catIds.has(categoryId)) continue;
    const amount = value.trim() === "" ? 0 : parseAmount(value, "IDR");
    if (amount == null || amount < 0 || amount > MAX_AMOUNT) return { error: "Ada nominal yang tidak valid." };
    const acc = formData.get(`account:${categoryId}`);
    const account_id = typeof acc === "string" && accIds.has(acc) ? acc : null;
    if (amount === 0) removals.push(categoryId);
    else upserts.push({ period, category_id: categoryId, amount, account_id });
  }

  if (upserts.length) {
    const { error } = await supabase.from("budget_lines").upsert(upserts, { onConflict: "user_id,period,category_id" });
    if (error) return dbError(error.message);
  }
  if (removals.length) {
    const { error } = await supabase.from("budget_lines").delete().eq("period", period).in("category_id", removals);
    if (error) return dbError(error.message);
  }
  refresh();
  return { ok: true };
}

/**
 * Salin rencana bulan sebelumnya ke `month` (hanya bila `month` masih kosong).
 * `withLeftover`: sisa pos pengeluaran bulan lalu (rencana − realisasi, bila positif) ditambahkan.
 */
export async function copyBudgetFromPrevious(month: string, withLeftover: boolean): Promise<ActionResult> {
  if (!MONTH_RE.test(month)) return { error: "Bulan tidak valid." };
  const prev = addMonths(month, -1);
  const { supabase } = await authedClient();
  const { count } = await supabase.from("budget_lines").select("id", { count: "exact", head: true }).eq("period", `${month}-01`);
  if (count) return { error: "Rencana bulan ini sudah ada — ubah langsung di tabel." };

  const { data: lines, error: e1 } = await supabase.from("budget_lines").select("category_id,amount,account_id").eq("period", `${prev}-01`);
  if (e1) return dbError(e1.message);
  if (!lines?.length) return { error: "Bulan lalu belum punya rencana. Isi tabel di bawah." };

  const leftover = new Map<string, number>();
  if (withLeftover) {
    const [{ data: cats }, { data: txns }, { data: accs }, { data: rate }] = await Promise.all([
      supabase.from("categories").select("id,kind"),
      supabase.from("transactions").select("type,account_id,category_id,amount").gte("occurred_on", `${prev}-01`).lte("occurred_on", lastDayOfMonth(prev)).eq("type", "expense"),
      supabase.from("accounts").select("id,currency"),
      supabase.from("exchange_rates").select("rate").order("rate_date", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const expenseCats = new Set((cats ?? []).filter((c) => c.kind === "expense").map((c) => c.id));
    const cur = (id: string) => ((accs ?? []).find((a) => a.id === id)?.currency ?? "IDR") as Currency;
    const spent = new Map<string, number>();
    for (const t of txns ?? []) {
      if (!t.category_id) continue;
      spent.set(t.category_id, (spent.get(t.category_id) ?? 0) + toIdr(Number(t.amount), cur(t.account_id), rate ? Number(rate.rate) : null));
    }
    for (const l of lines) {
      if (!expenseCats.has(l.category_id)) continue;
      const rest = Number(l.amount) - (spent.get(l.category_id) ?? 0);
      if (rest > 0) leftover.set(l.category_id, Math.round(rest));
    }
  }

  const { error } = await supabase.from("budget_lines").insert(
    lines.map((l) => ({
      period: `${month}-01`,
      category_id: l.category_id,
      account_id: l.account_id,
      amount: Number(l.amount) + (leftover.get(l.category_id) ?? 0),
    })),
  );
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Transaksi berulang
// ---------------------------------------------------------------------------

const recurringSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi.").max(60, "Nama maksimal 60 karakter."),
  type: z.enum(["income", "expense"]),
  account_id: z.uuid({ error: "Pilih rekening." }),
  category_id: z.uuid({ error: "Pilih kategori." }),
  day_of_month: z.coerce.number().int().min(1, "Tanggal 1–31.").max(31, "Tanggal 1–31."),
});

export async function createRecurring(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const get = (k: string) => (typeof formData.get(k) === "string" ? (formData.get(k) as string) : "");
  const parsed = recurringSchema.safeParse({
    name: get("name"),
    type: get("type") || "expense",
    account_id: get("account_id"),
    category_id: get("category_id"),
    day_of_month: get("day_of_month"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const r = parsed.data;
  const { supabase } = await authedClient();
  const [{ data: acc }, { data: cat }] = await Promise.all([
    supabase.from("accounts").select("currency").eq("id", r.account_id).maybeSingle(),
    supabase.from("categories").select("kind").eq("id", r.category_id).maybeSingle(),
  ]);
  if (!acc) return { error: "Rekening tidak ditemukan." };
  if (!cat || cat.kind !== r.type) return { error: "Kategori tidak cocok dengan jenisnya." };
  const amount = parseAmount(get("amount"), acc.currency as Currency);
  if (amount == null || amount <= 0 || amount > MAX_AMOUNT) return { error: "Isi nominal lebih dari 0." };
  const { error } = await supabase.from("recurring").insert({ ...r, amount, next_on: firstDueDate(todayWib(), r.day_of_month) });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

/** Catat transaksi dari jadwal berulang pada tanggal jatuh temponya, lalu majukan ke bulan berikutnya. */
export async function recordRecurring(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Jadwal tidak ditemukan." };
  const { supabase } = await authedClient();
  const { data: r } = await supabase
    .from("recurring")
    .select("name,type,account_id,category_id,amount,day_of_month,next_on")
    .eq("id", id)
    .maybeSingle();
  if (!r) return { error: "Jadwal tidak ditemukan." };
  const { error } = await supabase.from("transactions").insert({
    type: r.type,
    account_id: r.account_id,
    category_id: r.category_id,
    amount: r.amount,
    note: r.name,
    occurred_on: r.next_on,
  });
  if (error) return dbError(error.message);
  const { error: e2 } = await supabase.from("recurring").update({ next_on: nextMonthlyDate(r.next_on, r.day_of_month) }).eq("id", id);
  if (e2) return dbError(e2.message);
  refresh();
  return { ok: true };
}

export async function skipRecurring(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Jadwal tidak ditemukan." };
  const { supabase } = await authedClient();
  const { data: r } = await supabase.from("recurring").select("day_of_month,next_on").eq("id", id).maybeSingle();
  if (!r) return { error: "Jadwal tidak ditemukan." };
  const { error } = await supabase.from("recurring").update({ next_on: nextMonthlyDate(r.next_on, r.day_of_month) }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function deleteRecurring(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Jadwal tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("recurring").delete().eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}
