-- Migration: acceso a las tablas de subastas
--
-- Si service_role no tiene permisos sobre `bids`, las consultas devuelven 0 filas
-- SIN error: la web muestra 0 pujas aunque la base tenga pujas registradas.
--
-- La primera versión de este archivo también abría las dos tablas a los visitantes
-- (leer teléfonos, insertar pujas, cambiar subastas). Eso lo cierra
-- migration-subastas-permisos.sql, y por eso acá solo queda el servidor.

alter table public.bids enable row level security;
alter table public.auctions enable row level security;

grant select, insert, update, delete on public.bids to service_role;
grant select, insert, update, delete on public.auctions to service_role;
