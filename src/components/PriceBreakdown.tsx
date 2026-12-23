import { LOYALTY_LABEL, PACK_LABEL, PACK_RULE } from '../lib/catalog';
import { formatCLP } from '../lib/format';
import type { OrderPricing } from '../lib/pricing';

/** Desglose estándar: Subtotal · Fidelidad (5º pedido gratis) · Pack 3+ pares (-15%) · Total a pagar */
export default function PriceBreakdown({ p, compact = false }: { p: OrderPricing; compact?: boolean }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm"><span>Subtotal</span><span className="font-semibold">{formatCLP(p.subtotalBruto)}</span></div>
      {p.descuentoFidelidad > 0 && (
        <div className="flex justify-between text-sm text-[#a77400]"><span>{LOYALTY_LABEL}</span><span className="font-semibold">−{formatCLP(p.descuentoFidelidad)}</span></div>
      )}
      {p.packApplied && (
        <div className="flex justify-between text-sm text-brand-blue"><span>{PACK_LABEL}</span><span className="font-semibold">−{formatCLP(p.descuentoPack15)}</span></div>
      )}
      <div className={`flex justify-between pt-1 ${compact ? 'text-base' : 'text-lg'}`}>
        <span className="font-extrabold text-brand-navy">Total a pagar</span><span className="font-black text-brand-navy">{formatCLP(p.totalFinal)}</span>
      </div>
      {p.packApplied && p.descuentoFidelidad > 0 && <p className="text-[11px] text-slate-500 bg-brand-bg rounded-lg p-2">{PACK_RULE}</p>}
    </div>
  );
}
