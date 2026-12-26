import { AlertTriangle, ArrowRight, CalendarCheck, Check, CheckCircle2, ChevronDown, ClipboardCheck, ShoppingBag, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { CartPair, Order, ResultCase } from '../types';
import { EXTRAS, SERVICES, shortPoint } from '../lib/catalog';
import { formatCLP, formatLong, formatShort, isValidInstagram, isValidPhone, normalizeInstagram, normalizePhone, uid } from '../lib/format';
import { calculateOrderPricing } from '../lib/pricing';
import { dayAvailability, freeOn } from '../lib/schedule';
import { createOrder, getState, previewCustomer, previewOrder, useAppState, type NewOrderInput } from '../lib/store';
import { whatsappLink, whatsappSummary } from '../lib/whatsapp';
import CalendarStep from './CalendarStep';
import CartStep from './CartStep';
import Confirmation from './Confirmation';
import CustomerStep, { useCustomerLookup } from './CustomerStep';
import SummaryStep from './SummaryStep';
import Services from './Services';
import Reviews from './Reviews';
import HowToBook from './HowToBook';
import Results from './Results';
import WhatsAppShare from './WhatsAppShare';
import ShareActions from './ShareActions';
import { createOrderRemote, lookupCard, useRemoteStatus } from '../lib/remote';
import { PackBadge, Toast } from './ui';

type BlockId = 1 | 2 | 3 | 4;

/** Encabezado + contenido desplegable de un bloque */
function Block({ id, title, icon: I, summary, done, open, onToggle, children, innerRef }: {
  id: BlockId; title: string; icon: typeof ShoppingBag; summary: ReactNode; done: boolean;
  open: boolean; onToggle: () => void; children: ReactNode; innerRef: (el: HTMLElement | null) => void;
}) {
  return (
    <section ref={innerRef} className={`card overflow-hidden border-2 transition scroll-mt-3 ${open ? 'border-brand-blue' : done ? 'border-brand-cyan/40' : 'border-transparent'}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`bloque-${id}`}
        className="w-full flex items-center gap-3 p-4 text-left active:bg-slate-50">
        <span className={`w-9 h-9 rounded-full grid place-items-center flex-shrink-0 transition ${done ? 'bg-brand-cyan text-white' : open ? 'bg-brand-blue text-white' : 'bg-slate-100 text-slate-500'}`}>
          {done ? <Check size={18} strokeWidth={3} /> : <I size={17} />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-brand-cyan">Bloque {id}</span>
          <span className="block font-extrabold text-brand-navy leading-tight">{title}</span>
          <span className="block text-sm text-slate-500 truncate">{summary}</span>
        </span>
        <ChevronDown size={20} className={`text-brand-navy flex-shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={`bloque-${id}`} className="px-4 pb-4 pt-1 border-t border-slate-100 animate-fade-up">
          {children}
        </div>
      )}
    </section>
  );
}

