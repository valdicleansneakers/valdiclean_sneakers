import { AtSign, BarChart3, ChevronLeft, Clock, X, ChevronRight, Delete, Images, MapPin, Download, Gift, LogOut, MessageCircle, Minus, PackageCheck, Plus, Search, Settings as Cog, Sparkles, Truck, Upload, Users, ClipboardList, CalendarDays, RotateCcw } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Customer, Order, OrderStatus } from '../types';
import { MEETING_POINTS, shortPoint, STAMPS_FOR_FREE } from '../lib/catalog';
import { addDays, formatCLP, formatLong, formatPhone, formatShort, fromKey, instagramProfileUrl, normalizeInstagram, toKey, todayKey } from '../lib/format';
import { isOpenDate, usedOn } from '../lib/schedule';
import { STATUS_CHOICES, STATUS_LABEL, STATUS_SHORT } from '../lib/status';
import { addCompletedOrderManual, exportJSON, grantFreeCredit, markRedeemed, removeCompletedOrderManual, importJSON, resetDemo, reviewCount, updateSettings, useAppState, deleteCustomer } from '../lib/store';
import { whatsappLink } from '../lib/whatsapp';
import LoyaltyCard from './LoyaltyCard';
import AdminOrderCard from './AdminOrderCard';
import AdminSchedule from './AdminSchedule';
import AdminSummary from './AdminSummary';
import { RatingsContext, useOwnerRatings } from '../lib/ratings';
import OwnerMotivation from './OwnerMotivation';
import OwnerInbox from './OwnerInbox';
import AdminCalendar, { atPoint, CalToolbar, useCalView } from './AdminCalendar';
import { useIsDesktop } from '../lib/useIsDesktop';
import { balanceOf, paidOf } from '../lib/payment';
import { CloudSettings, OwnerLogin, SyncChip } from './AdminCloud';
import { remoteEnabled, useRemoteStatus } from '../lib/remote';
import { BrandIcon } from './Brand';
import AdminResults from './AdminResults';
import { ConfirmDialog, Toast } from './ui';

const SESSION_KEY = 'valdiclean:admin';

/* ---------------- PIN ---------------- */
function PinGate({ onOk }: { onOk: () => void }) {
  const { adminPin } = useAppState().settings;
  const [pin, setPin] = useState('');
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (pin.length === adminPin.length) {
      if (pin === adminPin) { try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* */ } onOk(); }
      else { setErr(true); setTimeout(() => { setPin(''); setErr(false); }, 600); }
    }
  }, [pin, adminPin, onOk]);
  const press = (d: string) => setPin((p) => (p.length < adminPin.length ? p + d : p));
  return (
    <div className="max-w-xs mx-auto text-center py-8 animate-fade-up">
      <BrandIcon size="lg" className="mx-auto mb-3" />
      <h2 className="section-title">Panel del dueño</h2>
      <p className="text-sm text-slate-500">Ingresa tu PIN</p>
      <div className={`flex justify-center gap-3 my-6 ${err ? 'animate-[pop_.3s]' : ''}`}>
        {Array.from({ length: adminPin.length }).map((_, i) => (
          <span key={i} className={`w-4 h-4 rounded-full transition ${err ? 'bg-red-500' : i < pin.length ? 'bg-brand-blue scale-110' : 'bg-slate-200'}`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} onClick={() => press(d)} className="h-16 rounded-2xl bg-white shadow-card text-2xl font-bold text-brand-navy active:bg-brand-blue/10">{d}</button>
        ))}
        <span />
        <button onClick={() => press('0')} className="h-16 rounded-2xl bg-white shadow-card text-2xl font-bold text-brand-navy active:bg-brand-blue/10">0</button>
        <button onClick={() => setPin((p) => p.slice(0, -1))} className="h-16 rounded-2xl grid place-items-center text-slate-500" aria-label="Borrar"><Delete /></button>
      </div>
      <p className="text-xs text-slate-400 mt-6">PIN de demostración: 1234 (cámbialo en Ajustes)</p>
    </div>
  );
}


