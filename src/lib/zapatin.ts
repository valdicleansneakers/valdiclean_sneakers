/**
 * Chat Zapatín · motor de respuestas 100% local (sin IA, sin API, costo $0).
 * Reglas por palabras clave con normalización de tildes/mayúsculas, conectadas a los datos vigentes
 * de la app (precios del catálogo y cupos diarios configurados por el dueño).
 */
import { EXTRAS, LOYALTY_RULE, MEETING_POINTS, PACK_MIN_PAIRS, PACK_RATE, SERVICES } from './catalog';

export const ZAPATIN_WHATSAPP_DEFAULT = '56957316139'; // +56 9 5731 6139
export const ZAPATIN_INSTAGRAM = 'valdiclean_sneakers';

export type ActionKind = 'ask' | 'track' | 'book' | 'whatsapp' | 'instagram';
export interface ZAction { label: string; kind: ActionKind; value?: string }
export interface ZReply { text: string; actions?: ZAction[]; intent: string }
export interface ZContext { dailyCapacity: number }

export const QUICK_CHIPS: ZAction[] = [
  { label: 'Precios y extras', kind: 'ask', value: 'precios y extras' },
  { label: 'Materiales (cuero/malla/gamuza)', kind: 'ask', value: 'materiales' },
  { label: 'Puntos en Valdivia', kind: 'ask', value: 'puntos de entrega' },
  { label: 'Cómo agendar / Seguimiento', kind: 'ask', value: 'como agendar y seguimiento' },
];

export const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ\s-]/g, ' ').replace(/\s+/g, ' ').trim();

const clp = (n: number) => '$' + n.toLocaleString('es-CL').replace(/,/g, '.');
const pares = (n: number) => `${n} ${n === 1 ? 'par' : 'pares'}`;
const contactActions = (): ZAction[] => [
  { label: 'Escribir por WhatsApp', kind: 'whatsapp' },
  { label: 'Instagram @valdiclean_sneakers', kind: 'instagram' },
];

/** Código de orden tipo VC-2026-0054 (también "vc 2026 54" o "VC20260054") */
export function findOrderCode(text: string): string | null {
  const m = text.toUpperCase().match(/\bVC[\s-]?(\d{4})[\s-]?(\d{1,6})\b/);
  return m ? `VC-${m[1]}-${m[2].padStart(4, '0')}` : null;
}

/* ---------- reglas ---------- */
type Rule = { id: string; words: string[]; answer: (ctx: ZContext, t: string) => ZReply };
const S = SERVICES, E = EXTRAS;
const pct = Math.round(PACK_RATE * 100);

