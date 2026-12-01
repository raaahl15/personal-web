"use client";

import { useActionState, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Archive, ArchiveRestore, Check, Plus, Scale, Trash2 } from "lucide-react";
import {
  createAccount,
  createCategory,
  deleteAccount,
  deleteTransaction,
  reconcileAccount,
  saveMoneySettings,
  saveTransaction,
  saveUsdRate,
  setAccountArchived,
  setCategoryArchived,
  setTransactionChecked,
  updateAccount,
  updateCategory,
} from "@/app/(private)/app/money/actions";
import type { ActionResult } from "@/lib/lifeos/action-utils";
import { formatShort } from "@/lib/lifeos/dates";
import {
  ACCOUNT_TYPE_LABEL,
  GROUP_LABEL,
  KIND_LABEL,
  TXN_LABEL,
  formatMoney,
  type Account,
  type AccountType,
  type Category,
  type CategoryKind,
  type Currency,
  type MoneySettings,
  type Transaction,
  type TxnType,
} from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";
import { Field, FormMessage, Sheet, SubmitButton, inputClass, type SheetHandle } from "./ui";

type Lookups = { accounts: Account[]; categories: Category[]; today: string };

const SWATCHES = ["#1e7dff", "#0a3b7a", "#5caeff", "#97c9ff", "#4ade80", "#fb923c"];

/** Ketik "25000" → tampil "25.000" (IDR). USD dibiarkan apa adanya (desimal). */
function AmountInput({
  name,
  currency,
  defaultValue,
  id,
  large,
  allowNegative,
  label,
}: {
  name: string;
  currency: Currency;
  defaultValue?: number | null;
  id: string;
  large?: boolean;
  allowNegative?: boolean;
  label: string;
}) {
  const initial =
    defaultValue == null ? "" : currency === "IDR" ? new Intl.NumberFormat("id-ID").format(defaultValue) : String(defaultValue);
  const [value, setValue] = useState(initial);
  return (
    <div className={cn("flex items-center gap-2 rounded-[14px] border-[1.5px] bg-background px-4 focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/20", large ? "h-16" : "h-12")}>
      <span aria-hidden className={cn("font-semibold text-subtle", large ? "text-xl" : "text-base")}>
        {currency === "IDR" ? "Rp" : "$"}
      </span>
      <input
        id={id}
        name={name}
        aria-label={label}
        inputMode={currency === "IDR" && !allowNegative ? "numeric" : "decimal"}
        autoComplete="off"
        placeholder="0"
        value={value}
        onChange={(e) => {
          const raw = e.target.value;
          if (currency !== "IDR") return setValue(raw.replace(/[^\d.,-]/g, ""));
          const neg = allowNegative && raw.trim().startsWith("-");
          const digits = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
          setValue((neg ? "-" : "") + (digits ? new Intl.NumberFormat("id-ID").format(Number(digits)) : ""));
        }}
        className={cn("w-full min-w-0 bg-transparent outline-none placeholder:text-subtle", large ? "text-3xl font-semibold tabular-nums" : "text-base tabular-nums")}
      />
    </div>
  );
}

