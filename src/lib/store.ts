import { useSyncExternalStore } from 'react';
import type { AppState, CartPair, Customer, Expense, Order, OrderStatus, ResultCase, Settings } from '../types';
import { STAMPS_FOR_FREE } from './catalog';
import { isValidInstagram, isValidPhone, normalizeInstagram, normalizePhone, pad, todayKey, uid } from './format';
import { calculateOrderPricing, pricingToOrderFields } from './pricing';
import { localStorageRepository as repo } from './repository';
import { blocksFor, cycleFor, freeOn, scheduleIssue } from './schedule';
import { buildSeed, DEFAULT_SETTINGS, SEED_RESULTS } from './seed';

/* ---------- migraciones (datos guardados por versiones anteriores) ---------- */
const OLD_STATUS: Record<string, OrderStatus> = { pendiente: 'agendado', recibido: 'avanzando', en_limpieza: 'limpiando' };

export function migrate(raw: AppState): AppState {
  const s = { ...raw };
  const old = (s.settings ?? {}) as Partial<Settings> & { closedWeekdays?: number[] };
  let weekly = Array.isArray(old.weekly) && old.weekly.length === 7 ? old.weekly : DEFAULT_SETTINGS.weekly;
  if (!Array.isArray(old.weekly) && Array.isArray(old.closedWeekdays)) {
    weekly = DEFAULT_SETTINGS.weekly.map((d, i) => (old.closedWeekdays!.includes(i) ? { ...d, open: false, reception: [], delivery: [] } : d));
  }
  const { closedWeekdays: _c, ...rest } = old as Record<string, unknown>;
  void _c;
  s.settings = { ...DEFAULT_SETTINGS, ...(rest as Partial<Settings>), weekly, overrides: old.overrides ?? {} } as Settings;
  delete (s.settings as unknown as Record<string, unknown>).receptionSlots;
  delete (s.settings as unknown as Record<string, unknown>).deliverySlots;
  if (!Array.isArray(s.results)) s.results = SEED_RESULTS;
  s.orders = (s.orders ?? []).map((o) => {
    const status = OLD_STATUS[o.status as string] ?? o.status;
    return {
      ...o, status,
      statusHistory: Array.isArray(o.statusHistory) && o.statusHistory.length ? o.statusHistory : [{ status, at: o.createdAt }],
      receptionPoint: o.receptionPoint ?? '', deliveryPoint: o.deliveryPoint ?? '', packDiscount: o.packDiscount ?? 0, instagram: o.instagram ?? '',
      // pedidos marcados "Pagado" antes de existir los abonos: el abono es el total
      ...(o.paid && o.paidAmount == null ? { paidAmount: o.total } : {}),
    };
  });
  s.customers = (s.customers ?? []).map((c) => {
    // antes: 5 sellos por par; ahora: 4 pedidos => 5º gratis
    let stamps = c.stamps, freeCredits = c.freeCredits;
    while (stamps >= STAMPS_FOR_FREE) { stamps -= STAMPS_FOR_FREE; freeCredits++; }
    return { ...c, stamps, freeCredits, redemptions: c.redemptions ?? [], instagram: c.instagram ?? '' };
  });
  s.orderSeq = s.orderSeq ?? {};
  s.expenses = Array.isArray(s.expenses) ? s.expenses : [];
  delete s.remoteUsage;
  return s;
}

let state: AppState = migrate(repo.load() ?? buildSeed());
repo.save(state);

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
repo.subscribe(() => {
  const s = repo.load();
  if (s) { state = { ...migrate(s), remoteUsage: state.remoteUsage }; emit(); }
});

/* ---------- sincronización (Supabase) ---------- */
type SyncFn = (prev: AppState, next: AppState) => void;
let syncFn: SyncFn | null = null;
/** El módulo remoto se registra aquí para subir cada cambio local */
export function registerSync(fn: SyncFn | null) { syncFn = fn; }
/** Reemplaza el estado con datos que vienen del servidor (no se vuelven a subir) */
export function replaceState(next: AppState) {
  state = next;
  repo.save({ ...state, remoteUsage: undefined });
  emit();
}

function set(next: AppState): boolean {
  const prev = state;
  state = next;
  const ok = repo.save({ ...state, remoteUsage: undefined });
  emit();
  try { syncFn?.(prev, next); } catch { /* la sincronización nunca bloquea la app */ }
  return ok;
}

export const getState = () => state;
export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => sel(state),
  );
}
export const useAppState = () => useStore((s) => s);

/* ---------- Clientes / Club Valdiclean (5º pedido gratis) ---------- */

