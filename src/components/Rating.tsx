import { Eye, EyeOff, Loader2, MessageSquareQuote, ShieldCheck, Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { COMMENT_MAX, deviceRating, getMyRating, RATING_LABEL, setRatingPublic, submitRating, type OwnerRatings, type RatingRow } from '../lib/ratings';

/** Estrellas sólo lectura */
export function Stars({ value, size = 16, className = '' }: { value: number; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${value.toFixed(value % 1 ? 1 : 0)} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <Star size={size} className="absolute inset-0 text-slate-300" strokeWidth={1.8} />
            {fill > 0 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star size={size} className="text-brand-amber fill-brand-amber" strokeWidth={1.8} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

/** Selector táctil de 1 a 5 (radiogroup accesible: flechas, Inicio/Fin) */
function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (v: number) => { const n = Math.min(5, Math.max(1, v)); onChange(n); refs.current[n - 1]?.focus(); };
  return (
    <div>
      <div role="radiogroup" aria-label="Puntaje del servicio, de 1 a 5 estrellas" className="flex justify-center gap-1.5"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); move((value || 0) + 1); }
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); move((value || 2) - 1); }
          else if (e.key === 'Home') { e.preventDefault(); move(1); }
          else if (e.key === 'End') { e.preventDefault(); move(5); }
        }}>
        {[1, 2, 3, 4, 5].map((i) => {
          const on = i <= value;
          return (
            <button key={i} ref={(el) => { refs.current[i - 1] = el; }} type="button" role="radio" aria-checked={value === i}
              aria-label={`${i} ${i === 1 ? 'estrella' : 'estrellas'}: ${RATING_LABEL[i]}`}
              tabIndex={value ? (value === i ? 0 : -1) : i === 1 ? 0 : -1}
              onClick={() => onChange(i)}
              className={`w-12 h-12 grid place-items-center rounded-xl transition active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-blue ${on ? 'scale-105' : ''}`}>
              <Star size={34} strokeWidth={1.8} className={on ? 'text-brand-amber fill-brand-amber drop-shadow-sm' : 'text-slate-300'} />
            </button>
          );
        })}
      </div>
      <p className="text-center text-sm font-bold h-5 mt-1" aria-live="polite" style={{ color: value ? '#0D3B66' : '#94a3b8' }}>
        {value ? `${value} de 5 · ${RATING_LABEL[value]}` : 'Toca una estrella'}
      </p>
    </div>
  );
}

const ERR: Record<string, string> = {
  token: 'Ese dato no coincide con tu reserva. Revisa los últimos 4 dígitos de tu WhatsApp o tu @usuario.',
  not_delivered: 'Podrás calificar cuando tu pedido esté entregado.',
  not_found: 'No encontramos esta orden.',
  rating: 'Elige de 1 a 5 estrellas.',
  offline: 'No pudimos enviar tu calificación. Intenta de nuevo.',
};

function Thanks({ r }: { r: RatingRow }) {
  return (
    <div className="card p-4 text-center space-y-1.5 border-2 border-brand-amber/50 animate-fade-up" role="status">
      <p className="text-2xl" aria-hidden="true">🙌</p>
      <p className="font-extrabold text-brand-navy leading-tight">¡Gracias por calificar a Valdiclean Sneakers!</p>
      <Stars value={r.rating} size={22} />
      <p className="text-xs font-semibold text-slate-500">{r.rating} de 5 · {RATING_LABEL[r.rating]}</p>
      {r.comment && <p className="text-sm text-slate-600 italic">“{r.comment}”</p>}
    </div>
  );
}

/**
 * Tarjeta "¿Cómo quedó el servicio?" en Sigue tu pedido (sólo con estado Entregado).
 * `token`: el WhatsApp o @instagram con que se buscó; si se llegó por N° de orden/QR se pide al enviar.
 */
export function RatingCard({ orderId, token: knownToken }: { orderId: string; token?: string }) {
  const [done, setDone] = useState<RatingRow | null>(() => deviceRating(orderId));
  const [checking, setChecking] = useState(!done && !!knownToken);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const local = deviceRating(orderId);
    setDone(local); setError('');
    if (local || !knownToken) { setChecking(false); return; }
    let alive = true;
    setChecking(true);
    getMyRating(orderId, knownToken).then((r) => { if (alive) { if (r) setDone(r); setChecking(false); } });
    return () => { alive = false; };
  }, [orderId, knownToken]);

  if (checking) return null;
  if (done) return <Thanks r={done} />;

  const tok = knownToken || token;
  const send = async () => {
    if (!rating) { setError(ERR.rating); return; }
    if (!tok.trim()) { setError('Escribe los últimos 4 dígitos de tu WhatsApp o tu @usuario de Instagram.'); return; }
    setBusy(true); setError('');
    try {
      const r = await submitRating(orderId, tok, rating, comment);
      if (r.ok && r.row) setDone(r.row);
      else setError(ERR[(!r.ok && r.error) || 'offline']);
    } catch { setError(ERR.offline); }
    finally { setBusy(false); }
  };

  return (
    <form className="card p-4 space-y-3 border-2 border-brand-cyan/40 animate-fade-up" onSubmit={(e) => { e.preventDefault(); send(); }} aria-labelledby={`rate-${orderId}`}>
      <div className="text-center">
        <p id={`rate-${orderId}`} className="font-extrabold text-brand-navy text-lg leading-tight">¿Cómo quedó el servicio?</p>
        <p className="text-xs text-slate-500">Tu opinión nos ayuda a mejorar 💙</p>
      </div>
      <StarPicker value={rating} onChange={(v) => { setRating(v); setError(''); }} />
      <div>
        <label className="sr-only" htmlFor={`rc-${orderId}`}>Comentario (opcional)</label>
        <textarea id={`rc-${orderId}`} className="input text-sm min-h-[72px] resize-none" maxLength={COMMENT_MAX} rows={2}
          placeholder="Cuéntanos algo breve, opcional" value={comment} onChange={(e) => setComment(e.target.value)} />
        <p className="text-[10px] text-slate-400 text-right tabular-nums">{comment.length}/{COMMENT_MAX}</p>
      </div>
      {!knownToken && (
        <div>
          <label className="text-xs font-semibold text-slate-600 flex items-center gap-1" htmlFor={`rt-${orderId}`}><ShieldCheck size={13} className="text-brand-blue" /> Para confirmar que eres tú</label>
          <input id={`rt-${orderId}`} className="input py-2 text-sm mt-1" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off"
            placeholder="Últimos 4 dígitos de tu WhatsApp o @usuario" />
        </div>
      )}
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      <p className="text-[10px] text-slate-400 leading-snug">Tu calificación y comentario pueden mostrarse en nuestra página sólo con tu nombre abreviado (ej. “Nicole G.”). Nunca tu teléfono ni tu Instagram.</p>
      <button className="btn-primary w-full py-2.5" disabled={busy || !rating}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Star size={16} />} Enviar calificación
      </button>
    </form>
  );
}

