-- ============================================================================
-- Fase 5c — Money: kekayaan bersih, aset non-kas, piutang/utang, target, snapshot (MASTER.md K-42)
-- Jalankan di Supabase → SQL Editor → New query → Run (setelah 0005).
-- Aman dijalankan ulang.
-- ============================================================================

-- Target kekayaan bersih (IDR) di pengaturan Money
alter table public.money_settings add column if not exists wealth_target numeric(18, 2) check (wealth_target is null or wealth_target >= 0);

-- Aset non-kas yang dinilai manual (emas, reksa dana, obligasi, BPJS/JHT, properti, …).
-- Saham/crypto/forex akan dihitung dari modul Invest (Fase 5d); sementara boleh dicatat di sini.
create table if not exists public.valuations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  class       text not null check (class in ('gold', 'mutual_fund', 'bond', 'stock', 'crypto', 'pension', 'property', 'other')),
  liquid      boolean not null default false,
  currency    text not null default 'IDR' check (currency in ('IDR', 'USD')),
  value       numeric(18, 2) not null check (value >= 0),
  valued_on   date not null default ((now() at time zone 'Asia/Jakarta')::date),
  note        text check (char_length(note) <= 300),
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists valuations_user_idx on public.valuations (user_id, archived);

-- Piutang (orang lain berutang padamu) & utang (kamu berutang)
create table if not exists public.debts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  direction   text not null check (direction in ('receivable', 'payable')),
  person      text not null check (char_length(person) between 1 and 80),
  amount      numeric(18, 2) not null check (amount > 0),
  currency    text not null default 'IDR' check (currency in ('IDR', 'USD')),
  due_on      date,
  settled_on  date,
  note        text check (char_length(note) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists debts_user_idx on public.debts (user_id, settled_on);

-- Target: tabungan (progres = saldo rekening) atau pemasukan (progres = pemasukan kategori dalam periode)
create table if not exists public.goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  kind         text not null check (kind in ('savings', 'income')),
  target       numeric(18, 2) not null check (target > 0),
  start_on     date not null default ((now() at time zone 'Asia/Jakarta')::date),
  deadline     date,
  account_id   uuid references public.accounts (id) on delete set null,
  category_id  uuid references public.categories (id) on delete set null,
  archived     boolean not null default false,
  created_at   timestamptz not null default now(),
  constraint goals_link check ((kind = 'savings' and account_id is not null) or (kind = 'income' and category_id is not null)),
  constraint goals_dates check (deadline is null or deadline >= start_on)
);
create index if not exists goals_user_idx on public.goals (user_id, archived);

-- Snapshot kekayaan per bulan (period = tanggal 1). Diperbarui setiap kali halaman Kekayaan dibuka,
-- jadi nilai terakhir di bulan itu menjadi angka bulan tersebut.
create table if not exists public.net_worth_snapshots (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  period        date not null check (extract(day from period) = 1),
  net_idr       numeric(18, 2) not null,
  liquid_idr    numeric(18, 2) not null,
  nonliquid_idr numeric(18, 2) not null,
  payable_idr   numeric(18, 2) not null default 0,
  updated_at    timestamptz not null default now(),
  unique (user_id, period)
);

alter table public.valuations enable row level security;
alter table public.debts enable row level security;
alter table public.goals enable row level security;
alter table public.net_worth_snapshots enable row level security;

drop policy if exists "valuations: owner" on public.valuations;
create policy "valuations: owner" on public.valuations for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "debts: owner" on public.debts;
create policy "debts: owner" on public.debts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "net_worth_snapshots: owner" on public.net_worth_snapshots;
create policy "net_worth_snapshots: owner" on public.net_worth_snapshots for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "goals: owner" on public.goals;
create policy "goals: owner" on public.goals for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (account_id is null or exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())))
    and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())))
  );
