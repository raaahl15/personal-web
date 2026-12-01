import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CalendarClock } from "lucide-react";
import { withDb } from "@/components/lifeos/db-not-ready";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { QuickAddTransaction, TransactionList } from "@/components/lifeos/money";
import { DueRecurring, UsageBar } from "@/components/lifeos/money-plan";
import { DatabaseNotReadyError } from "@/lib/data/lifeos";
import { getAccounts, getBudget, getCategories, getMoneySettings, getRecurring, getTransactions, getUsdRate } from "@/lib/data/money";
import { formatShort, lastDayOfMonth, todayWib } from "@/lib/lifeos/dates";
import { GROUP_LABEL, actualsByCategory, formatMoney, nextPayday, toIdr, usageTone, type Account } from "@/lib/lifeos/money";

/** Data Fase 5b opsional: bila 0006 belum dijalankan, Ringkasan tetap tampil tanpa bagian itu. */
async function optional<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof DatabaseNotReadyError) return fallback;
    throw e;
  }
}
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Money" };

const MIGRATION = "0005_money.sql";

// Money — Ringkasan (Fase 5a, K-42): saldo, bulan berjalan, gajian, komposisi vs target, transaksi terbaru.
export default function MoneyPage() {
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<MoneySkeleton />}>
        <Overview />
      </Suspense>
    </div>
  );
}

