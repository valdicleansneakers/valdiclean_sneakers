import { Download, Share, SquarePlus, MoreVertical, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from './ui';
import { useIsDesktop } from '../lib/useIsDesktop';

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const DISMISS_KEY = 'valdiclean:install-dismissed';

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const isNative = () => !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export default function InstallPrompt({ forceOpen, onClose }: { forceOpen?: boolean; onClose?: () => void }) {
  const [banner, setBanner] = useState(false);
  const [modal, setModal] = useState(false);
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  /** en PC (≥1024px) el aviso flotante "Instala en tu celular" no se muestra ni se programa */
  const desktop = useIsDesktop();

  useEffect(() => {
    if (isStandalone() || isNative()) return;
    const h = (e: Event) => { e.preventDefault(); setDeferred(e as BIPEvent); };
    window.addEventListener('beforeinstallprompt', h);
    let dismissed = false;
    try { dismissed = localStorage.getItem(DISMISS_KEY) === '1'; } catch { /* */ }
    const wide = window.matchMedia?.('(min-width: 1024px)').matches;
    const t = dismissed || wide ? undefined : setTimeout(() => { if (!window.matchMedia?.('(min-width: 1024px)').matches) setBanner(true); }, 2500);
    return () => { window.removeEventListener('beforeinstallprompt', h); if (t) clearTimeout(t); };
  }, []);
  useEffect(() => { if (forceOpen) setModal(true); }, [forceOpen]);

  const dismiss = () => { setBanner(false); try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* */ } };
  const close = () => { setModal(false); onClose?.(); };
  const installNow = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null); setBanner(false); close();
  };

  const ios = isIOS();
  return (
    <>
      {banner && !modal && !desktop && (
        <div className="lg:hidden fixed top-3 inset-x-3 z-50 max-w-md mx-auto card p-3 flex items-center gap-3 animate-fade-up" style={{ top: 'calc(env(safe-area-inset-top) + .75rem)' }}>
          <img src="./icon-192.png" alt="" className="w-10 h-10 rounded-xl border border-slate-100" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-brand-navy">Instala Valdiclean en tu celular</p>
            <p className="text-xs text-slate-500">Agenda más rápido desde tu pantalla de inicio</p>
          </div>
          <button className="btn-primary px-3 py-2 text-sm" onClick={() => (deferred ? installNow() : setModal(true))}>Instalar</button>
          <button className="p-1 text-slate-400" onClick={dismiss} aria-label="Cerrar"><X size={18} /></button>
        </div>
      )}
      <Modal open={modal} onClose={close} title="Instalar app en tu celular">
        <div className="space-y-4 text-sm">
          {deferred && (
            <button className="btn-primary w-full" onClick={installNow}><Download size={18} /> Instalar ahora</button>
          )}
          <div className={`rounded-xl p-3 ${ios ? 'bg-brand-blue/5 ring-2 ring-brand-blue/30' : 'bg-brand-bg'}`}>
            <p className="font-bold text-brand-navy flex items-center gap-2 mb-2"><Smartphone size={16} /> iPhone (Safari)</p>
            <ol className="space-y-1.5 text-slate-600">
              <li className="flex gap-2"><b>1.</b> Toca <Share size={16} className="text-brand-blue inline" /> <b>Compartir</b> en la barra inferior.</li>
              <li className="flex gap-2"><b>2.</b> Elige <SquarePlus size={16} className="text-brand-blue inline" /> <b>Agregar a inicio</b>.</li>
              <li className="flex gap-2"><b>3.</b> Toca <b>Agregar</b>. ¡Listo!</li>
            </ol>
          </div>
          <div className={`rounded-xl p-3 ${!ios ? 'bg-brand-blue/5 ring-2 ring-brand-blue/30' : 'bg-brand-bg'}`}>
            <p className="font-bold text-brand-navy flex items-center gap-2 mb-2"><Smartphone size={16} /> Android (Chrome)</p>
            <ol className="space-y-1.5 text-slate-600">
              <li className="flex gap-2"><b>1.</b> Toca <MoreVertical size={16} className="text-brand-blue inline" /> el menú (arriba a la derecha).</li>
              <li className="flex gap-2"><b>2.</b> Elige <b>Instalar aplicación</b> o <b>Agregar a pantalla principal</b>.</li>
              <li className="flex gap-2"><b>3.</b> Confirma con <b>Instalar</b>.</li>
            </ol>
          </div>
        </div>
      </Modal>
    </>
  );
}
