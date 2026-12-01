import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { withDb } from "@/components/lifeos/db-not-ready";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { GoalCard, GoalForm, type GoalView } from "@/components/lifeos/money-wealth";
import { getAccounts, getCategories, getGoals, getTransactions, getUsdRate } from "@/lib/data/money";
import { todayWib } from "@/lib/lifeos/dates";
import { daysBetween, toIdr } from "@/lib/lifeos/money";

export const metadata: Metadata = { title: "Target" };

// Target — Fase 5c (K-42): tabungan (progres = saldo rekening) & pemasukan sampingan (progres = uang
// masuk dari sumber sejak tanggal mulai), sisa hari & kebutuhan per hari.
export default function GoalsPage() {
  return (
    <div className="flex flex-col gap-8">
      <Suspense fallback={<span aria-hidden className="h-96 animate-pulse rounded-[28px] bg-muted" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  return withDb(async () => {
    const today = todayWib();
    const [goals, accounts, categories, rate] = await Promise.all([getGoals(), getAccounts({ includeArchived: true }), getCategories({ includeArchived: true }), getUsdRate()]);
    const r = rate?.rate ?? null;
    const incomeGoals = goals.filter((g) => g.kind === "income");
    const earliest = incomeGoals.reduce<string | null>((min, g) => (!min || g.start_on < min ? g.start_on : min), null);
    const txns = earliest ? await getTransactions({ from: earliest, to: today }) : [];
    const cur = (id: string) => accounts.find((a) => a.id === id)?.currency ?? "IDR";

    const views: GoalView[] = goals.map((g) => {
      let progress = 0;
      let linkLabel = "";
      if (g.kind === "savings") {
        const acc = accounts.find((a) => a.id === g.account_id);
        progress = acc ? Math.max(0, toIdr(acc.balance, acc.currency, r)) : 0;
        linkLabel = acc?.name ?? "rekening terhapus";
      } else {
        const end = g.deadline && g.deadline < today ? g.deadline : today;
        progress = txns
          .filter((t) => t.type === "income" && t.category_id === g.category_id && t.occurred_on >= g.start_on && t.occurred_on <= end)
          .reduce((s, t) => s + toIdr(t.amount, cur(t.account_id), r), 0);
        linkLabel = categories.find((c) => c.id === g.category_id)?.name ?? "sumber terhapus";
      }
      const daysLeft = g.deadline ? daysBetween(today, g.deadline) : null;
      const perDay = daysLeft != null && daysLeft >= 0 ? Math.max(0, g.target - progress) / Math.max(1, daysLeft + 1) : null;
      return { ...g, progress, linkLabel, daysLeft, perDay };
    });
    const active = views.filter((g) => !g.archived);
    const archived = views.filter((g) => g.archived);

    return (
      <>
        <MoneyHeader active="/app/money/target" title="Target" />
        {active.length ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {active.map((g) => (
              <GoalCard key={g.id} g={g} />
            ))}
          </ul>
        ) : (
          <p className="rounded-[20px] bg-card p-6 text-[15px] text-muted-foreground">
            Belum ada target. Contoh: dana darurat Rp15 jt di rekening tabungan, atau pemasukan freelance Rp5 jt sampai akhir bulan.
          </p>
        )}
        <GoalForm accounts={accounts.filter((a) => !a.archived)} categories={categories} today={today} />
        {archived.length > 0 && (
          <details className="flex flex-col gap-3">
            <summary className="w-fit cursor-pointer rounded-full text-sm font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Diarsipkan ({archived.length})
            </summary>
            <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {archived.map((g) => (
                <GoalCard key={g.id} g={g} />
              ))}
            </ul>
          </details>
        )}
      </>
    );
  }, "0007_wealth.sql");
}
