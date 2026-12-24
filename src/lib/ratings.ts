/**
 * Encuesta de satisfacción post-entrega.
 * Con Supabase: funciones vc_submit_order_rating / vc_get_order_rating (cliente) y tabla vc_order_ratings (sólo dueño).
 * Sin Supabase (modo local / vista previa): se guarda en este dispositivo con las mismas reglas.
 */
import { createContext, useContext, useEffect, useState } from 'react';
import type { Order } from '../types';
import { normalizeInstagram } from './format';
import { broadcastRatingsChanged, fetchAllRatings, remoteEnabled, rpcGetRating, rpcPublicRatings, rpcSubmitRating, setRatingPublicRemote, subscribePublicRatings, subscribeRatings, useRemoteStatus, type PublicReviews, type RatingResult, type RatingRow } from './remote';
import { getState } from './store';

export type { RatingRow, RatingResult, PublicReviews };
export const RATING_LABEL = ['', 'Malo', 'Regular', 'Bueno', 'Muy bueno', '¡Excelente!'];
export const COMMENT_MAX = 400;

const LOCAL_KEY = 'valdiclean:ratings';      // modo local: "base de datos" de calificaciones
const DEVICE_KEY = 'valdiclean:rated';       // este dispositivo ya calificó estas órdenes
type Stored = Record<string, RatingRow>;
const read = (k: string): Stored => { try { return JSON.parse(localStorage.getItem(k) || '{}') as Stored; } catch { return {}; } };
const write = (k: string, v: Stored) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export const deviceRating = (orderId: string): RatingRow | null => read(DEVICE_KEY)[orderId] ?? null;
function rememberDevice(r: RatingRow) { const m = read(DEVICE_KEY); m[r.orderId] = r; write(DEVICE_KEY, m); }

/** misma regla que vc_rating_token_ok(): últimos 4+ dígitos del WhatsApp o el @instagram exacto */
export function tokenMatches(o: Pick<Order, 'phone' | 'instagram'>, token: string): boolean {
  const d = token.replace(/\D/g, '');
  if (d.length >= 4 && o.phone && o.phone.slice(-d.length) === d) return true;
  const t = token.trim();
  return !!o.instagram && /^@?[a-z0-9._]{1,30}$/i.test(t) && normalizeInstagram(t) === o.instagram;
}

const toRow = (orderId: string, r: { rating?: number; comment?: string | null; created_at?: string }): RatingRow =>
  ({ orderId, rating: r.rating ?? 0, comment: r.comment ?? null, createdAt: r.created_at ?? new Date().toISOString() });

export async function submitRating(orderId: string, token: string, rating: number, comment: string): Promise<RatingResult & { row?: RatingRow }> {
  const clean = comment.trim().slice(0, COMMENT_MAX);
  let res: RatingResult;
  if (remoteEnabled) res = await rpcSubmitRating(orderId, token, rating, clean);
  else {
    const o = getState().orders.find((x) => x.id === orderId.trim().toUpperCase());
    if (rating < 1 || rating > 5) res = { ok: false, error: 'rating' };
    else if (!o) res = { ok: false, error: 'not_found' };
    else if (!tokenMatches(o, token)) res = { ok: false, error: 'token' };
    else if (o.status !== 'entregado') res = { ok: false, error: 'not_delivered' };
    else {
      const db = read(LOCAL_KEY);
      const prev = db[o.id];
      if (prev) res = { ok: true, created: false, rating: prev.rating, comment: prev.comment, created_at: prev.createdAt };
      else {
        db[o.id] = { orderId: o.id, rating, comment: clean || null, createdAt: new Date().toISOString(), isPublic: true };
        write(LOCAL_KEY, db);
        res = { ok: true, created: true, rating, comment: clean || null, created_at: db[o.id].createdAt };
      }
    }
  }
  if (res.ok) {
    const row = toRow(orderId, res); rememberDevice(row); emit();
    if (remoteEnabled && res.created) broadcastRatingsChanged().catch(() => {});
    return { ...res, row };
  }
  return res;
}

