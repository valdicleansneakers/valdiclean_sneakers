-- =====================================================================
-- Valdiclean Sneakers · Migración 006: abonos, saldo y hora acordada en "Sigue tu pedido"
-- Ejecutar UNA vez en Supabase → SQL Editor (se puede repetir sin daño).
-- NO modifica tablas: la hora acordada y el abono se guardan dentro de vc_orders.data (JSON),
-- así que se sincronizan aunque no ejecutes esto. Esta migración sólo actualiza la función que
-- arma la vista pública del pedido para entregar el saldo correcto (incluye pedidos antiguos
-- marcados "Pagado"). Sigue ocultando teléfono, Instagram, nombre completo, notas y el resto.
-- =====================================================================

create or replace function vc_public_order(p jsonb) returns jsonb
language sql immutable as $$
  with v as (
    select coalesce((p->>'total')::numeric, 0) as total,
           case when coalesce((p->>'paid')::boolean, false) then coalesce((p->>'total')::numeric, 0)
                else least(coalesce((p->>'total')::numeric, 0), greatest(coalesce((p->>'paidAmount')::numeric, 0), 0)) end as paid_amount
  )
  select (p - 'phone' - 'instagram' - 'customerId' - 'customerName' - 'notes' - 'paid' - 'discount'
            - 'packDiscount' - 'subtotal' - 'scheduleReview' - 'stampsCredited' - 'paidAmount')
         || jsonb_build_object(
              'firstName', split_part(p->>'customerName', ' ', 1),
              'paidAmount', round(v.paid_amount)::int,
              'balance', greatest(round(v.total - v.paid_amount), 0)::int)
  from v;
$$;

-- Seguridad: una reserva pública (rol anon) no puede traer abono ni hora acordada inventados;
-- esos datos sólo los registra el dueño desde el panel.
create or replace function vc_orders_strip_public() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'anon' then
    new.data := new.data - 'paidAmount' - 'agreedTime' - 'agreedFor';
  end if;
  return new;
end $$;
drop trigger if exists vc_orders_a_strip_public on vc_orders;
create trigger vc_orders_a_strip_public before insert or update on vc_orders
  for each row execute function vc_orders_strip_public();
