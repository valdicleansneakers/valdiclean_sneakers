import type { ExtraId, ServiceId } from '../types';

export const SERVICES: Record<ServiceId, { name: string; price: number; short: string; detail: string }> = {
  estandar: {
    name: 'Limpieza Estándar',
    price: 10000,
    short: 'Cuero, sintético y lona',
    detail: 'Suela, exterior, interior con lavado profundo de plantilla, sanitizado y desodorización, cordones y productos específicos.',
  },
  malla: {
    name: 'Limpieza Malla / Tela',
    price: 11000,
    short: 'Running, knit y mallas',
    detail: 'Todo lo de la Estándar + remojo intensivo y secado lento para mallas.',
  },
  especializada: {
    name: 'Limpieza Especializada',
    price: 12000,
    short: 'Gamuza y Nobuck',
    detail: 'Todo lo anterior + tratamiento experto para Gamuza o Nobuck.',
  },
};

export const EXTRAS: Record<ExtraId, { name: string; price: number; detail: string }> = {
  barro: { name: 'Suciedad Extrema / Barro', price: 2000, detail: 'Recargo por calzado con barro pesado.' },
  pegado: { name: 'Pegado', price: 2000, detail: 'Re-pegado de suela o partes despegadas.' },
  blanqueamiento: { name: 'Blanqueamiento de Suela', price: 2500, detail: 'Tratamiento de oxidación / manchas profundas.' },
  repelente: { name: 'Aplicación de Repelente', price: 3000, detail: 'Protección contra agua y manchas.' },
};

export const MATERIALS: Record<import('../types').Material, string> = {
  cuero: 'Cuero',
  malla: 'Malla / Tela',
  gamuza: 'Gamuza / Nobuck',
  lona: 'Lona',
  sintetico: 'Sintético',
};

export const SERVICE_IDS = Object.keys(SERVICES) as ServiceId[];
export const EXTRA_IDS = Object.keys(EXTRAS) as ExtraId[];

/* ---------- Club Valdiclean ---------- */
/** Pedidos completados (sellos) necesarios: al 5º pedido se entrega 1 limpieza gratis */
export const STAMPS_FOR_FREE = 4;
export const FREE_ORDER_NUMBER = STAMPS_FOR_FREE + 1; // 5
export const LOYALTY_LABEL = 'Fidelidad (5º pedido gratis)';
export const LOYALTY_RULE = 'Por cada 4 pedidos completados, en tu 5° pedido te regalamos la limpieza de 1 par en cualquier tipo de zapatilla. Los pedidos se suman al entregar.';

/** Puntos de encuentro para recepción (T-1) y entrega (T+1) */
export const MEETING_POINTS = ['Centro (Plaza de la República)', 'Avenida Ingeniero Raúl Sáez Sáez 1994'] as const;
/** Para pedidos antiguos sin punto guardado */
/** Aviso de demora que ve el cliente (la fecha elegida es el día de recepción) */
export const DELAY_NOTICE = 'Tiempo estimado: 2 a 3 días después de la recepción. Te avisaremos por WhatsApp el estado de tu pedido y también puedes revisar el avance en «Sigue tu pedido».';
export const pointLabel = (p?: string) => p || 'Por confirmar';
/** Versión corta para chips: "Centro" / "Av. Raúl Sáez 1994" */
export const shortPoint = (p?: string) =>
  !p ? 'Por confirmar' : p.startsWith('Centro') ? 'Centro' : p.startsWith('Avenida') ? 'Av. Raúl Sáez 1994' : p;

/* ---------- Pack 3+ pares ---------- */
/** Mínimo de pares para el descuento por volumen (3, 4, 5 o más) */
export const PACK_MIN_PAIRS = 3;
/** 15% de descuento */
export const PACK_RATE = 0.15;
export const PACK_LABEL = 'Pack 3+ pares (-15%)';
/** Regla de convivencia con la fidelidad (se muestra al cliente) */
export const PACK_RULE = 'Primero se descuenta tu limpieza gratis del 5º pedido y luego el 15% del pack se calcula sobre el resto.';
