import { CheckCircle2, Plus, Search } from 'lucide-react';
import WhatsAppShare from './WhatsAppShare';
import ShareActions from './ShareActions';
import type { Order } from '../types';
import { formatCLP, formatLong } from '../lib/format';
import { pointLabel } from '../lib/catalog';
import { useAppState } from '../lib/store';
import { whatsappLink, whatsappSummary } from '../lib/whatsapp';
import LoyaltyCard from './LoyaltyCard';

export default function Confirmation({ order, onNew, onTrack }: { order: Order; onNew: () => void; onTrack?: () => void }) {
  const state = useAppState();
  const customer = state.customers.find((c) => c.id === order.customerId);

  return (
    <div className="space-y-4 animate-fade-up pb-8">
      <div className="card p-6 text-center overflow-hidden relative">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand-blue via-brand-cyan to-brand-amber" />
        <CheckCircle2 size={64} className="mx-auto text-emerald-500 animate-pop" />
        <h2 className="text-2xl font-black text-brand-navy mt-3">¡Reserva confirmada!</h2>
        <p className="text-slate-500 text-sm">Tu número de orden es</p>
        <p className="text-3xl font-black tracking-wider text-brand-blue mt-1">{order.id}</p>
        <p className="text-sm text-slate-500 mt-1">{order.customerName}{order.instagram ? ` · ${order.instagram}` : ''}</p>
        <div className="mt-4 text-sm text-left bg-brand-bg rounded-xl p-3 space-y-1">
          <p>📥 <b>Recepción:</b> {formatLong(order.receptionDate)}, {order.receptionSlot}<br /><span className="text-slate-500">📍 {pointLabel(order.receptionPoint)}</span></p>
          <p>🧼 <b>Limpieza:</b> {formatLong(order.cleaningDate)}</p>
          <p>📦 <b>Entrega:</b> {formatLong(order.deliveryDate)}, {order.deliverySlot}<br /><span className="text-slate-500">📍 {pointLabel(order.deliveryPoint)}</span></p>
          <p className="pt-1 text-base">💰 <b>Total:</b> <span className="font-black text-brand-navy">{formatCLP(order.total)}</span>{order.discount > 0 && <span className="chip bg-brand-amber text-brand-navy ml-2">5º pedido gratis</span>}{order.packDiscount > 0 && <span className="chip bg-brand-cyan text-white ml-2">-15% pack</span>}</p>
        </div>
      </div>

      <div className="grid gap-2">
        <ShareActions order={order} customer={customer} businessInstagram={state.settings.businessInstagram} />
        <WhatsAppShare label="Enviar resumen por WhatsApp" whatsappUrl={whatsappLink(whatsappSummary(order), state.settings.businessWhatsapp)} message={whatsappSummary(order)} />
      </div>

      {customer && <LoyaltyCard customer={customer} compact />}
      <p className="text-xs text-center text-slate-500">Tu pedido suma a la tarjeta cuando retiras tus zapatillas listas.</p>
      {onTrack && (
        <button className="btn-navy w-full" onClick={() => { try { const u = new URL(location.href); u.searchParams.set('orden', order.id); history.replaceState(null, '', u); } catch { /* */ } onTrack(); }}>
          <Search size={18} /> Seguir mi pedido
        </button>
      )}
      <button className="btn-ghost w-full" onClick={onNew}><Plus size={18} /> Hacer otra reserva</button>
    </div>
  );
}
