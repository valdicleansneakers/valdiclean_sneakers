// Prueba la lógica de horarios y estados (src/lib/schedule.ts, src/lib/status.ts). Uso: npm run test:schedule
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'vc-sched-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from '${process.cwd()}/src/lib/schedule.ts'; export * from '${process.cwd()}/src/lib/status.ts'; export * from '${process.cwd()}/src/lib/format.ts';`);
const out = join(dir, 'out.mjs');
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
const L = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });

let fail = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fail++; };
const P = 'Centro (Plaza de la República)';
const weekly = L.defaultWeekly(P);
const settings = { weekly, overrides: {}, dailyCapacity: 5, blockCapacityUnit: 'pares', publicUrl: 'https://valdiclean.cl' };
const order = (o) => ({ id: 'VC-2027-0001', status: 'agendado', statusHistory: [], createdAt: '2027-01-01T12:00:00Z', pairs: [{}, {}], customerName: 'Ana Pérez',
  receptionDate: '2027-01-04', cleaningDate: '2027-01-05', deliveryDate: '2027-01-06', receptionSlot: '17:00 – 20:00', deliverySlot: '17:00 – 20:00',
  receptionPoint: P, deliveryPoint: P, ...o });
const state = (orders = [], s = settings) => ({ settings: s, orders });

// grilla base
ok(weekly[0].open === false && weekly[1].open && L.blockLabel(weekly[1].reception[0]) === '17:00 – 20:00', 'semana base: domingo cerrado, días hábiles 17:00–20:00');
// ciclo salta el domingo: T lunes 2027-01-04 → T-1 sábado 02, T+1 martes 05
let cy = L.cycleFor(settings, '2027-01-04');
ok(cy.reception === '2027-01-02' && cy.delivery === '2027-01-05', `T lunes → recepción sábado (${cy.reception}), entrega martes (${cy.delivery})`);
// excepción día libre el martes 05 → T lunes entrega miércoles 06
const s2 = { ...settings, overrides: { '2027-01-05': { closed: true, note: 'Turno' } } };
cy = L.cycleFor(s2, '2027-01-04');
ok(cy.delivery === '2027-01-06' && !L.isOpenDate(s2, '2027-01-05'), 'día libre (excepción) se salta en el ciclo');
// franja especial abre un domingo
const s3 = { ...settings, overrides: { '2027-01-03': { closed: false, reception: [L.newBlock('10:00', '12:00')] } } };
const d3 = L.effectiveDay(s3, '2027-01-03');
ok(d3.open && L.blockLabel(d3.reception[0]) === '10:00 – 12:00' && d3.delivery.length === 0, 'franja especial abre un domingo sólo con recepción 10:00–12:00');
// tope por bloque: 3 pares máx en la recepción del 04-ene; ya hay 2 pares → 1 par cabe, 2 no
const capped = { ...settings, overrides: { '2027-01-04': { closed: false, reception: [L.newBlock('17:00', '20:00', 3)] } } };
const st = state([order({})], capped);
const b1 = L.blocksFor(st, '2027-01-04', 'reception', 1)[0], b2 = L.blocksFor(st, '2027-01-04', 'reception', 2)[0];
ok(b1.free === 1 && b1.fits && !b2.fits, `tope 3 pares: quedan ${b1.free}; 1 par cabe, 2 no`);
ok(L.dayAvailability(st, '2027-01-05', 2) === 'noslots', 'día sin bloque de recepción con espacio → "noslots"');
// semana de internado → la orden con 17:00–20:00 queda para revisar
const intern = { ...settings, weekly: weekly.map((d) => (d.open ? { ...d, reception: [L.newBlock(...L.INTERNADO_BLOCK)], delivery: [L.newBlock(...L.INTERNADO_BLOCK)] } : d)) };
const issue = L.scheduleIssue(intern, order({}));
ok(/Revisar horario con cliente/.test(issue) && /17:00 – 20:00/.test(issue), `cambio de horario marca la orden: "${issue.slice(0, 70)}…"`);
ok(L.scheduleIssue(settings, order({})) === '', 'orden que calza con el horario no se marca');
ok(/día cerrado/.test(L.scheduleIssue({ ...settings, overrides: { '2027-01-04': { closed: true } } }, order({}))), 'día libre sobre una recepción agendada → revisar');
// estados
const late = order({ status: 'atrasado', statusHistory: [{ status: 'agendado', at: 'a' }, { status: 'limpiando', at: 'b' }, { status: 'atrasado', at: 'c', note: 'Se atrasa 1 día por secado lento' }] });
ok(L.progressStage(late) === 'limpiando' && L.lastUpdate(late) === 'c', 'atrasado: la barra queda en la última etapa alcanzada (Limpiando)');
ok(L.STATUS_COLOR.avanzando.bg === '#29B6D6' && L.STATUS_COLOR.limpiando.bg === '#1B6EC2' && L.STATUS_COLOR.listo.bg === '#F5B727', 'colores: Recibido #29B6D6, Limpiando #1B6EC2, Listo #F5B727');
ok(L.trackingUrl(settings, 'VC-2027-0001') === 'https://valdiclean.cl/?orden=VC-2027-0001', 'link de seguimiento con ?orden=');
const msg = L.statusMessage({ ...late, statusNote: 'Se atrasa 1 día por secado lento' }, settings);
ok(/atraso/.test(msg) && /secado lento/.test(msg) && /Sigue tu pedido: https:\/\/valdiclean\.cl\/\?orden=VC-2027-0001/.test(msg), 'mensaje "Atrasado" con nota y link de seguimiento');

