-- =====================================================================
-- Valdiclean Sneakers · esquema Supabase
-- Ejecuta este archivo completo en Supabase → SQL Editor (se puede re-ejecutar).
--
-- Seguridad:
--   * Las tablas sólo las lee/escribe el DUEÑO (usuario de Supabase Auth registrado en vc_owners).
--   * Los clientes (anónimos) NO leen tablas: usan funciones públicas que devuelven lo justo:
--       vc_public_config()   → horarios, resultados visibles y cupos usados (sin datos de clientes)
--       vc_create_order()    → crea la reserva validando cupos/bloques en el servidor
--       vc_track(q)          → "Sigue tu pedido" por N° de orden, WhatsApp o @instagram (sin teléfono)
--       vc_customer_card()   → tarjeta Club Valdiclean (primer nombre y sellos) para canjear el 5º pedido
-- =====================================================================


-- ---------- tablas ----------
create table if not exists vc_orders (
  id text primary key,
  data jsonb not null,
  cleaning_date date, reception_date date, delivery_date date,
  reception_slot text, delivery_slot text,
  pairs int not null default 0,
  status text,
  phone text, instagram text,
  updated_at timestamptz not null default now()
);
create index if not exists vc_orders_cleaning_idx on vc_orders (cleaning_date);
create index if not exists vc_orders_phone_idx on vc_orders (phone);
create index if not exists vc_orders_instagram_idx on vc_orders (instagram);

create table if not exists vc_customers (
  id text primary key,
  data jsonb not null,
  phone text, instagram text,
  updated_at timestamptz not null default now()
);
create index if not exists vc_customers_phone_idx on vc_customers (phone);
create index if not exists vc_customers_instagram_idx on vc_customers (instagram);

-- claves: 'settings' (incluye grilla semanal y excepciones), 'results', 'orderSeq'
create table if not exists vc_config (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- dueños con acceso total (agrega tu usuario después de crearlo en Authentication)
create table if not exists vc_owners (user_id uuid primary key);

-- ---------- columnas derivadas del JSON (el cliente sólo envía id + data) ----------
create or replace function vc_orders_cols() returns trigger language plpgsql as $$
begin
  new.cleaning_date  := (new.data->>'cleaningDate')::date;
  new.reception_date := (new.data->>'receptionDate')::date;
  new.delivery_date  := (new.data->>'deliveryDate')::date;
  new.reception_slot := new.data->>'receptionSlot';
  new.delivery_slot  := new.data->>'deliverySlot';
  new.pairs          := coalesce(jsonb_array_length(new.data->'pairs'), 0);
  new.status         := new.data->>'status';
  new.phone          := coalesce(new.data->>'phone', '');
  new.instagram      := coalesce(new.data->>'instagram', '');
  new.updated_at     := now();
  return new;
end $$;
drop trigger if exists vc_orders_cols on vc_orders;
create trigger vc_orders_cols before insert or update on vc_orders for each row execute function vc_orders_cols();

create or replace function vc_customers_cols() returns trigger language plpgsql as $$
begin
  new.phone := coalesce(new.data->>'phone', '');
  new.instagram := coalesce(new.data->>'instagram', '');
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists vc_customers_cols on vc_customers;
create trigger vc_customers_cols before insert or update on vc_customers for each row execute function vc_customers_cols();

-- ---------- seguridad (RLS) ----------
create or replace function vc_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from vc_owners where user_id = auth.uid());
$$;

alter table vc_orders    enable row level security;
alter table vc_customers enable row level security;
alter table vc_config    enable row level security;
alter table vc_owners    enable row level security;

drop policy if exists vc_orders_owner on vc_orders;
create policy vc_orders_owner on vc_orders for all to authenticated using (vc_is_owner()) with check (vc_is_owner());
drop policy if exists vc_customers_owner on vc_customers;
create policy vc_customers_owner on vc_customers for all to authenticated using (vc_is_owner()) with check (vc_is_owner());
drop policy if exists vc_config_owner on vc_config;
create policy vc_config_owner on vc_config for all to authenticated using (vc_is_owner()) with check (vc_is_owner());
drop policy if exists vc_owners_self on vc_owners;
create policy vc_owners_self on vc_owners for select to authenticated using (user_id = auth.uid());

