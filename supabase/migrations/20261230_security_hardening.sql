create table if not exists public.fixed_expenses (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  category_id uuid references public.categories(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.fixed_expenses
  add column if not exists category_id uuid references public.categories(id) on delete set null,
  add column if not exists sort_order integer not null default 0;

alter table public.fixed_expenses enable row level security;

drop policy if exists "Users can view own fixed expenses" on public.fixed_expenses;
create policy "Users can view own fixed expenses"
  on public.fixed_expenses for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can insert own fixed expenses" on public.fixed_expenses;
create policy "Users can insert own fixed expenses"
  on public.fixed_expenses for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users can update own fixed expenses" on public.fixed_expenses;
create policy "Users can update own fixed expenses"
  on public.fixed_expenses for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can delete own fixed expenses" on public.fixed_expenses;
create policy "Users can delete own fixed expenses"
  on public.fixed_expenses for delete to authenticated
  using (user_id = auth.uid());

create table if not exists public.card_statement_payments (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_type text not null,
  month text not null,
  paid boolean not null default false,
  paid_at timestamptz not null default now(),
  primary key (user_id, card_type, month)
);

alter table public.card_statement_payments
  add column if not exists paid_at timestamptz not null default now();

alter table public.card_statement_payments enable row level security;

drop policy if exists "Users can view own card statement payments" on public.card_statement_payments;
create policy "Users can view own card statement payments"
  on public.card_statement_payments for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can insert own card statement payments" on public.card_statement_payments;
create policy "Users can insert own card statement payments"
  on public.card_statement_payments for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users can update own card statement payments" on public.card_statement_payments;
create policy "Users can update own card statement payments"
  on public.card_statement_payments for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can delete own card statement payments" on public.card_statement_payments;
create policy "Users can delete own card statement payments"
  on public.card_statement_payments for delete to authenticated
  using (user_id = auth.uid());

create table if not exists public.voice_usage_hourly (
  user_id uuid not null references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (user_id, window_start)
);

create table if not exists public.voice_usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  request_count integer not null default 0,
  primary key (user_id, usage_date)
);

alter table public.voice_usage_hourly enable row level security;
alter table public.voice_usage_daily enable row level security;

create or replace function public.consume_voice_quota(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hour timestamptz;
  v_date date;
  v_hour_count integer;
  v_day_count integer;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Unauthorized';
  end if;

  v_hour := date_trunc('hour', now());
  v_date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;

  insert into public.voice_usage_hourly(user_id, window_start, request_count)
  values(p_user_id, v_hour, 1)
  on conflict (user_id, window_start)
  do update set request_count = public.voice_usage_hourly.request_count + 1
  returning request_count into v_hour_count;

  insert into public.voice_usage_daily(user_id, usage_date, request_count)
  values(p_user_id, v_date, 1)
  on conflict (user_id, usage_date)
  do update set request_count = public.voice_usage_daily.request_count + 1
  returning request_count into v_day_count;

  if v_hour_count > 10 or v_day_count > 30 then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.consume_voice_quota(uuid) from public;
grant execute on function public.consume_voice_quota(uuid) to authenticated;
