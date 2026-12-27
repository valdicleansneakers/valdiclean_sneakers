import { balanceOf, paidOf } from './payment';
import { jsPDF } from 'jspdf';
import { receiptFileName } from './receipt';
import { STATUS_LABEL, trackingUrl } from './status';
import { getState } from './store';
import QRCode from 'qrcode';
import type { Customer, Order } from '../types';
import { EXTRAS, FREE_ORDER_NUMBER, LOYALTY_LABEL, LOYALTY_RULE, PACK_LABEL, pointLabel, SERVICES, STAMPS_FOR_FREE, DELAY_NOTICE } from './catalog';
import { formatCLP, formatLong, formatPhone } from './format';

const NAVY: [number, number, number] = [13, 59, 102];
const BLUE: [number, number, number] = [27, 110, 194];
const CYAN: [number, number, number] = [41, 182, 214];
const AMBER: [number, number, number] = [245, 183, 39];
const GRAY: [number, number, number] = [100, 116, 139];

/**
 * Carga una imagen y la reduce (máx. `max` px, JPEG sobre blanco) para que el PDF pese poco
 * y se pueda enviar por WhatsApp o Instagram sin problemas.
 */
async function loadImage(url: string, max = 280): Promise<string | null> {
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}

export async function buildReceiptPDF(order: Order, customer?: Customer): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210, M = 15;
  let y = 0;
  const tUrl = trackingUrl(getState().settings, order.id);

  // Encabezado
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 38, 'F');
  const logo = await loadImage('./logo-isotipo.png'); // isotipo sin texto: el nombre va escrito al lado
  if (logo) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(M, 5, 28, 28, 3, 3, 'F');
    doc.addImage(logo, 'JPEG', M + 1, 6, 26, 26);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
  doc.text('Valdiclean Sneakers', M + 34, 17);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text('Limpieza Profesional · Valdivia · @valdiclean_sneakers', M + 34, 24);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
  doc.text(`Orden ${order.id}`, W - M, 17, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  doc.text(`Emitida: ${new Date(order.createdAt).toLocaleString('es-CL')}`, W - M, 24, { align: 'right' });
  // cliente en el encabezado (nombre + @usuario de Instagram si lo dejó)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
  doc.text(`Cliente: ${order.customerName}${order.instagram ? ` · ${order.instagram}` : ''}`, W - M, 31, { align: 'right', maxWidth: 95 });

  // QR con ID
  try {
    // el QR abre "Sigue tu pedido" (o, si no hay URL pública, contiene el N° de orden)
    const qr = await QRCode.toDataURL(tUrl || order.id, { margin: 1, width: 240, color: { dark: '#0D3B66', light: '#FFFFFF' } });
    doc.addImage(qr, 'PNG', W - M - 30, 44, 30, 30);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...NAVY);
    doc.text(tUrl ? 'Escanea: sigue tu pedido' : 'N° de orden', W - M - 15, 77, { align: 'center' });
  } catch { /* QR opcional */ }

  // Cliente
  y = 48;
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
  doc.text('Cliente', M, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(30, 41, 59);
  doc.text(order.customerName, M, y + 6);
  let cy2 = y + 11;
  if (order.phone) { doc.text(`WhatsApp: ${formatPhone(order.phone)}`, M, cy2); cy2 += 5; }
  if (order.instagram) { doc.text(`Instagram: ${order.instagram}`, M, cy2); }

  // Fechas
  y = 78;
  // la fecha elegida es la de recepción; el tiempo de demora va en un aviso aparte
  const boxes = [
    { t: 'RECEPCIÓN', d: formatLong(order.receptionDate), s: order.receptionSlot, p: pointLabel(order.receptionPoint), c: BLUE },
  ];
  const bw = (W - 2 * M - 4) / 2;
  boxes.forEach((b, i) => {
    const x = M + i * (bw + 4);
    doc.setDrawColor(...b.c); doc.setLineWidth(0.5);
    doc.roundedRect(x, y, bw, 32, 2, 2, 'S');
    doc.setFillColor(...b.c); doc.rect(x, y, 2, 32, 'F');
    doc.setTextColor(...b.c); doc.setFont('helvetica', 'bold'); doc.setFontSize(8);
    doc.text(b.t, x + 5, y + 6);
    doc.setTextColor(30, 41, 59); doc.setFontSize(9.5);
    doc.text(b.d, x + 5, y + 12.5, { maxWidth: bw - 7 });
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...GRAY); doc.setFontSize(8.5);
    doc.text(b.s, x + 5, y + 18);
    if (b.p) {
      doc.setTextColor(30, 41, 59); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
      doc.text('Punto:', x + 5, y + 23.5);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(b.p, bw - 9) as string[], x + 5, y + 27);
    }
  });
  {
    const x = M + bw + 4;
    doc.setDrawColor(...CYAN); doc.setLineWidth(0.5);
    doc.roundedRect(x, y, bw, 32, 2, 2, 'S');
    doc.setFillColor(...CYAN); doc.rect(x, y, 2, 32, 'F');
    doc.setTextColor(...CYAN); doc.setFont('helvetica', 'bold'); doc.setFontSize(8);
    doc.text('TIEMPO ESTIMADO', x + 5, y + 6);
    doc.setTextColor(30, 41, 59); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize(DELAY_NOTICE, bw - 9) as string[], x + 5, y + 12);
  }

  // Tabla
  y = 120;
  const cols = [M, M + 12, M + 78, M + 126, M + 152];
  doc.setFillColor(...NAVY); doc.rect(M, y, W - 2 * M, 8, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
  ['#', 'Servicio base', 'Extras', 'Base', 'Precio par'].forEach((h, i) =>
    doc.text(h, i >= 3 ? (i === 3 ? cols[i] + 20 : W - M - 2) : cols[i] + 2, y + 5.5, { align: i >= 3 ? 'right' : 'left' }),
  );
  y += 8;
  doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 41, 59);
  order.pairs.forEach((p, i) => {
    const extras = p.extras.length ? p.extras.map((e) => `${EXTRAS[e].name} (+${formatCLP(EXTRAS[e].price)})`) : ['—'];
    const svc = [SERVICES[p.service].name, ...(p.note ? [`"${p.note}"`] : []), ...(p.freeApplied ? ['>> GRATIS (5º pedido) - Club Valdiclean'] : [])];
    const extraLines = extras.flatMap((e) => doc.splitTextToSize(e, 46) as string[]);
    const svcLines = svc.flatMap((s) => doc.splitTextToSize(s, 62) as string[]);
    const h = Math.max(extraLines.length, svcLines.length) * 4.6 + 4;
    if (i % 2 === 0) { doc.setFillColor(247, 250, 252); doc.rect(M, y, W - 2 * M, h, 'F'); }
    doc.setFontSize(9);
    doc.text(String(i + 1), cols[0] + 2, y + 5);
    svcLines.forEach((l, k) => {
      if (l.startsWith('>>')) { doc.setTextColor(...AMBER); doc.setFont('helvetica', 'bold'); }
      else if (l.startsWith('"')) { doc.setTextColor(...GRAY); doc.setFont('helvetica', 'italic'); }
      doc.text(l, cols[1] + 2, y + 5 + k * 4.6);
      doc.setTextColor(30, 41, 59); doc.setFont('helvetica', 'normal');
    });
    doc.setFontSize(8.5);
    extraLines.forEach((l, k) => doc.text(l, cols[2] + 2, y + 5 + k * 4.6));
    doc.setFontSize(9);
    doc.text(formatCLP(p.basePrice), cols[3] + 20, y + 5, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatCLP(p.price), W - M - 2, y + 5, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += h;
  });

  // Totales
  y += 4;
  const tx = W - M - 70;
  const row = (label: string, val: string, bold = false, color: [number, number, number] = [30, 41, 59]) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setTextColor(...color); doc.setFontSize(bold ? 12 : 10);
    doc.text(label, tx, y); doc.text(val, W - M - 2, y, { align: 'right' }); y += bold ? 8 : 6;
  };
  row('Subtotal', formatCLP(order.subtotal));
  if (order.discount > 0) row(LOYALTY_LABEL, `-${formatCLP(order.discount)}`, false, [180, 120, 0]);
  if (order.packDiscount > 0) row(PACK_LABEL, `-${formatCLP(order.packDiscount)}`, false, BLUE);
  doc.setDrawColor(...NAVY); doc.line(tx, y - 3, W - M, y - 3); y += 3;
  row('TOTAL A PAGAR', formatCLP(order.total), true, NAVY);
  const abonado = paidOf(order), saldo = balanceOf(order);
  if (order.paid) row('Pago', 'Pagado completo', true, [5, 150, 105]);
  else if (abonado > 0) {
    row('Abonado', `-${formatCLP(abonado)}`, false, [5, 150, 105]);
    row('SALDO POR COBRAR', formatCLP(saldo), true, [180, 100, 0]);
  }

  // Tarjeta de fidelidad
  y += 6;
  doc.setDrawColor(...CYAN); doc.setFillColor(240, 250, 253);
  doc.roundedRect(M, y, W - 2 * M, 30, 3, 3, 'FD');
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
  doc.text('Club Valdiclean · Tarjeta de fidelidad', M + 5, y + 7);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GRAY);
  doc.text(LOYALTY_RULE, M + 5, y + 12, { maxWidth: W - 2 * M - 10 });
  const filled = customer ? (customer.freeCredits > 0 ? STAMPS_FOR_FREE : customer.stamps) : 0;
  for (let i = 0; i <= STAMPS_FOR_FREE; i++) {
    const cx = M + 12 + i * 17, cy = y + 22;
    if (i < STAMPS_FOR_FREE) {
      if (i < filled) { doc.setFillColor(...CYAN); doc.circle(cx, cy, 5, 'F'); }
      else { doc.setDrawColor(...CYAN); doc.circle(cx, cy, 5, 'S'); }
      doc.setTextColor(...(i < filled ? ([255, 255, 255] as [number, number, number]) : CYAN)); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
      doc.text(`${i + 1}º`, cx, cy + 1.2, { align: 'center' });
    } else {
      doc.setFillColor(...AMBER); doc.circle(cx, cy, 6.5, 'F');
      doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(6);
      doc.text('GRATIS', cx, cy, { align: 'center' });
      doc.setFontSize(5); doc.text(`${FREE_ORDER_NUMBER}º pedido`, cx, cy + 2.6, { align: 'center' });
    }
  }
  if (customer) {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...NAVY); doc.setFontSize(9);
    const msg = customer.freeCredits > 0 ? `Canje disponible: tu ${FREE_ORDER_NUMBER}º pedido trae 1 limpieza gratis` : `Llevas ${customer.stamps} de ${STAMPS_FOR_FREE} pedidos`;
    doc.text(msg, W - M - 5, y + 23, { align: 'right' });
  }

  // Pie
  doc.setFontSize(8); doc.setTextColor(...GRAY);
  if (tUrl) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...BLUE);
    doc.text(`Sigue tu pedido: ${tUrl}`, W / 2, 279, { align: 'center' });
    doc.link(W / 2 - 60, 275, 120, 6, { url: tUrl });
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GRAY);
  doc.text(`Estado al emitir: ${STATUS_LABEL[order.status]}`, W / 2, 283.5, { align: 'center' });
  doc.text('Presenta este comprobante (o el código QR) al entregar y retirar tus zapatillas. ¡Gracias por confiar en Valdiclean!', W / 2, 287, { align: 'center' });
  return doc;
}


/** PDF como File (para descargarlo o compartirlo con navigator.share) */
export async function buildReceiptFile(order: Order, customer?: Customer): Promise<File> {
  const doc = await buildReceiptPDF(order, customer);
  const blob = doc.output('blob');
  return new File([blob], receiptFileName(order), { type: 'application/pdf' });
}

/** Guarda un archivo en el dispositivo (enlace de descarga temporal) */
export function saveFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadReceipt(order: Order, customer?: Customer) {
  saveFile(await buildReceiptFile(order, customer));
}
