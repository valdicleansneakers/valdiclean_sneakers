import { Check, ChevronDown, Copy, MessageCircle } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useState } from 'react';

/** Copia texto al portapapeles con respaldo para navegadores/WebViews antiguos */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

interface Props {
  /** URL completa wa.me con el texto codificado con encodeURIComponent */
  whatsappUrl: string;
  message: string;
  label: string;
  disabled?: boolean;
  /** se ejecuta antes de abrir WhatsApp (ej. agendar). Si devuelve false, no se abre. */
  onBeforeOpen?: () => boolean;
}

export default function WhatsAppShare({ whatsappUrl, message, label, disabled, onBeforeOpen }: Props) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (disabled) { e.preventDefault(); return; }
    if (onBeforeOpen && !onBeforeOpen()) e.preventDefault();
  };
  return (
    <div className="space-y-2">
      <a href={disabled ? undefined : whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={onClick}
        aria-disabled={disabled} className={`btn-wa w-full ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
        <MessageCircle size={18} /> {label}
      </a>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-ghost py-2 px-3 text-sm" onClick={async () => {
          const ok = await copyText(message);
          setCopied(ok);
          if (ok) setTimeout(() => setCopied(false), 2000);
        }}>
          {copied ? <><Check size={16} /> Copiado</> : <><Copy size={16} /> Copiar mensaje</>}
        </button>
        <button type="button" className="btn-ghost py-2 px-3 text-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Ocultar' : 'Ver mensaje'} <ChevronDown size={16} className={`transition ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div className="rounded-xl bg-[#E7F8EE] border border-[#bfe8cf] p-3 text-[13px] leading-snug text-slate-800 whitespace-pre-wrap break-words max-h-72 overflow-y-auto animate-fade-up">
          {message.replace(/\*(.+?)\*/g, '$1')}
        </div>
      )}
    </div>
  );
}
