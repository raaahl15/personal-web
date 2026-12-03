"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { TRADE_COLUMNS, toTrade } from "@/lib/data/money";
import { authedClient, dbError, firstError, optionalText, type ActionResult } from "@/lib/lifeos/action-utils";
import { formatShort, todayWib } from "@/lib/lifeos/dates";
import { parseDecimal, replayTrades, type InvestAsset, type Trade } from "@/lib/lifeos/invest";
import type { Currency } from "@/lib/lifeos/money";

// Invest Fase 5d (K-43): aset & trade. P/L terealisasi tiap trade dihitung ulang di server setiap
// kali trade pada pasangan rekening+aset berubah (metode harga rata-rata, lib/lifeos/invest.ts).

const uuid = z.uuid();
const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");
const MAX = 1e15;
const decimal = (fd: FormData, k: string, currency: Currency) => {
  const v = parseDecimal(str(fd, k), currency);
  return v == null || v > MAX ? null : v;
};

type Supabase = Awaited<ReturnType<typeof authedClient>>["supabase"];

async function loadAsset(supabase: Supabase, id: string) {
  const { data } = await supabase
    .from("invest_assets")
    .select("id,symbol,name,class,currency,mode,multiplier,last_price,price_updated_at,archived")
    .eq("id", id)
    .maybeSingle<InvestAsset>();
  return data ? { ...data, multiplier: Number(data.multiplier) } : null;
}

// ---------------------------------------------------------------------------
// Aset
// ---------------------------------------------------------------------------

const assetSchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1, "Isi simbol/kode, mis. BBCA, BTC, EURUSD.")
    .max(20, "Simbol maksimal 20 karakter.")
    .transform((s) => s.toUpperCase()),
  name: optionalText(80),
  class: z.enum(["stock", "crypto", "forex", "other"]),
  currency: z.enum(["IDR", "USD"]),
  mode: z.enum(["spot", "margin"]),
});

