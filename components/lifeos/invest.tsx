"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Plus, Trash2 } from "lucide-react";
import {
  deleteAsset,
  deleteTrade,
  saveAsset,
  saveTrade,
  setAssetArchived,
  updateAssetPrice,
} from "@/app/(private)/app/money/invest-actions";
import type { ActionResult } from "@/lib/lifeos/action-utils";
import { formatShort } from "@/lib/lifeos/dates";
import {
  ASSET_CLASS_LABEL,
  MODE_LABEL,
  formatPrice,
  formatQty,
  sideLabel,
  type AssetClass,
  type InvestAsset,
  type Side,
  type Trade,
} from "@/lib/lifeos/invest";
import { formatMoney, type Account, type Currency } from "@/lib/lifeos/money";
import { cn } from "@/lib/utils";
import { Field, FormMessage, Sheet, SubmitButton, inputClass, textareaClass, type SheetHandle } from "./ui";

export type InvestLookups = { assets: InvestAsset[]; accounts: Account[]; today: string };

const fmtNum = (n: number | null | undefined) => (n == null ? "" : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 8, useGrouping: false }).format(n));

/** Untung/rugi bertanda & berwarna (warna bukan satu-satunya penanda: ada tanda +/−). */
export function Pnl({ value, currency, className }: { value: number; currency: Currency; className?: string }) {
  const v = Math.abs(value) < 0.005 ? 0 : value;
  return (
    <span className={cn("tabular-nums", v > 0 && "text-success", v < 0 && "text-warm", className)}>
      {v > 0 ? "+" : v < 0 ? "−" : ""}
      {formatMoney(Math.abs(v), currency)}
    </span>
  );
}

function DecimalInput({ id, name, label, defaultValue, prefix, placeholder = "0" }: { id: string; name: string; label: string; defaultValue?: number | null; prefix?: string; placeholder?: string }) {
  return (
    <div className="flex h-12 items-center gap-2 rounded-[14px] border-[1.5px] bg-background px-4 focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/20">
      {prefix && (
        <span aria-hidden className="font-semibold text-subtle">
          {prefix}
        </span>
      )}
      <input
        id={id}
        name={name}
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        defaultValue={fmtNum(defaultValue)}
        className="w-full min-w-0 bg-transparent tabular-nums outline-none placeholder:text-subtle"
      />
    </div>
  );
}

function ConfirmDelete({ onConfirm, label, text }: { onConfirm: () => Promise<ActionResult>; label: string; text?: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col gap-2">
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
          "flex h-11 w-fit items-center gap-1.5 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
          confirm ? "bg-warm text-white" : "text-warm hover:bg-warm-soft",
        )}
      >
        <Trash2 className="size-4" aria-hidden />
        {confirm ? "Yakin hapus?" : (text ?? "Hapus")}
      </button>
      <FormMessage error={error} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form trade
// ---------------------------------------------------------------------------

