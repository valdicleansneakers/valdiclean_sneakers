/**
 * Bandeja del dueño: reservas nuevas (llegan por Supabase Realtime → pullAll) que aún no ha visto.
 * "Nueva" = creada después de que este dispositivo empezó a usar la bandeja y no marcada como vista.
 * Respaldo sin notificaciones push: sonido, vibración, contador en el título y en el ícono de la app.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Order } from '../types';

const KEY = 'valdiclean:inbox';
interface Seen { since: string; ids: string[] }
const load = (): Seen => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null') as Seen | null; if (v?.since) return v; } catch { /* */ }
  const fresh = { since: new Date().toISOString(), ids: [] };
  try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch { /* */ }
  return fresh;
};
let seen: Seen = load();
const subs = new Set<() => void>();
const save = (s: Seen) => { seen = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* */ } subs.forEach((f) => f()); };
const useSeen = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => seen);

export function markSeen(...ids: string[]) {
  const set = new Set(seen.ids);
  ids.forEach((i) => set.add(i));
  save({ ...seen, ids: [...set].slice(-500) });
}

export const isNewOrder = (o: Order, s: Seen = seen) =>
  o.status !== 'cancelado' && !!o.createdAt && o.createdAt > s.since && !s.ids.includes(o.id);

export function useNewOrders(orders: Order[]): Order[] {
  const s = useSeen();
  return useMemo(() => orders.filter((o) => isNewOrder(o, s)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [orders, s]);
}
export function useIsNew(o: Order): boolean {
  const s = useSeen();
  return isNewOrder(o, s);
}

/* ---------- avisos dentro de la app ---------- */
let audio: AudioContext | null = null;
function unlockAudio() {
  try { audio ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); audio.resume(); } catch { /* sin audio */ }
}
export function chime() {
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime;
  [880, 1318.5].forEach((f, i) => {
    const o = audio!.createOscillator(), g = audio!.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.18);
    g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.18 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.35);
    o.connect(g).connect(audio!.destination); o.start(t + i * 0.18); o.stop(t + i * 0.18 + 0.4);
  });
}

/** Suena/vibra cuando llega una reserva nueva y mantiene el contador en el título y el ícono */
export function useInboxAlerts(newOrders: Order[], onNew: (o: Order) => void) {
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const unlock = () => unlockAudio();
    addEventListener('pointerdown', unlock, { passive: true });
    addEventListener('keydown', unlock);
    return () => { removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
  }, []);
  useEffect(() => {
    const ids = new Set(newOrders.map((o) => o.id));
    if (known.current) {
      const arrived = newOrders.filter((o) => !known.current!.has(o.id));
      if (arrived.length) {
        chime();
        try { navigator.vibrate?.([200, 100, 200]); } catch { /* */ }
        onNew(arrived[0]);
      }
    }
    known.current = ids;
    const n = newOrders.length;
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = n ? `(${n}) ${base}` : base;
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    try { if (n) nav.setAppBadge?.(n)?.catch(() => {}); else nav.clearAppBadge?.()?.catch(() => {}); } catch { /* */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newOrders]);
  useEffect(() => () => { document.title = document.title.replace(/^\(\d+\)\s*/, ''); }, []);
}
