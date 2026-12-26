/** Abonos, saldo y hora acordada de un pedido (misma regla en panel, PDF, WhatsApp y seguimiento) */
import type { Order, OrderStatus } from '../types';

type Money = Pick<Order, 'paid' | 'total'> & { paidAmount?: number };
/** lo ya pagado: el total si está marcado "Pagado"; si no, el abono (entre 0 y el total) */
export const paidOf = (o: Money) => (o.paid ? o.total : Math.min(o.total, Math.max(0, Math.round(o.paidAmount || 0))));
/** saldo por cobrar */
export const balanceOf = (o: Money) => Math.max(0, o.total - paidOf(o));

/** próxima cita según el estado: recepción mientras está agendado; entrega después */
export function nextMeeting(status: OrderStatus): 'recepcion' | 'entrega' | null {
  if (status === 'agendado') return 'recepcion';
  if (status === 'atrasado' || status === 'avanzando' || status === 'limpiando' || status === 'listo') return 'entrega';
  return null;
}
/** hora acordada vigente (sólo si corresponde a la próxima cita; evita mostrar una hora ya pasada) */
export const agreedTimeOf = (o: Pick<Order, 'status' | 'agreedTime' | 'agreedFor'>) =>
  o.agreedTime && o.agreedFor === nextMeeting(o.status) ? o.agreedTime : null;

export const isHHMM = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
/** "1830" / "18.30" / "9:5" → "18:30" / "09:05"; '' si no se puede */
export function normalizeTime(raw: string): string {
  const d = raw.replace(/[^\d]/g, '');
  if (!d) return '';
  const h = d.length <= 2 ? d : d.slice(0, d.length - 2);
  const m = d.length <= 2 ? '00' : d.slice(-2);
  const t = `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
  return isHHMM(t) ? t : '';
}
/** ¿la hora cae dentro del tramo "17:00 – 20:00"? (null si el tramo no se puede leer) */
export function inSlot(time: string, slot: string): boolean | null {
  const m = slot.match(/(\d{1,2}:\d{2}).*?(\d{1,2}:\d{2})/);
  if (!m || !isHHMM(time)) return null;
  const n = (x: string) => { const [h, mm] = x.split(':').map(Number); return h * 60 + mm; };
  return n(time) >= n(m[1]) && n(time) <= n(m[2]);
}
