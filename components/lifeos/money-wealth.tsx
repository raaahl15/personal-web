"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Archive, ArchiveRestore, Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  createDebt,
  createGoal,
  deleteDebt,
  deleteGoal,
  deleteValuation,
  recordSnapshot,
  saveValuation,
  saveWealthTarget,
  setDebtSettled,
  setGoalArchived,
  setValuationArchived,
} from "@/app/(private)/app/money/wealth-actions";
import type { ActionResult } from "@/lib/lifeos/action-utils";
import { formatShort } from "@/lib/lifeos/dates";
import {
  VALUATION_CLASS_LABEL,
  formatMoney,
  type Account,
  type Category,
  type Currency,
  type Debt,
  type Valuation,
  type ValuationClass,
} from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";
import { Field, FormMessage, Sheet, SubmitButton, inputClass, type SheetHandle } from "./ui";

/** Perbarui snapshot bulan ini sekali saat halaman Kekayaan dibuka (nilai dihitung di server). */
export function SnapshotRecorder() {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    // Pelengkap: gagal (offline dsb.) diabaikan — dicoba lagi saat halaman dibuka berikutnya.
    recordSnapshot().catch(() => {});
  }, []);
  return null;
}

function MoneyField({ id, name, label, currency, defaultValue }: { id: string; name: string; label: string; currency: Currency; defaultValue?: number | null }) {
  const [v, setV] = useState(defaultValue ? (currency === "IDR" ? new Intl.NumberFormat("id-ID").format(defaultValue) : String(defaultValue)) : "");
  return (
    <div className="flex h-12 items-center gap-2 rounded-[14px] border-[1.5px] bg-background px-4 focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/20">
      <span aria-hidden className="font-semibold text-subtle">
        {currency === "IDR" ? "Rp" : "$"}
      </span>
      <input
        id={id}
        name={name}
        aria-label={label}
        inputMode={currency === "IDR" ? "numeric" : "decimal"}
        autoComplete="off"
        placeholder="0"
        value={v}
        onChange={(e) => {
          if (currency !== "IDR") return setV(e.target.value.replace(/[^\d.,]/g, ""));
          const d = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
          setV(d ? new Intl.NumberFormat("id-ID").format(Number(d)) : "");
        }}
        className="w-full min-w-0 bg-transparent tabular-nums outline-none placeholder:text-subtle"
      />
    </div>
  );
}

function ConfirmDelete({ onConfirm, label }: { onConfirm: () => Promise<ActionResult>; label: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm) return setConfirm(true);
          start(async () => setError((await onConfirm()).error));
        }}
        onBlur={() => setConfirm(false)}
        aria-label={confirm ? `Yakin hapus ${label}?` : `Hapus ${label}`}
        className={cn(
          "flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
          confirm ? "bg-warm text-white" : "text-warm hover:bg-warm-soft",
        )}
      >
        <Trash2 className="size-4" aria-hidden />
        {confirm && "Yakin?"}
      </button>
      <FormMessage error={error} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Target kekayaan
// ---------------------------------------------------------------------------

