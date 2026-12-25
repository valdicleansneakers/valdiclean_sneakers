import { ChevronLeft, ChevronRight, Maximize2, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ResultCase } from '../types';
import { EXTRAS, MATERIALS, SERVICES } from '../lib/catalog';
import { formatCLP } from '../lib/format';
import { pairPrice } from '../lib/pricing';
import { useStore } from '../lib/store';

/** Encuadre por defecto: centrado y un poco arriba para no cortar puntera ni talón */
export const DEFAULT_FOCUS = '50% 45%';

interface BAProps {
  before: string; after: string; title: string;
  focusBefore?: string; focusAfter?: string;
  interactive?: boolean; small?: boolean;
  /** abre el visor de foto completa */
  onExpand?: () => void;
}

/**
 * Marco Antes/Después: ambas fotos superpuestas; la barra divisoria se arrastra
 * (input range accesible). Las etiquetas ANTES | DESPUÉS van sobre la barra.
 */
export function BeforeAfter({ before, after, title, focusBefore, focusAfter, interactive = true, small = false, onExpand }: BAProps) {
  const [pos, setPos] = useState(50);
  const pill = small ? 'text-[8px] px-1.5 py-0.5' : 'text-[10px] px-2.5 py-1';
  return (
    <div className={`relative overflow-hidden bg-slate-100 select-none aspect-[4/5] ${small ? 'rounded-lg' : 'rounded-xl min-h-[340px] max-h-[520px] w-full'}`}>
      <img src={after} alt={`${title} después de la limpieza`} draggable={false} loading="lazy"
        className="absolute inset-0 w-full h-full object-cover object-center" style={{ objectPosition: focusAfter || DEFAULT_FOCUS }} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt={`${title} antes de la limpieza`} draggable={false} loading="lazy"
          className="absolute inset-0 w-full h-full object-cover object-center" style={{ objectPosition: focusBefore || DEFAULT_FOCUS }} />
      </div>

      {/* barra divisoria */}
      <div className="absolute inset-y-0 w-1 -ml-0.5 bg-white shadow-[0_0_0_1px_rgba(13,59,102,.25)] pointer-events-none" style={{ left: `${pos}%` }}>
        {!small && (
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white shadow-md grid place-items-center text-brand-navy">
            <ChevronLeft size={13} strokeWidth={3} className="-mr-1" /><ChevronRight size={13} strokeWidth={3} className="-ml-1" />
          </span>
        )}
      </div>
      {/* etiquetas sobre la barra */}
      <div className="absolute top-2 flex pointer-events-none -translate-x-1/2 transition-[left] duration-75"
        style={{ left: `${Math.min(Math.max(pos, small ? 30 : 24), small ? 70 : 76)}%` }}>
        <span className={`rounded-l-full bg-brand-navy text-white font-black tracking-wider ${pill}`}>ANTES</span>
        <span className={`rounded-r-full bg-brand-cyan text-white font-black tracking-wider ${pill}`}>DESPUÉS</span>
      </div>
      {!small && <span className="absolute bottom-2 left-2 text-[10px] font-bold text-white bg-brand-navy/60 backdrop-blur rounded-full px-2 py-0.5 pointer-events-none">@valdiclean_sneakers</span>}

      {interactive && (
        <input type="range" min={3} max={97} value={pos} onChange={(e) => setPos(Number(e.target.value))}
          aria-label={`Comparar antes y después: ${title}`}
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize" />
      )}
      {onExpand && (
        <button type="button" onClick={onExpand}
          className="absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 rounded-full bg-white/90 backdrop-blur px-2.5 py-1.5 text-[11px] font-bold text-brand-navy shadow active:scale-95">
          <Maximize2 size={13} /> Ver completa
        </button>
      )}
    </div>
  );
}

