import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePublicReviews } from '../lib/ratings';
import { Stars } from './Rating';

function ago(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (d <= 0) return 'hoy';
  if (d === 1) return 'ayer';
  if (d < 7) return `hace ${d} días`;
  if (d < 35) { const w = Math.round(d / 7); return `hace ${w} semana${w > 1 ? 's' : ''}`; }
  return new Date(iso).toLocaleDateString('es-CL', { month: 'short', year: 'numeric' });
}

/**
 * Reseñas de clientes (página principal, antes de "Lo que ofrecemos").
 * Sólo estrellas, comentario, fecha y nombre abreviado. Se actualiza en vivo; sin reseñas no se muestra.
 */
export default function Reviews() {
  const data = usePublicReviews(10);
  const track = useRef<HTMLDivElement>(null);
  const touched = useRef(0);
  const prevCount = useRef<number | null>(null);
  const [fresh, setFresh] = useState(false);
  const [active, setActive] = useState(0);

  // destaca la reseña nueva cuando llega en vivo
  useEffect(() => {
    if (!data) return;
    if (prevCount.current !== null && data.count > prevCount.current) {
      setFresh(true); track.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const t = setTimeout(() => setFresh(false), 2500);
      prevCount.current = data.count;
      return () => clearTimeout(t);
    }
    prevCount.current = data.count;
  }, [data]);

  // avance suave automático (se pausa si el cliente desliza; respeta "reducir movimiento")
  const n = data?.items.length ?? 0;
  useEffect(() => {
    if (n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => {
      const el = track.current;
      if (!el || Date.now() - touched.current < 8000 || document.hidden) return;
      const card = el.firstElementChild as HTMLElement | null;
      const step = (card?.offsetWidth ?? 260) + 10;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
      el.scrollTo({ left: end ? 0 : el.scrollLeft + step, behavior: 'smooth' });
    }, 4500);
    return () => clearInterval(id);
  }, [n]);

  /** tarjeta visible (para los puntos) según el desplazamiento */
  const onScroll = () => {
    const el = track.current; if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    const step = (card?.offsetWidth ?? 260) + 12;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
    setActive(end ? n - 1 : Math.round(el.scrollLeft / step));
  };
  const goTo = (i: number) => {
    const el = track.current; if (!el) return;
    touched.current = Date.now();
    const card = el.children[Math.max(0, Math.min(n - 1, i))] as HTMLElement | undefined;
    if (card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft), behavior: 'smooth' });
  };

  if (!data || data.count === 0 || n === 0) return null;
  const many = n > 1;
  const avg = data.avg.toFixed(1).replace('.', ',');

  return (
    <section className="mb-5" aria-label="Reseñas de clientes">
      <div className="flex items-end justify-between gap-2 mb-2">
        <div className="min-w-0">
          <h2 className="section-title">⭐ Clientes felices</h2>
          <p className="text-xs text-slate-500">Reseñas reales después de cada entrega</p>
        </div>
        <p className="shrink-0 rounded-full bg-white border border-brand-amber/50 shadow-sm px-2.5 py-1 text-xs font-extrabold text-brand-navy flex items-center gap-1"
          aria-label={`Promedio ${avg} de 5, ${data.count} cliente${data.count === 1 ? '' : 's'}`}>
          {avg} <span className="text-brand-amber">★</span> <span className="font-semibold text-slate-500">· {data.count} cliente{data.count === 1 ? '' : 's'}</span>
        </p>
      </div>

      {many ? (
        <div className="relative">
          {/* carrusel: se desliza a la izquierda; a la derecha deja espacio para la pestaña de Zapatín en celular */}
          <div ref={track} onScroll={onScroll}
            className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth scroll-px-4 -mx-4 px-4 pr-10 lg:mx-0 lg:px-0 lg:pr-0 lg:scroll-px-0 pb-1"
            onTouchStart={() => { touched.current = Date.now(); }} onPointerDown={() => { touched.current = Date.now(); }} onWheel={() => { touched.current = Date.now(); }}>
            {data.items.map((r, i) => <Card key={`${r.createdAt}-${i}`} r={r} hl={fresh && i === 0} className="w-[82%] sm:w-[340px] shrink-0 snap-start" />)}
          </div>
          <button type="button" onClick={() => goTo(active - 1)} disabled={active === 0} aria-label="Reseña anterior"
            className="hidden lg:grid absolute -left-4 top-1/2 -translate-y-1/2 w-8 h-8 place-items-center rounded-full bg-white shadow-card text-brand-navy disabled:opacity-0 transition"><ChevronLeft size={18} /></button>
          <button type="button" onClick={() => goTo(active + 1)} disabled={active >= n - 1} aria-label="Reseña siguiente"
            className="hidden lg:grid absolute -right-4 top-1/2 -translate-y-1/2 w-8 h-8 place-items-center rounded-full bg-white shadow-card text-brand-navy disabled:opacity-0 transition"><ChevronRight size={18} /></button>
          <div className="flex justify-center gap-1.5 mt-2" role="tablist" aria-label="Posición de reseñas">
            {data.items.map((_, i) => (
              <button key={i} type="button" role="tab" aria-selected={i === active} aria-label={`Reseña ${i + 1} de ${n}`} onClick={() => goTo(i)}
                className={`h-1.5 rounded-full transition-all ${i === active ? 'w-4 bg-brand-blue' : 'w-1.5 bg-slate-300'}`} />
            ))}
          </div>
        </div>
      ) : (
        <Card r={data.items[0]} hl={fresh} className="w-full sm:max-w-[400px]" />
      )}
    </section>
  );
}

type Review = NonNullable<ReturnType<typeof usePublicReviews>>['items'][number];

/** Tarjeta de reseña: estrellas, comentario (o calificación), nombre abreviado y fecha relativa */
function Card({ r, hl, className }: { r: Review; hl: boolean; className: string }) {
  return (
    <article className={`card p-3.5 flex flex-col gap-1.5 transition-shadow ${className} ${hl ? 'ring-2 ring-brand-amber shadow-lg' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <Stars value={r.rating} size={15} />
        {hl && <span className="text-[10px] font-bold text-[#8a6200] bg-brand-amber/20 rounded-full px-1.5">Nueva</span>}
      </div>
      {r.comment
        ? <p className="text-sm text-slate-700 leading-snug line-clamp-4">“{r.comment}”</p>
        : <p className="text-sm text-slate-400 italic leading-snug">Calificó con {r.rating} estrella{r.rating === 1 ? '' : 's'}</p>}
      <p className="mt-auto text-[11px] text-slate-500"><b className="text-brand-navy">{r.label}</b> · {ago(r.createdAt)}</p>
    </article>
  );
}