/**
 * Busca la tarjeta Club Valdiclean por WhatsApp (prioridad) o por @usuario de Instagram.
 * Sólo usa los datos que sean válidos.
 */
export function findCustomer(customers: Customer[], phone: string, instagram: string): Customer | undefined {
  const n = isValidPhone(phone) ? normalizePhone(phone) : '';
  const ig = isValidInstagram(instagram) ? normalizeInstagram(instagram) : '';
  return (n ? customers.find((c) => c.phone === n) : undefined) ?? (ig ? customers.find((c) => c.instagram === ig) : undefined);
}

function upsertCustomer(name: string, phone: string, instagram: string): { customer: Customer; customers: Customer[] } {
  const n = isValidPhone(phone) ? normalizePhone(phone) : '';
  const ig = isValidInstagram(instagram) ? normalizeInstagram(instagram) : '';
  const existing = findCustomer(state.customers, phone, instagram);
  if (existing) {
    // completa los datos que falten (ej. se vinculó por Instagram y ahora deja WhatsApp)
    const customer = { ...existing, name: name.trim() || existing.name, phone: existing.phone || n, instagram: ig || existing.instagram };
    return { customer, customers: state.customers.map((c) => (c.id === customer.id ? customer : c)) };
  }
  const customer: Customer = {
    id: uid(), name: name.trim(), phone: n, instagram: ig, stamps: 0, freeCredits: 0, totalCleanings: 0, redemptions: [], createdAt: new Date().toISOString(),
  };
  return { customer, customers: [...state.customers, customer] };
}

/** Suma 1 pedido completado: al llegar a 4 sellos se libera la limpieza gratis del 5º pedido */
function addCompletedOrder(c: Customer): Customer {
  let stamps = c.stamps + 1;
  let freeCredits = c.freeCredits;
  if (stamps >= STAMPS_FOR_FREE) { stamps = 0; freeCredits++; }
  return { ...c, stamps, freeCredits, totalCleanings: c.totalCleanings + 1 };
}

const mapCustomer = (id: string, fn: (c: Customer) => Customer) =>
  set({ ...state, customers: state.customers.map((c) => (c.id === id ? fn(c) : c)) });

/** Panel: validar un pedido completado (+1 sello) */
export function addCompletedOrderManual(customerId: string) {
  mapCustomer(customerId, addCompletedOrder);
}
/** Panel: deshacer un pedido completado (−1 sello; si estaba en 0 con canje disponible, lo deshace) */
export function removeCompletedOrderManual(customerId: string) {
  mapCustomer(customerId, (c) => {
    if (c.stamps > 0) return { ...c, stamps: c.stamps - 1, totalCleanings: Math.max(0, c.totalCleanings - 1) };
    if (c.freeCredits > 0) return { ...c, freeCredits: c.freeCredits - 1, stamps: STAMPS_FOR_FREE - 1, totalCleanings: Math.max(0, c.totalCleanings - 1) };
    return c;
  });
}
/** Panel: marcar que se canjeó la limpieza gratis del 5º pedido (fuera de la app o en mesón) */
export function markRedeemed(customerId: string, date = todayKey()) {
  mapCustomer(customerId, (c) => (c.freeCredits > 0
    ? { ...c, freeCredits: c.freeCredits - 1, redemptions: [...c.redemptions, { date }] }
    : c));
}
/** Panel: otorgar una limpieza gratis manualmente (cortesía / corrección) */
export function grantFreeCredit(customerId: string) {
  mapCustomer(customerId, (c) => ({ ...c, freeCredits: c.freeCredits + 1 }));
}

/* ---------- Pedidos ---------- */

export interface NewOrderInput {
  name: string;
  phone: string;
  /** @usuario de Instagram (opcional si hay WhatsApp) */
  instagram: string;
  cart: CartPair[];
  cleaningDate: string;
  receptionSlot: string;
  deliverySlot: string;
  receptionPoint: string;
  deliveryPoint: string;
  /** el cliente canjea su limpieza gratis del 5º pedido */
  redeemLoyalty: boolean;
  notes?: string;
}

/**
 * Arma la orden SIN guardarla (misma lógica que createOrder).
 * Sirve para la vista previa y para el enlace de WhatsApp antes de confirmar.
 */
