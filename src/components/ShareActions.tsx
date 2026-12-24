import { Check, ChevronDown, Download, Instagram, Loader2, Send, Share2 } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import type { Customer, Order } from '../types';
import { instagramSummary } from '../lib/instagram';
import WhatsAppShare, { copyText } from './WhatsAppShare';

interface Props {
  /** orden real (confirmación) o borrador con el mismo N° (bloque 4) */
  order: Order | null;
  customer?: Customer;
  /** usuario de Instagram del negocio, sin @ */
  businessInstagram: string;
  /** true = todavía no está agendada: cada acción agenda primero */
  draft?: boolean;
  /** valida y agenda; si devuelve false, la acción se cancela */
  onBeforeAction?: () => boolean;
  disabled?: boolean;
  /** pantalla final: aviso de enviar el PDF al dueño e intento automático del menú Compartir */
  sendToOwner?: boolean;
  /** WhatsApp del negocio (wa.me con resumen) para mostrarlo primero */
  whatsappUrl?: string;
  whatsappMessage?: string;
}

/**
 * Descargar PDF · Compartir PDF (Web Share con archivos) · Copiar resumen + Abrir Instagram.
 * El PDF se prepara por adelantado: los celulares sólo permiten compartir justo después del toque.
 */
export default function ShareActions({ order, customer, businessInstagram, draft = false, onBeforeAction, disabled = false, sendToOwner = false, whatsappUrl, whatsappMessage }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [copied, setCopied] = useState(false);
  const [showText, setShowText] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // clave estable (sin la hora de emisión, que cambia en cada vista previa)
  const key = useMemo(() => (order ? JSON.stringify({ ...order, createdAt: undefined, c: customer && [customer.stamps, customer.freeCredits] }) : ''), [order, customer]);
  useEffect(() => {
    setFile(null);
    if (!order || disabled) return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const { buildReceiptFile } = await import('../lib/pdf');
        const f = await buildReceiptFile(order, customer);
        if (alive) setFile(f);
      } catch {
        if (alive) setMsg('No se pudo preparar el PDF. Intenta de nuevo.');
      }
    }, draft ? 350 : 0);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, disabled]);

  const canShareFiles = useMemo(() => {
    if (!file || typeof navigator === 'undefined' || !navigator.canShare) return false;
    try { return navigator.canShare({ files: [file] }); } catch { return false; }
  }, [file]);

  // pantalla final: intenta abrir el menú Compartir una vez que el PDF está listo.
  // Si el navegador lo bloquea (requiere un toque), quedan los botones; nada de esto frena la reserva ya guardada.
  const [autoTried, setAutoTried] = useState(false);
  useEffect(() => {
    if (!sendToOwner || autoTried || !file || !canShareFiles || !order) return;
    setAutoTried(true);
    navigator.share({ files: [file], title: `Comprobante ${order.id}`, text: `Orden ${order.id} · Valdiclean Sneakers` })
      .then(() => setMsg('¡Listo! Si lo enviaste a @valdiclean_sneakers o por WhatsApp, ya estás.'))
      .catch(() => setMsg(null));
  }, [sendToOwner, autoTried, file, canShareFiles, order]);

  const summary = order ? instagramSummary(order, customer) : '';
  const handle = businessInstagram.replace(/^@/, '');
  const igDm = `https://ig.me/m/${handle}`;
  const igProfile = `https://www.instagram.com/${handle}/`;
  const before = () => !draft || !onBeforeAction || onBeforeAction();
  const off = disabled || !order;
  const ready = !!file && !off;
  const pre = draft ? 'Agendar y ' : '';

  const onDownload = () => {
    if (!file || !before()) return;
    import('../lib/pdf').then(({ saveFile }) => saveFile(file));
    setMsg(`PDF guardado: ${file.name}`);
  };
  const onShare = async () => {
    if (!file || !before()) return;
    try {
      await navigator.share({ files: [file], title: `Comprobante ${order!.id}`, text: `Orden ${order!.id} · Valdiclean Sneakers` });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg('No se pudo compartir. Usa “Descargar PDF”.');
    }
  };
  const onInstagram = (e: MouseEvent<HTMLAnchorElement>) => {
    if (off || !before()) { e.preventDefault(); return; }
    copyText(summary).then((ok) => {
      setCopied(ok);
      setMsg(ok ? 'Resumen copiado: pégalo en el chat y adjunta tu PDF.' : 'No se pudo copiar; usa “Ver texto” y cópialo a mano.');
    });
  };

  const downloadBtn = (
    <button type="button" className="btn-navy py-2.5 text-sm" disabled={!ready} onClick={onDownload}>
      {ready ? <Download size={16} /> : <Loader2 size={16} className="animate-spin" />} {pre ? 'Agendar y descargar' : 'Descargar PDF'}
    </button>
  );
  const shareBtn = (
    <button type="button" className="btn-ghost py-2.5 text-sm" disabled={!ready || !canShareFiles} onClick={onShare}
      title={canShareFiles ? undefined : 'Tu navegador no permite compartir archivos'}>
      <Share2 size={16} /> {pre ? 'Agendar y compartir' : 'Compartir PDF'}
    </button>
  );

  if (sendToOwner) {
    return (
      <div className="card p-3.5 space-y-2.5 border-2 border-brand-amber/70">
        <div className="flex gap-2.5">
          <span className="w-9 h-9 rounded-full bg-brand-amber text-brand-navy grid place-items-center shrink-0"><Send size={17} /></span>
          <div>
            <p className="font-extrabold text-brand-navy leading-tight">Envía tu comprobante a Valdiclean</p>
            <p className="text-xs text-slate-600 mt-0.5">Tu reserva ya está guardada. Para confirmarla, envía el <b>comprobante PDF</b> al dueño por <b>WhatsApp</b> o por Instagram <b>@{handle}</b>.</p>
          </div>
        </div>
        {whatsappUrl && whatsappMessage && (
          <WhatsAppShare label="Enviar por WhatsApp" whatsappUrl={whatsappUrl} message={whatsappMessage} />
        )}
        <a href={off ? undefined : igDm} target="_blank" rel="noopener noreferrer" onClick={onInstagram} aria-disabled={off}
          className={`btn w-full py-2.5 text-sm text-white bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] ${off ? 'opacity-40 pointer-events-none' : ''}`}>
          {copied ? <Check size={16} /> : <Instagram size={16} />} Abrir Instagram (copia el resumen)
        </a>
        <div className="grid grid-cols-2 gap-2">{downloadBtn}{shareBtn}</div>
        <p className="text-[11px] leading-snug text-[#7a5600] bg-brand-amber/10 border border-brand-amber/40 rounded-lg p-2">
          📎 WhatsApp e Instagram no adjuntan archivos desde un enlace web: descarga el PDF (o usa “Compartir PDF”) y adjúntalo en el chat.
        </p>
        {msg && <p className="text-[11px] font-semibold text-brand-blue" role="status">{msg}</p>}
      </div>
    );
  }

  return (
    <div className="card p-3.5 space-y-2.5">
      <div>
        <p className="font-extrabold text-brand-navy">Comprobante PDF</p>
        <p className="text-xs text-slate-500">{draft ? 'Cada botón agenda tu hora con su número de orden y luego hace la acción.' : 'Guárdalo o envíalo por donde prefieras.'}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-navy py-2.5 text-sm" disabled={!ready} onClick={onDownload}>
          {ready ? <Download size={16} /> : <Loader2 size={16} className="animate-spin" />} {pre ? 'Agendar y descargar' : 'Descargar PDF'}
        </button>
        <button type="button" className="btn-ghost py-2.5 text-sm" disabled={!ready || !canShareFiles} onClick={onShare}
          title={canShareFiles ? undefined : 'Tu navegador no permite compartir archivos'}>
          <Share2 size={16} /> {pre ? 'Agendar y compartir' : 'Compartir PDF'}
        </button>
      </div>
      {ready && !canShareFiles && (
        <p className="text-[11px] text-slate-400 -mt-1">Este navegador no permite compartir archivos: usa “Descargar PDF”.</p>
      )}

      <a href={off ? undefined : igDm} target="_blank" rel="noopener noreferrer" onClick={onInstagram} aria-disabled={off}
        className={`btn w-full py-2.5 text-sm text-white bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] ${off ? 'opacity-40 pointer-events-none' : ''}`}>
        {copied ? <Check size={16} /> : <Instagram size={16} />} {draft ? 'Agendar, copiar resumen y abrir Instagram' : 'Copiar resumen + Abrir Instagram'}
      </a>
      <div className="flex items-center justify-between text-[11px]">
        <a href={igProfile} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-blue">Ver perfil @{handle}</a>
        <button type="button" className="font-semibold text-brand-blue inline-flex items-center gap-0.5" disabled={off} aria-expanded={showText} onClick={() => setShowText(!showText)}>
          {showText ? 'Ocultar texto' : 'Ver texto'} <ChevronDown size={13} className={`transition ${showText ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {showText && summary && (
        <div className="rounded-xl bg-brand-bg border border-slate-200 p-3 text-[12.5px] leading-snug whitespace-pre-wrap break-words max-h-64 overflow-y-auto">{summary}</div>
      )}

      <p className="text-[11px] leading-snug text-[#7a5600] bg-brand-amber/10 border border-brand-amber/40 rounded-lg p-2">
        Instagram no permite adjuntar PDFs desde un enlace web; descarga el PDF y pégalo en el chat con @{handle}.
      </p>
      {msg && <p className="text-[11px] font-semibold text-brand-blue" role="status">{msg}</p>}
    </div>
  );
}