function ColorPicker({ name, defaultValue, idPrefix }: { name: string; defaultValue: string; idPrefix: string }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <fieldset className="flex items-center gap-1">
      <legend className="sr-only">Warna</legend>
      <input type="hidden" name={name} value={value} />
      {SWATCHES.map((c) => (
        <label key={c} className="grid size-9 cursor-pointer place-items-center rounded-full has-focus-visible:ring-2 has-focus-visible:ring-ring">
          <input type="radio" name={`${idPrefix}-swatch`} checked={value.toLowerCase() === c} onChange={() => setValue(c)} className="sr-only" aria-label={`Warna ${c}`} />
          <span aria-hidden className="size-6 rounded-full" style={{ backgroundColor: c, boxShadow: value.toLowerCase() === c ? `0 0 0 2px var(--card), 0 0 0 4px ${c}` : undefined }} />
        </label>
      ))}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Form transaksi (tambah & ubah)
// ---------------------------------------------------------------------------

const TYPE_OPTIONS: { v: Exclude<TxnType, "adjustment">; label: string; Icon: typeof ArrowUpRight }[] = [
  { v: "expense", label: "Pengeluaran", Icon: ArrowUpRight },
  { v: "income", label: "Pemasukan", Icon: ArrowDownLeft },
  { v: "transfer", label: "Transfer", Icon: ArrowLeftRight },
];

function TransactionForm({ txn, lookups, onDone }: { txn?: Transaction; lookups: Lookups; onDone?: () => void }) {
  const { accounts, categories, today } = lookups;
  const active = accounts.filter((a) => !a.archived || a.id === txn?.account_id || a.id === txn?.to_account_id);
  const [formKey, setFormKey] = useState(0);
  const [categoryId, setCategoryId] = useState(txn?.category_id ?? "");
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await saveTransaction(txn?.id ?? null, prev, fd);
    if (res.ok && !txn) {
      setFormKey((k) => k + 1); // kosongkan nominal & catatan, pertahankan jenis/rekening
      setCategoryId("");
    }
    if (res.ok) onDone?.();
    return res;
  }, {});
  const [type, setType] = useState<Exclude<TxnType, "adjustment">>(txn && txn.type !== "adjustment" ? txn.type : "expense");
  const [accountId, setAccountId] = useState(txn?.account_id ?? active[0]?.id ?? "");
  const [toChoice, setToAccountId] = useState(txn?.to_account_id ?? "");
  // Rekening tujuan tidak boleh sama dengan asal → pakai rekening lain pertama bila bentrok/kosong.
  const toAccountId = toChoice && toChoice !== accountId ? toChoice : (active.find((a) => a.id !== accountId)?.id ?? "");
  const prefix = txn ? `edit-${txn.id}` : "new";

  const from = accounts.find((a) => a.id === accountId);
  const to = accounts.find((a) => a.id === toAccountId);
  const kind: CategoryKind = type === "income" ? "income" : type === "expense" ? "expense" : "savings";
  const options = categories.filter((c) => c.kind === kind && (!c.archived || c.id === txn?.category_id));
  const groups = kind === "expense" ? (["needs", "wants"] as const).map((g) => ({ g, items: options.filter((c) => c.grp === g) })) : [{ g: kind, items: options }];

  if (!accounts.length) return <p className="text-[15px] text-muted-foreground">Tambahkan rekening dulu di Money → Pengaturan.</p>;

  return (
    <form action={action} className="flex flex-col gap-5" key={formKey}>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="category_id" value={categoryId} />
      <div role="radiogroup" aria-label="Jenis transaksi" className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
        {TYPE_OPTIONS.map(({ v, label, Icon }) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={type === v}
            onClick={() => {
              setType(v);
              setCategoryId("");
            }}
            className={cn(
              "flex h-11 items-center justify-center gap-1.5 rounded-full text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
              type === v && "bg-card font-semibold text-foreground shadow-sm",
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      <Field label={type === "transfer" ? "Jumlah keluar" : "Nominal"} htmlFor={`${prefix}-amount`}>
        <AmountInput id={`${prefix}-amount`} name="amount" label="Nominal" currency={from?.currency ?? "IDR"} defaultValue={txn?.amount} large />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={type === "transfer" ? "Dari rekening" : "Rekening"} htmlFor={`${prefix}-account`}>
          <select id={`${prefix}-account`} name="account_id" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            {active.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.currency}
              </option>
            ))}
          </select>
        </Field>
        {type === "transfer" ? (
          <Field label="Ke rekening" htmlFor={`${prefix}-to`}>
            <select id={`${prefix}-to`} name="to_account_id" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} className={inputClass}>
              {active
                .filter((a) => a.id !== accountId)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.currency}
                  </option>
                ))}
            </select>
          </Field>
        ) : (
          <Field label="Tanggal" htmlFor={`${prefix}-date`}>
            <input id={`${prefix}-date`} name="occurred_on" type="date" required defaultValue={txn?.occurred_on ?? today} className={inputClass} />
          </Field>
        )}
      </div>

      {type === "transfer" && from && to && from.currency !== to.currency && (
        <Field label={`Jumlah masuk (${to.currency})`} htmlFor={`${prefix}-to-amount`} hint="Beda mata uang — kurs dihitung dari dua jumlah ini.">
          <AmountInput id={`${prefix}-to-amount`} name="to_amount" label={`Jumlah masuk dalam ${to.currency}`} currency={to.currency} defaultValue={txn?.to_amount} />
        </Field>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">
          {type === "transfer" ? "Pos tabungan (opsional)" : "Kategori"}
        </legend>
        {groups.map(({ g, items }) => (
          <div key={g} className="flex flex-col gap-2">
            {kind === "expense" && <span className="text-xs font-semibold tracking-wide text-subtle uppercase">{GROUP_LABEL[g as "needs" | "wants"]}</span>}
            <div className="flex flex-wrap gap-2">
              {items.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={categoryId === c.id}
                  onClick={() => setCategoryId(categoryId === c.id && type === "transfer" ? "" : c.id)}
                  className={cn(
                    "flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    categoryId === c.id ? "border-transparent bg-foreground font-semibold text-background" : "bg-card hover:bg-muted",
                  )}
                >
                  <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.name}
                </button>
              ))}
              {!items.length && <span className="text-sm text-subtle">Belum ada — tambahkan di Pengaturan Money.</span>}
            </div>
          </div>
        ))}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        {type === "transfer" && (
          <Field label="Tanggal" htmlFor={`${prefix}-date`}>
            <input id={`${prefix}-date`} name="occurred_on" type="date" required defaultValue={txn?.occurred_on ?? today} className={inputClass} />
          </Field>
        )}
        <Field label="Catatan (opsional)" htmlFor={`${prefix}-note`} className={type === "transfer" ? "" : "sm:col-span-2"}>
          <input id={`${prefix}-note`} name="note" maxLength={300} defaultValue={txn?.note ?? ""} placeholder="mis. makan siang kantin" className={inputClass} />
        </Field>
      </div>

      <FormMessage error={state.error} ok={state.ok && !txn} okText="Tersimpan. Catat lagi?" />
      <SubmitButton>{txn ? "Simpan perubahan" : "Simpan transaksi"}</SubmitButton>
    </form>
  );
}

