import { AlertTriangle, AtSign, Check, ChevronDown, FileDown, History, MapPin, MessageCircle, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { Order, OrderStatus } from '../types';
import { EXTRAS, LOYALTY_LABEL, PACK_LABEL, pointLabel, SERVICES, shortPoint, STAMPS_FOR_FREE } from '../lib/catalog';
import { formatCLP, formatPhone, formatShort, instagramDmUrl } from '../lib/format';
import { DELAY_PRESETS, STATUS_CHOICES, STATUS_COLOR, STATUS_LABEL, STATUS_SHORT, statusMessage, trackingUrl } from '../lib/status';
import { clearScheduleReview, setOrderNote, setOrderStatus, togglePaid, useAppState } from '../lib/store';
import { whatsappLink } from '../lib/whatsapp';
import { StatusBadge } from './ui';
import { copyText } from './WhatsAppShare';
import { OrderRatingBadge } from './Rating';
import { useRatings } from '../lib/ratings';
import { markSeen, useIsNew } from '../lib/inbox';
import { agreedTimeOf, balanceOf, nextMeeting, paidOf } from '../lib/payment';
import OrderCoordination from './OrderCoordination';

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(/\./g, '');

export default function AdminOrderCard({ o, highlight, defaultOpen = false }: { o: Order; highlight?: 'reception' | 'cleaning' | 'delivery'; defaultOpen?: boolean }) {
  const state = useAppState();
  const [open, setOpen] = useState(defaultOpen);
  const [note, setNote] = useState(o.statusNote ?? '');
  const [askDelay, setAskDelay] = useState(false);
  const [copied, setCopied] = useState(false);
  const customer = state.customers.find((c) => c.id === o.customerId);
  const message = statusMessage(o, state.settings, note);
  const ratings = useRatings();
  const rating = ratings.byId[o.id];
  const fresh = useIsNew(o);
  const tUrl = trackingUrl(state.settings, o.id);
  const done = o.status === 'cancelado';

  /** 1 toque: cambia el estado. "Atrasado" exige una nota breve para el cliente. */
  const choose = (s: OrderStatus) => {
    if (s === o.status) return;
    if (s === 'atrasado' && !note.trim()) { setAskDelay(true); return; }
    // la nota viaja con el cambio si es "Atrasado" o si el dueño escribió una nueva; si no, se limpia
    const sent = s === 'atrasado' || note.trim() !== (o.statusNote ?? '') ? note.trim() : '';
    setOrderStatus(o.id, s, sent || undefined);
    setNote(sent);
    setAskDelay(false);
  };

  return (
    <div className={`card p-3.5 ${done ? 'opacity-50' : ''} ${o.status === 'atrasado' ? 'border-red-200' : ''}`}>
      <button className="w-full text-left" onClick={() => { setOpen(!open); if (fresh) markSeen(o.id); }} aria-expanded={open}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-brand-blue">{o.id}</p>
            <p className="font-bold text-brand-navy truncate">{o.customerName}{o.instagram && <span className="font-semibold text-slate-400 text-xs"> · {o.instagram}</span>}</p>
            <p className="text-xs text-slate-500">
              {o.pairs.length} par{o.pairs.length > 1 ? 'es' : ''}
              {highlight === 'reception' && ` · ${o.receptionSlot}`}
              {highlight === 'delivery' && ` · ${o.deliverySlot}`}
              {!highlight && ` · T: ${formatShort(o.cleaningDate)}`}
            </p>
            {(highlight === 'reception' || highlight === 'delivery') && (
              <p className="mt-1 inline-flex items-center gap-1 chip bg-brand-blue/10 text-brand-blue"><MapPin size={11} />{shortPoint(highlight === 'reception' ? o.receptionPoint : o.deliveryPoint)}</p>
            )}
          </div>
          <div className="text-right flex-shrink-0">
            <p className="font-black text-brand-navy">{formatCLP(o.total)}</p>
            <span className={`chip ${o.paid ? 'bg-emerald-100 text-emerald-700' : 'bg-brand-amber/20 text-[#8a6200]'}`}>
              {o.paid ? 'Pagado' : paidOf(o) > 0 ? `Saldo ${formatCLP(balanceOf(o))}` : 'Por cobrar'}
            </span>
            {!o.paid && paidOf(o) > 0 && <p className="text-[10px] text-slate-500 mt-0.5">Abonó {formatCLP(paidOf(o))}</p>}
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
          <StatusBadge status={o.status} />
          {o.scheduleReview && <span className="chip bg-red-100 text-red-700"><AlertTriangle size={11} /> Revisar horario</span>}
          {fresh && <span className="chip bg-brand-amber text-brand-navy">● Nueva</span>}
          {agreedTimeOf(o) && <span className="chip bg-brand-blue/10 text-brand-blue">🕒 {agreedTimeOf(o)} {nextMeeting(o.status) === 'recepcion' ? 'recepción' : 'entrega'}</span>}
          {rating && <span className="chip bg-brand-amber/20 text-[#7a5600]" title={rating.comment ?? undefined}>★ {rating.rating}/5{rating.comment ? ' 💬' : ''}</span>}
          <ChevronDown size={16} className={`ml-auto text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
        </div>
        {o.statusNote && <p className="mt-1 text-xs text-slate-600">💬 {o.statusNote}</p>}
      </button>

      {open && (
        <div className="mt-3 pt-3 border-t border-slate-100 space-y-3 animate-fade-up">
          {o.scheduleReview && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              <p className="font-bold flex items-center gap-1"><AlertTriangle size={13} /> {o.scheduleReview}</p>
              <button className="mt-1.5 chip bg-white border border-red-200 text-red-700" onClick={() => clearScheduleReview(o.id)}><Check size={12} /> Ya lo revisé con el cliente</button>
            </div>
          )}

          {/* Estado en 1 toque */}
          {!done && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Estado (1 toque)</p>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Estado del pedido">
                {STATUS_CHOICES.map((s) => {
                  const on = o.status === s;
                  const c = STATUS_COLOR[s];
                  return (
                    <button key={s} role="radio" aria-checked={on} onClick={() => choose(s)}
                      className={`rounded-lg px-1.5 py-2 text-[11px] font-bold leading-tight border-2 transition ${on ? 'shadow-sm' : 'bg-white'}`}
                      style={on ? { background: c.bg, color: c.fg, borderColor: c.bg } : { borderColor: c.bg + '55', color: s === 'listo' ? '#8a6200' : c.bg }}>
                      {STATUS_SHORT[s]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Nota para el cliente */}
          {!done && (
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400" htmlFor={`note-${o.id}`}>
                Nota para el cliente {o.status === 'atrasado' || askDelay ? <span className="text-red-500 normal-case">(obligatoria si está atrasado)</span> : '(opcional)'}
              </label>
              <input id={`note-${o.id}`} className={`input py-2 text-sm mt-1 ${askDelay ? 'border-red-400 ring-4 ring-red-100' : ''}`} maxLength={140}
                placeholder="Ej. Se atrasa 1 día por secado lento" value={note} onChange={(e) => setNote(e.target.value)} />
              {(askDelay || o.status === 'atrasado') && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {DELAY_PRESETS.map((p) => (
                    <button key={p} className="chip bg-red-50 text-red-700 border border-red-200" onClick={() => setNote(p)}>{p}</button>
                  ))}
                </div>
              )}
              {askDelay && (
                <button className="btn w-full mt-2 py-2 text-sm text-white bg-red-600 disabled:opacity-40" disabled={!note.trim()}
                  onClick={() => { setOrderStatus(o.id, 'atrasado', note); setAskDelay(false); }}>
                  Marcar como Atrasado con esta nota
                </button>
              )}
              {!askDelay && note.trim() !== (o.statusNote ?? '') && (
                <button className="chip mt-1.5 bg-brand-blue text-white" onClick={() => setOrderNote(o.id, note)}><Check size={12} /> Guardar nota</button>
              )}
            </div>
          )}

          {/* Avisar al cliente */}
          {!done && (
            <div className="space-y-1.5">
              {o.phone ? (
                <a className="btn-wa w-full py-2.5 text-sm" href={whatsappLink(message, o.phone)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={16} /> Avisar por WhatsApp · {STATUS_SHORT[o.status]}
                </a>
              ) : (
                <a className="btn w-full py-2.5 text-sm text-white bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF]" href={instagramDmUrl(o.instagram)}
                  target="_blank" rel="noopener noreferrer" onClick={() => { copyText(message).then(setCopied); }}>
                  <AtSign size={16} /> {copied ? 'Mensaje copiado · ' : 'Copiar aviso y abrir '}Instagram
                </a>
              )}
              <details className="text-[11px] text-slate-500">
                <summary className="cursor-pointer font-semibold text-brand-blue">Ver mensaje</summary>
                <p className="mt-1 whitespace-pre-wrap bg-brand-bg rounded-lg p-2 text-slate-700">{message}</p>
              </details>
              {!tUrl && <p className="text-[11px] text-[#8a6200]">Para incluir el link “Sigue tu pedido”, configura la URL pública en Ajustes.</p>}
            </div>
          )}

          {rating && <OrderRatingBadge r={rating} />}
          {o.status === 'entregado' && !rating && ratings.online && <p className="text-[11px] text-slate-400">Sin calificación del cliente todavía.</p>}

          {/* Historial de estados */}
          <details className="text-xs">
            <summary className="cursor-pointer font-semibold text-brand-blue inline-flex items-center gap-1"><History size={13} /> Historial ({o.statusHistory?.length ?? 0})</summary>
            <ol className="mt-1.5 space-y-1 border-l-2 border-slate-200 ml-1.5 pl-3">
              {[...(o.statusHistory ?? [])].reverse().map((h, i) => (
                <li key={i}>
                  <span className="inline-block w-2 h-2 rounded-full -ml-[17px] mr-2" style={{ background: STATUS_COLOR[h.status].bg }} />
                  <b className="text-brand-navy">{STATUS_LABEL[h.status]}</b> <span className="text-slate-400">· {fmtTime(h.at)}</span>
                  {h.note && <p className="text-slate-500">💬 {h.note}</p>}
                </li>
              ))}
            </ol>
          </details>

          <ul className="text-sm space-y-1.5">
            {o.pairs.map((p, i) => (
              <li key={p.id} className="bg-brand-bg rounded-lg px-2.5 py-1.5">
                <div className="flex justify-between"><b className="text-brand-navy">{i + 1}. {SERVICES[p.service].name}</b><span>{formatCLP(p.price)}</span></div>
                {p.note && <p className="text-xs italic text-slate-500">“{p.note}”</p>}
                {p.extras.length > 0 && <p className="text-xs text-[#8a6200]">{p.extras.map((e) => `+ ${EXTRAS[e].name}`).join(' · ')}</p>}
                {p.freeApplied && <span className="chip bg-brand-amber text-brand-navy mt-1">GRATIS · 5º pedido</span>}
              </li>
            ))}
          </ul>
          <div className="text-xs text-slate-600 grid grid-cols-3 gap-1 text-center">
            <p className="bg-brand-bg rounded p-1"><b>Recep.</b><br />{formatShort(o.receptionDate)}<br />{o.receptionSlot}<br /><span className="text-brand-blue font-semibold">📍 {pointLabel(o.receptionPoint)}</span></p>
            <p className="bg-brand-bg rounded p-1"><b>Limpieza</b><br />{formatShort(o.cleaningDate)}</p>
            <p className="bg-brand-bg rounded p-1"><b>Entrega</b><br />{formatShort(o.deliveryDate)}<br />{o.deliverySlot}<br /><span className="text-brand-blue font-semibold">📍 {pointLabel(o.deliveryPoint)}</span></p>
          </div>
          {(o.discount > 0 || o.packDiscount > 0) && (
            <div className="text-xs space-y-0.5">
              <p className="text-slate-500">Subtotal {formatCLP(o.subtotal)}</p>
              {o.discount > 0 && <p className="text-[#8a6200]">{LOYALTY_LABEL}: −{formatCLP(o.discount)}</p>}
              {o.packDiscount > 0 && <p className="text-brand-blue">{PACK_LABEL}: −{formatCLP(o.packDiscount)}</p>}
            </div>
          )}
          {o.notes && <p className="text-xs"><b>Comentario del cliente:</b> {o.notes}</p>}
          <p className="text-xs text-slate-500">{[o.phone ? formatPhone(o.phone) : '', o.instagram].filter(Boolean).join(' · ') || 'Sin contacto'}{customer && ` · Pedidos ${customer.stamps}/${STAMPS_FOR_FREE}${customer.freeCredits ? ` · ${customer.freeCredits} gratis` : ''}`}</p>

          <OrderCoordination o={o} />

          <div className="grid grid-cols-2 gap-2">
            <button className={`btn py-2 text-sm ${o.paid ? 'bg-emerald-100 text-emerald-700' : 'bg-brand-amber text-brand-navy'}`} onClick={() => togglePaid(o.id)}>{o.paid ? '✓ Pagado' : 'Marcar pagado'}</button>
            <button className="btn-ghost py-2 text-sm" onClick={async () => (await import('../lib/pdf')).downloadReceipt(o, customer)}><FileDown size={15} /> PDF</button>
          </div>
          {!done && (
            <button className="text-xs font-semibold text-slate-400 inline-flex items-center gap-1" onClick={() => { if (window.confirm(`¿Cancelar la orden ${o.id}? Se liberan sus cupos.`)) setOrderStatus(o.id, 'cancelado'); }}><XCircle size={13} /> Cancelar orden</button>
          )}
        </div>
      )}
    </div>
  );
}