export function WealthTargetForm({ target }: { target: number | null }) {
  const [state, action] = useActionState<ActionResult, FormData>(saveWealthTarget, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="wealth-target" className="text-sm font-medium">
        Target kekayaan bersih
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <MoneyField id="wealth-target" name="wealth_target" label="Target kekayaan bersih" currency="IDR" defaultValue={target} />
        <SubmitButton variant="outline" className="h-12 shrink-0 px-5 text-sm">
          Simpan target
        </SubmitButton>
      </div>
      <FormMessage error={state.error} ok={state.ok} okText="Target tersimpan." />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Aset non-kas
// ---------------------------------------------------------------------------

function ValuationFields({ v, prefix }: { v?: Valuation; prefix: string }) {
  const [cur, setCur] = useState<Currency>(v?.currency ?? "IDR");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nama aset" htmlFor={`${prefix}-name`} className="sm:col-span-2">
        <input id={`${prefix}-name`} name="name" required maxLength={80} defaultValue={v?.name} placeholder="mis. Tabungan emas, Reksa dana pasar uang" className={inputClass} />
      </Field>
      <Field label="Kelas" htmlFor={`${prefix}-class`}>
        <select id={`${prefix}-class`} name="class" defaultValue={v?.class ?? "gold"} className={inputClass}>
          {(Object.keys(VALUATION_CLASS_LABEL) as ValuationClass[]).map((k) => (
            <option key={k} value={k}>
              {VALUATION_CLASS_LABEL[k]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Mata uang" htmlFor={`${prefix}-cur`}>
        <select id={`${prefix}-cur`} name="currency" value={cur} onChange={(e) => setCur(e.target.value as Currency)} className={inputClass}>
          <option value="IDR">IDR</option>
          <option value="USD">USD</option>
        </select>
      </Field>
      <Field label="Nilai saat ini" htmlFor={`${prefix}-value`} hint="Tanggal penilaian otomatis hari ini." className="sm:col-span-2">
        <MoneyField key={cur} id={`${prefix}-value`} name="value" label="Nilai saat ini" currency={cur} defaultValue={v?.currency === cur ? v?.value : null} />
      </Field>
      <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
        <input type="checkbox" name="liquid" defaultChecked={v?.liquid ?? false} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
        <span className="flex flex-col">
          <span className="text-sm font-medium">Likuid</span>
          <span className="text-[13px] text-subtle">Bisa dicairkan cepat (mis. reksa dana pasar uang). Biarkan mati untuk emas fisik, BPJS, properti.</span>
        </span>
      </label>
      <Field label="Catatan (opsional)" htmlFor={`${prefix}-note`} className="sm:col-span-2">
        <input id={`${prefix}-note`} name="note" maxLength={300} defaultValue={v?.note ?? ""} className={inputClass} />
      </Field>
    </div>
  );
}

function ValuationRow({ v, rate }: { v: Valuation; rate: number | null }) {
  const sheet = useRef<SheetHandle>(null);
  const [state, action] = useActionState<ActionResult, FormData>(saveValuation.bind(null, v.id), {});
  const [pending, start] = useTransition();
  return (
    <li className={cn("flex items-center gap-3 rounded-[20px] bg-card p-4", v.archived && "opacity-60")}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium">{v.name}</span>
        <span className="text-[13px] text-subtle">
          {VALUATION_CLASS_LABEL[v.class]} · {v.liquid ? "likuid" : "non-likuid"} · dinilai {formatShort(v.valued_on)}
          {v.archived && " · diarsipkan"}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="text-[15px] font-semibold tabular-nums">{formatMoney(v.value, v.currency)}</span>
        {v.currency === "USD" && rate && <span className="text-[12px] text-subtle tabular-nums">≈ {formatMoney(v.value * rate)}</span>}
      </span>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className="h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        Perbarui
      </button>
      <Sheet ref={sheet} title={v.name} wide>
        <div className="flex flex-col gap-6">
          <form action={action} className="flex flex-col gap-4">
            <ValuationFields v={v} prefix={`val-${v.id}`} />
            <FormMessage error={state.error} ok={state.ok} okText="Nilai diperbarui." />
            <SubmitButton>Simpan</SubmitButton>
          </form>
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => void (await setValuationArchived(v.id, !v.archived)))}
              className="flex h-11 items-center gap-2 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              {v.archived ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
              {v.archived ? "Aktifkan lagi" : "Arsipkan (sudah dijual)"}
            </button>
            <ConfirmDelete label={v.name} onConfirm={() => deleteValuation(v.id)} />
          </div>
        </div>
      </Sheet>
    </li>
  );
}

export function ValuationManager({ items, rate }: { items: Valuation[]; rate: number | null }) {
  const [formKey, setFormKey] = useState(0);
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await saveValuation(null, prev, fd);
    if (res.ok) setFormKey((k) => k + 1);
    return res;
  }, {});
  return (
    <div className="flex flex-col gap-3">
      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((v) => (
            <ValuationRow key={v.id} v={v} rate={rate} />
          ))}
        </ul>
      )}
      <details className="rounded-[20px] border-[1.5px] border-dashed p-4">
        <summary className="flex cursor-pointer items-center gap-2 rounded-full text-[15px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Plus className="size-4" aria-hidden /> Tambah aset
        </summary>
        <form key={formKey} action={action} className="mt-4 flex flex-col gap-4">
          <ValuationFields prefix="val-new" />
          <FormMessage error={state.error} ok={state.ok} okText="Aset ditambahkan." />
          <SubmitButton className="w-fit">Simpan aset</SubmitButton>
        </form>
      </details>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Piutang & utang
// ---------------------------------------------------------------------------

