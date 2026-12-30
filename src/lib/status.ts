import { agreedTimeOf, balanceOf, paidOf } from './payment';
import type { Order, OrderStatus, Settings } from '../types';
import { pointLabel } from './catalog';
import { formatCLP, formatLong } from './format';

/** Orden de las etapas en la barra de progreso (atrasado y cancelado no son etapas) */
export const STATUS_FLOW: OrderStatus[] = ['agendado', 'avanzando', 'limpiando', 'listo', 'entregado'];
/** Estados elegibles en el panel (1 toque) */
export const STATUS_CHOICES: OrderStatus[] = ['agendado', 'atrasado', 'avanzando', 'limpiando', 'listo', 'entregado'];

/**
 * El estado interno sigue llamándose 'avanzando' (así está guardado en Supabase y en pedidos antiguos),
 * pero se muestra siempre como "Recibido": no hace falta migrar la base de datos.
 */
export const STATUS_LABEL: Record<OrderStatus, string> = {
  agendado: 'Agendado · Pendiente de recepción',
  atrasado: 'Atrasado',
  avanzando: 'Recibido en taller',
  limpiando: 'Limpiando',
  listo: 'Listo para entrega',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
export const STATUS_SHORT: Record<OrderStatus, string> = {
  agendado: 'Agendado', atrasado: 'Atrasado', avanzando: 'Recibido', limpiando: 'Limpiando',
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
/** Dirección pública oficial (se usa si no hay otra configurada en Ajustes) */
export const DEFAULT_PUBLIC_URL = 'https://valdiclean-sneakers.vercel.app';
export function publicBase(settings: Pick<Settings, 'publicUrl'>): string {
  const fromSetting = (settings.publicUrl || '').trim().replace(/\/+$/, '');
  if (fromSetting) return fromSetting;
  // en la app publicada se usa su propia dirección; en la APK, vistas previas o localhost, la oficial
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && /valdiclean/i.test(location.hostname)) {
    return (location.origin + location.pathname).replace(/\/index\.html$/, '').replace(/\/+$/, '');
  }
  return DEFAULT_PUBLIC_URL;
}
/** Link "Sigue tu pedido" (?orden=VC-2026-XXXX). '' si no hay URL pública conocida */
export function trackingUrl(settings: Pick<Settings, 'publicUrl'>, orderId: string): string {
  const base = publicBase(settings);
  return base ? `${base}/?orden=${encodeURIComponent(orderId)}` : '';
}

/** Mensaje pre-armado para avisar al cliente según el estado */
export function statusMessage(o: Order, settings: Pick<Settings, 'publicUrl'>, note?: string): string {
  const name = o.customerName.trim().split(/\s+/)[0] || '';
  const n = (note ?? o.statusNote ?? '').trim();
  const hora = agreedTimeOf(o);
  const cita = (date: string, slot: string, point: string) => [
    `📅 ${cap(formatLong(date))}`,
    `🕒 Tramo: ${slot}`,
    ...(hora ? [`⏰ Hora acordada: ${hora}`] : []),
    `📍 ${pointLabel(point)}`,
  ];
  // con hora ya acordada no se vuelve a preguntar
  const ASK = hora
    ? 'Te esperamos a esa hora 🙌 Si algo cambia, avísanos por aquí.'
    : '¿A qué hora exacta crees llegar dentro del tramo? Respóndenos para coordinar 🙌';
  const saldo = balanceOf(o), abono = paidOf(o);
  const pago = saldo > 0 ? [`💳 Saldo a pagar al retirar: ${formatCLP(saldo)}${abono > 0 ? ` (abonaste ${formatCLP(abono)})` : ''}`] : [];

  const lines: string[] = [`Hola${name ? ` ${name}` : ''} 👋, te escribimos de Valdiclean Sneakers.`];
  switch (o.status) {
    case 'agendado':
      lines.push(`Tu orden ${o.id} está agendada ✅. Te esperamos para la recepción:`, ...cita(o.receptionDate, o.receptionSlot, o.receptionPoint), '', ASK);
      break;
    case 'atrasado':
      lines.push(`Tu orden ${o.id} viene con un pequeño atraso ⏳.${n ? ` ${n}.` : ''}`, 'La entrega queda para:', ...cita(o.deliveryDate, o.deliverySlot, o.deliveryPoint), '', ASK);
      break;
    case 'listo':
      lines.push(`¡Tu orden ${o.id} está lista para entrega! 🎉 Te esperamos:`, ...cita(o.deliveryDate, o.deliverySlot, o.deliveryPoint), ...pago, '', ASK);
      break;
    case 'avanzando':
      lines.push(`¡Recibido! 👟 Ya tenemos tus zapatillas de la orden ${o.id} en el taller. Te avisaremos cuando pasen a limpieza.`);
      break;
    case 'limpiando':
      lines.push(`Tus zapatillas de la orden ${o.id} están en limpieza 🧼✨.`);
      break;
    case 'entregado':
      lines.push(`Tu orden ${o.id} fue entregada. ¡Gracias por confiar en Valdiclean! 🙌 Tu pedido ya suma a tu tarjeta Club Valdiclean.`);
      break;
    case 'cancelado':
      lines.push(`Tu orden ${o.id} fue cancelada. Si tienes dudas, escríbenos.`);
      break;
  }
  if (n && o.status !== 'atrasado') lines.push(`📝 Nota: ${n}`);
  const url = trackingUrl(settings, o.id);
  if (url && o.status !== 'cancelado') {
    lines.push('', o.status === 'entregado' ? `⭐ Cuéntanos cómo quedó: ${url}` : `🔎 Sigue tu pedido: ${url}`);
  }
  return lines.join('\n');
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
