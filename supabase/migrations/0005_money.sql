-- ============================================================================
-- Fase 5a — Money: rekening, kategori berkelompok, transaksi, kurs (MASTER.md K-42)
-- Jalankan di Supabase → SQL Editor → New query → Run (setelah 0001).
-- Aman dijalankan ulang.
-- ============================================================================

-- Pengaturan Money (satu baris per user)
create table if not exists public.money_settings (
  user_id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  payday_day      smallint not null default 1 check (payday_day between 1 and 31),
  target_needs    smallint not null default 50 check (target_needs between 0 and 100),
  target_wants    smallint not null default 30 check (target_wants between 0 and 100),
  target_savings  smallint not null default 20 check (target_savings between 0 and 100),
  updated_at      timestamptz not null default now()
);
drop trigger if exists money_settings_updated_at on public.money_settings;
create trigger money_settings_updated_at before update on public.money_settings
  for each row execute function public.set_updated_at();

-- Rekening / dompet
create table if not exists public.accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 60),
  type             text not null default 'bank' check (type in ('cash', 'bank', 'ewallet', 'broker', 'deposit')),
  currency         text not null default 'IDR' check (currency in ('IDR', 'USD')),
  initial_balance  numeric(18, 2) not null default 0,
  liquid           boolean not null default true,
  is_custodial     boolean not null default false,   -- dana titipan (mis. kas organisasi): tidak dihitung kekayaan
  archived         boolean not null default false,
  position         int not null default 0,
  created_at       timestamptz not null default now()
);
create index if not exists accounts_user_idx on public.accounts (user_id, position);

-- Kategori: income = sumber pemasukan; expense = Kebutuhan/Keinginan; savings = pos tabungan
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  kind        text not null check (kind in ('income', 'expense', 'savings')),
  grp         text check (grp in ('needs', 'wants')),
  color       text not null default '#1e7dff' check (color ~ '^#[0-9a-fA-F]{6}$'),
  archived    boolean not null default false,
  position    int not null default 0,
  created_at  timestamptz not null default now(),
  constraint categories_group_matches_kind check ((kind = 'expense') = (grp is not null)),
  unique (user_id, kind, name)
);
create index if not exists categories_user_idx on public.categories (user_id, kind, position);

-- Transaksi. amount selalu dalam mata uang account_id; transfer beda mata uang → to_amount.
-- adjustment = koreksi saldo (cocokkan saldo), amount boleh negatif.
create table if not exists public.transactions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type           text not null check (type in ('income', 'expense', 'transfer', 'adjustment')),
  account_id     uuid not null references public.accounts (id) on delete cascade,
  to_account_id  uuid references public.accounts (id) on delete cascade,
  category_id    uuid references public.categories (id) on delete set null,
  amount         numeric(18, 2) not null,
  to_amount      numeric(18, 2),
  note           text check (char_length(note) <= 300),
  occurred_on    date not null default ((now() at time zone 'Asia/Jakarta')::date),
  checked        boolean not null default false,
  created_at     timestamptz not null default now(),
  constraint transactions_amount_sign check (type = 'adjustment' or amount > 0),
  constraint transactions_transfer_shape check (
    (type = 'transfer') = (to_account_id is not null)
    and (type <> 'transfer' or (to_account_id <> account_id and to_amount is not null and to_amount > 0))
  )
);
create index if not exists transactions_user_date_idx on public.transactions (user_id, occurred_on desc, created_at desc);
create index if not exists transactions_account_idx on public.transactions (account_id);
create index if not exists transactions_to_account_idx on public.transactions (to_account_id);
create index if not exists transactions_category_idx on public.transactions (category_id);

-- Kurs USD→IDR (diisi manual; yang dipakai = tanggal terbaru)
create table if not exists public.exchange_rates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rate_date  date not null default ((now() at time zone 'Asia/Jakarta')::date),
  base       text not null default 'USD' check (base = 'USD'),
  quote      text not null default 'IDR' check (quote = 'IDR'),
  rate       numeric(18, 4) not null check (rate > 0),
  unique (user_id, rate_date)
);

