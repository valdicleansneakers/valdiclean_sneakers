import { useEffect, useRef, useState } from 'react';

/**
 * Pantalla de inicio con el video de marca (≈3,2 s): public/splash-valdiclean.mp4
 * - Una vez por sesión (sessionStorage "vc_splash_seen"): no vuelve al regresar de WhatsApp/Instagram ni al recargar.
 * - Se omite con "reducir movimiento".
 * - Nunca deja la app colgada: botón "Saltar", fin/error del video, y tiempos de seguridad.
 */
const KEY = 'vc_splash_seen';
const SRC = `${import.meta.env.BASE_URL}splash-valdiclean.mp4`;
const POSTER = `${import.meta.env.BASE_URL}splash-poster.jpg`; // primer cuadro del video (sin parpadeo)
const BG = '#ECEBED'; // color del borde del video, para que no se noten sus límites
const FADE = 'radial-gradient(ellipse 72% 72% at center, #000 62%, transparent 100%)'; // funde los bordes del video con el fondo
const AFTER_START_MS = 3500;  // tope una vez que el video empezó
const NO_START_MS = 2500;     // si no arranca (bloqueado/lento), entrar igual
const HARD_CAP_MS = 6500;     // máximo absoluto

function shouldShow() {
  try {
    if (sessionStorage.getItem(KEY)) return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return true;
  } catch { return false; }
}

export default function Splash() {
  const [show, setShow] = useState(shouldShow);
  const [leaving, setLeaving] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const started = useRef(false);

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => setShow(false), 280); // desvanecido suave
  };

  useEffect(() => {
    if (!show) return;
    try { sessionStorage.setItem(KEY, '1'); } catch { /* sin almacenamiento */ }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const noStart = setTimeout(() => { if (!started.current) close(); }, NO_START_MS);
    const cap = setTimeout(close, HARD_CAP_MS);
    // algunos navegadores ignoran autoPlay: intento explícito (silenciado) y si lo bloquean, se entra igual
    video.current?.play().catch(() => close());
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(); };
    addEventListener('keydown', onKey);
    return () => { clearTimeout(noStart); clearTimeout(cap); removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  if (!show) return null;
  return (
    <div style={{ backgroundColor: BG }} className={`fixed inset-0 z-[60] flex items-center justify-center transition-opacity duration-300 ${leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      role="dialog" aria-label="Valdiclean Sneakers" aria-live="polite">
      <video ref={video} src={SRC} poster={POSTER} autoPlay muted playsInline preload="auto" disablePictureInPicture
        style={{ WebkitMaskImage: FADE, maskImage: FADE, height: 'min(92vh, 177.78vw)' }}
        className="aspect-[9/16] w-auto max-w-full object-contain"
        onPlaying={() => { if (!started.current) { started.current = true; setTimeout(close, AFTER_START_MS); } }}
        onEnded={close} onError={close} onAbort={close} />
      <button type="button" onClick={close}
        className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 rounded-full bg-slate-900/5 hover:bg-slate-900/10 text-slate-600 text-sm font-semibold px-3.5 py-1.5 backdrop-blur">
        Saltar
      </button>
    </div>
  );
}
