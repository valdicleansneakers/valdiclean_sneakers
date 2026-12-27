import { ChevronLeft, ChevronRight, MapPin, PackageCheck, Sparkles, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Order } from '../types';
import { MEETING_POINTS, shortPoint } from '../lib/catalog';
import { addDays, formatCLP, formatLong, fromKey, monthTitle, toKey, todayKey } from '../lib/format';
import { useAppState } from '../lib/store';
import { balanceOf, paidOf } from '../lib/payment';
import AdminOrderCard from './AdminOrderCard';
import { Modal } from './ui';

/**
 * Calendario panorámico del panel del dueño (sólo escritorio): semana o mes con todos los días visibles.
 * Eventos por orden: Recepción, Limpieza (taller) y Entrega. Clic → detalle/coordinación de la orden.
 */
type Kind = 'recepcion' | 'limpieza' | 'entrega';
interface Ev { kind: Kind; o: Order; date: string; slot: string; point: string }
export type CalMode = 'semana' | 'mes';

const KIND: Record<Kind, { label: string; icon: typeof Truck; chip: string; dot: string }> = {
  recepcion: { label: 'Recepción', icon: PackageCheck, chip: 'bg-brand-blue/10 border-brand-blue/40 border-l-brand-blue text-brand-navy', dot: 'bg-brand-blue' },
  limpieza: { label: 'Limpieza', icon: Sparkles, chip: 'bg-brand-cyan/10 border-brand-cyan/50 border-l-brand-cyan text-brand-navy', dot: 'bg-brand-cyan' },
  entrega: { label: 'Entrega', icon: Truck, chip: 'bg-brand-amber/15 border-brand-amber/60 border-l-brand-amber text-brand-navy', dot: 'bg-brand-amber' },
};
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const mondayOf = (k: string) => { const d = fromKey(k); const wd = (d.getDay() + 6) % 7; return toKey(addDays(d, -wd)); };
const slotStart = (s: string) => (s.match(/\d{1,2}:\d{2}/)?.[0] ?? '99:99').padStart(5, '0');

function eventsOf(orders: Order[]): Ev[] {
  const out: Ev[] = [];
  for (const o of orders) {
    if (o.status === 'cancelado') continue;
    out.push({ kind: 'recepcion', o, date: o.receptionDate, slot: o.receptionSlot, point: o.receptionPoint });
    out.push({ kind: 'limpieza', o, date: o.cleaningDate, slot: 'En taller', point: '' });
    out.push({ kind: 'entrega', o, date: o.deliveryDate, slot: o.deliverySlot, point: o.deliveryPoint });
  }
  return out;
}

function PayBadge({ o, compact }: { o: Order; compact?: boolean }) {
  if (o.paid) return <span className="text-emerald-700 font-bold">✓ Pagado</span>;
  const p = paidOf(o);
  return (
    <span className="text-[#8a5a00]" title={p > 0 ? `Abonó ${formatCLP(p)} de ${formatCLP(o.total)}` : 'Sin abono'}>
      {!compact && p > 0 && <span className="block text-emerald-700 font-semibold">Abonó {formatCLP(p)}</span>}
      <b>Saldo {formatCLP(balanceOf(o))}</b>
    </span>
  );
}