revoke all on vc_orders, vc_customers, vc_config, vc_owners from anon;

-- ---------- horario efectivo (misma lógica que src/lib/schedule.ts) ----------
-- weekly es un arreglo de 7 días: índice 0 = domingo (igual que extract(dow) y Date.getDay()).
create or replace function vc_is_open(p_settings jsonb, p_date date) returns boolean
language sql immutable as $$
  select case
    when p_settings->'overrides' ? p_date::text
      then not coalesce((p_settings->'overrides'->(p_date::text)->>'closed')::boolean, false)
    else coalesce((p_settings->'weekly'->(extract(dow from p_date)::int)->>'open')::boolean, false)
  end;
$$;

create or replace function vc_blocks(p_settings jsonb, p_date date, p_kind text) returns jsonb
language sql immutable as $$
  select case
    when not vc_is_open(p_settings, p_date) then '[]'::jsonb
    when p_settings->'overrides' ? p_date::text
      then coalesce(p_settings->'overrides'->(p_date::text)->p_kind, p_settings->'weekly'->(extract(dow from p_date)::int)->p_kind, '[]'::jsonb)
    else coalesce(p_settings->'weekly'->(extract(dow from p_date)::int)->p_kind, '[]'::jsonb)
  end;
$$;

-- valida un bloque horario con su tope opcional; lanza error si no existe o está lleno
create or replace function vc_check_block(p_settings jsonb, p_date date, p_kind text, p_slot text, p_pairs int)
returns void language plpgsql as $$
declare v_block jsonb; v_cap int; v_used int; v_unit text := coalesce(p_settings->>'blockCapacityUnit', 'pares');
begin
  select b into v_block from jsonb_array_elements(vc_blocks(p_settings, p_date, p_kind)) b
   where (b->>'start') || ' – ' || (b->>'end') = p_slot limit 1;
  if v_block is null then
    raise exception 'Ese horario de % ya no está disponible. Elige otro bloque.', case when p_kind = 'reception' then 'recepción' else 'entrega' end;
  end if;
  v_cap := nullif(v_block->>'capacity', '')::int;
  if v_cap is null or v_cap <= 0 then return; end if;
  if p_kind = 'reception' then
    select case when v_unit = 'pares' then coalesce(sum(pairs), 0) else count(*) end into v_used
      from vc_orders where reception_date = p_date and reception_slot = p_slot and status <> 'cancelado';
  else
    select case when v_unit = 'pares' then coalesce(sum(pairs), 0) else count(*) end into v_used
      from vc_orders where delivery_date = p_date and delivery_slot = p_slot and status <> 'cancelado';
  end if;
  if v_used + (case when v_unit = 'pares' then p_pairs else 1 end) > v_cap then
    raise exception 'El bloque % de % ya está lleno. Elige otro.', p_slot, case when p_kind = 'reception' then 'recepción' else 'entrega' end;
  end if;
end $$;

-- ---------- funciones públicas ----------
create or replace function vc_public_config() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'settings', (select data - 'adminPin' from vc_config where key = 'settings'),
    'results', coalesce((
      select jsonb_agg(r) from jsonb_array_elements(coalesce((select data from vc_config where key = 'results'), '[]'::jsonb)) r
       where coalesce((r->>'visible')::boolean, true)), '[]'::jsonb),
    'usage', jsonb_build_object(
      'days', coalesce((
        select jsonb_object_agg(d, p) from (
          select cleaning_date::text d, sum(pairs) p from vc_orders
           where status <> 'cancelado' and cleaning_date >= current_date - 2 group by 1) x), '{}'::jsonb),
      'blocks', coalesce((
        select jsonb_object_agg(k, jsonb_build_object('pares', p, 'ordenes', c)) from (
          select reception_date::text || '|reception|' || reception_slot k, sum(pairs) p, count(*) c from vc_orders
           where status <> 'cancelado' and reception_date >= current_date - 2 group by 1
          union all
          select delivery_date::text || '|delivery|' || delivery_slot, sum(pairs), count(*) from vc_orders
           where status <> 'cancelado' and delivery_date >= current_date - 2 group by 1) y), '{}'::jsonb)
    )
  );
$$;

