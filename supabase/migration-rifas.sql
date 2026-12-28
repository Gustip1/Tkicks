-- Rifas (dic 2026)
-- Ejecutar en Supabase → SQL Editor: pegar el archivo ENTERO y tocar Run.
-- Se puede correr más de una vez.
--
-- Una rifa tiene uno o varios premios (productos de la tienda). Cada persona
-- elige qué premio quiere, compra uno o más números y paga por transferencia.
--
-- Estas tablas tienen nombres y teléfonos: nadie las lee desde el navegador, ni
-- siquiera con sesión. Todo pasa por el servidor (app/api/rifas, app/api/admin/raffles).

create table if not exists public.raffles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  -- draft: solo la ve el dueño · active: a la venta · closed: ya no se venden
  -- números · drawn: sorteada · cancelled: no se hace, hay que devolver
  status text not null default 'draft',
  price_ars integer not null check (price_ars > 0),
  total_numbers integer not null check (total_numbers between 2 and 1000),
  -- 0: del 00 al 99 (como la quiniela) · 1: del 1 al 50
  first_number smallint not null default 1 check (first_number in (0, 1)),
  -- Cuándo se sortea. Al llegar esa hora se deja de vender. Vacío: cuando se vendan todos
  draws_at timestamptz,
  draw_info text,
  -- Número de autorización, si la tiene: se muestra en la página
  permit text,
  rules text,
  winner_number integer,
  winner_purchase_id uuid,
  drawn_at timestamptz,
  draw_method text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.raffles drop constraint if exists raffles_status_check;
alter table public.raffles add constraint raffles_status_check
  check (status in ('draft', 'active', 'closed', 'drawn', 'cancelled'));

create table if not exists public.raffle_prizes (
  id uuid primary key default gen_random_uuid(),
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  -- Si después se borra el producto, el premio queda con su nombre y su foto
  product_id uuid references public.products(id) on delete set null,
  title text not null,
  product_slug text,
  image text,
  -- Los talles entre los que puede elegir quien compra
  sizes text[] not null default '{}',
  position integer not null default 0
);
create index if not exists raffle_prizes_raffle_idx on public.raffle_prizes (raffle_id, position);

