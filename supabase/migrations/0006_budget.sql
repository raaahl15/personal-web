-- ============================================================================
-- Fase 5b — Money: rencana bulanan & transaksi berulang (MASTER.md K-42)
-- Jalankan di Supabase → SQL Editor → New query → Run (setelah 0005).
-- Aman dijalankan ulang.
-- ============================================================================

-- Rencana per bulan kalender: satu baris per kategori (sumber pemasukan / pengeluaran / pos tabungan).
-- amount dalam IDR. account_id = rekening tempat dana pos ini disimpan ("amplop per rekening").
create table if not exists public.budget_lines (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  period       date not null check (extract(day from period) = 1),   -- tanggal 1 bulan itu
  category_id  uuid not null references public.categories (id) on delete cascade,
  amount       numeric(18, 2) not null check (amount >= 0),
  account_id   uuid references public.accounts (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (user_id, period, category_id)
);
create index if not exists budget_lines_user_period_idx on public.budget_lines (user_id, period);

-- Transaksi berulang (gym, langganan, kiriman bulanan). Tidak dicatat otomatis: muncul di
-- Ringkasan saat jatuh tempo, lalu dicatat dengan satu ketukan (atau dilewati).
create table if not exists public.recurring (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  type         text not null check (type in ('income', 'expense')),
  account_id   uuid not null references public.accounts (id) on delete cascade,
  category_id  uuid references public.categories (id) on delete set null,
  amount       numeric(18, 2) not null check (amount > 0),
  day_of_month smallint not null check (day_of_month between 1 and 31),
  next_on      date not null,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);
create index if not exists recurring_user_next_idx on public.recurring (user_id, next_on);

alter table public.budget_lines enable row level security;
alter table public.recurring enable row level security;

drop policy if exists "budget_lines: owner" on public.budget_lines;
create policy "budget_lines: owner" on public.budget_lines for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid()))
    and (account_id is null or exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())))
  );

drop policy if exists "recurring: owner" on public.recurring;
create policy "recurring: owner" on public.recurring for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid()))
    and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())))
  );
