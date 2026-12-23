import type { Customer, Order } from '../types';
import { EXTRAS, FREE_ORDER_NUMBER, LOYALTY_LABEL, PACK_LABEL, PACK_MIN_PAIRS, pointLabel, SERVICES, STAMPS_FOR_FREE } from './catalog';
import { formatCLP, formatLong } from './format';
import { receiptFileName } from './receipt';
import { trackingUrl } from './status';
import { getState } from './store';

/** Estado del Club Valdiclean en una frase */
export function loyaltyStatus(o: Order, c?: Customer): string {
  if (o.discount > 0) return `Canjeé mi limpieza gratis del ${FREE_ORDER_NUMBER}º pedido en esta orden 🎁`;
  if (!c) return `Llevo 0 de ${STAMPS_FOR_FREE} pedidos (tarjeta nueva)`;
  if (c.freeCredits > 0) return `Tengo ${c.freeCredits} limpieza(s) gratis del ${FREE_ORDER_NUMBER}º pedido disponible(s)`;
  return `Llevo ${c.stamps} de ${STAMPS_FOR_FREE} pedidos para mi limpieza gratis`;
}

/**
 * Texto listo para pegar en el chat de Instagram con @valdiclean_sneakers.
 * (Instagram no permite pre-cargar texto ni adjuntos desde un enlace web: se copia al portapapeles.)
 */
export function instagramSummary(o: Order, c?: Customer): string {
  const L: string[] = [];
  L.push('Hola @valdiclean_sneakers 👟✨ acabo de agendar:');
  L.push(`🧾 Orden ${o.id}`);
  L.push(`👤 ${o.customerName}${o.instagram ? ` (${o.instagram})` : ''}`);
  L.push('');
  L.push(`📥 Recepción (T-1): ${formatLong(o.receptionDate)}, ${o.receptionSlot}`);
  L.push(`   📍 ${pointLabel(o.receptionPoint)}`);
  L.push(`🧼 Limpieza (T): ${formatLong(o.cleaningDate)}`);
  L.push(`📦 Entrega (T+1): ${formatLong(o.deliveryDate)}, ${o.deliverySlot}`);
  L.push(`   📍 ${pointLabel(o.deliveryPoint)}`);
  L.push('');
  o.pairs.forEach((p, i) => {
    const extras = p.extras.map((e) => EXTRAS[e].name).join(' + ');
    L.push(`${i + 1}. ${SERVICES[p.service].name}${extras ? ` + ${extras}` : ''}${p.note ? ` (${p.note})` : ''} – ${formatCLP(p.price)}${p.freeApplied ? ' 🎁' : ''}`);
  });
  L.push('');
  L.push(`Subtotal: ${formatCLP(o.subtotal)}`);
  if (o.discount > 0) L.push(`${LOYALTY_LABEL}: -${formatCLP(o.discount)}`);
  L.push(o.packDiscount > 0 ? `${PACK_LABEL}: -${formatCLP(o.packDiscount)}` : `Pack 15%: no aplica (desde ${PACK_MIN_PAIRS} pares)`);
  L.push(`Total a pagar: ${formatCLP(o.total)}`);
  L.push(`⭐ Club Valdiclean: ${loyaltyStatus(o, c)}`);
  const url = trackingUrl(getState().settings, o.id);
  if (url) L.push(`🔎 Seguimiento: ${url}`);
  L.push('');
  L.push(`📎 Adjunto mi PDF descargado (${receiptFileName(o)})`);
  return L.join('\n');
}
