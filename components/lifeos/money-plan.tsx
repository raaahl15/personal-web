"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { AlertTriangle, CalendarClock, Check, Copy, Plus, SkipForward, Trash2 } from "lucide-react";
import {
  copyBudgetFromPrevious,
  createRecurring,
  deleteRecurring,
  recordRecurring,
  saveBudget,
  skipRecurring,
} from "@/app/(private)/app/money/budget-actions";
import type { ActionResult } from "@/lib/lifeos/action-utils";
import { formatShort } from "@/lib/lifeos/dates";
import {
  GROUP_LABEL,
  USAGE_LABEL,
  formatMoney,
  usageTone,
  type Account,
  type BudgetLine,
  type Category,
  type MoneySettings,
  type Recurring,
  type UsageTone,
} from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";
import { Field, FormMessage, SubmitButton, inputClass } from "./ui";

const fmtNum = (n: number) => (n ? new Intl.NumberFormat("id-ID").format(n) : "");
const toNum = (s: string) => Number(s.replace(/\D/g, "")) || 0;

const toneBar: Record<UsageTone, string> = { none: "bg-primary", ok: "bg-primary", near: "bg-primary", over: "bg-warm" };

/** Bar pemakaian + label status (status tidak hanya lewat warna: ada ikon & teks). */
export function UsageBar({ actual, planned, label }: { actual: number; planned: number; label: string }) {
  const tone = usageTone(actual, planned);
  const pct = planned > 0 ? Math.round((actual / planned) * 100) : 0;
  return (
    <div className="flex flex-col gap-1">
      <div
        role="meter"
        aria-label={`${label}: terpakai ${formatMoney(actual)} dari ${formatMoney(planned)} (${pct}%)`}
        aria-valuenow={Math.min(pct, 999)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <span className={cn("block h-full rounded-full", toneBar[tone])} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <span className={cn("flex items-center gap-1 text-[12px] tabular-nums text-subtle", tone === "over" && "font-semibold text-warm", tone === "near" && "font-semibold text-foreground")}>
        {(tone === "over" || tone === "near") && <AlertTriangle className="size-3.5" aria-hidden />}
        {formatMoney(actual)} terpakai · {pct}%{tone !== "none" && tone !== "ok" ? ` · ${USAGE_LABEL[tone]}` : ""}
      </span>
    </div>
  );
}

type Row = { amount: number; account: string };

export function BudgetEditor({
  month,
  categories,
  accounts,
  lines,
  actuals,
  settings,
  isEmpty,
  hasPrevious,
}: {
  month: string;
  categories: Category[];
  accounts: Account[];
  lines: BudgetLine[];
  actuals: Record<string, number>;
  settings: MoneySettings;
  isEmpty: boolean;
  hasPrevious: boolean;
}) {
  const build = () =>
    Object.fromEntries(
      categories.map((c) => {
        const l = lines.find((x) => x.category_id === c.id);
        return [c.id, { amount: l?.amount ?? 0, account: l?.account_id ?? "" }];
      }),
    ) as Record<string, Row>;
  const [rows, setRows] = useState<Record<string, Row>>(build);
  // Data server berubah (simpan / salin bulan lalu) → sinkronkan tabel tanpa me-mount ulang,
  // supaya pesan "Rencana tersimpan." tetap tampil. Pola "adjust state when props change".
  const signature = lines.map((l) => `${l.category_id}:${l.amount}:${l.account_id ?? ""}`).sort().join("|");
  const [seen, setSeen] = useState(signature);
  if (signature !== seen) {
    setSeen(signature);
    setRows(build());
  }
  const [state, action] = useActionState<ActionResult, FormData>(saveBudget.bind(null, month), {});
  const [copying, startCopy] = useTransition();
  const [copyError, setCopyError] = useState<string>();
  const [withLeftover, setWithLeftover] = useState(true);

  const sections = [
    { key: "income", title: "Pemasukan (rencana)", hint: "Perkiraan uang masuk bulan ini per sumber.", items: categories.filter((c) => c.kind === "income") },
    { key: "savings", title: "Tabungan", hint: "Disisihkan di awal — realisasi = transfer dengan pos tabungan ini.", items: categories.filter((c) => c.kind === "savings") },
    { key: "needs", title: "Kebutuhan", hint: "", items: categories.filter((c) => c.grp === "needs") },
    { key: "wants", title: "Keinginan", hint: "", items: categories.filter((c) => c.grp === "wants") },
  ] as const;

  const totals = useMemo(() => {
    const sum = (ids: string[]) => ids.reduce((s, id) => s + (rows[id]?.amount ?? 0), 0);
    const ids = (k: (typeof sections)[number]["key"]) => sections.find((s) => s.key === k)!.items.map((c) => c.id);
    const income = sum(ids("income"));
    const g = { needs: sum(ids("needs")), wants: sum(ids("wants")), savings: sum(ids("savings")) };
    const allocated = g.needs + g.wants + g.savings;
    const perAccount = new Map<string, number>();
    for (const s of sections)
      if (s.key !== "income")
        for (const c of s.items) {
          const r = rows[c.id];
          if (r?.amount) perAccount.set(r.account || "", (perAccount.get(r.account || "") ?? 0) + r.amount);
        }
    return { income, g, allocated, rest: income - allocated, perAccount };
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const target = { needs: settings.target_needs, wants: settings.target_wants, savings: settings.target_savings };
  const set = (id: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));

  return (
    <div className="flex flex-col gap-6">
      {isEmpty && (
        <div className="glass flex flex-col gap-3 rounded-[28px] p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[15px] text-muted-foreground">
            Rencana bulan ini masih kosong.{hasPrevious ? " Salin dari bulan lalu, lalu sesuaikan." : " Isi nominal di tabel di bawah."}
          </p>
          {hasPrevious && (
            <div className="flex flex-col gap-2 sm:items-end">
              <button
                type="button"
                disabled={copying}
                onClick={() => startCopy(async () => setCopyError((await copyBudgetFromPrevious(month, withLeftover)).error))}
                className="flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60"
              >
                <Copy className="size-4" aria-hidden /> {copying ? "Menyalin…" : "Salin rencana bulan lalu"}
              </button>
              <label className="flex cursor-pointer items-center gap-2 text-[13px] text-subtle">
                <input type="checkbox" checked={withLeftover} onChange={(e) => setWithLeftover(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                Tambahkan sisa pos pengeluaran bulan lalu
              </label>
              <FormMessage error={copyError} />
            </div>
          )}
        </div>
      )}

      <form action={action} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <div className="flex flex-col gap-6">
          {sections.map((s) => {
            const subtotal = s.items.reduce((sum, c) => sum + (rows[c.id]?.amount ?? 0), 0);
            return (
              <section key={s.key} aria-labelledby={`plan-${s.key}`} className="flex flex-col gap-3 rounded-[28px] bg-card p-4 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 id={`plan-${s.key}`} className="font-heading text-xl font-medium">
                      {s.title}
                    </h2>
                    {s.hint && <p className="text-[13px] text-subtle">{s.hint}</p>}
                  </div>
                  <span className="text-[15px] font-semibold tabular-nums">
                    {formatMoney(subtotal)}
                    {s.key !== "income" && totals.income > 0 && (
                      <span className="font-normal text-subtle">
                        {" "}
                        · {Math.round((subtotal / totals.income) * 100)}% / {target[s.key]}%
                      </span>
                    )}
                  </span>
                </div>
                {!s.items.length && <p className="text-sm text-subtle">Belum ada kategori — tambahkan di Pengaturan Money.</p>}
                <ul className="flex flex-col divide-y">
                  {s.items.map((c) => {
                    const r = rows[c.id] ?? { amount: 0, account: "" };
                    const actual = actuals[c.id] ?? 0;
                    return (
                      <li key={c.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_180px] md:grid-cols-[minmax(0,1fr)_170px_170px] md:items-start">
                        <div className="flex min-w-0 flex-col gap-2">
                          <span className="flex items-center gap-2 text-[15px] font-medium">
                            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                            <span className="truncate">{c.name}</span>
                          </span>
                          {s.key === "income" ? (
                            <span className="text-[12px] text-subtle tabular-nums">
                              Masuk {formatMoney(actual)}
                              {r.amount > 0 && ` dari ${formatMoney(r.amount)}`}
                            </span>
                          ) : (
                            (r.amount > 0 || actual > 0) && <UsageBar actual={actual} planned={r.amount} label={c.name} />
                          )}
                        </div>
                        <div className="flex h-11 items-center gap-1.5 rounded-[14px] border-[1.5px] bg-background px-3 focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/20">
                          <span aria-hidden className="text-sm font-semibold text-subtle">
                            Rp
                          </span>
                          <input
                            name={`amount:${c.id}`}
                            aria-label={`Rencana ${c.name}`}
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder="0"
                            value={fmtNum(r.amount)}
                            onChange={(e) => set(c.id, { amount: toNum(e.target.value) })}
                            className="w-full min-w-0 bg-transparent text-[15px] tabular-nums outline-none placeholder:text-subtle"
                          />
                        </div>
                        {s.key !== "income" ? (
                          <select
                            name={`account:${c.id}`}
                            aria-label={`Rekening untuk ${c.name}`}
                            value={r.account}
                            onChange={(e) => set(c.id, { account: e.target.value })}
                            className={cn(inputClass, "h-11 text-[15px] sm:col-span-2 md:col-span-1")}
                          >
                            <option value="">Rekening: —</option>
                            {accounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="hidden md:block" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {/* Layar kecil: ringkasan + simpan selalu terjangkau (di atas bottom nav HP). */}
          <div className="glass sticky bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.75rem)] z-30 flex items-center justify-between gap-3 rounded-full py-2 pr-2 pl-5 md:bottom-4 xl:hidden">
            <span className="flex min-w-0 flex-col text-[13px] leading-tight">
              <span role="status" className={cn("text-subtle", state.error && "font-semibold text-warm", state.ok && "font-semibold text-success")}>
                {state.error ? "Gagal — lihat pesan di bawah" : state.ok ? "Tersimpan ✓" : totals.rest < 0 ? "Kelebihan alokasi" : "Belum dialokasikan"}
              </span>
              <span className={cn("truncate font-semibold tabular-nums text-[15px]", totals.rest < 0 && "text-warm")}>{formatMoney(Math.abs(totals.rest))}</span>
            </span>
            <SubmitButton className="h-11 shrink-0 px-5 text-sm">Simpan</SubmitButton>
          </div>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-6">
          <section aria-label="Ringkasan rencana" className="glass flex flex-col gap-4 rounded-[28px] p-6">
            <dl className="flex flex-col gap-2 text-[15px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Pemasukan</dt>
                <dd className="font-semibold tabular-nums">{formatMoney(totals.income)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Teralokasi</dt>
                <dd className="font-semibold tabular-nums">
                  {formatMoney(totals.allocated)}
                  {totals.income > 0 && <span className="font-normal text-subtle"> · {Math.round((totals.allocated / totals.income) * 100)}%</span>}
                </dd>
              </div>
              <div className="flex justify-between gap-3 border-t pt-2">
                <dt className="font-medium">{totals.rest < 0 ? "Kelebihan alokasi" : "Belum dialokasikan"}</dt>
                <dd className={cn("font-semibold tabular-nums", totals.rest < 0 && "text-warm")}>{formatMoney(Math.abs(totals.rest))}</dd>
              </div>
            </dl>
            {totals.rest < 0 && (
              <p className="flex items-start gap-1.5 text-[13px] font-medium text-warm">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Alokasi melebihi rencana pemasukan.
              </p>
            )}
            <div className="flex flex-col gap-2 border-t pt-3">
              <span className="text-sm font-medium">Komposisi vs target</span>
              {(["needs", "wants", "savings"] as const).map((g) => {
                const pct = totals.income > 0 ? Math.round((totals.g[g] / totals.income) * 100) : 0;
                return (
                  <div key={g} className="flex justify-between gap-3 text-[13px]">
                    <span className="text-muted-foreground">{GROUP_LABEL[g]}</span>
                    <span className="tabular-nums">
                      {pct}% <span className="text-subtle">/ {target[g]}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
            {totals.perAccount.size > 0 && (
              <div className="flex flex-col gap-2 border-t pt-3">
                <span className="text-sm font-medium">Isi tiap rekening</span>
                {[...totals.perAccount.entries()].map(([accId, v]) => (
                  <div key={accId || "none"} className="flex justify-between gap-3 text-[13px]">
                    <span className="truncate text-muted-foreground">{accounts.find((a) => a.id === accId)?.name ?? "Belum dipilih"}</span>
                    <span className="tabular-nums">{formatMoney(v)}</span>
                  </div>
                ))}
              </div>
            )}
            <FormMessage error={state.error} ok={state.ok} okText="Rencana tersimpan." />
            <SubmitButton>Simpan rencana</SubmitButton>
          </section>
        </aside>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Transaksi berulang
// ---------------------------------------------------------------------------

function DueItem({ r, account }: { r: Recurring; account?: Account }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <li className="flex flex-col gap-2 rounded-[20px] bg-card p-4 sm:flex-row sm:items-center">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium">{r.name}</span>
        <span className="text-[13px] text-subtle">
          {formatShort(r.next_on)} · {account?.name ?? "?"} ·{" "}
          <span className={cn("font-semibold", r.type === "income" ? "text-success" : "text-foreground")}>
            {r.type === "income" ? "+" : "−"}
            {formatMoney(r.amount, account?.currency ?? "IDR")}
          </span>
        </span>
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setError((await recordRecurring(r.id)).error))}
          className="flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60"
        >
          <Check className="size-4" aria-hidden /> Catat
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setError((await skipRecurring(r.id)).error))}
          className="flex h-11 items-center gap-1.5 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          <SkipForward className="size-4" aria-hidden /> Lewati
        </button>
      </div>
      <FormMessage error={error} />
    </li>
  );
}

/** Jadwal berulang yang sudah jatuh tempo (≤ hari ini) — dicatat dengan satu ketukan. */
export function DueRecurring({ items, accounts }: { items: Recurring[]; accounts: Account[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="due-h" className="flex flex-col gap-3">
      <h2 id="due-h" className="flex items-center gap-2 text-2xl font-medium">
        <CalendarClock className="size-6 text-primary" aria-hidden /> Jatuh tempo
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((r) => (
          <DueItem key={`${r.id}-${r.next_on}`} r={r} account={accounts.find((a) => a.id === r.account_id)} />
        ))}
      </ul>
    </section>
  );
}

export function RecurringManager({ items, accounts, categories }: { items: Recurring[]; accounts: Account[]; categories: Category[] }) {
  const [formKey, setFormKey] = useState(0);
  const [type, setType] = useState<"expense" | "income">("expense");
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await createRecurring(prev, fd);
    if (res.ok) setFormKey((k) => k + 1);
    return res;
  }, {});
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const active = accounts.filter((a) => !a.archived);

  return (
    <div className="flex flex-col gap-4">
      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((r) => {
            const acc = accounts.find((a) => a.id === r.account_id);
            const cat = categories.find((c) => c.id === r.category_id);
            return (
              <li key={r.id} className="flex items-center gap-3 rounded-[20px] bg-background p-4">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-medium">{r.name}</span>
                  <span className="text-[13px] text-subtle">
                    Tiap tgl {r.day_of_month} · {cat?.name ?? "Tanpa kategori"} · {acc?.name ?? "?"} · berikutnya {formatShort(r.next_on)}
                  </span>
                </span>
                <span className={cn("shrink-0 text-[15px] font-semibold tabular-nums", r.type === "income" && "text-success")}>
                  {r.type === "income" ? "+" : "−"}
                  {formatMoney(r.amount, acc?.currency ?? "IDR")}
                </span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => start(async () => setError((await deleteRecurring(r.id)).error))}
                  aria-label={`Hapus jadwal ${r.name}`}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-warm outline-none hover:bg-warm-soft focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <FormMessage error={error} />
      <form key={formKey} action={action} className="grid gap-4 rounded-[20px] border-[1.5px] border-dashed p-4 sm:grid-cols-2">
        <h3 className="font-heading text-lg font-medium sm:col-span-2">Jadwal baru</h3>
        <Field label="Nama" htmlFor="rec-name">
          <input id="rec-name" name="name" required maxLength={60} placeholder="mis. Member gym" className={inputClass} />
        </Field>
        <Field label="Jenis" htmlFor="rec-type">
          <select id="rec-type" name="type" value={type} onChange={(e) => setType(e.target.value as "expense" | "income")} className={inputClass}>
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
          </select>
        </Field>
        <Field label="Nominal (mata uang rekening)" htmlFor="rec-amount">
          <input id="rec-amount" name="amount" required inputMode="decimal" placeholder="mis. 300.000" className={inputClass} />
        </Field>
        <Field label="Tanggal tiap bulan" htmlFor="rec-day">
          <input id="rec-day" name="day_of_month" type="number" min={1} max={31} required defaultValue={1} className={inputClass} />
        </Field>
        <Field label="Rekening" htmlFor="rec-account">
          <select id="rec-account" name="account_id" required className={inputClass}>
            {active.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.currency}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kategori" htmlFor="rec-category">
          <select id="rec-category" name="category_id" required className={inputClass} key={type}>
            {categories
              .filter((c) => c.kind === type && !c.archived)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.grp ? ` (${GROUP_LABEL[c.grp]})` : ""}
                </option>
              ))}
          </select>
        </Field>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <FormMessage error={state.error} ok={state.ok} okText="Jadwal ditambahkan." />
          <SubmitButton className="w-fit">
            <Plus className="size-4" aria-hidden /> Tambah jadwal
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
