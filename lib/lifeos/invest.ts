// Invest (Fase 5d, K-43) — tipe & perhitungan posisi yang dipakai server dan client.
// Cermin tabel di supabase/migrations/0008_invest.sql.

import type { Currency } from "@/lib/lifeos/money";

export type AssetClass = "stock" | "crypto" | "forex" | "other";
export type AssetMode = "spot" | "margin";
export type Side = "buy" | "sell";

export type InvestAsset = {
  id: string;
  symbol: string;
  name: string | null;
  class: AssetClass;
  currency: Currency;
  mode: AssetMode;
  multiplier: number;
  last_price: number | null;
  price_updated_at: string | null;
  archived: boolean;
};

export type Trade = {
  id: string;
  account_id: string;
  asset_id: string;
  side: Side;
  quantity: number;
  price: number;
  fee: number;
  traded_on: string;
  realized_pnl: number;
  note: string | null;
  created_at: string;
};

export const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  stock: "Saham",
  crypto: "Crypto",
  forex: "Forex",
  other: "Lainnya",
};

export const MODE_LABEL: Record<AssetMode, string> = {
  spot: "Spot",
  margin: "Margin / CFD",
};

/** Label sisi: spot = Beli/Jual, margin = Long/Short (arah membuka); keduanya tetap buy/sell di DB. */
export const sideLabel = (side: Side, mode: AssetMode) => (mode === "margin" ? (side === "buy" ? "Buy / Long" : "Sell / Short") : side === "buy" ? "Beli" : "Jual");

const QTY = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 8 });
export const formatQty = (n: number) => QTY.format(n);

/** Harga per unit: IDR tanpa desimal bila bulat, USD sampai 8 desimal (crypto/forex). */
export function formatPrice(n: number, currency: Currency): string {
  if (currency === "IDR") return `Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 }).format(n)}`;
  return `$${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(n)}`;
}

/**
 * Teks angka bebas (kuantitas/harga) → angka, gaya Indonesia: koma = desimal ("0,5", "1,234" → 1,234).
 * Titik: untuk IDR = ribuan bila polanya kelompok 3 digit ("1.000.000", "65.000"); untuk USD selalu
 * desimal ("1.085" EURUSD). Dua jenis pemisah → yang terakhir desimal ("1.234,56" / "1,234.56").
 */