function DebtRow({ d, today }: { d: Debt; today: string }) {
  const [pending, start] = useTransition();
  const overdue = !d.settled_on && d.due_on && d.due_on < today;
  return (
    <li className={cn("flex flex-col gap-3 rounded-[20px] bg-card p-4 sm:flex-row sm:items-center", d.settled_on && "opacity-60")}>
      {/* HP: nama + jumlah di atas, tombol di bawah (tidak berdesakan). */}
      <div className="flex min-w-0 flex-1 items-start justify-between gap-3 sm:items-center">
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[15px] font-medium">{d.person}</span>
          <span className={cn("text-[13px] text-subtle", overdue && "font-semibold text-warm")}>
            {d.settled_on ? `Lunas ${formatShort(d.settled_on)}` : d.due_on ? `${overdue ? "Lewat tempo" : "Jatuh tempo"} ${formatShort(d.due_on)}` : "Tanpa tenggat"}
            {d.note ? ` · ${d.note}` : ""}
          </span>
        </span>
        <span className="shrink-0 text-[15px] font-semibold tabular-nums">{formatMoney(d.amount, d.currency)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => void (await setDebtSettled(d.id, !d.settled_on)))}
          className={cn(
            "flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
            d.settled_on ? "border-[1.5px] hover:bg-muted" : "bg-success-soft text-success hover:brightness-95",
          )}
        >
          {d.settled_on ? <RotateCcw className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {d.settled_on ? "Batal lunas" : "Lunas"}
        </button>
        <ConfirmDelete label={d.person} onConfirm={() => deleteDebt(d.id)} />
      </div>
    </li>
  );
}