-- tarjeta Club Valdiclean (sólo primer nombre y sellos) para mostrar/canjear el 5º pedido gratis
create or replace function vc_customer_card(p_phone text, p_instagram text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'name', split_part(c.data->>'name', ' ', 1),
    'phone', '', 'instagram', c.instagram,
    'stamps', coalesce((c.data->>'stamps')::int, 0), 'freeCredits', coalesce((c.data->>'freeCredits')::int, 0),
    'totalCleanings', coalesce((c.data->>'totalCleanings')::int, 0), 'redemptions', '[]'::jsonb, 'createdAt', c.data->>'createdAt')
  from vc_customers c
  where (coalesce(p_phone, '') <> '' and c.phone = p_phone)
     or (coalesce(p_instagram, '') <> '' and c.instagram = lower(p_instagram))
  order by (coalesce(p_phone, '') <> '' and c.phone = p_phone) desc
  limit 1;
$$;

-- datos públicos de un pedido (sin teléfono, Instagram, pagos ni notas internas)
create or replace function vc_public_order(p jsonb) returns jsonb
language sql immutable as $$
  select (p - 'phone' - 'instagram' - 'customerId' - 'customerName' - 'notes' - 'paid' - 'discount'
            - 'packDiscount' - 'subtotal' - 'scheduleReview' - 'stampsCredited')
         || jsonb_build_object('firstName', split_part(p->>'customerName', ' ', 1));
$$;