export function parseDecimal(raw: string, currency: Currency = "IDR"): number | null {
  const s = raw.trim().replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = Math.max(lastDot, lastComma);
    normalized = s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1);
  } else {
    if (lastComma >= 0) {
      const parts = s.split(",");
      if (parts.length > 2) return null;
      normalized = `${parts[0]}.${parts[1]}`;
    } else if (lastDot >= 0) {
      const thousands = currency === "IDR" && /^[1-9]\d{0,2}(\.\d{3})+$/.test(s);
      if (!thousands && s.split(".").length > 2) return null;
      normalized = thousands ? s.replace(/\./g, "") : s;
    } else normalized = s;
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

// ---------------------------------------------------------------------------
// Posisi (metode harga rata-rata)
// ---------------------------------------------------------------------------

const EPS = 1e-9;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Urutan kronologis trade: tanggal, lalu waktu dicatat. */
export const tradeOrder = (a: Pick<Trade, "traded_on" | "created_at">, b: Pick<Trade, "traded_on" | "created_at">) =>
  a.traded_on === b.traded_on ? a.created_at.localeCompare(b.created_at) : a.traded_on.localeCompare(b.traded_on);

export type ReplayResult = {
  /** Kuantitas bertanda: + long / − short. */
  quantity: number;
  avgPrice: number;
  /** realized_pnl per trade id (sebelum fee). */
  realized: Map<string, number>;
  /** Trade spot pertama yang menjual melebihi posisi (posisi spot tidak boleh minus). */
  oversold: Trade | null;
};

/**
 * Putar ulang trade satu pasangan rekening+aset (urutan apa pun) → posisi akhir, harga rata-rata,
 * dan P/L terealisasi tiap trade. Menambah posisi searah = rata-rata baru; berlawanan arah = menutup
 * (P/L = jumlah ditutup × selisih harga × kontrak); melewati nol = berbalik arah di harga trade itu.
 */
export function replayTrades(trades: Trade[], asset: Pick<InvestAsset, "mode" | "multiplier">): ReplayResult {
  let q = 0;
  let avg = 0;
  let oversold: Trade | null = null;
  const realized = new Map<string, number>();
  for (const t of [...trades].sort(tradeOrder)) {
    const s = t.side === "buy" ? 1 : -1;
    let pnl = 0;
    if (Math.abs(q) < EPS || Math.sign(q) === s) {
      const absQ = Math.abs(q);
      avg = (absQ * avg + t.quantity * t.price) / (absQ + t.quantity);
      q += s * t.quantity;
    } else {
      const closing = Math.min(t.quantity, Math.abs(q));
      pnl = closing * (t.price - avg) * Math.sign(q) * asset.multiplier;
      const rest = t.quantity - closing;
      q += s * t.quantity;
      if (Math.abs(q) < EPS) {
        q = 0;
        avg = 0;
      } else if (rest > EPS) {
        avg = t.price; // berbalik arah
      }
    }
    if (asset.mode === "spot" && q < -EPS && !oversold) oversold = t;
    realized.set(t.id, round2(pnl));
  }
  return { quantity: Math.abs(q) < EPS ? 0 : q, avgPrice: avg, realized, oversold };
}

/** Arus kas trade ke saldo rekening (mata uang rekening) — sama dengan view account_balances. */
export function tradeCash(t: Trade, asset: Pick<InvestAsset, "mode" | "multiplier">): number {
  const flow = asset.mode === "spot" ? (t.side === "sell" ? 1 : -1) * t.quantity * t.price * asset.multiplier : t.realized_pnl;
  return flow - t.fee;
}

export type Position = {
  key: string;
  asset: InvestAsset;
  account_id: string;
  quantity: number;
  avgPrice: number;
  /** Modal di posisi (|qty| × rata-rata × kontrak). */
  cost: number;
  /** Harga dipakai: harga terkini, atau rata-rata bila belum diisi. */
  price: number;
  hasPrice: boolean;
  /** Nilai untuk kekayaan: spot = qty × harga × kontrak; margin = P/L berjalan saja. */
  value: number;
  unrealized: number;
  unrealizedPct: number | null;
  realized: number;
  fees: number;
  trades: number;
};

/** Semua posisi (terbuka & tertutup) per pasangan rekening+aset. */
export function computePositions(trades: Trade[], assets: InvestAsset[]): Position[] {
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const groups = new Map<string, Trade[]>();
  for (const t of trades) {
    const k = `${t.account_id}:${t.asset_id}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const out: Position[] = [];
  for (const [key, list] of groups) {
    const asset = assetById.get(list[0].asset_id);
    if (!asset) continue;
    const r = replayTrades(list, asset);
    const hasPrice = asset.last_price != null;
    const price = asset.last_price ?? r.avgPrice;
    const cost = Math.abs(r.quantity) * r.avgPrice * asset.multiplier;
    const unrealized = r.quantity * (price - r.avgPrice) * asset.multiplier;
    out.push({
      key,
      asset,
      account_id: list[0].account_id,
      quantity: r.quantity,
      avgPrice: r.avgPrice,
      cost,
      price,
      hasPrice,
      value: asset.mode === "spot" ? r.quantity * price * asset.multiplier : unrealized,
      unrealized,
      unrealizedPct: cost > 0 ? unrealized / cost : null,
      realized: list.reduce((s, t) => s + t.realized_pnl, 0),
      fees: list.reduce((s, t) => s + t.fee, 0),
      trades: list.length,
    });
  }
  return out.sort((a, b) => a.asset.symbol.localeCompare(b.asset.symbol));
}

/** Ringkas posisi terbuka per kelas aset (IDR) — dipakai Kekayaan bersih. */
export function investHoldings(positions: Position[], toIdr: (amount: number, currency: Currency) => number) {
  const byClass = new Map<AssetClass, number>();
  for (const p of positions) {
    if (p.quantity === 0) continue;
    byClass.set(p.asset.class, (byClass.get(p.asset.class) ?? 0) + toIdr(p.value, p.asset.currency));
  }
  return [...byClass.entries()].map(([cls, value]) => ({ label: `${ASSET_CLASS_LABEL[cls]} (Invest)`, value }));
}
