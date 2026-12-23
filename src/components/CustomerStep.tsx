import { AtSign, Gift, Phone, User } from 'lucide-react';
import type { CartPair, Customer } from '../types';
import { LOYALTY_RULE, SERVICES } from '../lib/catalog';
import { cheapestPairId } from '../lib/pricing';
import { formatCLP, isValidInstagram, isValidPhone, normalizeInstagram } from '../lib/format';
import { findCustomer, useAppState } from '../lib/store';
import LoyaltyCard from './LoyaltyCard';

interface Props {
  name: string; setName: (s: string) => void;
  phone: string; setPhone: (s: string) => void;
  instagram: string; setInstagram: (s: string) => void;
  notes: string; setNotes: (s: string) => void;
  cart: CartPair[];
  redeemLoyalty: boolean; setRedeemLoyalty: (v: boolean) => void;
}

/** Tarjeta Club Valdiclean vinculada por WhatsApp o por @usuario de Instagram */
export function useCustomerLookup(phone: string, instagram: string): Customer | undefined {
  const state = useAppState();
  return findCustomer(state.customers, phone, instagram);
}

export default function CustomerStep({ name, setName, phone, setPhone, instagram, setInstagram, notes, setNotes, cart, redeemLoyalty, setRedeemLoyalty }: Props) {
  const customer = useCustomerLookup(phone, instagram);
  const { loyaltyCoversExtras } = useAppState().settings;
  const phoneOk = isValidPhone(phone);
  const igOk = isValidInstagram(instagram);
  const linked = phoneOk || igOk;
  const canUseFree = !!customer && customer.freeCredits > 0;
  const freeIdx = cart.findIndex((p) => p.id === cheapestPairId(cart));
  const freePair = freeIdx >= 0 ? cart[freeIdx] : null;

  return (
    <div className="space-y-4 animate-fade-up">
      <div>
        <p className="text-sm text-slate-500">Con tu <b className="text-brand-navy">WhatsApp o tu Instagram</b> vinculamos tu tarjeta <b className="text-brand-navy">Club Valdiclean</b>. Basta con uno de los dos.</p>
      </div>
      <div className="card p-4 space-y-3">
        <div>
          <label className="label" htmlFor="phone">WhatsApp <span className="font-normal text-slate-400">(o deja tu Instagram más abajo)</span></label>
          <div className="relative">
            <Phone size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <span className="absolute left-10 top-1/2 -translate-y-1/2 text-slate-500 font-semibold">+56</span>
            <input id="phone" type="tel" inputMode="numeric" autoComplete="tel" className="input pl-[4.6rem]" placeholder="9 1234 5678"
              value={phone} onChange={(e) => setPhone(e.target.value)}
              onBlur={() => { if (customer && !name.trim()) setName(customer.name); if (customer?.instagram && !instagram) setInstagram(customer.instagram); }} />
          </div>
          {phone && !phoneOk && <p className="text-xs text-red-500 mt-1">Ingresa un celular chileno válido (9 dígitos, ej. 9 1234 5678).</p>}
        </div>
        <div>
          <label className="label" htmlFor="name">Nombre</label>
          <div className="relative">
            <User size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input id="name" autoComplete="name" className="input pl-10" placeholder="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="instagram">Instagram <span className="font-normal text-slate-400">(recomendado)</span></label>
          <div className="relative">
            <AtSign size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input id="instagram" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email"
              className="input pl-10" placeholder="tu_usuario" value={instagram.replace(/^@/, '')}
              onChange={(e) => setInstagram(e.target.value.replace(/\s+/g, ''))}
              onBlur={() => {
                if (instagram) setInstagram(normalizeInstagram(instagram));
                if (customer && !name.trim()) setName(customer.name);
                if (customer?.phone && !phone) setPhone(customer.phone.slice(2));
              }} />
          </div>
          {normalizeInstagram(instagram) && !igOk
            ? <p className="text-xs text-red-500 mt-1">Usuario no válido: sólo letras, números, punto y guion bajo (máx. 30).</p>
            : <p className="text-[11px] text-slate-400 mt-1">Escribe @usuario o usuario; lo guardamos como {igOk ? normalizeInstagram(instagram) : '@usuario'}.</p>}
        </div>
        <div>
          <label className="label" htmlFor="notes">Comentarios <span className="font-normal text-slate-400">(opcional)</span></label>
          <textarea id="notes" rows={2} className="input resize-none" placeholder="Ej. dirección de retiro, detalles de manchas…" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      {linked && (
        customer ? (
          <div className="space-y-3 animate-fade-up">
            <p className="text-sm text-brand-navy font-semibold">¡Hola de nuevo, {customer.name.split(' ')[0]}! 👋</p>
            <LoyaltyCard customer={customer} />
            {canUseFree && (
              <div className="card p-4 border-2 border-brand-amber/60">
                <label className={`flex items-start gap-3 ${cart.length ? 'cursor-pointer' : 'opacity-60'}`}>
                  <input type="checkbox" className="mt-1 w-5 h-5 accent-[#F5B727]" disabled={!cart.length} checked={redeemLoyalty && cart.length > 0}
                    onChange={(e) => setRedeemLoyalty(e.target.checked)} />
                  <span>
                    <span className="font-bold text-brand-navy flex items-center gap-1.5"><Gift size={16} className="text-brand-amber" /> Canjear mi limpieza GRATIS (5º pedido)</span>
                    <span className="text-xs text-slate-500 block">
                      {freePair
                        ? <>Se descuenta el servicio base de menor valor: <b className="text-brand-navy">Par {freeIdx + 1} · {SERVICES[freePair.service].name} (−{formatCLP(SERVICES[freePair.service].price)})</b>. </>
                        : 'Agrega pares en el bloque 1 para canjearla. '}
                      {loyaltyCoversExtras ? 'Los extras de ese par también quedan cubiertos.' : 'Los extras se cobran normalmente.'}
                    </span>
                  </span>
                </label>
              </div>
            )}
          </div>
        ) : (
          <div className="card p-4 bg-brand-cyan/5 border-brand-cyan/30 animate-fade-up">
            <p className="font-bold text-brand-navy">¡Bienvenid@ al Club Valdiclean! ✨</p>
            <p className="text-sm text-slate-600">Crearemos tu tarjeta con {phoneOk && igOk ? 'tu WhatsApp e Instagram' : phoneOk ? 'este número' : 'tu Instagram'}. {LOYALTY_RULE}</p>
          </div>
        )
      )}
    </div>
  );
}
