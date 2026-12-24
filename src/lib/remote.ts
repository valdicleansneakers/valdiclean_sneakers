/**
 * Conexión opcional con Supabase.
 *
 * Sin VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY la app funciona 100% local (localStorage), como antes.
 * Con ellas:
 *  - Cliente (público): lee horarios/cupos con vc_public_config(), reserva con vc_create_order()
 *    (el servidor valida cupos y asigna el N° de orden) y sigue su pedido con vc_track().
 *  - Dueño (correo + contraseña de Supabase Auth): descarga todo, sube cada cambio y recibe
 *    cambios en tiempo real. Al cambiar un estado avisa por Broadcast a "Sigue tu pedido".
 *  - Siempre queda una copia en localStorage y se puede exportar/importar JSON.
 */
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import type { AppState, Customer, Expense, Order, ResultCase, Settings, RemoteUsage } from '../types';
import { getState, migrate, previewOrder, registerSync, replaceState, type NewOrderInput } from './store';
import type { TrackOrder } from './tracking';

const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const KEY_ = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const remoteEnabled = !!(URL_ && KEY_);
const sb: SupabaseClient | null = remoteEnabled ? createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

/* ---------- estado de la conexión (para mostrarlo en la UI) ---------- */
export interface RemoteStatus {
  mode: 'off' | 'public' | 'owner';
  online: boolean;
  /** la base está vacía: el dueño debe subir los datos de este dispositivo */
  empty: boolean;
  email?: string;
  error?: string;
  lastSync?: string;
  /** false si aún no se ejecutó supabase/002_gastos_y_motivacion.sql (los gastos quedan sólo en este dispositivo) */
  expensesOnline?: boolean;
}
let status: RemoteStatus = { mode: remoteEnabled ? 'public' : 'off', online: false, empty: false };
const subs = new Set<() => void>();
const setStatus = (p: Partial<RemoteStatus>) => { status = { ...status, ...p }; subs.forEach((f) => f()); };
export const getRemoteStatus = () => status;
export const useRemoteStatus = () =>
  useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => status);

const errMsg = (e: unknown) => (e as { message?: string })?.message ?? String(e);

/* ---------- arranque ---------- */
export async function initRemote() {
  if (!sb) return;
  try {
    const { data } = await sb.auth.getSession();
    if (data.session && (await isOwner())) await startOwner(data.session.user.email ?? '');
    else await startPublic();
  } catch (e) {
    setStatus({ online: false, error: errMsg(e) });
  }
}

async function isOwner(): Promise<boolean> {
  const { data: u } = await sb!.auth.getUser();
  if (!u.user) return false;
  const { data } = await sb!.from('vc_owners').select('user_id').eq('user_id', u.user.id).maybeSingle();
  return !!data;
}

/* =====================================================================
   MODO PÚBLICO (clientes)
   ===================================================================== */
let publicTimer: ReturnType<typeof setInterval> | null = null;

async function startPublic() {
  setStatus({ mode: 'public' });
  registerSync(null);
  await refreshPublic();
  if (!publicTimer) {
    publicTimer = setInterval(refreshPublic, 60_000);
    window.addEventListener('focus', () => { if (status.mode === 'public') refreshPublic(); });
  }
}

/** Horarios, resultados y cupos usados desde el servidor */
export async function refreshPublic() {
  if (!sb || status.mode !== 'public') return;
  const { data, error } = await sb.rpc('vc_public_config');
  if (error) { setStatus({ online: false, error: error.message }); return; }
  const cfg = data as { settings: Settings | null; results: ResultCase[]; usage: RemoteUsage };
  if (!cfg.settings) { setStatus({ online: true, error: 'La agenda en línea aún no está configurada (el dueño debe subir los datos).' }); return; }
  const s = getState();
  const next = migrate({ ...s, settings: { ...cfg.settings, adminPin: s.settings.adminPin }, results: cfg.results ?? [] });
  replaceState({ ...next, remoteUsage: cfg.usage });
  setStatus({ online: true, error: undefined, lastSync: new Date().toISOString() });
}

