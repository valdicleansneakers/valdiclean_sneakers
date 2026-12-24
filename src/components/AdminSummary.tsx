import { ChevronLeft, ChevronRight, Minus, Plus, ShoppingBag, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import type { Expense, ExpenseCategory, ExtraId, ServiceId } from '../types';
import { formatCLP, formatShort } from '../lib/format';
import { useRemoteStatus } from '../lib/remote';
import {
  BAG_PRICE, defaultExpenseDate, EXPENSE_LABEL, EXTRA_SHORT, FREE_CATEGORIES, MATERIAL_LABEL, monthLabel, monthStats, shiftMonth,
} from '../lib/stats';
import { addExpense, deleteExpense, useAppState } from '../lib/store';
import { ConfirmDialog } from './ui';
import { SatisfactionCard } from './Rating';
import { useRatings } from '../lib/ratings';

type Notify = (m: string, k?: 'ok' | 'error') => void;

/** Monto con puntos mientras se escribe: "12500" → "12.500" */
const withDots = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs"><span className="text-slate-600">{label}</span><span className="font-bold text-brand-navy tabular-nums">{value}</span></div>
      <div className="h-2 rounded-full bg-slate-100 mt-1 overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color }} />
      </div>
    </div>
  );
}

export default function AdminSummary({ notify }: { notify: Notify }) {
  const state = useAppState();
  const remote = useRemoteStatus();
  const now = new Date();
  const [{ y, m }, setYM] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const st = monthStats(state, y, m);
  const ratings = useRatings();
  const isCurrent = y === now.getFullYear() && m === now.getMonth();

  // bolsas
  const [bags, setBags] = useState(1);
  const [bagDate, setBagDate] = useState('');
  // monto libre
  const [cat, setCat] = useState<ExpenseCategory>('cloro');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [freeDate, setFreeDate] = useState('');
  const [toDelete, setToDelete] = useState<Expense | null>(null);

  const dateFor = (d: string) => d || defaultExpenseDate(y, m);
  const monthMin = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const monthMax = `${y}-${String(m + 1).padStart(2, '0')}-${String(new Date(y, m + 1, 0).getDate()).padStart(2, '0')}`;
  const go = (d: number) => { setYM(shiftMonth(y, m, d)); setBagDate(''); setFreeDate(''); };

  const saveBags = () => {
    if (bags < 1) return;
    addExpense({ date: dateFor(bagDate), category: 'bolsas', qty: bags, amount: BAG_PRICE * bags });
    notify(`Gasto registrado: ${bags} bolsa${bags > 1 ? 's' : ''} · ${formatCLP(BAG_PRICE * bags)}`);
    setBags(1);
  };
  const saveFree = () => {
    const n = parseInt(amount.replace(/\D/g, ''), 10);
    if (!n) { notify('Escribe el monto del gasto', 'error'); return; }
    addExpense({ date: dateFor(freeDate), category: cat, amount: n, ...(note.trim() ? { note: note.trim() } : {}) });
    notify(`Gasto registrado: ${EXPENSE_LABEL[cat]} · ${formatCLP(n)}`);
    setAmount(''); setNote('');
  };

  const maxService = Math.max(1, ...Object.values(st.byService));
  const maxExtra = Math.max(1, ...Object.values(st.byExtra));
  const maxCat = Math.max(1, ...Object.values(st.byCategory).map((v) => v ?? 0));

  return (
    <div className="space-y-3">
      {/* selector de mes/año */}
      <div className="card p-2 flex items-center gap-1">
        <button className="p-2 rounded-full hover:bg-slate-100" onClick={() => go(-1)} aria-label="Mes anterior"><ChevronLeft size={20} /></button>
        <div className="flex-1 text-center">
          <p className="font-extrabold text-brand-navy">{monthLabel(y, m)}</p>
          {!isCurrent && <button className="text-[11px] font-semibold text-brand-blue" onClick={() => setYM({ y: now.getFullYear(), m: now.getMonth() })}>Ir al mes actual</button>}
        </div>
        <button className="p-2 rounded-full hover:bg-slate-100" onClick={() => go(1)} aria-label="Mes siguiente"><ChevronRight size={20} /></button>
      </div>

      {/* balance */}
      <div className={`rounded-2xl p-4 text-white ${st.net >= 0 ? 'bg-gradient-to-br from-brand-navy to-brand-blue' : 'bg-gradient-to-br from-red-700 to-red-500'}`}>
        <p className="text-[11px] uppercase tracking-wider font-bold text-white/75">Ganancia neta del mes</p>
        <p className="text-3xl font-black tabular-nums">{formatCLP(st.net)}</p>
        <p className="text-xs text-white/75">Ingresos − gastos · {st.orders} pedido{st.orders !== 1 ? 's' : ''} · {st.pairs} par{st.pairs !== 1 ? 'es' : ''}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="card p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1"><TrendingUp size={13} className="text-emerald-600" /> Ingresos</p>
          <p className="text-lg font-black text-emerald-700 tabular-nums">{formatCLP(st.income)}</p>
          <p className="text-[10px] text-slate-500 leading-snug">Cobrado {formatCLP(st.paid)}<br />Por cobrar {formatCLP(st.pending)}</p>
        </div>
        <div className="card p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1"><TrendingDown size={13} className="text-red-600" /> Gastos</p>
          <p className="text-lg font-black text-red-600 tabular-nums">{formatCLP(st.spent)}</p>
          <p className="text-[10px] text-slate-500 leading-snug">{st.expenses.length} registro{st.expenses.length !== 1 ? 's' : ''}<br />{st.bags} bolsa{st.bags !== 1 ? 's' : ''}</p>
        </div>
      </div>
      <p className="text-[11px] text-slate-400 -mt-1">Ingresos: total de los pedidos no cancelados cuyo día de limpieza cae en el mes.</p>

      {/* desglose de pares */}
      <div className="card p-4 space-y-3">
        <p className="font-extrabold text-brand-navy">Pares limpiados · {st.pairs}</p>
        <div className="space-y-2">
          {(Object.keys(MATERIAL_LABEL) as ServiceId[]).map((s) => <Bar key={s} label={MATERIAL_LABEL[s]} value={st.byService[s]} max={maxService} color="#1B6EC2" />)}
        </div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pt-1">Extras aplicados</p>
        <div className="space-y-2">
          {(Object.keys(EXTRA_SHORT) as ExtraId[]).map((e) => <Bar key={e} label={EXTRA_SHORT[e]} value={st.byExtra[e]} max={maxExtra} color="#F5B727" />)}
        </div>
      </div>

      {/* registro de gastos */}
      <div className="card p-4 space-y-3">
        <p className="font-extrabold text-brand-navy flex items-center gap-1.5"><Wallet size={17} className="text-brand-blue" /> Registrar gasto</p>
        {remote.mode === 'owner' && remote.expensesOnline === false && (
          <p className="text-[11px] text-[#7a5600] bg-brand-amber/10 border border-brand-amber/40 rounded-lg p-2">
            Para guardar los gastos en línea, ejecuta <b>supabase/002_gastos_y_motivacion.sql</b>. Mientras tanto quedan en este dispositivo.
          </p>
        )}

        {/* bolsas: contador */}
        <div className="rounded-xl bg-brand-bg p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-brand-navy flex items-center gap-1.5"><ShoppingBag size={15} /> Bolsas <span className="font-normal text-slate-500">{formatCLP(BAG_PRICE)} c/u</span></p>
            <div className="inline-flex items-center rounded-full border-2 border-brand-blue bg-white">
              <button className="w-9 h-9 grid place-items-center text-brand-navy disabled:text-slate-300" disabled={bags <= 1} onClick={() => setBags(bags - 1)} aria-label="Una bolsa menos"><Minus size={16} /></button>
              <input className="w-10 text-center font-black tabular-nums text-brand-navy bg-transparent outline-none" inputMode="numeric" aria-label="Cantidad de bolsas"
                value={bags} onChange={(e) => setBags(Math.min(999, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))} onBlur={() => bags < 1 && setBags(1)} />
              <button className="w-9 h-9 grid place-items-center rounded-full bg-brand-blue text-white" onClick={() => setBags(Math.min(999, bags + 1))} aria-label="Una bolsa más"><Plus size={16} /></button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input type="date" className="input py-2 text-sm flex-1 min-w-0" min={monthMin} max={monthMax} value={dateFor(bagDate)} onChange={(e) => setBagDate(e.target.value)} aria-label="Fecha de las bolsas" />
            <button className="btn-primary py-2 px-3 text-sm shrink-0" disabled={bags < 1} onClick={saveBags}>{formatCLP(BAG_PRICE)} × {bags} = {formatCLP(BAG_PRICE * bags)}</button>
          </div>
        </div>

        {/* monto libre por categoría */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de gasto">
            {FREE_CATEGORIES.map((c) => (
              <button key={c} role="radio" aria-checked={cat === c} onClick={() => setCat(c)}
                className={`rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${cat === c ? 'bg-brand-navy border-brand-navy text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
                {EXPENSE_LABEL[c]}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">$</span>
              <input className="input pl-7 py-2.5 font-bold tabular-nums" inputMode="numeric" placeholder="Monto" aria-label={`Monto ${EXPENSE_LABEL[cat]}`}
                value={withDots(amount)} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 9))}
                onKeyDown={(e) => e.key === 'Enter' && saveFree()} />
            </div>
            <input type="date" className="input py-2.5 text-sm w-[9.5rem] shrink-0" min={monthMin} max={monthMax} value={dateFor(freeDate)} onChange={(e) => setFreeDate(e.target.value)} aria-label="Fecha del gasto" />
          </div>
          <input className="input py-2 text-sm" maxLength={60} placeholder="Nota (opcional), ej. bidón 5 L" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn-navy w-full py-2.5 text-sm" disabled={!amount} onClick={saveFree}>Agregar {EXPENSE_LABEL[cat]}{amount ? ` · ${formatCLP(parseInt(amount, 10))}` : ''}</button>
        </div>
      </div>

      {/* gastos del mes */}
      <div className="card p-4 space-y-3">
        <p className="font-extrabold text-brand-navy">Gastos de {monthLabel(y, m).toLowerCase()} · {formatCLP(st.spent)}</p>
        {Object.keys(st.byCategory).length > 0 && (
          <div className="space-y-2">
            {(Object.entries(st.byCategory) as [ExpenseCategory, number][]).sort((a, b) => b[1] - a[1]).map(([c, v]) => (
              <div key={c}>
                <div className="flex justify-between text-xs"><span className="text-slate-600">{EXPENSE_LABEL[c]}</span><span className="font-bold text-brand-navy tabular-nums">{formatCLP(v)}</span></div>
                <div className="h-2 rounded-full bg-slate-100 mt-1 overflow-hidden"><div className="h-full rounded-full bg-red-400" style={{ width: `${(v / maxCat) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        )}
        <ul className="divide-y divide-slate-100">
          {st.expenses.map((e) => (
            <li key={e.id} className="flex items-center gap-2 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-brand-navy truncate">{EXPENSE_LABEL[e.category]}{e.category === 'bolsas' && e.qty ? ` × ${e.qty}` : ''}</p>
                <p className="text-[11px] text-slate-500 truncate">{formatShort(e.date)}{e.note ? ` · ${e.note}` : ''}</p>
              </div>
              <span className="font-bold text-sm text-brand-navy tabular-nums">{formatCLP(e.amount)}</span>
              <button className="p-1.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50" onClick={() => setToDelete(e)} aria-label={`Eliminar gasto ${EXPENSE_LABEL[e.category]} ${formatCLP(e.amount)}`}><X size={16} /></button>
            </li>
          ))}
          {st.expenses.length === 0 && <li className="py-2 text-sm text-slate-400">Sin gastos registrados este mes.</li>}
        </ul>
      </div>

      <SatisfactionCard data={ratings} orderName={(id) => { const o = state.orders.find((x) => x.id === id); return o ? `${o.customerName.split(' ')[0]} · ${id}` : id; }} />

      <ConfirmDialog open={!!toDelete} title="Eliminar gasto"
        message={toDelete && <>¿Eliminar <b>{EXPENSE_LABEL[toDelete.category]}</b> de {formatCLP(toDelete.amount)} ({formatShort(toDelete.date)})?</>}
        onCancel={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) { deleteExpense(toDelete.id); notify('Gasto eliminado'); } setToDelete(null); }} />
    </div>
  );
}
