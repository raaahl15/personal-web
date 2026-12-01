import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";
import { withDb } from "@/components/lifeos/db-not-ready";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { QuickAddTransaction, TransactionList } from "@/components/lifeos/money";
import { inputClass } from "@/components/lifeos/ui";
import { getAccounts, getCategories, getTransactions, getUsdRate } from "@/lib/data/money";
import { addMonths, formatMonth, lastDayOfMonth, todayWib } from "@/lib/lifeos/dates";
import { GROUP_LABEL, formatMoney, toIdr } from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Transaksi" };

// Transaksi — Fase 5a. Filter lewat URL: ?m=YYYY-MM&akun=<id>&kat=<id>&cek=belum
export default function TransactionsPage({ searchParams }: PageProps<"/app/money/transaksi">) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<span aria-hidden className="h-96 animate-pulse rounded-[28px] bg-muted" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function Content({ searchParams }: { searchParams: PageProps<"/app/money/transaksi">["searchParams"] }) {
  const sp = await searchParams;
  const today = todayWib();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(one(sp.m) ?? "") ? one(sp.m)! : today.slice(0, 7);
  const accountId = z.uuid().safeParse(one(sp.akun)).success ? one(sp.akun) : undefined;
  const categoryId = z.uuid().safeParse(one(sp.kat)).success ? one(sp.kat) : undefined;
  const unchecked = one(sp.cek) === "belum";

  return withDb(async () => {
    const [accounts, categories, rate, txns] = await Promise.all([
      getAccounts({ includeArchived: true }),
      getCategories({ includeArchived: true }),
      getUsdRate(),
      getTransactions({ from: `${month}-01`, to: lastDayOfMonth(month), accountId, categoryId, unchecked }),
    ]);
    const lookups = { accounts, categories, today };
    const r = rate?.rate ?? null;
    const cur = (id: string) => accounts.find((a) => a.id === id)?.currency ?? "IDR";
    let income = 0;
    let expense = 0;
    for (const t of txns) {
      if (t.type === "income") income += toIdr(t.amount, cur(t.account_id), r);
      if (t.type === "expense") expense += toIdr(t.amount, cur(t.account_id), r);
    }
    const href = (next: Record<string, string | undefined>) => {
      const p = new URLSearchParams();
      const merged = { m: month, akun: accountId, kat: categoryId, cek: unchecked ? "belum" : undefined, ...next };
      for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
      return `/app/money/transaksi?${p}`;
    };
    const navClass =
      "grid size-11 place-items-center rounded-full bg-card outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";
    const expenseCats = categories.filter((c) => c.kind === "expense");

    return (
      <>
        <MoneyHeader active="/app/money/transaksi" title="Transaksi" action={<QuickAddTransaction lookups={{ ...lookups, accounts: accounts.filter((a) => !a.archived) }} />} />

        <div className="flex flex-wrap items-center gap-3">
          <nav aria-label="Pindah bulan" className="flex items-center gap-2">
            <Link href={href({ m: addMonths(month, -1) })} aria-label="Bulan sebelumnya" className={navClass}>
              <ChevronLeft className="size-5" aria-hidden />
            </Link>
            <span className="min-w-36 text-center font-heading text-lg font-medium capitalize">{formatMonth(month)}</span>
            <Link href={href({ m: addMonths(month, 1) })} aria-label="Bulan berikutnya" className={navClass}>
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          </nav>
          <form action="/app/money/transaksi" className="flex flex-1 flex-wrap items-center gap-2">
            <input type="hidden" name="m" value={month} />
            <label htmlFor="f-akun" className="sr-only">
              Rekening
            </label>
            <select id="f-akun" name="akun" defaultValue={accountId ?? ""} className={cn(inputClass, "h-11 w-auto min-w-40 bg-card")}>
              <option value="">Semua rekening</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <label htmlFor="f-kat" className="sr-only">
              Kategori
            </label>
            <select id="f-kat" name="kat" defaultValue={categoryId ?? ""} className={cn(inputClass, "h-11 w-auto min-w-40 bg-card")}>
              <option value="">Semua kategori</option>
              {(["income", "expense", "savings"] as const).map((k) => (
                <optgroup key={k} label={k === "income" ? "Pemasukan" : k === "expense" ? "Pengeluaran" : "Tabungan"}>
                  {(k === "expense" ? expenseCats : categories.filter((c) => c.kind === k)).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.grp ? ` (${GROUP_LABEL[c.grp]})` : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-card px-4 text-sm font-medium">
              <input type="checkbox" name="cek" value="belum" defaultChecked={unchecked} className="size-4 accent-[var(--primary)]" />
              Belum dicek
            </label>
            <button type="submit" className="h-11 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
              Terapkan
            </button>
            {(accountId || categoryId || unchecked) && (
              <Link href={href({ akun: undefined, kat: undefined, cek: undefined })} className="flex h-11 items-center rounded-full px-3 text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                Reset
              </Link>
            )}
          </form>
        </div>

        <dl className="grid grid-cols-3 gap-3">
          {[
            { k: "Pemasukan", v: formatMoney(income), tone: "text-success" },
            { k: "Pengeluaran", v: formatMoney(expense), tone: "" },
            { k: "Selisih", v: formatMoney(income - expense), tone: income - expense < 0 ? "text-warm" : "" },
          ].map((s) => (
            <div key={s.k} className="rounded-[20px] bg-card p-4">
              <dt className="text-[13px] font-medium text-subtle">{s.k}</dt>
              <dd className={cn("mt-1 truncate font-heading text-lg font-medium tabular-nums sm:text-xl", s.tone)}>{s.v}</dd>
            </div>
          ))}
        </dl>

        <TransactionList transactions={txns} lookups={lookups} empty="Tidak ada transaksi di bulan & filter ini." />
      </>
    );
  }, "0005_money.sql");
}
