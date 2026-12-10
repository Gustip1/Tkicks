-- Ventas por encargo (dic 2026)
-- Ejecutar en Supabase → SQL Editor, después de migration-ventas.sql.
-- Se puede correr más de una vez.
--
-- Agrega a la planilla de ventas de dónde salió lo vendido: del stock de la web
-- ('stock') o traído por encargo ('encargo'). Los encargos se cargan a mano en
-- /admin/ventas porque son productos que no están en la web. Las ventas que ya
-- estaban cargadas quedan como 'stock'.

alter table public.sales add column if not exists kind text not null default 'stock';

alter table public.sales drop constraint if exists sales_kind_check;
alter table public.sales add constraint sales_kind_check
  check (kind in ('stock', 'encargo'));

-- Para que el panel vea la columna nueva sin esperar
notify pgrst, 'reload schema';