/** Tarjeta Club Valdiclean del servidor (primer nombre y sellos) → se guarda localmente para el canje */
export async function lookupCard(phone: string, instagram: string): Promise<Customer | null> {
  if (!sb || status.mode !== 'public') return null;
  const { data, error } = await sb.rpc('vc_customer_card', { p_phone: phone, p_instagram: instagram });
  if (error || !data) return null;
  const card = data as Customer;
  const s = getState();
  const known = s.customers.find((c) => c.id === card.id);
  const merged: Customer = { ...card, phone: phone || known?.phone || '', instagram: card.instagram || instagram };
  replaceState({ ...s, customers: known ? s.customers.map((c) => (c.id === card.id ? merged : c)) : [...s.customers, merged] });
  return merged;
}

/** Reserva validada en el servidor (cupos, bloques, canje) con N° de orden definitivo */
export async function createOrderRemote(input: NewOrderInput): Promise<Order> {
  if (!sb) throw new Error('Sin conexión');
  const draft = previewOrder(input);
  const c = getState().customers.find((x) => x.id === draft.customerId);
  const { data, error } = await sb.rpc('vc_create_order', {
    p_order: draft,
    p_customer: { id: c?.id ?? draft.customerId, name: input.name.trim(), phone: draft.phone, instagram: draft.instagram },
  });
  if (error) throw new Error(error.message.replace(/^.*?: /, ''));
  const { order, customer } = data as { order: Order; customer: Customer | null };
  const s = getState();
  const customers = customer
    ? [...s.customers.filter((x) => x.id !== customer.id && x.id !== draft.customerId), { ...customer, phone: order.phone, instagram: order.instagram }]
    : s.customers;
  replaceState({ ...s, orders: [...s.orders.filter((o) => o.id !== order.id), order], customers });
  refreshPublic();
  return order;
}

/** "Sigue tu pedido" en el servidor */
export async function trackRemote(q: string): Promise<TrackOrder[]> {
  if (!sb) return [];
  const { data, error } = await sb.rpc('vc_track', { p_q: q });
  if (error) throw new Error(error.message);
  return ((data as (TrackOrder & Record<string, unknown>)[]) ?? []).map((t) => ({ ...t, statusHistory: t.statusHistory ?? [] }));
}

/** Avisos en vivo de cambios de estado (Broadcast, no requiere leer tablas) */
export function subscribeTracking(onChange: (orderId: string) => void): () => void {
  if (!sb) return () => {};
  const ch = sb.channel('vc-track').on('broadcast', { event: 'status' }, (msg) => onChange(String(msg.payload?.id ?? ''))).subscribe();
  return () => { sb.removeChannel(ch); };
}

/* =====================================================================
   MODO DUEÑO
   ===================================================================== */
let ownerChannels: RealtimeChannel[] = [];
let trackChannel: RealtimeChannel | null = null;
let pending = 0;
let pullTimer: ReturnType<typeof setTimeout> | null = null;

export async function ownerSignIn(email: string, password: string) {
  if (!sb) throw new Error('Supabase no está configurado.');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : error.message);
  if (!(await isOwner())) {
    await sb.auth.signOut();
    throw new Error('Esta cuenta no está registrada como dueño (tabla vc_owners).');
  }
  await startOwner(email);
}

export async function ownerSignOut() {
  if (!sb) return;
  ownerChannels.forEach((c) => sb.removeChannel(c));
  ownerChannels = [];
  if (trackChannel) { sb.removeChannel(trackChannel); trackChannel = null; }
  registerSync(null);
  await sb.auth.signOut();
  setStatus({ mode: 'public', email: undefined, empty: false });
  await startPublic();
}

async function startOwner(email: string) {
  setStatus({ mode: 'owner', email, error: undefined });
  if (publicTimer) { clearInterval(publicTimer); publicTimer = null; }
  await pullAll();
  registerSync(pushDiff);
  const onChange = () => schedulePull();
  ownerChannels = ['vc_orders', 'vc_customers', 'vc_config', 'vc_expenses'].map((t) =>
    sb!.channel(`owner-${t}`).on('postgres_changes', { event: '*', schema: 'public', table: t }, onChange).subscribe());
  trackChannel = sb!.channel('vc-track').subscribe();
}