const RULES: Rule[] = [
  {
    id: 'precios',
    words: ['precio', 'precios', 'valor', 'valores', 'cuanto', 'cuesta', 'cobran', 'cobras', 'sale', 'tarifa', 'costo', 'lista', 'plata', 'lucas'],
    answer: () => ({
      intent: 'precios',
      text: [
        '¡Va la lista! 👟',
        `• ${S.estandar.name}: ${clp(S.estandar.price)} (cuero, sintético y lona; incluye lavado de plantillas)`,
        `• ${S.malla.name}: ${clp(S.malla.price)} (running, knit y mallas)`,
        `• ${S.especializada.name}: ${clp(S.especializada.price)} (gamuza y nobuck)`,
        `Pack ${PACK_MIN_PAIRS}+ pares: ${pct}% de descuento automático. Y en tu 5° pedido te regalamos 1 par 🎁`,
        '¿Te cuento los extras?',
      ].join('\n'),
      actions: [{ label: 'Ver extras', kind: 'ask', value: 'extras' }, { label: 'Agendar ahora', kind: 'book' }],
    }),
  },
  {
    id: 'extras',
    words: ['extra', 'extras', 'adicional', 'adicionales', 'blanqueamiento', 'blanquear', 'amarilla', 'amarillenta', 'oxidada', 'oxidacion', 'repelente', 'impermeabilizar', 'impermeable', 'pegado', 'pegar', 'despegada', 'despegado', 'barro', 'suciedad', 'extrema'],
    answer: () => ({
      intent: 'extras',
      text: ['Extras por par (se suman al servicio):', ...Object.values(E).map((x) => `• ${x.name}: +${clp(x.price)}`), 'Los eliges en «Agenda tu limpieza», en cada par.'].join('\n'),
      actions: [{ label: 'Agendar ahora', kind: 'book' }],
    }),
  },
  {
    id: 'materiales',
    words: ['material', 'materiales', 'cuero', 'sintetico', 'sinteticas', 'lona', 'malla', 'mallas', 'tela', 'knit', 'running', 'gamuza', 'nobuck', 'ante', 'suede', 'canvas'],
    answer: (_c, t) => {
      const has = (...w: string[]) => w.some((x) => t.includes(x));
      const lines: string[] = [];
      if (has('gamuza', 'nobuck', 'ante', 'suede')) lines.push(`Gamuza y nobuck van con la ${S.especializada.name} (${clp(S.especializada.price)}): tratamiento especial, cepillado suave y secado lento para cuidar el pelo del material.`);
      if (has('malla', 'tela', 'knit', 'running')) lines.push(`Malla, tela y knit van con la ${S.malla.name} (${clp(S.malla.price)}): remojo intensivo y secado lento.`);
      if (has('cuero', 'sintetico', 'lona', 'canvas')) lines.push(`Cuero, sintético y lona van con la ${S.estandar.name} (${clp(S.estandar.price)}): suela, exterior, interior, cordones y plantillas.`);
      if (!lines.length) lines.push(
        'Según el material de tus zapatillas:',
        `• Cuero, sintético o lona → ${S.estandar.name} (${clp(S.estandar.price)})`,
        `• Malla, tela o knit → ${S.malla.name} (${clp(S.malla.price)})`,
        `• Gamuza o nobuck → ${S.especializada.name} (${clp(S.especializada.price)})`,
        'Si son mixtas, elige la del material más delicado 😉',
      );
      return { intent: 'materiales', text: lines.join('\n'), actions: [{ label: 'Cuidado y secado', kind: 'ask', value: 'secado' }, { label: 'Agendar ahora', kind: 'book' }] };
    },
  },
  {
    id: 'descuentos',
    words: ['descuento', 'descuentos', 'pack', 'promo', 'promocion', 'oferta', 'ofertas', 'rebaja', '15'],
    answer: () => ({
      intent: 'descuentos',
      text: `Desde ${PACK_MIN_PAIRS} pares en la misma reserva tienes ${pct}% OFF automático sobre el subtotal (servicios + extras). Se ve al tiro en el total 🙌\n${LOYALTY_RULE}`,
      actions: [{ label: 'Agendar ahora', kind: 'book' }],
    }),
  },
  {
    id: 'fidelidad',
    words: ['gratis', 'fidelidad', 'club', 'sello', 'sellos', 'quinto', 'tarjeta', 'puntos acumulados', 'regalo'],
    answer: () => ({ intent: 'fidelidad', text: `Club Valdiclean 🎁\n${LOYALTY_RULE}\nTu tarjeta se crea sola al reservar con tu WhatsApp o Instagram.` }),
  },
  {
    id: 'cupos',
    words: ['cupo', 'cupos', 'capacidad', 'disponibilidad', 'disponible', 'maximo', 'limite', 'cuantos pares', 'hay hora', 'quedan'],
    answer: (c) => ({
      intent: 'cupos',
      text: `Trabajamos con cupos limitados: ${pares(c.dailyCapacity)} por día de limpieza, para cuidar cada zapatilla. En «Fecha y horarios» ves los días y tramos que quedan disponibles.`,
      actions: [{ label: 'Ver fechas', kind: 'book' }],
    }),
  },
  {
    id: 'puntos',
    words: ['donde', 'punto', 'puntos', 'direccion', 'ubicacion', 'ubicados', 'plaza', 'centro', 'raul', 'saez', 'retiro', 'retirar', 'dejar', 'entregar', 'valdivia', 'domicilio', 'local'],
    answer: () => ({
      intent: 'puntos',
      text: `Coordinamos recepción y entrega en Valdivia, en dos puntos:\n📍 ${MEETING_POINTS[0]}\n📍 ${MEETING_POINTS[1]}\nEliges el punto y el tramo horario de recepción al agendar, en «Fecha y horarios».`,
      actions: [{ label: 'Agendar ahora', kind: 'book' }],
    }),
  },
  {
    id: 'plazos',
    words: ['demora', 'demoran', 'tarda', 'tardan', 'plazo', 'cuando esta', 'cuantos dias', 'dias', 'rapido', 'listas', 'listo'],
    answer: () => ({
      intent: 'plazos',
      text: 'La fecha que eliges al agendar es el día en que nos entregas tus zapatillas. El tiempo estimado es de 2 a 3 días después de la recepción: te avisamos por WhatsApp el estado de tu pedido y también puedes revisar el avance en «Sigue tu pedido». Si el secado se alarga (por ejemplo con gamuza y mucha humedad), te avisamos.',
    }),
  },
  {
    id: 'cuidado',
    words: ['secado', 'secar', 'seca', 'secan', 'lluvia', 'llueve', 'mojada', 'mojadas', 'mojado', 'humedad', 'agua', 'cuidar', 'cuidado', 'cuidados', 'mantener', 'mantencion', 'olor'],
    answer: () => ({
      intent: 'cuidado',
      text: [
        'Secamos siempre a temperatura ambiente, sin calor directo 🌬️',
        '• Gamuza y nobuck: suelen necesitar entre 24 y 48 horas de secado.',
        '• Malla y tela: secado lento, similar.',
        'Con lluvia o mucha humedad en Valdivia el secado puede tomar un poco más; si cambia tu entrega te avisamos para coordinar.',
        'Tip: el repelente (+$3.000) ayuda a que el agua y las manchas no penetren.',
      ].join('\n'),
      actions: [{ label: 'Hablar por WhatsApp', kind: 'whatsapp' }],
    }),
  },
  {
    id: 'agendar',
    words: ['agendar', 'agendo', 'agenda', 'reservar', 'reserva', 'reservo', 'hora', 'horario', 'horarios', 'tramo', 'como funciona', 'pasos', 'pedir'],
    answer: (c) => ({
      intent: 'agendar',
      text: [
        'Agendar es rapidito:',
        '1. Elige el material y suma pares en «Agenda tu limpieza».',
        `2. Elige el día de recepción, el tramo y el punto en «Fecha y horarios». Hay ${pares(c.dailyCapacity)} por día.`,
        '3. Completa tus datos y confirma: te queda el comprobante PDF con código QR.',
        '4. Pagas al retirar, por transferencia o efectivo.',
        'Después sigues tu pedido en vivo con tu código VC-…',
      ].join('\n'),
      actions: [{ label: 'Agendar ahora', kind: 'book' }, { label: 'Sigue tu pedido', kind: 'track' }],
    }),
  },
  {
    id: 'seguimiento',
    words: ['seguimiento', 'seguir', 'estado', 'pedido', 'orden', 'codigo', 'qr', 'comprobante', 'rastrear', 'como va', 'mis zapatillas', 'donde esta', 'donde estan'],
    answer: () => ({
      intent: 'seguimiento',
      text: 'En “Sigue tu pedido” ves el estado en vivo con tu código (ej. VC-2026-0054), tu WhatsApp o tu @Instagram. También abre directo escaneando el QR del comprobante PDF.',
      actions: [{ label: 'Ir a Sigue tu pedido', kind: 'track' }],
    }),
  },
  {
    id: 'pago',
    words: ['pago', 'pagar', 'pagos', 'transferencia', 'efectivo', 'tarjeta de credito', 'debito', 'abono', 'abonar', 'cobro'],
    answer: () => ({ intent: 'pago', text: 'Se paga al retirar, por transferencia o efectivo. La web no hace cobros automáticos 🙌 Si quieres dejar un abono, coordínalo por WhatsApp.', actions: contactActions() }),
  },
  {
    id: 'contacto',
    words: ['whatsapp', 'wsp', 'instagram', 'insta', 'contacto', 'contactar', 'telefono', 'numero', 'hablar', 'persona', 'humano', 'dueno'],
    answer: () => ({ intent: 'contacto', text: '¡Claro! Escríbenos directo y te respondemos personalmente:', actions: contactActions() }),
  },
];

