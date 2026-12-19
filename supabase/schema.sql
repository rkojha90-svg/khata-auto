-- KhataAuto - Supabase Postgres Schema & Row Level Security (RLS)
-- Safe to run inside ANY Supabase project (uses prefixed khata_* tables so it won't collide with other apps).
-- Paste into Supabase Dashboard -> SQL Editor -> Run.

-- 1. User Settings Table
create table if not exists public.khata_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  opening_balance numeric(14,2) not null default 0,
  monthly_budget numeric(14,2) not null default 45000,
  lang text not null default 'hi' check (lang in ('hi', 'en')),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  updated_at timestamptz not null default now()
);

-- 2. Credit Cards Table
create table if not exists public.khata_cards (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  bank text not null default '',
  last4 text not null check (char_length(last4) = 4),
  credit_limit numeric(14,2) not null default 0 check (credit_limit >= 0),
  opening_due numeric(14,2) not null default 0 check (opening_due >= 0),
  due_day smallint not null default 25 check (due_day between 1 and 31),
  color text not null default '#6366f1',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 3. Transactions Table (with unique per-user signature for bulletproof dedup)
create table if not exists public.khata_transactions (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  time text not null default '12:00',
  type text not null check (type in ('income', 'expense', 'cc_payment')),
  amount numeric(14,2) not null check (amount > 0),
  mode text not null,
  category text not null,
  merchant text not null,
  bank text not null default '',
  account_last4 text not null default '',
  ref text not null default '',
  balance numeric(14,2),
  available_limit numeric(14,2),
  note text not null default '',
  source text not null default 'manual' check (source in ('sms', 'notification', 'csv', 'manual', 'sync', 'inbox_scan')),
  signature text not null,
  raw_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint khata_txns_unique_user_sig unique (user_id, signature)
);

-- Performance indexes (Postgres best practices)
create index if not exists idx_khata_txns_user_date
  on public.khata_transactions (user_id, date desc, created_at desc);

create index if not exists idx_khata_txns_user_mode
  on public.khata_transactions (user_id, mode);

create index if not exists idx_khata_txns_user_type
  on public.khata_transactions (user_id, type);

create index if not exists idx_khata_cards_user_last4
  on public.khata_cards (user_id, last4);

-- 4. Loans & EMI Table
create table if not exists public.khata_loans (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  loan_type text not null default 'Personal Loan',
  lender text not null default '',
  account_last4 text not null default '',
  principal numeric(14,2) not null default 0 check (principal >= 0),
  interest_rate numeric(6,3) not null default 0 check (interest_rate >= 0),
  tenure_months integer not null default 12 check (tenure_months >= 1),
  emi_amount numeric(14,2) not null default 0 check (emi_amount >= 0),
  paid_emis integer not null default 0 check (paid_emis >= 0),
  due_day smallint not null default 5 check (due_day between 1 and 31),
  start_date date not null default current_date,
  color text not null default '#3b82f6',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_khata_loans_user_due
  on public.khata_loans (user_id, due_day);

-- Auto-update updated_at trigger (SECURITY INVOKER, safe)
create or replace function public.khata_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_khata_settings_updated_at on public.khata_settings;
create trigger trg_khata_settings_updated_at
  before update on public.khata_settings
  for each row execute function public.khata_set_updated_at();

drop trigger if exists trg_khata_cards_updated_at on public.khata_cards;
create trigger trg_khata_cards_updated_at
  before update on public.khata_cards
  for each row execute function public.khata_set_updated_at();

drop trigger if exists trg_khata_txns_updated_at on public.khata_transactions;
create trigger trg_khata_txns_updated_at
  before update on public.khata_transactions
  for each row execute function public.khata_set_updated_at();

drop trigger if exists trg_khata_loans_updated_at on public.khata_loans;
create trigger trg_khata_loans_updated_at
  before update on public.khata_loans
  for each row execute function public.khata_set_updated_at();

-- Explicit least-privilege grants (Data API exposure)
revoke all on public.khata_settings from anon;
revoke all on public.khata_cards from anon;
revoke all on public.khata_transactions from anon;
revoke all on public.khata_loans from anon;

grant select, insert, update, delete on public.khata_settings to authenticated;
grant select, insert, update, delete on public.khata_cards to authenticated;
grant select, insert, update, delete on public.khata_transactions to authenticated;
grant select, insert, update, delete on public.khata_loans to authenticated;

-- Enable Row Level Security (RLS) on ALL tables
alter table public.khata_settings enable row level security;
alter table public.khata_cards enable row level security;
alter table public.khata_transactions enable row level security;
alter table public.khata_loans enable row level security;

drop policy if exists "khata_loans_select_own" on public.khata_loans;
create policy "khata_loans_select_own" on public.khata_loans
  for select to authenticated using ( (select auth.uid()) = user_id );
drop policy if exists "khata_loans_insert_own" on public.khata_loans;
create policy "khata_loans_insert_own" on public.khata_loans
  for insert to authenticated with check ( (select auth.uid()) = user_id );
drop policy if exists "khata_loans_update_own" on public.khata_loans;
create policy "khata_loans_update_own" on public.khata_loans
  for update to authenticated using ( (select auth.uid()) = user_id ) with check ( (select auth.uid()) = user_id );
drop policy if exists "khata_loans_delete_own" on public.khata_loans;
create policy "khata_loans_delete_own" on public.khata_loans
  for delete to authenticated using ( (select auth.uid()) = user_id );

-- 5. Investments Portfolio Table (Mutual Funds, Stocks, Gold, Silver, FD/PPF/NPS)
create table if not exists public.khata_investments (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  asset_class text not null default 'Mutual Fund',
  platform text not null default '',
  quantity numeric(16,4) not null default 0 check (quantity >= 0),
  unit text not null default 'units',
  avg_price numeric(14,2) not null default 0 check (avg_price >= 0),
  current_price numeric(14,2) not null default 0 check (current_price >= 0),
  invested numeric(14,2) not null default 0 check (invested >= 0),
  current_value numeric(14,2) not null default 0 check (current_value >= 0),
  color text not null default '#6366f1',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_khata_investments_user_class
  on public.khata_investments (user_id, asset_class);

drop trigger if exists trg_khata_investments_updated_at on public.khata_investments;
create trigger trg_khata_investments_updated_at
  before update on public.khata_investments
  for each row execute function public.khata_set_updated_at();

revoke all on public.khata_investments from anon;
grant select, insert, update, delete on public.khata_investments to authenticated;
alter table public.khata_investments enable row level security;

drop policy if exists "khata_investments_select_own" on public.khata_investments;
create policy "khata_investments_select_own" on public.khata_investments
  for select to authenticated using ( (select auth.uid()) = user_id );
drop policy if exists "khata_investments_insert_own" on public.khata_investments;
create policy "khata_investments_insert_own" on public.khata_investments
  for insert to authenticated with check ( (select auth.uid()) = user_id );
drop policy if exists "khata_investments_update_own" on public.khata_investments;
create policy "khata_investments_update_own" on public.khata_investments
  for update to authenticated using ( (select auth.uid()) = user_id ) with check ( (select auth.uid()) = user_id );
drop policy if exists "khata_investments_delete_own" on public.khata_investments;
create policy "khata_investments_delete_own" on public.khata_investments
  for delete to authenticated using ( (select auth.uid()) = user_id );

-- RLS Policies: khata_settings (strictly own row only)
drop policy if exists "khata_settings_select_own" on public.khata_settings;
create policy "khata_settings_select_own" on public.khata_settings
  for select to authenticated
  using ( (select auth.uid()) = user_id );

drop policy if exists "khata_settings_insert_own" on public.khata_settings;
create policy "khata_settings_insert_own" on public.khata_settings
  for insert to authenticated
  with check ( (select auth.uid()) = user_id );

drop policy if exists "khata_settings_update_own" on public.khata_settings;
create policy "khata_settings_update_own" on public.khata_settings
  for update to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

drop policy if exists "khata_settings_delete_own" on public.khata_settings;
create policy "khata_settings_delete_own" on public.khata_settings
  for delete to authenticated
  using ( (select auth.uid()) = user_id );

-- RLS Policies: khata_cards
drop policy if exists "khata_cards_select_own" on public.khata_cards;
create policy "khata_cards_select_own" on public.khata_cards
  for select to authenticated
  using ( (select auth.uid()) = user_id );

drop policy if exists "khata_cards_insert_own" on public.khata_cards;
create policy "khata_cards_insert_own" on public.khata_cards
  for insert to authenticated
  with check ( (select auth.uid()) = user_id );

drop policy if exists "khata_cards_update_own" on public.khata_cards;
create policy "khata_cards_update_own" on public.khata_cards
  for update to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

drop policy if exists "khata_cards_delete_own" on public.khata_cards;
create policy "khata_cards_delete_own" on public.khata_cards
  for delete to authenticated
  using ( (select auth.uid()) = user_id );

-- RLS Policies: khata_transactions
drop policy if exists "khata_txns_select_own" on public.khata_transactions;
create policy "khata_txns_select_own" on public.khata_transactions
  for select to authenticated
  using ( (select auth.uid()) = user_id );

drop policy if exists "khata_txns_insert_own" on public.khata_transactions;
create policy "khata_txns_insert_own" on public.khata_transactions
  for insert to authenticated
  with check ( (select auth.uid()) = user_id );

drop policy if exists "khata_txns_update_own" on public.khata_transactions;
create policy "khata_txns_update_own" on public.khata_transactions
  for update to authenticated
  using ( (select auth.uid()) = user_id )
  with check ( (select auth.uid()) = user_id );

drop policy if exists "khata_txns_delete_own" on public.khata_transactions;
create policy "khata_txns_delete_own" on public.khata_transactions
  for delete to authenticated
  using ( (select auth.uid()) = user_id );
