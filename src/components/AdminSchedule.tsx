import { CalendarX2, ChevronDown, Copy, GraduationCap, MapPin, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DateOverride, DaySchedule, TimeBlock } from '../types';
import { MEETING_POINTS, shortPoint } from '../lib/catalog';
import { formatLong, fromKey, todayKey } from '../lib/format';
import {
  AFTERNOON_BLOCK, blockLabel, INTERNADO_BLOCK, MORNING_BLOCK, newBlock, SAFE_BLOCK, validBlock,
} from '../lib/schedule';
import { getState, reviewCount, updateSettings, useAppState } from '../lib/store';

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // lunes primero

type Notify = (m: string, k?: 'ok' | 'error') => void;

/** Horas en formato 24 h cada 30 min (07:00–23:30): se ve igual en cualquier celular */
const TIMES = Array.from({ length: 34 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
function TimeSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const opts = TIMES.includes(value) ? TIMES : [...TIMES, value].sort();
  return (
    <select aria-label={label} className="input py-1 px-1.5 text-sm flex-1 min-w-0 tabular-nums" value={value} onChange={(e) => onChange(e.target.value)}>
      {opts.map((t) => <option key={t} value={t}>{t}</option>)}
    </select>
  );
}

/** Guarda un cambio de horario y avisa si quedaron reservas para revisar con el cliente */
function saveSchedule(patch: Parameters<typeof updateSettings>[0], notify: Notify, okMsg?: string) {
  const before = reviewCount(getState());
  updateSettings(patch);
  const added = reviewCount(getState()) - before;
  if (added > 0) notify(`${okMsg ? okMsg + ' · ' : ''}${added} reserva(s) marcadas: “Revisar horario con cliente” (ver Pedidos)`, 'error');
  else if (okMsg) notify(okMsg);
}

/** Editor de bloques horarios (recepción o entrega) */
function BlockEditor({ title, blocks, onChange, unit }: {
  title: string; blocks: TimeBlock[]; onChange: (b: TimeBlock[]) => void; unit: 'pares' | 'ordenes';
}) {
  const has = (s: string, e: string) => blocks.some((b) => b.start === s && b.end === e);
  const add = (s: string, e: string) => onChange([...blocks, newBlock(s, e)].sort((a, b) => a.start.localeCompare(b.start)));
  const upd = (id: string, patch: Partial<TimeBlock>) => onChange(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-brand-blue mb-1">{title}</p>
      <div className="space-y-1.5">
        {blocks.map((b) => (
          <div key={b.id} className={`flex items-center gap-1.5 rounded-lg p-1.5 ${validBlock(b) ? 'bg-brand-bg' : 'bg-red-50 ring-1 ring-red-200'}`}>
            <TimeSelect label="Inicio" value={b.start} onChange={(v) => upd(b.id, { start: v })} />
            <span className="text-slate-400">–</span>
            <TimeSelect label="Término" value={b.end} onChange={(v) => upd(b.id, { end: v })} />
            <input type="number" min={0} inputMode="numeric" aria-label={`Tope de ${unit} (opcional)`} placeholder="Tope"
              className="input py-1 px-1.5 text-sm w-[3.6rem] shrink-0" value={b.capacity ?? ''}
              onChange={(e) => { const n = Number(e.target.value); upd(b.id, { capacity: e.target.value && n > 0 ? n : undefined }); }} />
            <button className="shrink-0 p-1 text-slate-400 hover:text-red-500" onClick={() => onChange(blocks.filter((x) => x.id !== b.id))} aria-label={`Quitar ${blockLabel(b)}`}><Trash2 size={15} /></button>
          </div>
        ))}
        {blocks.length === 0 && <p className="text-xs text-slate-400">Sin bloques: ese día no se recibe/entrega.</p>}
        {blocks.some((b) => !validBlock(b)) && <p className="text-[11px] text-red-600">La hora de término debe ser posterior al inicio.</p>}
      </div>
      <div className="flex flex-wrap gap-1 mt-1.5">
        {[SAFE_BLOCK, MORNING_BLOCK, AFTERNOON_BLOCK].map(([s, e]) => !has(s, e) && (
          <button key={s + e} className="chip bg-white border border-slate-200 text-brand-navy" onClick={() => add(s, e)}><Plus size={11} /> {s}–{e}</button>
        ))}
        <button className="chip bg-white border border-dashed border-slate-300 text-slate-500" onClick={() => add('10:00', '11:00')}><Plus size={11} /> Otro</button>
      </div>
    </div>
  );
}

function DayCard({ d, day, onChange, unit }: { d: number; day: DaySchedule; onChange: (x: DaySchedule) => void; unit: 'pares' | 'ordenes' }) {
  const [open, setOpen] = useState(false);
  const summary = day.open
    ? `Recibe ${day.reception.map(blockLabel).join(', ') || '—'} · Entrega ${day.delivery.map(blockLabel).join(', ') || '—'}`
    : 'Cerrado';
  return (
    <div className={`card p-3 ${day.open ? '' : 'bg-slate-50'}`}>
      <div className="flex items-center gap-2">
        <button className="flex-1 min-w-0 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <p className="font-bold text-brand-navy flex items-center gap-1">{DAY_NAMES[d]} <ChevronDown size={15} className={`text-slate-400 transition ${open ? 'rotate-180' : ''}`} /></p>
          <p className="text-[11px] text-slate-500 truncate">{summary}{day.open && ` · ${shortPoint(day.defaultPoint)}`}</p>
        </button>
        <button role="switch" aria-checked={day.open} aria-label={`${DAY_NAMES[d]}: ${day.open ? 'activo' : 'cerrado'}`}
          onClick={() => onChange(day.open ? { ...day, open: false } : { ...day, open: true, reception: day.reception.length ? day.reception : [newBlock(...SAFE_BLOCK)], delivery: day.delivery.length ? day.delivery : [newBlock(...SAFE_BLOCK)] })}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${day.open ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>
          {day.open ? 'Activo' : 'Cerrado'}
        </button>
      </div>
      {open && day.open && (
        <div className="mt-3 space-y-3 animate-fade-up">
          <BlockEditor title="Recepción (cuando es T-1)" blocks={day.reception} unit={unit} onChange={(reception) => onChange({ ...day, reception })} />
          <button className="chip bg-brand-blue/10 text-brand-blue" onClick={() => onChange({ ...day, delivery: day.reception.map((b) => ({ ...b, id: newBlock(b.start, b.end).id })) })}>
            <Copy size={11} /> Copiar recepción → entrega
          </button>
          <BlockEditor title="Entrega (cuando es T+1)" blocks={day.delivery} unit={unit} onChange={(delivery) => onChange({ ...day, delivery })} />
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-blue flex items-center gap-1"><MapPin size={11} /> Punto por defecto</span>
            <select className="input py-2 text-sm mt-1" value={day.defaultPoint} onChange={(e) => onChange({ ...day, defaultPoint: e.target.value })}>
              {MEETING_POINTS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

/** Excepciones por fecha */
function Overrides({ notify }: { notify: Notify }) {
  const { settings } = useAppState();
  const today = todayKey();
  const [date, setDate] = useState('');
  const [mode, setMode] = useState<'closed' | 'special'>('closed');
  const [rec, setRec] = useState<TimeBlock[]>([]);
  const [del, setDel] = useState<TimeBlock[]>([]);
  const [note, setNote] = useState('');
  const [showPast, setShowPast] = useState(false);
  const entries = Object.entries(settings.overrides).sort(([a], [b]) => a.localeCompare(b));
  const list = entries.filter(([k]) => showPast || k >= today);

  const pickDate = (k: string) => {
    setDate(k);
    if (k) {
      const w = settings.weekly[fromKey(k).getDay()];
      const base = w.reception.length ? w.reception : [newBlock(...SAFE_BLOCK)];
      setRec(base.map((b) => newBlock(b.start, b.end, b.capacity)));
      setDel((w.delivery.length ? w.delivery : [newBlock(...SAFE_BLOCK)]).map((b) => newBlock(b.start, b.end, b.capacity)));
    }
  };
  const save = () => {
    if (!date) return;
    const ov: DateOverride = mode === 'closed' ? { closed: true, note: note.trim() || undefined } : { closed: false, reception: rec, delivery: del, note: note.trim() || undefined };
    saveSchedule({ overrides: { ...settings.overrides, [date]: ov } }, notify, `Excepción guardada para ${formatLong(date)}`);
    setDate(''); setNote('');
  };
  const remove = (k: string) => {
    const next = { ...settings.overrides };
    delete next[k];
    saveSchedule({ overrides: next }, notify);
  };

  return (
    <div className="card p-3.5 space-y-3">
      <div>
        <p className="font-extrabold text-brand-navy flex items-center gap-1.5"><CalendarX2 size={17} className="text-brand-blue" /> Excepciones por fecha</p>
        <p className="text-xs text-slate-500">Pisan la grilla semanal sólo ese día: día libre o una franja especial.</p>
      </div>
      <div className="space-y-2 rounded-xl bg-brand-bg p-2.5">
        <input type="date" className="input py-2 text-sm" min={today} value={date} onChange={(e) => pickDate(e.target.value)} aria-label="Fecha de la excepción" />
        {date && (
          <>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup">
              {([['closed', 'Día libre / bloqueo'], ['special', 'Franja especial']] as const).map(([m, l]) => (
                <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                  className={`rounded-lg py-2 text-xs font-bold border-2 ${mode === m ? 'border-brand-blue bg-brand-blue text-white' : 'border-slate-200 bg-white text-brand-navy'}`}>{l}</button>
              ))}
            </div>
            {mode === 'special' && (
              <div className="space-y-2.5">
                <BlockEditor title="Recepción ese día" blocks={rec} onChange={setRec} unit={settings.blockCapacityUnit} />
                <BlockEditor title="Entrega ese día" blocks={del} onChange={setDel} unit={settings.blockCapacityUnit} />
              </div>
            )}
            <input className="input py-2 text-sm" maxLength={80} placeholder="Nota (opcional), ej. Turno en el hospital" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn-navy w-full py-2 text-sm" disabled={mode === 'special' && [...rec, ...del].some((b) => !validBlock(b))} onClick={save}>Guardar excepción · {formatLong(date)}</button>
          </>
        )}
      </div>
      <ul className="space-y-1.5">
        {list.map(([k, o]) => (
          <li key={k} className={`flex items-start gap-2 rounded-lg p-2 text-xs ${o.closed ? 'bg-red-50' : 'bg-brand-cyan/10'} ${k < today ? 'opacity-50' : ''}`}>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-brand-navy">{formatLong(k)}</p>
              <p className="text-slate-600">{o.closed ? 'Día libre (cerrado)' : `Recibe ${(o.reception ?? []).map(blockLabel).join(', ') || '—'} · Entrega ${(o.delivery ?? []).map(blockLabel).join(', ') || '—'}`}</p>
              {o.note && <p className="text-slate-500">📌 {o.note}</p>}
            </div>
            <button className="p-1 text-slate-400 hover:text-red-500" onClick={() => remove(k)} aria-label={`Quitar excepción ${k}`}><Trash2 size={15} /></button>
          </li>
        ))}
        {list.length === 0 && <li className="text-xs text-slate-400">Sin excepciones próximas.</li>}
      </ul>
      {entries.some(([k]) => k < today) && (
        <button className="text-[11px] font-semibold text-brand-blue" onClick={() => setShowPast(!showPast)}>{showPast ? 'Ocultar pasadas' : 'Ver pasadas'}</button>
      )}
    </div>
  );
}

export default function AdminSchedule({ notify }: { notify: Notify }) {
  const { settings } = useAppState();
  const setDay = (d: number, day: DaySchedule) => saveSchedule({ weekly: settings.weekly.map((x, i) => (i === d ? day : x)) }, notify);
  const applyAll = ([s, e]: [string, string], label: string) => {
    if (!window.confirm(`¿Aplicar ${s}–${e} a recepción y entrega de todos los días activos? (${label})`)) return;
    saveSchedule({ weekly: settings.weekly.map((day) => (day.open ? { ...day, reception: [newBlock(s, e)], delivery: [newBlock(s, e)] } : day)) }, notify, `${label} aplicada`);
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">Define cuándo recibes (T-1) y entregas (T+1). La limpieza (T) sigue con tope de <b className="text-brand-navy">{settings.dailyCapacity} pares por día</b>.</p>

      <div className="grid grid-cols-2 gap-2">
        <button className="btn py-2.5 text-sm text-white bg-brand-navy" onClick={() => applyAll(INTERNADO_BLOCK, 'Semana de internado')}>
          <GraduationCap size={16} /> Semana de internado
        </button>
        <button className="btn-ghost py-2.5 text-sm" onClick={() => applyAll(SAFE_BLOCK, 'Semana base')}>
          <RotateCcw size={15} /> Semana base
        </button>
      </div>
      <p className="text-[11px] text-slate-400 -mt-1">“Semana de internado” deja sólo 17:00–21:00 en todos los días activos; “Semana base” vuelve a 17:00–20:00.</p>

      <div className="card p-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-brand-navy">Tope por bloque horario</p>
          <p className="text-[11px] text-slate-500">Opcional: escribe el tope en cada bloque. Cuenta…</p>
        </div>
        <div className="inline-flex rounded-full bg-brand-bg p-1 shrink-0" role="radiogroup">
          {(['pares', 'ordenes'] as const).map((u) => (
            <button key={u} role="radio" aria-checked={settings.blockCapacityUnit === u} onClick={() => saveSchedule({ blockCapacityUnit: u }, notify)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold ${settings.blockCapacityUnit === u ? 'bg-brand-blue text-white' : 'text-slate-500'}`}>{u === 'pares' ? 'Pares' : 'Órdenes'}</button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {ORDER.map((d) => <DayCard key={d} d={d} day={settings.weekly[d]} unit={settings.blockCapacityUnit} onChange={(x) => setDay(d, x)} />)}
      </div>

      <Overrides notify={notify} />
      <p className="text-[11px] text-slate-400">Si cambias un horario que ya tenía reservas, esas órdenes no se borran: quedan marcadas “Revisar horario con cliente” en Pedidos.</p>
    </div>
  );
}