/** Cuántos pedidos van a cada punto de encuentro */
function PointCounts({ list, field }: { list: Order[]; field: 'receptionPoint' | 'deliveryPoint' }) {
  if (!list.length) return null;
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {MEETING_POINTS.map((p) => {
        const n = list.filter((o) => o[field] === p).length;
        return n ? <span key={p} className="chip bg-brand-blue/10 text-brand-blue"><MapPin size={11} />{shortPoint(p)}: {n}</span> : null;
      })}
    </span>
  );
}

/* ---------------- Agenda del día ---------------- */
function DayView() {
  const desktop = useIsDesktop();
  const cal = useCalView('agenda');
  const state = useAppState();
  // en celular: sólo la vista Día, sin selector ni filtro (igual que siempre)
  if (!desktop) return <DayList day={cal.anchor} setDay={cal.setAnchor} point="todos" desktop={false} />;
  return (
    <div className="space-y-4">
      <CalToolbar cal={cal} listLabel="Día" />
      {cal.view === 'lista'
        ? <DayList day={cal.anchor} setDay={cal.setAnchor} point={cal.point} desktop />
        : <AdminCalendar orders={state.orders} mode={cal.view} setMode={cal.setView} anchor={cal.anchor} setAnchor={cal.setAnchor} point={cal.point}
            onDay={(k) => { cal.setAnchor(k); cal.setView('lista'); }} />}
    </div>
  );
}
function DayList({ day, setDay, point, desktop }: { day: string; setDay: (k: string) => void; point: string; desktop: boolean }) {
  const state = useAppState();
  const days = useMemo(() => Array.from({ length: 15 }, (_, i) => toKey(addDays(fromKey(day), i - 7))), [day]);
  const active = state.orders.filter((o) => o.status !== 'cancelado');
  const reception = active.filter((o) => o.receptionDate === day && (point === 'todos' || o.receptionPoint === point));
  const cleaning = active.filter((o) => o.cleaningDate === day && atPoint(o, point));
  const delivery = active.filter((o) => o.deliveryDate === day && (point === 'todos' || o.deliveryPoint === point));
  const used = usedOn(state, day);
  const cap = state.settings.dailyCapacity;
  const toCollect = [...new Map([...reception, ...delivery].map((o) => [o.id, o])).values()].reduce((s, o) => s + balanceOf(o), 0);
  const income = delivery.reduce((s, o) => s + paidOf(o), 0);
  /** PC y día sin nada: una sola línea en vez de tres bloques vacíos, con salto al próximo día con pedidos */
  const emptyDay = desktop && !reception.length && !cleaning.length && !delivery.length;
  const nextBusy = emptyDay
    ? active.filter((o) => atPoint(o, point)).flatMap((o) => [o.receptionDate, o.cleaningDate, o.deliveryDate]).filter((k) => k > day).sort()[0]
    : undefined;
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => { stripRef.current?.querySelector('[data-sel="1"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [day]);

  const Section = ({ title, icon: I, list, hl, extra }: { title: string; icon: typeof Truck; list: Order[]; hl: 'reception' | 'cleaning' | 'delivery'; extra?: ReactNode }) => (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-extrabold text-brand-navy flex items-center gap-2"><I size={18} className="text-brand-blue" /> {title} <span className="chip bg-slate-100 text-slate-600">{list.length}</span></h3>
        {extra}
      </div>
      {list.length === 0 ? <p className="text-sm text-slate-400 card p-3 text-center">Sin pedidos</p> : list.map((o) => <AdminOrderCard key={o.id} o={o} highlight={hl} />)}
    </section>
  );

  return (
    <div className="space-y-4 lg:max-w-3xl">
      <div className="flex items-center gap-1">
        <button className="p-2" onClick={() => setDay(toKey(addDays(fromKey(day), -1)))} aria-label="Día anterior"><ChevronLeft /></button>
        <div ref={stripRef} className="flex-1 flex gap-1.5 overflow-x-auto no-scrollbar snap-x">
          {days.map((k) => {
            const u = usedOn(state, k);
            return (
              <button key={k} data-sel={k === day ? '1' : '0'} onClick={() => setDay(k)}
                className={`snap-center flex-shrink-0 w-14 rounded-xl py-1.5 text-center transition ${k === day ? 'bg-brand-navy text-white' : 'bg-white shadow-card text-brand-navy'}`}>
                <p className="text-[10px] uppercase">{formatShort(k).split(' ')[0]}</p>
                <p className="font-black">{fromKey(k).getDate()}</p>
                <p className={`text-[9px] font-bold ${!isOpenDate(state.settings, k) ? 'text-slate-400' : k === day ? 'text-brand-cyan' : u >= cap ? 'text-red-500' : 'text-brand-cyan'}`}>{!isOpenDate(state.settings, k) ? 'Cerrado' : `${u}/${cap}`}</p>
              </button>
            );
          })}
        </div>
        <button className="p-2" onClick={() => setDay(toKey(addDays(fromKey(day), 1)))} aria-label="Día siguiente"><ChevronRight /></button>
      </div>
      <div className="flex items-center justify-between">
        <p className="font-bold text-brand-navy">{formatLong(day)}</p>
        {day !== todayKey() && <button className="text-sm font-semibold text-brand-blue" onClick={() => setDay(todayKey())}>Hoy</button>}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="card p-3"><p className="text-[11px] text-slate-500">Cupos limpieza</p><p className={`text-xl font-black ${used >= cap ? 'text-red-500' : 'text-brand-navy'}`}>{used}/{cap}</p>
          <div className="h-1.5 bg-slate-100 rounded mt-1"><div className="h-full rounded bg-brand-cyan transition-all" style={{ width: `${Math.min(100, (used / cap) * 100)}%` }} /></div></div>
        <div className="card p-3"><p className="text-[11px] text-slate-500">Por cobrar</p><p className="text-lg font-black text-[#a77400]">{formatCLP(toCollect)}</p></div>
        <div className="card p-3"><p className="text-[11px] text-slate-500">Ingresos del día</p><p className="text-lg font-black text-emerald-600">{formatCLP(income)}</p></div>
      </div>

      {emptyDay ? (
        <p className="card p-4 text-sm text-slate-500 flex flex-wrap items-center gap-2" role="status">
          Sin recepciones, limpiezas ni entregas este día{point !== 'todos' ? ` en ${shortPoint(point)}` : ''}.
          {nextBusy && <button className="font-bold text-brand-blue hover:underline" onClick={() => setDay(nextBusy)}>Próximo con pedidos: {formatLong(nextBusy).toLowerCase()} →</button>}
        </p>
      ) : (<>
      <Section title="Recepción (T-1)" icon={PackageCheck} list={reception} hl="reception" extra={<PointCounts list={reception} field="receptionPoint" />} />
      <Section title="Limpieza (T)" icon={Sparkles} list={cleaning} hl="cleaning"
        extra={<span className={`chip ${used >= cap ? 'bg-red-100 text-red-600' : 'bg-brand-cyan/15 text-brand-blue'}`}>{used}/{cap} pares</span>} />
      <Section title="Entrega (T+1)" icon={Truck} list={delivery} hl="delivery" extra={<PointCounts list={delivery} field="deliveryPoint" />} />
      </>)}
    </div>
  );
}

/* ---------------- Pedidos ---------------- */
function OrdersView() {
  const state = useAppState();
  const desktop = useIsDesktop();
  const cal = useCalView('pedidos');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<OrderStatus | 'todos' | 'activos' | 'revisar'>('activos');
  const toReview = reviewCount(state);
  const list = state.orders
    .filter((o) => status === 'todos' || (status === 'activos' ? !['entregado', 'cancelado'].includes(o.status) : status === 'revisar' ? !!o.scheduleReview && !['entregado', 'cancelado'].includes(o.status) : o.status === status))
    .filter((o) => !desktop || atPoint(o, cal.point))
    .filter((o) => { const t = q.toLowerCase(); return !t || o.id.toLowerCase().includes(t) || o.customerName.toLowerCase().includes(t) || o.phone.includes(t.replace(/\D/g, '') || '§') || (!!o.instagram && o.instagram.includes(normalizeInstagram(t).slice(1) || '§')); })
    .sort((a, b) => a.cleaningDate.localeCompare(b.cleaningDate));
  return (
    <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-5 lg:items-start">
      <div className="space-y-3 lg:sticky lg:top-4 lg:card lg:p-3">
      <div className="relative"><Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="input pl-10 lg:text-sm" title="Buscar por orden, nombre, teléfono o @instagram" placeholder="Buscar por orden, nombre, teléfono o @instagram" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar lg:flex-col lg:overflow-visible lg:items-stretch">
        {(['activos', ...(toReview ? ['revisar' as const] : []), 'todos', ...STATUS_CHOICES, 'cancelado'] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)} title={s in STATUS_LABEL ? STATUS_LABEL[s as OrderStatus] : undefined}
            className={`chip whitespace-nowrap py-1.5 ${status === s ? 'bg-brand-navy text-white' : s === 'revisar' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-white text-slate-600 border border-slate-200'}`}>
            {s === 'activos' ? 'Activos' : s === 'todos' ? 'Todos' : s === 'revisar' ? `⚠ Revisar horario (${toReview})` : STATUS_SHORT[s as OrderStatus]}
          </button>
        ))}
      </div>
      </div>
      <div className="space-y-3 min-w-0">
        {desktop && <CalToolbar cal={cal} listLabel="Lista" />}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-slate-500">{list.length} pedido(s) · Total {formatCLP(list.reduce((s, o) => s + o.total, 0))}</p>
        </div>
        {desktop && cal.view !== 'lista'
          ? <AdminCalendar orders={list} mode={cal.view} setMode={cal.setView} anchor={cal.anchor} setAnchor={cal.setAnchor} point={cal.point}
              onDay={(k) => { cal.setAnchor(k); cal.setView('semana'); }} />
          : (
            <div className="grid gap-3 xl:grid-cols-2 xl:items-start">
              {list.map((o) => <AdminOrderCard key={o.id} o={o} />)}
            </div>
          )}
      </div>
    </div>
  );
}

