import type { AppState, DaySchedule, Order, Settings, TimeBlock } from '../types';
import { addDays, fromKey, toKey, todayKey } from './format';

/** Lo que el calendario necesita de los ajustes */
export type Sched = Pick<Settings, 'weekly' | 'overrides'>;
export type SlotKind = 'reception' | 'delivery';

export const blockLabel = (b: Pick<TimeBlock, 'start' | 'end'>) => `${b.start} – ${b.end}`;

/** Horario efectivo de una fecha: la excepción de esa fecha pisa la grilla semanal */
export function effectiveDay(s: Sched, key: string): DaySchedule & { overridden: boolean; overrideNote?: string } {
  const w = s.weekly[fromKey(key).getDay()];
  const o = s.overrides[key];
  if (!o) return { ...w, overridden: false };
  if (o.closed) return { ...w, open: false, reception: [], delivery: [], overridden: true, overrideNote: o.note };
  // franja especial: abre ese día aunque la semana diga cerrado
  return { ...w, open: true, reception: o.reception ?? w.reception, delivery: o.delivery ?? w.delivery, overridden: true, overrideNote: o.note };
}
export const isOpenDate = (s: Sched, key: string) => effectiveDay(s, key).open;

/** Día hábil anterior / siguiente (salta cerrados y excepciones de día libre) */
export function prevOpenDay(s: Sched, key: string) {
  let d = addDays(fromKey(key), -1);
  for (let i = 0; i < 21 && !isOpenDate(s, toKey(d)); i++) d = addDays(d, -1);
  return toKey(d);
}
export function nextOpenDay(s: Sched, key: string) {
  let d = addDays(fromKey(key), 1);
  for (let i = 0; i < 21 && !isOpenDate(s, toKey(d)); i++) d = addDays(d, 1);
  return toKey(d);
}

/** Ciclo de 3 días a partir del Día T: Recepción (T-1) → Limpieza (T) → Entrega (T+1) */
export function cycleFor(s: Sched, cleaningKey: string) {
  return { reception: prevOpenDay(s, cleaningKey), cleaning: cleaningKey, delivery: nextOpenDay(s, cleaningKey) };
}

const active = (o: Order) => o.status !== 'cancelado';

/** Pares agendados para limpieza ese día (con Supabase, el conteo viene del servidor) */
export function usedOn(state: AppState, key: string, excludeOrderId?: string) {
  if (state.remoteUsage && !excludeOrderId) return state.remoteUsage.days[key] ?? 0;
  return state.orders
    .filter((o) => o.cleaningDate === key && active(o) && o.id !== excludeOrderId)
    .reduce((s, o) => s + o.pairs.length, 0);
}
export const freeOn = (state: AppState, key: string) => Math.max(0, state.settings.dailyCapacity - usedOn(state, key));

/** Uso de un bloque horario (pares y órdenes) */
export function blockUsage(state: AppState, date: string, kind: SlotKind, label: string, excludeOrderId?: string) {
  if (state.remoteUsage && !excludeOrderId) return state.remoteUsage.blocks[`${date}|${kind}|${label}`] ?? { pares: 0, ordenes: 0 };
  const list = state.orders.filter((o) => active(o) && o.id !== excludeOrderId &&
    (kind === 'reception' ? o.receptionDate === date && o.receptionSlot === label : o.deliveryDate === date && o.deliverySlot === label));
  return { pares: list.reduce((s, o) => s + o.pairs.length, 0), ordenes: list.length };
}

export interface BlockInfo {
  block: TimeBlock;
  label: string;
  /** espacio libre según la unidad del tope (null = sin tope) */
  free: number | null;
  /** cabe una orden de `pairs` pares */
  fits: boolean;
}