/** Panel: calificación de una orden */
export function OrderRatingBadge({ r }: { r?: RatingRow }) {
  if (!r) return null;
  return (
    <div className={`rounded-lg border px-2.5 py-1.5 text-xs ${r.isPublic === false ? 'bg-slate-50 border-slate-200' : 'bg-brand-amber/10 border-brand-amber/40'}`}>
      <div className="flex items-center gap-1.5"><Stars value={r.rating} size={13} /><b className="text-brand-navy">{r.rating}/5 · {RATING_LABEL[r.rating]}</b></div>
      {r.comment && <p className="text-slate-600 italic mt-0.5">“{r.comment}”</p>}
      <ModerateButton r={r} />
    </div>
  );
}

/** Mostrar / ocultar la reseña en la página pública (moderación del dueño) */
export function ModerateButton({ r }: { r: RatingRow }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (r.isPublic === undefined) return null; // sin migración 004 no hay moderación
  const visible = r.isPublic;
  return (
    <div className="mt-1">
      <button type="button" disabled={busy} aria-pressed={visible}
        onClick={async (e) => { e.stopPropagation(); setBusy(true); setErr(''); try { await setRatingPublic(r.orderId, !visible); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } }}
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${visible ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
        {busy ? <Loader2 size={11} className="animate-spin" /> : visible ? <Eye size={11} /> : <EyeOff size={11} />}
        {visible ? 'Visible en la web · ocultar' : 'Oculta en la web · mostrar'}
      </button>
      {err && <p className="text-[10px] text-red-600 mt-0.5">{err}</p>}
    </div>
  );
}

/** Panel → Resumen: satisfacción general */
export function SatisfactionCard({ data, orderName }: { data: OwnerRatings; orderName: (id: string) => string }) {
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: data.list.filter((r) => r.rating === s).length }));
  const recent = data.list.filter((r) => r.comment).slice(0, 3);
  return (
    <section className="card p-3.5 space-y-2.5" aria-label="Satisfacción de clientes">
      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold text-brand-navy flex items-center gap-1.5"><Star size={16} className="text-brand-amber fill-brand-amber" /> Satisfacción</p>
        <span className="text-[11px] text-slate-500">{data.count} calificación{data.count === 1 ? '' : 'es'}</span>
      </div>
      {!data.online ? (
        <p className="text-xs text-[#7a5600] bg-brand-amber/10 border border-brand-amber/40 rounded-lg p-2">
          Para ver las calificaciones inicia sesión de dueño en Ajustes → Nube y ejecuta <b>supabase/003_calificaciones.sql</b> en Supabase.
        </p>
      ) : data.count === 0 ? (
        <p className="text-xs text-slate-500">Aún no hay calificaciones. Aparecen cuando un cliente califica un pedido entregado desde “Sigue tu pedido”.</p>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <p className="text-4xl font-black text-brand-navy tabular-nums">{data.avg.toFixed(1)}</p>
            <div><Stars value={data.avg} size={18} /><p className="text-[11px] text-slate-500">promedio general de 5</p></div>
          </div>
          <div className="space-y-1">
            {dist.map(({ s, n }) => (
              <div key={s} className="flex items-center gap-2 text-[11px]">
                <span className="w-6 text-slate-600 tabular-nums">{s}★</span>
                <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-brand-amber rounded-full" style={{ width: `${(n / data.count) * 100}%` }} /></div>
                <span className="w-5 text-right font-bold text-brand-navy tabular-nums">{n}</span>
              </div>
            ))}
          </div>
          {recent.length > 0 && (
            <ul className="space-y-1.5 pt-1">
              {recent.map((r) => (
                <li key={r.orderId} className="text-xs bg-brand-bg rounded-lg p-2">
                  <div className="flex items-center gap-1.5"><MessageSquareQuote size={12} className="text-brand-blue" /><Stars value={r.rating} size={11} /><span className="text-slate-500 truncate">{orderName(r.orderId)}</span></div>
                  <p className="text-slate-700 italic mt-0.5">“{r.comment}”</p>
                  <ModerateButton r={r} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