/* ---------------- Clientes ---------------- */
function CustomersView({ notify }: { notify: (m: string, k?: 'ok' | 'error') => void }) {
  const state = useAppState();
  const [q, setQ] = useState('');
  const [toDelete, setToDelete] = useState<Customer | null>(null);
  const t = q.toLowerCase();
  const list = state.customers.filter((c) => !t || c.name.toLowerCase().includes(t) || c.phone.includes(t.replace(/\D/g, '') || '§') || (!!c.instagram && c.instagram.includes(normalizeInstagram(t).slice(1) || '§')));
  return (
    <div className="space-y-3">
      <div className="relative"><Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="input pl-10" placeholder="Buscar por nombre, WhatsApp o @instagram" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {list.map((c) => {
        const orders = state.orders.filter((o) => o.customerId === c.id);
        return (
          <div key={c.id} className="card p-3 space-y-2 relative">
            <LoyaltyCard customer={c} compact />
            <button onClick={() => setToDelete(c)} aria-label={`Eliminar tarjeta de ${c.name}`}
              className="absolute top-1 right-1 w-8 h-8 grid place-items-center rounded-full bg-white text-slate-500 shadow-md border border-slate-200 hover:text-red-600 hover:border-red-200 active:scale-90">
              <X size={16} strokeWidth={2.5} />
            </button>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="min-w-0 truncate">{[c.phone ? formatPhone(c.phone) : '', c.instagram].filter(Boolean).join(' · ')} · {orders.length} pedido(s)</span>
              <span className="flex items-center gap-2.5 shrink-0">
                {c.instagram && <a className="text-[#DD2A7B] font-bold inline-flex items-center gap-0.5" href={instagramProfileUrl(c.instagram)} target="_blank" rel="noopener noreferrer"><AtSign size={13} /> Perfil</a>}
                {c.phone && <a className="text-[#1eb658] font-bold inline-flex items-center gap-1" href={whatsappLink('Hola! Te escribimos de Valdiclean Sneakers 👟', c.phone)} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} /> WhatsApp</a>}
              </span>
            </div>
            {/* Pedidos completados (sellos) */}
            <div className="flex items-center justify-between gap-2 bg-brand-bg rounded-xl px-3 py-2">
              <div>
                <p className="text-xs font-bold text-brand-navy">Pedidos completados</p>
                <p className="text-[11px] text-slate-500">Ciclo actual: {c.stamps}/{STAMPS_FOR_FREE} · total {c.totalCleanings}</p>
              </div>
              <div className="flex items-center gap-1">
                <button className="w-9 h-9 rounded-full border border-slate-200 bg-white grid place-items-center disabled:opacity-30" disabled={c.stamps === 0 && c.freeCredits === 0}
                  onClick={() => removeCompletedOrderManual(c.id)} aria-label="Quitar pedido completado"><Minus size={16} /></button>
                <button className="h-9 px-3 rounded-full bg-brand-blue text-white text-xs font-bold inline-flex items-center gap-1"
                  onClick={() => addCompletedOrderManual(c.id)} aria-label="Validar pedido completado"><Plus size={14} /> Validar</button>
              </div>
            </div>
            {/* Canje 5º pedido */}
            <div className="flex items-center justify-between gap-2 bg-brand-amber/10 rounded-xl px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-brand-navy inline-flex items-center gap-1"><Gift size={12} /> Limpieza gratis (5º pedido)</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {c.freeCredits > 0 ? `${c.freeCredits} disponible${c.freeCredits > 1 ? 's' : ''} para canjear` : 'Sin canje disponible'}
                  {c.redemptions.length > 0 && ` · último canje ${formatShort(c.redemptions[c.redemptions.length - 1].date)}`}
                </p>
              </div>
              {c.freeCredits > 0 ? (
                <button className="h-9 px-3 rounded-full bg-brand-amber text-brand-navy text-xs font-bold flex-shrink-0"
                  onClick={() => { if (window.confirm(`¿Marcar como canjeada la limpieza gratis de ${c.name}?`)) markRedeemed(c.id); }}>Marcar canjeado</button>
              ) : (
                <button className="h-9 px-3 rounded-full border border-brand-amber text-[#7a5600] text-xs font-bold flex-shrink-0" onClick={() => grantFreeCredit(c.id)}>+ Otorgar</button>
              )}
            </div>
            {c.redemptions.length > 0 && (
              <details className="text-[11px] text-slate-500">
                <summary className="cursor-pointer font-semibold text-brand-blue">Historial de canjes ({c.redemptions.length})</summary>
                <ul className="mt-1 space-y-0.5">
                  {[...c.redemptions].reverse().map((r, i) => <li key={i}>• {formatLong(r.date)}{r.orderId ? ` · orden ${r.orderId}` : ' · registrado en panel'}</li>)}
                </ul>
              </details>
            )}
          </div>
        );
      })}
      {list.length === 0 && <p className="text-center text-sm text-slate-400 py-6">Sin resultados</p>}
      <ConfirmDialog open={!!toDelete} title="Eliminar tarjeta"
        message={toDelete && <>¿Eliminar la tarjeta Club Valdiclean de <b>{toDelete.name}</b>? Se pierden sus sellos ({toDelete.stamps}) y canjes disponibles ({toDelete.freeCredits}). Sus pedidos se conservan.</>}
        onCancel={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) { deleteCustomer(toDelete.id); notify(`Tarjeta de ${toDelete.name} eliminada`); } setToDelete(null); }} />
    </div>
  );
}