const ag = L.statusMessage(order({ status: 'agendado' }), settings);
ok(/^Hola \S+ 👋/.test(ag) && /VC-2027-0001/.test(ag) && /Tramo: 17:00 – 20:00/.test(ag) && /📍/.test(ag) && /hora exacta crees llegar dentro del tramo/.test(ag), 'Agendado: saludo, código, fecha, tramo, punto y pregunta de hora exacta');
const li = L.statusMessage(order({ status: 'listo' }), settings);
ok(/lista para entrega/.test(li) && /hora exacta/.test(li) && /Sigue tu pedido: https:\/\/valdiclean\.cl\/\?orden=/.test(li), 'Listo: entrega con pregunta de hora exacta y link');
ok(/hora exacta/.test(msg) && /La entrega queda para/.test(msg), 'Atrasado: nueva entrega y pregunta de hora exacta');
ok(!/hora exacta/.test(L.statusMessage(order({ status: 'limpiando' }), settings)), 'Limpiando: sin pregunta de hora (no hay cita)');
ok(L.trackingUrl({ publicUrl: '' }, 'VC-2027-0001') === 'https://valdiclean-sneakers.vercel.app/?orden=VC-2027-0001', 'sin URL configurada (APK/vista previa) usa valdiclean-sneakers.vercel.app');

const conHora = L.statusMessage(order({ status: 'listo', total: 30000, paidAmount: 10000, agreedTime: '18:30', agreedFor: 'entrega' }), settings);
ok(/Hora acordada: 18:30/.test(conHora) && !/hora exacta crees/.test(conHora) && /Te esperamos a esa hora/.test(conHora), 'con hora acordada: la muestra y no vuelve a preguntar');
ok(/Saldo a pagar al retirar: \$20\.000 \(abonaste \$10\.000\)/.test(conHora), 'Listo: saldo por cobrar descontando el abono');
const vieja = L.statusMessage(order({ status: 'listo', agreedTime: '10:00', agreedFor: 'recepcion' }), settings);
ok(!/Hora acordada/.test(vieja) && /hora exacta crees/.test(vieja), 'la hora acordada de la recepción no se repite en la entrega');
ok(!/Saldo a pagar/.test(L.statusMessage(order({ status: 'listo', paid: true }), settings)), 'pagado completo: sin línea de saldo');

// teléfonos chilenos en distintos formatos (regresión: con espacios se rechazaban)
const phones = ['9 8765 4321', '+56 9 8765 4321', '+56 9 8765-4321', '987654321', '56987654321'];
ok(phones.every((p) => L.isValidPhone(p) && L.normalizePhone(p) === '56987654321'), `WhatsApp aceptado en ${phones.length} formatos (con espacios, +56, guion)`);
ok(!L.isValidPhone('1234') && !L.isValidPhone('8 8765 4321 99'), 'números incompletos o largos se rechazan');

console.log(fail ? `\n${fail} prueba(s) fallaron` : '\nTodas las pruebas de horarios y estados OK');
process.exit(fail ? 1 : 0);
