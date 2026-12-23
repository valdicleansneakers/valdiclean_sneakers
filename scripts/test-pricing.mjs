// Verifica calculateOrderPricing. Uso: npm run test:pricing
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'vc-pricing-'));
const out = join(dir, 'pricing.mjs');
await build({ entryPoints: ['src/lib/pricing.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
const { calculateOrderPricing } = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });

const pair = (service, extras = []) => ({ id: Math.random().toString(36).slice(2), service, extras, note: '' });
const S = { loyaltyCoversExtras: false };
const SX = { loyaltyCoversExtras: true };
const clp = (n) => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const cases = [
  {
    name: '2 pares (sin pack)',
    cart: [pair('estandar', ['blanqueamiento']), pair('malla')], redeem: false, s: S,
    expect: { subtotalBruto: 23500, descuentoFidelidad: 0, descuentoPack15: 0, totalFinal: 23500 },
  },
  {
    name: '3 pares (pack 15%)',
    cart: [pair('estandar'), pair('malla'), pair('especializada')], redeem: false, s: S,
    expect: { subtotalBruto: 33000, descuentoFidelidad: 0, descuentoPack15: 4950, totalFinal: 28050 },
  },
  {
    name: '5 pares (pack 15%)',
    cart: [pair('estandar', ['barro']), pair('estandar'), pair('malla', ['pegado']), pair('especializada', ['repelente']), pair('estandar', ['blanqueamiento'])], redeem: false, s: S,
    // 12.000 + 10.000 + 13.000 + 15.000 + 12.500 = 62.500 → 15% = 9.375 → 53.125
    expect: { subtotalBruto: 62500, descuentoFidelidad: 0, descuentoPack15: 9375, totalFinal: 53125 },
  },
  {
    name: 'Canje 5º pedido + 3 pares (fidelidad primero, luego 15%)',
    cart: [pair('especializada', ['repelente']), pair('estandar', ['blanqueamiento']), pair('malla')], redeem: true, s: S,
    // 15.000 + 12.500 + 11.000 = 38.500 − 10.000 (base menor) = 28.500 → 15% = 4.275 → 24.225
    expect: { subtotalBruto: 38500, descuentoFidelidad: 10000, descuentoPack15: 4275, totalFinal: 24225 },
  },
  {
    name: 'Canje 5º pedido incluyendo extras (dueño lo activa) + 3 pares',
    cart: [pair('especializada', ['repelente']), pair('estandar', ['blanqueamiento']), pair('malla')], redeem: true, s: SX,
    // 38.500 − 12.500 (par Estándar completo) = 26.000 → 15% = 3.900 → 22.100
    expect: { subtotalBruto: 38500, descuentoFidelidad: 12500, descuentoPack15: 3900, totalFinal: 22100 },
  },
  {
    name: 'Canje 5º pedido con 1 par (total nunca negativo)',
    cart: [pair('estandar', ['barro'])], redeem: true, s: S,
    expect: { subtotalBruto: 12000, descuentoFidelidad: 10000, descuentoPack15: 0, totalFinal: 2000 },
  },
  {
    name: 'Canje con extras cubiertos y 1 par → $0',
    cart: [pair('malla', ['barro'])], redeem: true, s: SX,
    expect: { subtotalBruto: 13000, descuentoFidelidad: 13000, descuentoPack15: 0, totalFinal: 0 },
  },
];

let fail = 0;
for (const c of cases) {
  const r = calculateOrderPricing(c.cart, c.redeem, c.s);
  const bad = Object.entries(c.expect).filter(([k, v]) => r[k] !== v);
  if (bad.length) fail++;
  console.log(`${bad.length ? '✗' : '✓'} ${c.name}`);
  console.log(`   Subtotal ${clp(r.subtotalBruto)} · Fidelidad -${clp(r.descuentoFidelidad)} · Pack -${clp(r.descuentoPack15)} · Total ${clp(r.totalFinal)}`);
  for (const [k, v] of bad) console.log(`   ↳ ${k}: esperado ${v}, obtenido ${r[k]}`);
}
console.log(fail ? `\n${fail} caso(s) fallaron` : `\nTodos los casos OK (${cases.length})`);
process.exit(fail ? 1 : 0);
