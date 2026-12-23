import type { CartPair, OrderPair, Settings } from '../types';
import { EXTRAS, PACK_MIN_PAIRS, PACK_RATE, SERVICES } from './catalog';

export const pairBase = (p: CartPair) => SERVICES[p.service].price;
export const pairExtras = (p: CartPair) => p.extras.reduce((s, e) => s + EXTRAS[e].price, 0);
/** precio_par = servicio_base + suma(extras_par) */
export const pairPrice = (p: CartPair) => pairBase(p) + pairExtras(p);

export interface OrderPricing {
  pairs: OrderPair[];
  totalPares: number;
  subtotalBruto: number;
  /** Fidelidad (5º pedido gratis) */
  descuentoFidelidad: number;
  baseTrasFidelidad: number;
  packApplied: boolean;
  /** Pack 3+ pares (-15%) */
  descuentoPack15: number;
  totalFinal: number;
}

/**
 * Par al que se aplica la limpieza gratis: el de servicio base de MENOR monto
 * (en empate, el de menor precio total para que el descuento sea predecible).
 */
export function cheapestPairId(cart: CartPair[]): string | null {
  if (!cart.length) return null;
  return [...cart].sort((a, b) => pairBase(a) - pairBase(b) || pairPrice(a) - pairPrice(b))[0].id;
}

/**
 * ÚNICA fuente de verdad de precios (UI, vista previa, PDF, WhatsApp y panel).
 * 1) subtotalBruto = Σ (servicio base + extras) por par
 * 2) descuentoFidelidad = servicio base de menor monto (o ese par completo si el dueño incluye extras)
 * 3) baseTrasFidelidad = max(0, subtotalBruto - descuentoFidelidad)
 * 4) descuentoPack15 = round(baseTrasFidelidad * 0.15) si totalPares >= 3
 * 5) totalFinal = max(0, baseTrasFidelidad - descuentoPack15)
 */
export function calculateOrderPricing(
  cart: CartPair[],
  redeemLoyalty: boolean,
  settings: Pick<Settings, 'loyaltyCoversExtras'>,
): OrderPricing {
  const freeId = redeemLoyalty ? cheapestPairId(cart) : null;
  const pairs: OrderPair[] = cart.map((p) => ({
    ...p,
    basePrice: pairBase(p),
    extrasPrice: pairExtras(p),
    price: pairPrice(p),
    freeApplied: p.id === freeId,
  }));
  const totalPares = pairs.length;
  const subtotalBruto = pairs.reduce((s, p) => s + p.price, 0);
  const free = pairs.find((p) => p.freeApplied);
  const descuentoFidelidad = free ? (settings.loyaltyCoversExtras ? free.price : free.basePrice) : 0;
  const baseTrasFidelidad = Math.max(0, subtotalBruto - descuentoFidelidad);
  const packApplied = totalPares >= PACK_MIN_PAIRS;
  const descuentoPack15 = packApplied ? Math.round(baseTrasFidelidad * PACK_RATE) : 0;
  const totalFinal = Math.max(0, baseTrasFidelidad - descuentoPack15);
  return { pairs, totalPares, subtotalBruto, descuentoFidelidad, baseTrasFidelidad, packApplied, descuentoPack15, totalFinal };
}

/** Campos de precio tal como se guardan en la orden */
export function pricingToOrderFields(p: OrderPricing) {
  return { pairs: p.pairs, subtotal: p.subtotalBruto, discount: p.descuentoFidelidad, packDiscount: p.descuentoPack15, total: p.totalFinal };
}

/** Texto para el badge del pack según cantidad de pares */
export function packHint(n: number): { applied: boolean; text: string } | null {
  if (n >= PACK_MIN_PAIRS) return { applied: true, text: `Pack ${PACK_MIN_PAIRS}+ pares: -${PACK_RATE * 100}% aplicado` };
  if (n > 0) {
    const missing = PACK_MIN_PAIRS - n;
    return { applied: false, text: `Agrega ${missing} par${missing > 1 ? 'es' : ''} más para ${PACK_RATE * 100}% OFF` };
  }
  return null;
}
