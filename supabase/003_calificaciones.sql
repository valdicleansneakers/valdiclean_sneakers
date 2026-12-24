-- =====================================================================
-- Valdiclean Sneakers · Migración 003: encuesta de satisfacción post-entrega
-- Ejecutar UNA vez en Supabase → SQL Editor (se puede repetir sin daño).
-- Requiere schema.sql (vc_orders y vc_is_owner()). No modifica vc_owners,
-- vc_orders, vc_customers, vc_expenses ni vc_owner_motivation.
--
--   vc_order_ratings                  → 1 calificación por orden (1..5 + comentario ≤ 400)
--   vc_submit_order_rating(...)       → el cliente califica desde "Sigue tu pedido" (una sola vez)
--   vc_get_order_rating(...)          → el cliente ve su propia calificación (con su dato de contacto)
--   Lectura de todas las calificaciones: sólo el dueño (vc_is_owner()).
-- =====================================================================

create table if not exists vc_order_ratings (
  order_id   text primary key references vc_orders(id) on delete cascade,
  rating     int  not null check (rating between 1 and 5),
  comment    text check (comment is null or char_length(comment) <= 400),
  created_at timestamptz not null default now()
);
create index if not exists vc_order_ratings_created_idx on vc_order_ratings (created_at desc);

alter table vc_order_ratings enable row level security;

-- nadie escribe directo en la tabla: los clientes sólo pasan por la función de abajo
revoke all on vc_order_ratings from anon, authenticated;
grant select, delete on vc_order_ratings to authenticated;

drop policy if exists vc_order_ratings_owner_read on vc_order_ratings;
create policy vc_order_ratings_owner_read on vc_order_ratings
  for select to authenticated using (vc_is_owner());

drop policy if exists vc_order_ratings_owner_delete on vc_order_ratings;
create policy vc_order_ratings_owner_delete on vc_order_ratings
  for delete to authenticated using (vc_is_owner());

-- ---------- verificación del cliente ----------
-- El N° de orden es correlativo (fácil de adivinar), así que además se pide un dato que sólo
-- conoce el cliente: los últimos 4+ dígitos de su WhatsApp o su @usuario de Instagram.
create or replace function vc_rating_token_ok(p_phone text, p_instagram text, p_token text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(
    (length(regexp_replace(coalesce(p_token, ''), '\D', '', 'g')) >= 4
       and p_phone is not null
       and right(p_phone, length(regexp_replace(p_token, '\D', '', 'g'))) = regexp_replace(p_token, '\D', '', 'g'))
    or
    (p_instagram is not null
       and trim(coalesce(p_token, '')) ~* '^@?[a-z0-9._]{1,30}$'
       and '@' || regexp_replace(lower(trim(p_token)), '^@+', '') = p_instagram),
    false);
$$;
revoke all on function vc_rating_token_ok(text, text, text) from public, anon, authenticated;

-- ---------- el cliente envía su calificación (una vez por orden) ----------
create or replace function vc_submit_order_rating(p_order_id text, p_token text, p_rating int, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id text := upper(trim(coalesce(p_order_id, '')));
  v_o record;
  v_r vc_order_ratings;
  v_comment text := nullif(left(trim(coalesce(p_comment, '')), 400), '');
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    return jsonb_build_object('ok', false, 'error', 'rating');
  end if;
  select id, phone, instagram, status into v_o from vc_orders where id = v_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not vc_rating_token_ok(v_o.phone, v_o.instagram, p_token) then
    return jsonb_build_object('ok', false, 'error', 'token');
  end if;
  if v_o.status is distinct from 'entregado' then
    return jsonb_build_object('ok', false, 'error', 'not_delivered');
  end if;

  insert into vc_order_ratings (order_id, rating, comment) values (v_id, p_rating, v_comment)
  on conflict (order_id) do nothing
  returning * into v_r;
  if v_r.order_id is not null then
    return jsonb_build_object('ok', true, 'created', true, 'rating', v_r.rating, 'comment', v_r.comment, 'created_at', v_r.created_at);
  end if;

  -- ya había calificado: no se reemplaza (sin reenvíos), se devuelve la existente
  select * into v_r from vc_order_ratings where order_id = v_id;
  return jsonb_build_object('ok', true, 'created', false, 'rating', v_r.rating, 'comment', v_r.comment, 'created_at', v_r.created_at);
end $$;

-- ---------- el cliente consulta SU calificación ----------
create or replace function vc_get_order_rating(p_order_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_id text := upper(trim(coalesce(p_order_id, '')));
  v_o record;
  v_r vc_order_ratings;
begin
  select id, phone, instagram into v_o from vc_orders where id = v_id;
  if not found or not vc_rating_token_ok(v_o.phone, v_o.instagram, p_token) then
    return jsonb_build_object('ok', false);
  end if;
  select * into v_r from vc_order_ratings where order_id = v_id;
  if v_r.order_id is null then return jsonb_build_object('ok', true, 'rated', false); end if;
  return jsonb_build_object('ok', true, 'rated', true, 'rating', v_r.rating, 'comment', v_r.comment, 'created_at', v_r.created_at);
end $$;

revoke all on function vc_submit_order_rating(text, text, int, text) from public;
revoke all on function vc_get_order_rating(text, text) from public;
grant execute on function vc_submit_order_rating(text, text, int, text) to anon, authenticated;
grant execute on function vc_get_order_rating(text, text) to anon, authenticated;

-- tiempo real para el panel del dueño (RLS sigue aplicando: sólo el dueño recibe filas)
do $$ begin
  alter publication supabase_realtime add table vc_order_ratings;
exception when others then null;
end $$;