function Chip({ e, compact, onOpen }: { e: Ev; compact: boolean; onOpen: (o: Order) => void }) {
  const k = KIND[e.kind];
  const Icon = k.icon;
  const time = e.kind !== 'limpieza' && e.o.agreedTime && e.o.agreedFor === e.kind ? e.o.agreedTime : null;
  const done = e.o.status === 'entregado';
  const n = e.o.pairs.length;
  return (
    <button type="button" onClick={() => onOpen(e.o)} title={`${k.label} · ${e.o.id} · ${e.o.customerName}${e.point ? ` · ${shortPoint(e.point)}` : ''}`}
      aria-label={`${k.label} ${e.o.id}, ${n} ${n === 1 ? 'par' : 'pares'}, ${e.o.customerName}`}
      className={`w-full text-left rounded-lg border border-l-4 px-1 xl:px-1.5 py-1 text-[11px] leading-tight hover:shadow-md transition ${k.chip} ${done ? 'opacity-50' : ''}`}>
      {!compact && <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-slate-500"><Icon size={11} className="shrink-0" />{k.label}</span>}
      <span className={`flex items-center gap-x-1 font-bold ${compact ? 'flex-wrap' : 'text-[10px] xl:text-[11px]'}`}>
        {compact && <Icon size={11} className="shrink-0" />}
        <span className="whitespace-nowrap tracking-tight">{compact ? `#${e.o.id.slice(-4)}` : e.o.id}</span>
        {compact && <span className="whitespace-nowrap font-semibold text-slate-600">{n} {n === 1 ? 'par' : 'pares'}</span>}
      </span>
      {compact ? (
        e.kind !== 'limpieza' && (
          <span className="flex flex-wrap gap-x-1.5">
            {time && <b className="text-brand-blue">⏰ {time}</b>}
            <PayBadge o={e.o} compact />
          </span>
        )
      ) : (
        <>
          <span className="block truncate text-slate-600"><b className="text-brand-navy">{n} {n === 1 ? 'par' : 'pares'}</b> · {e.o.customerName.split(' ')[0]}</span>
          <span className="block truncate text-slate-600">{time ? <b className="text-brand-blue">⏰ {time}</b> : e.slot}</span>
          {e.point && <span className="flex items-center gap-0.5 text-slate-500"><MapPin size={9} className="shrink-0" /><span className="truncate">{shortPoint(e.point)}</span></span>}
          {e.kind !== 'limpieza' && <PayBadge o={e.o} />}
        </>
      )}
    </button>
  );
}

/** ¿la orden recibe o entrega en ese punto? ('todos' = sin filtro) */
export const atPoint = (o: Order, point: string) => point === 'todos' || o.receptionPoint === point || o.deliveryPoint === point;

interface CalProps {
  orders: Order[]; mode: CalMode; setMode: (m: CalMode) => void;
  /** día de referencia (compartido con la vista Día) */
  anchor: string; setAnchor: (k: string) => void;
  point: string;
  /** clic en el número del día */
  onDay: (k: string) => void;
}

export default function AdminCalendar({ orders, mode, setMode, anchor, setAnchor, point, onDay }: CalProps) {
  const [kinds, setKinds] = useState<Record<Kind, boolean>>({ recepcion: true, limpieza: true, entrega: true });
  const [selected, setSelected] = useState<Order | null>(null);
  const all = useAppState().orders;
  const today = todayKey();

  const events = useMemo(() => {
    return eventsOf(orders).filter((e) => {
      if (!kinds[e.kind]) return false;
      if (point === 'todos') return true;
      // la limpieza (taller) se muestra si la orden recibe o entrega en el punto elegido
      return e.kind === 'limpieza' ? e.o.receptionPoint === point || e.o.deliveryPoint === point : e.point === point;
    });
  }, [orders, point, kinds]);
  const byDay = useMemo(() => {
    const m = new Map<string, Ev[]>();
    const order: Record<Kind, number> = { recepcion: 0, limpieza: 1, entrega: 2 };
    for (const e of events) { const l = m.get(e.date) ?? []; l.push(e); m.set(e.date, l); }
    m.forEach((l) => l.sort((a, b) => order[a.kind] - order[b.kind] || (a.o.agreedTime ?? slotStart(a.slot)).localeCompare(b.o.agreedTime ?? slotStart(b.slot))));
    return m;
  }, [events]);

  const days = useMemo(() => {
    if (mode === 'semana') { const m = mondayOf(anchor); return Array.from({ length: 7 }, (_, i) => toKey(addDays(fromKey(m), i))); }
    const first = fromKey(anchor); first.setDate(1);
    const start = mondayOf(toKey(first));
    // sólo las filas que el mes necesita (4 a 6 semanas)
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const lead = (first.getDay() + 6) % 7;
    return Array.from({ length: Math.ceil((lead + last.getDate()) / 7) * 7 }, (_, i) => toKey(addDays(fromKey(start), i)));
  }, [mode, anchor]);
  const month = fromKey(anchor).getMonth();
  const move = (dir: number) => {
    const d = fromKey(anchor);
    if (mode === 'semana') setAnchor(toKey(addDays(d, dir * 7)));
    else { d.setDate(1); d.setMonth(d.getMonth() + dir); setAnchor(toKey(d)); }
  };
  const title = mode === 'semana'
    ? `${fromKey(days[0]).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} – ${fromKey(days[6]).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : monthTitle(fromKey(anchor));
  const shown = days.reduce((n, d) => n + (byDay.get(d)?.length ?? 0), 0);
  /** período vacío: el próximo día con pedidos (o el último anterior) para saltar directo */
  const jump = useMemo(() => {
    if (shown > 0) return null;
    const keys = [...byDay.keys()].sort();
    return keys.find((k) => k > days[days.length - 1]) ?? keys.reverse().find((k) => k < days[0]) ?? null;
  }, [byDay, days, shown]);
  const count = (k: Kind) => days.reduce((n, d) => n + (byDay.get(d)?.filter((e) => e.kind === k).length ?? 0), 0);

  return (
    <section className="card p-3 space-y-3" aria-label="Calendario de pedidos">
      {/* barra de control */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button className="w-8 h-8 rounded-lg hover:bg-brand-bg grid place-items-center" onClick={() => move(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
          <button className="px-2.5 h-8 rounded-lg border border-slate-200 text-sm font-semibold hover:bg-brand-bg" onClick={() => setAnchor(today)}>Hoy</button>
          <button className="w-8 h-8 rounded-lg hover:bg-brand-bg grid place-items-center" onClick={() => move(1)} aria-label="Siguiente"><ChevronRight size={18} /></button>
        </div>
        <p className="font-extrabold text-brand-navy text-lg first-letter:uppercase">{title}</p>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {(Object.keys(KIND) as Kind[]).map((k) => (
            <button key={k} onClick={() => setKinds({ ...kinds, [k]: !kinds[k] })} aria-pressed={kinds[k]}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${kinds[k] ? 'bg-white border-slate-300 text-brand-navy' : 'bg-slate-100 border-slate-200 text-slate-400 line-through'}`}>
              <span className={`w-2.5 h-2.5 rounded-full ${KIND[k].dot}`} /> {KIND[k].label} <span className="text-slate-400 font-semibold">{count(k)}</span>
            </button>
          ))}
        </div>
      </div>
      {shown === 0 && (
        <p className="rounded-xl bg-brand-bg px-3 py-2 text-sm text-slate-600 flex flex-wrap items-center gap-2" role="status">
          Sin pedidos {mode === 'semana' ? 'esta semana' : 'este mes'}{point !== 'todos' ? ' en este punto' : ''}.
          {jump && <button className="font-bold text-brand-blue hover:underline" onClick={() => setAnchor(jump)}>Ir a {formatLong(jump).toLowerCase()} →</button>}
        </p>
      )}

      {/* grilla */}
      <div className="grid grid-cols-7 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200">
        {WEEKDAYS.map((w, i) => (
          <div key={w} className="bg-slate-50 px-2 py-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            {w}{mode === 'semana' && <button onClick={() => onDay(days[i])} title="Ver día" className={`ml-1.5 text-sm hover:underline ${days[i] === today ? 'text-white bg-brand-blue rounded-full px-1.5' : 'text-brand-navy'}`}>{fromKey(days[i]).getDate()}</button>}
          </div>
        ))}
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const out = mode === 'mes' && fromKey(d).getMonth() !== month;
          const max = mode === 'mes' ? 3 : 99;
          return (
            <div key={d} className={`min-w-0 p-1.5 space-y-1 ${mode === 'semana' ? (shown ? 'min-h-[320px]' : 'min-h-[140px]') : shown ? 'min-h-[112px]' : 'min-h-[64px]'} ${out ? 'bg-slate-50' : 'bg-white'} ${d === today ? 'ring-2 ring-inset ring-brand-blue/50' : ''}`}>
              {mode === 'mes' && (
                <button onClick={() => onDay(d)} className={`text-xs font-bold ${d === today ? 'text-white bg-brand-blue rounded-full px-1.5' : out ? 'text-slate-300' : 'text-brand-navy'} hover:underline`} title="Ver día">
                  {fromKey(d).getDate()}
                </button>
              )}
              {list.slice(0, max).map((e) => <Chip key={`${e.kind}-${e.o.id}`} e={e} compact={mode === 'mes'} onOpen={setSelected} />)}
              {list.length > max && (
                <button onClick={() => { setAnchor(d); setMode('semana'); }} className="text-[11px] font-bold text-brand-blue hover:underline">+{list.length - max} más</button>
              )}
              {mode === 'semana' && list.length === 0 && <p className="text-[11px] text-slate-300 text-center pt-4">—</p>}
            </div>
          );
        })}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? `Orden ${selected.id}` : ''}>
        {selected && <AdminOrderCard key={selected.id} o={all.find((x) => x.id === selected.id) ?? selected} defaultOpen />}
      </Modal>
    </section>
  );
}