export function previewOrder(input: NewOrderInput): Order {
  const { customer } = upsertCustomer(input.name, input.phone, input.instagram);
  const redeem = input.redeemLoyalty && customer.freeCredits > 0;
  const pricing = calculateOrderPricing(input.cart, redeem, state.settings);
  const cy = cycleFor(state.settings, input.cleaningDate);
  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const seq = (state.orderSeq[year] ?? 0) + 1;
  return {
    id: `VC-${year}-${pad(seq, 4)}`,
    createdAt: now,
    customerId: customer.id, customerName: customer.name, phone: customer.phone, instagram: customer.instagram,
    receptionDate: cy.reception, cleaningDate: cy.cleaning, deliveryDate: cy.delivery,
    receptionSlot: input.receptionSlot, deliverySlot: input.deliverySlot,
    receptionPoint: input.receptionPoint, deliveryPoint: input.deliveryPoint,
    ...pricingToOrderFields(pricing),
    status: 'agendado', statusHistory: [{ status: 'agendado', at: now }], paid: false, notes: input.notes, stampsCredited: false,
  };
}

/** Tarjeta del cliente tal como quedará después de agendar (para el PDF de vista previa) */
export function previewCustomer(input: NewOrderInput, order: Order): Customer {
  const { customer } = upsertCustomer(input.name, input.phone, input.instagram);
  return order.discount > 0 ? { ...customer, freeCredits: customer.freeCredits - 1 } : customer;
}

export function createOrder(input: NewOrderInput): Order {
  // Re-validación de cupos al momento de confirmar (evita sobreventa)
  if (freeOn(state, input.cleaningDate) < input.cart.length) {
    throw new Error('Ese día ya no tiene cupos suficientes. Elige otra fecha.');
  }
  // y del tope por bloque horario (si el dueño lo configuró)
  const cy = cycleFor(state.settings, input.cleaningDate);
  const n = input.cart.length;
  const rec = blocksFor(state, cy.reception, 'reception', n).find((b) => b.label === input.receptionSlot);
  const del = blocksFor(state, cy.delivery, 'delivery', n).find((b) => b.label === input.deliverySlot);
  if (!rec || !rec.fits) throw new Error('Ese horario de recepción ya no está disponible. Elige otro bloque.');
  if (!del || !del.fits) throw new Error('Ese horario de entrega ya no está disponible. Elige otro bloque.');
  const { customer, customers } = upsertCustomer(input.name, input.phone, input.instagram);
  const order = { ...previewOrder(input), customerId: customer.id };
  const redeemed = order.discount > 0;
  const year = new Date().getFullYear();
  const updatedCustomers = customers.map((c) =>
    c.id === customer.id && redeemed
      ? { ...c, freeCredits: c.freeCredits - 1, redemptions: [...c.redemptions, { date: todayKey(), orderId: order.id }] }
      : c,
  );
  set({ ...state, orders: [...state.orders, order], customers: updatedCustomers, orderSeq: { ...state.orderSeq, [year]: (state.orderSeq[year] ?? 0) + 1 } });
  return order;
}

/**
 * Cambia el estado y guarda fecha/hora exacta en statusHistory.
 * `note` = nota visible para el cliente (obligatoria para "Atrasado" desde el panel).
 * Al cambiar de estado sin nota, la nota anterior se limpia para no mostrar algo desactualizado.
 */
export function setOrderStatus(orderId: string, status: OrderStatus, note?: string) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return;
  const cleanNote = (note ?? '').trim();
  const entry = { status, at: new Date().toISOString(), ...(cleanNote ? { note: cleanNote } : {}) };
  let customers = state.customers;
  let stampsCredited = order.stampsCredited;
  // Al entregar: +1 pedido completado. El pedido que canjeó la limpieza gratis (el 5º) cierra el ciclo y no suma sello.
  if (status === 'entregado' && !order.stampsCredited) {
    if (order.discount === 0) customers = customers.map((c) => (c.id === order.customerId ? addCompletedOrder(c) : c));
    stampsCredited = true;
  }
  // Al cancelar: se devuelve el canje si se había usado
  if (status === 'cancelado' && order.status !== 'cancelado' && order.discount > 0) {
    customers = customers.map((c) => (c.id === order.customerId
      ? { ...c, freeCredits: c.freeCredits + 1, redemptions: c.redemptions.filter((r) => r.orderId !== order.id) }
      : c));
  }
  set({
    ...state, customers,
    orders: state.orders.map((o) => (o.id === orderId
      ? { ...o, status, stampsCredited, statusNote: cleanNote || undefined, statusHistory: [...(o.statusHistory ?? []), entry] }
      : o)),
  });
}

/** Edita la nota para el cliente sin cambiar el estado */
export function setOrderNote(orderId: string, note: string) {
  const n = note.trim();
  set({ ...state, orders: state.orders.map((o) => (o.id === orderId ? { ...o, statusNote: n || undefined } : o)) });
}

/** El dueño ya habló con el cliente: quita el aviso de horario */
export function clearScheduleReview(orderId: string) {
  set({ ...state, orders: state.orders.map((o) => (o.id === orderId ? { ...o, scheduleReview: undefined } : o)) });
}