export function DebtManager({ debts, today }: { debts: Debt[]; today: string }) {
  const [formKey, setFormKey] = useState(0);
  const [cur, setCur] = useState<Currency>("IDR");
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await createDebt(prev, fd);
    if (res.ok) setFormKey((k) => k + 1);
    return res;
  }, {});
  const groups = [
    { dir: "receivable" as const, title: "Piutang", hint: "Uang kamu yang dipinjam orang lain — dihitung sebagai aset." },
    { dir: "payable" as const, title: "Utang", hint: "Uang yang kamu pinjam — mengurangi kekayaan bersih." },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {groups.map((g) => {
          const items = debts.filter((d) => d.direction === g.dir);
          return (
            <section key={g.dir} aria-labelledby={`debt-${g.dir}`} className="flex flex-col gap-3">
              <div>
                <h3 id={`debt-${g.dir}`} className="font-heading text-lg font-medium">
                  {g.title}
                </h3>
                <p className="text-[13px] text-subtle">{g.hint}</p>
              </div>
              {items.length ? (
                <ul className="flex flex-col gap-2">
                  {items.map((d) => (
                    <DebtRow key={d.id} d={d} today={today} />
                  ))}
                </ul>
              ) : (
                <p className="rounded-[20px] bg-card p-4 text-[15px] text-muted-foreground">Tidak ada.</p>
              )}
            </section>
          );
        })}
      </div>
      <details className="rounded-[20px] border-[1.5px] border-dashed p-4">
        <summary className="flex cursor-pointer items-center gap-2 rounded-full text-[15px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Plus className="size-4" aria-hidden /> Catat piutang / utang
        </summary>
        <form key={formKey} action={action} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Jenis" htmlFor="debt-dir">
            <select id="debt-dir" name="direction" defaultValue="receivable" className={inputClass}>
              <option value="receivable">Piutang (orang berutang padaku)</option>
              <option value="payable">Utang (aku berutang)</option>
            </select>
          </Field>
          <Field label="Nama orang / pihak" htmlFor="debt-person">
            <input id="debt-person" name="person" required maxLength={80} className={inputClass} />
          </Field>
          <Field label="Mata uang" htmlFor="debt-cur">
            <select id="debt-cur" name="currency" value={cur} onChange={(e) => setCur(e.target.value as Currency)} className={inputClass}>
              <option value="IDR">IDR</option>
              <option value="USD">USD</option>
            </select>
          </Field>
          <Field label="Jumlah" htmlFor="debt-amount">
            <MoneyField key={cur} id="debt-amount" name="amount" label="Jumlah" currency={cur} />
          </Field>
          <Field label="Jatuh tempo (opsional)" htmlFor="debt-due">
            <input id="debt-due" name="due_on" type="date" className={inputClass} />
          </Field>
          <Field label="Catatan (opsional)" htmlFor="debt-note">
            <input id="debt-note" name="note" maxLength={300} className={inputClass} />
          </Field>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <FormMessage error={state.error} ok={state.ok} okText="Tercatat." />
            <SubmitButton className="w-fit">Simpan</SubmitButton>
          </div>
        </form>
      </details>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Target
// ---------------------------------------------------------------------------

export type GoalView = {
  id: string;
  name: string;
  kind: "savings" | "income";
  target: number;
  progress: number;
  start_on: string;
  deadline: string | null;
  daysLeft: number | null;
  perDay: number | null;
  linkLabel: string;
  archived: boolean;
};

export function GoalCard({ g }: { g: GoalView }) {
  const [pending, start] = useTransition();
  const pct = Math.round((g.progress / g.target) * 100);
  const done = g.progress >= g.target;
  return (
    <li className={cn("flex flex-col gap-3 rounded-[28px] bg-card p-5 sm:p-6", g.archived && "opacity-60")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-heading text-lg font-medium">{g.name}</h3>
          <p className="text-[13px] text-subtle">
            {g.kind === "savings" ? "Tabungan" : "Pemasukan"} · {g.linkLabel}
            {g.deadline ? ` · s.d. ${formatShort(g.deadline)}` : ""}
          </p>
        </div>
        <span className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-semibold", done ? "bg-success-soft text-success" : "bg-primary-soft")}>
          {done ? "Tercapai" : `${pct}%`}
        </span>
      </div>
      <div
        role="meter"
        aria-label={`${g.name}: ${formatMoney(g.progress)} dari ${formatMoney(g.target)}`}
        aria-valuenow={Math.min(pct, 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 overflow-hidden rounded-full bg-muted"
      >
        <span className={cn("block h-full rounded-full", done ? "bg-success" : "bg-primary")} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className="text-[15px] tabular-nums">
        <strong className="font-semibold">{formatMoney(g.progress)}</strong> <span className="text-subtle">dari {formatMoney(g.target)}</span>
      </p>
      {!done && g.daysLeft != null && (
        <p className={cn("text-[13px]", g.daysLeft < 0 ? "font-semibold text-warm" : "text-muted-foreground")}>
          {g.daysLeft < 0
            ? `Tenggat lewat ${-g.daysLeft} hari — kurang ${formatMoney(g.target - g.progress)}`
            : `${g.daysLeft} hari lagi · butuh ${formatMoney(Math.ceil(g.perDay ?? 0))}/hari`}
        </p>
      )}
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => void (await setGoalArchived(g.id, !g.archived)))}
          className="flex h-11 items-center gap-1.5 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          {g.archived ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
          {g.archived ? "Aktifkan lagi" : "Arsipkan"}
        </button>
        <ConfirmDelete label={g.name} onConfirm={() => deleteGoal(g.id)} />
      </div>
    </li>
  );
}

export function GoalForm({ accounts, categories, today }: { accounts: Account[]; categories: Category[]; today: string }) {
  const [formKey, setFormKey] = useState(0);
  const [kind, setKind] = useState<"savings" | "income">("savings");
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await createGoal(prev, fd);
    if (res.ok) setFormKey((k) => k + 1);
    return res;
  }, {});
  return (
    <form key={formKey} action={action} className="grid gap-4 rounded-[28px] border-[1.5px] border-dashed p-5 sm:grid-cols-2">
      <h2 className="font-heading text-xl font-medium sm:col-span-2">Target baru</h2>
      <Field label="Nama" htmlFor="goal-name">
        <input id="goal-name" name="name" required maxLength={80} placeholder="mis. Dana darurat, Side hustle Desember" className={inputClass} />
      </Field>
      <Field label="Jenis" htmlFor="goal-kind">
        <select id="goal-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as "savings" | "income")} className={inputClass}>
          <option value="savings">Tabungan — progres = saldo rekening</option>
          <option value="income">Pemasukan — progres = uang masuk dari sumber</option>
        </select>
      </Field>
      <Field label="Nominal target" htmlFor="goal-target">
        <MoneyField id="goal-target" name="target" label="Nominal target" currency="IDR" />
      </Field>
      {kind === "savings" ? (
        <Field label="Rekening tabungan" htmlFor="goal-account">
          <select id="goal-account" name="account_id" required className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.currency}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <Field label="Sumber pemasukan" htmlFor="goal-category">
          <select id="goal-category" name="category_id" required className={inputClass}>
            {categories
              .filter((c) => c.kind === "income" && !c.archived)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
      )}
      <Field label="Mulai" htmlFor="goal-start" hint={kind === "income" ? "Pemasukan dihitung sejak tanggal ini." : undefined}>
        <input id="goal-start" name="start_on" type="date" required defaultValue={today} className={inputClass} />
      </Field>
      <Field label="Tenggat (opsional)" htmlFor="goal-deadline">
        <input id="goal-deadline" name="deadline" type="date" className={inputClass} />
      </Field>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <FormMessage error={state.error} ok={state.ok} okText="Target ditambahkan." />
        <SubmitButton className="w-fit">
          <Plus className="size-4" aria-hidden /> Tambah target
        </SubmitButton>
      </div>
    </form>
  );
}
