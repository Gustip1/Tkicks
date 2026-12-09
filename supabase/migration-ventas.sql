-- Planilla de ventas (dic 2026)
-- Ejecutar en Supabase → SQL Editor. Se puede correr más de una vez.
--
-- Cada vez que el dueño marca un producto como vendido en /admin/productos
-- queda una fila acá: fecha, si fue online o presencial, cuánto costó, a
-- cuánto se vendió y la ganancia. Se ve y se descarga en Excel en /admin/ventas.
--
-- Solo para el admin: tiene costos y ganancias, no se lee desde la tienda.

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  -- Si después se borra el producto, la venta queda (con su nombre)
  product_id uuid references public.products(id) on delete set null,
  product_title text not null,
  size text,
  -- Día en que se vendió (lo carga el dueño; puede ser anterior a hoy)
  sold_on date not null,
  channel text not null,
  cost_usd numeric(12,2) not null check (cost_usd > 0),
  price_usd numeric(12,2) not null check (price_usd > 0),
  profit_usd numeric(12,2) generated always as (price_usd - cost_usd) stored,
  note text,
  -- Si al cargarla se descontó una unidad del stock
  stock_discounted boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.sales drop constraint if exists sales_channel_check;
alter table public.sales add constraint sales_channel_check
  check (channel in ('online', 'presencial'));

create index if not exists sales_sold_on_idx on public.sales (sold_on desc);

alter table public.sales enable row level security;

drop policy if exists "sales_admin_all" on public.sales;
create policy "sales_admin_all" on public.sales
  for all using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

revoke all on public.sales from anon;

-- Registra la venta y, si se pide, descuenta una unidad del talle: las dos
-- cosas juntas o ninguna (si el talle no tiene stock no queda la venta a medias).
create or replace function public.register_sale(
  p_product_id uuid,
  p_size text,
  p_sold_on date,
  p_channel text,
  p_cost_usd numeric,
  p_price_usd numeric,
  p_note text default null,
  p_discount_stock boolean default true
) returns public.sales
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_title text;
  v_changed integer;
  v_sale public.sales;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin') then
    raise exception 'Solo el administrador puede registrar ventas';
  end if;

  select title into v_title from public.products where id = p_product_id;
  if v_title is null then
    raise exception 'El producto no existe';
  end if;

  if p_discount_stock then
    update public.product_variants
       set stock = stock - 1
     where product_id = p_product_id and size = p_size and stock > 0;
    get diagnostics v_changed = row_count;
    if v_changed = 0 then
      raise exception 'SIN_STOCK';
    end if;
  end if;

  insert into public.sales (product_id, product_title, size, sold_on, channel, cost_usd, price_usd, note, stock_discounted)
  values (p_product_id, v_title, nullif(trim(p_size), ''), p_sold_on, p_channel, p_cost_usd, p_price_usd, nullif(trim(coalesce(p_note, '')), ''), p_discount_stock)
  returning * into v_sale;

  return v_sale;
end;
$fn$;

revoke all on function public.register_sale(uuid, text, date, text, numeric, numeric, text, boolean) from public, anon;
grant execute on function public.register_sale(uuid, text, date, text, numeric, numeric, text, boolean) to authenticated;
