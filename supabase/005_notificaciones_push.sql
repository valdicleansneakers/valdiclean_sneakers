-- =====================================================================
-- Valdiclean Sneakers · Migración 005: notificaciones Web Push al dueño
-- Ejecutar UNA vez en Supabase → SQL Editor (se puede repetir sin daño),
-- DESPUÉS de publicar la Edge Function "notify-new-order" (ver README).
-- No modifica columnas, datos ni políticas de vc_orders, vc_owners ni vc_customers:
-- sólo agrega un trigger AFTER INSERT en vc_orders que avisa a la Edge Function
-- (si el aviso falla, la reserva se guarda igual).
--
--   vc_push_subscriptions → teléfonos del dueño que activaron notificaciones (RLS: sólo su dueño)
--   vc_push_log           → evita avisos duplicados por orden (sólo el servidor)
--   vc_notify_new_order() → al entrar una reserva nueva llama a la Edge Function (pg_net)
-- =====================================================================

-- pg_net viene incluido en Supabase (llamadas HTTP asíncronas desde la base)
do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'pg_net no disponible: %', sqlerrm;
end $$;

create table if not exists vc_push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid(),
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists vc_push_subscriptions_user_idx on vc_push_subscriptions (user_id);
alter table vc_push_subscriptions enable row level security;
revoke all on vc_push_subscriptions from anon, authenticated;
grant select, insert, update, delete on vc_push_subscriptions to authenticated;
drop policy if exists vc_push_subscriptions_owner on vc_push_subscriptions;
create policy vc_push_subscriptions_owner on vc_push_subscriptions
  for all to authenticated
  using (user_id = auth.uid() and vc_is_owner())
  with check (user_id = auth.uid() and vc_is_owner());

create table if not exists vc_push_log (
  order_id text primary key,
  sent_at  timestamptz not null default now(),
  sent     int not null default 0
);
alter table vc_push_log enable row level security;
revoke all on vc_push_log from anon, authenticated;  -- sólo la Edge Function (service role)

-- URL de la Edge Function de ESTE proyecto (cámbiala si usas otro proyecto de Supabase)
create or replace function vc_notify_new_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- sólo reservas recién creadas (no al subir datos antiguos desde el panel)
  if coalesce((new.data->>'createdAt')::timestamptz, now()) > now() - interval '15 minutes' then
    begin
      perform net.http_post(
        url := 'https://qoimgzjbvxltskngrzse.supabase.co/functions/v1/notify-new-order',
        body := jsonb_build_object('order_id', new.id),
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 8000);
    exception when others then null;  -- nunca bloquea la reserva
    end;
  end if;
  return null;
exception when others then return null;
end $$;
revoke all on function vc_notify_new_order() from public, anon, authenticated;

drop trigger if exists vc_orders_push on vc_orders;
create trigger vc_orders_push after insert on vc_orders
  for each row execute function vc_notify_new_order();