/** Tombol "Catat transaksi" + lembar form. */
export function QuickAddTransaction({ lookups, compact }: { lookups: Lookups; compact?: boolean }) {
  const sheet = useRef<SheetHandle>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className={cn(
          "flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          compact && "px-4",
        )}
      >
        <Plus className="size-5" aria-hidden /> Catat transaksi
      </button>
      <Sheet ref={sheet} title="Catat transaksi" wide>
        <TransactionForm lookups={lookups} />
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------------
// Daftar transaksi
// ---------------------------------------------------------------------------

function txnTitle(t: Transaction, lookups: Lookups) {
  const cat = lookups.categories.find((c) => c.id === t.category_id);
  if (t.type === "transfer") {
    const to = lookups.accounts.find((a) => a.id === t.to_account_id);
    return cat ? `${cat.name} · ke ${to?.name ?? "?"}` : `Transfer ke ${to?.name ?? "?"}`;
  }
  if (t.type === "adjustment") return "Penyesuaian saldo";
  return cat?.name ?? "Tanpa kategori";
}

function TransactionRow({ t, lookups }: { t: Transaction; lookups: Lookups }) {
  const sheet = useRef<SheetHandle>(null);
  const [checked, setChecked] = useOptimistic(t.checked);
  const [, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [error, setError] = useState<string>();
  const acc = lookups.accounts.find((a) => a.id === t.account_id);
  const cat = lookups.categories.find((c) => c.id === t.category_id);
  const cur = acc?.currency ?? "IDR";
  const sign = t.type === "income" || (t.type === "adjustment" && t.amount > 0) ? "+" : t.type === "transfer" ? "" : "−";
  const shown = formatMoney(Math.abs(t.amount), cur);

  return (
    <li className="flex items-center gap-3 rounded-[20px] bg-card p-3 pr-4">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={checked ? "Tandai belum dicek" : "Tandai sudah dicek"}
        onClick={() =>
          start(async () => {
            setChecked(!checked);
            await setTransactionChecked(t.id, !checked);
          })
        }
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring",
          checked ? "text-success" : "text-subtle hover:bg-muted",
        )}
      >
        <span className={cn("grid size-6 place-items-center rounded-full border-[1.5px]", checked && "border-success bg-success text-white")}>
          {checked && <Check className="size-4" aria-hidden />}
        </span>
      </button>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: cat?.color ?? "var(--subtle)" }} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-medium">{txnTitle(t, lookups)}</span>
          <span className="truncate text-[13px] text-subtle">
            {acc?.name ?? "?"}
            {t.note ? ` · ${t.note}` : ""}
          </span>
        </span>
        <span className={cn("shrink-0 text-[15px] font-semibold tabular-nums", sign === "+" && "text-success")}>
          {sign}
          {shown}
        </span>
      </button>
      <Sheet ref={sheet} title={t.type === "adjustment" ? "Penyesuaian saldo" : `Ubah ${TXN_LABEL[t.type].toLowerCase()}`} wide>
        <div className="flex flex-col gap-6">
          {t.type === "adjustment" ? (
            <p className="text-[15px] text-muted-foreground">
              Koreksi otomatis dari “Cocokkan saldo” ({sign}
              {shown}, {formatShort(t.occurred_on)}). Hapus bila salah, lalu cocokkan ulang.
            </p>
          ) : (
            <TransactionForm txn={t} lookups={lookups} onDone={() => sheet.current?.close()} />
          )}
          <div className="flex flex-col gap-2 border-t pt-4">
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                if (!confirm) return setConfirm(true);
                startDelete(async () => {
                  const res = await deleteTransaction(t.id);
                  if (res.error) setError(res.error);
                  else sheet.current?.close();
                });
              }}
              onBlur={() => setConfirm(false)}
              className={cn(
                "flex h-11 w-fit items-center gap-2 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
                confirm ? "bg-warm text-white" : "text-warm hover:bg-warm-soft",
              )}
            >
              <Trash2 className="size-4" aria-hidden /> {confirm ? "Yakin hapus?" : "Hapus transaksi"}
            </button>
            <FormMessage error={error} />
          </div>
        </div>
      </Sheet>
    </li>
  );
}

