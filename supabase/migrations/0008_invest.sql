-- ============================================================================
-- Fase 5d — Invest: aset trading/investasi & trade (MASTER.md K-16, K-42, K-43)
-- Jalankan di Supabase → SQL Editor → New query → Run (setelah 0005).
-- Aman dijalankan ulang.
-- ============================================================================

-- Aset yang diperdagangkan. currency = mata uang harga (harus sama dengan rekening broker-nya).
-- mode spot   = beli memakai uang penuh (saham, crypto): saldo rekening −(jumlah × harga × kontrak).
-- mode margin = forex/CFD/futures: yang masuk saldo hanya untung/rugi terealisasi.
-- multiplier  = ukuran 1 unit kuantitas (saham BEI per lot = 100, forex 1 lot standar = 100.000).
create table if not exists public.invest_assets (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  symbol            text not null check (char_length(symbol) between 1 and 20),
  name              text check (char_length(name) <= 80),
  class             text not null default 'stock' check (class in ('stock', 'crypto', 'forex', 'other')),
  currency          text not null default 'IDR' check (currency in ('IDR', 'USD')),
  mode              text not null default 'spot' check (mode in ('spot', 'margin')),
  multiplier        numeric(18, 6) not null default 1 check (multiplier > 0),
  last_price        numeric(24, 8) check (last_price is null or last_price >= 0),
  price_updated_at  timestamptz,
  archived          boolean not null default false,
  created_at        timestamptz not null default now(),
  unique (user_id, symbol, currency)
);
create index if not exists invest_assets_user_idx on public.invest_assets (user_id, archived);

-- Trade = satu eksekusi (fill). Posisi & rata-rata harga dihitung dari urutan trade (metode harga
-- rata-rata). realized_pnl (mata uang rekening, sebelum fee) dihitung ulang aplikasi setiap kali
-- trade pada pasangan rekening+aset itu berubah. note = jurnal trading (alasan masuk, pelajaran).
create table if not exists public.trades (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id    uuid not null references public.accounts (id) on delete restrict,
  asset_id      uuid not null references public.invest_assets (id) on delete restrict,
  side          text not null check (side in ('buy', 'sell')),
  quantity      numeric(24, 8) not null check (quantity > 0),
  price         numeric(24, 8) not null check (price >= 0),
  fee           numeric(18, 2) not null default 0 check (fee >= 0),
  traded_on     date not null default ((now() at time zone 'Asia/Jakarta')::date),
  realized_pnl  numeric(18, 2) not null default 0,
  note          text check (char_length(note) <= 1000),
  created_at    timestamptz not null default now()
);
create index if not exists trades_user_date_idx on public.trades (user_id, traded_on desc, created_at desc);
create index if not exists trades_pair_idx on public.trades (account_id, asset_id, traded_on, created_at);
create index if not exists trades_asset_idx on public.trades (asset_id);

alter table public.invest_assets enable row level security;
alter table public.trades enable row level security;

drop policy if exists "invest_assets: owner" on public.invest_assets;
create policy "invest_assets: owner" on public.invest_assets for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "trades: owner" on public.trades;
create policy "trades: owner" on public.trades for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid()))
    and exists (select 1 from public.invest_assets s where s.id = asset_id and s.user_id = (select auth.uid()))
  );

-- Saldo rekening kini ikut arus kas trade:
--   spot   → beli −(qty × harga × kontrak) − fee, jual +(qty × harga × kontrak) − fee
--   margin → realized_pnl − fee
create or replace view public.account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.initial_balance
    + coalesce((select sum(case t.type when 'income' then t.amount when 'adjustment' then t.amount else -t.amount end)
                from public.transactions t where t.account_id = a.id), 0)
    + coalesce((select sum(t.to_amount) from public.transactions t where t.to_account_id = a.id), 0)
    + coalesce((select sum(
                  case when s.mode = 'spot'
                       then (case tr.side when 'sell' then 1 else -1 end) * tr.quantity * tr.price * s.multiplier
                       else tr.realized_pnl end
                  - tr.fee)
                from public.trades tr join public.invest_assets s on s.id = tr.asset_id
                where tr.account_id = a.id), 0)
    as balance
from public.accounts a;
