// Genera el isotipo y TODOS los íconos de marca a partir de public/logo-valdiclean.png
// Uso: node scripts/generate-icons.mjs        (o: npm run icons:brand)
//
// 1) public/logo-isotipo.png  → sólo la zapatilla + salpicaduras (sin el texto del logo),
//    para que en tamaños chicos (header, PWA, PDF, panel) no queden mini-textos ilegibles.
//    - Si existe scripts/isotipo-src.png, se usa esa imagen tal cual (recomendado si tienes el isotipo oficial).
//    - Si no, se recorta la parte superior del logo (ISOTIPO_CROP_TOP) y se quitan los bordes blancos.
// 2) public/icon-192.png, public/icon-512.png, public/icon-maskable-512.png y public/apple-touch-icon.png (180), desde el isotipo.
// 3) assets/*        → fuentes para `npx @capacitor/assets generate` (Android). El splash usa el logo completo.
import sharp from 'sharp';
import { existsSync, mkdirSync, rmSync } from 'node:fs';

const LOGO = 'public/logo-valdiclean.png';
const ISO_SRC = 'scripts/isotipo-src.png';
const ISO_OUT = 'public/logo-isotipo.png';
/** Fracción superior del logo que contiene la zapatilla (el texto va debajo). Ajusta si tu logo es distinto. */
const ISOTIPO_CROP_TOP = Number(process.env.ISOTIPO_CROP_TOP ?? 0.68);

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
const NAVY = { r: 13, g: 59, b: 102, alpha: 1 };
// íconos antiguos (carpeta public/icons de versiones anteriores)
rmSync('public/icons', { recursive: true, force: true });
mkdirSync('assets', { recursive: true });

/* ---------- 1) Isotipo ---------- */
async function buildIsotipo() {
  let img;
  if (existsSync(ISO_SRC)) {
    img = sharp(ISO_SRC);
  } else {
    const meta = await sharp(LOGO).metadata();
    const h = Math.round(meta.height * ISOTIPO_CROP_TOP);
    img = sharp(await sharp(LOGO).extract({ left: 0, top: 0, width: meta.width, height: h }).toBuffer());
  }
  // quita márgenes blancos/transparentes para centrar bien el dibujo
  const trimmed = await img.flatten({ background: WHITE }).trim({ background: '#FFFFFF', threshold: 18 }).toBuffer();
  // lienzo cuadrado con aire alrededor; object-contain: nunca se recorta la zapatilla
  const S = 1024, inner = Math.round(S * 0.86);
  const fitted = await sharp(trimmed).resize(inner, inner, { fit: 'contain', background: WHITE }).toBuffer();
  await sharp({ create: { width: S, height: S, channels: 4, background: WHITE } })
    .composite([{ input: fitted, gravity: 'center' }]).png().toFile(ISO_OUT);
}
await buildIsotipo();

/* ---------- 2) Íconos cuadrados desde el isotipo ---------- */
async function square(src, size, out, pad = 0.06, bg = WHITE) {
  const inner = Math.round(size * (1 - pad * 2));
  const logo = await sharp(src).resize(inner, inner, { fit: 'contain', background: bg }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: logo, gravity: 'center' }]).png().toFile(out);
}

await square(ISO_OUT, 192, 'public/icon-192.png', 0.04);
await square(ISO_OUT, 512, 'public/icon-512.png', 0.04);
await square(ISO_OUT, 512, 'public/icon-maskable-512.png', 0.16); // zona segura (círculo 80%) para Android
await square(ISO_OUT, 180, 'public/apple-touch-icon.png', 0.06);  // iOS redondea las esquinas solo

/* ---------- 3) Android (Capacitor) ---------- */
await square(ISO_OUT, 1024, 'assets/icon-only.png', 0.08);
await square(ISO_OUT, 1024, 'assets/icon-foreground.png', 0.22); // ícono adaptativo: el sistema recorta bordes
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: WHITE } }).png().toFile('assets/icon-background.png');
// Splash: fondo azul marino con el LOGO COMPLETO (aquí el texto sí se lee) en una tarjeta blanca redondeada
const card = await sharp(LOGO).resize(900, 900, { fit: 'contain', background: WHITE }).toBuffer();
const mask = Buffer.from('<svg width="900" height="900"><rect width="900" height="900" rx="120" fill="#fff"/></svg>');
const rounded = await sharp(card).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
for (const f of ['assets/splash.png', 'assets/splash-dark.png']) {
  await sharp({ create: { width: 2732, height: 2732, channels: 4, background: NAVY } })
    .composite([{ input: rounded, gravity: 'center' }]).png().toFile(f);
}
console.log(`✔ Isotipo (${existsSync(ISO_SRC) ? ISO_SRC : `recorte superior ${Math.round(ISOTIPO_CROP_TOP * 100)}% del logo`}) → ${ISO_OUT}`);
console.log('✔ Íconos PWA en public/ (icon-192, icon-512, icon-maskable-512, apple-touch-icon) y fuentes Android en assets/');
