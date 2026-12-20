alter table public.categories
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.transactions
  alter column category_id drop not null;

update public.categories
set type = 'expense'
where type is null;

alter table public.categories
  alter column type set default 'expense';

alter table public.categories
  add column if not exists is_active boolean;

update public.categories
set is_active = true
where is_active is null;

alter table public.categories
  alter column is_active set default true;

alter table public.categories
  alter column is_active set not null;

create index if not exists categories_user_id_idx
  on public.categories(user_id);

alter table public.categories enable row level security;

drop policy if exists "Users can view global and own categories" on public.categories;
create policy "Users can view global and own categories"
  on public.categories
  for select
  to authenticated
  using (user_id is null or user_id = auth.uid());

drop policy if exists "Users can insert own categories" on public.categories;
create policy "Users can insert own categories"
  on public.categories
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users can update own categories" on public.categories;
create policy "Users can update own categories"
  on public.categories
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.hidden_categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, category_id)
);

alter table public.hidden_categories enable row level security;

drop policy if exists "Users can view own hidden categories" on public.hidden_categories;
create policy "Users can view own hidden categories"
  on public.hidden_categories
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can hide categories" on public.hidden_categories;
create policy "Users can hide categories"
  on public.hidden_categories
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users can restore hidden categories" on public.hidden_categories;
create policy "Users can restore hidden categories"
  on public.hidden_categories
  for delete
  to authenticated
  using (user_id = auth.uid());