function schedulePull() {
  if (pullTimer) clearTimeout(pullTimer);
  pullTimer = setTimeout(() => { if (pending === 0) pullAll(); else schedulePull(); }, 700);
}

/** Descarga todo desde Supabase y reemplaza el estado local */
export async function pullAll() {
  if (!sb || status.mode !== 'owner') return;
  try {
    const [o, c, k] = await Promise.all([
      sb.from('vc_orders').select('data'),
      sb.from('vc_customers').select('data'),
      sb.from('vc_config').select('key,data'),
    ]);
    const err = o.error ?? c.error ?? k.error;
    if (err) throw err;
    // gastos: tabla opcional (migración 002). Si no existe, se mantienen los gastos locales.
    const g = await sb.from('vc_expenses').select('data');
    const expensesOnline = !g.error;
    const cfg = Object.fromEntries((k.data ?? []).map((r) => [r.key as string, r.data]));
    if (!cfg.settings) { setStatus({ online: true, empty: true, expensesOnline }); return; }
    const local = getState();
    const next = migrate({
      version: 1,
      orders: (o.data ?? []).map((r) => r.data as Order),
      customers: (c.data ?? []).map((r) => r.data as Customer),
      settings: { ...(cfg.settings as Settings), adminPin: (cfg.settings as Settings).adminPin ?? local.settings.adminPin },
      results: (cfg.results as ResultCase[]) ?? [],
      orderSeq: (cfg.orderSeq as Record<string, number>) ?? {},
      expenses: expensesOnline ? (g.data ?? []).map((r) => r.data as Expense) : local.expenses ?? [],
    });
    replaceState(next);
    setStatus({ online: true, empty: false, error: undefined, expensesOnline, lastSync: new Date().toISOString() });
  } catch (e) {
    setStatus({ online: false, error: errMsg(e) });
  }
}

/** Primera vez: sube los datos de este dispositivo a la base vacía */
export async function uploadAll() {
  if (!sb || status.mode !== 'owner') throw new Error('Inicia sesión como dueño.');
  const s = getState();
  const run = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) throw error; };
  if (s.orders.length) await run(sb.from('vc_orders').upsert(s.orders.map((x) => ({ id: x.id, data: x }))));
  if (s.customers.length) await run(sb.from('vc_customers').upsert(s.customers.map((x) => ({ id: x.id, data: x }))));
  if (status.expensesOnline && s.expenses?.length) await run(sb.from('vc_expenses').upsert(s.expenses.map((x) => ({ id: x.id, data: x }))));
  await run(sb.from('vc_config').upsert([
    { key: 'settings', data: s.settings }, { key: 'results', data: s.results }, { key: 'orderSeq', data: s.orderSeq },
  ]));
  setStatus({ empty: false });
  await pullAll();
}

const changedRows = <T extends { id: string }>(prev: T[], next: T[]) => {
  const before = new Map(prev.map((x) => [x.id, JSON.stringify(x)]));
  const nextIds = new Set(next.map((x) => x.id));
  return {
    upserts: next.filter((x) => before.get(x.id) !== JSON.stringify(x)),
    deletes: prev.filter((x) => !nextIds.has(x.id)).map((x) => x.id),
  };
};