function TradeForm({ trade, lookups, onDone }: { trade?: Trade; lookups: InvestLookups; onDone?: () => void }) {
  const assets = lookups.assets.filter((a) => !a.archived || a.id === trade?.asset_id);
  const [formKey, setFormKey] = useState(0);
  const [assetId, setAssetId] = useState(trade?.asset_id ?? assets[0]?.id ?? "");
  const [side, setSide] = useState<Side>(trade?.side ?? "buy");
  const asset = assets.find((a) => a.id === assetId);
  const cur = asset?.currency ?? "IDR";
  const accounts = lookups.accounts
    .filter((a) => a.currency === cur && (!a.archived || a.id === trade?.account_id))
    .sort((a, b) => Number(b.type === "broker") - Number(a.type === "broker"));
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await saveTrade(trade?.id ?? null, prev, fd);
    if (res.ok) {
      if (trade) onDone?.();
      else setFormKey((k) => k + 1);
    }
    return res;
  }, {});

  if (!assets.length) {
    return <p className="text-[15px] text-muted-foreground">Tambahkan aset dulu (bagian “Aset” di bawah), mis. BBCA, BTC, EURUSD.</p>;
  }
  const p = `trade-${trade?.id ?? "new"}`;
  return (
    <form key={formKey} action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Aset" htmlFor={`${p}-asset`}>
        <select id={`${p}-asset`} name="asset_id" value={assetId} onChange={(e) => setAssetId(e.target.value)} className={inputClass}>
          {assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.symbol} · {a.currency}
              {a.name ? ` — ${a.name}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Arah</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          {(["buy", "sell"] as const).map((s) => (
            <label
              key={s}
              className={cn(
                "flex h-10 cursor-pointer items-center justify-center rounded-full text-sm font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ring",
                side === s ? (s === "buy" ? "bg-success text-white" : "bg-warm text-white") : "text-muted-foreground",
              )}
            >
              <input type="radio" name="side" value={s} checked={side === s} onChange={() => setSide(s)} className="sr-only" />
              {sideLabel(s, asset?.mode ?? "spot")}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Rekening broker" htmlFor={`${p}-account`} className="sm:col-span-2">
        {accounts.length ? (
          <select key={cur} id={`${p}-account`} name="account_id" defaultValue={trade?.account_id} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {formatMoney(a.balance, a.currency)}
              </option>
            ))}
          </select>
        ) : (
          <p id={`${p}-account`} className="rounded-[14px] bg-warm-soft p-3 text-sm text-warm">
            Belum ada rekening {cur}.{" "}
            <Link href="/app/money/pengaturan" className="font-semibold underline underline-offset-4">
              Tambah rekening jenis Broker
            </Link>{" "}
            lalu isi saldonya (transfer dari rekening lain).
          </p>
        )}
      </Field>
      <Field
        label={asset?.mode === "margin" ? "Jumlah (lot)" : asset && asset.multiplier !== 1 ? `Jumlah (lot × ${formatQty(asset.multiplier)})` : "Jumlah (unit)"}
        htmlFor={`${p}-qty`}
        hint="Desimal pakai koma atau titik, mis. 0,05"
      >
        <DecimalInput key={`q-${formKey}`} id={`${p}-qty`} name="quantity" label="Jumlah" defaultValue={trade?.quantity} />
      </Field>
      <Field label={asset?.class === "forex" ? "Harga (kurs)" : "Harga per unit"} htmlFor={`${p}-price`} hint={asset && asset.multiplier !== 1 ? "Harga per lembar/unit, bukan per lot." : undefined}>
        <DecimalInput key={`p-${formKey}`} id={`${p}-price`} name="price" label="Harga per unit" defaultValue={trade?.price} prefix={asset?.class === "forex" ? undefined : cur === "IDR" ? "Rp" : "$"} />
      </Field>
      <Field label="Fee / komisi" htmlFor={`${p}-fee`}>
        <DecimalInput key={`f-${formKey}-${cur}`} id={`${p}-fee`} name="fee" label="Fee" defaultValue={trade?.fee || null} prefix={cur === "IDR" ? "Rp" : "$"} />
      </Field>
      <Field label="Tanggal" htmlFor={`${p}-date`}>
        <input id={`${p}-date`} name="traded_on" type="date" required max={lookups.today} defaultValue={trade?.traded_on ?? lookups.today} className={inputClass} />
      </Field>
      <Field label="Jurnal trading (opsional)" htmlFor={`${p}-note`} hint="Alasan masuk/keluar, setup, emosi, pelajaran." className="sm:col-span-2">
        <textarea id={`${p}-note`} name="note" rows={3} maxLength={1000} defaultValue={trade?.note ?? ""} className={textareaClass} />
      </Field>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <FormMessage error={state.error} ok={state.ok && !trade} okText="Trade tercatat. Catat lagi?" />
        <SubmitButton className="w-full sm:w-fit">{trade ? "Simpan perubahan" : "Simpan trade"}</SubmitButton>
      </div>
    </form>
  );
}

export function QuickAddTrade({ lookups }: { lookups: InvestLookups }) {
  const sheet = useRef<SheetHandle>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className="flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Plus className="size-5" aria-hidden /> Catat trade
      </button>
      <Sheet ref={sheet} title="Catat trade" wide>
        <TradeForm lookups={lookups} />
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------------
// Riwayat trade (jurnal)
// ---------------------------------------------------------------------------

function TradeRow({ t, lookups }: { t: Trade; lookups: InvestLookups }) {
  const sheet = useRef<SheetHandle>(null);
  const asset = lookups.assets.find((a) => a.id === t.asset_id);
  const acc = lookups.accounts.find((a) => a.id === t.account_id);
  const cur = asset?.currency ?? "IDR";
  const closing = Math.abs(t.realized_pnl) >= 0.005;
  return (
    <li>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className="flex w-full items-start gap-3 rounded-[20px] bg-card p-4 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn("mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", t.side === "buy" ? "bg-success-soft text-success" : "bg-warm-soft text-warm")}>
          {sideLabel(t.side, asset?.mode ?? "spot")}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-medium">
            {asset?.symbol ?? "?"} <span className="font-normal text-muted-foreground tabular-nums">· {formatQty(t.quantity)} @ {formatPrice(t.price, cur)}</span>
          </span>
          <span className="truncate text-[13px] text-subtle">
            {formatShort(t.traded_on)} · {acc?.name ?? "?"}
            {t.fee ? ` · fee ${formatMoney(t.fee, cur)}` : ""}
          </span>
          {t.note && <span className="line-clamp-2 text-[13px] text-muted-foreground">{t.note}</span>}
        </span>
        {closing && (
          <span className="shrink-0 text-right text-[15px] font-semibold">
            <Pnl value={t.realized_pnl - t.fee} currency={cur} />
            <span className="block text-[11px] font-normal text-subtle">P/L bersih</span>
          </span>
        )}
      </button>
      <Sheet ref={sheet} title={`Trade ${asset?.symbol ?? ""}`} wide>
        <div className="flex flex-col gap-6">
          <TradeForm trade={t} lookups={lookups} onDone={() => sheet.current?.close()} />
          <div className="border-t pt-4">
            <ConfirmDelete label={`trade ${asset?.symbol ?? ""}`} text="Hapus trade" onConfirm={() => deleteTrade(t.id)} />
          </div>
        </div>
      </Sheet>
    </li>
  );
}

export function TradeList({ trades, lookups, empty }: { trades: Trade[]; lookups: InvestLookups; empty: string }) {
  if (!trades.length) return <p className="rounded-[20px] bg-card p-6 text-[15px] text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {trades.map((t) => (
        <TradeRow key={t.id} t={t} lookups={lookups} />
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Harga terkini
// ---------------------------------------------------------------------------

export function PriceUpdate({ asset }: { asset: InvestAsset }) {
  const sheet = useRef<SheetHandle>(null);
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await updateAssetPrice(asset.id, prev, fd);
    if (res.ok) sheet.current?.close();
    return res;
  }, {});
  return (
    <>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className="h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        {asset.last_price == null ? "Isi harga" : "Perbarui harga"}
      </button>
      <Sheet ref={sheet} title={`Harga ${asset.symbol}`}>
        <form action={action} className="flex flex-col gap-4">
          <Field
            label="Harga terkini per unit"
            htmlFor={`price-${asset.id}`}
            hint={asset.price_updated_at ? `Terakhir diperbarui ${formatShort(asset.price_updated_at.slice(0, 10))}.` : "Cek di aplikasi broker/exchange."}
          >
            <DecimalInput id={`price-${asset.id}`} name="last_price" label="Harga terkini" defaultValue={asset.last_price} prefix={asset.class === "forex" ? undefined : asset.currency === "IDR" ? "Rp" : "$"} />
          </Field>
          <FormMessage error={state.error} />
          <SubmitButton>Simpan harga</SubmitButton>
        </form>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------------
// Aset
// ---------------------------------------------------------------------------

const MULTIPLIER_HINT: Record<AssetClass, string> = {
  stock: "Saham BEI dibeli per lot → isi 100 dan catat jumlah dalam lot. Saham AS per lembar → 1.",
  crypto: "Biasanya 1 (jumlah = koin).",
  forex: "1 lot standar = 100.000 unit mata uang dasar; isi sesuai broker.",
  other: "Isi 1 bila jumlah = unit.",
};

function AssetFields({ a, prefix, locked }: { a?: InvestAsset; prefix: string; locked?: boolean }) {
  const [cls, setCls] = useState<AssetClass>(a?.class ?? "stock");
  const [mode, setMode] = useState(a?.mode ?? "spot");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Simbol / kode" htmlFor={`${prefix}-symbol`}>
        <input id={`${prefix}-symbol`} name="symbol" required maxLength={20} defaultValue={a?.symbol} placeholder="BBCA, BTC, EURUSD" className={cn(inputClass, "uppercase")} />
      </Field>
      <Field label="Nama (opsional)" htmlFor={`${prefix}-name`}>
        <input id={`${prefix}-name`} name="name" maxLength={80} defaultValue={a?.name ?? ""} placeholder="Bank Central Asia" className={inputClass} />
      </Field>
      <Field label="Kelas" htmlFor={`${prefix}-class`}>
        <select
          id={`${prefix}-class`}
          name="class"
          value={cls}
          onChange={(e) => {
            const v = e.target.value as AssetClass;
            setCls(v);
            if (!locked) setMode(v === "forex" ? "margin" : "spot");
          }}
          className={inputClass}
        >
          {(Object.keys(ASSET_CLASS_LABEL) as AssetClass[]).map((k) => (
            <option key={k} value={k}>
              {ASSET_CLASS_LABEL[k]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Mata uang harga" htmlFor={`${prefix}-cur`} hint={locked ? "Terkunci: sudah ada trade." : "Harus sama dengan rekening broker-nya."}>
        <select id={`${prefix}-cur`} name="currency" defaultValue={a?.currency ?? "IDR"} disabled={locked} className={inputClass}>
          <option value="IDR">IDR</option>
          <option value="USD">USD</option>
        </select>
        {locked && <input type="hidden" name="currency" value={a?.currency} />}
      </Field>
      <Field
        label="Mode"
        htmlFor={`${prefix}-mode`}
        hint={mode === "spot" ? "Beli memakai uang penuh; saldo broker berkurang sebesar nilai beli." : "Hanya untung/rugi saat posisi ditutup yang masuk saldo. Bisa short."}
      >
        <select id={`${prefix}-mode`} name="mode" value={mode} onChange={(e) => setMode(e.target.value as "spot" | "margin")} disabled={locked} className={inputClass}>
          <option value="spot">{MODE_LABEL.spot} (saham, crypto)</option>
          <option value="margin">{MODE_LABEL.margin} (forex, futures)</option>
        </select>
        {locked && <input type="hidden" name="mode" value={mode} />}
      </Field>
      <Field label="Ukuran kontrak per 1 jumlah" htmlFor={`${prefix}-mult`} hint={MULTIPLIER_HINT[cls]}>
        <input
          id={`${prefix}-mult`}
          name="multiplier"
          inputMode="decimal"
          required
          defaultValue={fmtNum(a?.multiplier ?? 1)}
          readOnly={locked}
          className={cn(inputClass, "tabular-nums read-only:opacity-60")}
        />
      </Field>
      {!a && (
        <Field label="Harga terkini (opsional)" htmlFor={`${prefix}-price`} className="sm:col-span-2">
          <DecimalInput id={`${prefix}-price`} name="last_price" label="Harga terkini" placeholder="bisa diisi nanti" />
        </Field>
      )}
    </div>
  );
}

function AssetRow({ a, tradeCount }: { a: InvestAsset; tradeCount: number }) {
  const sheet = useRef<SheetHandle>(null);
  const [state, action] = useActionState<ActionResult, FormData>(saveAsset.bind(null, a.id), {});
  const [pending, start] = useTransition();
  return (
    <li className={cn("flex items-center gap-3 rounded-[20px] bg-card p-4", a.archived && "opacity-60")}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-medium">
          {a.symbol} <span className="font-normal text-subtle">{a.name}</span>
        </span>
        <span className="text-[13px] text-subtle">
          {ASSET_CLASS_LABEL[a.class]} · {MODE_LABEL[a.mode]} · {a.currency}
          {a.multiplier !== 1 ? ` · ×${formatQty(a.multiplier)}` : ""} · {tradeCount} trade
          {a.archived && " · diarsipkan"}
        </span>
      </span>
      <button
        type="button"
        onClick={() => sheet.current?.open()}
        className="h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        Ubah
      </button>
      <Sheet ref={sheet} title={a.symbol} wide>
        <div className="flex flex-col gap-6">
          <form action={action} className="flex flex-col gap-4">
            <AssetFields a={a} prefix={`asset-${a.id}`} locked={tradeCount > 0} />
            <FormMessage error={state.error} ok={state.ok} okText="Aset diperbarui." />
            <SubmitButton className="w-fit">Simpan</SubmitButton>
          </form>
          <div className="flex flex-wrap items-start gap-2 border-t pt-4">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => void (await setAssetArchived(a.id, !a.archived)))}
              className="flex h-11 items-center gap-2 rounded-full border-[1.5px] px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              {a.archived ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
              {a.archived ? "Aktifkan lagi" : "Arsipkan"}
            </button>
            {tradeCount === 0 && <ConfirmDelete label={a.symbol} onConfirm={() => deleteAsset(a.id)} />}
          </div>
        </div>
      </Sheet>
    </li>
  );
}

export function AssetManager({ assets, tradeCounts }: { assets: InvestAsset[]; tradeCounts: Record<string, number> }) {
  const [formKey, setFormKey] = useState(0);
  const [state, action] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const res = await saveAsset(null, prev, fd);
    if (res.ok) setFormKey((k) => k + 1);
    return res;
  }, {});
  return (
    <div className="flex flex-col gap-3">
      {assets.length > 0 && (
        <ul className="grid gap-2 lg:grid-cols-2">
          {assets.map((a) => (
            <AssetRow key={a.id} a={a} tradeCount={tradeCounts[a.id] ?? 0} />
          ))}
        </ul>
      )}
      <details open={!assets.length} className="rounded-[20px] border-[1.5px] border-dashed p-4">
        <summary className="flex cursor-pointer items-center gap-2 rounded-full text-[15px] font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Plus className="size-4" aria-hidden /> Tambah aset
        </summary>
        <form key={formKey} action={action} className="mt-4 flex flex-col gap-4">
          <AssetFields prefix="asset-new" />
          <FormMessage error={state.error} ok={state.ok} okText="Aset ditambahkan." />
          <SubmitButton className="w-fit">Simpan aset</SubmitButton>
        </form>
      </details>
    </div>
  );
}
