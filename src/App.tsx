import { Instagram, Lock, Search, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import Admin from './components/Admin';
import BookingFlow from './components/BookingFlow';
import InstallPrompt from './components/InstallPrompt';
import { BrandLockup } from './components/Brand';
import Tracking from './components/Tracking';

type View = 'reservas' | 'admin' | 'seguimiento';
/** Rutas: #admin, #seguimiento o ?orden=VC-2026-XXXX (link del PDF/WhatsApp) */
const orderParam = () => { try { return new URLSearchParams(location.search).get('orden') ?? ''; } catch { return ''; } };
const viewFromUrl = (): View =>
  location.hash === '#admin' ? 'admin' : location.hash === '#seguimiento' || orderParam() ? 'seguimiento' : 'reservas';

export default function App() {
  const [view, setView] = useState<View>(viewFromUrl);
  const [installOpen, setInstallOpen] = useState(false);
  const admin = view === 'admin';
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
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-2">
          <button onClick={() => go(false)} className="flex-1 min-w-0 flex" aria-label="Valdiclean Sneakers, ir al inicio">
            <BrandLockup tone="dark" />
          </button>
          <div className="flex items-center shrink-0 -mr-1.5">
            <button onClick={() => setInstallOpen(true)} className="p-1.5 min-[380px]:p-2 rounded-full hover:bg-white/10" aria-label="Instalar app"><Smartphone size={20} /></button>
            <a href="https://instagram.com/valdiclean_sneakers" target="_blank" rel="noopener noreferrer" className="p-1.5 min-[380px]:p-2 rounded-full hover:bg-white/10" aria-label="Instagram"><Instagram size={20} /></a>
          </div>
        </div>
        {!admin && (
          <div className="max-w-xl mx-auto px-4 pb-4">
            <p className="text-xl font-extrabold leading-snug">Tus zapatillas como nuevas en 3 días 👟✨</p>
            <p className="text-sm text-white/75">Agenda en minutos. Cupos limitados: 5 pares por día.</p>
            {view === 'reservas' && (
              <button onClick={() => go('seguimiento')} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 px-3.5 py-2 text-sm font-bold">
                <Search size={15} /> Sigue tu pedido
              </button>
            )}
          </div>
        )}
      </header>

      <main className="max-w-xl mx-auto px-4 py-5">
        {view === 'admin' && <Admin onExit={() => go(false)} />}
        {view === 'seguimiento' && <Tracking initialQuery={orderParam()} onBack={() => go('reservas')} />}
        {view === 'reservas' && <BookingFlow onTrack={() => go('seguimiento')} />}
        {view === 'reservas' && (
          <footer className="text-center text-xs text-slate-400 pt-8 pb-32 space-y-1">
            <p>@valdiclean_sneakers · Valdivia, Chile</p>
            <button className="inline-flex items-center gap-1 hover:text-brand-blue" onClick={() => go(true)}><Lock size={12} /> Acceso dueño</button>
          </footer>
        )}
      </main>
      <InstallPrompt forceOpen={installOpen} onClose={() => setInstallOpen(false)} />
    </div>
  );
}