export default function BookingFlow({ onTrack }: { onTrack?: () => void }) {
  const state = useAppState();
  const [open, setOpen] = useState<Set<BlockId>>(() => new Set<BlockId>([1]));
  const [cart, setCart] = useState<CartPair[]>([]);
  const desktop = useIsDesktop();
  // la barra inferior aparece sólo después de abrir "Zapatillas y Precios" y con al menos 1 par
  const [seenCart, setSeenCart] = useState(false);
  useEffect(() => { if (open.has(1)) setSeenCart(true); }, [open]);
  const showBar = cart.length > 0 && (seenCart || open.has(1));
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => { barRef.current?.toggleAttribute('inert', !showBar); }, [showBar]); // oculta: sin foco ni toques
  // avisa al botón del Chat Zapatín para que no tape la barra
  useEffect(() => { document.body.dataset.vcBar = showBar ? '1' : '0'; return () => { document.body.dataset.vcBar = '0'; }; }, [showBar]);
  const [date, setDate] = useState<string | null>(null);
  const [receptionSlot, setReceptionSlot] = useState('');
  const [deliverySlot, setDeliverySlot] = useState('');
  const [receptionPoint, setReceptionPoint] = useState('');
  const [deliveryPoint, setDeliveryPoint] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [notes, setNotes] = useState('');
  const [redeemLoyalty, setRedeemLoyalty] = useState(false);
  const [done, setDone] = useState<Order | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'error' } | null>(null);
  const refs = useRef<Record<number, HTMLElement | null>>({});
  const customer = useCustomerLookup(phone, instagram);
  const remote = useRemoteStatus();
  /** con Supabase (cliente): el servidor valida cupos y asigna el N° de orden al confirmar */
  const online = remote.mode === 'public';
  const [saving, setSaving] = useState(false);
  const { dailyCapacity } = state.settings;

  // El beneficio sólo aplica si el cliente tiene crédito y el par sigue en el carrito
  useEffect(() => {
    if (redeemLoyalty && (!customer || customer.freeCredits < 1)) setRedeemLoyalty(false);
  }, [customer, redeemLoyalty]);
  // con Supabase: trae la tarjeta Club Valdiclean del servidor cuando el WhatsApp o @usuario es válido
  useEffect(() => {
    if (!online || !(isValidPhone(phone) || isValidInstagram(instagram))) return;
    const t = setTimeout(() => {
      lookupCard(isValidPhone(phone) ? normalizePhone(phone) : '', isValidInstagram(instagram) ? normalizeInstagram(instagram) : '');
    }, 450);
    return () => clearTimeout(t);
  }, [online, phone, instagram]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2800); return () => clearTimeout(t); } }, [toast]);
  useEffect(() => { if (done) window.scrollTo({ top: 0, behavior: 'smooth' }); }, [done]);

  const toggle = (id: BlockId) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  /** Abre (sin cerrar) un bloque y lo lleva a la vista */
  const openBlock = (id: BlockId) => {
    setOpen((s) => new Set(s).add(id));
    setTimeout(() => refs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  /* ---------- cálculos y validación ---------- */
  const redeem = redeemLoyalty && !!customer && customer.freeCredits > 0;
  const totals = calculateOrderPricing(cart, redeem, state.settings);
  const maxPairs = date ? Math.min(dailyCapacity, freeOn(state, date)) : dailyCapacity;
  const freeOnDate = date ? freeOn(state, date) : dailyCapacity;
  const dateFits = !!date && dayAvailability(state, date, Math.max(1, cart.length)) === 'available';

  const pairsOk = cart.length > 0;
  const scheduleOk = dateFits && !!receptionPoint && !!deliveryPoint && !!receptionSlot && !!deliverySlot;
  const phoneOk = isValidPhone(phone);
  const igTyped = !!normalizeInstagram(instagram);
  const igOk = isValidInstagram(instagram);
  // Contacto: nombre + (WhatsApp válido o Instagram válido). Un dato escrito pero inválido se marca para corregir.
  const phoneBad = !!phone.trim() && !phoneOk;
  const igBad = igTyped && !igOk;
  const contactOk = name.trim().length >= 2 && (phoneOk || igOk) && !phoneBad && !igBad;
  const allOk = pairsOk && scheduleOk && contactOk;

  const missing: { block: BlockId; text: string }[] = [];
  if (!pairsOk) missing.push({ block: 1, text: 'Agrega al menos 1 par de zapatillas' });
  if (!date) missing.push({ block: 2, text: 'Elige tu día de limpieza' });
  else if (!dateFits) missing.push({ block: 2, text: `El ${formatLong(date)} ya no tiene cupos para ${cart.length} pares: elige otro día` });
  if (!receptionPoint || !deliveryPoint) missing.push({ block: 2, text: 'Elige los puntos de recepción y entrega' });
  if (!receptionSlot || !deliverySlot) missing.push({ block: 2, text: 'Elige los horarios de recepción y entrega' });
  if (name.trim().length < 2) missing.push({ block: 3, text: 'Escribe tu nombre' });
  if (!phone.trim() && !igTyped) missing.push({ block: 3, text: 'Deja tu WhatsApp o tu Instagram' });
  if (phoneBad) missing.push({ block: 3, text: 'Corrige tu WhatsApp (9 dígitos, ej. 9 1234 5678)' });
  if (igBad) missing.push({ block: 3, text: 'Corrige tu usuario de Instagram' });

  /* ---------- pre-cargar desde "Últimos resultados" ---------- */
  const pickResult = (r: ResultCase) => {
    if (cart.length >= maxPairs) {
      setToast({ msg: date ? `El ${formatShort(date)} no tiene más cupos. Cambia la fecha en el bloque 2.` : `Máximo ${dailyCapacity} pares por día.`, kind: 'error' });
      return;
    }
    setCart([...cart, { id: uid(), service: r.service, extras: [...r.extras], note: r.title }]);
    const extras = r.extras.map((e) => EXTRAS[e].name).join(' + ');
    setToast({ msg: `Agregado: ${SERVICES[r.service].name}${extras ? ` + ${extras}` : ''}`, kind: 'ok' });
    openBlock(1);
  };

  /* ---------- confirmar ---------- */
  const input: NewOrderInput | null = date
    ? { name, phone: phoneOk ? phone : '', instagram: igOk ? instagram : '', cart, cleaningDate: date, receptionSlot, deliverySlot, receptionPoint, deliveryPoint, redeemLoyalty: redeem, notes: notes.trim() || undefined }
    : null;
  // Orden "borrador" (sin guardar): da el mismo N° y mensaje que tendrá al confirmar
  const draft = allOk && input ? previewOrder(input) : null;
  const draftMessage = draft ? whatsappSummary(draft) : '';
  const draftUrl = draft ? whatsappLink(draftMessage, state.settings.businessWhatsapp) : '';
  const draftCustomer = draft && input ? previewCustomer(input, draft) : undefined;

  const confirm = (): Order | null => {
    if (!allOk || !input) return null;
    if (online) { confirmOnline(); return null; }
    try {
      const o = createOrder(input);
      setDone(o);
      return o;
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: 'error' });
      openBlock(2);
      return null;
    }
  };
  /** Reserva en línea: el servidor revalida cupos y bloques, y entrega el N° definitivo */
  const confirmOnline = async () => {
    if (!input || saving) return;
    setSaving(true);
    try {
      setDone(await createOrderRemote(input));
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: 'error' });
      if (/cupo|horario|bloque|día|fecha/i.test((e as Error).message)) openBlock(2);
    } finally {
      setSaving(false);
    }
  };
  /**
   * Para acciones que deben ocurrir en el mismo toque (abrir WhatsApp/Instagram, compartir o descargar el PDF):
   * se valida al tiro (cupos) y la reserva se guarda justo después, para que el cambio de pantalla
   * no anule la acción del navegador.
   */
  const scheduleConfirm = () => {
    if (!allOk || !date || freeOn(getState(), date) < cart.length) {
      setToast({ msg: 'Ese día ya no tiene cupos suficientes. Elige otra fecha.', kind: 'error' });
      openBlock(2);
      return false;
    }
    setTimeout(() => confirm(), 0);
    return true;
  };
  const reset = () => {
    setOpen(new Set<BlockId>([1])); setCart([]); setDate(null); setReceptionSlot(''); setDeliverySlot('');
    setReceptionPoint(''); setDeliveryPoint(''); setNotes(''); setRedeemLoyalty(false); setDone(null);
  };

  if (done) return <Confirmation order={done} onNew={reset} onTrack={onTrack} />;

  /* ---------- resúmenes de encabezado ---------- */
  const s1 = pairsOk ? `${cart.length} par${cart.length !== 1 ? 'es' : ''} · ${formatCLP(totals.totalFinal)}${totals.packApplied ? ' · -15% pack' : ''}` : 'Servicios, extras y precios';
  const s2 = date
    ? `${formatShort(date)}${receptionPoint || deliveryPoint ? ` · ${shortPoint(receptionPoint)} → ${shortPoint(deliveryPoint)}` : ''}`
    : 'Revisa cupos, puntos y horarios';
  const s3 = contactOk ? `${name.trim()}${igOk ? ` · ${normalizeInstagram(instagram)}` : ''}${customer ? ` · ${customer.freeCredits > 0 ? '🎁 5º pedido gratis disponible' : `${customer.stamps}/4 pedidos`}` : ''}` : 'Nombre, WhatsApp o Instagram y Club Valdiclean';
  const s4 = allOk ? 'Todo listo para agendar ✓' : `Falta${missing.length > 1 ? 'n' : ''} ${missing.length} dato${missing.length > 1 ? 's' : ''}`;
  const reg = (id: BlockId) => (el: HTMLElement | null) => { refs.current[id] = el; };

  const summary = (
    <>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-[11px] text-slate-500 leading-none">{cart.length} par{cart.length !== 1 ? 'es' : ''}{totals.descuentoFidelidad > 0 ? ' · 5º gratis' : ''}</p>
              <PackBadge pairs={cart.length} compact />
            </div>
            <p className="text-xl font-black text-brand-navy leading-tight">
              {formatCLP(totals.totalFinal)}
              {totals.descuentoFidelidad + totals.descuentoPack15 > 0 && <span className="ml-1.5 text-xs font-semibold text-slate-400 line-through">{formatCLP(totals.subtotalBruto)}</span>}
            </p>
            <p className={`text-[11px] truncate ${allOk ? 'text-emerald-600' : 'text-[#a77400]'}`}>{allOk ? 'Listo para agendar' : missing.find((m) => m.block !== 1)?.text}</p>
          </div>
          <button className="btn-primary" onClick={() => openBlock(4)}>Ver resumen <ArrowRight size={18} /></button>
    </>
  );

  const intro = (
    <div className="mb-3 space-y-2" id="haz-tu-pedido">
      <p className="text-sm text-slate-500 pr-9 lg:pr-0">Abre los bloques en el orden que quieras. Toca un bloque para desplegarlo o cerrarlo.</p>
      <HowToBook dailyCapacity={dailyCapacity} onStart={() => openBlock(1)} />
    </div>
  );
  const blocksTop = (
    <>
        <Block id={1} title="Zapatillas y Precios" icon={ShoppingBag} summary={s1} done={pairsOk} open={open.has(1)} onToggle={() => toggle(1)} innerRef={reg(1)}>
          <CartStep redeemLoyalty={redeem} cart={cart} setCart={setCart} maxPairs={maxPairs} dailyCapacity={dailyCapacity} date={date} onOpenDate={() => openBlock(2)} />
        </Block>

        <Block id={2} title="Fecha y Horarios" icon={CalendarCheck} summary={s2} done={scheduleOk} open={open.has(2)} onToggle={() => toggle(2)} innerRef={reg(2)}>
          {date && !dateFits && cart.length > 0 && (
            <div className="mb-3 flex gap-2 items-start rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
              <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" />
              <p>El {formatLong(date)} tiene <b>{freeOnDate} cupo{freeOnDate !== 1 ? 's' : ''} libre{freeOnDate !== 1 ? 's' : ''}</b> y llevas <b>{cart.length} pares</b>. Elige otro día o{' '}
                <button type="button" className="font-bold underline" onClick={() => openBlock(1)}>ajusta la cantidad en el bloque 1</button>.</p>
            </div>
          )}
          <CalendarStep pairs={cart.length} date={date} setDate={setDate}
            receptionSlot={receptionSlot} setReceptionSlot={setReceptionSlot} deliverySlot={deliverySlot} setDeliverySlot={setDeliverySlot}
            receptionPoint={receptionPoint} setReceptionPoint={setReceptionPoint} deliveryPoint={deliveryPoint} setDeliveryPoint={setDeliveryPoint} />
        </Block>

    </>
  );
  const blocksBottom = (
    <>
        <Block id={3} title="Tus Datos" icon={UserRound} summary={s3} done={contactOk} open={open.has(3)} onToggle={() => toggle(3)} innerRef={reg(3)}>
          <CustomerStep {...{ name, setName, phone, setPhone, instagram, setInstagram, notes, setNotes, cart, redeemLoyalty, setRedeemLoyalty }} />
        </Block>

        <Block id={4} title="Confirmación y Vista Previa" icon={ClipboardCheck} summary={s4} done={false} open={open.has(4)} onToggle={() => toggle(4)} innerRef={reg(4)}>
          <div className="space-y-3">
            {missing.length > 0 && (
              <div className="rounded-xl border border-brand-amber/60 bg-brand-amber/10 p-3.5" role="status">
                <p className="font-bold text-[#7a5600] text-sm mb-2">¡Ya casi! Te falta completar:</p>
                <ul className="space-y-1.5">
                  {missing.map((m) => (
                    <li key={m.text} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-[#7a5600]">• {m.text}</span>
                      <button type="button" onClick={() => openBlock(m.block)}
                        className="flex-shrink-0 chip bg-white border border-brand-amber text-brand-navy py-1">Abrir bloque {m.block} →</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <SummaryStep {...{ cart, date, receptionSlot, deliverySlot, receptionPoint, deliveryPoint, name, phone, phoneOk, instagram: igOk ? normalizeInstagram(instagram) : '', customer, redeemLoyalty: redeem, notes }} />

            <div className="grid gap-2 pt-1">
              <button className="btn-primary bg-emerald-600 hover:bg-emerald-700 w-full" disabled={!allOk || saving} onClick={() => confirm()}>
                <CheckCircle2 size={18} /> {saving ? 'Agendando…' : 'Confirmar reserva'}
              </button>
              <p className="text-[11px] text-center text-slate-400 -mt-1">
                {!allOk ? 'Se habilita cuando completes los datos de arriba.'
                  : online ? 'Guarda tu hora en línea, descuenta tus cupos y te da tu N° de orden. Luego podrás descargar, compartir y enviar el comprobante.'
                  : `Se guarda como ${draft?.id}, descuenta tus cupos del día y genera tu comprobante.`}
              </p>
              {!online && (
                <>
                  <ShareActions draft order={draft} customer={draftCustomer} businessInstagram={state.settings.businessInstagram}
                    disabled={!allOk} onBeforeAction={scheduleConfirm} />
                  <WhatsAppShare label="Agendar y enviar por WhatsApp" disabled={!allOk} whatsappUrl={draftUrl} message={draftMessage} onBeforeOpen={scheduleConfirm} />
                </>
              )}
            </div>
          </div>
        </Block>
    </>
  );

  return (
    <>
    {/* Escritorio (lg): vitrina a la izquierda (servicios → resultados → reseñas) y reserva fija a la derecha.
        Móvil: servicios → resultados → bloques 1 a 4 → reseñas. */}
    {desktop ? (
    <div className="grid grid-cols-12 gap-8 items-start">
      <div className="flex flex-col col-span-7 min-w-0">
        <Services />
        <Results onPick={pickResult} />
        <Reviews />
      </div>

      <aside className="col-span-5 sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto pr-1 -mr-1 scroll-smooth" aria-label="Reserva">
      {intro}
      <div className="space-y-3 pb-2">
        {blocksTop}
        {blocksBottom}
      </div>
      {/* Escritorio: resumen dentro de la columna de reserva (no tapa contenido) */}
      {cart.length > 0 && (
        <div className="hidden lg:block sticky bottom-0 pt-3 pb-1 bg-gradient-to-t from-brand-bg via-brand-bg to-transparent">
          <div className="card p-3.5 border-2 border-brand-blue/30 flex items-center gap-3">{summary}</div>
        </div>
      )}
      </aside>
    </div>
    ) : (
    <>
      {/* móvil: 1º Lo que ofrecemos · 2º Últimos resultados · 3º–6º Bloques de reserva · 7º Clientes felices */}
      <Services />
      <Results onPick={pickResult} />
      <div aria-label="Reserva" className="mt-2">
        {intro}
        <div className="space-y-3 pb-2">
          {blocksTop}
          {blocksBottom}
        </div>
      </div>
      <div className="mt-6"><Reviews /></div>
    </>
    )}

      {/* Barra inferior fija (sólo móvil/tablet) */}
      <div ref={barRef} aria-hidden={!showBar}
        className={`lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 pb-safe transition-transform duration-300 ${showBar ? 'translate-y-0' : 'translate-y-full pointer-events-none'}`}>
        <div className="max-w-xl mx-auto px-4 pt-3 flex items-center gap-3">
          {summary}
        </div>
      </div>
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} />
    </>
  );
}

/** true en pantallas de escritorio (≥ 1024 px, el breakpoint lg de Tailwind); se actualiza al cambiar el ancho */
function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}
