import { AlertTriangle, CalendarDays, Check, ChevronLeft, Clock, Copy, MapPin, PackageCheck, RefreshCw, Search, Sparkles, Truck, Wifi } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { OrderStatus } from '../types';
import { EXTRAS, pointLabel, SERVICES } from '../lib/catalog';
import { formatCLP, formatLong } from '../lib/format';
import { getRemoteStatus, subscribeTracking, trackRemote, useRemoteStatus } from '../lib/remote';
import { STATUS_COLOR, STATUS_FLOW, STATUS_LABEL, STATUS_SHORT, lastUpdate, progressStage, trackingUrl } from '../lib/status';
import { useAppState } from '../lib/store';
import { localLookup, parseQuery, sortTrack, type TrackOrder } from '../lib/tracking';
import { RatingCard } from './Rating';
import { nextMeeting } from '../lib/payment';
import { copyText } from './WhatsAppShare';

const STAGE_ICON: Partial<Record<OrderStatus, typeof Check>> = {
  agendado: CalendarDays, avanzando: PackageCheck, limpiando: Sparkles, listo: Check, entregado: Truck,
};

function timeAgo(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'recién';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} día${d > 1 ? 's' : ''}`;
}
const exact = (iso: string) => new Date(iso).toLocaleString('es-CL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(/\./g, '');

/** Barra de progreso por etapas */
function Progress({ t }: { t: TrackOrder }) {
  const stage = progressStage(t);
  const idx = STATUS_FLOW.indexOf(stage);
  const late = t.status === 'atrasado';
  const cancelled = t.status === 'cancelado';
  const pct = cancelled ? 0 : (Math.max(0, idx) / (STATUS_FLOW.length - 1)) * 100;
  return (
    <div className="pt-1">
      <div className="relative h-2 rounded-full bg-slate-100 mx-4">
        <div className="absolute inset-y-0 left-0 rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: late ? '#DC2626' : 'linear-gradient(90deg,#0D3B66,#1B6EC2,#29B6D6)' }} />
      </div>
      <ol className="relative z-10 grid grid-cols-5 -mt-[19px]" aria-label="Etapas del pedido">
        {STATUS_FLOW.map((s, i) => {
          const I = STAGE_ICON[s] ?? Check;
          const doneStep = !cancelled && i <= idx;
          const current = !cancelled && i === idx;
          const c = STATUS_COLOR[s];
          return (
            <li key={s} className="flex flex-col items-center text-center" aria-current={current ? 'step' : undefined}>
              <span className={`w-8 h-8 rounded-full grid place-items-center ring-4 ring-white transition ${current ? 'scale-110 shadow-md' : ''}`}
                style={doneStep ? { background: current && late ? '#DC2626' : c.bg, color: c.fg } : { background: '#E2E8F0', color: '#94A3B8' }}>
                <I size={15} strokeWidth={2.5} />
              </span>
              <span className={`mt-1 text-[10px] leading-tight font-bold ${current ? 'text-brand-navy' : doneStep ? 'text-slate-600' : 'text-slate-400'}`}>{STATUS_SHORT[s]}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Detail({ t, onRefresh, refreshing, live, token }: { t: TrackOrder; onRefresh: () => void; refreshing: boolean; live: boolean; token?: string }) {
  const meeting = nextMeeting(t.status);
  const hora = t.agreedTime && t.agreedFor === meeting ? t.agreedTime : null;
  const abonado = Math.min(t.total, Math.max(0, t.paidAmount ?? 0));
  const saldo = t.balance ?? Math.max(0, t.total - abonado);
  const { settings } = useAppState();
  const [copied, setCopied] = useState(false);
  const c = STATUS_COLOR[t.status];
  const url = trackingUrl(settings, t.id);
  const updated = lastUpdate(t);
  return (
    <div className="space-y-3 animate-fade-up">
      <div className="card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold text-brand-blue">{t.id}</p>
            <p className="text-lg font-black text-brand-navy leading-tight">Hola {t.firstName} 👋</p>
          </div>
          <span className="chip text-sm px-3 py-1" style={{ background: c.bg, color: c.fg }}>{STATUS_LABEL[t.status]}</span>
        </div>

        {t.status === 'atrasado' && (
          <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <p><b>Tu pedido viene con atraso.</b>{t.statusNote ? ` ${t.statusNote}.` : ''} Te avisaremos apenas esté listo.</p>
          </div>
        )}
        {t.status !== 'atrasado' && t.statusNote && (
          <p className="rounded-xl bg-brand-bg p-3 text-sm text-slate-700">💬 {t.statusNote}</p>
        )}

        <Progress t={t} />

        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 pt-1">
          <span className="flex items-center gap-1"><Clock size={13} /> Actualizado {timeAgo(updated)} · {exact(updated)}</span>
          <button className="inline-flex items-center gap-1 font-semibold text-brand-blue" onClick={onRefresh} disabled={refreshing} aria-label="Actualizar">
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Actualizar
          </button>
        </div>
        {live && <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1"><Wifi size={12} /> En vivo: se actualiza solo cuando cambia el estado</p>}
      </div>

      {t.status === 'entregado' && <RatingCard orderId={t.id} token={token} />}

      <div className="card p-4 grid gap-3">
        <div className="flex gap-3">
          <span className="w-9 h-9 rounded-full bg-brand-navy text-white grid place-items-center shrink-0"><Truck size={17} /></span>
          <div className="text-sm">
            <p className="text-[11px] font-black uppercase tracking-wider text-brand-blue">Entrega</p>
            <p className="font-bold text-brand-navy">{formatLong(t.deliveryDate)} · {t.deliverySlot}</p>
            {hora && meeting === 'entrega' && <p className="font-bold text-brand-blue">⏰ Hora acordada: {hora}</p>}
            <p className="text-slate-600 flex items-start gap-1"><MapPin size={14} className="mt-0.5 shrink-0" /> {pointLabel(t.deliveryPoint)}</p>
          </div>
        </div>
        <div className="flex gap-3 opacity-80">
          <span className="w-9 h-9 rounded-full bg-brand-blue text-white grid place-items-center shrink-0"><PackageCheck size={17} /></span>
          <div className="text-sm">
            <p className="text-[11px] font-black uppercase tracking-wider text-brand-blue">Recepción</p>
            <p className="font-semibold text-brand-navy">{formatLong(t.receptionDate)} · {t.receptionSlot}</p>
            {hora && meeting === 'recepcion' && <p className="font-bold text-brand-blue">⏰ Hora acordada: {hora}</p>}
            <p className="text-slate-600 flex items-start gap-1"><MapPin size={14} className="mt-0.5 shrink-0" /> {pointLabel(t.receptionPoint)}</p>
          </div>
        </div>
        <p className="text-xs text-slate-500">Limpieza en taller: {formatLong(t.cleaningDate)}</p>
      </div>

      <div className="card divide-y divide-slate-100">
        {t.pairs.map((p, i) => (
          <div key={p.id} className="p-3.5 text-sm">
            <div className="flex justify-between gap-2">
              <p className="font-bold text-brand-navy">Par {i + 1} · {SERVICES[p.service]?.name ?? p.service}</p>
              <p className="font-semibold text-brand-navy">{formatCLP(p.price)}</p>
            </div>
            {p.note && <p className="text-xs italic text-slate-500">“{p.note}”</p>}
            {p.extras.length > 0 && <p className="text-xs text-[#8a6200]">{p.extras.map((e) => `+ ${EXTRAS[e]?.name ?? e}`).join(' · ')}</p>}
            {p.freeApplied && <span className="chip bg-brand-amber text-brand-navy mt-1">🎁 Gratis (5º pedido)</span>}
          </div>
        ))}
        <div className="p-3.5 flex justify-between text-sm"><span className="font-bold text-brand-navy">Total</span><span className="font-black text-brand-navy">{formatCLP(t.total)}</span></div>
        {t.status !== 'cancelado' && (
          saldo === 0
            ? <div className="p-3.5 flex justify-between text-sm bg-emerald-50"><span className="font-bold text-emerald-700">Pago</span><span className="font-black text-emerald-700">✓ Pagado</span></div>
            : <div className="p-3.5 text-sm bg-brand-amber/10 space-y-0.5">
                {abonado > 0 && <div className="flex justify-between text-slate-600"><span>Abonado</span><span>−{formatCLP(abonado)}</span></div>}
                <div className="flex justify-between"><span className="font-bold text-[#8a5a00]">Saldo por cobrar</span><span className="font-black text-[#8a5a00]">{formatCLP(saldo)}</span></div>
                <p className="text-[11px] text-slate-500">Se paga al retirar: transferencia o efectivo.</p>
              </div>
        )}
      </div>

      <details className="card p-3.5 text-sm">
        <summary className="cursor-pointer font-bold text-brand-navy">Historial de estados ({t.statusHistory.length})</summary>
        <ol className="mt-2 space-y-1.5 border-l-2 border-slate-200 ml-1.5 pl-3">
          {[...t.statusHistory].reverse().map((h, i) => (
            <li key={i} className="text-xs">
              <span className="inline-block w-2 h-2 rounded-full -ml-[17px] mr-2" style={{ background: STATUS_COLOR[h.status].bg }} />
              <b className="text-brand-navy">{STATUS_LABEL[h.status]}</b> <span className="text-slate-400">· {exact(h.at)}</span>
              {h.note && <p className="text-slate-500">💬 {h.note}</p>}
            </li>
          ))}
        </ol>
      </details>

      {url && (
        <button className="btn-ghost w-full py-2.5 text-sm" onClick={async () => setCopied(await copyText(url))}>
          {copied ? <><Check size={16} /> Link copiado</> : <><Copy size={16} /> Copiar link de seguimiento</>}
        </button>
      )}
    </div>
  );
}

export default function Tracking({ initialQuery = '', onBack }: { initialQuery?: string; onBack: () => void }) {
  const state = useAppState();
  const remote = useRemoteStatus();
  const usesServer = remote.mode === 'public';
  const [q, setQ] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [remoteResults, setRemoteResults] = useState<TrackOrder[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // modo local: los datos del dispositivo se actualizan solos (otra pestaña o el panel)
  const localResults = useMemo(() => (query && !usesServer ? localLookup(state, query) : null), [state, query, usesServer]);
  const results = usesServer ? remoteResults : localResults;

  const fetchRemote = useCallback(async (value: string, quiet = false) => {
    if (!quiet) setBusy(true);
    try { setRemoteResults(sortTrack(await trackRemote(value))); setError(''); }
    catch { setError('No pudimos conectar. Revisa tu internet e intenta de nuevo.'); }
    finally { setBusy(false); }
  }, []);

  const search = (value = q) => {
    const p = parseQuery(value);
    if (p.kind === 'invalid') { setError('Escribe tu N° de orden (VC-2026-0042), tu WhatsApp o tu @usuario de Instagram.'); return; }
    setError('');
    setSelected(null);
    setQuery(p.value);
    if (getRemoteStatus().mode === 'public') fetchRemote(p.value);
    try { const u = new URL(location.href); u.searchParams.set('orden', p.kind === 'order' ? p.value : ''); if (p.kind !== 'order') u.searchParams.delete('orden'); history.replaceState(null, '', u); } catch { /* sin URL */ }
  };

  useEffect(() => { if (initialQuery) search(initialQuery); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [initialQuery, remote.mode]);

  // en vivo (Supabase): aviso por Broadcast + refresco cada 30 s como respaldo
  useEffect(() => {
    if (!usesServer || !query) return;
    const unsub = subscribeTracking((id) => { if (!id || remoteResults?.some((r) => r.id === id)) fetchRemote(query, true); });
    const timer = setInterval(() => fetchRemote(query, true), 30_000);
    return () => { unsub(); clearInterval(timer); };
  }, [usesServer, query, remoteResults, fetchRemote]);

  const one = results && results.length === 1 ? results[0] : null;
  // si buscó con su WhatsApp o @instagram, ese dato verifica la calificación sin volver a pedirlo
  const qk = query ? parseQuery(query).kind : 'invalid';
  const token = qk === 'phone' || qk === 'instagram' ? query : undefined;
  const shown = selected ? results?.find((r) => r.id === selected) ?? null : one;

  return (
    <div className="space-y-4 pb-10">
      <button className="text-sm font-semibold text-brand-blue inline-flex items-center gap-1" onClick={onBack}><ChevronLeft size={16} /> Volver a reservas</button>
      <div>
        <h2 className="section-title">Sigue tu pedido</h2>
        <p className="text-sm text-slate-500">Busca con tu N° de orden, tu WhatsApp o tu @usuario de Instagram.</p>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-10" value={q} onChange={(e) => setQ(e.target.value)} autoCapitalize="characters"
            placeholder="VC-2026-0042, 9 1234 5678 o @usuario" aria-label="N° de orden, WhatsApp o Instagram" />
        </div>
        <button className="btn-primary px-4" disabled={busy || !q.trim()}>{busy ? <RefreshCw size={18} className="animate-spin" /> : 'Buscar'}</button>
      </form>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {!usesServer && remote.mode === 'off' && query && (
        <p className="text-[11px] text-slate-400">Modo sin conexión: se buscan los pedidos guardados en este dispositivo.</p>
      )}

      {results && results.length === 0 && !busy && (
        <div className="card p-4 text-sm text-slate-600">No encontramos pedidos con <b>{query}</b>. Revisa el dato o escríbenos por WhatsApp o Instagram.</div>
      )}

      {results && results.length > 1 && !selected && (
        <ul className="space-y-2">
          {results.map((r) => (
            <li key={r.id}>
              <button className="card w-full p-3.5 text-left flex items-center justify-between gap-2 hover:border-brand-cyan" onClick={() => setSelected(r.id)}>
                <span>
                  <span className="block text-[11px] font-bold text-brand-blue">{r.id}</span>
                  <span className="block font-bold text-brand-navy">{r.pairs.length} par{r.pairs.length > 1 ? 'es' : ''} · entrega {formatLong(r.deliveryDate)}</span>
                </span>
                <span className="chip shrink-0" style={{ background: STATUS_COLOR[r.status].bg, color: STATUS_COLOR[r.status].fg }}>{STATUS_SHORT[r.status]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && results && results.length > 1 && (
        <button className="text-sm font-semibold text-brand-blue" onClick={() => setSelected(null)}>← Ver todos mis pedidos ({results.length})</button>
      )}

      {shown && <Detail t={shown} token={token} refreshing={busy} live={usesServer} onRefresh={() => (usesServer ? fetchRemote(query) : setQuery(query))} />}
    </div>
  );
}
