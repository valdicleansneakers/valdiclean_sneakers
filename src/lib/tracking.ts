import { balanceOf, paidOf } from './payment';
import type { AppState, Order } from '../types';
import { isValidInstagram, isValidPhone, normalizeInstagram, normalizePhone } from './format';

/** Datos públicos de un pedido para "Sigue tu pedido" (sin teléfono ni datos de pago) */
export type TrackOrder = Pick<Order,
  'id' | 'status' | 'statusHistory' | 'statusNote' | 'createdAt' |
  'receptionDate' | 'cleaningDate' | 'deliveryDate' | 'receptionSlot' | 'deliverySlot' |
  'receptionPoint' | 'deliveryPoint' | 'pairs' | 'total'> & {
  firstName: string;
  /** hora exacta acordada (HH:MM) y a qué cita corresponde (mismo tipo que en Order) */
  agreedTime?: string;
  agreedFor?: 'recepcion' | 'entrega';
  /** lo abonado y el saldo (los calcula el servidor con la migración 006; si no, se estiman de paidAmount) */
  paidAmount?: number;
  balance?: number;
};

export function toTrack(o: Order): TrackOrder {
  return {
    id: o.id, status: o.status, statusHistory: o.statusHistory ?? [], statusNote: o.statusNote, createdAt: o.createdAt,
    receptionDate: o.receptionDate, cleaningDate: o.cleaningDate, deliveryDate: o.deliveryDate,
    receptionSlot: o.receptionSlot, deliverySlot: o.deliverySlot, receptionPoint: o.receptionPoint, deliveryPoint: o.deliveryPoint,
    pairs: o.pairs, total: o.total, firstName: o.customerName.split(' ')[0],
    agreedTime: o.agreedTime, agreedFor: o.agreedFor, paidAmount: paidOf(o), balance: balanceOf(o),
  };
}

/** Qué tipo de búsqueda es: N° de orden, WhatsApp o @instagram */
export function parseQuery(raw: string): { kind: 'order' | 'phone' | 'instagram' | 'invalid'; value: string } {
  const q = raw.trim();
  if (/^vc-?\d{4}-?\d{1,4}$/i.test(q.replace(/\s/g, ''))) {
    const m = q.replace(/\s/g, '').toUpperCase().match(/^VC-?(\d{4})-?(\d{1,4})$/)!;
    return { kind: 'order', value: `VC-${m[1]}-${m[2].padStart(4, '0')}` };
  }
  if (/^\+?[\d\s()-]{8,}$/.test(q) && isValidPhone(q)) return { kind: 'phone', value: normalizePhone(q) };
  if (q && isValidInstagram(q)) return { kind: 'instagram', value: normalizeInstagram(q) };
  return { kind: 'invalid', value: q };
}

/** Búsqueda en los datos del dispositivo (modo sin Supabase) */
export function localLookup(state: AppState, raw: string): TrackOrder[] {
  const p = parseQuery(raw);
  if (p.kind === 'invalid') return [];
  const match = (o: Order) =>
    p.kind === 'order' ? o.id === p.value : p.kind === 'phone' ? o.phone === p.value : o.instagram === p.value;
  return sortTrack(state.orders.filter(match).map(toTrack));
}

/** Activos primero, luego por fecha de limpieza más reciente */
export function sortTrack(list: TrackOrder[]): TrackOrder[] {
  const closed = (t: TrackOrder) => (t.status === 'entregado' || t.status === 'cancelado' ? 1 : 0);
  return [...list].sort((a, b) => closed(a) - closed(b) || b.cleaningDate.localeCompare(a.cleaningDate));
}