export function TransactionList({ transactions, lookups, empty }: { transactions: Transaction[]; lookups: Lookups; empty: string }) {
  const byDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of transactions) map.set(t.occurred_on, [...(map.get(t.occurred_on) ?? []), t]);
    return [...map.entries()];
  }, [transactions]);

  if (!transactions.length) return <p className="rounded-[20px] bg-card p-6 text-[15px] text-muted-foreground">{empty}</p>;
  return (
    <div className="flex flex-col gap-5">
      {byDate.map(([date, items]) => (
        <section key={date} aria-label={formatShort(date)} className="flex flex-col gap-2">
          <h3 className="px-1 text-sm font-semibold text-subtle">{date === lookups.today ? "Hari ini" : formatShort(date)}</h3>
          <ul className="flex flex-col gap-2">
            {items.map((t) => (
              <TransactionRow key={`${t.id}-${t.checked}-${t.amount}-${t.category_id}-${t.occurred_on}`} t={t} lookups={lookups} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pengaturan: rekening
// ---------------------------------------------------------------------------

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint: string; defaultChecked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[14px] p-1">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
      <span className="flex flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-[13px] text-subtle">{hint}</span>
      </span>
    </label>
  );
}

function AccountFields({ account, prefix }: { account?: Account; prefix: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nama" htmlFor={`${prefix}-name`} className="sm:col-span-2">
        <input id={`${prefix}-name`} name="name" required maxLength={60} defaultValue={account?.name} placeholder="mis. Bank utama, GoPay" className={inputClass} />
      </Field>
      <Field label="Jenis" htmlFor={`${prefix}-type`}>
        <select id={`${prefix}-type`} name="type" defaultValue={account?.type ?? "bank"} className={inputClass}>
          {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((k) => (
            <option key={k} value={k}>
              {ACCOUNT_TYPE_LABEL[k]}
            </option>
          ))}
        </select>
      </Field>
      {!account && (
        <Field label="Mata uang" htmlFor={`${prefix}-cur`}>
          <select id={`${prefix}-cur`} name="currency" defaultValue="IDR" className={inputClass}>
            <option value="IDR">IDR (Rupiah)</option>
            <option value="USD">USD (Dolar AS)</option>
          </select>
        </Field>
      )}
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Toggle name="liquid" label="Likuid" hint="Bisa dipakai kapan saja (tabungan, e-wallet). Matikan untuk deposito berjangka dsb." defaultChecked={account?.liquid ?? true} />
        <Toggle name="is_custodial" label="Dana titipan" hint="Uang orang lain/organisasi yang kamu pegang — tampil, tapi tidak dihitung kekayaanmu." defaultChecked={account?.is_custodial} />
      </div>
    </div>
  );
}

function AccountRow({ account }: { account: Account }) {
  const sheet = useRef<SheetHandle>(null);
  const [state, action] = useActionState<ActionResult, FormData>(updateAccount.bind(null, account.id), {});
  const [recState, recAction] = useActionState<ActionResult, FormData>(reconcileAccount.bind(null, account.id), {});
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState(false);

  return (
    <li className={cn("flex items-center gap-3 rounded-[20px] bg-background p-4", account.archived && "opacity-60")}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium">{account.name}</span>
        <span className="text-[13px] text-subtle">
          {ACCOUNT_TYPE_LABEL[account.type]} · {account.currency}
          {account.is_custodial && " · titipan"}
          {!account.liquid && " · non-likuid"}
          {account.archived && " · diarsipkan"}
        </span>
      </span>
      <span className="shrink-0 text-[15px] font-semibold tabular-nums">{formatMoney(account.balance, account.currency)}</span>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className="h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        Atur
      </button>
      <Sheet ref={sheet} title={account.name} wide>
        <div className="flex flex-col gap-8">
          <form action={recAction} className="flex flex-col gap-3 rounded-[20px] bg-muted/60 p-4">
            <h3 className="flex items-center gap-2 font-heading text-lg font-medium">
              <Scale className="size-5" aria-hidden /> Cocokkan saldo
            </h3>
            <p className="text-[13px] text-subtle">
              Saldo menurut Life OS: <strong className="text-foreground">{formatMoney(account.balance, account.currency)}</strong>. Isi saldo di aplikasi bank —
              selisihnya dicatat sebagai penyesuaian.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <AmountInput id={`rec-${account.id}`} name="actual" label="Saldo asli" currency={account.currency} allowNegative />
              <SubmitButton className="shrink-0">Cocokkan</SubmitButton>
            </div>
            <FormMessage error={recState.error} ok={recState.ok} okText="Saldo sudah cocok." />
          </form>

          <form action={action} className="flex flex-col gap-4">
            <AccountFields account={account} prefix={`acc-${account.id}`} />
            <FormMessage error={state.error} ok={state.ok} okText="Tersimpan." />
            <SubmitButton>Simpan</SubmitButton>
          </form>

          <div className="flex flex-wrap gap-2 border-t pt-4">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => setError((await setAccountArchived(account.id, !account.archived)).error))}
              className="flex h-11 items-center gap-2 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              {account.archived ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
              {account.archived ? "Aktifkan lagi" : "Arsipkan"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!confirm) return setConfirm(true);
                start(async () => {
                  const res = await deleteAccount(account.id);
                  if (res.error) setError(res.error);
                  else sheet.current?.close();
                });
              }}
              onBlur={() => setConfirm(false)}
              className={cn(
                "flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
                confirm ? "bg-warm text-white" : "text-warm hover:bg-warm-soft",
              )}
            >
              <Trash2 className="size-4" aria-hidden /> {confirm ? "Yakin hapus?" : "Hapus"}
            </button>
          </div>
          <FormMessage error={error} />
        </div>
      </Sheet>
    </li>
  );
}

export function AccountManager({ accounts }: { accounts: Account[] }) {
  const [formKey, setFormKey] = useState(0);
  const [cur, setCur] = useState<Currency>("IDR");
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await createAccount(prev, fd);
    if (res.ok) {
      setFormKey((k) => k + 1);
      setCur("IDR");
    }
    return res;
  }, {});
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2">
        {accounts.map((a) => (
          <AccountRow key={`${a.id}-${a.name}-${a.archived}-${a.balance}-${a.type}-${a.liquid}-${a.is_custodial}`} account={a} />
        ))}
      </ul>
      <form key={formKey} action={action} onChange={(e) => {
        const t = e.target;
        if (t instanceof HTMLSelectElement && t.name === "currency") setCur(t.value as Currency);
      }} className="flex flex-col gap-4 rounded-[20px] border-[1.5px] border-dashed p-4">
        <h3 className="font-heading text-lg font-medium">Rekening baru</h3>
        <AccountFields prefix="acc-new" />
        <Field label="Saldo awal" htmlFor="acc-new-initial" hint="Saldo saat mulai dicatat di Life OS.">
          <AmountInput id="acc-new-initial" name="initial_balance" label="Saldo awal" currency={cur} />
        </Field>
        <FormMessage error={state.error} ok={state.ok} okText="Rekening ditambahkan." />
        <SubmitButton className="w-fit">
          <Plus className="size-4" aria-hidden /> Tambah rekening
        </SubmitButton>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pengaturan: kategori
