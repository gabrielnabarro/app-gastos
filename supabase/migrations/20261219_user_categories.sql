-- Medio de pago de cada gasto: credito, debito, transferencia, qr o modo.
-- Para "credito" se siguen usando card_brand (VISA / American Express) y
-- payment_due_month (mes de pago).
alter table public.transactions
  add column if not exists payment_method text;

alter table public.transactions
  drop constraint if exists transactions_payment_method_check;

alter table public.transactions
  add constraint transactions_payment_method_check
  check (
    payment_method is null
    or payment_method in ('credito', 'debito', 'transferencia', 'qr', 'modo')
  );

create index if not exists transactions_payment_method_idx
  on public.transactions(payment_method);

-- Los gastos existentes con datos de tarjeta o de la categoría "Tarjeta"
-- pasan a ser "Tarjeta Crédito".
update public.transactions
set payment_method = 'credito'
where payment_method is null
  and (
    card_brand is not null
    or category_id in (
      select id from public.categories
      where lower(name) in ('tarjeta', 'tarjetas')
    )
  );