/** Marca (o desmarca) "Revisar horario con cliente" en órdenes activas que ya no calzan con el horario vigente */
function reviewOrders(s: AppState): AppState {
  const today = todayKey();
  return {
    ...s,
    orders: s.orders.map((o) => {
      if (o.status === 'entregado' || o.status === 'cancelado' || o.deliveryDate < today) return o;
      const issue = scheduleIssue(s.settings, o);
      if (issue === (o.scheduleReview ?? '')) return o;
      return { ...o, scheduleReview: issue || undefined };
    }),
  };
}
/** Cuántas órdenes activas están marcadas para revisar */
export const reviewCount = (s: AppState) => s.orders.filter((o) => o.scheduleReview && o.status !== 'cancelado' && o.status !== 'entregado').length;

export function togglePaid(orderId: string) {
  // "Pagado" deja el abono en el total; desmarcarlo vuelve a saldo completo
  set({ ...state, orders: state.orders.map((o) => (o.id === orderId ? { ...o, paid: !o.paid, paidAmount: !o.paid ? o.total : 0 } : o)) });
}

/** Registra cuánto lleva abonado el cliente (CLP). Si cubre el total queda "Pagado". */
export function setPaidAmount(orderId: string, amount: number) {
  set({
    ...state,
    orders: state.orders.map((o) => {
      if (o.id !== orderId) return o;
      const a = Math.min(o.total, Math.max(0, Math.round(amount || 0)));
      return { ...o, paidAmount: a, paid: o.total > 0 && a >= o.total };
    }),
  });
}

/** Hora exacta acordada (HH:MM) para la próxima cita; '' la quita */
export function setAgreedTime(orderId: string, time: string, forMeeting: 'recepcion' | 'entrega') {
  set({
    ...state,
    orders: state.orders.map((o) => {
      if (o.id !== orderId) return o;
      if (!time) { const { agreedTime: _t, agreedFor: _f, ...rest } = o; return rest as Order; }
      return { ...o, agreedTime: time, agreedFor: forMeeting };
    }),
  });
}

/* ---------- Ajustes / datos ---------- */

export function updateSettings(patch: Partial<Settings>) {
  const next = { ...state, settings: { ...state.settings, ...patch } };
  // si cambió el horario, las reservas existentes NO se borran: se marcan "Revisar horario con cliente"
  const scheduleChanged = 'weekly' in patch || 'overrides' in patch;
  set(scheduleChanged ? reviewOrders(next) : next);
}

export function exportJSON(): string {
  return JSON.stringify(state, null, 2);
}
export function importJSON(text: string) {
  const data = JSON.parse(text) as AppState;
  if (!data || !Array.isArray(data.orders) || !Array.isArray(data.customers)) throw new Error('Archivo no válido');
  set(migrate({ ...data, version: 1 }));
}
export function resetDemo() {
  set(buildSeed());
}

/* ---------- Últimos resultados (Antes y Después) ---------- */

/** Devuelve false (y no guarda) si el almacenamiento del dispositivo está lleno */
export function upsertResult(r: ResultCase): boolean {
  const prev = state;
  const exists = state.results.some((x) => x.id === r.id);
  const ok = set({ ...state, results: exists ? state.results.map((x) => (x.id === r.id ? r : x)) : [r, ...state.results] });
  if (!ok) set(prev);
  return ok;
}
export function deleteResult(id: string) {
  set({ ...state, results: state.results.filter((x) => x.id !== id) });
}
export function toggleResultVisible(id: string) {
  set({ ...state, results: state.results.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x)) });
}
export function moveResult(id: string, dir: -1 | 1) {
  const arr = [...state.results];
  const i = arr.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  set({ ...state, results: arr });
}

/* ---------- Tarjetas Club Valdiclean ---------- */

/** Elimina la tarjeta (cliente). Sus pedidos se conservan con el nombre y contacto guardados en cada orden. */
export function deleteCustomer(customerId: string) {
  set({ ...state, customers: state.customers.filter((c) => c.id !== customerId) });
}

/* ---------- Gastos ---------- */

export function addExpense(e: Omit<Expense, 'id' | 'createdAt'>): Expense {
  const exp: Expense = { ...e, amount: Math.max(0, Math.round(e.amount)), id: `g${uid()}`, createdAt: new Date().toISOString() };
  set({ ...state, expenses: [...(state.expenses ?? []), exp] });
  return exp;
}
export function deleteExpense(id: string) {
  set({ ...state, expenses: (state.expenses ?? []).filter((e) => e.id !== id) });
}
