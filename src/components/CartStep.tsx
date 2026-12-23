import { AlertTriangle, Check, Minus, Plus, X } from 'lucide-react';
import type { CartPair, ExtraId, ServiceId } from '../types';
import { EXTRA_IDS, EXTRAS, SERVICE_IDS, SERVICES } from '../lib/catalog';
import { formatCLP, formatLong, uid } from '../lib/format';
import { calculateOrderPricing, pairPrice } from '../lib/pricing';
import { PACK_MIN_PAIRS, PACK_RATE } from '../lib/catalog';
import PriceBreakdown from './PriceBreakdown';
import { useAppState } from '../lib/store';
import { PackBadge } from './ui';

/** Stepper compacto [-] n [+] */
export function Stepper({ value, onDec, onInc, incDisabled, label, tone = 'blue' }: {
  value: number; onDec: () => void; onInc: () => void; incDisabled?: boolean; label: string; tone?: 'blue' | 'amber';
}) {
  const active = value > 0;
  const ring = tone === 'amber' ? 'border-brand-amber' : 'border-brand-blue';
  return (
    <div className={`inline-flex items-center rounded-full border-2 bg-white transition ${active ? ring : 'border-slate-200'}`} role="group" aria-label={label}>
      <button type="button" onClick={onDec} disabled={value === 0} aria-label={`Restar ${label}`}
        className="w-9 h-9 grid place-items-center rounded-full text-brand-navy disabled:text-slate-300 active:bg-slate-100">
        <Minus size={16} strokeWidth={2.5} />
      </button>
      <span className={`w-6 text-center font-black tabular-nums ${active ? 'text-brand-navy' : 'text-slate-400'}`} aria-live="polite">{value}</span>
      <button type="button" onClick={onInc} disabled={incDisabled} aria-label={`Sumar ${label}`}
        className={`w-9 h-9 grid place-items-center rounded-full text-white disabled:bg-slate-200 disabled:text-slate-400 active:scale-90 transition ${tone === 'amber' ? 'bg-brand-amber !text-brand-navy disabled:!text-slate-400' : 'bg-brand-blue'}`}>
        <Plus size={16} strokeWidth={2.5} />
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

export default function CartStep({ cart, setCart, maxPairs, dailyCapacity, date, onOpenDate, redeemLoyalty = false }: Props) {
  const atMax = cart.length >= maxPairs;
  const { settings } = useAppState();
  const t = calculateOrderPricing(cart, redeemLoyalty, settings);
  const indexOf = (id: string) => cart.findIndex((p) => p.id === id) + 1;

  /* ---- servicios base ---- */
  const countService = (s: ServiceId) => cart.filter((p) => p.service === s).length;
  const addService = (s: ServiceId) => { if (!atMax) setCart([...cart, { id: uid(), service: s, extras: [], note: '' }]); };
  const removeService = (s: ServiceId) => {
    const last = [...cart].reverse().find((p) => p.service === s);
    if (last) setCart(cart.filter((p) => p.id !== last.id));
  };

  /* ---- extras (cuántos pares lo llevan) ---- */
  const countExtra = (e: ExtraId) => cart.filter((p) => p.extras.includes(e)).length;
  const addExtra = (e: ExtraId) => {
    const target = cart.find((p) => !p.extras.includes(e));
    if (target) setCart(cart.map((p) => (p.id === target.id ? { ...p, extras: [...p.extras, e] } : p)));
  };
  const removeExtra = (e: ExtraId) => {
    const target = [...cart].reverse().find((p) => p.extras.includes(e));
    if (target) setCart(cart.map((p) => (p.id === target.id ? { ...p, extras: p.extras.filter((x) => x !== e) } : p)));
  };
  const toggleExtra = (pairId: string, e: ExtraId) =>
    setCart(cart.map((p) => (p.id === pairId ? { ...p, extras: p.extras.includes(e) ? p.extras.filter((x) => x !== e) : [...p.extras, e] } : p)));
  const setNote = (pairId: string, note: string) => setCart(cart.map((p) => (p.id === pairId ? { ...p, note } : p)));

  return (
    <div className="space-y-4 animate-fade-up">
      <div>
        <p className="text-sm text-slate-500">Suma pares con <b className="text-brand-navy">+</b> en cada servicio y ajusta sus extras. Máximo {dailyCapacity} pares por día de limpieza.</p>
      </div>

      {/* Pack 3+ pares */}
      <div className={`rounded-xl p-3 border ${t.packApplied ? 'bg-brand-cyan/10 border-brand-cyan/40' : 'bg-white border-slate-200'}`}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {cart.length > 0 ? <PackBadge pairs={cart.length} /> : <span className="chip bg-brand-cyan/15 text-brand-blue">Pack {PACK_MIN_PAIRS}+ pares = {PACK_RATE * 100}% OFF</span>}
          {t.packApplied && <span className="text-sm font-black text-brand-blue">Ahorras {formatCLP(t.descuentoPack15)}</span>}
        </div>
        <p className="text-[11px] text-slate-500 mt-1.5">
          Desde {PACK_MIN_PAIRS} pares (3, 4, 5…), {PACK_RATE * 100}% de descuento automático sobre tu subtotal (servicios + extras).
        </p>
      </div>

      {atMax && (
        <div className="flex gap-2 items-start rounded-xl border border-brand-amber/60 bg-brand-amber/10 p-3 text-sm text-[#7a5600] animate-fade-up" role="status">
          <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
          <p>
            {date
              ? <>Alcanzaste los <b>{maxPairs} cupo{maxPairs !== 1 ? 's' : ''} libre{maxPairs !== 1 ? 's' : ''}</b> del {formatLong(date)}. Para agregar más pares, ajusta la cantidad o{' '}
                <button type="button" onClick={onOpenDate} className="font-bold underline text-brand-blue">cambia de fecha en el bloque 2</button>.</>
              : <>Llegaste al máximo de <b>{dailyCapacity} pares</b> por día de limpieza.</>}
          </p>
        </div>
      )}

      {/* Servicios base */}
      <div className="space-y-3">
        {SERVICE_IDS.map((id) => {
          const s = SERVICES[id];
          const n = countService(id);
          const pairs = cart.filter((p) => p.service === id);
          return (
            <div key={id} className={`card p-4 border-2 transition ${n > 0 ? 'border-brand-blue' : 'border-transparent'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-brand-navy leading-tight">{s.name}</p>
                  <p className="text-xs text-brand-cyan font-semibold">{s.short}</p>
                </div>
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  <span className="font-extrabold text-brand-navy">{formatCLP(s.price)}</span>
                  <Stepper label={s.name} value={n} onDec={() => removeService(id)} onInc={() => addService(id)} incDisabled={atMax} />
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-1.5">{s.detail}</p>

              {pairs.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {pairs.map((p) => (
                    <li key={p.id} className="rounded-xl bg-brand-bg p-3 animate-fade-up">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-black uppercase tracking-wider text-brand-blue">Par {indexOf(p.id)}</p>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-brand-navy">{formatCLP(pairPrice(p))}</span>
                          <button onClick={() => setCart(cart.filter((x) => x.id !== p.id))} className="p-1 rounded-full text-slate-400 hover:text-red-500 hover:bg-red-50" aria-label={`Quitar par ${indexOf(p.id)}`}><X size={16} /></button>
                        </div>
                      </div>
                      <input className="input py-2 mt-2 text-sm" placeholder='Referencia (opcional), ej. "Air Force 1 blancas"' maxLength={60}
                        value={p.note} onChange={(e) => setNote(p.id, e.target.value)} />
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {EXTRA_IDS.map((e) => {
                          const on = p.extras.includes(e);
                          return (
                            <button key={e} type="button" onClick={() => toggleExtra(p.id, e)} aria-pressed={on}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${on ? 'bg-brand-amber border-brand-amber text-brand-navy' : 'bg-white border-slate-200 text-slate-600'}`}>
                              {on && <Check size={12} strokeWidth={3} />} {EXTRAS[e].name.split(' / ')[0]} +{formatCLP(EXTRAS[e].price)}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* Extras */}
      <div>
        <h3 className="font-extrabold text-brand-navy">Servicios extra</h3>
        <p className="text-xs text-slate-500 mb-2">{cart.length === 0 ? 'Primero agrega al menos un par.' : `Cada + suma el extra al siguiente par que no lo tenga (máx. ${cart.length}).`}</p>
        <div className="card divide-y divide-slate-100">
          {EXTRA_IDS.map((e) => {
            const x = EXTRAS[e];
            const n = countExtra(e);
            return (
              <div key={e} className={`flex items-center justify-between gap-3 p-3.5 ${cart.length === 0 ? 'opacity-50' : ''}`}>
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-brand-navy">{x.name}</p>
                  <p className="text-xs text-slate-500">{x.detail}</p>
                  {n > 0 && <p className="text-[11px] font-semibold text-[#8a6200] mt-0.5">En {n} de {cart.length} par{cart.length !== 1 ? 'es' : ''}</p>}
                </div>
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  <span className="text-sm font-bold text-brand-navy">+{formatCLP(x.price)}</span>
                  <Stepper tone="amber" label={x.name} value={n} onDec={() => removeExtra(e)} onInc={() => addExtra(e)} incDisabled={n >= cart.length} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {cart.length > 0 && (
        <div className="card p-4">
          <p className="font-extrabold text-brand-navy mb-1.5">Tu carrito</p>
          <PriceBreakdown p={t} compact />
        </div>
      )}
    </div>
  );
}