/** Calificación propia (necesita el dato de contacto); null si no se puede verificar o no hay */
export async function getMyRating(orderId: string, token: string): Promise<RatingRow | null> {
  if (!token) return null;
  if (remoteEnabled) {
    const r = await rpcGetRating(orderId, token).catch(() => null);
    return r && r.ok && r.rated ? toRow(orderId, r) : null;
  }
  const o = getState().orders.find((x) => x.id === orderId);
  return o && tokenMatches(o, token) ? read(LOCAL_KEY)[orderId] ?? null : null;
}

/* ---------- panel del dueño ---------- */
export interface OwnerRatings { list: RatingRow[]; byId: Record<string, RatingRow>; avg: number; count: number; online: boolean }
const summarize = (list: RatingRow[], online: boolean): OwnerRatings => ({
  list, online, count: list.length,
  byId: Object.fromEntries(list.map((r) => [r.orderId, r])),
  avg: list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0,
});

export function useOwnerRatings(): OwnerRatings {
  const remote = useRemoteStatus();
  const [data, setData] = useState<OwnerRatings>(() => summarize([], true));
  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (remote.mode === 'owner') {
        const rows = await fetchAllRatings();
        if (alive) setData(summarize(rows ?? [], rows !== null));
      } else if (remote.mode === 'off') {
        const rows = Object.values(read(LOCAL_KEY)).map((r) => ({ ...r, isPublic: r.isPublic ?? true })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        if (alive) setData(summarize(rows, true));
      } else if (alive) setData(summarize([], false));
    };
    load();
    listeners.add(load);
    const unsub = subscribeRatings(load);
    const onStorage = (e: StorageEvent) => { if (e.key === LOCAL_KEY) load(); };
    addEventListener('storage', onStorage);
    return () => { alive = false; listeners.delete(load); unsub(); removeEventListener('storage', onStorage); };
  }, [remote.mode]);
  return data;
}

/** Una sola carga para todo el panel (Admin la provee, las tarjetas la leen) */
export const RatingsContext = createContext<OwnerRatings>(summarize([], true));
export const useRatings = () => useContext(RatingsContext);

/* ---------- reseñas públicas (página principal) ---------- */
/** "Nicole González" → "Nicole G." (misma regla que vc_short_name) */
export function shortName(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
  if (!w.length) return 'Cliente';
  return w.length === 1 ? cap(w[0]) : `${cap(w[0])} ${w[1].charAt(0).toUpperCase()}.`;
}

function localPublic(limit: number): PublicReviews {
  const orders = getState().orders;
  const all = Object.values(read(LOCAL_KEY)).filter((r) => r.isPublic !== false).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    count: all.length,
    avg: all.length ? all.reduce((s, r) => s + r.rating, 0) / all.length : 0,
    items: all.slice(0, limit).map((r) => ({ rating: r.rating, comment: r.comment, createdAt: r.createdAt, label: shortName(orders.find((o) => o.id === r.orderId)?.customerName ?? '') })),
  };
}

/** Reseñas visibles + promedio, actualizadas en vivo (Broadcast) y cada 60 s de respaldo */
export function usePublicReviews(limit = 6): PublicReviews | null {
  const [data, setData] = useState<PublicReviews | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const d = remoteEnabled ? await rpcPublicRatings(limit).catch(() => null) : localPublic(limit);
      if (alive) setData(d);
    };
    load();
    listeners.add(load);
    const unsub = subscribePublicRatings(load);
    const timer = setInterval(load, 60_000);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    const onStorage = (e: StorageEvent) => { if (e.key === LOCAL_KEY) load(); };
    document.addEventListener('visibilitychange', onVis);
    addEventListener('storage', onStorage);
    return () => { alive = false; listeners.delete(load); unsub(); clearInterval(timer); document.removeEventListener('visibilitychange', onVis); removeEventListener('storage', onStorage); };
  }, [limit]);
  return data;
}

/** Dueño: moderar (mostrar/ocultar en la página pública) */
export async function setRatingPublic(orderId: string, isPublic: boolean) {
  if (remoteEnabled) {
    await setRatingPublicRemote(orderId, isPublic);
    broadcastRatingsChanged().catch(() => {});
  } else {
    const db = read(LOCAL_KEY);
    if (db[orderId]) { db[orderId] = { ...db[orderId], isPublic }; write(LOCAL_KEY, db); }
  }
  emit();
}