async function Overview() {
  await connection(); // tanggal hari ini dibaca saat request, bukan saat prerender
  return withDb(async () => {
    const today = todayWib();
    const month = today.slice(0, 7);
    const [accounts, categories, settings, rate, monthTxns, recent, plan, recurring] = await Promise.all([
      getAccounts(),
      getCategories({ includeArchived: true }),
      getMoneySettings(),
      getUsdRate(),
      getTransactions({ from: `${month}-01`, to: lastDayOfMonth(month) }),
      getTransactions({ to: today, limit: 6 }), // tanpa transaksi bertanggal masa depan
      optional(getBudget(`${month}-01`), []),
      optional(getRecurring(), []),
    ]);
    const r = rate?.rate ?? null;
    const lookups = { accounts, categories, today };
    const accCur = (id: string) => accounts.find((a) => a.id === id)?.currency ?? "IDR";

    const own = accounts.filter((a) => !a.is_custodial);
    const custodial = accounts.filter((a) => a.is_custodial);
    const sum = (list: Account[]) => list.reduce((s, a) => s + toIdr(a.balance, a.currency, r), 0);
    const total = sum(own);
    const liquid = sum(own.filter((a) => a.liquid));
    const needsRate = !r && accounts.some((a) => a.currency === "USD");

    let income = 0;
    let expense = 0;
    const byGroup = { needs: 0, wants: 0, savings: 0 };
    for (const t of monthTxns) {
      const v = toIdr(t.amount, accCur(t.account_id), r);
      const cat = categories.find((c) => c.id === t.category_id);
      if (t.type === "income") income += v;
      if (t.type === "expense") {
        expense += v;
        if (cat?.grp) byGroup[cat.grp] += v;
      }
      if (t.type === "transfer" && cat?.kind === "savings") byGroup.savings += v;
    }
    const payday = nextPayday(today, settings.payday_day);
    const target = { needs: settings.target_needs, wants: settings.target_wants, savings: settings.target_savings };

    // Fase 5b: aman dibelanjakan per hari = sisa rencana Kebutuhan+Keinginan ÷ hari tersisa bulan ini.
    const actuals = actualsByCategory(monthTxns, accCur, r);
    const expensePlan = plan.filter((l) => categories.find((c) => c.id === l.category_id)?.kind === "expense");
    const plannedSpend = expensePlan.reduce((s, l) => s + l.amount, 0);
    const daysLeftInMonth = Number(lastDayOfMonth(month).slice(8)) - Number(today.slice(8)) + 1;
    const safePerDay = plannedSpend > 0 ? Math.max(0, plannedSpend - (byGroup.needs + byGroup.wants)) / daysLeftInMonth : null;
    const alerts = expensePlan
      .map((l) => ({ l, cat: categories.find((c) => c.id === l.category_id)!, actual: actuals.get(l.category_id) ?? 0 }))
      .filter((x) => ["near", "over"].includes(usageTone(x.actual, x.l.amount)))
      .sort((a, b) => b.actual / b.l.amount - a.actual / a.l.amount);
    const due = recurring.filter((x) => x.active && x.next_on <= today);

    return (
      <>
        <MoneyHeader active="/app/money" title="Money" action={<QuickAddTransaction lookups={lookups} />} />

        {needsRate && (
          <p role="status" className="rounded-[20px] bg-warm-soft px-5 py-4 text-[15px] text-warm">
            Ada rekening USD tapi kurs belum diisi — saldonya belum ikut total.{" "}
            <Link href="/app/money/pengaturan" className="font-semibold underline underline-offset-4">
              Isi kurs
            </Link>
          </p>
        )}

        <section aria-label="Ringkasan" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="flex flex-col gap-1 rounded-[28px] bg-linear-to-br from-sky-850 to-sky-600 p-6 text-white md:col-span-2">
            <span className="text-sm font-medium text-sky-150">Total saldo (milikmu)</span>
            <span className="font-heading text-[clamp(2rem,4vw,2.75rem)] font-medium tabular-nums">{formatMoney(total)}</span>
            <span className="text-sm text-sky-150">
              Likuid {formatMoney(liquid)}
              {custodial.length > 0 && ` · titipan ${formatMoney(sum(custodial))} (tidak dihitung)`}
            </span>
            <Link
              href="/app/money/kekayaan"
              className="mt-1 flex h-11 w-fit items-center gap-1 rounded-full text-sm font-semibold text-white underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white"
            >
              Lihat kekayaan bersih <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <Stat label="Pemasukan bulan ini" value={formatMoney(income)} tone="success" />
          <Stat label="Pengeluaran bulan ini" value={formatMoney(expense)} hint={income > 0 ? `${Math.round((expense / income) * 100)}% dari pemasukan` : undefined} />
        </section>

        <section className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <div className="glass flex flex-col gap-2 rounded-[28px] p-6">
            <span className="flex items-center gap-2 text-sm font-medium text-subtle">
              <CalendarClock className="size-4" aria-hidden /> Gajian berikutnya
            </span>
            <span className="font-heading text-3xl font-medium">{payday.daysLeft === 0 ? "Hari ini" : `${payday.daysLeft} hari lagi`}</span>
            <span className="text-[15px] text-muted-foreground">
              {formatShort(payday.date)} · sisa bulan ini {formatMoney(income - expense)}
            </span>
            <div className="mt-2 border-t pt-3">
              {safePerDay != null ? (
                <>
                  <span className="text-sm font-medium text-subtle">Aman dibelanjakan</span>
                  <p className="font-heading text-2xl font-medium tabular-nums">
                    {formatMoney(Math.floor(safePerDay))}
                    <span className="text-base font-normal text-subtle"> /hari</span>
                  </p>
                  <span className="text-[13px] text-subtle">
                    sisa rencana Kebutuhan + Keinginan ÷ {daysLeftInMonth} hari tersisa
                  </span>
                </>
              ) : (
                <Link href="/app/money/rencana" className="text-sm font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  Buat rencana bulan ini → lihat “aman dibelanjakan per hari”
                </Link>
              )}
            </div>
          </div>

          <div className="glass flex flex-col gap-4 rounded-[28px] p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-heading text-lg font-medium">Komposisi bulan ini</h2>
              <span className="text-[13px] text-subtle">
                target {target.needs}/{target.wants}/{target.savings}
              </span>
            </div>
            {(["needs", "wants", "savings"] as const).map((g) => {
              const pct = income > 0 ? Math.round((byGroup[g] / income) * 100) : 0;
              const over = g !== "savings" ? pct > target[g] : false;
              return (
                <div key={g} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{GROUP_LABEL[g]}</span>
                    <span className={cn("tabular-nums text-muted-foreground", over && "font-semibold text-warm")}>
                      {formatMoney(byGroup[g])} · {pct}% <span className="text-subtle">/ {target[g]}%</span>
                    </span>
                  </div>
                  <div
                    role="meter"
                    aria-label={`${GROUP_LABEL[g]} ${pct}% dari pemasukan, target ${target[g]}%`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="relative h-2.5 overflow-hidden rounded-full bg-muted"
                  >
                    <span className={cn("absolute inset-y-0 left-0 rounded-full", over ? "bg-warm" : g === "savings" ? "bg-success" : "bg-primary")} style={{ width: `${Math.min(pct, 100)}%` }} />
                    <span aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/40" style={{ left: `${target[g]}%` }} />
                  </div>
                </div>
              );
            })}
            {income === 0 && <p className="text-[13px] text-subtle">Catat pemasukan bulan ini supaya persentasenya terhitung.</p>}
          </div>
        </section>

        <DueRecurring items={due} accounts={accounts} />

        {alerts.length > 0 && (
          <section aria-labelledby="alert-h" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="alert-h" className="text-2xl font-medium">
                Perlu diperhatikan
              </h2>
              <Link href="/app/money/rencana" className="flex h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                Rencana <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {alerts.map(({ l, cat, actual }) => (
                <li key={l.category_id} className="flex flex-col gap-2 rounded-[24px] bg-card p-5">
                  <span className="flex items-baseline justify-between gap-2 text-[15px] font-medium">
                    {cat.name}
                    <span className="text-[13px] font-normal text-subtle">dari {formatMoney(l.amount)}</span>
                  </span>
                  <UsageBar actual={actual} planned={l.amount} label={cat.name} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="acc-h" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="acc-h" className="text-2xl font-medium">
              Rekening
            </h2>
            <Link href="/app/money/pengaturan" className="flex h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              Atur <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {accounts.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/app/money/transaksi?akun=${a.id}`}
                  className="flex h-full flex-col gap-1 rounded-[24px] bg-card p-5 outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="truncate text-[15px] font-medium">{a.name}</span>
                  <span className="font-heading text-2xl font-medium tabular-nums">{formatMoney(a.balance, a.currency)}</span>
                  <span className="text-[13px] text-subtle">
                    {a.currency === "USD" && r ? `≈ ${formatMoney(a.balance * r)} · ` : ""}
                    {a.is_custodial ? "Dana titipan" : a.liquid ? "Likuid" : "Non-likuid"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="recent-h" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="recent-h" className="text-2xl font-medium">
              Transaksi terbaru
            </h2>
            <Link href="/app/money/transaksi" className="flex h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              Semua <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <TransactionList transactions={recent} lookups={lookups} empty="Belum ada transaksi. Tekan “Catat transaksi” untuk mulai." />
        </section>
      </>
    );
  }, MIGRATION);
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "success" }) {
  return (
    <div className="glass flex flex-col gap-1 rounded-[28px] p-6">
      <span className="text-sm font-medium text-subtle">{label}</span>
      <span className={cn("font-heading text-2xl font-medium tabular-nums", tone === "success" && "text-success")}>{value}</span>
      {hint && <span className="text-[13px] text-subtle">{hint}</span>}
    </div>
  );
}

function MoneySkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <span className="h-12 w-64 animate-pulse rounded-full bg-muted" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <span className="h-36 animate-pulse rounded-[28px] bg-muted md:col-span-2" />
        <span className="h-36 animate-pulse rounded-[28px] bg-muted" />
        <span className="h-36 animate-pulse rounded-[28px] bg-muted" />
      </div>
      <span className="h-64 animate-pulse rounded-[28px] bg-muted" />
    </div>
  );
}