/** Visor de foto completa (sin recorte) con pestañas ANTES / DESPUÉS */
export function PhotoLightbox({ item, onClose }: { item: ResultCase; onClose: () => void }) {
  const [side, setSide] = useState<'before' | 'after'>('before');
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setSide('before');
      if (e.key === 'ArrowRight') setSide('after');
    };
    window.addEventListener('keydown', h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev; };
  }, [onClose]);
  const src = side === 'before' ? item.before : item.after;
  return createPortal(
    <div className="fixed inset-0 z-[90] bg-[#06192c] flex flex-col animate-fade-up" role="dialog" aria-modal="true" aria-label={`Foto completa: ${item.title}`}
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center justify-between gap-2 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="font-extrabold truncate">{item.title}</p>
          <p className="text-xs text-white/60">{MATERIALS[item.material]} · @valdiclean_sneakers</p>
        </div>
        <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20" aria-label="Cerrar"><X size={22} /></button>
      </div>
      <div className="flex-1 min-h-0 px-3 flex items-center justify-center" onClick={onClose}>
        <img key={src} src={src} alt={`${item.title} ${side === 'before' ? 'antes' : 'después'}`}
          className="max-w-full max-h-full object-contain rounded-xl animate-fade-up" onClick={(e) => e.stopPropagation()} />
      </div>
      <div className="p-4 flex justify-center">
        <div className="inline-flex rounded-full bg-white/10 p-1" role="tablist">
          {(['before', 'after'] as const).map((s) => (
            <button key={s} role="tab" aria-selected={side === s} onClick={() => setSide(s)}
              className={`px-6 py-2.5 rounded-full text-sm font-black tracking-wider transition ${side === s ? (s === 'before' ? 'bg-brand-navy text-white ring-1 ring-white/30' : 'bg-brand-cyan text-white') : 'text-white/70'}`}>
              {s === 'before' ? 'ANTES' : 'DESPUÉS'}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Sección "Últimos resultados": carrusel horizontal con scroll-snap */
export default function Results({ onPick }: { onPick: (r: ResultCase) => void }) {
  const results = useStore((s) => s.results).filter((r) => r.visible);
  const track = useRef<HTMLDivElement>(null);
  const [viewing, setViewing] = useState<ResultCase | null>(null);
  const [active, setActive] = useState(0);
  const raf = useRef(0);
  const n = results.length;
  useEffect(() => { if (active > n - 1) setActive(Math.max(0, n - 1)); }, [n, active]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  if (n === 0) return null;

  const cards = () => Array.from(track.current?.children ?? []) as HTMLElement[];
  /** centra la tarjeta i (botones numéricos y flechas) */
  const goTo = (i: number) => {
    const el = track.current, card = cards()[i];
    if (!el || !card) return;
    setActive(i);
    el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2, behavior: 'smooth' });
  };
  const scrollBy = (dir: number) => goTo(Math.min(n - 1, Math.max(0, active + dir)));
  /** si el cliente desliza con el dedo, el número activo sigue a la tarjeta más centrada */
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = track.current;
      if (!el) return;
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0, dist = Infinity;
      cards().forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < dist) { dist = d; best = i; } });
      setActive(best);
    });
  };

  return (
    <section className="mb-5" aria-label="Últimos resultados">
      <div className="flex items-end justify-between mb-2">
        <div>
          <h2 className="section-title flex items-center gap-1.5"><Sparkles size={18} className="text-brand-cyan" /> Últimos resultados</h2>
          <p className="text-xs text-slate-500">Desliza la barra para comparar · @valdiclean_sneakers</p>
        </div>
        <div className="hidden sm:flex gap-1">
          <button className="p-1.5 rounded-full bg-white shadow-card text-brand-navy" onClick={() => scrollBy(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
          <button className="p-1.5 rounded-full bg-white shadow-card text-brand-navy" onClick={() => scrollBy(1)} aria-label="Siguiente"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div ref={track} className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 -mx-4 px-4 pb-1"
        onScroll={onScroll} onKeyDown={(e) => { if (e.key === 'ArrowRight') scrollBy(1); if (e.key === 'ArrowLeft') scrollBy(-1); }}>
        {results.map((r, i) => {
          const price = pairPrice({ id: r.id, service: r.service, extras: r.extras, note: '' });
          return (
            <article key={r.id} aria-label={`Resultado ${i + 1} de ${n}`} className="snap-center flex-shrink-0 w-[90vw] max-w-[540px] sm:w-[70%] lg:w-[78%] lg:max-w-[460px] card p-1.5 min-w-0">
              <BeforeAfter before={r.before} after={r.after} title={r.title} focusBefore={r.focusBefore} focusAfter={r.focusAfter} onExpand={() => setViewing(r)} />
              <div className="px-2 pt-2.5 pb-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-extrabold text-brand-navy leading-tight">{r.title}</p>
                  <span className="chip bg-brand-blue/10 text-brand-blue flex-shrink-0">{MATERIALS[r.material]}</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{SERVICES[r.service].name}</p>
                {r.extras.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {r.extras.map((e) => <span key={e} className="chip bg-brand-amber/15 text-[#8a6200]">+ {EXTRAS[e].name}</span>)}
                  </div>
                )}
                <button onClick={() => onPick(r)} className="btn-primary w-full mt-2.5 py-2.5 text-sm">
                  Quiero este servicio · {formatCLP(price)}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {n > 1 && (
        <div className="flex justify-center flex-wrap gap-1.5 mt-2.5" role="group" aria-label="Elegir resultado">
          {results.map((r, i) => (
            <button key={r.id} type="button" onClick={() => goTo(i)} aria-current={i === active ? 'true' : undefined}
              aria-label={`Ver resultado ${i + 1}: ${r.title}`}
              className={`min-w-9 h-9 px-2 rounded-full text-sm font-extrabold tabular-nums transition active:scale-90 ${i === active
                ? 'bg-brand-blue text-white shadow-md ring-2 ring-brand-cyan/40'
                : 'bg-white text-brand-navy border border-slate-200 shadow-sm'}`}>
              {i + 1}
            </button>
          ))}
        </div>
      )}
      {viewing && <PhotoLightbox item={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}
