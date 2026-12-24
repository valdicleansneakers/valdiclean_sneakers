import type { Order } from '../types';
import { EXTRAS, LOYALTY_LABEL, PACK_LABEL, pointLabel, SERVICES } from './catalog';
import { formatCLP, formatLong } from './format';
import { trackingUrl } from './status';
import { receiptFileName } from './receipt';
import { getState } from './store';

export function whatsappSummary(o: Order): string {
  const lines: string[] = [];
  lines.push(`*Valdiclean Sneakers* 👟✨`);
  lines.push(`Orden *${o.id}*`);
  lines.push(`Cliente: ${o.customerName}${o.instagram ? ` (${o.instagram})` : ''}`);
  lines.push('');
  lines.push(`📥 Recepción (T-1): ${formatLong(o.receptionDate)}, ${o.receptionSlot}`);
  lines.push(`   📍 ${pointLabel(o.receptionPoint)}`);
  lines.push(`🧼 Limpieza (T): ${formatLong(o.cleaningDate)}`);
  lines.push(`📦 Entrega (T+1): ${formatLong(o.deliveryDate)}, ${o.deliverySlot}`);
  lines.push(`   📍 ${pointLabel(o.deliveryPoint)}`);
  lines.push('');
  o.pairs.forEach((p, i) => {
    lines.push(`*Par ${i + 1}*${p.note ? ` – ${p.note}` : ''}`);
    lines.push(`  • ${SERVICES[p.service].name}: ${formatCLP(p.basePrice)}${p.freeApplied ? ' (GRATIS 5º pedido 🎁)' : ''}`);
    p.extras.forEach((e) => lines.push(`  • + ${EXTRAS[e].name}: ${formatCLP(EXTRAS[e].price)}`));
    lines.push(`  Subtotal par: ${formatCLP(p.price)}`);
  });
  lines.push('');
  lines.push(`Subtotal: ${formatCLP(o.subtotal)}`);
  if (o.discount > 0) lines.push(`🎁 ${LOYALTY_LABEL}: -${formatCLP(o.discount)}`);
  if (o.packDiscount > 0) lines.push(`🏷️ ${PACK_LABEL}: -${formatCLP(o.packDiscount)}`);
  lines.push(`*Total a pagar: ${formatCLP(o.total)}*`);
  lines.push('');
  const url = trackingUrl(getState().settings, o.id);
  if (url) lines.push(`🔎 Sigue tu pedido: ${url}`);
  lines.push(`📎 Te adjunto mi comprobante PDF (${receiptFileName(o)}).`);
  lines.push('Instagram: @valdiclean_sneakers');
  return lines.join('\n');
}

/**
 * Enlace estable de WhatsApp (wa.me) con el texto codificado con encodeURIComponent.
 * Si se pasa `to` (sólo dígitos, ej. 56912345678), abre ese chat; si no, el usuario elige el contacto.
 */
export function whatsappLink(text: string, to?: string) {
  const num = (to ?? '').replace(/\D/g, '');
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}