-- Saldo dihitung (tidak disimpan) — MASTER.md Bagian 4. security_invoker → RLS tabel dasar berlaku.
create or replace view public.account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.initial_balance
    + coalesce((select sum(case t.type when 'income' then t.amount when 'adjustment' then t.amount else -t.amount end)
                from public.transactions t where t.account_id = a.id), 0)
    + coalesce((select sum(t.to_amount) from public.transactions t where t.to_account_id = a.id), 0)
    as balance
from public.accounts a;

-- RLS: pemilik saja
alter table public.money_settings enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.exchange_rates enable row level security;

drop policy if exists "money_settings: owner" on public.money_settings;
create policy "money_settings: owner" on public.money_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "accounts: owner" on public.accounts;
create policy "accounts: owner" on public.accounts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "categories: owner" on public.categories;
create policy "categories: owner" on public.categories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "exchange_rates: owner" on public.exchange_rates;
create policy "exchange_rates: owner" on public.exchange_rates for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Transaksi: rekening & kategori yang dirujuk juga harus milik user yang sama.
drop policy if exists "transactions: owner" on public.transactions;
create policy "transactions: owner" on public.transactions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid()))
    and (to_account_id is null or exists (select 1 from public.accounts a where a.id = to_account_id and a.user_id = (select auth.uid())))
    and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())))
  );

-- ----------------------------------------------------------------------------
-- Data awal (K-42: mulai bersih; kategori dari Setup sheet Rahul). Hanya diisi bila belum ada.
-- Rekening bank TIDAK diisi di sini (repo publik) — tambahkan lewat Life OS → Money → Pengaturan.
-- ----------------------------------------------------------------------------
do $$
declare
  owner uuid;
begin
  select id into owner from auth.users where email = 'rahulghulam15@gmail.com';
  if owner is null then
    return;
  end if;

  insert into public.money_settings (user_id) values (owner) on conflict (user_id) do nothing;

  if not exists (select 1 from public.accounts where user_id = owner) then
    insert into public.accounts (user_id, name, type, currency, position)
    values (owner, 'Tunai', 'cash', 'IDR', 0);
  end if;

  if not exists (select 1 from public.categories where user_id = owner) then
    insert into public.categories (user_id, name, kind, grp, color, position) values
      (owner, 'Gaji Bulanan',   'income',  null,    '#1e7dff', 0),
      (owner, 'Freelance',      'income',  null,    '#5caeff', 1),
      (owner, 'Tutor',          'income',  null,    '#97c9ff', 2),
      (owner, 'Part-time',      'income',  null,    '#0a3b7a', 3),
      (owner, 'Lain-lain',      'income',  null,    '#4ade80', 4),
      (owner, 'Makan',          'expense', 'needs', '#1e7dff', 0),
      (owner, 'Transportasi',   'expense', 'needs', '#0a3b7a', 1),
      (owner, 'Kesehatan',      'expense', 'needs', '#4ade80', 2),
      (owner, 'Skincare',       'expense', 'needs', '#97c9ff', 3),
      (owner, 'Praktikum',      'expense', 'needs', '#5caeff', 4),
      (owner, 'Penelitian',     'expense', 'needs', '#5caeff', 5),
      (owner, 'Cicilan/Utang',  'expense', 'needs', '#fb923c', 6),
      (owner, 'Self Reward',    'expense', 'wants', '#fb923c', 0),
      (owner, 'Nongkrong',      'expense', 'wants', '#fb923c', 1),
      (owner, 'Hadiah',         'expense', 'wants', '#97c9ff', 2),
      (owner, 'Traveling',      'expense', 'wants', '#4ade80', 3),
      (owner, 'Tabungan Umum',  'savings', null,    '#1e7dff', 0),
      (owner, 'Dana Darurat',   'savings', null,    '#4ade80', 1);
  end if;
end $$;
