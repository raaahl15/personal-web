import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { z } from "zod";
import { withDb } from "@/components/lifeos/db-not-ready";
import { AssetManager, Pnl, PriceUpdate, QuickAddTrade, TradeList } from "@/components/lifeos/invest";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { getAccounts, getInvestAssets, getTrades, getUsdRate } from "@/lib/data/money";
import { formatShort, todayWib } from "@/lib/lifeos/dates";
import { ASSET_CLASS_LABEL, MODE_LABEL, computePositions, formatPrice, formatQty, type AssetClass } from "@/lib/lifeos/invest";
import { formatMoney, toIdr } from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Invest" };

// Invest — Fase 5d (K-43): aset, trade (fill) dengan metode harga rata-rata, posisi terbuka, P/L
// berjalan & terealisasi, jurnal trading. Harga terkini diisi manual. Filter: ?aset=<id>&semua=1
export default function InvestPage({ searchParams }: PageProps<"/app/money/invest">) {
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<span aria-hidden className="h-[70vh] animate-pulse rounded-[28px] bg-muted" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const RECENT = 30;

async function Content({ searchParams }: { searchParams: PageProps<"/app/money/invest">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const assetFilter = z.uuid().safeParse(one(sp.aset)).success ? one(sp.aset) : undefined;
  const showAll = one(sp.semua) === "1";

  return withDb(async () => {
    const today = todayWib();
    const [assets, trades, accounts, rate] = await Promise.all([getInvestAssets(), getTrades(), getAccounts({ includeArchived: true }), getUsdRate()]);
    const r = rate?.rate ?? null;
    const idr = (v: number, cur: "IDR" | "USD") => toIdr(v, cur, r);
    const lookups = { assets, accounts, today };
    const assetById = new Map(assets.map((a) => [a.id, a]));
    const accName = (id: string) => accounts.find((a) => a.id === id)?.name ?? "?";

    const positions = computePositions(trades, assets);
    const open = positions.filter((p) => p.quantity !== 0);
    const closed = positions.filter((p) => p.quantity === 0);
    const value = open.reduce((s, p) => s + idr(p.value, p.asset.currency), 0);
    const unrealized = open.reduce((s, p) => s + idr(p.unrealized, p.asset.currency), 0);
    const year = today.slice(0, 4);
    let realizedYear = 0;
    let wins = 0;
    let closes = 0;
    for (const t of trades) {
      const cur = assetById.get(t.asset_id)?.currency ?? "IDR";
      if (t.traded_on.startsWith(year)) realizedYear += idr(t.realized_pnl - t.fee, cur);
      if (Math.abs(t.realized_pnl) >= 0.005) {
        closes++;
        if (t.realized_pnl - t.fee > 0) wins++;
      }
    }
    const byClass = new Map<AssetClass, { value: number; unrealized: number }>();
    for (const p of open) {
      const c = byClass.get(p.asset.class) ?? { value: 0, unrealized: 0 };
      c.value += idr(p.value, p.asset.currency);
      c.unrealized += idr(p.unrealized, p.asset.currency);
      byClass.set(p.asset.class, c);
    }
    const hasUsd = open.some((p) => p.asset.currency === "USD") || trades.some((t) => assetById.get(t.asset_id)?.currency === "USD");
    const tradeCounts: Record<string, number> = {};
    for (const t of trades) tradeCounts[t.asset_id] = (tradeCounts[t.asset_id] ?? 0) + 1;

    const filtered = assetFilter ? trades.filter((t) => t.asset_id === assetFilter) : trades;
    const shown = showAll ? filtered : filtered.slice(0, RECENT);
    const href = (next: { aset?: string; semua?: string }) => {
      const p = new URLSearchParams();
      const merged = { aset: assetFilter, semua: showAll ? "1" : undefined, ...next };
      for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
      const qs = p.toString();
      return `/app/money/invest${qs ? `?${qs}` : ""}#riwayat-h`;
    };

    return (
      <>
        <MoneyHeader active="/app/money/invest" title="Invest" action={<QuickAddTrade lookups={{ ...lookups, accounts: accounts.filter((a) => !a.archived) }} />} />

        {hasUsd && !r && (
          <p role="status" className="rounded-[20px] bg-warm-soft px-5 py-4 text-[15px] text-warm">
            Ada aset dalam USD tapi kurs belum diisi — ringkasan IDR belum menghitungnya.{" "}
            <Link href="/app/money/pengaturan" className="font-semibold underline underline-offset-4">
              Isi kurs
            </Link>
          </p>
        )}

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="col-span-2 flex flex-col gap-1 rounded-[24px] bg-linear-to-br from-sky-850 to-sky-600 p-5 text-white lg:col-span-1">
            <dt className="text-[13px] font-medium text-sky-150">Nilai posisi terbuka</dt>
            <dd className="truncate font-heading text-2xl font-medium tabular-nums">{formatMoney(value)}</dd>
            <dd className="text-[12px] text-sky-150">Kas broker ada di saldo rekening</dd>
          </div>
          <div className="glass flex flex-col gap-1 rounded-[24px] p-5">
            <dt className="text-[13px] font-medium text-subtle">P/L berjalan</dt>
            <dd className="truncate font-heading text-lg font-medium sm:text-xl">
              <Pnl value={unrealized} currency="IDR" />
            </dd>
            <dd className="text-[12px] text-subtle">dari harga terkini</dd>
          </div>
          <div className="glass flex flex-col gap-1 rounded-[24px] p-5">
            <dt className="text-[13px] font-medium text-subtle">P/L terealisasi {year}</dt>
            <dd className="truncate font-heading text-lg font-medium sm:text-xl">
              <Pnl value={realizedYear} currency="IDR" />
            </dd>
            <dd className="text-[12px] text-subtle">bersih setelah fee</dd>
          </div>
          <div className="glass col-span-2 flex flex-col gap-1 rounded-[24px] p-5 lg:col-span-1">
            <dt className="text-[13px] font-medium text-subtle">Win rate</dt>
            <dd className="font-heading text-lg font-medium tabular-nums sm:text-xl">{closes ? `${Math.round((wins / closes) * 100)}%` : "—"}</dd>
            <dd className="text-[12px] text-subtle">{closes ? `${wins} untung dari ${closes} penutupan` : "belum ada posisi ditutup"}</dd>
          </div>
        </dl>

        <section aria-labelledby="pos-h" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="pos-h" className="text-2xl font-medium">
              Posisi terbuka
            </h2>
            {byClass.size > 0 && (
              <ul className="flex flex-wrap gap-2 text-[13px]">
                {[...byClass.entries()].map(([cls, c]) => (
                  <li key={cls} className="rounded-full bg-card px-3 py-1.5 tabular-nums">
                    <span className="font-semibold">{ASSET_CLASS_LABEL[cls]}</span> {formatMoney(c.value)} · <Pnl value={c.unrealized} currency="IDR" />
                  </li>
                ))}
              </ul>
            )}
          </div>
          {open.length ? (
            <ul className="grid gap-3 lg:grid-cols-2">
              {open.map((p) => {
                const cur = p.asset.currency;
                return (
                  <li key={p.key} className="flex flex-col gap-3 rounded-[24px] bg-card p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-heading text-lg font-medium">{p.asset.symbol}</span>
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", p.quantity > 0 ? "bg-success-soft text-success" : "bg-warm-soft text-warm")}>
                            {p.asset.mode === "margin" ? (p.quantity > 0 ? "Long" : "Short") : "Dimiliki"}
                          </span>
                        </p>
                        <p className="truncate text-[13px] text-subtle">
                          {ASSET_CLASS_LABEL[p.asset.class]} · {accName(p.account_id)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[15px] font-semibold">
                          <Pnl value={p.unrealized} currency={cur} />
                        </p>
                        {p.unrealizedPct != null && (
                          <p className="text-[12px] text-subtle tabular-nums">
                            {p.unrealizedPct > 0 ? "+" : ""}
                            {(p.unrealizedPct * 100).toFixed(1).replace(".", ",")}%
                          </p>
                        )}
                      </div>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-4">
                      <div>
                        <dt className="text-subtle">Jumlah</dt>
                        <dd className="font-medium tabular-nums">{formatQty(Math.abs(p.quantity))}</dd>
                      </div>
                      <div>
                        <dt className="text-subtle">Rata-rata</dt>
                        <dd className="font-medium tabular-nums">{formatPrice(p.avgPrice, cur)}</dd>
                      </div>
                      <div>
                        <dt className="text-subtle">Harga terkini</dt>
                        <dd className={cn("font-medium tabular-nums", !p.hasPrice && "text-warm")}>{p.hasPrice ? formatPrice(p.price, cur) : "belum diisi"}</dd>
                      </div>
                      <div>
                        <dt className="text-subtle">{p.asset.mode === "spot" ? "Nilai" : "Modal (nosional)"}</dt>
                        <dd className="font-medium tabular-nums">{formatMoney(p.asset.mode === "spot" ? p.value : p.cost, cur)}</dd>
                      </div>
                    </dl>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                      <span className="text-[12px] text-subtle">
                        {p.asset.price_updated_at ? `Harga per ${formatShort(p.asset.price_updated_at.slice(0, 10))}` : "Tanpa harga terkini, nilai = modal."}
                        {cur === "USD" && r ? ` · ≈ ${formatMoney(idr(p.value, cur))}` : ""}
                      </span>
                      <PriceUpdate asset={p.asset} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-[20px] bg-card p-6 text-[15px] text-muted-foreground">
              {trades.length ? "Semua posisi sudah ditutup." : "Belum ada trade. Tambah aset di bawah, lalu tekan “Catat trade”."}
            </p>
          )}
        </section>

        <section aria-labelledby="riwayat-h" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="riwayat-h" className="scroll-mt-24 text-2xl font-medium">
                Jurnal trading
              </h2>
              <p className="mt-1 text-[15px] text-muted-foreground">Ketuk trade untuk mengubah atau menulis pelajarannya.</p>
            </div>
            {assets.length > 1 && (
              <nav aria-label="Filter aset" className="flex flex-wrap gap-1">
                <Link
                  href={href({ aset: undefined })}
                  aria-current={!assetFilter ? "true" : undefined}
                  className={cn(
                    "flex h-10 items-center rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    !assetFilter ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                  )}
                >
                  Semua
                </Link>
                {assets
                  .filter((a) => tradeCounts[a.id])
                  .map((a) => (
                    <Link
                      key={a.id}
                      href={href({ aset: a.id })}
                      aria-current={assetFilter === a.id ? "true" : undefined}
                      className={cn(
                        "flex h-10 items-center rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        assetFilter === a.id ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                      )}
                    >
                      {a.symbol}
                    </Link>
                  ))}
              </nav>
            )}
          </div>
          <TradeList trades={shown} lookups={lookups} empty="Belum ada trade." />
          {!showAll && filtered.length > RECENT && (
            <Link href={href({ semua: "1" })} className="w-fit rounded-full text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              Tampilkan semua ({filtered.length})
            </Link>
          )}
        </section>

        {closed.length > 0 && (
          <section aria-labelledby="closed-h" className="flex flex-col gap-3">
            <h2 id="closed-h" className="text-2xl font-medium">
              Posisi ditutup
            </h2>
            <ul className="grid gap-2 lg:grid-cols-2">
              {closed.map((p) => (
                <li key={p.key} className="flex items-center justify-between gap-3 rounded-[20px] bg-card p-4">
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[15px] font-medium">{p.asset.symbol}</span>
                    <span className="truncate text-[13px] text-subtle">
                      {accName(p.account_id)} · {p.trades} trade · fee {formatMoney(p.fees, p.asset.currency)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-[15px] font-semibold">
                    <Pnl value={p.realized - p.fees} currency={p.asset.currency} />
                    <span className="block text-[11px] font-normal text-subtle">P/L bersih</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="aset-h" className="flex flex-col gap-3">
          <div>
            <h2 id="aset-h" className="text-2xl font-medium">
              Aset
            </h2>
            <p className="mt-1 text-[15px] text-muted-foreground">
              Saham & crypto = {MODE_LABEL.spot} (saldo broker berkurang saat beli). Forex/futures = {MODE_LABEL.margin} (hanya untung/rugi yang masuk
              saldo). Nilai posisi otomatis ikut di Kekayaan.
            </p>
          </div>
          <AssetManager assets={assets} tradeCounts={tradeCounts} />
        </section>
      </>
    );
  }, "0008_invest.sql");
}
