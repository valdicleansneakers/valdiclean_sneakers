import { Clock, Wallet, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Order } from '../types';
import { formatCLP } from '../lib/format';
import { agreedTimeOf, balanceOf, inSlot, nextMeeting, normalizeTime, paidOf } from '../lib/payment';
import { setAgreedTime, setPaidAmount } from '../lib/store';

const digits = (s: string) => Number(s.replace(/\D/g, '')) || 0;
const dots = (n: number) => (n ? n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '');

/** Ficha del pedido: hora exacta acordada + abono / saldo por cobrar */
export default function OrderCoordination({ o }: { o: Order }) {
  const meeting = nextMeeting(o.status);
  const current = agreedTimeOf(o) ?? '';
  const [time, setTime] = useState(current);
  const [timeMsg, setTimeMsg] = useState('');
  const paid = paidOf(o);
  const [abono, setAbono] = useState(dots(o.paid ? 0 : paid));
  useEffect(() => setTime(current), [current]);
  useEffect(() => setAbono(dots(o.paid ? 0 : paid)), [o.paid, paid]);

  const slot = meeting === 'recepcion' ? o.receptionSlot : o.deliverySlot;
  const saveTime = () => {
    if (!meeting) return;
    if (!time.trim()) { setAgreedTime(o.id, '', meeting); setTimeMsg('Hora quitada'); return; }
    const t = normalizeTime(time);
    if (!t) { setTimeMsg('Escribe la hora como 18:30'); return; }
    setTime(t); setAgreedTime(o.id, t, meeting);
    setTimeMsg(inSlot(t, slot) === false ? `Guardada · ojo: queda fuera del tramo ${slot}` : 'Hora guardada');
  };
  const add = digits(abono);
  const balance = balanceOf(o);

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {meeting && (
        <div className="rounded-xl border border-slate-200 p-2.5 space-y-1.5">
          <label className="text-[11px] font-bold text-brand-navy flex items-center gap-1" htmlFor={`t-${o.id}`}>
            <Clock size={13} className="text-brand-blue" /> Hora acordada · {meeting === 'recepcion' ? 'recepción' : 'entrega'}
          </label>
          <div className="flex gap-1.5">
            <input id={`t-${o.id}`} className="input py-1.5 text-sm w-24 text-center tabular-nums" inputMode="numeric" placeholder="18:30" maxLength={5}
              value={time} onChange={(e) => { setTimeMsg(''); setTime(e.target.value.replace(/[^\d:.]/g, '')); }}
              onKeyDown={(e) => { if (e.key === 'Enter') saveTime(); }} />
            <button className="btn-primary py-1.5 px-3 text-xs flex-1" onClick={saveTime}>Guardar</button>
            {current && <button className="btn-ghost py-1.5 px-2 text-xs" aria-label="Quitar hora acordada" onClick={() => { setTime(''); setAgreedTime(o.id, '', meeting); setTimeMsg('Hora quitada'); }}><X size={14} /></button>}
          </div>
          <p className={`text-[10px] ${/ojo|Escribe/.test(timeMsg) ? 'text-[#a77400]' : 'text-slate-500'}`}>{timeMsg || `Tramo ${slot}. Se agrega al mensaje de WhatsApp.`}</p>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 p-2.5 space-y-1.5">
        <label className="text-[11px] font-bold text-brand-navy flex items-center gap-1" htmlFor={`a-${o.id}`}>
          <Wallet size={13} className="text-brand-blue" /> Abono · saldo por cobrar
        </label>
        {o.paid ? (
          <p className="text-sm font-bold text-emerald-700">✓ Pagado completo ({formatCLP(o.total)})</p>
        ) : (
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
              <input id={`a-${o.id}`} className="input py-1.5 pl-6 text-sm tabular-nums" inputMode="numeric" placeholder="0"
                value={abono} onChange={(e) => setAbono(dots(Math.min(o.total, digits(e.target.value))))}
                onKeyDown={(e) => { if (e.key === 'Enter') setPaidAmount(o.id, add); }} />
            </div>
            <button className="btn-primary py-1.5 px-3 text-xs" disabled={add === (o.paid ? o.total : paid)} onClick={() => setPaidAmount(o.id, add)}>Guardar</button>
          </div>
        )}
        <p className="text-[11px] tabular-nums">
          <span className="text-slate-500">Total {formatCLP(o.total)} · Abonado {formatCLP(paid)} · </span>
          <b className={balance ? 'text-[#a35f00]' : 'text-emerald-700'}>Saldo {formatCLP(balance)}</b>
        </p>
      </div>
    </div>
  );
}