const GREET = ['hola', 'holi', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'alo', 'hey', 'wena', 'wenas'];
const THANKS = ['gracias', 'grax', 'thanks', 'vale', 'genial', 'perfecto', 'buena', 'bacan', 'super'];

function score(t: string, words: string[]) {
  const tokens = new Set(t.split(' '));
  let s = 0;
  for (const w of words) {
    if (w.includes(' ') ? t.includes(w) : tokens.has(w) || (w.length >= 7 && [...tokens].some((k) => k.startsWith(w)))) s += w.includes(' ') ? 2 : 1;
  }
  return s;
}

/** Respuesta instantánea a un mensaje del cliente */
export function reply(input: string, ctx: ZContext): ZReply {
  const cap = Math.max(1, Math.floor(ctx.dailyCapacity || 1));
  const c = { dailyCapacity: cap };
  const code = findOrderCode(input);
  if (code) {
    return {
      intent: 'codigo',
      text: `Veo tu código ${code} 👀 Por seguridad no muestro datos del pedido en este chat. Toca el botón y lo ves en vivo en “Sigue tu pedido” (estado, fechas y saldo).`,
      actions: [{ label: `Ver ${code}`, kind: 'track', value: code }],
    };
  }
  const t = normalize(input);
  if (!t) return fallback();
  const ranked = RULES.map((r) => ({ r, s: score(t, r.words) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  // "precios y extras" → ambas respuestas juntas
  if (ranked.length >= 2 && ranked[0].s === ranked[1].s && ['precios', 'extras'].includes(ranked[0].r.id) && ['precios', 'extras'].includes(ranked[1].r.id)) {
    const a = RULES.find((r) => r.id === 'precios')!.answer(c, t), b = RULES.find((r) => r.id === 'extras')!.answer(c, t);
    return { intent: 'precios+extras', text: `${a.text.replace(/\n¿Te cuento los extras\?$/, '')}\n\n${b.text}`, actions: [{ label: 'Agendar ahora', kind: 'book' }] };
  }
  const ids = ranked.map((x) => x.r.id);
  if (ids.includes('agendar') && ids.includes('seguimiento') && ['agendar', 'seguimiento'].includes(ids[0])) {
    const a = RULES.find((r) => r.id === 'agendar')!.answer(c, t);
    return { ...a, intent: 'agendar+seguimiento' };
  }
  if (ranked.length) return ranked[0].r.answer(c, t);
  const tokens = t.split(' ');
  if (GREET.some((g) => (g.includes(' ') ? t.includes(g) : tokens.includes(g)))) {
    return { intent: 'saludo', text: '¡Hola! 👋 Soy Zapatín, el asistente de Valdiclean Sneakers. ¿En qué te ayudo? Elige una opción o escríbeme tu duda.', actions: QUICK_CHIPS };
  }
  if (THANKS.some((g) => tokens.includes(g))) return { intent: 'gracias', text: '¡De nada! 🙌 Cuando quieras, agenda en la misma página. Tus zapatillas quedarán como nuevas 👟✨' };
  return fallback();
}

export function fallback(): ZReply {
  return {
    intent: 'fallback',
    text: 'Uy, esa no me la sé todavía 😅 Puedes elegir una de las opciones de abajo o escribirnos directo y te responde una persona:',
    actions: [...QUICK_CHIPS, ...contactActions()],
  };
}

export const WELCOME: ZReply = {
  intent: 'bienvenida',
  text: '¡Hola! 👋 Soy Zapatín, de Valdiclean Sneakers. Te ayudo al tiro con precios, materiales, puntos en Valdivia y cómo agendar.',
  actions: QUICK_CHIPS,
};