/** Sube sólo lo que cambió (se registra en el store como función de sincronización) */
function pushDiff(prev: AppState, next: AppState) {
  if (!sb || status.mode !== 'owner') return;
  const o = changedRows(prev.orders, next.orders);
  const c = changedRows(prev.customers, next.customers);
  const g = status.expensesOnline ? changedRows(prev.expenses ?? [], next.expenses ?? []) : { upserts: [], deletes: [] };
  const cfg: { key: string; data: unknown }[] = [];
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) cfg.push({ key: 'settings', data: next.settings });
  if (JSON.stringify(prev.results) !== JSON.stringify(next.results)) cfg.push({ key: 'results', data: next.results });
  if (JSON.stringify(prev.orderSeq) !== JSON.stringify(next.orderSeq)) cfg.push({ key: 'orderSeq', data: next.orderSeq });
  // pedidos cuyo estado o nota cambió → aviso en vivo a "Sigue tu pedido"
  const prevById = new Map(prev.orders.map((x) => [x.id, x]));
  const statusChanged = next.orders.filter((x) => {
    const p = prevById.get(x.id);
    return p && (p.status !== x.status || p.statusNote !== x.statusNote);
  }).map((x) => x.id);

  const jobs: PromiseLike<{ error: unknown }>[] = [];
  if (o.upserts.length) jobs.push(sb.from('vc_orders').upsert(o.upserts.map((x) => ({ id: x.id, data: x }))));
  if (o.deletes.length) jobs.push(sb.from('vc_orders').delete().in('id', o.deletes));
  if (c.upserts.length) jobs.push(sb.from('vc_customers').upsert(c.upserts.map((x) => ({ id: x.id, data: x }))));
  if (c.deletes.length) jobs.push(sb.from('vc_customers').delete().in('id', c.deletes));
  if (cfg.length) jobs.push(sb.from('vc_config').upsert(cfg));
  if (g.upserts.length) jobs.push(sb.from('vc_expenses').upsert(g.upserts.map((x) => ({ id: x.id, data: x }))));
  if (g.deletes.length) jobs.push(sb.from('vc_expenses').delete().in('id', g.deletes));
  if (!jobs.length) return;
  pending++;
  Promise.all(jobs)
    .then((res) => {
      const err = res.find((r) => r.error)?.error;
      if (err) throw err;
      setStatus({ online: true, error: undefined, lastSync: new Date().toISOString() });
      statusChanged.forEach((id) => trackChannel?.send({ type: 'broadcast', event: 'status', payload: { id } }));
    })
    .catch((e) => setStatus({ online: false, error: `No se pudo sincronizar: ${errMsg(e)}` }))
    .finally(() => { pending--; });
}

/* =====================================================================
   FOTO PRIVADA DE MOTIVACIÓN (sólo dueño autenticado)
   Bucket privado "owner-motivation" + tabla vc_owner_motivation (migración 002).
   La imagen se lee con una URL firmada temporal; nunca hay URL pública.
   ===================================================================== */
const MOTIVATION_BUCKET = 'owner-motivation';
const SIGNED_URL_SECONDS = 60 * 60; // 1 hora

export interface Motivation {
  photoPath: string | null;
  message: string;
  focus: string;
  hidden: boolean;
  /** URL firmada temporal (sólo en memoria) */
  url: string | null;
}

async function ownerUid(): Promise<string | null> {
  if (!sb || status.mode !== 'owner') return null;
  const { data } = await sb.auth.getUser();
  return data.user?.id ?? null;
}

/** Lee la motivación del dueño. Devuelve null si no hay sesión de dueño o algo falla (la tarjeta no se muestra). */
export async function getMotivation(): Promise<Motivation | null> {
  const uid = await ownerUid();
  if (!uid) return null;
  const { data, error } = await sb!.from('vc_owner_motivation').select('photo_path,message,focus,hidden').eq('user_id', uid).maybeSingle();
  if (error) return null;
  const m: Motivation = { photoPath: data?.photo_path ?? null, message: data?.message ?? '', focus: data?.focus ?? '50% 45%', hidden: !!data?.hidden, url: null };
  if (m.photoPath) {
    const s = await sb!.storage.from(MOTIVATION_BUCKET).createSignedUrl(m.photoPath, SIGNED_URL_SECONDS);
    m.url = s.error ? null : s.data.signedUrl;
  }
  return m;
}