// ---------------------------------------------------------------------------

function CategoryRow({ category }: { category: Category }) {
  const [state, action] = useActionState<ActionResult, FormData>(updateCategory.bind(null, category.id), {});
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <li className={cn("flex flex-col gap-2 rounded-[20px] bg-background p-3", category.archived && "opacity-60")}>
      <form action={action} className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <input type="hidden" name="kind" value={category.kind} />
        <label htmlFor={`cat-${category.id}`} className="sr-only">
          Nama kategori
        </label>
        <input id={`cat-${category.id}`} name="name" required maxLength={40} defaultValue={category.name} className={cn(inputClass, "bg-card lg:flex-1")} />
        {category.kind === "expense" && (
          <>
            <label htmlFor={`cat-grp-${category.id}`} className="sr-only">
              Kelompok
            </label>
            <select id={`cat-grp-${category.id}`} name="grp" defaultValue={category.grp ?? "needs"} className={cn(inputClass, "bg-card lg:w-40")}>
              <option value="needs">Kebutuhan</option>
              <option value="wants">Keinginan</option>
            </select>
          </>
        )}
        <ColorPicker name="color" defaultValue={category.color} idPrefix={`cat-${category.id}`} />
        <div className="flex items-center gap-2">
          <SubmitButton variant="outline" className="h-11 px-4 text-sm" pendingText="…">
            Simpan
          </SubmitButton>
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => setError((await setCategoryArchived(category.id, !category.archived)).error))}
            aria-label={category.archived ? `Aktifkan lagi ${category.name}` : `Arsipkan ${category.name}`}
            className="grid size-11 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            {category.archived ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
          </button>
        </div>
      </form>
      <FormMessage error={state.error ?? error} ok={state.ok} okText="Tersimpan." />
    </li>
  );
}

