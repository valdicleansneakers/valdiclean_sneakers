import { Check, ChevronDown, Download, Instagram, Loader2, Search, Share2 } from 'lucide-react';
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
  /** pantalla final: "Descargar PDF" y "Ver seguimiento" como acciones principales; compartir es opcional */
  sendToOwner?: boolean;
  onTrack?: () => void;
  /** WhatsApp del negocio (wa.me con resumen) para mostrarlo primero */
  whatsappUrl?: string;
  whatsappMessage?: string;
}

/**
 * Descargar PDF · Compartir PDF (Web Share con archivos) · Copiar resumen + Abrir Instagram.
 * El PDF se prepara por adelantado: los celulares sólo permiten compartir justo después del toque.
 */
export default function ShareActions({ order, customer, businessInstagram, draft = false, onBeforeAction, disabled = false, sendToOwner = false, onTrack, whatsappUrl, whatsappMessage }: Props) {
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

  if (sendToOwner) {
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-navy py-3 text-sm" disabled={!ready} onClick={onDownload}>
            {ready ? <Download size={17} /> : <Loader2 size={17} className="animate-spin" />} Descargar PDF
          </button>
          {onTrack && (
            <button type="button" className="btn-primary py-3 text-sm" onClick={onTrack}>
              <Search size={17} /> Ver seguimiento
            </button>
          )}
        </div>
        <p className="text-[11px] text-center text-slate-500">Tu reserva ya quedó registrada. Guarda el PDF: su código QR abre el seguimiento de tu pedido.</p>

        <details className="card p-3 group">
          <summary className="cursor-pointer list-none flex items-center justify-between text-sm font-bold text-brand-navy">
            <span className="flex items-center gap-1.5"><Share2 size={15} className="text-brand-blue" /> Compartir (opcional)</span>
            <ChevronDown size={16} className="text-slate-400 transition-transform group-open:rotate-180" />
          </summary>
          <div className="pt-3 space-y-2">
            <button type="button" className="btn-ghost w-full py-2.5 text-sm" disabled={!ready || !canShareFiles} onClick={onShare}
              title={canShareFiles ? undefined : 'Tu navegador no permite compartir archivos'}>
              <Share2 size={16} /> Compartir PDF
            </button>
            {whatsappUrl && whatsappMessage && (
              <WhatsAppShare label="Enviar resumen por WhatsApp" whatsappUrl={whatsappUrl} message={whatsappMessage} />
            )}
            <a href={off ? undefined : igDm} target="_blank" rel="noopener noreferrer" onClick={onInstagram} aria-disabled={off}
              className={`btn w-full py-2.5 text-sm text-white bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] ${off ? 'opacity-40 pointer-events-none' : ''}`}>
              {copied ? <Check size={16} /> : <Instagram size={16} />} Escribir por Instagram @{handle}
            </a>
          </div>
        </details>
        {msg && <p className="text-[11px] font-semibold text-brand-blue text-center" role="status">{msg}</p>}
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
