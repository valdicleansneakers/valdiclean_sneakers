import { Percent, X } from 'lucide-react';
import { packHint } from '../lib/pricing';
import { STATUS_COLOR, STATUS_LABEL, STATUS_SHORT } from '../lib/status';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import type { OrderStatus } from '../types';

export { STATUS_FLOW, STATUS_LABEL } from '../lib/status';

/** Badge de estado con los colores de marca */
export function StatusBadge({ status, short = false }: { status: OrderStatus; short?: boolean }) {
  const c = STATUS_COLOR[status];
  return <span className="chip" style={{ background: c.bg, color: c.fg }}>{short ? STATUS_SHORT[status] : STATUS_LABEL[status]}</span>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-brand-navy/40 backdrop-blur-sm animate-fade-up" onClick={onClose}>
      <div className="card w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-b-none sm:rounded-2xl p-5 pb-safe" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="section-title">{title}</h3>
          <button onClick={onClose} className="p-2 -mr-2 rounded-full hover:bg-slate-100" aria-label="Cerrar"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast({ msg, kind = 'ok' }: { msg: string | null; kind?: 'ok' | 'error' }) {
  if (!msg) return null;
  return (
    <div className={`fixed left-1/2 -translate-x-1/2 bottom-28 z-[60] px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg animate-fade-up ${kind === 'ok' ? 'bg-brand-navy text-white' : 'bg-red-600 text-white'}`}>
      {msg}
    </div>
  );
}

/** Badge del pack 3+ pares: "aplicado" (verde-azul) o "te falta N" (ámbar) */
export function PackBadge({ pairs, compact = false }: { pairs: number; compact?: boolean }) {
  const h = packHint(pairs);
  if (!h) return null;
  return (
    <span className={`chip ${compact ? 'text-[10px] px-2 py-0.5' : ''} ${h.applied ? 'bg-brand-cyan text-white' : 'bg-brand-amber/20 text-[#7a5600]'}`}>
      <Percent size={compact ? 10 : 12} strokeWidth={3} /> {h.text}
    </span>
  );
}
