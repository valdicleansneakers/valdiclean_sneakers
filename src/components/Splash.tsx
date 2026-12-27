import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Pantalla de inicio 100% en código (≈3,2 s), sin video ni botón "Saltar":
 *  0,0–0,4 s  punto celeste que pulsa
 *  0,4–1,0 s  isotipo (zapatilla con salpicaduras, sin texto) entra con giro y rebote
 *  1,0–2,1 s  "VALDICLEAN", "SNEAKERS" y "LIMPIEZA PROFESIONAL" aparecen con efecto burbuja
 *  2,1–3,2 s  leve asentamiento y fundido; la app ya está montada debajo
 * - Una vez por sesión (sessionStorage "vc_splash_seen").
 * - Con "reducir movimiento": sin giro ni burbujas, se cierra en ~300 ms.
 * - Cierre garantizado a los 3,4 s pase lo que pase.
 * - Arranca en blanco total (index.html pinta blanco antes de que cargue el JS) y ese blanco se difumina
 *   hacia el fondo translúcido mientras corre la animación: sin parpadeo ni app visible de golpe.
 * - App instalada (standalone): el teléfono ya mostró el ícono centrado, así que la animación parte desde
 *   ese mismo ícono en el centro y crece con rebote (sin el punto), para que el paso sea continuo.
 */
const KEY = 'vc_splash_seen';
const LOGO = `${import.meta.env.BASE_URL}logo-isotipo-transparente.png`; // isotipo sin fondo blanco
const LOGO_FALLBACK = `${import.meta.env.BASE_URL}logo-isotipo.png`;
const FADE_AT_MS = 2700;   // empieza el fundido
const END_MS = 3200;       // se desmonta
const HARD_CAP_MS = 3400;  // tope de seguridad
const REDUCED_MS = 300;

const NAVY = '#0D3B66';
const BLUE = '#1B6EC2';
const CYAN = '#29B6D6';
const AMBER = '#F5B727';

const isStandalone = () => {
  try { return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true; } catch { return false; }
};

function initial(): 'off' | 'full' | 'reduced' {
  try {
    if (sessionStorage.getItem(KEY)) return 'off';
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
  } catch { return 'off'; }
}

const CSS = `
@keyframes vcs-dot { 0% { transform: scale(.4); opacity: 0 } 25% { opacity: 1 } 55% { transform: scale(1.25) } 80% { transform: scale(.95); opacity: 1 } 100% { transform: scale(0); opacity: 0 } }
@keyframes vcs-ring { 0% { transform: scale(.6); opacity: .55 } 100% { transform: scale(2.6); opacity: 0 } }
@keyframes vcs-logo { 0% { transform: scale(0) rotate(-28deg); opacity: 0 } 55% { transform: scale(1.12) rotate(6deg); opacity: 1 } 78% { transform: scale(.96) rotate(-2deg) } 100% { transform: scale(1) rotate(0); opacity: 1 } }
@keyframes vcs-pop { 0% { transform: translateY(.35em) scale(0); opacity: 0 } 60% { transform: translateY(-.06em) scale(1.25); opacity: 1 } 100% { transform: none; opacity: 1 } }
@keyframes vcs-rise { 0% { transform: translateY(.6em); opacity: 0; letter-spacing: .5em } 100% { transform: none; opacity: 1 } }
@keyframes vcs-bar { 0% { transform: scaleX(0) } 100% { transform: scaleX(1) } }
@keyframes vcs-white { 0% { opacity: 1 } 100% { opacity: 0 } }
@keyframes vcs-icon { 0% { transform: translateY(var(--vcs-dy, 0px)) scale(.6); opacity: 1 } 30% { transform: translateY(var(--vcs-dy, 0px)) scale(.56) } 70% { transform: translateY(-6px) scale(1.1) rotate(5deg) } 86% { transform: scale(.97) rotate(-2deg) } 100% { transform: none; opacity: 1 } }
@keyframes vcs-settle { 0% { transform: scale(1) } 100% { transform: scale(.965) translateY(-4px) } }
.vcs-anim .vcs-dot { animation: vcs-dot .55s ease-out both }
.vcs-anim .vcs-ring { animation: vcs-ring .5s .05s ease-out both }
.vcs-anim .vcs-logo { animation: vcs-logo .6s .4s cubic-bezier(.34,1.56,.64,1) both }
.vcs-anim .vcs-l { display: inline-block; animation: vcs-pop .34s cubic-bezier(.34,1.56,.64,1) both }
.vcs-anim .vcs-tag { animation: vcs-rise .35s 1.75s ease-out both }
.vcs-anim .vcs-bar { animation: vcs-bar .3s 1.85s ease-out both; transform-origin: center }
.vcs-anim .vcs-white { animation: vcs-white 1.2s .2s ease-in-out both }
.vcs-anim.vcs-app .vcs-logo { animation: vcs-icon .9s .1s cubic-bezier(.34,1.4,.64,1) both }
.vcs-anim .vcs-group { animation: vcs-settle .55s 2.1s ease-in-out both }
`;

