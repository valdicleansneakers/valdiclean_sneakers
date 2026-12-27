import { Check, ChevronLeft, ChevronRight, Clock, Hourglass, MapPin } from 'lucide-react';
import { DELAY_NOTICE, MEETING_POINTS } from '../lib/catalog';
import { useEffect, useMemo, useState } from 'react';
import { useAppState } from '../lib/store';
import { blocksFor, cycleFor, dayAvailability, effectiveDay, freeOn, isOpenDate, nextOpenDay, type BlockInfo, type DayAvailability } from '../lib/schedule';
import { addDays, formatLong, monthTitle, toKey, todayKey } from '../lib/format';

const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

interface Props {
  pairs: number;
  date: string | null;
  setDate: (d: string) => void;
  receptionSlot: string;
  setReceptionSlot: (s: string) => void;
  deliverySlot: string;
  setDeliverySlot: (s: string) => void;
  receptionPoint: string;
  setReceptionPoint: (s: string) => void;
  deliveryPoint: string;
  setDeliveryPoint: (s: string) => void;
}

export default function CalendarStep({ pairs, date, setDate, receptionSlot, setReceptionSlot, deliverySlot, setDeliverySlot, receptionPoint, setReceptionPoint, deliveryPoint, setDeliveryPoint }: Props) {
  const state = useAppState();
  const { dailyCapacity, weekly, blockCapacityUnit } = state.settings;
  const now = new Date();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const minMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const maxMonth = new Date(now.getFullYear(), now.getMonth() + 2, 1);

  const cells = useMemo(() => {
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7; // lunes primero
    const start = addDays(first, -offset);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [month]);

  const need = Math.max(1, pairs); // con 0 pares se puede explorar: basta 1 cupo libre
  const cycle = date ? cycleFor(state.settings, date) : null;
  const today = todayKey();
  const recBlocks = cycle ? blocksFor(state, cycle.reception, 'reception', need) : [];
  const delBlocks = cycle ? blocksFor(state, cycle.delivery, 'delivery', need) : [];
  const recDay = cycle ? effectiveDay(state.settings, cycle.reception) : null;
  const delDay = cycle ? effectiveDay(state.settings, cycle.delivery) : null;
  const closedNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'].filter((_, i) => !weekly[i].open);

  // al elegir fecha: punto sugerido y se limpian horarios que ya no existen o se llenaron.
  // La entrega no la elige el cliente: se deja el mismo punto y el primer tramo disponible
  // (el servidor lo exige); el día y la hora exacta de entrega se coordinan por WhatsApp.
  useEffect(() => {
    if (!cycle) return;
    if (!receptionPoint && recDay?.defaultPoint) setReceptionPoint(recDay.defaultPoint);
    if (receptionSlot && !recBlocks.some((b) => b.label === receptionSlot && b.fits)) setReceptionSlot('');
    const autoPoint = receptionPoint || recDay?.defaultPoint || delDay?.defaultPoint || '';
    if (autoPoint && deliveryPoint !== autoPoint) setDeliveryPoint(autoPoint);
    if (!delBlocks.some((b) => b.label === deliverySlot && b.fits)) setDeliverySlot(delBlocks.find((b) => b.fits)?.label ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, receptionPoint, JSON.stringify(recBlocks.map((b) => [b.label, b.fits])), JSON.stringify(delBlocks.map((b) => [b.label, b.fits]))]);

  /** El calendario muestra días de RECEPCIÓN: el día de taller es el siguiente día hábil (interno, no se muestra) */
  const cleaningFor = (recKey: string) => (isOpenDate(state.settings, recKey) ? nextOpenDay(state.settings, recKey) : null);
  const availabilityFor = (recKey: string): DayAvailability => {
    const t = cleaningFor(recKey);
    return t && cycleFor(state.settings, t).reception === recKey ? dayAvailability(state, t, need) : 'closed';
  };

  return (
    <div className="space-y-4 animate-fade-up">
      <p className="text-sm text-slate-500">
        {pairs > 0
          ? <>Necesitas <b className="text-brand-navy">{pairs} cupo{pairs > 1 ? 's' : ''}</b>. </>
          : <>Revisa libremente los días con cupos (máx. {dailyCapacity} pares por día). </>}
        Elige el <b className="text-brand-navy">día en que nos entregas tus zapatillas</b>.
      </p>

      <div className="card p-3 sm:p-4">
        <div className="flex items-center justify-between mb-2">
          <button className="p-2 rounded-full hover:bg-slate-100 disabled:opacity-30" disabled={month <= minMonth}
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Mes anterior"><ChevronLeft /></button>
          <p className="font-extrabold text-brand-navy">{monthTitle(month)}</p>
          <button className="p-2 rounded-full hover:bg-slate-100 disabled:opacity-30" disabled={month >= maxMonth}
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Mes siguiente"><ChevronRight /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-400 mb-1">
          {WEEK.map((w, i) => <div key={i}>{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const k = toKey(d);
            const inMonth = d.getMonth() === month.getMonth();
            const t = cleaningFor(k);
            const av = availabilityFor(k);
            const free = t ? freeOn(state, t) : 0;
            const selectable = av === 'available' && inMonth && !!t;
            const sel = !!cycle && k === cycle.reception;
            let tone = 'text-slate-300';
            let badge = '';
            if (inMonth && av === 'available') { tone = 'text-brand-navy hover:bg-brand-blue/10'; badge = `${free}/${dailyCapacity}`; }
            if (inMonth && av === 'full') { tone = 'text-red-300 bg-red-50'; badge = 'Lleno'; }
            if (inMonth && av === 'insufficient') { tone = 'text-slate-400 bg-amber-50'; badge = `${free}/${dailyCapacity}`; }
            if (inMonth && av === 'closed') { tone = 'text-slate-300'; badge = ''; }
            if (inMonth && av === 'noslots') { tone = 'text-slate-400 bg-slate-50'; badge = 'Sin hora'; }
            return (
              <button key={k} disabled={!selectable} onClick={() => t && setDate(t)}
                className={`relative h-14 rounded-xl flex flex-col items-center justify-center transition
                  ${sel ? 'bg-brand-blue text-white shadow-md scale-105' : tone}
                  ${k === today && !sel ? 'font-black underline decoration-brand-cyan decoration-2 underline-offset-4' : ''}`}>
                <span className={`text-sm ${inMonth ? 'font-bold' : 'opacity-40'}`}>{d.getDate()}</span>
                {inMonth && badge && (
                  <span className={`text-[9px] font-bold leading-none mt-0.5 ${sel ? 'text-white/90' : av === 'full' ? 'text-red-500' : av === 'insufficient' ? 'text-amber-600' : free <= 2 ? 'text-[#b07d00]' : 'text-brand-cyan'}`}>{badge}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-brand-cyan" /> cupos libres</span>
          <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-brand-amber" /> últimos cupos / no alcanza</span>
          <span className="inline-flex items-center gap-1"><i className="w-2.5 h-2.5 rounded-full bg-red-400" /> completo</span>
          {closedNames.length > 0 && <span>· Cerrado: {closedNames.join(', ')}</span>}
        </div>
      </div>

      {cycle && (
        <div className="space-y-3 animate-fade-up">
          <SlotPicker kind="Recepción" date={formatLong(cycle.reception)} note={effectiveDay(state.settings, cycle.reception).overrideNote}
            blocks={recBlocks} unit={blockCapacityUnit} value={receptionSlot} onChange={setReceptionSlot}
            point={receptionPoint} onPoint={setReceptionPoint} pointQuestion="¿Dónde nos entregas tus zapatillas?" />
          <DelayNotice />
        </div>
      )}
    </div>
  );
}

/** Aviso breve de demora: 2 a 3 días después de la recepción + WhatsApp + Sigue tu pedido */
export function DelayNotice({ className = '' }: { className?: string }) {
  return (
    <div className={`rounded-xl border border-brand-cyan/40 bg-brand-cyan/10 p-3 flex gap-2.5 text-sm text-brand-navy ${className}`}>
      <Hourglass size={18} className="text-brand-blue flex-shrink-0 mt-0.5" />
      <p>{DELAY_NOTICE}</p>
    </div>
  );
}

interface SlotProps {
  kind: string; date: string; note?: string;
  blocks: BlockInfo[]; unit: 'pares' | 'ordenes'; value: string; onChange: (s: string) => void;
  point: string; onPoint: (p: string) => void; pointQuestion: string;
}

function SlotPicker({ kind, date, note, blocks, unit, value, onChange, point, onPoint, pointQuestion }: SlotProps) {
  return (
    <div className="card p-4 space-y-4">
      <div>
        <p className="text-[11px] font-black uppercase tracking-wider text-brand-blue">Día de {kind.toLowerCase()}</p>
        <p className="font-bold text-brand-navy">{date}</p>
        {note && <p className="text-[11px] font-semibold text-[#8a6200]">📌 {note}</p>}
      </div>

      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <p className="label flex items-center gap-1.5 mb-0"><MapPin size={15} className="text-brand-blue" /> {pointQuestion}</p>
        </div>
        <div className="grid gap-2" role="radiogroup" aria-label={`Punto de ${kind.toLowerCase()}`}>
          {MEETING_POINTS.map((p) => {
            const on = point === p;
            return (
              <button key={p} type="button" role="radio" aria-checked={on} onClick={() => onPoint(p)}
                className={`flex items-center gap-3 rounded-xl border-2 px-3 py-3 text-left transition ${on ? 'border-brand-blue bg-brand-blue/5' : 'border-slate-200 hover:border-brand-cyan'}`}>
                <span className={`w-5 h-5 flex-shrink-0 rounded-full border-2 grid place-items-center ${on ? 'border-brand-blue bg-brand-blue' : 'border-slate-300'}`}>
                  {on && <Check size={12} className="text-white" strokeWidth={3} />}
                </span>
                <span className="text-sm font-semibold text-brand-navy">{p}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="label flex items-center gap-1.5"><Clock size={15} className="text-brand-blue" /> Horario de {kind.toLowerCase()}</p>
        <div className="grid grid-cols-2 gap-2">
          {blocks.map((b) => (
            <button key={b.block.id} onClick={() => onChange(b.label)} disabled={!b.fits}
              className={`rounded-xl border-2 py-2 text-sm font-semibold transition disabled:opacity-50 disabled:line-through ${value === b.label ? 'border-brand-blue bg-brand-blue text-white' : 'border-slate-200 text-brand-navy hover:border-brand-cyan'}`}>
              {b.label}
              {b.free !== null && (
                <span className={`block text-[10px] font-bold ${value === b.label ? 'text-white/85' : b.fits ? 'text-brand-cyan' : 'text-red-500'}`}>
                  {b.fits ? `${b.free} ${unit === 'pares' ? 'par(es)' : 'orden(es)'} libre(s)` : 'Lleno'}
                </span>
              )}
            </button>
          ))}
          {blocks.length === 0 && <p className="col-span-2 text-sm text-slate-400">Sin horarios disponibles ese día.</p>}
        </div>
        <p className="text-[11px] text-slate-400 mt-2">Horario tentativo; te confirmamos por WhatsApp.</p>
      </div>
    </div>
  );
}
