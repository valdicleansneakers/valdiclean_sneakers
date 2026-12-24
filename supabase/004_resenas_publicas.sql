-- =====================================================================
-- Valdiclean Sneakers · Migración 004: reseñas públicas en la página principal
-- Ejecutar UNA vez en Supabase → SQL Editor, DESPUÉS de 003_calificaciones.sql
-- (se puede repetir sin daño). No modifica vc_owners, vc_orders ni vc_customers.
--
--   vc_order_ratings.is_public  → el dueño puede ocultar una reseña (moderación)
--   vc_public_ratings(n)        → promedio, total y las n reseñas más recientes visibles,
--                                 sólo con estrellas, comentario, fecha y nombre abreviado
--                                 ("Nicole G."). Nunca teléfono, Instagram ni N° de orden.
--   Aviso en tiempo real        → broadcast "vc-ratings" (sin datos personales) al cambiar.
-- =====================================================================

alter table vc_order_ratings add column if not exists is_public boolean not null default true;

-- el dueño sólo puede cambiar la visibilidad (no el puntaje ni el comentario del cliente)
grant update (is_public) on vc_order_ratings to authenticated;
drop policy if exists vc_order_ratings_owner_moderate on vc_order_ratings;
create policy vc_order_ratings_owner_moderate on vc_order_ratings
  for update to authenticated using (vc_is_owner()) with check (vc_is_owner());

-- nombre abreviado: "Nicole González Pérez" → "Nicole G."
create or replace function vc_short_name(p_name text) returns text
language sql immutable set search_path = public as $$
  select case
    when coalesce(trim(p_name), '') = '' then 'Cliente'
    when split_part(regexp_replace(trim(p_name), '\s+', ' ', 'g'), ' ', 2) = '' then initcap(split_part(trim(p_name), ' ', 1))
    else initcap(split_part(regexp_replace(trim(p_name), '\s+', ' ', 'g'), ' ', 1)) || ' '
         || upper(left(split_part(regexp_replace(trim(p_name), '\s+', ' ', 'g'), ' ', 2), 1)) || '.'
  end;
$$;
revoke all on function vc_short_name(text) from public, anon, authenticated;

create or replace function vc_public_ratings(p_limit int default 6) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'avg',   coalesce((select round(avg(rating)::numeric, 2) from vc_order_ratings where is_public), 0),
    'count', (select count(*) from vc_order_ratings where is_public),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'rating', r.rating, 'comment', r.comment, 'created_at', r.created_at,
               'label', vc_short_name(o.data->>'customerName')) order by r.created_at desc)
        from (select * from vc_order_ratings where is_public
               order by created_at desc limit least(greatest(coalesce(p_limit, 6), 1), 20)) r
        left join vc_orders o on o.id = r.order_id), '[]'::jsonb));
$$;
revoke all on function vc_public_ratings(int) from public;
grant execute on function vc_public_ratings(int) to anon, authenticated;

-- aviso en tiempo real para la vista pública (anon no puede leer la tabla por RLS,
-- así que se avisa por Broadcast y el navegador vuelve a pedir vc_public_ratings)
create or replace function vc_ratings_broadcast() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform realtime.send(jsonb_build_object('at', now()), 'changed', 'vc-ratings', false);
  exception when others then null;  -- si Realtime no está disponible, no bloquea la calificación
  end;
  return null;
end $$;
drop trigger if exists vc_ratings_broadcast on vc_order_ratings;
create trigger vc_ratings_broadcast after insert or update or delete on vc_order_ratings
  for each statement execute function vc_ratings_broadcast();
