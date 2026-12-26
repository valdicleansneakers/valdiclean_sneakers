import { CalendarDays, Clock, Gift, MapPin, User } from 'lucide-react';
import type { CartPair, Customer } from '../types';
import { EXTRAS, SERVICES, STAMPS_FOR_FREE } from '../lib/catalog';
import PriceBreakdown from './PriceBreakdown';
import { formatCLP, formatLong, formatPhone } from '../lib/format';
import { calculateOrderPricing } from '../lib/pricing';
import { cycleFor } from '../lib/schedule';
import { useAppState } from '../lib/store';

interface Props {
  cart: CartPair[];
  date: string | null;
  receptionSlot: string; deliverySlot: string;
  receptionPoint: string; deliveryPoint: string;
  name: string; phone: string; phoneOk: boolean; instagram: string;
  customer?: Customer;
  redeemLoyalty: boolean;
  notes: string;
}

const Missing = ({ children }: { children: string }) => <span className="italic text-slate-400">{children}</span>;

/** Vista previa de toda la reserva; tolera datos incompletos */
export default function SummaryStep({ cart, date, receptionSlot, deliverySlot, receptionPoint, deliveryPoint, name, phone, phoneOk, instagram, customer, redeemLoyalty, notes }: Props) {
  const { settings } = useAppState();
  const t = calculateOrderPricing(cart, redeemLoyalty, settings);
  const cy = date ? cycleFor(settings, date) : null;

  const stages = [
    { t: 'Recepción', s: 'Día anterior', d: cy?.reception, h: receptionSlot, p: receptionPoint, needsExtra: true },
    { t: 'Limpieza', s: 'En taller', d: cy?.cleaning, h: 'En taller', p: '', needsExtra: false },
    { t: 'Entrega', s: 'Día siguiente', d: cy?.delivery, h: deliverySlot, p: deliveryPoint, needsExtra: true },
  ];

  return (
    <div className="space-y-3">
      {/* Cliente */}
      <div className="card p-3.5 flex items-center gap-3">
        <span className="w-9 h-9 rounded-full bg-brand-blue/10 grid place-items-center text-brand-blue flex-shrink-0"><User size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-brand-navy truncate">{name.trim() || <Missing>Sin nombre</Missing>}</p>
          <p className="text-sm text-slate-500">
            {phoneOk || instagram
              ? [phoneOk ? formatPhone(phone) : '', instagram].filter(Boolean).join(' · ')
              : <Missing>Sin WhatsApp ni Instagram</Missing>}
          </p>
        </div>
        {customer && (
          <span className={`chip flex-shrink-0 ${customer.freeCredits > 0 ? 'bg-brand-amber text-brand-navy' : 'bg-brand-cyan/15 text-brand-blue'}`}>
            <Gift size={12} /> {customer.freeCredits > 0 ? '5º pedido gratis' : `${customer.stamps}/${STAMPS_FOR_FREE} pedidos`}
          </span>
        )}
      </div>

      {/* Ciclo */}
      <div className="card p-3.5 space-y-2.5">
        {stages.map((x) => (
          <div key={x.t} className="flex gap-3">
            <span className="text-[10px] font-black uppercase text-brand-blue w-16 flex-shrink-0 pt-0.5">{x.t}<br /><span className="text-slate-400">{x.s}</span></span>
            <div className="min-w-0 text-sm">
              <p className="font-bold text-brand-navy flex items-center gap-1"><CalendarDays size={13} />{x.d ? formatLong(x.d) : <Missing>Sin fecha</Missing>}</p>
              {x.needsExtra ? (
                <>
                  <p className="text-slate-600 flex items-center gap-1"><Clock size={13} />{x.h || <Missing>Sin horario</Missing>}</p>
                  <p className="text-slate-600 flex items-start gap-1"><MapPin size={13} className="mt-0.5 flex-shrink-0" />{x.p || <Missing>Sin punto de encuentro</Missing>}</p>
                </>
              ) : <p className="text-slate-600 flex items-center gap-1"><Clock size={13} />{x.h}</p>}
            </div>
          </div>
        ))}
      </div>

      {/* Pares */}
      <div className="card divide-y divide-slate-100">
        {t.pairs.length === 0 && <p className="p-4 text-sm"><Missing>Aún no agregas pares</Missing></p>}
        {t.pairs.map((p, i) => (
          <div key={p.id} className="p-3.5">
            <div className="flex justify-between gap-2">
              <div>
                <p className="font-bold text-brand-navy">Par {i + 1} · {SERVICES[p.service].name}</p>
                {p.note && <p className="text-xs italic text-slate-500">“{p.note}”</p>}
              </div>
              <p className="font-bold text-brand-navy">{formatCLP(p.basePrice)}</p>
            </div>
            {p.extras.map((e) => (
              <div key={e} className="flex justify-between text-sm text-slate-600 mt-1"><span>+ {EXTRAS[e].name}</span><span>{formatCLP(EXTRAS[e].price)}</span></div>
            ))}
            {p.freeApplied && <p className="chip bg-brand-amber text-brand-navy mt-2">🎁 Gratis (5º pedido)</p>}
          </div>
        ))}
        <div className="p-3.5">
          <PriceBreakdown p={t} />
          <p className="text-[11px] text-slate-400 mt-1">Pagas al momento de la recepción o entrega.</p>
        </div>
      </div>
      {notes && <div className="card p-3.5 text-sm"><b className="text-brand-navy">Comentarios:</b> {notes}</div>}
    </div>
  );
}
