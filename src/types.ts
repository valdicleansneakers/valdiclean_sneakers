export type ServiceId = 'estandar' | 'malla' | 'especializada';
export type ExtraId = 'barro' | 'pegado' | 'blanqueamiento' | 'repelente';

/**
 * Estados del pedido (seguimiento en vivo).
 * agendado = Agendado / Pendiente de recepción · atrasado = alerta con nota para el cliente
 */
export type OrderStatus = 'agendado' | 'atrasado' | 'avanzando' | 'limpiando' | 'listo' | 'entregado' | 'cancelado';

/** Un cambio de estado con fecha y hora exacta */
export interface StatusEntry {
  status: OrderStatus;
  at: string; // ISO
  note?: string; // nota visible para el cliente
}

/** Bloque horario (HH:MM) con tope opcional */
export interface TimeBlock {
  id: string;
  start: string; // "17:00"
  end: string; // "20:00"
  /** tope opcional de pares u órdenes en este bloque (según settings.blockCapacityUnit) */
  capacity?: number;
}

/** Horario de un día de la semana */
export interface DaySchedule {
  open: boolean;
  reception: TimeBlock[]; // bloques para recibir (cuando este día es T-1)
  delivery: TimeBlock[]; // bloques para entregar (cuando este día es T+1)
  defaultPoint: string; // punto sugerido ese día
}

/** Excepción para una fecha exacta (pisa la grilla semanal sólo ese día) */
export interface DateOverride {
  closed: boolean; // día libre / bloqueo total
  reception?: TimeBlock[]; // franja especial (si no viene, se usa la de la semana)
  delivery?: TimeBlock[];
  note?: string;
}

export interface CartPair {
  id: string;
  service: ServiceId;
  extras: ExtraId[];
  note: string;
}

export interface OrderPair extends CartPair {
  basePrice: number;
  extrasPrice: number;
  price: number;
  /** true si a este par se le aplicó la limpieza gratis del 5º pedido */
  freeApplied: boolean;
}

export interface Order {
  id: string; // VC-2026-0042
  createdAt: string; // ISO
  customerId: string;
  customerName: string;
  phone: string; // '' si el cliente sólo dejó Instagram
  /** "@usuario" de Instagram del cliente ('' si no lo indicó) */
  instagram: string;
  receptionDate: string; // YYYY-MM-DD (Día T-1)
  cleaningDate: string; // Día T
  deliveryDate: string; // Día T+1
  receptionSlot: string;
  deliverySlot: string;
  /** punto de encuentro para recepción (T-1) y entrega (T+1) */
  receptionPoint: string;
  deliveryPoint: string;
  pairs: OrderPair[];
  subtotal: number;
  /** Fidelidad (5º pedido gratis) */
  discount: number;
  /** descuento pack 3+ pares (15%) */
  packDiscount: number;
  total: number;
  status: OrderStatus;
  /** historial con fecha/hora de cada cambio de estado */
  statusHistory: StatusEntry[];
  /** última nota para el cliente (ej. "Se atrasa 1 día por secado lento") */
  statusNote?: string;
  /** aviso para el dueño cuando cambió un horario después de reservar */
  scheduleReview?: string;
  paid: boolean;
  /** abono en CLP (pago parcial). Si paid=true se considera pagado el total */
  paidAmount?: number;
  /** hora exacta acordada con el cliente (HH:MM) para su próxima cita */
  agreedTime?: string;
  /** cita a la que corresponde la hora acordada */
  agreedFor?: 'recepcion' | 'entrega';
  notes?: string;
  /** sellos ya acreditados al marcar "Entregado" (evita duplicar) */
  stampsCredited: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string; // normalizado: 569XXXXXXXX ('' si se vinculó sólo por Instagram)
  /** "@usuario" de Instagram ('' si no lo indicó) */
  instagram: string;
  stamps: number; // 0..4 pedidos completados hacia el 5º pedido gratis
  freeCredits: number; // limpiezas gratis disponibles
  /** pedidos completados en total (histórico) */
  totalCleanings: number;
  /** historial de canjes de la limpieza gratis del 5º pedido */
  redemptions: { date: string; orderId?: string }[];
  createdAt: string;
}

export interface Settings {
  adminPin: string;
  dailyCapacity: number;
  /** grilla semanal: índice = día de la semana (0 = domingo … 6 = sábado) */
  weekly: DaySchedule[];
  /** excepciones por fecha 'YYYY-MM-DD' */
  overrides: Record<string, DateOverride>;
  /** unidad del tope por bloque horario */
  blockCapacityUnit: 'pares' | 'ordenes';
  /** URL pública de la app (para links de seguimiento en PDF/WhatsApp), ej. https://valdiclean.cl */
  publicUrl: string;
  businessWhatsapp: string; // número del negocio
  businessInstagram: string; // usuario del negocio, sin @ (ej. valdiclean_sneakers)
  loyaltyCoversExtras: boolean;
}

export type Material = 'cuero' | 'malla' | 'gamuza' | 'lona' | 'sintetico';

/** Caso "Antes y Después" para la sección Últimos resultados */
export interface ResultCase {
  id: string;
  title: string; // ej. "Air Force 1 blancas"
  material: Material;
  service: ServiceId; // servicio que se pre-carga
  extras: ExtraId[];
  before: string; // URL relativa (./resultados/...) o data URL subida desde el panel
  after: string;
  visible: boolean;
  /** encuadre de las fotos (CSS object-position), ej. "50% 45%". Por defecto DEFAULT_FOCUS */
  focusBefore?: string;
  focusAfter?: string;
}

export interface AppState {
  version: 1;
  orders: Order[];
  customers: Customer[];
  settings: Settings;
  orderSeq: Record<string, number>; // por año
  results: ResultCase[];
  /** gastos del negocio (Panel → Resumen) */
  expenses: Expense[];
  /** Sólo en modo Supabase público: uso de cupos calculado en el servidor (no se guarda) */
  remoteUsage?: RemoteUsage;
}

export type ExpenseCategory = 'bolsas' | 'cloro' | 'kh7' | 'insumos' | 'maquinaria' | 'otro';

/** Gasto del negocio (CLP) */
export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  amount: number; // total en CLP
  qty?: number; // bolsas: cantidad (amount = 350 × qty)
  note?: string;
  createdAt: string;
}

export interface RemoteUsage {
  days: Record<string, number>; // pares por día de limpieza
  blocks: Record<string, { pares: number; ordenes: number }>; // clave "YYYY-MM-DD|reception|17:00 – 20:00"
}
