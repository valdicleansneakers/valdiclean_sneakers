import { CalendarPlus, Instagram, Lock, MessageCircle, Search, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import Admin from './components/Admin';
import BookingFlow from './components/BookingFlow';
import InstallPrompt from './components/InstallPrompt';
import { BrandLockup } from './components/Brand';
import Tracking from './components/Tracking';
import ChatZapatin from './components/ChatZapatin';
import Splash from './components/Splash';
import { useAppState } from './lib/store';

/** Prueba social de la cabecera (edítala aquí si cambia la cifra) */
const SOCIAL_PROOF = 'Más de 500 zapatillas limpiadas';
const cupos = (n: number) => `Cupos limitados: ${n} ${n === 1 ? 'par' : 'pares'} por día`;

type View = 'reservas' | 'admin' | 'seguimiento';
/** Rutas: #admin, #seguimiento o ?orden=VC-2026-XXXX (link del PDF/WhatsApp) */
const orderParam = () => { try { return new URLSearchParams(location.search).get('orden') ?? ''; } catch { return ''; } };
const viewFromUrl = (): View =>
  location.hash === '#admin' ? 'admin' : location.hash === '#seguimiento' || orderParam() ? 'seguimiento' : 'reservas';

export default function App() {
  const [view, setView] = useState<View>(viewFromUrl);
  const [installOpen, setInstallOpen] = useState(false);
  const [trackQ, setTrackQ] = useState(orderParam);
  const admin = view === 'admin';
  const { settings } = useAppState();
  const cap = Math.max(1, settings.dailyCapacity || 1);
  const wa = (settings.businessWhatsapp || '').replace(/\D/g, '');
  // reservas y panel usan todo el ancho en escritorio; el seguimiento sigue angosto y centrado
  const wide = view !== 'seguimiento';
  const box = `max-w-xl mx-auto px-4 ${wide ? 'lg:max-w-6xl lg:px-6' : ''}`;
  /** "Haz tu pedido": abre "Zapatillas y Precios" (Bloque 1), baja suave hasta él y le da el foco */
  const bookNow = () => {
    if (view !== 'reservas') go('reservas');
    setTimeout(() => {
      const b = document.querySelector<HTMLButtonElement>('button[aria-controls="bloque-1"]');
      if (b?.getAttribute('aria-expanded') === 'false') b.click();
      b?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      b?.focus({ preventScroll: true });
    }, 150);
  };
  useEffect(() => {
    const h = () => setView(viewFromUrl());
    window.addEventListener('hashchange', h);
    window.addEventListener('popstate', h);
    return () => { window.removeEventListener('hashchange', h); window.removeEventListener('popstate', h); };
  }, []);
  const go = (v: View | boolean) => {
    const next: View = v === true ? 'admin' : v === false ? 'reservas' : v;
    if (next === 'reservas' && orderParam()) { try { const u = new URL(location.href); u.searchParams.delete('orden'); u.hash = ''; history.replaceState(null, '', u); } catch { /* */ } }
    window.location.hash = next === 'reservas' ? '' : next;
    setView(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen">
      <header className="bg-brand-navy text-white">
        <div className={`${box} py-3 flex items-center gap-2`}>
          <button onClick={() => go(false)} className="flex-1 min-w-0 flex" aria-label="Valdiclean Sneakers, ir al inicio">
            <BrandLockup tone="dark" />
          </button>
          {/* escritorio: accesos rápidos */}
          <nav className="hidden lg:flex items-center gap-1.5 shrink-0" aria-label="Accesos rápidos">
            <a href="https://instagram.com/valdiclean_sneakers" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold hover:bg-white/10"><Instagram size={17} /> Instagram</a>
            {wa && <a href={`https://wa.me/${wa}?text=${encodeURIComponent('Hola Valdiclean Sneakers 👋')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold hover:bg-white/10"><MessageCircle size={17} /> WhatsApp</a>}
            <button onClick={() => setInstallOpen(true)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold hover:bg-white/10"><Smartphone size={17} /> Instalar</button>
            {!admin && (
              <>
                <button onClick={() => go('seguimiento')} className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20">
                  <Search size={16} /> Sigue tu pedido
                </button>
                <button onClick={bookNow} className="inline-flex items-center gap-1.5 rounded-full bg-brand-amber text-brand-navy px-4 py-2 text-sm font-extrabold hover:brightness-105">
                  <CalendarPlus size={16} /> Haz tu pedido
                </button>
              </>
            )}
          </nav>
          <div className="flex lg:hidden items-center shrink-0 -mr-1.5">
            <button onClick={() => setInstallOpen(true)} className="p-1.5 min-[380px]:p-2 rounded-full hover:bg-white/10" aria-label="Instalar app"><Smartphone size={20} /></button>
            <a href="https://instagram.com/valdiclean_sneakers" target="_blank" rel="noopener noreferrer" className="p-1.5 min-[380px]:p-2 rounded-full hover:bg-white/10" aria-label="Instagram"><Instagram size={20} /></a>
          </div>
        </div>
        {!admin && (
          <div className={`${box} pb-4 lg:hidden`}>
            <p className="text-lg font-extrabold leading-snug">Tus zapatillas como nuevas en 3 días 👟✨</p>
            <p className="text-sm text-white/75">Agenda en minutos · {cupos(cap)}.</p>
            <div className="mt-3 flex gap-2">
              <button onClick={bookNow} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-brand-amber text-brand-navy px-3 py-2.5 text-sm font-extrabold shadow-md active:scale-95">
                <CalendarPlus size={16} /> Haz tu pedido
              </button>
              {view !== 'seguimiento' && (
                <button onClick={() => go('seguimiento')} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 px-3 py-2.5 text-sm font-bold active:scale-95">
                  <Search size={15} /> Sigue tu pedido
                </button>
              )}
            </div>
          </div>
        )}
        {/* escritorio: una sola línea de prueba social (sin titular grande) */}
        {view === 'reservas' && (
          <div className="hidden lg:block border-t border-white/10">
            <p className={`${box} py-2.5 text-sm text-white/80`}>⭐ {SOCIAL_PROOF} · {cupos(cap)}.</p>
          </div>
        )}
      </header>

      <main className={`${box} py-5 lg:py-8`}>
        {view === 'admin' && <Admin onExit={() => go(false)} />}
        {view === 'seguimiento' && <Tracking key={trackQ} initialQuery={trackQ || orderParam()} onBack={() => go('reservas')} />}
        {view === 'reservas' && <BookingFlow onTrack={() => go('seguimiento')} />}
        {view === 'reservas' && (
          <footer className="text-center text-xs text-slate-400 pt-8 pb-32 lg:pb-10 space-y-1">
            <p>@valdiclean_sneakers · Valdivia, Chile</p>
            <button className="inline-flex items-center gap-1 hover:text-brand-blue" onClick={() => go(true)}><Lock size={12} /> Acceso dueño</button>
          </footer>
        )}
      </main>
      <InstallPrompt forceOpen={installOpen} onClose={() => setInstallOpen(false)} />
      <Splash />
      {!admin && (
        <ChatZapatin
          onTrack={(code) => {
            if (code) { try { const u = new URL(location.href); u.searchParams.set('orden', code); history.replaceState(null, '', u); } catch { /* */ } }
            setTrackQ(code ?? ''); go('seguimiento');
          }}
          onBook={bookNow}
        />
      )}
    </div>
  );
}
