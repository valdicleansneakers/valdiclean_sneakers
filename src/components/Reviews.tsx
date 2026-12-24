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
  const data = usePublicReviews(6);
  const track = useRef<HTMLDivElement>(null);
  const touched = useRef(0);
  const prevCount = useRef<number | null>(null);
  const [fresh, setFresh] = useState(false);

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

  if (!data || data.count === 0 || n === 0) return null;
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

      <div ref={track} className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 -mx-4 px-4 pb-1"
        onTouchStart={() => { touched.current = Date.now(); }} onPointerDown={() => { touched.current = Date.now(); }} onWheel={() => { touched.current = Date.now(); }}>
        {data.items.map((r, i) => (
          <article key={`${r.createdAt}-${i}`}
            className={`snap-start flex-shrink-0 w-[76%] max-w-[300px] card p-3 flex flex-col gap-1.5 transition-shadow ${fresh && i === 0 ? 'ring-2 ring-brand-amber shadow-lg' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <Stars value={r.rating} size={15} />
              {fresh && i === 0 && <span className="text-[10px] font-bold text-[#8a6200] bg-brand-amber/20 rounded-full px-1.5">Nueva</span>}
            </div>
            {r.comment
              ? <p className="text-sm text-slate-700 leading-snug line-clamp-3">“{r.comment}”</p>
              : <p className="text-sm text-slate-400 italic leading-snug">Calificó con {r.rating} estrella{r.rating === 1 ? '' : 's'}</p>}
            <p className="mt-auto text-[11px] text-slate-500"><b className="text-brand-navy">{r.label}</b> · {ago(r.createdAt)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
