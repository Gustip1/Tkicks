-- Gastos del negocio (dic 2026)
-- Ejecutar en Supabase → SQL Editor. Se puede correr más de una vez.
--
-- Publicidad, impuestos, comisiones y demás gastos, para ver en
-- /admin/ventas → Gastos cuánto queda de la ganancia de las ventas después de
-- pagarlos. Todo en dólares, como las ventas; si el gasto se pagó en pesos
-- quedan también los pesos y el dólar con el que se convirtió.
--
-- Solo para el admin: no se lee desde la tienda.

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  -- Día del gasto (lo carga el dueño; puede ser anterior a hoy)
  spent_on date not null,
  category text not null,
  description text not null,
  amount_usd numeric(12,2) not null check (amount_usd > 0),
  amount_ars numeric(16,2) check (amount_ars is null or amount_ars > 0),
  dollar_rate numeric(12,2) check (dollar_rate is null or dollar_rate > 0),
  created_at timestamptz not null default now()
);

alter table public.expenses drop constraint if exists expenses_category_check;
alter table public.expenses add constraint expenses_category_check
  check (category in ('publicidad', 'impuestos', 'comisiones', 'envios', 'herramientas', 'fijos', 'otros'));

create index if not exists expenses_spent_on_idx on public.expenses (spent_on desc);

alter table public.expenses enable row level security;

drop policy if exists "expenses_admin_all" on public.expenses;
create policy "expenses_admin_all" on public.expenses
  for all using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

revoke all on public.expenses from anon;

-- Para que el panel vea la tabla nueva sin esperar
notify pgrst, 'reload schema';
