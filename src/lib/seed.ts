import type { AppState, CartPair, Customer, Order, OrderStatus, ResultCase, StatusEntry } from '../types';
import { addDays, toKey } from './format';
import { MEETING_POINTS } from './catalog';
import { calculateOrderPricing, pricingToOrderFields } from './pricing';
import { blockLabel, cycleFor, defaultWeekly, isOpenDate } from './schedule';

export const DEFAULT_SETTINGS: AppState['settings'] = {
  adminPin: '1234',
  dailyCapacity: 5,
  // lunes a sábado 17:00–20:00 (recepción y entrega), domingo cerrado
  weekly: defaultWeekly(MEETING_POINTS[0]),
  overrides: {},
  blockCapacityUnit: 'pares',
  publicUrl: '',
  businessWhatsapp: '56912345678',
  businessInstagram: 'valdiclean_sneakers',
  loyaltyCoversExtras: false,
};

/**
 * Casos de ejemplo para "Últimos resultados".
 * Reemplaza las imágenes en public/resultados/ (mismo nombre) o edítalos desde el Panel del dueño.
 */
export const SEED_RESULTS: ResultCase[] = [
  { id: 'r1', title: 'Air Force 1 blancas', material: 'cuero', service: 'estandar', extras: ['blanqueamiento'], before: './resultados/caso-1-antes.svg', after: './resultados/caso-1-despues.svg', visible: true },
  { id: 'r2', title: 'Running de malla gris', material: 'malla', service: 'malla', extras: ['barro'], before: './resultados/caso-2-antes.svg', after: './resultados/caso-2-despues.svg', visible: true },
  { id: 'r3', title: 'Botín de gamuza café', material: 'gamuza', service: 'especializada', extras: ['repelente'], before: './resultados/caso-3-antes.svg', after: './resultados/caso-3-despues.svg', visible: true },
  { id: 'r4', title: 'Lona clásica negra', material: 'lona', service: 'estandar', extras: ['pegado'], before: './resultados/caso-4-antes.svg', after: './resultados/caso-4-despues.svg', visible: true },
];

/** Datos de ejemplo relativos a la fecha actual, para que el calendario se vea "vivo" */
export function buildSeed(): AppState {
  const now = new Date();
  const year = now.getFullYear();
  const S = DEFAULT_SETTINGS;
  const iso = now.toISOString();

  const customers: Customer[] = [
    { id: 'c1', name: 'Camila Rojas', phone: '56987654321', instagram: '@cami.rojas', stamps: 3, freeCredits: 0, totalCleanings: 7, redemptions: [{ date: '2026-09-12', orderId: 'VC-2026-0014' }], createdAt: iso },
    { id: 'c2', name: 'Matías Soto', phone: '56976543210', instagram: '', stamps: 0, freeCredits: 1, totalCleanings: 4, redemptions: [], createdAt: iso },
    { id: 'c3', name: 'Javiera Muñoz', phone: '56965432109', instagram: '@javi_munoz', stamps: 1, freeCredits: 0, totalCleanings: 1, redemptions: [], createdAt: iso },
    { id: 'c4', name: 'Benjamín Fuentes', phone: '56954321098', instagram: '', stamps: 2, freeCredits: 0, totalCleanings: 2, redemptions: [], createdAt: iso },
  ];

  // próximo día hábil a partir de un offset
  const openDay = (offset: number) => {
    let d = addDays(now, offset);
    while (!isOpenDate(S, toKey(d))) d = addDays(d, 1);
    return toKey(d);
  };

  let seq = 36;
  const mk = (
    c: Customer, cleaning: string, cart: Omit<CartPair, 'id'>[], path: OrderStatus[], paid = false, note?: string,
  ): Order => {
    const cy = cycleFor(S, cleaning);
    // historial con horas de ejemplo (cada cambio, 3 horas después del anterior)
    const history: StatusEntry[] = path.map((st, i) => ({
      status: st, at: new Date(now.getTime() - (path.length - 1 - i) * 3 * 3600_000).toISOString(),
      ...(st === 'atrasado' && note ? { note } : {}),
    }));
    const status = path[path.length - 1];
    const t = pricingToOrderFields(calculateOrderPricing(cart.map((p, i) => ({ ...p, id: `p${seq}-${i}` })), false, DEFAULT_SETTINGS));
    seq++;
    return {
      id: `VC-${year}-${String(seq).padStart(4, '0')}`,
      createdAt: iso,
      customerId: c.id, customerName: c.name, phone: c.phone, instagram: c.instagram,
      receptionDate: cy.reception, cleaningDate: cy.cleaning, deliveryDate: cy.delivery,
      receptionSlot: blockLabel(S.weekly[1].reception[0]), deliverySlot: blockLabel(S.weekly[1].delivery[0]),
      receptionPoint: MEETING_POINTS[seq % 2], deliveryPoint: MEETING_POINTS[Math.floor(seq / 2) % 2],
      ...t, status, statusHistory: history, ...(note ? { statusNote: note } : {}), paid, stampsCredited: status === 'entregado',
    };
  };

  const [c1, c2, c3, c4] = customers;
  const today = toKey(now);
  const todayOpen = isOpenDate(S, today);
  const t0 = todayOpen ? today : openDay(1);
  const t1 = openDay(2);
  const t2 = openDay(3);
  const t3 = openDay(5);

  const orders: Order[] = [
    mk(c1, t0, [
      { service: 'estandar', extras: ['blanqueamiento'], note: 'Air Force 1 blancas' },
      { service: 'malla', extras: [], note: 'Nike Pegasus' },
    ], ['agendado', 'avanzando', 'limpiando'], true),
    mk(c3, t0, [{ service: 'especializada', extras: ['repelente'], note: 'Timberland gamuza' }], ['agendado', 'avanzando', 'limpiando', 'atrasado'], false, 'Se atrasa 1 día por secado lento'),
    mk(c4, t1, [
      { service: 'estandar', extras: [], note: 'Vans Old Skool' },
      { service: 'estandar', extras: ['barro'], note: 'Converse Chuck 70' },
      { service: 'malla', extras: ['pegado'], note: 'Adidas Ultraboost' },
    ], ['agendado', 'avanzando']),
    // día completo (5/5)
    mk(c2, t2, [
      { service: 'estandar', extras: [], note: 'Jordan 1 Mid' },
      { service: 'estandar', extras: [], note: 'New Balance 550' },
    ], ['agendado']),
    mk(c1, t2, [
      { service: 'malla', extras: ['barro'], note: 'Salomon XT-6' },
      { service: 'especializada', extras: [], note: 'Samba gamuza' },
      { service: 'estandar', extras: ['blanqueamiento', 'repelente'], note: 'Reebok Club C' },
    ], ['agendado']),
    mk(c3, t3, [{ service: 'estandar', extras: [], note: 'Puma Suede' }], ['agendado']),
  ];

  return { version: 1, orders, customers, settings: DEFAULT_SETTINGS, orderSeq: { [year]: seq }, results: SEED_RESULTS, expenses: [] };
}