export async function saveAsset(id: string | null, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (id && !uuid.safeParse(id).success) return { error: "Aset tidak ditemukan." };
  const parsed = assetSchema.safeParse({
    symbol: str(fd, "symbol"),
    name: fd.get("name") ?? undefined,
    class: str(fd, "class") || "stock",
    currency: str(fd, "currency") || "IDR",
    mode: str(fd, "mode") || "spot",
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  // Ukuran kontrak biasanya bilangan bulat (100, 100.000) → aturan titik ribuan.
  const multiplier = decimal(fd, "multiplier", "IDR");
  if (!multiplier || multiplier <= 0) return { error: "Ukuran kontrak harus lebih dari 0 (isi 1 bila tidak tahu)." };
  const rawPrice = str(fd, "last_price").trim();
  const lastPrice = rawPrice ? decimal(fd, "last_price", parsed.data.currency) : null;
  if (rawPrice && lastPrice == null) return { error: "Harga terkini tidak valid." };

  const { supabase } = await authedClient();
  const row = { ...parsed.data, name: parsed.data.name ?? null, multiplier };
  if (id) {
    // Mata uang, mode & ukuran kontrak mengubah arti seluruh riwayat → dikunci bila sudah ada trade.
    const old = await loadAsset(supabase, id);
    if (!old) return { error: "Aset tidak ditemukan." };
    const { count } = await supabase.from("trades").select("id", { count: "exact", head: true }).eq("asset_id", id);
    if (count && (old.currency !== row.currency || old.mode !== row.mode || old.multiplier !== row.multiplier)) {
      return { error: "Aset ini sudah punya trade — mata uang, mode & ukuran kontrak tidak bisa diubah. Buat aset baru bila perlu." };
    }
    const { error } = await supabase
      .from("invest_assets")
      .update({ ...row, ...(rawPrice ? { last_price: lastPrice, price_updated_at: new Date().toISOString() } : {}) })
      .eq("id", id);
    if (error) return assetError(error.message);
  } else {
    const { error } = await supabase
      .from("invest_assets")
      .insert({ ...row, last_price: lastPrice, price_updated_at: lastPrice == null ? null : new Date().toISOString() });
    if (error) return assetError(error.message);
  }
  refresh();
  return { ok: true };
}

const assetError = (message: string): ActionResult =>
  message.includes("duplicate key") || message.includes("unique") ? { error: "Simbol dengan mata uang itu sudah ada." } : dbError(message);

/** Perbarui harga terkini (manual; integrasi API harga menyusul). */
export async function updateAssetPrice(id: string, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Aset tidak ditemukan." };
  const { supabase } = await authedClient();
  const asset = await loadAsset(supabase, id);
  if (!asset) return { error: "Aset tidak ditemukan." };
  const price = decimal(fd, "last_price", asset.currency);
  if (price == null) return { error: "Isi harga terkini." };
  const { error } = await supabase.from("invest_assets").update({ last_price: price, price_updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

export async function setAssetArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Aset tidak ditemukan." };
  const { supabase } = await authedClient();
  const { error } = await supabase.from("invest_assets").update({ archived: !!archived }).eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

/** Hapus hanya bila belum ada trade — kalau sudah, arsipkan. */
export async function deleteAsset(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Aset tidak ditemukan." };
  const { supabase } = await authedClient();
  const { count } = await supabase.from("trades").select("id", { count: "exact", head: true }).eq("asset_id", id);
  if (count) return { error: "Aset ini punya trade — arsipkan saja agar riwayat tetap ada." };
  const { error } = await supabase.from("invest_assets").delete().eq("id", id);
  if (error) return dbError(error.message);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Trade
// ---------------------------------------------------------------------------

const tradeSchema = z.object({
  account_id: z.uuid({ error: "Pilih rekening broker." }),
  asset_id: z.uuid({ error: "Pilih aset." }),
  side: z.enum(["buy", "sell"]),
  traded_on: z.iso.date({ error: "Tanggal tidak valid." }),
  note: optionalText(1000),
});

type Pair = { account_id: string; asset_id: string };
const pairKey = (p: Pair) => `${p.account_id}:${p.asset_id}`;

/**
 * Terapkan perubahan (`next` = trade baru/ubahan, `removeId` = trade lama yang diganti/dihapus) ke
 * pasangan yang terdampak, putar ulang, tolak bila posisi spot jadi minus, lalu tulis trade & P/L.
 */
async function applyTradeChange(supabase: Supabase, opts: { next?: Trade; removeId?: string; pairs: Pair[] }): Promise<ActionResult> {
  const pairs = [...new Map(opts.pairs.map((p) => [pairKey(p), p])).values()];
  const results: { asset: InvestAsset; trades: Trade[]; realized: Map<string, number> }[] = [];
  for (const p of pairs) {
    const asset = await loadAsset(supabase, p.asset_id);
    if (!asset) return { error: "Aset tidak ditemukan." };
    const { data, error } = await supabase.from("trades").select(TRADE_COLUMNS).eq("account_id", p.account_id).eq("asset_id", p.asset_id);
    if (error) return dbError(error.message);
    let list = (data ?? []).map((t) => toTrade(t as Parameters<typeof toTrade>[0])).filter((t) => t.id !== opts.removeId);
    if (opts.next && pairKey(opts.next) === pairKey(p)) list = [...list, opts.next];
    const r = replayTrades(list, asset);
    if (r.oversold) {
      return {
        error: `Jual melebihi jumlah ${asset.symbol} yang dimiliki di rekening itu (${formatShort(r.oversold.traded_on)}). Untuk short, pakai aset mode Margin.`,
      };
    }
    results.push({ asset, trades: list, realized: r.realized });
  }

  if (opts.next) {
    const realized = results.find((x) => x.trades.some((t) => t.id === opts.next!.id))?.realized.get(opts.next.id) ?? 0;
    const { id, created_at, ...fields } = opts.next;
    const row = { ...fields, realized_pnl: realized };
    const { error } = opts.removeId === id
      ? await supabase.from("trades").update(row).eq("id", id)
      : await supabase.from("trades").insert({ ...row, id, created_at });
    if (error) return dbError(error.message);
  }
  if (opts.removeId && opts.removeId !== opts.next?.id) {
    const { error } = await supabase.from("trades").delete().eq("id", opts.removeId);
    if (error) return dbError(error.message);
  }
  // P/L trade lain di pasangan yang sama bisa berubah (rata-rata harga bergeser).
  for (const x of results) {
    for (const t of x.trades) {
      if (t.id === opts.next?.id) continue;
      const v = x.realized.get(t.id) ?? 0;
      if (Math.abs(v - t.realized_pnl) < 0.005) continue;
      const { error } = await supabase.from("trades").update({ realized_pnl: v }).eq("id", t.id);
      if (error) return dbError(error.message);
    }
  }
  return { ok: true };
}

export async function saveTrade(id: string | null, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  if (id && !uuid.safeParse(id).success) return { error: "Trade tidak ditemukan." };
  const parsed = tradeSchema.safeParse({
    account_id: str(fd, "account_id"),
    asset_id: str(fd, "asset_id"),
    side: str(fd, "side") || "buy",
    traded_on: str(fd, "traded_on") || todayWib(),
    note: fd.get("note") ?? undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  if (parsed.data.traded_on > todayWib()) return { error: "Tanggal trade tidak boleh di masa depan." };

  const { supabase } = await authedClient();
  const [asset, { data: account }] = await Promise.all([
    loadAsset(supabase, parsed.data.asset_id),
    supabase.from("accounts").select("id,currency").eq("id", parsed.data.account_id).maybeSingle<{ id: string; currency: Currency }>(),
  ]);
  if (!asset) return { error: "Aset tidak ditemukan." };
  if (!account) return { error: "Rekening tidak ditemukan." };
  if (account.currency !== asset.currency) {
    return { error: `${asset.symbol} dihargai dalam ${asset.currency} — pilih rekening broker ber-mata uang ${asset.currency}.` };
  }
  const quantity = decimal(fd, "quantity", asset.currency);
  if (!quantity || quantity <= 0) return { error: "Isi jumlah (lot/unit) lebih dari 0." };
  const price = decimal(fd, "price", asset.currency);
  if (price == null) return { error: "Isi harga per unit." };
  const fee = str(fd, "fee").trim() ? decimal(fd, "fee", asset.currency) : 0;
  if (fee == null) return { error: "Fee tidak valid." };

  let created_at = new Date().toISOString();
  const pairs: Pair[] = [{ account_id: parsed.data.account_id, asset_id: parsed.data.asset_id }];
  if (id) {
    const { data: old } = await supabase.from("trades").select("account_id,asset_id,created_at").eq("id", id).maybeSingle<Pair & { created_at: string }>();
    if (!old) return { error: "Trade tidak ditemukan." };
    created_at = old.created_at;
    pairs.push({ account_id: old.account_id, asset_id: old.asset_id });
  }
  const next: Trade = {
    id: id ?? randomUUID(),
    ...parsed.data,
    note: parsed.data.note ?? null,
    quantity,
    price,
    fee,
    realized_pnl: 0,
    created_at,
  };
  const res = await applyTradeChange(supabase, { next, removeId: id ?? undefined, pairs });
  if (res.error) return res;
  refresh();
  return { ok: true };
}

export async function deleteTrade(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { error: "Trade tidak ditemukan." };
  const { supabase } = await authedClient();
  const { data: old } = await supabase.from("trades").select("account_id,asset_id").eq("id", id).maybeSingle<Pair>();
  if (!old) return { error: "Trade tidak ditemukan." };
  const res = await applyTradeChange(supabase, { removeId: id, pairs: [old] });
  if (res.error) return res.error.startsWith("Jual melebihi") ? { error: "Trade ini tidak bisa dihapus: jual sesudahnya akan melebihi jumlah yang dimiliki. Hapus/ubah trade jual itu dulu." } : res;
  refresh();
  return { ok: true };
}
