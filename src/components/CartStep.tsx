import { AlertTriangle, Check, ChevronDown, Droplets, Footprints, Gem, Minus, Plus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { CartPair, ExtraId, ServiceId } from '../types';
import { EXTRA_IDS, EXTRAS, SERVICES } from '../lib/catalog';
import { formatCLP, formatLong, uid } from '../lib/format';
import { calculateOrderPricing, pairPrice } from '../lib/pricing';
import { PACK_MIN_PAIRS, PACK_RATE } from '../lib/catalog';
import PriceBreakdown from './PriceBreakdown';
import { EXTRA_SHORT } from '../lib/stats';
import { useAppState } from '../lib/store';
import { PackBadge } from './ui';

/** Stepper compacto [-] n [+] */
export function Stepper({ value, onDec, onInc, incDisabled, label, tone = 'blue', size = 'md' }: {
  value: number; onDec: () => void; onInc: () => void; incDisabled?: boolean; label: string; tone?: 'blue' | 'amber'; size?: 'md' | 'lg';
}) {
  const btn = size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const ico = size === 'lg' ? 18 : 16;
  const active = value > 0;
  const ring = tone === 'amber' ? 'border-brand-amber' : 'border-brand-blue';
  return (
    <div className={`inline-flex items-center rounded-full border-2 bg-white transition ${active ? ring : 'border-slate-200'}`} role="group" aria-label={label}>
      <button type="button" onClick={onDec} disabled={value === 0} aria-label={`Restar ${label}`}
        className={`${btn} grid place-items-center rounded-full text-brand-navy disabled:text-slate-300 active:bg-slate-100`}>
        <Minus size={ico} strokeWidth={2.5} />
      </button>
      <span className={`${size === 'lg' ? 'w-8 text-lg' : 'w-6'} text-center font-black tabular-nums ${active ? 'text-brand-navy' : 'text-slate-400'}`} aria-live="polite">{value}</span>
      <button type="button" onClick={onInc} disabled={incDisabled} aria-label={`Sumar ${label}`}
        className={`${btn} grid place-items-center rounded-full text-white disabled:bg-slate-200 disabled:text-slate-400 active:scale-90 transition ${tone === 'amber' ? 'bg-brand-amber !text-brand-navy disabled:!text-slate-400' : 'bg-brand-blue'}`}>
        <Plus size={ico} strokeWidth={2.5} />
      </button>
    </div>
  );
}

interface Props {
  cart: CartPair[];
  setCart: (c: CartPair[]) => void;
  /** pares máximos permitidos (cupos libres del día elegido, o capacidad diaria) */
  maxPairs: number;
  dailyCapacity: number;
  date: string | null;
  /** abre el bloque de fecha */
  onOpenDate?: () => void;
  /** el cliente canjea su 5º pedido gratis (para mostrar el desglose real) */
  redeemLoyalty?: boolean;
}

/* ---------- material → servicio ---------- */
const MATERIALS: { id: ServiceId; label: string; icon: typeof Footprints; img: string; process: string }[] = [
  { id: 'estandar', label: 'Cuero / Sintético', icon: Footprints, img: 'materials/cuero.jpg',
    process: 'Limpieza profunda de suela, exterior, interior, plantillas y cordones.' },
  { id: 'malla', label: 'Malla / Tela', icon: Droplets, img: 'materials/malla.jpg',
    process: 'Remojo intensivo controlado y secado lento para proteger el tejido y la estructura de la malla.' },
  { id: 'especializada', label: 'Gamuza / Nobuck', icon: Gem, img: 'materials/gamuza.jpg',
    process: 'Tratamiento especializado para gamuza/nobuck con cepillado de fibra y secado controlado.' },
];
const matOf = (id: ServiceId) => MATERIALS.find((m) => m.id === id)!;
const extraShort = (e: ExtraId) => EXTRA_SHORT[e] ?? EXTRAS[e].name.split(' / ')[0];
const sig = (p: CartPair) => `${p.service}|${[...p.extras].sort().join(',')}`;

/** Foto de referencia del material, con respaldo limpio si aún no se sube a public/materials/ */
/** Miniatura del cuadrito de material: misma foto local del panel; si falta, vuelve al ícono */
function MaterialThumb({ m, on }: { m: (typeof MATERIALS)[number]; on: boolean }) {
  const [failed, setFailed] = useState(false);
  const Icon = m.icon;
  return (
    <span className={`block w-full aspect-[4/3] rounded-xl overflow-hidden ring-2 transition ${on ? 'ring-brand-blue' : 'ring-transparent'}`}>
      {failed
        ? <span className={`w-full h-full grid place-items-center ${on ? 'bg-brand-blue text-white' : 'bg-brand-cyan/15 text-brand-blue'}`}><Icon size={22} /></span>
        : <img src={`${import.meta.env.BASE_URL}${m.img}`} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false}
            onError={() => setFailed(true)} className="w-full h-full object-cover bg-brand-bg" />}
    </span>
  );
}

