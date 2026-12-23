import type { Order } from '../types';
/** Nombre del archivo del comprobante */
export const receiptFileName = (order: Pick<Order, 'id'>) => `Comprobante-${order.id}.pdf`;
