import type { AppState, ExpenseCategory, ExtraId, ServiceId } from '../types';
import { fromKey, toKey } from './format';

/** Precio fijo de una bolsa */
export const BAG_PRICE = 350;

export const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  bolsas: 'Bolsas',
  cloro: 'Cloro 4 en 1',
  kh7: 'KH7',
  insumos: 'Insumos / Líquidos',
  maquinaria: 'Maquinaria / Equipamiento',
  otro: 'Otro',
};
/** Atajos de monto libre (las bolsas tienen su contador aparte) */
export const FREE_CATEGORIES: ExpenseCategory[] = ['cloro', 'kh7', 'insumos', 'maquinaria', 'otro'];

/** Nombres del desglose por material (según el servicio base) */
export const MATERIAL_LABEL: Record<ServiceId, string> = {
  estandar: 'Cuero sintético / Estándar',
  malla: 'Malla / Tela',
  especializada: 'Nobuck / Gamuza',
};
export const EXTRA_SHORT: Record<ExtraId, string> = {
  barro: 'Suciedad extrema',
  blanqueamiento: 'Blanqueamiento de suela',
  repelente: 'Repelente',
  pegado: 'Pegado',
};

export const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`; // m: 0..11
export const inMonth = (dateKey: string, y: number, m: number) => dateKey.startsWith(monthKey(y, m));
export const monthLabel = (y: number, m: number) => {
  const s = new Date(y, m, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
/** Fecha por defecto para un gasto del mes elegido: hoy si es el mes actual, si no el día 1 */
export const defaultExpenseDate = (y: number, m: number) => {
  const today = new Date();
  return today.getFullYear() === y && today.getMonth() === m ? toKey(today) : toKey(new Date(y, m, 1));
};

/**
 * Resumen del mes.
 * Ingresos: órdenes NO canceladas cuyo día de limpieza (T) cae en el mes (total cobrado al cliente).
 * Pares: los de esas mismas órdenes. Gastos: los registrados con fecha en el mes.
 */
export function monthStats(state: Pick<AppState, 'orders' | 'expenses'>, y: number, m: number) {
  const orders = state.orders.filter((o) => o.status !== 'cancelado' && inMonth(o.cleaningDate, y, m));
  const income = orders.reduce((s, o) => s + o.total, 0);
  const paid = orders.filter((o) => o.paid).reduce((s, o) => s + o.total, 0);
  const byService: Record<ServiceId, number> = { estandar: 0, malla: 0, especializada: 0 };
  const byExtra: Record<ExtraId, number> = { barro: 0, blanqueamiento: 0, repelente: 0, pegado: 0 };
  let pairs = 0;
  for (const o of orders) for (const p of o.pairs) {
    pairs++;
    byService[p.service] = (byService[p.service] ?? 0) + 1;
    for (const e of p.extras) byExtra[e] = (byExtra[e] ?? 0) + 1;
  }
  const expenses = (state.expenses ?? []).filter((e) => inMonth(e.date, y, m))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const spent = expenses.reduce((s, e) => s + e.amount, 0);
  const byCategory = expenses.reduce((acc, e) => ({ ...acc, [e.category]: (acc[e.category] ?? 0) + e.amount }), {} as Partial<Record<ExpenseCategory, number>>);
  const bags = expenses.filter((e) => e.category === 'bolsas').reduce((s, e) => s + (e.qty ?? Math.round(e.amount / BAG_PRICE)), 0);
  return {
    orders: orders.length, delivered: orders.filter((o) => o.status === 'entregado').length,
    income, paid, pending: income - paid, pairs, byService, byExtra,
    expenses, spent, byCategory, bags, net: income - spent,
  };
}

/** Mes anterior / siguiente */
export const shiftMonth = (y: number, m: number, d: number) => {
  const dt = new Date(y, m + d, 1);
  return { y: dt.getFullYear(), m: dt.getMonth() };
};
export const isFutureMonth = (y: number, m: number) => fromKey(monthKey(y, m) + '-01') > new Date();