/* ---------------- Capacidad diaria ---------------- */
const CAP_MIN = 1, CAP_MAX = 20;

/**
 * Cupos de limpieza por día. Se puede borrar y escribir libremente:
 * se guarda al salir del campo o con Enter (o al instante con − / +).
 */
function CapacityField({ notify }: { notify: (m: string, k?: 'ok' | 'error') => void }) {
  const state = useAppState();
  const saved = state.settings.dailyCapacity;
  const [text, setText] = useState(String(saved));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setText(String(saved)); }, [saved, editing]);

  const commit = (n: number) => {
    if (!Number.isFinite(n) || n < CAP_MIN || n > CAP_MAX) {
      notify(`Escribe un número entre ${CAP_MIN} y ${CAP_MAX}`, 'error');
      setText(String(saved));
      return;
    }
    setText(String(n));
    if (n === saved) return;
    updateSettings({ dailyCapacity: n });
    // los días que ya tienen más pares que el nuevo tope conservan sus reservas
    const over = [...new Set(state.orders.filter((o) => o.status !== 'cancelado' && o.cleaningDate >= todayKey()).map((o) => o.cleaningDate))]
      .filter((d) => usedOn(state, d) > n).length;
    notify(over ? `Capacidad: ${n} pares/día · ${over} día(s) ya superan ese tope (las reservas se mantienen)` : `Capacidad: ${n} pares por día`, over ? 'error' : 'ok');
  };
  const step = (d: number) => commit(Math.min(CAP_MAX, Math.max(CAP_MIN, (parseInt(text, 10) || saved) + d)));

  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      <button type="button" className="w-9 h-9 rounded-full border border-slate-200 bg-white grid place-items-center text-brand-navy disabled:opacity-30"
        onClick={() => step(-1)} disabled={saved <= CAP_MIN} aria-label="Restar un cupo">−</button>
      <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2} aria-label="Capacidad diaria en pares"
        className="input w-14 py-2 text-center font-bold tabular-nums" value={text}
        onFocus={(e) => { setEditing(true); e.target.select(); }}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onBlur={() => { setEditing(false); commit(parseInt(text, 10)); }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setText(String(saved)); setEditing(false); } }} />
      <button type="button" className="w-9 h-9 rounded-full bg-brand-blue text-white grid place-items-center disabled:opacity-30"
        onClick={() => step(1)} disabled={saved >= CAP_MAX} aria-label="Sumar un cupo">+</button>
    </span>
  );
}

