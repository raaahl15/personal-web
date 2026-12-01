import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { withDb } from "@/components/lifeos/db-not-ready";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { getAccounts, getBudgetRange, getCategories, getTransactions, getUsdRate } from "@/lib/data/money";
import { todayWib } from "@/lib/lifeos/dates";
import { GROUP_LABEL, formatCompact, formatMoney, toIdr, type Category } from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Laporan" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// Laporan — Fase 5b (K-42): tren 12 bulan (pemasukan vs pengeluaran), savings rate, rencana vs
// realisasi per bulan, pemasukan per sumber, pengeluaran per kategori. Grafik: skill dataviz —
// palet --chart-income/--chart-expense tervalidasi (light & dark), tooltip per kolom, tabel.
export default function ReportPage({ searchParams }: PageProps<"/app/money/laporan">) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<span aria-hidden className="h-[70vh] animate-pulse rounded-[28px] bg-muted" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type MonthRow = { income: number; expense: number; savings: number; planIncome: number; planExpense: number };

async function Content({ searchParams }: { searchParams: PageProps<"/app/money/laporan">["searchParams"] }) {
  const sp = await searchParams;
  const today = todayWib();
  const thisYear = Number(today.slice(0, 4));
  const year = typeof sp.y === "string" && /^\d{4}$/.test(sp.y) ? Number(sp.y) : thisYear;

  return withDb(async () => {
    const [accounts, categories, rate, txns, plan] = await Promise.all([
      getAccounts({ includeArchived: true }),
      getCategories({ includeArchived: true }),
      getUsdRate(),
      getTransactions({ from: `${year}-01-01`, to: `${year}-12-31` }),
      getBudgetRange(`${year}-01-01`, `${year}-12-01`),
    ]);
    const r = rate?.rate ?? null;
    const cur = (id: string) => accounts.find((a) => a.id === id)?.currency ?? "IDR";
    const catOf = (id: string | null) => categories.find((c) => c.id === id);

    const rows: MonthRow[] = Array.from({ length: 12 }, () => ({ income: 0, expense: 0, savings: 0, planIncome: 0, planExpense: 0 }));
    const bySource = new Map<string, number>();
    const byExpense = new Map<string, number>();
    for (const t of txns) {
      const i = Number(t.occurred_on.slice(5, 7)) - 1;
      const v = toIdr(t.amount, cur(t.account_id), r);
      const cat = catOf(t.category_id);
      if (t.type === "income") {
        rows[i].income += v;
        if (cat) bySource.set(cat.id, (bySource.get(cat.id) ?? 0) + v);
      } else if (t.type === "expense") {
        rows[i].expense += v;
        if (cat) byExpense.set(cat.id, (byExpense.get(cat.id) ?? 0) + v);
      } else if (t.type === "transfer" && cat?.kind === "savings") rows[i].savings += v;
    }
    for (const l of plan) {
      const i = Number(l.period.slice(5, 7)) - 1;
      const kind = catOf(l.category_id)?.kind;
      if (kind === "income") rows[i].planIncome += l.amount;
      if (kind === "expense") rows[i].planExpense += l.amount;
    }
    const total = rows.reduce((s, m) => ({ income: s.income + m.income, expense: s.expense + m.expense, savings: s.savings + m.savings }), { income: 0, expense: 0, savings: 0 });
    const max = Math.max(1, ...rows.flatMap((m) => [m.income, m.expense]));
    const hasData = txns.length > 0;
    const navClass = "grid size-11 place-items-center rounded-full bg-card outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";
    const lastMonth = year === thisYear ? Number(today.slice(5, 7)) : 12;

    return (
      <>
        <MoneyHeader active="/app/money/laporan" title="Laporan" />
        <nav aria-label="Pindah tahun" className="flex items-center gap-2">
          <Link href={`/app/money/laporan?y=${year - 1}`} aria-label="Tahun sebelumnya" className={navClass}>
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <span className="min-w-20 text-center font-heading text-lg font-medium">{year}</span>
          <Link href={`/app/money/laporan?y=${year + 1}`} aria-label="Tahun berikutnya" className={navClass}>
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        </nav>

        <section aria-label="Total setahun" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { k: "Pemasukan", v: formatMoney(total.income) },
            { k: "Pengeluaran", v: formatMoney(total.expense) },
            { k: "Ditabung", v: formatMoney(total.savings) },
            { k: "Savings rate", v: total.income > 0 ? `${Math.round((total.savings / total.income) * 100)}%` : "—" },
          ].map((s) => (
            <div key={s.k} className="glass rounded-[24px] p-5">
              <span className="text-[13px] font-medium text-subtle">{s.k}</span>
              <p className="mt-1 truncate font-heading text-xl font-medium tabular-nums sm:text-2xl">{s.v}</p>
            </div>
          ))}
        </section>

        <section aria-labelledby="trend-h" className="flex flex-col gap-4 rounded-[28px] bg-card p-5 sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="trend-h" className="font-heading text-xl font-medium">
              Pemasukan vs pengeluaran per bulan
            </h2>
            <ul aria-label="Legenda" className="flex gap-4 text-[13px] text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: "var(--chart-income)" }} /> Pemasukan
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: "var(--chart-expense)" }} /> Pengeluaran
              </li>
            </ul>
          </div>
          {!hasData ? (
            <p className="text-[15px] text-muted-foreground">Belum ada transaksi di {year}.</p>
          ) : (
            <div className="relative" role="group" aria-label={`Grafik pemasukan dan pengeluaran per bulan ${year}`}>
              {/* garis bantu: 0, ½, maks — tipis & redup */}
              <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-52">
                {[0, 0.5, 1].map((f) => (
                  <div key={f} className="absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${f * 100}%` }}>
                    <span className="absolute -top-2.5 right-0 bg-card pl-1 text-[11px] text-subtle tabular-nums">{f === 0 ? "" : formatCompact(max * f)}</span>
                  </div>
                ))}
              </div>
              <div className="relative grid grid-cols-12 gap-1 pr-12 sm:gap-2">
                {rows.map((m, i) => (
                  <div
                    key={i}
                    tabIndex={0}
                    aria-label={`${MONTHS[i]}: pemasukan ${formatMoney(m.income)}, pengeluaran ${formatMoney(m.expense)}, ditabung ${formatMoney(m.savings)}`}
                    className="group relative flex flex-col items-center gap-2 rounded-[10px] outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div aria-hidden className="flex h-52 items-end gap-[2px]">
                      {(["income", "expense"] as const).map((k) => (
                        <span
                          key={k}
                          className="w-2 rounded-t-[4px] sm:w-3"
                          style={{ height: `${(m[k] / max) * 100}%`, minHeight: m[k] > 0 ? 2 : 0, background: `var(--chart-${k})` }}
                        />
                      ))}
                    </div>
                    <span aria-hidden className={cn("text-[11px] text-subtle sm:text-xs", i + 1 > lastMonth && "opacity-50")}>{MONTHS[i]}</span>
                    <span
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute bottom-full z-10 mb-1 hidden w-44 flex-col gap-1 rounded-[14px] bg-popover p-3 text-[12px] shadow-lg ring-1 ring-border group-hover:flex group-focus-visible:flex",
                        i < 3 ? "left-0" : i > 8 ? "right-0" : "left-1/2 -translate-x-1/2",
                      )}
                    >
                      <span className="font-semibold">
                        {MONTHS[i]} {year}
                      </span>
                      <span className="flex justify-between gap-2"><span className="text-muted-foreground">Pemasukan</span><span className="tabular-nums">{formatMoney(m.income)}</span></span>
                      <span className="flex justify-between gap-2"><span className="text-muted-foreground">Pengeluaran</span><span className="tabular-nums">{formatMoney(m.expense)}</span></span>
                      <span className="flex justify-between gap-2"><span className="text-muted-foreground">Ditabung</span><span className="tabular-nums">{formatMoney(m.savings)}</span></span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <details className="group/t">
            <summary className="w-fit cursor-pointer rounded-full text-sm font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Lihat sebagai tabel
            </summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[13px] tabular-nums">
                <caption className="sr-only">Ringkasan per bulan {year}</caption>
                <thead className="text-subtle">
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-3 font-medium">Bulan</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Pemasukan (rencana)</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Pemasukan</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Pengeluaran (rencana)</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Pengeluaran</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Ditabung</th>
                    <th scope="col" className="py-2 text-right font-medium">Savings rate</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <th scope="row" className="py-2 pr-3 font-medium">
                        <Link href={`/app/money/rencana?m=${year}-${String(i + 1).padStart(2, "0")}`} className="rounded underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                          {MONTHS[i]}
                        </Link>
                      </th>
                      <td className="py-2 pr-3 text-right text-subtle">{m.planIncome ? formatMoney(m.planIncome) : "—"}</td>
                      <td className="py-2 pr-3 text-right">{formatMoney(m.income)}</td>
                      <td className="py-2 pr-3 text-right text-subtle">{m.planExpense ? formatMoney(m.planExpense) : "—"}</td>
                      <td className={cn("py-2 pr-3 text-right", m.planExpense > 0 && m.expense > m.planExpense && "font-semibold text-warm")}>{formatMoney(m.expense)}</td>
                      <td className="py-2 pr-3 text-right">{formatMoney(m.savings)}</td>
                      <td className="py-2 text-right">{m.income > 0 ? `${Math.round((m.savings / m.income) * 100)}%` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <Breakdown title="Pemasukan per sumber" items={bySource} categories={categories} empty={`Belum ada pemasukan di ${year}.`} />
          <Breakdown title="Pengeluaran per kategori" items={byExpense} categories={categories} empty={`Belum ada pengeluaran di ${year}.`} showGroup />
        </div>
      </>
    );
  }, "0006_budget.sql");
}

/** Satu seri → batang horizontal satu warna (tanpa legenda), label & nilai sebagai teks. */
function Breakdown({ title, items, categories, empty, showGroup }: { title: string; items: Map<string, number>; categories: Category[]; empty: string; showGroup?: boolean }) {
  const list = [...items.entries()].sort((a, b) => b[1] - a[1]);
  const total = list.reduce((s, [, v]) => s + v, 0);
  const max = list[0]?.[1] ?? 1;
  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-[28px] bg-card p-5 sm:p-7">
      <h2 className="font-heading text-xl font-medium">{title}</h2>
      {!list.length && <p className="text-[15px] text-muted-foreground">{empty}</p>}
      <ul className="flex flex-col gap-3">
        {list.map(([id, v]) => {
          const c = categories.find((x) => x.id === id);
          return (
            <li key={id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="truncate font-medium">
                  {c?.name ?? "?"}
                  {showGroup && c?.grp && <span className="font-normal text-subtle"> · {GROUP_LABEL[c.grp]}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatMoney(v)} · {Math.round((v / total) * 100)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${(v / max) * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
