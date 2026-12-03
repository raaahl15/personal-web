"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { authedClient, dbError, firstError, optionalText, type ActionResult } from "@/lib/lifeos/action-utils";
import { todayWib } from "@/lib/lifeos/dates";
import { parseAmount, type Currency } from "@/lib/lifeos/money";

// Money — Fase 5a (K-42). Setiap action memverifikasi sesi; RLS + policy transaksi memastikan
// rekening & kategori yang dirujuk milik user yang sama.

const str = (formData: FormData, key: string) => {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
};
const uuid = z.uuid();
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid.");
const MAX_AMOUNT = 1e15;

// ---------------------------------------------------------------------------
// Transaksi
// ---------------------------------------------------------------------------

const txnSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"], { error: "Jenis transaksi tidak valid." }),
    account_id: z.uuid({ error: "Pilih rekening." }),
    to_account_id: z.uuid().nullable(),
    category_id: z.uuid().nullable(),
    occurred_on: z.iso.date({ error: "Tanggal tidak valid." }),
    note: optionalText(300),
  })
  .refine((t) => t.type !== "transfer" || (t.to_account_id && t.to_account_id !== t.account_id), {
    error: "Pilih rekening tujuan yang berbeda.",
  })
  .refine((t) => t.type === "transfer" || t.category_id, { error: "Pilih kategori." });

