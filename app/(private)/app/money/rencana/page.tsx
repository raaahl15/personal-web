import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { withDb } from "@/components/lifeos/db-not-ready";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { BudgetEditor } from "@/components/lifeos/money-plan";
import { getAccounts, getBudget, getCategories, getMoneySettings, getTransactions, getUsdRate } from "@/lib/data/money";
import { addMonths, formatMonth, lastDayOfMonth, todayWib } from "@/lib/lifeos/dates";
import { actualsByCategory } from "@/lib/lifeos/money";

export const metadata: Metadata = { title: "Rencana bulanan" };

// Rencana bulanan — Fase 5b (K-42): pemasukan per sumber → alokasi Tabungan/Kebutuhan/Keinginan per rekening.
export default function PlanPage({ searchParams }: PageProps<"/app/money/rencana">) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<span aria-hidden className="h-[70vh] animate-pulse rounded-[28px] bg-muted" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/app/money/rencana">["searchParams"] }) {
  const sp = await searchParams;
  const today = todayWib();
  const m = typeof sp.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m) ? sp.m : today.slice(0, 7);

  return withDb(async () => {
    const [categories, allAccounts, settings, rate, lines, prevLines, txns] = await Promise.all([
      getCategories({ includeArchived: true }),
      getAccounts({ includeArchived: true }),
      getMoneySettings(),
      getUsdRate(),
      getBudget(`${m}-01`),
      getBudget(`${addMonths(m, -1)}-01`),
      getTransactions({ from: `${m}-01`, to: lastDayOfMonth(m) }),
    ]);
    const accounts = allAccounts.filter((a) => !a.archived);
    const cur = (id: string) => allAccounts.find((a) => a.id === id)?.currency ?? "IDR";
    const actuals = Object.fromEntries(actualsByCategory(txns, cur, rate?.rate ?? null));
    const planned = new Set(lines.map((l) => l.category_id));
    const shown = categories.filter((c) => !c.archived || planned.has(c.id) || actuals[c.id]);
    const navClass = "grid size-11 place-items-center rounded-full bg-card outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

    return (
      <>
        <MoneyHeader active="/app/money/rencana" title="Rencana bulanan" />
        <nav aria-label="Pindah bulan" className="flex items-center gap-2">
          <Link href={`/app/money/rencana?m=${addMonths(m, -1)}`} aria-label="Bulan sebelumnya" className={navClass}>
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <span className="min-w-36 text-center font-heading text-lg font-medium capitalize">{formatMonth(m)}</span>
          <Link href={`/app/money/rencana?m=${addMonths(m, 1)}`} aria-label="Bulan berikutnya" className={navClass}>
            <ChevronRight className="size-5" aria-hidden />
          </Link>
          {m !== today.slice(0, 7) && (
            <Link href="/app/money/rencana" className="ml-1 flex h-11 items-center rounded-full px-3 text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              Bulan ini
            </Link>
          )}
        </nav>
        <BudgetEditor
          key={`${m}-${lines.length === 0}`}
          month={m}
          categories={shown}
          accounts={accounts}
          lines={lines}
          actuals={actuals}
          settings={settings}
          isEmpty={lines.length === 0}
          hasPrevious={prevLines.length > 0}
        />
      </>
    );
  }, "0006_budget.sql");
}
