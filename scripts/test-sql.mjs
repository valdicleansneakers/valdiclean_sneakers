// Prueba supabase/schema.sql en un Postgres embebido (PGlite), simulando los roles de Supabase.
// Uso: npm run test:sql
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const db = new PGlite();
process.on('unhandledRejection', (e) => { console.log('ERROR:', e.message, e.where ?? ''); process.exit(1); });
const q = async (sql, params) => (await db.query(sql, params)).rows;
let fail = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fail++; };
const expectErr = async (fn, re, msg) => { try { await fn(); ok(false, msg + ' (no lanzó error)'); } catch (e) { ok(re.test(e.message), `${msg} → "${e.message}"`); } };

// --- prelude: simula Supabase (roles y auth.uid) ---
await db.exec(`
  do $$ begin create role anon nologin; exception when others then null; end $$;
  do $$ begin create role authenticated nologin; exception when others then null; end $$;
  create schema if not exists auth;
  create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
await db.exec(`grant select, insert, update, delete on vc_orders, vc_customers, vc_config, vc_owners to authenticated;`);
console.log('schema.sql ejecutado (2 veces para probar que se puede re-ejecutar)');
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));

// --- configuración: lun-sáb 17:00–20:00, domingo cerrado; tope 2 pares en recepción del lunes ---
const blk = (s, e, cap) => ({ id: 'b' + s, start: s, end: e, ...(cap ? { capacity: cap } : {}) });
const weekly = Array.from({ length: 7 }, (_, d) => ({ open: d !== 0, reception: d ? [blk('17:00', '20:00')] : [], delivery: d ? [blk('17:00', '20:00')] : [], defaultPoint: 'Centro (Plaza de la República)' }));
const settings = { adminPin: '1234', dailyCapacity: 5, weekly, overrides: {}, blockCapacityUnit: 'pares', publicUrl: '' };
await q(`insert into vc_config(key, data) values ('settings', $1), ('results', '[]'), ('orderSeq', '{}')`, [settings]);

// fechas futuras fijas (lunes 2027-01-04 → T martes 05, entrega miércoles 06)
const S = '17:00 – 20:00';
const order = (n, extra = {}) => ({
  cleaningDate: '2027-01-05', receptionDate: '2027-01-04', deliveryDate: '2027-01-06',
  receptionSlot: S, deliverySlot: S, receptionPoint: 'Centro (Plaza de la República)', deliveryPoint: 'Centro (Plaza de la República)',
  pairs: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, service: 'estandar', extras: [], note: '', basePrice: 10000, extrasPrice: 0, price: 10000, freeApplied: false })),
  subtotal: n * 10000, discount: 0, packDiscount: 0, total: n * 10000, ...extra,
});
const create = async (o, c, role = 'anon') => {
  await db.exec(`set role ${role}`);
  try { return (await q(`select vc_create_order($1, $2) r`, [o, c]))[0].r; } finally { await db.exec('reset role'); }
};

// 1) anon NO puede leer tablas
await db.exec('set role anon');
await expectErr(() => q('select * from vc_orders'), /permission denied/, 'anon no puede leer vc_orders');
await expectErr(() => q('select * from vc_customers'), /permission denied/, 'anon no puede leer vc_customers');
await db.exec('reset role');

// 2) reservas y cupos (5 pares/día)
const r1 = await create(order(3), { name: 'Ana Pérez', phone: '56911111111', instagram: '@ana.p' });
ok(r1.order.id === `VC-${new Date().getFullYear()}-0001` && r1.order.status === 'agendado', `1ª reserva → ${r1.order.id}, estado ${r1.order.status}`);
ok(r1.order.statusHistory?.length === 1, 'statusHistory inicial con fecha/hora');
const r2 = await create(order(2), { name: 'Luis Soto', phone: '', instagram: '@luis.s' });
ok(r2.order.id.endsWith('-0002') && r2.order.phone === '' && r2.order.instagram === '@luis.s', `2ª reserva sólo con Instagram → ${r2.order.id}`);
await expectErr(() => create(order(1), { name: 'X', phone: '56922222222', instagram: '' }), /cupos suficientes/, 'día lleno (5/5) rechaza la 3ª reserva');

// 3) tope por bloque (2 pares en la recepción del lunes 2027-01-11)
const s2 = { ...settings, overrides: { '2027-01-11': { closed: false, reception: [blk('17:00', '20:00', 2)] } } };
await q(`update vc_config set data = $1 where key = 'settings'`, [s2]);
const o2 = (n) => order(n, { receptionDate: '2027-01-11', cleaningDate: '2027-01-12', deliveryDate: '2027-01-13' });
await create(o2(2), { name: 'B', phone: '56933333333', instagram: '' });
await expectErr(() => create(o2(1), { name: 'C', phone: '56944444444', instagram: '' }), /ya está lleno/, 'bloque con tope 2 pares rechaza un 3er par');

// 4) excepción "día libre" y bloque inexistente
const s3 = { ...s2, overrides: { ...s2.overrides, '2027-01-19': { closed: true } } };
await q(`update vc_config set data = $1 where key = 'settings'`, [s3]);
await expectErr(() => create(order(1, { receptionDate: '2027-01-18', cleaningDate: '2027-01-19', deliveryDate: '2027-01-20' }), { name: 'D', phone: '56955555555' }), /no hay limpieza/, 'día libre (excepción) no acepta limpieza');
await expectErr(() => create(order(1, { receptionDate: '2027-01-25', cleaningDate: '2027-01-26', deliveryDate: '2027-01-27', receptionSlot: '09:00 – 12:00' }), { name: 'E', phone: '56966666666' }), /recepción ya no está disponible/, 'bloque de recepción que no existe');
await expectErr(() => create(order(1, { receptionDate: '2020-01-06', cleaningDate: '2020-01-07', deliveryDate: '2020-01-08' }), { name: 'F', phone: '56977777777' }), /ya pasó/, 'fecha pasada');

// 5) fidelidad: sin crédito → error; con crédito → descuenta y registra canje
await expectErr(() => create(order(1, { receptionDate: '2027-02-01', cleaningDate: '2027-02-02', deliveryDate: '2027-02-03', discount: 10000, total: 0 }), { name: 'Ana', phone: '56911111111' }), /No tienes una limpieza gratis/, 'canje sin crédito rechazado');
await q(`update vc_customers set data = jsonb_set(data, '{freeCredits}', '1') where phone = '56911111111'`);
const r5 = await create(order(1, { receptionDate: '2027-02-01', cleaningDate: '2027-02-02', deliveryDate: '2027-02-03', discount: 10000, total: 0 }), { name: 'Ana', phone: '56911111111' });
const ana = (await q(`select data from vc_customers where phone = '56911111111'`))[0].data;
ok(ana.freeCredits === 0 && ana.redemptions.at(-1).orderId === r5.order.id, `canje 5º pedido: crédito 1→0 y canje registrado en ${r5.order.id}`);
ok(r5.customer.name === 'Ana' && r5.customer.phone === '', 'la respuesta pública no expone el teléfono');

// 6) seguimiento público
await db.exec('set role anon');
const t1 = (await q(`select vc_track('${r1.order.id}') r`))[0].r;
ok(t1.length === 1 && t1[0].firstName === 'Ana' && !('phone' in t1[0]) && !('instagram' in t1[0]) && !('paid' in t1[0]), 'vc_track por N° de orden (sin teléfono/Instagram/pago)');
ok((await q(`select vc_track('9 1111 1111') r`))[0].r.length === 2, 'vc_track por WhatsApp (9 dígitos con espacios)');
ok((await q(`select vc_track('@Luis.S') r`))[0].r.length === 1, 'vc_track por @instagram (mayúsculas)');
ok((await q(`select vc_track('ab') r`))[0].r.length === 0, 'vc_track ignora búsquedas muy cortas');
const pc = (await q(`select vc_public_config() r`))[0].r;
ok(!('adminPin' in pc.settings) && pc.usage.days['2027-01-05'] === 5 && pc.usage.blocks[`2027-01-04|reception|${S}`].pares === 5, 'vc_public_config: sin PIN y con cupos usados (5 pares el 05-ene)');
const card = (await q(`select vc_customer_card('', '@luis.s') r`))[0].r;
ok(card.name === 'Luis' && card.stamps === 0, 'vc_customer_card por Instagram (sólo primer nombre)');
await db.exec('reset role');

// 7) dueño autenticado vs. usuario autenticado que no es dueño
const owner = '11111111-1111-1111-1111-111111111111', other = '22222222-2222-2222-2222-222222222222';
await q(`insert into vc_owners(user_id) values ($1)`, [owner]);
await db.exec(`set test.uid = '${other}'; set role authenticated;`);
ok((await q('select count(*)::int n from vc_orders'))[0].n === 0, 'usuario autenticado que NO es dueño no ve pedidos (RLS)');
await db.exec(`reset role; set test.uid = '${owner}'; set role authenticated;`);
const n = (await q('select count(*)::int n from vc_orders'))[0].n;
ok(n === 4, `dueño ve todos los pedidos (${n})`);
await q(`update vc_orders set data = jsonb_set(data, '{status}', '"limpiando"') where id = $1`, [r1.order.id]);
ok((await q(`select status from vc_orders where id = $1`, [r1.order.id]))[0].status === 'limpiando', 'dueño cambia estado; trigger actualiza la columna status');
await db.exec('reset role');


// ===================== migración 002: gastos + foto privada =====================
// simula lo mínimo de Supabase Storage (en Supabase real ya existe)
await db.exec(`
  create schema if not exists storage;
  create table if not exists storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid default auth.uid());
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
`);
const mig = readFileSync(new URL('../supabase/002_gastos_y_motivacion.sql', import.meta.url), 'utf8');
await db.exec(mig);
await db.exec(mig); // re-ejecutable
console.log('002_gastos_y_motivacion.sql ejecutado (2 veces)');
const nOrders = (await q('select count(*)::int n from vc_orders'))[0].n;

await db.exec('reset role; set role anon');
await expectErr(() => q('select * from vc_expenses'), /permission denied/, 'anon no puede leer vc_expenses');
await expectErr(() => q('select * from vc_owner_motivation'), /permission denied/, 'anon no puede leer vc_owner_motivation');
await db.exec('reset role');

const exp = { id: 'g1', date: '2027-01-05', category: 'bolsas', amount: 1750, qty: 5, createdAt: 'x' };
await db.exec(`set test.uid = '${other}'; set role authenticated;`);
await expectErr(() => q(`insert into vc_expenses(id, data) values ('g0', $1)`, [exp]), /row-level security/, 'usuario NO dueño no puede registrar gastos');
await db.exec(`reset role; set test.uid = '${owner}'; set role authenticated;`);
await q(`insert into vc_expenses(id, data) values ('g1', $1)`, [exp]);
const g = (await q(`select spent_on::text d, amount, category, created_by::text u from vc_expenses where id = 'g1'`))[0];
ok(g.d === '2027-01-05' && g.amount === 1750 && g.category === 'bolsas' && g.u === owner, 'dueño registra gasto; columnas fecha/monto/categoría y created_by = auth.uid()');
await q(`insert into vc_owner_motivation(message) values ('Vamos que se puede 💪')`);
ok((await q(`select user_id::text u from vc_owner_motivation`))[0].u === owner, 'motivación asociada a auth.uid() del dueño');
// storage: carpeta propia sí, ajena no
await q(`insert into storage.objects(bucket_id, name) values ('owner-motivation', $1)`, [`${owner}/motivacion.jpg`]);
await expectErr(() => q(`insert into storage.objects(bucket_id, name) values ('owner-motivation', $1)`, [`${other}/x.jpg`]), /row-level security/, 'dueño no puede escribir en otra carpeta del bucket');
ok((await q(`select count(*)::int n from storage.objects where bucket_id = 'owner-motivation'`))[0].n === 1, 'dueño ve su foto en el bucket privado');
await db.exec(`reset role; set test.uid = '${other}'; set role authenticated;`);
ok((await q(`select count(*)::int n from storage.objects where bucket_id = 'owner-motivation'`))[0].n === 0, 'otro usuario autenticado NO ve la foto privada');
ok((await q(`select count(*)::int n from vc_owner_motivation`))[0].n === 0, 'otro usuario autenticado NO ve el mensaje privado');
await expectErr(() => q(`insert into storage.objects(bucket_id, name) values ('owner-motivation', $1)`, [`${other}/y.jpg`]), /row-level security/, 'usuario NO dueño no puede subir al bucket aunque use su carpeta');
await db.exec('reset role');
ok((await q(`select public from storage.buckets where id = 'owner-motivation'`))[0].public === false, 'bucket owner-motivation es privado (public = false)');
ok((await q('select count(*)::int n from vc_orders'))[0].n === nOrders && (await q(`select count(*)::int n from vc_owners`))[0].n === 1, 'vc_orders y vc_owners intactos tras la migración');

// ---------- migración 003: calificaciones post-entrega ----------
const mig3 = readFileSync(new URL('../supabase/003_calificaciones.sql', import.meta.url), 'utf8');
await db.exec(mig3); await db.exec(mig3);
console.log('003_calificaciones.sql ejecutado (2 veces)');
const mkOrder = (id, status) => ({ id, status, phone: '56912345678', instagram: '@juan.perez', customerName: 'Juan Pérez', cleaningDate: '2027-01-06', receptionDate: '2027-01-05', deliveryDate: '2027-01-07', pairs: [], total: 10000 });
await q(`insert into vc_orders(id, data) values ('VC-2027-0901', $1), ('VC-2027-0902', $2)`, [mkOrder('VC-2027-0901', 'entregado'), mkOrder('VC-2027-0902', 'limpiando')]);
const rate = async (id, token, r, c = null) => { await db.exec('reset role; set role anon'); try { return (await q(`select vc_submit_order_rating($1,$2,$3,$4) r`, [id, token, r, c]))[0].r; } finally { await db.exec('reset role'); } };
ok((await rate('VC-2027-0901', '0000', 5)).error === 'token', 'cliente con dato de contacto incorrecto NO puede calificar');
ok((await rate('VC-2027-0901', '12', 5)).error === 'token', 'menos de 4 dígitos no sirve como verificación');
ok((await rate('VC-2027-0902', '5678', 5)).error === 'not_delivered', 'no se califica una orden que aún no está entregada');
ok((await rate('VC-2027-0901', '5678', 9)).error === 'rating', 'puntaje fuera de 1..5 rechazado');
const ra1 = await rate('vc-2027-0901', '5678', 4, '  Quedaron impecables  ');
ok(ra1.ok && ra1.created && ra1.rating === 4 && ra1.comment === 'Quedaron impecables', 'cliente califica con los últimos 4 dígitos de su WhatsApp (comentario recortado)');
const ra2 = await rate('VC-2027-0901', '@Juan.Perez', 1, 'spam');
ok(ra2.ok && !ra2.created && ra2.rating === 4 && ra2.comment === 'Quedaron impecables', 'segundo envío NO reemplaza la calificación (sin spam)');
const long = await rate('VC-2027-0901', '912345678', 5, 'x'.repeat(900));
ok(long.ok && !long.created, 'reenvío con el número completo también queda bloqueado');
await db.exec('reset role; set role anon');
ok((await q(`select vc_get_order_rating('VC-2027-0901', '@juan.perez') r`))[0].r.rating === 4, 'cliente ve SU calificación con su @instagram');
ok((await q(`select vc_get_order_rating('VC-2027-0901', '1111') r`))[0].r.ok === false, 'con un dato equivocado no se ve la calificación');
await expectErr(() => q('select * from vc_order_ratings'), /permission denied/, 'anon NO puede listar calificaciones');
await expectErr(() => q(`insert into vc_order_ratings(order_id, rating) values ('VC-2027-0902', 5)`), /permission denied/, 'anon NO puede insertar directo en la tabla');
await expectErr(() => q(`select vc_rating_token_ok('1','2','3')`), /permission denied/, 'anon NO puede usar la función interna de verificación');
await db.exec(`reset role; set test.uid = '${other}'; set role authenticated;`);
ok((await q('select count(*)::int n from vc_order_ratings'))[0].n === 0, 'usuario autenticado NO dueño no ve calificaciones');
await db.exec(`reset role; set test.uid = '${owner}'; set role authenticated;`);
const own = await q('select order_id, rating, comment from vc_order_ratings');
ok(own.length === 1 && own[0].rating === 4, 'dueño lee todas las calificaciones');
await expectErr(() => q(`update vc_order_ratings set rating = 5`), /permission denied/, 'ni el dueño edita una calificación desde la app');
await db.exec('reset role');
await expectErr(() => q(`insert into vc_order_ratings(order_id, rating, comment) values ('VC-2027-0902', 3, $1)`, ['x'.repeat(401)]), /check/, 'comentario > 400 caracteres rechazado por la tabla');
await q(`delete from vc_orders where id in ('VC-2027-0901', 'VC-2027-0902')`);
ok((await q('select count(*)::int n from vc_order_ratings'))[0].n === 0, 'al borrar una orden se borra su calificación');

// ---------- migración 004: reseñas públicas ----------
const mig4 = readFileSync(new URL('../supabase/004_resenas_publicas.sql', import.meta.url), 'utf8');
await db.exec(mig4); await db.exec(mig4);
console.log('004_resenas_publicas.sql ejecutado (2 veces)');
const mk4 = (id, name) => ({ ...mkOrder(id, 'entregado'), customerName: name });
await q(`insert into vc_orders(id, data) values ('VC-2027-0911', $1), ('VC-2027-0912', $2), ('VC-2027-0913', $3)`,
  [mk4('VC-2027-0911', 'nicole  gonzález pérez'), mk4('VC-2027-0912', 'Matías'), mk4('VC-2027-0913', '')]);
await rate('VC-2027-0911', '5678', 5, 'Impecables');
await rate('VC-2027-0912', '@juan.perez', 4);
await rate('VC-2027-0913', '5678', 3, 'Bien');
await db.exec('reset role; set role anon');
let pub = (await q(`select vc_public_ratings(6) r`))[0].r;
ok(pub.count === 3 && Math.abs(pub.avg - 4) < 0.01, 'público ve promedio (4.0) y total (3) sin leer la tabla');
ok(pub.items[0].label !== undefined && pub.items.map((i) => i.label).sort().join('|') === 'Cliente|Matías|Nicole G.', 'nombre abreviado: "Nicole G.", "Matías", "Cliente"');
const keys = new Set(pub.items.flatMap((i) => Object.keys(i)));
ok(!keys.has('order_id') && !keys.has('phone') && !keys.has('instagram') && !JSON.stringify(pub).includes('VC-') && !JSON.stringify(pub).includes('5691') && !JSON.stringify(pub).includes('@juan'), 'sin teléfono, Instagram ni N° de orden en la respuesta pública');
ok((await q(`select vc_public_ratings(1) r`))[0].r.items.length === 1, 'respeta el límite de reseñas');
await expectErr(() => q(`select vc_short_name('x')`), /permission denied/, 'anon NO usa la función interna de nombres');
await expectErr(() => q(`update vc_order_ratings set is_public = false`), /permission denied/, 'anon NO puede moderar');
await db.exec(`reset role; set test.uid = '${other}'; set role authenticated;`);
await q(`update vc_order_ratings set is_public = false`);
await db.exec(`reset role; set test.uid = '${owner}'; set role authenticated;`);
ok((await q(`select count(*)::int n from vc_order_ratings where is_public`))[0].n === 3, 'usuario NO dueño no logra ocultar reseñas (0 filas por RLS)');
await q(`update vc_order_ratings set is_public = false where order_id = 'VC-2027-0913'`);
await expectErr(() => q(`update vc_order_ratings set rating = 5 where order_id = 'VC-2027-0913'`), /permission denied/, 'dueño oculta reseñas pero NO cambia el puntaje del cliente');
await db.exec('reset role; set role anon');
pub = (await q(`select vc_public_ratings(6) r`))[0].r;
ok(pub.count === 2 && Math.abs(pub.avg - 4.5) < 0.01 && !pub.items.some((i) => i.comment === 'Bien'), 'reseña oculta sale del bloque público y del promedio');
await db.exec('reset role');
await q(`delete from vc_orders where id in ('VC-2027-0911', 'VC-2027-0912', 'VC-2027-0913')`);

// ---------- migración 005: notificaciones push ----------
const mig5 = readFileSync(new URL('../supabase/005_notificaciones_push.sql', import.meta.url), 'utf8');
await db.exec(mig5); await db.exec(mig5);
console.log('005_notificaciones_push.sql ejecutado (2 veces)');
const late = { ...order(1), cleaningDate: '2027-01-21', receptionDate: '2027-01-20', deliveryDate: '2027-01-22' };
const rp = await create(late, { name: 'Push Test', phone: '56977777777', instagram: '' });
ok(!!rp.order?.id || !!rp.id, 'reserva pública se guarda igual con el trigger de aviso (aunque pg_net no esté)');
const sub = ['https://push.example/abc', 'BPkey', 'authkey'];
await db.exec('reset role; set role anon');
await expectErr(() => q(`insert into vc_push_subscriptions(endpoint, user_id, p256dh, auth) values ($1, gen_random_uuid(), $2, $3)`, sub), /permission denied/, 'anon NO puede registrar teléfonos para notificaciones');
await expectErr(() => q('select * from vc_push_log'), /permission denied/, 'anon NO lee el registro de avisos');
await db.exec(`reset role; set test.uid = '${other}'; set role authenticated;`);
await expectErr(() => q(`insert into vc_push_subscriptions(endpoint, p256dh, auth) values ($1, $2, $3)`, sub), /row-level security/, 'usuario NO dueño no puede suscribirse');
await db.exec(`reset role; set test.uid = '${owner}'; set role authenticated;`);
await q(`insert into vc_push_subscriptions(endpoint, p256dh, auth) values ($1, $2, $3)`, sub);
ok((await q(`select user_id::text u from vc_push_subscriptions`))[0].u === owner, 'dueño guarda la suscripción de su teléfono (user_id = auth.uid())');
await expectErr(() => q(`insert into vc_push_subscriptions(endpoint, user_id, p256dh, auth) values ('https://push.example/x', $1, 'a', 'b')`, [other]), /row-level security/, 'dueño no puede guardar suscripciones a nombre de otro usuario');
await expectErr(() => q('select * from vc_push_log'), /permission denied/, 'ni el dueño lee vc_push_log (sólo la Edge Function)');
await db.exec(`reset role; set test.uid = '${other}'; set role authenticated;`);
ok((await q('select count(*)::int n from vc_push_subscriptions'))[0].n === 0, 'otro usuario no ve las suscripciones del dueño');
await db.exec('reset role');

// pg_net simulado: verifica que el trigger avise sólo por reservas nuevas
await db.exec(`create schema if not exists net; create table if not exists net.calls(url text, body jsonb);
  create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
  language sql as $f$ insert into net.calls values (url, body); select 1::bigint $f$;`);
const late2 = { ...late, cleaningDate: '2027-01-28', receptionDate: '2027-01-27', deliveryDate: '2027-01-29' };
const rp2 = await create(late2, { name: 'Push Dos', phone: '56977777778', instagram: '' });
const calls = await q('select url, body from net.calls');
ok(calls.length === 1 && calls[0].url.endsWith('/functions/v1/notify-new-order') && calls[0].body.order_id === (rp2.order?.id ?? rp2.id), 'reserva nueva → 1 aviso a la Edge Function con el N° de orden');
await q(`insert into vc_orders(id, data) values ('VC-2020-0001', $1)`, [{ ...mkOrder('VC-2020-0001', 'entregado'), createdAt: '2020-01-01T10:00:00Z' }]);
ok((await q('select count(*)::int n from net.calls'))[0].n === 1, 'datos antiguos (subidos desde el panel) NO generan avisos');
await q(`delete from vc_orders where id = 'VC-2020-0001'`);

console.log(fail ? `\n${fail} prueba(s) fallaron` : '\nTodas las pruebas SQL OK');
process.exit(fail ? 1 : 0);
