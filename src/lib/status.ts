import type { Order, OrderStatus, Settings } from '../types';
import { pointLabel } from './catalog';
import { formatLong } from './format';

/** Orden de las etapas en la barra de progreso (atrasado y cancelado no son etapas) */
export const STATUS_FLOW: OrderStatus[] = ['agendado', 'avanzando', 'limpiando', 'listo', 'entregado'];
/** Estados elegibles en el panel (1 toque) */
export const STATUS_CHOICES: OrderStatus[] = ['agendado', 'atrasado', 'avanzando', 'limpiando', 'listo', 'entregado'];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  agendado: 'Agendado · Pendiente de recepción',
  atrasado: 'Atrasado',
  avanzando: 'Avanzando',
  limpiando: 'Limpiando',
  listo: 'Listo para entrega',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
export const STATUS_SHORT: Record<OrderStatus, string> = {
  agendado: 'Agendado', atrasado: 'Atrasado', avanzando: 'Avanzando', limpiando: 'Limpiando',
  listo: 'Listo', entregado: 'Entregado', cancelado: 'Cancelado',
};

/** Colores de marca por estado: fondo y texto */
export const STATUS_COLOR: Record<OrderStatus, { bg: string; fg: string }> = {
  agendado: { bg: '#0D3B66', fg: '#FFFFFF' },
  atrasado: { bg: '#DC2626', fg: '#FFFFFF' },
  avanzando: { bg: '#29B6D6', fg: '#FFFFFF' },
  limpiando: { bg: '#1B6EC2', fg: '#FFFFFF' },
  listo: { bg: '#F5B727', fg: '#0D3B66' },
  entregado: { bg: '#059669', fg: '#FFFFFF' },
  cancelado: { bg: '#94A3B8', fg: '#FFFFFF' },
};

/** Notas rápidas sugeridas para "Atrasado" */
export const DELAY_PRESETS = [
  'Se atrasa 1 día por secado lento',
  'Necesitamos 1 día más para el blanqueamiento de suela',
  'Retraso por alta demanda: te avisamos apenas esté listo',
];

/** Etapa real en la barra (si está atrasado, la última etapa alcanzada) */
type Trackable = Pick<Order, 'status' | 'statusHistory' | 'createdAt'>;
export function progressStage(o: Trackable): OrderStatus {
  if (o.status !== 'atrasado') return o.status;
  const prev = [...(o.statusHistory ?? [])].reverse().find((h) => STATUS_FLOW.includes(h.status));
  return prev?.status ?? 'agendado';
}
/** 0..1 de avance */
export function progressRatio(o: Trackable): number {
  const i = STATUS_FLOW.indexOf(progressStage(o));
  return i < 0 ? 0 : i / (STATUS_FLOW.length - 1);
}
/** Última actualización (ISO) */
export const lastUpdate = (o: Trackable) => o.statusHistory?.[o.statusHistory.length - 1]?.at ?? o.createdAt;

/** Base pública de la app para links (setting publicUrl, o la URL actual si es web) */
export function publicBase(settings: Pick<Settings, 'publicUrl'>): string {
  const fromSetting = (settings.publicUrl || '').trim().replace(/\/+$/, '');
  if (fromSetting) return fromSetting;
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) {
    return (location.origin + location.pathname).replace(/\/index\.html$/, '').replace(/\/+$/, '');
  }
  return '';
}
/** Link "Sigue tu pedido" (?orden=VC-2026-XXXX). '' si no hay URL pública conocida */
export function trackingUrl(settings: Pick<Settings, 'publicUrl'>, orderId: string): string {
  const base = publicBase(settings);
  return base ? `${base}/?orden=${encodeURIComponent(orderId)}` : '';
}

/** Mensaje pre-armado para avisar al cliente según el estado */
export function statusMessage(o: Order, settings: Pick<Settings, 'publicUrl'>, note?: string): string {
  const name = o.customerName.split(' ')[0];
  const n = (note ?? o.statusNote ?? '').trim();
  const entrega = `${formatLong(o.deliveryDate)}, ${o.deliverySlot} en ${pointLabel(o.deliveryPoint)}`;
  const body: Record<OrderStatus, string> = {
    agendado: `tu orden ${o.id} está agendada ✅. Te esperamos el ${formatLong(o.receptionDate)}, ${o.receptionSlot} en ${pointLabel(o.receptionPoint)}.`,
    atrasado: `tu orden ${o.id} viene con un pequeño atraso ⏳.${n ? ` ${n}.` : ''} Te avisamos apenas esté lista.`,
    avanzando: `ya recibimos tus zapatillas de la orden ${o.id} y están avanzando 👟.`,
    limpiando: `tus zapatillas de la orden ${o.id} están en limpieza 🧼✨.`,
    listo: `¡tu orden ${o.id} está lista para entrega! 🎉 Te esperamos el ${entrega}.`,
    entregado: `tu orden ${o.id} fue entregada. ¡Gracias por confiar en Valdiclean! 🙌 Tu pedido ya suma a tu tarjeta Club Valdiclean.`,
    cancelado: `tu orden ${o.id} fue cancelada. Si tienes dudas, escríbenos.`,
  };
  const lines = [`Hola ${name} 👋, te escribimos de Valdiclean Sneakers: ${body[o.status]}`];
  if (n && o.status !== 'atrasado') lines.push(`Nota: ${n}`);
  const url = trackingUrl(settings, o.id);
  if (url && o.status !== 'cancelado') lines.push(`🔎 Sigue tu pedido: ${url}`);
  return lines.join('\n');
}