export type CalView = 'lista' | CalMode;

/** Estado de la vista (Día/Lista ↔ Semana ↔ Mes), día de referencia y filtro por punto; la vista se recuerda por pestaña */
export function useCalView(tab: string) {
  const key = `valdiclean:calview:${tab}`;
  const [view, setV] = useState<CalView>(() => { try { const x = localStorage.getItem(key); return x === 'semana' || x === 'mes' ? x : 'lista'; } catch { return 'lista'; } });
  const [anchor, setAnchor] = useState(todayKey());
  const [point, setPoint] = useState<string>('todos');
  const setView = (x: CalView) => { setV(x); try { localStorage.setItem(key, x); } catch { /* */ } };
  return { view, setView, anchor, setAnchor, point, setPoint };
}

const POINT_OPTIONS = [{ v: 'todos', t: 'Todos' }, ...MEETING_POINTS.map((p) => ({ v: p as string, t: p.startsWith('Centro') ? 'Centro (Plaza de la República)' : 'Av. Ingeniero Raúl Sáez Sáez 1994' }))];

/**
 * Barra Día/Semana/Mes + filtro por punto (sólo escritorio).
 * Es un componente propio, a nivel de módulo: antes se creaba dentro del hook y cada actualización en
 * tiempo real reemplazaba los botones, por lo que un clic en ese instante se perdía.
 */
export function CalToolbar({ cal, listLabel }: { cal: ReturnType<typeof useCalView>; listLabel: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm" role="group" aria-label="Cambiar vista">
        {([['lista', listLabel], ['semana', 'Semana'], ['mes', 'Mes']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => cal.setView(id)} aria-pressed={cal.view === id}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-bold ${cal.view === id ? 'bg-brand-blue text-white' : 'text-slate-600 hover:bg-brand-bg'}`}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por punto de encuentro">
        <MapPin size={14} className="text-slate-400" />
        {POINT_OPTIONS.map(({ v, t }) => (
          <button key={v} type="button" onClick={() => cal.setPoint(v)} aria-pressed={cal.point === v}
            className={`rounded-full px-3 py-1.5 text-xs font-bold border ${cal.point === v ? 'bg-brand-navy text-white border-brand-navy' : 'bg-white text-slate-600 border-slate-200 hover:bg-brand-bg'}`}>{t}</button>
        ))}
      </div>
    </div>
  );
}