/** Guarda mensaje / encuadre / visible */
export async function saveMotivation(patch: Partial<Pick<Motivation, 'message' | 'focus' | 'hidden' | 'photoPath'>>) {
  const uid = await ownerUid();
  if (!uid) throw new Error('Inicia sesión como dueño.');
  const row: Record<string, unknown> = { user_id: uid, updated_at: new Date().toISOString() };
  if (patch.message !== undefined) row.message = patch.message;
  if (patch.focus !== undefined) row.focus = patch.focus;
  if (patch.hidden !== undefined) row.hidden = patch.hidden;
  if (patch.photoPath !== undefined) row.photo_path = patch.photoPath;
  const { error } = await sb!.from('vc_owner_motivation').upsert(row, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
}

/** Sube (o reemplaza) la foto a <uid>/motivacion.jpg en el bucket privado */
export async function uploadMotivationPhoto(jpegDataUrl: string): Promise<void> {
  const uid = await ownerUid();
  if (!uid) throw new Error('Inicia sesión como dueño.');
  const blob = await (await fetch(jpegDataUrl)).blob();
  const path = `${uid}/motivacion.jpg`;
  const { error } = await sb!.storage.from(MOTIVATION_BUCKET).upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '0' });
  if (error) throw new Error(error.message);
  await saveMotivation({ photoPath: path, hidden: false });
}

/** Quita la foto del bucket (el mensaje se conserva) */
export async function removeMotivationPhoto(path: string | null): Promise<void> {
  const uid = await ownerUid();
  if (!uid) throw new Error('Inicia sesión como dueño.');
  if (path) {
    const { error } = await sb!.storage.from(MOTIVATION_BUCKET).remove([path]);
    if (error) throw new Error(error.message);
  }
  await saveMotivation({ photoPath: null });
}

/* ---------- calificaciones post-entrega (supabase/003_calificaciones.sql) ---------- */
export interface RatingRow { orderId: string; rating: number; comment: string | null; createdAt: string; isPublic?: boolean }
export type RatingResult =
  | { ok: true; created?: boolean; rated?: boolean; rating?: number; comment?: string | null; created_at?: string }
  | { ok: false; error?: 'rating' | 'not_found' | 'token' | 'not_delivered' | 'offline' };

export async function rpcSubmitRating(orderId: string, token: string, rating: number, comment: string): Promise<RatingResult> {
  if (!sb) return { ok: false, error: 'offline' };
  const { data, error } = await sb.rpc('vc_submit_order_rating', { p_order_id: orderId, p_token: token, p_rating: rating, p_comment: comment || null });
  if (error) throw error;
  return data as RatingResult;
}
export async function rpcGetRating(orderId: string, token: string): Promise<RatingResult> {
  if (!sb) return { ok: false, error: 'offline' };
  const { data, error } = await sb.rpc('vc_get_order_rating', { p_order_id: orderId, p_token: token });
  if (error) throw error;
  return data as RatingResult;
}
/** Dueño: todas las calificaciones (null si la migración 003 aún no se ejecuta o no hay sesión) */
export async function fetchAllRatings(): Promise<RatingRow[] | null> {
  if (!sb || status.mode !== 'owner') return null;
  // con la migración 004 trae is_public; si aún no se ejecuta, funciona igual sin moderación
  const q = (cols: string) => sb!.from('vc_order_ratings').select(cols).order('created_at', { ascending: false });
  let res = await q('order_id, rating, comment, created_at, is_public');
  if (res.error) res = await q('order_id, rating, comment, created_at');
  if (res.error) return null;
  return ((res.data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({
    orderId: r.order_id as string, rating: r.rating as number, comment: (r.comment as string | null) ?? null, createdAt: r.created_at as string,
    isPublic: typeof r.is_public === 'boolean' ? r.is_public : undefined,
  }));
}

/* ---------- reseñas públicas (supabase/004_resenas_publicas.sql) ---------- */
export interface PublicReview { rating: number; comment: string | null; createdAt: string; label: string }
export interface PublicReviews { avg: number; count: number; items: PublicReview[] }

/** null si la migración 004 no está o no hay conexión (el bloque se oculta) */
export async function rpcPublicRatings(limit = 6): Promise<PublicReviews | null> {
  if (!sb) return null;
  const { data, error } = await sb.rpc('vc_public_ratings', { p_limit: limit });
  if (error || !data) return null;
  const d = data as { avg: number; count: number; items: { rating: number; comment: string | null; created_at: string; label: string }[] };
  return { avg: Number(d.avg) || 0, count: Number(d.count) || 0, items: (d.items ?? []).map((i) => ({ rating: i.rating, comment: i.comment, createdAt: i.created_at, label: i.label })) };
}
/** Aviso sin datos personales: la base (trigger) y los navegadores lo emiten al cambiar una reseña */
export function subscribePublicRatings(onChange: () => void): () => void {
  if (!sb) return () => {};
  const ch = sb.channel('vc-ratings').on('broadcast', { event: 'changed' }, () => onChange()).subscribe();
  return () => { sb!.removeChannel(ch); };
}
export async function broadcastRatingsChanged() {
  if (!sb) return;
  const ch = sb.channel('vc-ratings');
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 3000);
    ch.subscribe((st) => { if (st === 'SUBSCRIBED') { ch.send({ type: 'broadcast', event: 'changed', payload: {} }).finally(() => { clearTimeout(t); resolve(); }); } });
  });
  sb.removeChannel(ch);
}
/** Dueño: mostrar u ocultar una reseña en la página pública */
export async function setRatingPublicRemote(orderId: string, isPublic: boolean) {
  if (!sb || status.mode !== 'owner') throw new Error('Inicia sesión de dueño para moderar reseñas');
  const { error } = await sb.from('vc_order_ratings').update({ is_public: isPublic }).eq('order_id', orderId);
  if (error) throw new Error(/is_public/.test(error.message) ? 'Falta ejecutar supabase/004_resenas_publicas.sql en Supabase' : error.message);
}
export function subscribeRatings(onChange: () => void): () => void {
  if (!sb || status.mode !== 'owner') return () => {};
  const ch = sb.channel('owner-vc_order_ratings').on('postgres_changes', { event: '*', schema: 'public', table: 'vc_order_ratings' }, onChange).subscribe();
  return () => { sb!.removeChannel(ch); };
}