/* ---------------- Ajustes ---------------- */
function SettingsView({ notify }: { notify: (m: string, k?: 'ok' | 'error') => void }) {
  const { settings } = useAppState();
  const [pin, setPin] = useState('');
  const [wa, setWa] = useState(settings.businessWhatsapp);
  const [ig, setIg] = useState(settings.businessInstagram);
  const [url, setUrl] = useState(settings.publicUrl);
  const fileRef = useRef<HTMLInputElement>(null);
  const exportFile = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `valdiclean-respaldo-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importFile = async (f: File) => {
    try { importJSON(await f.text()); notify('Datos importados'); } catch (e) { notify((e as Error).message, 'error'); }
  };
  return (
    <div className="space-y-3">
      <CloudSettings notify={notify} />
      <div className="card p-4 space-y-3">
        <p className="font-bold text-brand-navy">Operación</p>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>Capacidad diaria <span className="text-slate-400">(pares por día de limpieza)</span></span>
          <CapacityField notify={notify} />
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>Limpieza gratis del 5º pedido cubre también los extras de ese par</span>
          <input type="checkbox" className="w-5 h-5 accent-[#1B6EC2]" checked={settings.loyaltyCoversExtras} onChange={(e) => updateSettings({ loyaltyCoversExtras: e.target.checked })} />
        </label>
        <p className="text-xs text-slate-500">Días abiertos, bloques horarios y excepciones por fecha: pestaña <b>Horarios</b>.</p>
        <div>
          <label className="text-sm" htmlFor="publicUrl">URL pública de la app (para el link “Sigue tu pedido”)</label>
          <div className="flex gap-2 mt-1">
            <input id="publicUrl" className="input py-2" value={url} autoCapitalize="none" inputMode="url" onChange={(e) => setUrl(e.target.value.trim())} placeholder="https://valdiclean.cl" />
            <button className="btn-navy py-2" disabled={!!url && !/^https?:\/\/[^\s]+$/.test(url)} onClick={() => { updateSettings({ publicUrl: url.replace(/\/+$/, '') }); notify('URL guardada'); }}>Guardar</button>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Necesaria en el APK. En la web, si queda vacía se usa la dirección actual.</p>
        </div>
        <div>
          <label className="text-sm">WhatsApp del negocio (recibe los resúmenes)</label>
          <div className="flex gap-2 mt-1">
            <input className="input py-2" value={wa} onChange={(e) => setWa(e.target.value.replace(/\D/g, ''))} placeholder="56912345678" />
            <button className="btn-navy py-2" onClick={() => { updateSettings({ businessWhatsapp: wa }); notify('WhatsApp guardado'); }}>Guardar</button>
          </div>
        </div>
        <div>
          <label className="text-sm">Instagram del negocio (recibe los resúmenes y PDFs)</label>
          <div className="flex gap-2 mt-1">
            <input className="input py-2" value={ig} autoCapitalize="none" onChange={(e) => setIg(e.target.value.replace(/\s+/g, ''))} placeholder="valdiclean_sneakers" />
            <button className="btn-navy py-2" disabled={!normalizeInstagram(ig)} onClick={() => { const v = normalizeInstagram(ig).slice(1); setIg(v); updateSettings({ businessInstagram: v }); notify('Instagram guardado'); }}>Guardar</button>
          </div>
        </div>
      </div>
      <div className="card p-4 space-y-2">
        <p className="font-bold text-brand-navy">Seguridad</p>
        <div className="flex gap-2">
          <input className="input py-2" inputMode="numeric" maxLength={6} placeholder="Nuevo PIN (4–6 dígitos)" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          <button className="btn-navy py-2" disabled={pin.length < 4} onClick={() => { updateSettings({ adminPin: pin }); setPin(''); notify('PIN actualizado'); }}>Cambiar</button>
        </div>
      </div>
      <div className="card p-4 space-y-2">
        <p className="font-bold text-brand-navy">Datos</p>
        <p className="text-xs text-slate-500">Los datos se guardan en este dispositivo. Exporta un respaldo seguido o para pasarlos a otro equipo.</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost py-2.5 text-sm" onClick={exportFile}><Download size={16} /> Exportar JSON</button>
          <button className="btn-ghost py-2.5 text-sm" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importar JSON</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
        <button className="btn w-full py-2.5 text-sm text-red-600 bg-red-50" onClick={() => { if (confirm('¿Borrar todo y cargar datos de ejemplo?')) { resetDemo(); notify('Datos de ejemplo restaurados'); } }}><RotateCcw size={16} /> Restaurar datos de ejemplo</button>
      </div>
    </div>
  );
}

/* ---------------- Contenedor ---------------- */
const TABS = [
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'pedidos', label: 'Pedidos', icon: ClipboardList },
  { id: 'resumen', label: 'Resumen', icon: BarChart3 },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'resultados', label: 'Fotos', icon: Images },
  { id: 'horarios', label: 'Horarios', icon: Clock },
  { id: 'ajustes', label: 'Ajustes', icon: Cog },
] as const;

export default function Admin({ onExit }: { onExit: () => void }) {
  const ratings = useOwnerRatings();
  const desktop = useIsDesktop();
  const [authed, setAuthed] = useState(() => { try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch { return false; } });
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('agenda');
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'error' } | null>(null);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2400); return () => clearTimeout(t); } }, [toast]);
  const remote = useRemoteStatus();
  const [localOnly, setLocalOnly] = useState(false);

  if (!authed) return (
    <>
      <button className="text-sm font-semibold text-brand-blue inline-flex items-center gap-1" onClick={onExit}><ChevronLeft size={16} /> Volver a reservas</button>
      <PinGate onOk={() => setAuthed(true)} />
    </>
  );

  // con Supabase configurado: después del PIN se pide la cuenta del dueño
  if (remoteEnabled && remote.mode !== 'owner' && !localOnly) return (
    <>
      <button className="text-sm font-semibold text-brand-blue inline-flex items-center gap-1" onClick={onExit}><ChevronLeft size={16} /> Volver a reservas</button>
      <OwnerLogin onSkip={() => setLocalOnly(true)} />
    </>
  );

  return (
    <RatingsContext.Provider value={ratings}>
    <div className="pb-24 lg:pb-8">
      <div className="flex items-center justify-between mb-4 lg:mb-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandIcon size="sm" />
          <div className="min-w-0">
            <h2 className="section-title leading-tight">Panel del dueño</h2>
            <p className="text-[11px] text-slate-500 font-semibold flex items-center gap-1.5">Valdiclean Sneakers <SyncChip /></p>
          </div>
        </div>
        <button className="text-sm font-semibold text-slate-500 shrink-0 inline-flex items-center gap-1" onClick={() => { try { sessionStorage.removeItem(SESSION_KEY); } catch { /* */ } setAuthed(false); onExit(); }}><LogOut size={15} /> Salir</button>
      </div>
      <div className="lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-6 lg:items-start">
      {/* escritorio: menú lateral en vez de la franja de íconos inferior */}
      <aside className="hidden lg:block sticky top-4" aria-label="Secciones del panel">
        <nav className="card p-2 space-y-0.5">
          {TABS.map(({ id, label, icon: I }) => (
            <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${tab === id ? 'bg-brand-blue text-white shadow-sm' : 'text-slate-600 hover:bg-brand-bg'}`}>
              <I size={18} /> {id === 'resultados' ? 'Fotos de resultados' : label}
            </button>
          ))}
        </nav>
        {/* en PC la foto de motivación va compacta aquí: arriba de la agenda ocupaba media pantalla */}
        {desktop && tab === 'agenda' && <div className="mt-3"><OwnerMotivation notify={(msg, kind = 'ok') => setToast({ msg, kind })} /></div>}
      </aside>
      <div className={`animate-fade-up min-w-0 ${['pedidos', 'resumen', 'agenda'].includes(tab) ? '' : 'lg:max-w-3xl'}`} key={tab}>
        <OwnerInbox notify={(msg, kind = 'ok') => setToast({ msg, kind })} />
        {tab === 'agenda' && <>{!desktop && <OwnerMotivation notify={(msg, kind = 'ok') => setToast({ msg, kind })} />}<DayView /></>}
        {tab === 'resumen' && <AdminSummary notify={(msg, kind = 'ok') => setToast({ msg, kind })} />}
        {tab === 'pedidos' && <OrdersView />}
        {tab === 'clientes' && <CustomersView notify={(msg, kind = 'ok') => setToast({ msg, kind })} />}
        {tab === 'resultados' && <AdminResults notify={(msg, kind = 'ok') => setToast({ msg, kind })} />}
        {tab === 'horarios' && <AdminSchedule notify={(msg, kind = 'ok') => setToast({ msg, kind })} />}
        {tab === 'ajustes' && <SettingsView notify={(msg, kind = 'ok') => setToast({ msg, kind })} />}
      </div>
      </div>
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 pb-safe">
        <div className="max-w-xl mx-auto grid grid-cols-7 pt-2">
          {TABS.map(({ id, label, icon: I }) => (
            <button key={id} onClick={() => setTab(id)} className={`min-w-0 flex flex-col items-center gap-0.5 py-1 text-[10px] min-[380px]:text-[11px] font-semibold ${tab === id ? 'text-brand-blue' : 'text-slate-400'}`}>
              <I size={20} /> <span className="truncate max-w-full">{label}</span>
            </button>
          ))}
        </div>
      </nav>
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} />
    </div>
    </RatingsContext.Provider>
  );
}
