import { Gift, Footprints } from 'lucide-react';
import type { Customer } from '../types';
import { FREE_ORDER_NUMBER, STAMPS_FOR_FREE } from '../lib/catalog';

/** Club Valdiclean: 4 sellos (pedidos completados) + 5º espacio GRATIS */
export default function LoyaltyCard({ customer, compact = false }: { customer: Customer; compact?: boolean }) {
  const hasFree = customer.freeCredits > 0;
  const filled = hasFree ? STAMPS_FOR_FREE : customer.stamps;
  const left = STAMPS_FOR_FREE - customer.stamps;
  return (
    <div className={`rounded-2xl text-white bg-gradient-to-br from-brand-navy via-[#124b80] to-brand-blue relative overflow-hidden ${compact ? 'p-3.5' : 'p-5'}`}>
      <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-brand-cyan/20" />
      <div className="absolute right-10 -bottom-8 w-20 h-20 rounded-full bg-brand-cyan/10" />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[.2em] text-brand-cyan font-bold">Club Valdiclean</p>
          <p className={`font-extrabold ${compact ? 'text-base' : 'text-lg'}`}>{customer.name}</p>
        </div>
        <p className="text-xs text-white/70 text-right">{customer.totalCleanings} pedido{customer.totalCleanings !== 1 ? 's' : ''}<br />completado{customer.totalCleanings !== 1 ? 's' : ''}</p>
      </div>
      <div className="relative mt-3 grid grid-cols-5 gap-2 items-center">
        {Array.from({ length: STAMPS_FOR_FREE }).map((_, i) => (
          <div key={i} className="text-center">
            <div className={`aspect-square rounded-full grid place-items-center border-2 transition ${i < filled ? 'bg-brand-cyan border-brand-cyan animate-pop' : 'border-white/30'}`}
              style={{ animationDelay: `${i * 60}ms` }}>
              <Footprints size={compact ? 15 : 19} className={i < filled ? 'text-white' : 'text-white/40'} />
            </div>
            <span className="text-[9px] text-white/60 font-semibold">{i + 1}º</span>
          </div>
        ))}
        <div className="text-center">
          <div className={`aspect-square rounded-full grid place-items-center bg-brand-amber text-brand-navy ${hasFree ? 'ring-4 ring-brand-amber/40 animate-pulse' : ''}`}>
            <div className="text-center leading-none">
              <Gift size={compact ? 13 : 16} className="mx-auto" />
              <span className="block text-[8px] font-black mt-0.5">GRATIS</span>
            </div>
          </div>
          <span className="text-[9px] text-brand-amber font-bold">{FREE_ORDER_NUMBER}º pedido</span>
        </div>
      </div>
      <p className="relative mt-2.5 text-sm">
        {hasFree
          ? <span className="font-bold text-brand-amber">¡Canje disponible! Tu {FREE_ORDER_NUMBER}º pedido trae 1 limpieza gratis 🎉{customer.freeCredits > 1 ? ` (tienes ${customer.freeCredits})` : ''}</span>
          : <span className="text-white/85">Llevas {customer.stamps} de {STAMPS_FOR_FREE} pedidos · {left === 1 ? 'tu próximo pedido completado libera' : `te faltan ${left} para`} tu limpieza gratis</span>}
      </p>
    </div>
  );
}