/* ---------- notificaciones Web Push del dueño (supabase/005 + Edge Function notify-new-order) ---------- */
export const pushFunctionUrl = URL_ ? `${URL_.replace(/\/+$/, '')}/functions/v1/notify-new-order` : '';

/** Clave VAPID pública (la entrega la Edge Function); null si aún no está publicada/configurada */
export async function getVapidPublicKey(): Promise<string | null> {
  if (!pushFunctionUrl) return null;
  try {
    const r = await fetch(pushFunctionUrl, { headers: { apikey: KEY_, Authorization: `Bearer ${KEY_}` } });
    if (!r.ok) return null;
    return ((await r.json()) as { publicKey?: string | null }).publicKey ?? null;
  } catch { return null; }
}
export async function savePushSubscription(s: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  if (!sb || status.mode !== 'owner') throw new Error('Inicia sesión de dueño para activar notificaciones');
  const { error } = await sb.from('vc_push_subscriptions').upsert({
    endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, user_agent: navigator.userAgent.slice(0, 200),
  }, { onConflict: 'endpoint' });
  if (error) throw new Error(/vc_push_subscriptions/.test(error.message) ? 'Falta ejecutar supabase/005_notificaciones_push.sql en Supabase' : error.message);
}
export async function deletePushSubscription(endpoint: string) {
  if (!sb || status.mode !== 'owner') return;
  await sb.from('vc_push_subscriptions').delete().eq('endpoint', endpoint);
}
/** Envía una notificación de prueba a los teléfonos del dueño autenticado */
export async function sendTestPush(): Promise<{ sent: number; devices: number }> {
  if (!sb || !pushFunctionUrl) throw new Error('Sin conexión con Supabase');
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Inicia sesión de dueño');
  const r = await fetch(pushFunctionUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY_, Authorization: `Bearer ${token}` }, body: JSON.stringify({ test: true }) });
  const j = (await r.json().catch(() => ({}))) as { sent?: number; devices?: number; error?: string };
  if (!r.ok) throw new Error(j.error === 'not_owner' ? 'Este usuario no es dueño' : j.error || `Error ${r.status}`);
  return { sent: j.sent ?? 0, devices: j.devices ?? 0 };
}
