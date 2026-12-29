-- Subastas: los datos de quien puja quedan solo para el servidor.
--
-- Una migración anterior había dejado las tablas de subastas abiertas a cualquiera:
-- se podían leer el nombre y el teléfono de cada persona que pujó, cargar pujas sin
-- pasar por la web y cambiar el precio o la hora de cierre. La web y el panel no
-- necesitan nada de eso: leen y escriben desde el servidor (service_role).
--
-- Se corre entera, una sola vez, en el SQL Editor de Supabase. Si se corre de nuevo
-- no pasa nada. No borra ni cambia ninguna subasta ni ninguna puja.

alter table public.auctions enable row level security;
alter table public.bids enable row level security;

drop policy if exists "read bids" on public.bids;
drop policy if exists "insert bids" on public.bids;
drop policy if exists "read auctions" on public.auctions;
drop policy if exists "update auctions" on public.auctions;

revoke all on table public.bids from public, anon, authenticated;
revoke all on table public.auctions from public, anon, authenticated;
grant select, insert, update, delete on table public.bids to service_role;
grant select, insert, update, delete on table public.auctions to service_role;

-- Pujar: solo a través de la web, que valida los datos y limita los intentos
revoke all on function public.place_bid(uuid, numeric, text, text, text) from public, anon, authenticated;
grant execute on function public.place_bid(uuid, numeric, text, text, text) to service_role;

-- Tiene que responder «cerrado» en las tres columnas
select
  case when has_table_privilege('anon', 'public.bids', 'select') then 'ABIERTO' else 'cerrado' end as leer_telefonos,
  case when has_table_privilege('anon', 'public.auctions', 'update') then 'ABIERTO' else 'cerrado' end as cambiar_subastas,
  case when has_function_privilege('anon', 'public.place_bid(uuid, numeric, text, text, text)', 'execute') then 'ABIERTO' else 'cerrado' end as pujar_por_afuera;