/** Bloques de recepción o entrega disponibles en una fecha, con su cupo */
export function blocksFor(state: AppState, date: string, kind: SlotKind, pairs: number): BlockInfo[] {
  const day = effectiveDay(state.settings, date);
  if (!day.open) return [];
  const unit = state.settings.blockCapacityUnit;
  return (kind === 'reception' ? day.reception : day.delivery).map((block) => {
    const label = blockLabel(block);
    if (!block.capacity) return { block, label, free: null, fits: true };
    const u = blockUsage(state, date, kind, label);
    const free = Math.max(0, block.capacity - (unit === 'pares' ? u.pares : u.ordenes));
    return { block, label, free, fits: unit === 'pares' ? free >= Math.max(1, pairs) : free >= 1 };
  });
}

export type DayAvailability = 'past' | 'closed' | 'full' | 'insufficient' | 'noslots' | 'available';

/**
 * Un día T es elegible si: está abierto, su T-1 es hoy o posterior, tiene >= N cupos de limpieza
 * y hay al menos un bloque de recepción (T-1) y de entrega (T+1) con espacio.
 */
export function dayAvailability(state: AppState, key: string, pairsNeeded: number): DayAvailability {
  const s = state.settings;
  if (!isOpenDate(s, key)) return 'closed';
  const cy = cycleFor(s, key);
  if (cy.reception < todayKey()) return 'past';
  const free = freeOn(state, key);
  if (free === 0) return 'full';
  if (free < pairsNeeded) return 'insufficient';
  const n = Math.max(1, pairsNeeded);
  if (!blocksFor(state, cy.reception, 'reception', n).some((b) => b.fits)) return 'noslots';
  if (!blocksFor(state, cy.delivery, 'delivery', n).some((b) => b.fits)) return 'noslots';
  return 'available';
}

/**
 * Revisa si una orden ya agendada sigue calzando con los horarios vigentes.
 * Devuelve el motivo para "Revisar horario con cliente" o '' si está todo bien.
 */
export function scheduleIssue(s: Sched, o: Order): string {
  const issues: string[] = [];
  const rec = effectiveDay(s, o.receptionDate);
  const cle = effectiveDay(s, o.cleaningDate);
  const del = effectiveDay(s, o.deliveryDate);
  if (!rec.open) issues.push('la recepción cae en un día cerrado');
  else if (!rec.reception.some((b) => blockLabel(b) === o.receptionSlot)) issues.push(`el bloque de recepción ${o.receptionSlot} ya no existe`);
  if (!cle.open) issues.push('el día de limpieza quedó cerrado');
  if (!del.open) issues.push('la entrega cae en un día cerrado');
  else if (!del.delivery.some((b) => blockLabel(b) === o.deliverySlot)) issues.push(`el bloque de entrega ${o.deliverySlot} ya no existe`);
  return issues.length ? `Revisar horario con cliente: ${issues.join('; ')}.` : '';
}

/* ---------- plantillas para la grilla semanal ---------- */
let seq = 0;
export const newBlock = (start: string, end: string, capacity?: number): TimeBlock =>
  ({ id: `b${Date.now().toString(36)}${(seq++).toString(36)}`, start, end, ...(capacity ? { capacity } : {}) });

export const SAFE_BLOCK: [string, string] = ['17:00', '20:00'];
export const INTERNADO_BLOCK: [string, string] = ['17:00', '21:00'];
export const MORNING_BLOCK: [string, string] = ['09:00', '12:00'];
export const AFTERNOON_BLOCK: [string, string] = ['14:00', '17:00'];

/** Semana por defecto: lunes a sábado 17:00–20:00, domingo cerrado */
export function defaultWeekly(point: string): DaySchedule[] {
  return Array.from({ length: 7 }, (_, d) => ({
    open: d !== 0,
    reception: d !== 0 ? [newBlock(...SAFE_BLOCK)] : [],
    delivery: d !== 0 ? [newBlock(...SAFE_BLOCK)] : [],
    defaultPoint: point,
  }));
}

/** Valida HH:MM y que termine después de empezar */
export const validBlock = (b: Pick<TimeBlock, 'start' | 'end'>) =>
  /^\d{2}:\d{2}$/.test(b.start) && /^\d{2}:\d{2}$/.test(b.end) && b.start < b.end;
