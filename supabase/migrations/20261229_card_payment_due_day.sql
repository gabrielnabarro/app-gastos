create table if not exists public.card_types (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  payment_due_day smallint
);

alter table public.card_types
  add column if not exists payment_due_day smallint;

alter table public.card_types
  drop constraint if exists card_types_payment_due_day_check;

alter table public.card_types
  add constraint card_types_payment_due_day_check
  check (payment_due_day is null or (payment_due_day >= 1 and payment_due_day <= 31));

create unique index if not exists card_types_user_name_idx
  on public.card_types(user_id, lower(name));

alter table public.card_types enable row level security;

drop policy if exists "Users can view own card types" on public.card_types;
create policy "Users can view own card types"
  on public.card_types
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can insert own card types" on public.card_types;
create policy "Users can insert own card types"
  on public.card_types
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users can update own card types" on public.card_types;
create policy "Users can update own card types"
  on public.card_types
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can delete own card types" on public.card_types;
create policy "Users can delete own card types"
  on public.card_types
  for delete
  to authenticated
  using (user_id = auth.uid());