function NewCategory({ kind }: { kind: CategoryKind }) {
  const [formKey, setFormKey] = useState(0);
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await createCategory(prev, fd);
    if (res.ok) setFormKey((k) => k + 1);
    return res;
  }, {});
  return (
    <form key={formKey} action={action} className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-dashed p-3 lg:flex-row lg:items-center">
      <input type="hidden" name="kind" value={kind} />
      <label htmlFor={`cat-new-${kind}`} className="sr-only">
        {KIND_LABEL[kind]} baru
      </label>
      <input id={`cat-new-${kind}`} name="name" required maxLength={40} placeholder={`${KIND_LABEL[kind]} baru`} className={cn(inputClass, "lg:flex-1")} />
      {kind === "expense" && (
        <>
          <label htmlFor={`cat-new-grp`} className="sr-only">
            Kelompok
          </label>
          <select id="cat-new-grp" name="grp" defaultValue="needs" className={cn(inputClass, "lg:w-40")}>
            <option value="needs">Kebutuhan</option>
            <option value="wants">Keinginan</option>
          </select>
        </>
      )}
      <ColorPicker name="color" defaultValue="#1e7dff" idPrefix={`cat-new-${kind}`} />
      <SubmitButton className="h-11 px-4 text-sm" pendingText="…">
        <Plus className="size-4" aria-hidden /> Tambah
      </SubmitButton>
      <FormMessage error={state.error} />
    </form>
  );
}

