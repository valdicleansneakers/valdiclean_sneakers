/** $10.000 — formato CLP manual (no depende de los datos de idioma del navegador/WebView) */
export const formatCLP = (n: number) => {
  const v = Math.round(n);
  return (v < 0 ? '-' : '') + '$' + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

export const pad = (n: number, l = 2) => String(n).padStart(l, '0');

/** Fecha local -> 'YYYY-MM-DD' */
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};
export const todayKey = () => toKey(new Date());

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Lunes 22 de diciembre" */
export const formatLong = (k: string) =>
  cap(fromKey(k).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }));
/** "lun 22 dic" */
export const formatShort = (k: string) =>
  fromKey(k).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
export const monthTitle = (d: Date) => cap(d.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }));

/** Normaliza teléfonos chilenos a 569XXXXXXXX */
export function normalizePhone(raw: string): string {
  let d = raw.replace(/\D/g, ''); // sólo dígitos: acepta "9 1234 5678", "+56 9 1234-5678", etc.
  if (d.startsWith('56')) d = d.slice(2);
  if (d.length === 8) d = '9' + d;
  return d ? '56' + d : '';
}
export const isValidPhone = (raw: string) => /^569\d{8}$/.test(normalizePhone(raw));
/** +56 9 1234 5678 */
export function formatPhone(p: string) {
  const n = normalizePhone(p);
  if (n.length !== 11) return p;
  return `+56 ${n[2]} ${n.slice(3, 7)} ${n.slice(7)}`;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/* ---------- Instagram ---------- */
/**
 * Normaliza un usuario de Instagram a "@usuario" (minúsculas, sin espacios).
 * Acepta "@Usuario", "usuario", " @ usuario " o un enlace instagram.com/usuario.
 * Devuelve '' si queda vacío.
 */
export function normalizeInstagram(raw: string): string {
  let s = (raw || '').trim().toLowerCase();
  s = s.replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/[/?#].*$/, '');
  s = s.replace(/\s+/g, '').replace(/^@+/, '');
  return s ? '@' + s : '';
}
/** Usuario válido: 1–30 caracteres entre letras, números, punto y guion bajo */
export const isValidInstagram = (raw: string) => /^@[a-z0-9._]{1,30}$/.test(normalizeInstagram(raw));
/** Enlace al perfil (sin @) */
export const instagramProfileUrl = (ig: string) => `https://www.instagram.com/${normalizeInstagram(ig).slice(1)}/`;
/** Enlace directo a mensajes (abre el chat en la app de Instagram) */
export const instagramDmUrl = (ig: string) => `https://ig.me/m/${normalizeInstagram(ig).slice(1)}`;
