import type { Metadata } from "next";
import { Suspense } from "react";
import { withDb } from "@/components/lifeos/db-not-ready";
import { MoneyHeader } from "@/components/lifeos/money-nav";
import { AccountManager, CategoryManager, MoneySettingsForm, UsdRateForm } from "@/components/lifeos/money";
import { RecurringManager } from "@/components/lifeos/money-plan";
import { getAccounts, getCategories, getMoneySettings, getRecurring, getUsdRate } from "@/lib/data/money";

export const metadata: Metadata = { title: "Pengaturan Money" };

// Pengaturan Money — Fase 5a/5b: gajian & target 50/30/20, kurs USD, rekening, transaksi berulang, kategori.

async function Recurrings() {
  return withDb(async () => {
    const [items, accounts, categories] = await Promise.all([getRecurring(), getAccounts(), getCategories({ includeArchived: true })]);
    return <RecurringManager items={items} accounts={accounts} categories={categories} />;
  }, "0006_budget.sql");
}
export default function MoneySettingsPage() {
  return (
    <div className="flex max-w-4xl flex-col gap-10">
      <MoneyHeader active="/app/money/pengaturan" title="Pengaturan Money" />
      <Suspense fallback={<span aria-hidden className="h-96 animate-pulse rounded-[28px] bg-muted" />}>
        <Content />
      </Suspense>
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div>
        <h2 id={id} className="text-2xl font-medium">
          {title}
        </h2>
        {hint && <p className="mt-1 text-[15px] text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

async function Content() {
  return withDb(async () => {
    const [settings, rate, accounts, categories] = await Promise.all([
      getMoneySettings(),
      getUsdRate(),
      getAccounts({ includeArchived: true }),
      getCategories({ includeArchived: true }),
    ]);
    return (
      <>
        <Section id="ms-umum" title="Umum">
          <div className="grid gap-6 rounded-[32px] bg-card p-6 sm:p-8 lg:grid-cols-2">
            <MoneySettingsForm settings={settings} />
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Kurs USD → IDR</h3>
              <UsdRateForm rate={rate} />
            </div>
          </div>
        </Section>
        <Section id="ms-akun" title="Rekening" hint="Saldo dihitung dari saldo awal + transaksi. Pakai “Cocokkan saldo” bila beda dengan aplikasi bank.">
          <AccountManager accounts={accounts} />
        </Section>
        <Section id="ms-rec" title="Transaksi berulang" hint="Gym, langganan, kiriman bulanan. Saat jatuh tempo muncul di Ringkasan — kamu tinggal ketuk Catat atau Lewati.">
          <Suspense fallback={<span aria-hidden className="h-40 animate-pulse rounded-[24px] bg-muted" />}>
            <Recurrings />
          </Suspense>
        </Section>
        <Section id="ms-kat" title="Kategori">
          <CategoryManager categories={categories} />
        </Section>
      </>
    );
  }, "0005_money.sql");
}