create table if not exists public.raffle_purchases (
  id uuid primary key default gen_random_uuid(),
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  prize_id uuid references public.raffle_prizes(id) on delete set null,
  prize_title text not null,
  size text,
  numbers integer[] not null,
  name text not null,
  phone text not null,
  email text,
  amount_ars integer not null,
  -- pending: reservó y falta que pague · review: mandó el comprobante ·
  -- paid: pago confirmado, participa · expired: venció la reserva · cancelled
  status text not null default 'pending',
  proof_url text,
  -- Pagó, pero mientras tanto sus números los tomó otra persona: hay que darle otros
  numbers_lost boolean not null default false,
  channel text not null default 'web',
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.raffle_purchases drop constraint if exists raffle_purchases_status_check;
alter table public.raffle_purchases add constraint raffle_purchases_status_check
  check (status in ('pending', 'review', 'paid', 'expired', 'cancelled'));
create index if not exists raffle_purchases_raffle_idx on public.raffle_purchases (raffle_id, status);

-- Un renglón por número tomado. La clave es lo que impide vender dos veces el mismo
create table if not exists public.raffle_tickets (
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  number integer not null,
  purchase_id uuid not null references public.raffle_purchases(id) on delete cascade,
  primary key (raffle_id, number)
);
create index if not exists raffle_tickets_purchase_idx on public.raffle_tickets (purchase_id);

alter table public.raffles enable row level security;
alter table public.raffle_prizes enable row level security;
alter table public.raffle_purchases enable row level security;
alter table public.raffle_tickets enable row level security;
revoke all on public.raffles, public.raffle_prizes, public.raffle_purchases, public.raffle_tickets from anon, authenticated;
grant all on public.raffles, public.raffle_prizes, public.raffle_purchases, public.raffle_tickets to service_role;

-- ── Guardar una rifa con sus premios, todo junto o nada ─────────────────────
create or replace function public.raffle_save(p_id uuid, p jsonb) returns uuid
language plpgsql
set search_path = public
as $fn$
declare
  v_raffle public.raffles;
  v_id uuid;
  v_live boolean;
  v_item jsonb;
  v_prize uuid;
  v_keep uuid[] := '{}';
  v_pos integer := 0;
begin
  if p_id is null then
    insert into public.raffles (slug, title, description, price_ars, total_numbers, first_number, draws_at, draw_info, permit, rules)
    values (p->>'slug', p->>'title', p->>'description', (p->>'price_ars')::int, (p->>'total_numbers')::int, (p->>'first_number')::smallint,
            (p->>'draws_at')::timestamptz, p->>'draw_info', p->>'permit', p->>'rules')
    returning id into v_id;
  else
    select * into v_raffle from public.raffles where id = p_id for update;
    if v_raffle.id is null then raise exception 'NO_EXISTE'; end if;
    if v_raffle.status in ('drawn', 'cancelled') then raise exception 'RIFA_TERMINADA'; end if;
    v_id := p_id;
    v_live := exists (
      select 1 from public.raffle_purchases
       where raffle_id = v_id and (status in ('review', 'paid') or (status = 'pending' and expires_at > now()))
    );
    -- Con números vendidos no cambian ni el precio ni la cantidad: quien ya compró
    -- lo hizo con esas chances
    if v_live and ((p->>'price_ars')::int <> v_raffle.price_ars
                or (p->>'total_numbers')::int <> v_raffle.total_numbers
                or (p->>'first_number')::int <> v_raffle.first_number) then
      raise exception 'CON_VENTAS';
    end if;
    update public.raffles set
      title = p->>'title', description = p->>'description', price_ars = (p->>'price_ars')::int,
      total_numbers = (p->>'total_numbers')::int, first_number = (p->>'first_number')::smallint,
      draws_at = (p->>'draws_at')::timestamptz, draw_info = p->>'draw_info', permit = p->>'permit', rules = p->>'rules', updated_at = now()
    where id = v_id;
  end if;

  for v_item in select * from jsonb_array_elements(p->'prizes') loop
    v_prize := nullif(v_item->>'id', '')::uuid;
    if v_prize is not null then
      update public.raffle_prizes set
        title = v_item->>'title', product_id = nullif(v_item->>'product_id', '')::uuid, product_slug = v_item->>'product_slug', image = v_item->>'image',
        sizes = array(select jsonb_array_elements_text(v_item->'sizes')), position = v_pos
      where id = v_prize and raffle_id = v_id;
      if not found then raise exception 'PREMIO_NO_EXISTE'; end if;
    else
      insert into public.raffle_prizes (raffle_id, product_id, title, product_slug, image, sizes, position)
      values (v_id, nullif(v_item->>'product_id', '')::uuid, v_item->>'title', v_item->>'product_slug', v_item->>'image',
              array(select jsonb_array_elements_text(v_item->'sizes')), v_pos)
      returning id into v_prize;
    end if;
    v_keep := v_keep || v_prize;
    v_pos := v_pos + 1;
  end loop;
  if v_pos = 0 then raise exception 'SIN_PREMIOS'; end if;

  -- Un premio que alguien ya eligió no se puede sacar
  if exists (
    select 1 from public.raffle_purchases
     where raffle_id = v_id and prize_id is not null and not (prize_id = any (v_keep))
       and (status in ('review', 'paid') or (status = 'pending' and expires_at > now()))
  ) then
    raise exception 'PREMIO_ELEGIDO';
  end if;
  delete from public.raffle_prizes where raffle_id = v_id and not (id = any (v_keep));
  return v_id;
end;
$fn$;

-- ── Estado de la rifa ───────────────────────────────────────────────────────
create or replace function public.raffle_set_status(p_raffle_id uuid, p_status text) returns void
language plpgsql
set search_path = public
as $fn$
declare
  v_raffle public.raffles;
begin
  select * into v_raffle from public.raffles where id = p_raffle_id for update;
  if v_raffle.id is null then raise exception 'NO_EXISTE'; end if;
  if v_raffle.status in ('drawn', 'cancelled') then raise exception 'RIFA_TERMINADA'; end if;
  if p_status not in ('draft', 'active', 'closed', 'cancelled') then raise exception 'ESTADO_INVALIDO'; end if;
  if p_status = 'active' and v_raffle.draws_at is not null and v_raffle.draws_at <= now() then raise exception 'FECHA_PASADA'; end if;
  if p_status = 'draft' and exists (
    select 1 from public.raffle_purchases where raffle_id = p_raffle_id and (status in ('review', 'paid') or (status = 'pending' and expires_at > now()))
  ) then
    raise exception 'CON_VENTAS';
  end if;
  update public.raffles set status = p_status, updated_at = now() where id = p_raffle_id;
end;
$fn$;

-- Solo una rifa sin plata de nadie: con pagos hay que cancelarla y devolver
create or replace function public.raffle_delete(p_raffle_id uuid) returns void
language plpgsql
set search_path = public
as $fn$
begin
  perform 1 from public.raffles where id = p_raffle_id for update;
  if exists (
    select 1 from public.raffle_purchases where raffle_id = p_raffle_id and (status in ('review', 'paid') or (status = 'pending' and expires_at > now()))
  ) then
    raise exception 'CON_VENTAS';
  end if;
  delete from public.raffles where id = p_raffle_id;
end;
$fn$;

-- ── Números ocupados (una reserva vencida no cuenta) ────────────────────────
create or replace function public.raffle_taken_numbers(p_raffle_id uuid) returns integer[]
language sql
stable
set search_path = public
as $fn$
  select coalesce(array_agg(t.number order by t.number), '{}')
    from public.raffle_tickets t
    join public.raffle_purchases p on p.id = t.purchase_id
   where t.raffle_id = p_raffle_id
     and (p.status in ('review', 'paid') or (p.status = 'pending' and p.expires_at > now()));
$fn$;

create or replace function public.raffle_free_expired(p_raffle_id uuid) returns void
language plpgsql
set search_path = public
as $fn$
begin
  update public.raffle_purchases set status = 'expired'
   where raffle_id = p_raffle_id and status = 'pending' and expires_at <= now();
  delete from public.raffle_tickets t using public.raffle_purchases p
   where t.purchase_id = p.id and p.raffle_id = p_raffle_id and p.status in ('expired', 'cancelled');
end;
$fn$;

-- ── Reservar ────────────────────────────────────────────────────────────────
-- El monto sale de acá, nunca del navegador. Bloquea la rifa mientras reserva:
-- si dos personas tocan el mismo número a la vez, una lo tiene y la otra se entera.
create or replace function public.raffle_reserve(
  p_raffle_id uuid, p_prize_id uuid, p_size text, p_numbers integer[],
  p_name text, p_phone text, p_email text default null,
  p_hold_minutes integer default 120, p_manual boolean default false
) returns public.raffle_purchases
language plpgsql
set search_path = public
as $fn$
declare
  v_raffle public.raffles;
  v_prize public.raffle_prizes;
  v_purchase public.raffle_purchases;
  v_numbers integer[];
  v_busy integer[];
begin
  select * into v_raffle from public.raffles where id = p_raffle_id for update;
  if v_raffle.id is null then raise exception 'NO_EXISTE'; end if;
  if v_raffle.status <> 'active' and not (p_manual and v_raffle.status = 'closed') then raise exception 'NO_DISPONIBLE'; end if;
  if not p_manual and v_raffle.draws_at is not null and v_raffle.draws_at <= now() then raise exception 'NO_DISPONIBLE'; end if;

  select * into v_prize from public.raffle_prizes where id = p_prize_id and raffle_id = p_raffle_id;
  if v_prize.id is null then raise exception 'PREMIO_NO_EXISTE'; end if;
  if cardinality(v_prize.sizes) > 0 and (p_size is null or not (p_size = any (v_prize.sizes))) then raise exception 'TALLE_INVALIDO'; end if;

  select array_agg(distinct n order by n) into v_numbers from unnest(p_numbers) n;
  if v_numbers is null then raise exception 'SIN_NUMEROS'; end if;
  if cardinality(v_numbers) > 10 and not p_manual then raise exception 'MUCHOS_NUMEROS'; end if;
  if exists (select 1 from unnest(v_numbers) n where n is null or n < v_raffle.first_number or n >= v_raffle.first_number + v_raffle.total_numbers) then
    raise exception 'NUMERO_INVALIDO';
  end if;

  perform public.raffle_free_expired(p_raffle_id);

  -- Nadie frena la rifa reservando de más sin pagar
  if not p_manual and (
    select count(*) from public.raffle_purchases where raffle_id = p_raffle_id and phone = p_phone and status = 'pending'
  ) >= 3 then
    raise exception 'MUCHAS_RESERVAS';
  end if;

  select array_agg(number order by number) into v_busy from public.raffle_tickets where raffle_id = p_raffle_id and number = any (v_numbers);
  if v_busy is not null then
    raise exception 'NUMEROS_OCUPADOS' using detail = array_to_string(v_busy, ',');
  end if;

  insert into public.raffle_purchases (raffle_id, prize_id, prize_title, size, numbers, name, phone, email, amount_ars, channel, expires_at)
  values (p_raffle_id, v_prize.id, v_prize.title, case when cardinality(v_prize.sizes) > 0 then p_size end, v_numbers, p_name, p_phone, p_email,
          v_raffle.price_ars * cardinality(v_numbers), case when p_manual then 'manual' else 'web' end, now() + make_interval(mins => p_hold_minutes))
  returning * into v_purchase;
  insert into public.raffle_tickets (raffle_id, number, purchase_id) select p_raffle_id, n, v_purchase.id from unnest(v_numbers) n;
  return v_purchase;
end;
$fn$;

-- Vuelve a tomar los números de una compra que los había perdido. Dice si pudo
create or replace function public.raffle_hold_numbers(p_purchase public.raffle_purchases, p_numbers integer[]) returns boolean
language plpgsql
set search_path = public
as $fn$
begin
  if exists (select 1 from public.raffle_tickets where raffle_id = p_purchase.raffle_id and number = any (p_numbers) and purchase_id <> p_purchase.id) then
    return false;
  end if;
  delete from public.raffle_tickets where purchase_id = p_purchase.id;
  insert into public.raffle_tickets (raffle_id, number, purchase_id) select p_purchase.raffle_id, n, p_purchase.id from unnest(p_numbers) n;
  return true;
end;
$fn$;

-- ── Comprobante ─────────────────────────────────────────────────────────────
-- Si la reserva venció y los números siguen libres, los recupera. Si ya los tomó
-- otro, el comprobante se guarda igual y queda marcado para resolverlo a mano.
create or replace function public.raffle_attach_proof(p_purchase_id uuid, p_url text) returns public.raffle_purchases
language plpgsql
set search_path = public
as $fn$
declare
  v_purchase public.raffle_purchases;
  v_status text;
  v_held boolean;
begin
  select r.status into v_status from public.raffles r join public.raffle_purchases p on p.raffle_id = r.id where p.id = p_purchase_id for update of r;
  if v_status is null then raise exception 'NO_EXISTE'; end if;
  select * into v_purchase from public.raffle_purchases where id = p_purchase_id for update;
  if v_purchase.status = 'cancelled' or v_status in ('drawn', 'cancelled') then raise exception 'RIFA_TERMINADA'; end if;

  if v_purchase.status in ('pending', 'expired') then
    perform public.raffle_free_expired(v_purchase.raffle_id);
    v_held := public.raffle_hold_numbers(v_purchase, v_purchase.numbers);
    update public.raffle_purchases set status = 'review', expires_at = null, proof_url = p_url, numbers_lost = not v_held where id = p_purchase_id returning * into v_purchase;
  else
    update public.raffle_purchases set proof_url = p_url where id = p_purchase_id returning * into v_purchase;
  end if;
  return v_purchase;
end;
$fn$;

-- ── Confirmar el pago (con otros números si los suyos ya no están) ──────────
create or replace function public.raffle_confirm(p_purchase_id uuid, p_numbers integer[] default null) returns public.raffle_purchases
language plpgsql
set search_path = public
as $fn$
declare
  v_purchase public.raffle_purchases;
  v_raffle public.raffles;
  v_numbers integer[];
begin
  select r.* into v_raffle from public.raffles r join public.raffle_purchases p on p.raffle_id = r.id where p.id = p_purchase_id for update of r;
  if v_raffle.id is null then raise exception 'NO_EXISTE'; end if;
  if v_raffle.status in ('drawn', 'cancelled') then raise exception 'RIFA_TERMINADA'; end if;
  select * into v_purchase from public.raffle_purchases where id = p_purchase_id for update;
  if v_purchase.status = 'paid' and p_numbers is null then return v_purchase; end if;

  select array_agg(distinct n order by n) into v_numbers from unnest(coalesce(p_numbers, v_purchase.numbers)) n;
  if cardinality(v_numbers) is distinct from cardinality(v_purchase.numbers) then raise exception 'CANTIDAD_DISTINTA'; end if;
  if exists (select 1 from unnest(v_numbers) n where n < v_raffle.first_number or n >= v_raffle.first_number + v_raffle.total_numbers) then
    raise exception 'NUMERO_INVALIDO';
  end if;
  perform public.raffle_free_expired(v_raffle.id);
  if not public.raffle_hold_numbers(v_purchase, v_numbers) then raise exception 'NUMEROS_OCUPADOS'; end if;
  update public.raffle_purchases set status = 'paid', numbers = v_numbers, numbers_lost = false, expires_at = null, paid_at = coalesce(paid_at, now())
   where id = p_purchase_id returning * into v_purchase;
  return v_purchase;
end;
$fn$;

create or replace function public.raffle_cancel_purchase(p_purchase_id uuid) returns void
language plpgsql
set search_path = public
as $fn$
declare
  v_status text;
begin
  select r.status into v_status from public.raffles r join public.raffle_purchases p on p.raffle_id = r.id where p.id = p_purchase_id for update of r;
  if v_status is null then raise exception 'NO_EXISTE'; end if;
  if v_status = 'drawn' then raise exception 'RIFA_TERMINADA'; end if;
  update public.raffle_purchases set status = 'cancelled', expires_at = null where id = p_purchase_id;
  delete from public.raffle_tickets where purchase_id = p_purchase_id;
end;
$fn$;

-- ── Sortear ─────────────────────────────────────────────────────────────────
-- Participan solo los números pagados. Con comprobantes sin revisar o reservas
-- vigentes no deja: alguien que ya pagó podría quedar afuera.
create or replace function public.raffle_draw(p_raffle_id uuid, p_number integer, p_method text) returns public.raffle_purchases
language plpgsql
set search_path = public
as $fn$
declare
  v_raffle public.raffles;
  v_purchase public.raffle_purchases;
begin
  select * into v_raffle from public.raffles where id = p_raffle_id for update;
  if v_raffle.id is null then raise exception 'NO_EXISTE'; end if;
  if v_raffle.status not in ('active', 'closed') then raise exception 'RIFA_TERMINADA'; end if;
  if p_method not in ('web', 'manual') then raise exception 'ESTADO_INVALIDO'; end if;
  perform public.raffle_free_expired(p_raffle_id);
  if exists (select 1 from public.raffle_purchases where raffle_id = p_raffle_id and status in ('pending', 'review')) then
    raise exception 'HAY_PENDIENTES';
  end if;
  select p.* into v_purchase from public.raffle_tickets t join public.raffle_purchases p on p.id = t.purchase_id
   where t.raffle_id = p_raffle_id and t.number = p_number and p.status = 'paid';
  if v_purchase.id is null then raise exception 'NO_VENDIDO'; end if;
  update public.raffles set status = 'drawn', winner_number = p_number, winner_purchase_id = v_purchase.id, drawn_at = now(), draw_method = p_method, updated_at = now()
   where id = p_raffle_id;
  return v_purchase;
end;
$fn$;

-- Ninguna de estas funciones se puede llamar desde el navegador
do $do$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('raffle_save', 'raffle_set_status', 'raffle_delete', 'raffle_taken_numbers', 'raffle_free_expired',
       'raffle_reserve', 'raffle_hold_numbers', 'raffle_attach_proof', 'raffle_confirm', 'raffle_cancel_purchase', 'raffle_draw')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$do$;

notify pgrst, 'reload schema';
