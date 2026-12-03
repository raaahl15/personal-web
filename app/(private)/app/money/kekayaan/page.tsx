import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { withDb } from "@/components/lifeos/db-not-ready";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { DebtManager, SnapshotRecorder, ValuationManager, WealthTargetForm } from "@/components/lifeos/money-wealth";
import { getAccounts, getDebts, getInvestHoldings, getMoneySettings, getSnapshots, getUsdRate, getValuations } from "@/lib/data/money";
import { todayWib } from "@/lib/lifeos/dates";
import { computeNetWorth, formatCompact, formatMoney, toIdr } from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Kekayaan" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// Kekayaan — Fase 5c (K-42): kekayaan bersih = rekening milik sendiri + aset non-kas + piutang − utang;
// dana titipan tampil terpisah dan tidak dihitung. Snapshot bulanan diperbarui saat halaman dibuka.
export default function WealthPage() {
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<span aria-hidden className="h-[70vh] animate-pulse rounded-[28px] bg-muted" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  return withDb(async () => {
    const today = todayWib();
    const [accounts, valuations, debts, rate, settings, snapshots] = await Promise.all([
      getAccounts({ includeArchived: true }),
      getValuations(),
      getDebts(),
      getUsdRate(),
      getMoneySettings(),
      getSnapshots(24),
    ]);
    const r = rate?.rate ?? null;
    const invest = await getInvestHoldings(r);
    const nw = computeNetWorth(accounts, valuations, debts, r, invest);
    const target = settings.wealth_target;
    const pct = target ? Math.round((nw.net / target) * 100) : null;
    const custodial = accounts.filter((a) => a.is_custodial);
    const hasUsd = accounts.some((a) => a.currency === "USD") || valuations.some((v) => v.currency === "USD") || debts.some((d) => d.currency === "USD");

    // Riwayat: snapshot tersimpan + nilai hari ini untuk bulan berjalan (maks. 12 bulan terakhir).
    const period = `${today.slice(0, 7)}-01`;
    const history = [...snapshots.filter((s) => s.period !== period), { period, net_idr: nw.net, liquid_idr: nw.liquid, nonliquid_idr: nw.nonliquid, payable_idr: nw.payable }].slice(-12);
    const max = Math.max(1, ...history.map((h) => Math.abs(h.net_idr)));
    const maxClass = Math.max(1, ...nw.byClass.map((c) => Math.abs(c.value)));

    return (
      <>
        <SnapshotRecorder />
        <MoneyHeader active="/app/money/kekayaan" title="Kekayaan" />

        {hasUsd && !r && (
          <p role="status" className="rounded-[20px] bg-warm-soft px-5 py-4 text-[15px] text-warm">
            Ada nilai dalam USD tapi kurs belum diisi — belum ikut dihitung.{" "}
            <Link href="/app/money/pengaturan" className="font-semibold underline underline-offset-4">
              Isi kurs
            </Link>
          </p>
        )}

        <section aria-label="Kekayaan bersih" className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="flex flex-col gap-3 rounded-[28px] bg-linear-to-br from-sky-850 to-sky-600 p-6 text-white sm:p-7">
            <span className="text-sm font-medium text-sky-150">Kekayaan bersih</span>
            <span className="font-heading text-[clamp(2.25rem,5vw,3.25rem)] leading-none font-medium tabular-nums">{formatMoney(nw.net)}</span>
            {r && <span className="text-sm text-sky-150 tabular-nums">≈ {formatMoney(nw.net / r, "USD")}</span>}
            {target ? (
              <div className="mt-2 flex flex-col gap-1.5">
                <div
                  role="meter"
                  aria-label={`Progres target kekayaan ${pct}%`}
                  aria-valuenow={Math.max(0, Math.min(pct ?? 0, 100))}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2.5 overflow-hidden rounded-full bg-white/20"
                >
                  <span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(0, Math.min(pct ?? 0, 100))}%` }} />
                </div>
                <span className="text-sm text-sky-100 tabular-nums">
                  {pct}% dari target {formatMoney(target)}
                  {nw.net < target && ` · kurang ${formatMoney(target - nw.net)}`}
                </span>
              </div>
            ) : (
              <span className="text-sm text-sky-150">Atur target di bawah untuk melihat progresnya.</span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-3">
            {[
              { k: "Likuid", v: nw.liquid },
              { k: "Non-likuid", v: nw.nonliquid, hint: nw.receivable ? `termasuk piutang ${formatMoney(nw.receivable)}` : undefined },
              { k: "Utang", v: nw.payable ? -nw.payable : 0, tone: nw.payable ? "text-warm" : "" },
              { k: "Dana titipan", v: nw.custodial, hint: "tidak dihitung" },
            ].map((s) => (
              <div key={s.k} className="glass flex flex-col gap-1 rounded-[24px] p-5">
                <dt className="text-[13px] font-medium text-subtle">{s.k}</dt>
                <dd className={cn("truncate font-heading text-lg font-medium tabular-nums sm:text-xl", s.tone)}>{formatMoney(s.v)}</dd>
                {s.hint && <dd className="text-[12px] text-subtle">{s.hint}</dd>}
              </div>
            ))}
          </dl>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-labelledby="hist-h" className="flex flex-col gap-4 rounded-[28px] bg-card p-5 sm:p-7">
            <h2 id="hist-h" className="font-heading text-xl font-medium">
              Riwayat kekayaan bersih
            </h2>
            {history.length < 2 && <p className="text-[13px] text-subtle">Grafik terisi otomatis tiap bulan saat halaman ini dibuka.</p>}
            <div role="group" aria-label="Grafik kekayaan bersih per bulan" className="grid h-48 auto-cols-fr grid-flow-col items-end gap-2">
              {history.map((h) => {
                const [y, m] = h.period.split("-").map(Number);
                const label = `${MONTHS[m - 1]} ${String(y).slice(2)}`;
                return (
                  <div
                    key={h.period}
                    tabIndex={0}
                    aria-label={`${MONTHS[m - 1]} ${y}: ${formatMoney(h.net_idr)}`}
                    className="group relative flex h-full flex-col items-center justify-end gap-2 rounded-[10px] outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden
                      className={cn("w-full max-w-8 rounded-t-[4px]", h.net_idr < 0 ? "bg-warm" : "bg-primary")}
                      style={{ height: `${(Math.abs(h.net_idr) / max) * 85}%`, minHeight: h.net_idr ? 2 : 0 }}
                    />
                    <span aria-hidden className="text-[11px] text-subtle">
                      {label}
                    </span>
                    <span aria-hidden className="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max rounded-[12px] bg-popover px-3 py-2 text-[12px] shadow-lg ring-1 ring-border group-hover:block group-focus-visible:block">
                      <strong>{MONTHS[m - 1]} {y}</strong> · {formatMoney(h.net_idr)}
                    </span>
                  </div>
                );
              })}
            </div>
            <details>
              <summary className="w-fit cursor-pointer rounded-full text-sm font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">Lihat sebagai tabel</summary>
              <table className="mt-3 w-full text-left text-[13px] tabular-nums">
                <caption className="sr-only">Kekayaan bersih per bulan</caption>
                <thead className="text-subtle">
                  <tr className="border-b">
                    <th scope="col" className="py-2 font-medium">Bulan</th>
                    <th scope="col" className="py-2 text-right font-medium">Bersih</th>
                    <th scope="col" className="py-2 text-right font-medium">Likuid</th>
                    <th scope="col" className="py-2 text-right font-medium">Utang</th>
                  </tr>
                </thead>
                <tbody>
                  {[...history].reverse().map((h) => (
                    <tr key={h.period} className="border-b last:border-0">
                      <th scope="row" className="py-2 font-medium">{MONTHS[Number(h.period.slice(5, 7)) - 1]} {h.period.slice(0, 4)}</th>
                      <td className="py-2 text-right">{formatMoney(h.net_idr)}</td>
                      <td className="py-2 text-right">{formatMoney(h.liquid_idr)}</td>
                      <td className="py-2 text-right">{formatMoney(h.payable_idr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>

          <section aria-labelledby="class-h" className="flex flex-col gap-4 rounded-[28px] bg-card p-5 sm:p-7">
            <h2 id="class-h" className="font-heading text-xl font-medium">
              Komposisi aset
            </h2>
            {!nw.byClass.length && <p className="text-[15px] text-muted-foreground">Belum ada saldo atau aset.</p>}
            <ul className="flex flex-col gap-3">
              {nw.byClass.map((c) => (
                <li key={c.label} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="font-medium">{c.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {formatCompact(c.value)} · {nw.liquid + nw.nonliquid > 0 ? Math.round((c.value / (nw.liquid + nw.nonliquid)) * 100) : 0}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${(Math.max(0, c.value) / maxClass) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-auto border-t pt-4">
              <WealthTargetForm target={target} />
            </div>
          </section>
        </div>

        <section aria-labelledby="val-h" className="flex flex-col gap-3">
          <div>
            <h2 id="val-h" className="text-2xl font-medium">
              Aset non-kas
            </h2>
            <p className="mt-1 text-[15px] text-muted-foreground">
              Emas, reksa dana, obligasi, BPJS, properti. Nilainya diperbarui manual — tekan “Perbarui” saat cek harga. Saham, crypto &
              forex yang dicatat di{" "}
              <Link href="/app/money/invest" className="font-semibold text-primary underline-offset-4 hover:underline">
                Invest
              </Link>{" "}
              sudah dihitung otomatis — jangan dicatat dua kali.
            </p>
          </div>
          <ValuationManager items={valuations} rate={r} />
        </section>

        <section aria-labelledby="debt-h" className="flex flex-col gap-3">
          <h2 id="debt-h" className="text-2xl font-medium">
            Piutang & utang
          </h2>
          <DebtManager debts={debts} today={today} />
        </section>

        {custodial.length > 0 && (
          <section aria-labelledby="cust-h" className="flex flex-col gap-3">
            <div>
              <h2 id="cust-h" className="text-2xl font-medium">
                Dana titipan
              </h2>
              <p className="mt-1 text-[15px] text-muted-foreground">Uang orang lain/organisasi yang kamu pegang — tidak dihitung kekayaanmu.</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {custodial.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 rounded-[20px] bg-card p-4">
                  <span className="truncate text-[15px] font-medium">{a.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(a.balance, a.currency)}
                    {a.currency === "USD" && r ? <span className="block text-right text-[12px] font-normal text-subtle">≈ {formatMoney(toIdr(a.balance, "USD", r))}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  }, "0007_wealth.sql");
}