create or replace function vc_track(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := trim(coalesce(p_q, ''));
  v_digits text := regexp_replace(v_q, '\D', '', 'g');
  v_phone text;
  v_ig text;
begin
  if length(v_q) < 3 then return '[]'::jsonb; end if;
  if v_digits ~ '^9\d{8}$' then v_phone := '56' || v_digits;
  elsif v_digits ~ '^569\d{8}$' then v_phone := v_digits;
  end if;
  if v_q ~* '^@?[a-z0-9._]{1,30}$' then v_ig := '@' || regexp_replace(lower(v_q), '^@+', ''); end if;
  return coalesce((
    select jsonb_agg(vc_public_order(o.data) order by o.cleaning_date desc)
      from (select data, cleaning_date from vc_orders
             where id = upper(v_q)
                or (v_phone is not null and phone = v_phone)
                or (v_ig is not null and instagram = v_ig)
             order by cleaning_date desc limit 10) o), '[]'::jsonb);
end $$;

-- crea la reserva: valida cupos diarios, bloques, fidelidad y asigna el N° de orden
create or replace function vc_create_order(p_order jsonb, p_customer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_settings jsonb;
  v_today date := (now() at time zone 'America/Santiago')::date;
  v_rec date := (p_order->>'receptionDate')::date;
  v_cle date := (p_order->>'cleaningDate')::date;
  v_del date := (p_order->>'deliveryDate')::date;
  v_n int := coalesce(jsonb_array_length(p_order->'pairs'), 0);
  v_cap int; v_used int;
  v_phone text := coalesce(p_customer->>'phone', '');
  v_ig text := lower(coalesce(p_customer->>'instagram', ''));
  v_cust jsonb;
  v_year text := to_char(now() at time zone 'America/Santiago', 'YYYY');
  v_seq int; v_id text;
  v_now text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_order jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('vc_create_order'));
  select data into v_settings from vc_config where key = 'settings';
  if v_settings is null then raise exception 'La agenda aún no está configurada.'; end if;
  v_cap := coalesce((v_settings->>'dailyCapacity')::int, 5);

  if v_n < 1 or v_n > v_cap then raise exception 'Cantidad de pares no válida.'; end if;
  if v_phone = '' and v_ig = '' then raise exception 'Falta WhatsApp o Instagram.'; end if;
  if v_rec is null or v_rec < v_today then raise exception 'La fecha de recepción ya pasó. Elige otro día.'; end if;
  if not (v_rec < v_cle and v_cle < v_del) then raise exception 'Fechas no válidas.'; end if;
  if not vc_is_open(v_settings, v_cle) then raise exception 'Ese día no hay limpieza. Elige otro día.'; end if;

  select coalesce(sum(pairs), 0) into v_used from vc_orders where cleaning_date = v_cle and status <> 'cancelado';
  if v_used + v_n > v_cap then raise exception 'Ese día ya no tiene cupos suficientes. Elige otra fecha.'; end if;
  perform vc_check_block(v_settings, v_rec, 'reception', p_order->>'receptionSlot', v_n);
  perform vc_check_block(v_settings, v_del, 'delivery', p_order->>'deliverySlot', v_n);

  -- cliente: por WhatsApp (prioridad) o @instagram
  if v_phone <> '' then select data into v_cust from vc_customers where phone = v_phone limit 1; end if;
  if v_cust is null and v_ig <> '' then select data into v_cust from vc_customers where instagram = v_ig limit 1; end if;
  if v_cust is null then
    v_cust := jsonb_build_object('id', coalesce(nullif(p_customer->>'id', ''), gen_random_uuid()::text),
      'name', coalesce(p_customer->>'name', ''), 'phone', v_phone, 'instagram', v_ig,
      'stamps', 0, 'freeCredits', 0, 'totalCleanings', 0, 'redemptions', '[]'::jsonb, 'createdAt', v_now);
  else
    v_cust := v_cust || jsonb_build_object(
      'name', coalesce(nullif(p_customer->>'name', ''), v_cust->>'name'),
      'phone', coalesce(nullif(v_cust->>'phone', ''), v_phone),
      'instagram', coalesce(nullif(v_ig, ''), v_cust->>'instagram', ''));
  end if;

  select coalesce((data->>v_year)::int, 0) + 1 into v_seq from vc_config where key = 'orderSeq';
  v_seq := coalesce(v_seq, 1);
  v_id := 'VC-' || v_year || '-' || lpad(v_seq::text, 4, '0');

  -- canje del 5º pedido gratis: se valida contra la tarjeta del servidor
  if coalesce((p_order->>'discount')::int, 0) > 0 then
    if coalesce((v_cust->>'freeCredits')::int, 0) < 1 then raise exception 'No tienes una limpieza gratis disponible.'; end if;
    v_cust := jsonb_set(v_cust, '{freeCredits}', to_jsonb((v_cust->>'freeCredits')::int - 1));
    v_cust := jsonb_set(v_cust, '{redemptions}', coalesce(v_cust->'redemptions', '[]'::jsonb)
                || jsonb_build_array(jsonb_build_object('date', v_today::text, 'orderId', v_id)));
  end if;

  v_order := (p_order - 'scheduleReview' - 'statusNote') || jsonb_build_object(
    'id', v_id, 'createdAt', v_now,
    'customerId', v_cust->>'id', 'customerName', v_cust->>'name', 'phone', v_cust->>'phone', 'instagram', v_cust->>'instagram',
    'status', 'agendado', 'statusHistory', jsonb_build_array(jsonb_build_object('status', 'agendado', 'at', v_now)),
    'paid', false, 'stampsCredited', false);

  insert into vc_customers (id, data) values (v_cust->>'id', v_cust)
    on conflict (id) do update set data = excluded.data;
  insert into vc_orders (id, data) values (v_id, v_order);
  insert into vc_config (key, data) values ('orderSeq', jsonb_build_object(v_year, v_seq))
    on conflict (key) do update set data = vc_config.data || jsonb_build_object(v_year, v_seq), updated_at = now();

  return jsonb_build_object('order', v_order, 'customer', vc_customer_card(v_cust->>'phone', v_cust->>'instagram'));
end $$;

revoke execute on function vc_create_order(jsonb, jsonb) from public;
grant execute on function vc_public_config() to anon, authenticated;
grant execute on function vc_customer_card(text, text) to anon, authenticated;
grant execute on function vc_track(text) to anon, authenticated;
grant execute on function vc_create_order(jsonb, jsonb) to anon, authenticated;

-- ---------- tiempo real para el panel del dueño ----------
do $$
begin
  alter publication supabase_realtime add table vc_orders, vc_customers, vc_config;
exception when others then
  raise notice 'Realtime: agrega las tablas manualmente en Database → Replication (%).', sqlerrm;
end $$;

-- ---------- registra al dueño (cambia el correo y ejecuta después de crear el usuario) ----------
-- insert into vc_owners (user_id) select id from auth.users where email = 'tu-correo@ejemplo.cl' on conflict do nothing;