export function CategoryManager({ categories }: { categories: Category[] }) {
  const sections: { kind: CategoryKind; title: string; hint: string }[] = [
    { kind: "income", title: "Sumber pemasukan", hint: "Gaji, freelance, tutor, part-time, dll." },
    { kind: "expense", title: "Kategori pengeluaran", hint: "Tiap kategori masuk kelompok Kebutuhan atau Keinginan (pola 50/30/20)." },
    { kind: "savings", title: "Pos tabungan", hint: "Dipakai saat transfer ke rekening tabungan, dan untuk rencana bulanan." },
  ];
  return (
    <div className="flex flex-col gap-8">
      {sections.map((s) => {
        const items = categories.filter((c) => c.kind === s.kind);
        return (
          <section key={s.kind} aria-labelledby={`cat-h-${s.kind}`} className="flex flex-col gap-3">
            <div>
              <h3 id={`cat-h-${s.kind}`} className="font-heading text-lg font-medium">
                {s.title}
              </h3>
              <p className="text-[13px] text-subtle">{s.hint}</p>
            </div>
            <ul className="flex flex-col gap-2">
              {(s.kind === "expense"
                ? [...items].sort((a, b) => (a.grp === b.grp ? a.position - b.position : a.grp === "needs" ? -1 : 1))
                : items
              ).map((c) => (
                <CategoryRow key={`${c.id}-${c.name}-${c.grp}-${c.color}-${c.archived}`} category={c} />
              ))}
            </ul>
            <NewCategory kind={s.kind} />
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pengaturan: umum & kurs
// ---------------------------------------------------------------------------

export function MoneySettingsForm({ settings }: { settings: MoneySettings }) {
  const [state, action] = useActionState<ActionResult, FormData>(saveMoneySettings, {});
  const [t, setT] = useState({ needs: settings.target_needs, wants: settings.target_wants, savings: settings.target_savings });
  const total = t.needs + t.wants + t.savings;
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Tanggal gajian" htmlFor="ms-payday" hint="Untuk hitung mundur ke gajian berikutnya.">
        <input id="ms-payday" name="payday_day" type="number" min={1} max={31} required defaultValue={settings.payday_day} className={cn(inputClass, "w-32")} />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Target komposisi (% dari pemasukan)</legend>
        <div className="grid grid-cols-3 gap-3">
          {(["needs", "wants", "savings"] as const).map((k) => (
            <Field key={k} label={GROUP_LABEL[k]} htmlFor={`ms-${k}`}>
              <input
                id={`ms-${k}`}
                name={`target_${k}`}
                type="number"
                min={0}
                max={100}
                required
                value={t[k]}
                onChange={(e) => setT({ ...t, [k]: Number(e.target.value) || 0 })}
                className={inputClass}
              />
            </Field>
          ))}
        </div>
        <p className={cn("text-[13px]", total === 100 ? "text-subtle" : "font-semibold text-warm")}>Total {total}% {total !== 100 && "— harus 100%"}</p>
      </fieldset>
      <FormMessage error={state.error} ok={state.ok} okText="Tersimpan." />
      <SubmitButton className="w-fit">Simpan</SubmitButton>
    </form>
  );
}

export function UsdRateForm({ rate }: { rate: { rate: number; date: string } | null }) {
  const [state, action] = useActionState<ActionResult, FormData>(saveUsdRate, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-[13px] text-subtle">
        {rate ? (
          <>
            Kurs terakhir: <strong className="text-foreground">{formatMoney(rate.rate)}</strong> per US$1 ({formatShort(rate.date)}). Dipakai untuk total dalam IDR.
          </>
        ) : (
          "Belum ada kurs — saldo USD tidak ikut dihitung di total IDR sampai kurs diisi."
        )}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <AmountInput id="usd-rate" name="rate" label="Kurs USD ke IDR hari ini" currency="IDR" />
        <SubmitButton className="shrink-0">Simpan kurs hari ini</SubmitButton>
      </div>
      <FormMessage error={state.error} ok={state.ok} okText="Kurs tersimpan." />
    </form>
  );
}