function MaterialPhoto({ m }: { m: (typeof MATERIALS)[number] }) {
  const [failed, setFailed] = useState(false);
  const Icon = m.icon;
  if (failed) {
    return (
      <div className="aspect-[16/9] rounded-xl bg-gradient-to-br from-brand-bg to-brand-cyan/15 border border-brand-cyan/20 grid place-items-center text-center">
        <div className="text-brand-blue"><Icon size={34} className="mx-auto" /><p className="text-xs font-semibold text-slate-500 mt-1">{m.label}</p></div>
      </div>
    );
  }
  return (
    <img src={`${import.meta.env.BASE_URL}${m.img}`} alt={`Zapatilla de ${m.label.toLowerCase()} de referencia`} loading="lazy" decoding="async"
      onError={() => setFailed(true)} className="w-full aspect-[16/9] object-cover rounded-xl bg-brand-bg" />
  );
}

export default function CartStep({ cart, setCart, maxPairs, date, onOpenDate, redeemLoyalty = false }: Props) {
  const atMax = cart.length >= maxPairs;
  const { settings } = useAppState();
  const t = calculateOrderPricing(cart, redeemLoyalty, settings);
  const [sel, setSel] = useState<ServiceId | null>(null);
  const [draft, setDraft] = useState<ExtraId[]>([]);
  const [showDetail, setShowDetail] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const indexOf = (id: string) => cart.findIndex((p) => p.id === id) + 1;

  const choose = (id: ServiceId) => {
    setSel(id); setDraft([]);
    setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
  };
  /* cantidad de pares del material elegido con la combinación de extras marcada ahora */
  const draftKey = sel ? `${sel}|${[...draft].sort().join(',')}` : '';
  const draftCount = sel ? cart.filter((p) => sig(p) === draftKey).length : 0;
  const incDraft = () => {
    if (!sel || atMax) return;
    setCart([...cart, { id: uid(), service: sel, extras: [...draft], note: '' }]);
  };
  const decDraft = () => {
    const last = [...cart].reverse().find((p) => sig(p) === draftKey);
    if (last) setCart(cart.filter((p) => p.id !== last.id));
  };
  /* grupos iguales (mismo material + mismos extras) para sumar/quitar rápido */
  const groups = useMemo(() => {
    const m = new Map<string, CartPair[]>();
    for (const p of cart) { const k = sig(p); m.set(k, [...(m.get(k) ?? []), p]); }
    return [...m.values()];
  }, [cart]);
  const incGroup = (g: CartPair[]) => { if (!atMax) setCart([...cart, { ...g[0], id: uid(), note: '' }]); };
  const decGroup = (g: CartPair[]) => setCart(cart.filter((p) => p.id !== g[g.length - 1].id));
  const toggleExtra = (pairId: string, e: ExtraId) =>
    setCart(cart.map((p) => (p.id === pairId ? { ...p, extras: p.extras.includes(e) ? p.extras.filter((x) => x !== e) : [...p.extras, e] } : p)));
  const setNote = (pairId: string, note: string) => setCart(cart.map((p) => (p.id === pairId ? { ...p, note } : p)));
  const m = sel ? matOf(sel) : null;
  const draftPrice = sel ? SERVICES[sel].price + draft.reduce((s, e) => s + EXTRAS[e].price, 0) : 0;

  return (
    <div className="space-y-4 animate-fade-up">
      <div>
        <h3 className="font-extrabold text-brand-navy text-[17px] leading-tight">¿De qué material son tus zapatillas?</h3>
        <p className="text-xs text-slate-500 mt-0.5">Toca un material para ver el proceso, los extras y agregar tu par. Puedes sumar varios pares de distintos materiales.</p>
      </div>

      {/* 3 cuadritos */}
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Material de las zapatillas">
        {MATERIALS.map((x) => {
          const on = sel === x.id;
          const n = cart.filter((p) => p.service === x.id).length;
          return (
            <button key={x.id} type="button" role="radio" aria-checked={on} onClick={() => choose(x.id)}
              aria-label={`${x.label}, ${formatCLP(SERVICES[x.id].price)}${n ? `, ${n} en tu pedido` : ''}`}
              className={`relative rounded-2xl border-2 p-1.5 pb-2 text-center transition active:scale-95 ${on ? 'border-brand-blue bg-brand-blue/5 shadow-md' : 'border-slate-200 bg-white hover:border-brand-cyan/60'}`}>
              {n > 0 && <span className="absolute -top-2 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-brand-blue text-white text-[11px] font-black grid place-items-center shadow">{n}</span>}
              <MaterialThumb m={x} on={on} />
              <span className="block text-[12px] font-bold text-brand-navy leading-tight mt-1.5">{x.label}</span>
              <span className="block text-[13px] font-black text-brand-blue mt-0.5">{formatCLP(SERVICES[x.id].price)}</span>
            </button>
          );
        })}
      </div>

      {/* panel único del material elegido */}
      {m && sel && (
        <div ref={panel} key={sel} className="card p-3.5 space-y-3 border-2 border-brand-blue/30 animate-fade-up scroll-mt-4">
          <MaterialPhoto m={m} />
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-extrabold text-brand-navy leading-tight">{SERVICES[sel].name}</p>
              <p className="text-xs font-semibold text-brand-cyan">{m.label}</p>
            </div>
            <span className="text-lg font-black text-brand-navy shrink-0">{formatCLP(SERVICES[sel].price)}</span>
          </div>
          <p className="text-sm text-slate-600 leading-snug">{m.process}</p>

          <div>
            <p className="text-xs font-bold text-brand-navy mb-1.5">Servicios extra para este par <span className="font-normal text-slate-500">(opcional)</span></p>
            <div className="grid grid-cols-2 gap-1.5">
              {EXTRA_IDS.map((e) => {
                const on = draft.includes(e);
                return (
                  <button key={e} type="button" aria-pressed={on} onClick={() => setDraft(on ? draft.filter((x) => x !== e) : [...draft, e])}
                    className={`flex flex-col items-start gap-0.5 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition ${on ? 'bg-brand-amber/90 border-brand-amber text-brand-navy' : 'bg-white border-slate-200 text-slate-600'}`}>
                    <span className="flex items-center gap-1 leading-tight">{on && <Check size={12} strokeWidth={3} className="shrink-0" />}{extraShort(e)}</span>
                    <span className="font-bold text-brand-navy">+{formatCLP(EXTRAS[e].price)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* cantidad inline: [-] n [+] con total de esta combinación */}
          <div className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 transition ${draftCount > 0 ? 'border-brand-blue bg-brand-blue/5' : 'border-dashed border-slate-300 bg-white'}`}>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Total</p>
              <p className={`text-xl font-black tabular-nums leading-tight ${draftCount > 0 ? 'text-brand-navy' : 'text-slate-400'}`} aria-live="polite">
                {formatCLP(draftPrice * draftCount)}
              </p>
              <p className="text-[11px] font-semibold text-slate-500">
                {draftCount > 0 ? `${draftCount} ${draftCount === 1 ? 'par' : 'pares'} × ${formatCLP(draftPrice)}` : `${formatCLP(draftPrice)} por par · toca + para agregar`}
              </p>
            </div>
            <Stepper size="lg" label={`pares de ${m.label}${draft.length ? ' con extras' : ''}`} value={draftCount} onDec={decDraft} onInc={incDraft} incDisabled={atMax} />
          </div>
          {draftCount > 0 && !atMax && <p className="text-[11px] text-center text-emerald-700 font-semibold" role="status">✓ En tu pedido. Cambia los extras o elige otro material para sumar pares distintos.</p>}
          {cart.length >= 3 && <p className="text-[11px] text-center text-slate-500">El 15% OFF por pack se aplica en el total del pedido.</p>}
        </div>
      )}

      {atMax && (
        <div className="flex gap-2 items-start rounded-xl border border-brand-amber/60 bg-brand-amber/10 p-3 text-sm text-[#7a5600] animate-fade-up" role="status">
          <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
          <p>
            {date
              ? <>Alcanzaste los <b>{maxPairs} cupo{maxPairs !== 1 ? 's' : ''} libre{maxPairs !== 1 ? 's' : ''}</b> del {formatLong(date)}. Para agregar más pares, ajusta la cantidad o{' '}
                <button type="button" onClick={onOpenDate} className="font-bold underline text-brand-blue">cambia de fecha en Fecha y horarios</button>.</>
              : <>Llegaste al máximo de <b>{maxPairs} pares</b> por reserva.</>}
          </p>
        </div>
      )}

      {/* pares agregados */}
      {cart.length > 0 && (
        <div className="card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold text-brand-navy">Tu pedido · {cart.length} {cart.length === 1 ? 'par' : 'pares'}</p>
            <PackBadge pairs={cart.length} />
          </div>
          <ul className="divide-y divide-slate-100">
            {groups.map((g) => {
              const p = g[0];
              return (
                <li key={sig(p)} className="py-2 flex items-center gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-brand-navy leading-tight">{g.length}× {matOf(p.service).label}</p>
                    <p className="text-[11px] text-slate-500 truncate">{p.extras.length ? `+ ${p.extras.map(extraShort).join(', ')}` : 'Sin extras'} · {formatCLP(pairPrice(p))} c/u</p>
                  </div>
                  <Stepper label={`${matOf(p.service).label}${p.extras.length ? ' con extras' : ''}`} value={g.length} onDec={() => decGroup(g)} onInc={() => incGroup(g)} incDisabled={atMax} />
                </li>
              );
            })}
          </ul>
          {!t.packApplied && cart.length < PACK_MIN_PAIRS && (
            <p className="text-[11px] font-semibold text-[#8a6200] bg-brand-amber/10 rounded-lg px-2.5 py-1.5">
              Agrega {PACK_MIN_PAIRS - cart.length} {PACK_MIN_PAIRS - cart.length === 1 ? 'par' : 'pares'} más y obtienes {PACK_RATE * 100}% OFF en todo tu pedido.
            </p>
          )}
          {t.packApplied && <p className="text-[11px] font-bold text-brand-blue bg-brand-cyan/10 rounded-lg px-2.5 py-1.5">🎉 Pack {PACK_MIN_PAIRS}+ pares activado: ahorras {formatCLP(t.descuentoPack15)}</p>}

          <button type="button" onClick={() => setShowDetail(!showDetail)} aria-expanded={showDetail} className="text-xs font-bold text-brand-blue inline-flex items-center gap-1">
            <ChevronDown size={14} className={`transition-transform ${showDetail ? 'rotate-180' : ''}`} /> {showDetail ? 'Ocultar detalle por par' : 'Referencia y extras por par'}
          </button>
          {showDetail && (
            <ul className="space-y-2 animate-fade-up">
              {cart.map((p) => (
                <li key={p.id} className="rounded-xl bg-brand-bg p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-black uppercase tracking-wider text-brand-blue">Par {indexOf(p.id)} · {matOf(p.service).label}</p>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-black text-brand-navy">{formatCLP(pairPrice(p))}</span>
                      <button onClick={() => setCart(cart.filter((x) => x.id !== p.id))} className="p-1 rounded-full text-slate-400 hover:text-red-500 hover:bg-red-50" aria-label={`Quitar par ${indexOf(p.id)}`}><X size={15} /></button>
                    </div>
                  </div>
                  <input className="input py-1.5 mt-1.5 text-sm" placeholder='Referencia (opcional), ej. "Air Force 1 blancas"' maxLength={60}
                    value={p.note} onChange={(e) => setNote(p.id, e.target.value)} />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {EXTRA_IDS.map((e) => {
                      const on = p.extras.includes(e);
                      return (
                        <button key={e} type="button" onClick={() => toggleExtra(p.id, e)} aria-pressed={on}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${on ? 'bg-brand-amber border-brand-amber text-brand-navy' : 'bg-white border-slate-200 text-slate-600'}`}>
                          {on && <Check size={11} strokeWidth={3} />} {extraShort(e)} +{formatCLP(EXTRAS[e].price)}
                        </button>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="pt-1 border-t border-slate-100"><PriceBreakdown p={t} compact /></div>
        </div>
      )}
    </div>
  );
}