/** Palabra con letras que aparecen tipo burbuja, escalonadas */
function Pop({ text, start, step, color }: { text: string; start: number; step: number; color: string }) {
  return (
    <span aria-hidden="true" style={{ color }}>
      {[...text].map((ch, i) => (
        <span key={i} className="vcs-l" style={{ animationDelay: `${(start + i * step).toFixed(3)}s` }}>{ch}</span>
      ))}
    </span>
  );
}

export default function Splash() {
  const [mode, setMode] = useState(initial);
  const [leaving, setLeaving] = useState(false);
  const [app] = useState(isStandalone);
  const logoRef = useRef<HTMLDivElement>(null);

  // el splash ya está pintado: quita el blanco de arranque de index.html (el splash trae su propio blanco)
  useLayoutEffect(() => {
    document.documentElement.classList.remove('vc-boot');
    // app instalada: el ícono parte en el centro exacto de la pantalla, donde lo dejó el splash del teléfono
    const el = logoRef.current;
    if (el && app) {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--vcs-dy', `${Math.round(window.innerHeight / 2 - (r.top + r.height / 2))}px`);
    }
  }, [app]);

  useEffect(() => {
    if (mode === 'off') return;
    try { sessionStorage.setItem(KEY, '1'); } catch { /* */ }
    const reduced = mode === 'reduced';
    const tFade = setTimeout(() => setLeaving(true), reduced ? 0 : FADE_AT_MS);
    const tEnd = setTimeout(() => setMode('off'), reduced ? REDUCED_MS : END_MS);
    const tCap = setTimeout(() => setMode('off'), HARD_CAP_MS);
    return () => { clearTimeout(tFade); clearTimeout(tEnd); clearTimeout(tCap); };
  }, [mode]);

  if (mode === 'off') return null;
  const full = mode === 'full';

  return (
    <div role="status" aria-label="Cargando Valdiclean Sneakers"
      className={`fixed inset-0 z-50 grid place-items-center bg-white/90 backdrop-blur-sm transition-opacity ease-out ${full ? 'duration-500' : 'duration-300'} ${leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'} ${full ? 'vcs-anim' : ''} ${app ? 'vcs-app' : ''}`}>
      <style>{CSS}</style>
      {/* blanco total al inicio que se difumina hacia el fondo translúcido mientras corre la animación */}
      <div className="vcs-white absolute inset-0 bg-white pointer-events-none" aria-hidden="true" />
      <div className="vcs-group relative flex flex-col items-center text-center px-6 select-none">
        <div ref={logoRef} className="relative w-[min(56vw,15rem)] aspect-square grid place-items-center">
          {full && !app && (
            <>
              <span className="vcs-ring absolute w-10 h-10 rounded-full" style={{ border: `2px solid ${CYAN}` }} />
              <span className="vcs-dot absolute w-6 h-6 rounded-full" style={{ background: CYAN, boxShadow: `0 0 24px ${CYAN}99` }} />
            </>
          )}
          <img src={LOGO} alt="" aria-hidden="true" draggable={false} className="vcs-logo relative w-full h-full object-contain"
            onError={(e) => { const i = e.currentTarget; if (!i.src.endsWith('logo-isotipo.png')) i.src = LOGO_FALLBACK; }} />
        </div>
        <p className="font-black leading-none tracking-[0.04em] text-[clamp(2.1rem,11vw,3.6rem)] -mt-2">
          <Pop text="VALDICLEAN" start={1.0} step={0.035} color={NAVY} />
        </p>
        <p className="font-black leading-none tracking-[0.12em] text-[clamp(1.35rem,7vw,2.3rem)] mt-1">
          <Pop text="SNEAKERS" start={1.38} step={0.035} color={BLUE} />
        </p>
        <span className="vcs-bar block h-1 w-16 rounded-full mt-2.5" style={{ background: AMBER }} />
        <p className="vcs-tag font-bold tracking-[0.22em] text-[clamp(.7rem,3.2vw,.95rem)] mt-2" style={{ color: CYAN }}>LIMPIEZA PROFESIONAL</p>
      </div>
    </div>
  );
}