export async function saveTransaction(id: string | null, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (id && !uuid.safeParse(id).success) return { error: "Transaksi tidak ditemukan." };
  const type = str(formData, "type");
  const parsed = txnSchema.safeParse({
    type,
    account_id: str(formData, "account_id"),
    to_account_id: type === "transfer" ? str(formData, "to_account_id") || null : null,
    category_id: str(formData, "category_id") || null,
    occurred_on: str(formData, "occurred_on") || todayWib(),
    note: formData.get("note") ?? undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const t = parsed.data;

  const { supabase } = await authedClient();
  const ids = [t.account_id, t.to_account_id].filter(Boolean) as string[];
  const { data: accounts } = await supabase.from("accounts").select("id,currency").in("id", ids);
  const currencyOf = (accId: string) => accounts?.find((a) => a.id === accId)?.currency as Currency | undefined;
  const fromCur = currencyOf(t.account_id);
  if (!fromCur || (t.to_account_id && !currencyOf(t.to_account_id))) return { error: "Rekening tidak ditemukan." };

  const amount = parseAmount(str(formData, "amount"), fromCur);
  if (amount == null || amount <= 0 || amount > MAX_AMOUNT) return { error: "Isi nominal lebih dari 0." };

  let to_amount: number | null = null;
  if (t.type === "transfer") {
    const toCur = currencyOf(t.to_account_id!)!;
    if (toCur === fromCur) to_amount = amount;
    else {
      to_amount = parseAmount(str(formData, "to_amount"), toCur);
      if (to_amount == null || to_amount <= 0 || to_amount > MAX_AMOUNT)
        return { error: `Isi jumlah yang masuk (dalam ${toCur}) — beda mata uang.` };
    }
  }

  if (t.category_id) {
    const { data: cat } = await supabase.from("categories").select("kind").eq("id", t.category_id).maybeSingle();
    const want = t.type === "income" ? "income" : t.type === "expense" ? "expense" : "savings";
    if (!cat || cat.kind !== want) return { error: "Kategori tidak cocok dengan jenis transaksi." };
  }

  const row = {
    type: t.type,
    account_id: t.account_id,
    to_account_id: t.to_account_id,
    category_id: t.category_id,
    amount,
    to_amount,
    occurred_on: t.occurred_on,
    note: t.note ?? null,
  };
  const { error } = id
    ? await supabase.from("transactions").update(row).eq("id", id)
    : await supabase.from("transactions").insert(row);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function deleteTransaction(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Transaksi tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function setTransactionChecked(id: string, checked: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Transaksi tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("transactions").update({ checked: !!checked }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

/** Cocokkan saldo: isi saldo asli → selisihnya dicatat sebagai transaksi penyesuaian. */
export async function reconcileAccount(accountId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!uuid.safeParse(accountId).success) return { error: "Rekening tidak ditemukan." };
  const { supabase } = await authedClient();
  const { data: acc } = await supabase.from("accounts").select("currency").eq("id", accountId).maybeSingle();
  if (!acc) return { error: "Rekening tidak ditemukan." };
  const actual = parseAmount(str(formData, "actual"), acc.currency as Currency);
  if (actual == null || Math.abs(actual) > MAX_AMOUNT) return { error: "Isi saldo asli dengan benar." };
  const { data: bal } = await supabase.from("account_balances").select("balance").eq("account_id", accountId).maybeSingle();
  const diff = Math.round((actual - Number(bal?.balance ?? 0)) * 100) / 100;
  if (diff === 0) return { ok: true };
  const { error } = await supabase.from("transactions").insert({
    type: "adjustment",
    account_id: accountId,
    amount: diff,
    note: "Cocokkan saldo",
    occurred_on: todayWib(),
    checked: true,
  });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Rekening
// ---------------------------------------------------------------------------

const accountSchema = z.object({
  name: z.string().trim().min(1, "Nama rekening wajib diisi.").max(60, "Nama maksimal 60 karakter."),
  type: z.enum(["cash", "bank", "ewallet", "broker", "deposit"]),
  currency: z.enum(["IDR", "USD"]),
  liquid: z.boolean(),
  is_custodial: z.boolean(),
});

const accountFromForm = (formData: FormData) => ({
  name: str(formData, "name"),
  type: str(formData, "type") || "bank",
  currency: str(formData, "currency") || "IDR",
  liquid: formData.get("liquid") === "on",
  is_custodial: formData.get("is_custodial") === "on",
});

export async function createAccount(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = accountSchema.safeParse(accountFromForm(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const initial = parseAmount(str(formData, "initial_balance") || "0", parsed.data.currency) ?? 0;
  if (Math.abs(initial) > MAX_AMOUNT) return { error: "Saldo awal terlalu besar." };
  const { supabase } = await authedClient();
  const { count } = await supabase.from("accounts").select("id", { count: "exact", head: true });
  const { error } = await supabase.from("accounts").insert({ ...parsed.data, initial_balance: initial, position: count ?? 0 });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

/** Mata uang & saldo awal tidak diubah di sini (pakai "Cocokkan saldo") supaya riwayat tetap konsisten. */
export async function updateAccount(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Rekening tidak ditemukan." };
  const parsed = accountSchema.omit({ currency: true }).safeParse(accountFromForm(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("accounts").update(parsed.data).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function setAccountArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Rekening tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("accounts").update({ archived: !!archived }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

/** Hapus hanya bila belum ada transaksi — kalau sudah ada, arsipkan supaya riwayat tidak hilang. */
export async function deleteAccount(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Rekening tidak ditemukan." };
  const { supabase } = await authedClient();
  const { count } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .or(`account_id.eq.${id},to_account_id.eq.${id}`);
  if (count) return { error: "Rekening ini punya transaksi — arsipkan saja agar riwayat tetap ada." };
  // Trade Invest (0008) juga merujuk rekening; tabel belum ada → count null → lanjut.
  const { count: trades } = await supabase.from("trades").select("id", { count: "exact", head: true }).eq("account_id", id);
  if (trades) return { error: "Rekening ini punya trade di Invest — arsipkan saja agar riwayat tetap ada." };
  const { error } = await supabase.from("accounts").delete().eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Kategori
// ---------------------------------------------------------------------------

const categorySchema = z
  .object({
    name: z.string().trim().min(1, "Nama kategori wajib diisi.").max(40, "Nama maksimal 40 karakter."),
    kind: z.enum(["income", "expense", "savings"]),
    grp: z.enum(["needs", "wants"]).nullable(),
    color: hexColor,
  })
  .transform((c) => ({ ...c, grp: c.kind === "expense" ? (c.grp ?? "needs") : null }));

const categoryFromForm = (formData: FormData) => ({
  name: str(formData, "name"),
  kind: str(formData, "kind"),
  grp: str(formData, "grp") || null,
  color: str(formData, "color") || "#1e7dff",
});

const duplicate = (message: string) => message.includes("duplicate key") || message.includes("unique");

export async function createCategory(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(categoryFromForm(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { supabase } = await authedClient();
  const { count } = await supabase.from("categories").select("id", { count: "exact", head: true }).eq("kind", parsed.data.kind);
  const { error } = await supabase.from("categories").insert({ ...parsed.data, position: count ?? 0 });
  if (error) return duplicate(error.message) ? { error: "Nama kategori itu sudah ada." } : dbError(error.message);
  refresh();
  return { ok: true };
}

/** Jenis (kind) tetap; kelompok Kebutuhan/Keinginan boleh dipindah. */
export async function updateCategory(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Kategori tidak ditemukan." };
  const parsed = categorySchema.safeParse(categoryFromForm(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { supabase } = await authedClient();
  const { kind, ...rest } = parsed.data;
  const { error } = await supabase.from("categories").update(rest).eq("id", id).eq("kind", kind);
  if (error) return duplicate(error.message) ? { error: "Nama kategori itu sudah ada." } : dbError(error.message);
  refresh();
  return { ok: true };
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Kategori tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("categories").update({ archived: !!archived }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Pengaturan & kurs
// ---------------------------------------------------------------------------

const settingsSchema = z
  .object({
    payday_day: z.coerce.number().int().min(1, "Tanggal gajian 1–31.").max(31, "Tanggal gajian 1–31."),
    target_needs: z.coerce.number().int().min(0).max(100),
    target_wants: z.coerce.number().int().min(0).max(100),
    target_savings: z.coerce.number().int().min(0).max(100),
  })
  .refine((s) => s.target_needs + s.target_wants + s.target_savings === 100, {
    error: "Total target Kebutuhan + Keinginan + Tabungan harus 100%.",
  });

export async function saveMoneySettings(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(Object.fromEntries(["payday_day", "target_needs", "target_wants", "target_savings"].map((k) => [k, str(formData, k)])));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { user, supabase } = await authedClient();
  const { error } = await supabase.from("money_settings").upsert({ user_id: user.id, ...parsed.data });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function saveUsdRate(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const rate = parseAmount(str(formData, "rate"), "IDR");
  if (rate == null || rate < 1000 || rate > 100000) return { error: "Isi kurs USD→IDR, mis. 16.250." };
  const { user, supabase } = await authedClient();
  const { error } = await supabase
    .from("exchange_rates")
    .upsert({ user_id: user.id, rate_date: todayWib(), rate }, { onConflict: "user_id,rate_date" });
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}
