import { Bell, BellOff, BellRing, Check, CheckCheck, Loader2, MapPin, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { shortPoint } from '../lib/catalog';
import { formatShort } from '../lib/format';
import { markSeen, useInboxAlerts, useNewOrders } from '../lib/inbox';
import { disablePush, enablePush, getPushState, testPush, type PushState } from '../lib/push';
import { useAppState } from '../lib/store';
import { useIsDesktop } from '../lib/useIsDesktop';

type Notify = (m: string, k?: 'ok' | 'error') => void;

/** Activar Web Push en este teléfono o computador (sólo panel del dueño; el permiso se pide al tocar el botón) */
function PushControl({ notify, compact, boxed = false }: { notify: Notify; compact: boolean; boxed?: boolean }) {
  const [st, setSt] = useState<PushState>('checking');
  const [busy, setBusy] = useState(false);
  const pc = useIsDesktop();
  const dev = pc ? 'este computador' : 'este teléfono';
  const refresh = () => getPushState().then(setSt).catch(() => setSt('unsupported'));
  useEffect(() => { refresh(); }, []);
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) notify(ok); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); refresh(); }
  };

  if (st === 'checking' || st === 'no-server') return null;
  const box = (el: JSX.Element) => (boxed ? <div className="card px-3 py-2.5 mb-3">{el}</div> : el);
  if (st === 'on') {
    return box(
      <div className={`flex items-center gap-2 text-xs ${compact ? '' : 'pt-2 border-t border-slate-100'}`}>
        <BellRing size={14} className="text-emerald-600 shrink-0" />
        <span className="flex-1 text-slate-600">Notificaciones activas en {dev}{pc && <span className="text-slate-400"> · llegan mientras el navegador esté abierto</span>}</span>
        <button className="font-bold text-brand-blue inline-flex items-center gap-1" disabled={busy}
          onClick={() => run(async () => { const r = await testPush(); if (!r.sent) throw new Error('No se pudo entregar la prueba. Revisa la configuración de la Edge Function.'); }, 'Prueba enviada: debería llegar en segundos')}>
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Probar
        </button>
        <button className="font-semibold text-slate-400" disabled={busy} onClick={() => run(disablePush, `Notificaciones desactivadas en ${dev}`)}>Desactivar</button>
      </div>
    );
  }
  const note: Partial<Record<PushState, string>> = {
    denied: pc
      ? 'El navegador de este computador bloqueó las notificaciones. Haz clic en el candado junto a la dirección → Notificaciones → Permitir, y recarga la página. Revisa también que las notificaciones del navegador estén activadas en Windows o macOS. Mientras tanto, te avisamos con sonido cuando el panel está abierto.'
      : 'Las notificaciones están bloqueadas en este navegador. Actívalas en los ajustes del sitio (candado junto a la dirección). Mientras tanto, te avisamos con sonido cuando la app está abierta.',
    insecure: 'Las notificaciones push sólo funcionan en la dirección segura (https://valdiclean-sneakers.vercel.app). Abre el panel desde ahí para activarlas.',
    'needs-install': 'En iPhone: toca Compartir → “Agregar a pantalla de inicio”, abre la app desde ese ícono y vuelve aquí para activar las notificaciones.',
    unsupported: pc
      ? 'Este navegador no permite notificaciones push. Usa Chrome, Edge, Firefox o Safari actualizado. Mientras tanto, te avisamos con sonido y contador cuando el panel está abierto.'
      : 'Este navegador no permite notificaciones push. Te avisamos con sonido y contador cuando la app está abierta.',
  };
  return box(
    <div className={`space-y-1.5 ${compact ? '' : 'pt-2 border-t border-slate-100'}`}>
      {st === 'off' && pc && <p className="text-[11px] text-slate-500">El navegador te pedirá permiso: elige <b>Permitir</b>. Puedes activarlas también en tu celular; cada dispositivo recibe sus avisos.</p>}
      {st === 'off' && (
        <button className="btn-navy w-full lg:w-auto lg:px-5 py-2.5 text-sm" disabled={busy} onClick={() => run(enablePush, `¡Listo! Te avisaremos cada reserva nueva en ${dev}`)}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Bell size={16} />} Activar notificaciones en {dev}
        </button>
      )}
      {note[st] && <p className="text-[11px] text-slate-500 flex gap-1.5"><BellOff size={13} className="shrink-0 mt-0.5" /> {note[st]}</p>}
    </div>
  );
}

/** Bandeja en tiempo real: reservas nuevas que el dueño aún no ha visto */
export default function OwnerInbox({ notify }: { notify: Notify }) {
  const state = useAppState();
  const fresh = useNewOrders(state.orders);
  useInboxAlerts(fresh, (o) => notify(`🔔 Nueva reserva ${o.id} · ${o.pairs.length} par${o.pairs.length === 1 ? '' : 'es'}`));

  if (!fresh.length) {
    return <PushControl notify={notify} compact boxed />;
  }
  return (
    <section className="card p-3 mb-3 border-2 border-brand-amber/70 space-y-2 animate-fade-up" aria-label="Reservas nuevas" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold text-brand-navy flex items-center gap-1.5"><BellRing size={16} className="text-brand-amber" /> {fresh.length} reserva{fresh.length === 1 ? '' : 's'} nueva{fresh.length === 1 ? '' : 's'}</p>
        <button className="text-[11px] font-bold text-brand-blue inline-flex items-center gap-1" onClick={() => markSeen(...fresh.map((o) => o.id))}><CheckCheck size={13} /> Marcar vistas</button>
      </div>
      <ul className="space-y-1.5">
        {fresh.slice(0, 6).map((o) => (
          <li key={o.id} className="rounded-xl bg-brand-amber/10 border border-brand-amber/30 p-2.5 flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-brand-blue flex items-center gap-1.5">
                <span className="chip bg-brand-amber text-brand-navy px-1.5 py-0">Nueva</span> {o.id}
              </p>
              <p className="text-sm font-bold text-brand-navy truncate">{o.customerName.split(' ')[0]} · {o.pairs.length} par{o.pairs.length === 1 ? '' : 'es'}</p>
              <p className="text-[11px] text-slate-600 flex items-start gap-1"><MapPin size={11} className="mt-0.5 shrink-0" /> Recepción {shortPoint(o.receptionPoint)} · {formatShort(o.receptionDate)} · {o.receptionSlot}</p>
            </div>
            <button className="shrink-0 w-8 h-8 rounded-full bg-white border border-slate-200 grid place-items-center text-emerald-600" aria-label={`Marcar ${o.id} como vista`} onClick={() => markSeen(o.id)}><Check size={16} /></button>
          </li>
        ))}
      </ul>
      {fresh.length > 6 && <p className="text-[11px] text-slate-500">y {fresh.length - 6} más en la pestaña Pedidos.</p>}
      <PushControl notify={notify} compact={false} />
    </section>
  );
}
