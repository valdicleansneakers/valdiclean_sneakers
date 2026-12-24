import { Percent, X } from 'lucide-react';
import { packHint } from '../lib/pricing';
import { STATUS_COLOR, STATUS_LABEL, STATUS_SHORT } from '../lib/status';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { OrderStatus } from '../types';

export { STATUS_FLOW, STATUS_LABEL } from '../lib/status';

/** Badge de estado con los colores de marca */
export function StatusBadge({ status, short = false }: { status: OrderStatus; short?: boolean }) {
  const c = STATUS_COLOR[status];
  return <span className="chip" style={{ background: c.bg, color: c.fg }}>{short ? STATUS_SHORT[status] : STATUS_LABEL[status]}</span>;
}

/**
 * Modal tipo hoja/tarjeta. Se dibuja en <body> (portal) para que ningún contenedor animado lo recorte,
 * ocupa el alto útil del celular (100dvh menos márgenes) con scroll propio, y queda sobre la barra inferior.
 * `footer` = acciones fijas al pie de la tarjeta (ej. botón Guardar), siempre visibles.
 */
export function Modal({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // la página de fondo no se mueve mientras está abierto
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-brand-navy/45 backdrop-blur-sm px-3 animate-fade-up"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 0.75rem)', paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}
      onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="card w-full max-w-md flex flex-col overflow-hidden max-h-[calc(100vh-5.5rem)] supports-[height:100dvh]:max-h-[calc(100dvh-5.5rem)]">
        <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-3 border-b border-slate-100 shrink-0">
          <h3 className="section-title">{title}</h3>
          <button onClick={onClose} className="p-2 -mr-2 rounded-full hover:bg-slate-100" aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="shrink-0 border-t border-slate-100 bg-white px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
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

/** Confirmación con botones Cancelar / Eliminar (o el texto que se indique) */
export function ConfirmDialog({ open, title, message, confirmLabel = 'Eliminar', onCancel, onConfirm }: {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string; onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}
      footer={(
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-ghost py-2.5" onClick={onCancel}>Cancelar</button>
          <button type="button" className="btn py-2.5 bg-red-600 text-white hover:bg-red-700" onClick={onConfirm} autoFocus>{confirmLabel}</button>
        </div>
      )}>
      <div className="text-sm text-slate-600">{message}</div>
    </Modal>
  );
}
