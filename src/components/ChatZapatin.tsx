import { Instagram, MessageCircle, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAppState } from '../lib/store';
import { QUICK_CHIPS, reply, WELCOME, ZAPATIN_INSTAGRAM, ZAPATIN_WHATSAPP_DEFAULT, type ZAction, type ZReply } from '../lib/zapatin';

interface Msg { id: number; from: 'bot' | 'user'; text: string; actions?: ZAction[] }

/**
 * Chat Zapatín · asistente 100% local (reglas y palabras clave, sin IA ni API: costo $0).
 * Botón flotante que se corre hacia arriba cuando aparece la barra inferior de la reserva.
 */
export default function ChatZapatin({ onTrack, onBook }: { onTrack: (code?: string) => void; onBook: () => void }) {
  const { settings } = useAppState();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const seq = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const lastQuestion = useRef('');

  const configured = (settings.businessWhatsapp || '').replace(/\D/g, '');
  const wa = configured && configured !== '56912345678' ? configured : ZAPATIN_WHATSAPP_DEFAULT; // 56912345678 = número de ejemplo
  const push = (m: Omit<Msg, 'id'>) => setMsgs((xs) => [...xs, { ...m, id: ++seq.current }]);
  const botSay = (r: ZReply) => {
    setTyping(true);
    setTimeout(() => { setTyping(false); push({ from: 'bot', text: r.text, actions: r.actions }); }, 380);
  };

  useEffect(() => {
    if (open && msgs.length === 0) push({ from: 'bot', text: WELCOME.text, actions: WELCOME.actions });
    if (open) setTimeout(() => input.current?.focus({ preventScroll: true }), 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [msgs, typing]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open]);

  const ask = (q: string, shown = q) => {
    const t = q.trim();
    if (!t) return;
    lastQuestion.current = shown;
    push({ from: 'user', text: shown });
    botSay(reply(t, { dailyCapacity: settings.dailyCapacity }));
  };
  const waHref = () => `https://wa.me/${wa}?text=${encodeURIComponent(`Hola Valdiclean Sneakers 👋${lastQuestion.current ? `, tengo una consulta: ${lastQuestion.current}` : ''}`)}`;

  const act = (a: ZAction) => {
    if (a.kind === 'ask') ask(a.value ?? a.label, a.label);
    else if (a.kind === 'track') { setOpen(false); onTrack(a.value); }
    else if (a.kind === 'book') { setOpen(false); onBook(); }
  };
  const ActionBtn = ({ a }: { a: ZAction }) => {
    const base = 'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-95';
    if (a.kind === 'whatsapp') return <a href={waHref()} target="_blank" rel="noopener noreferrer" className={`${base} bg-[#25D366] text-white`}><MessageCircle size={13} /> {a.label}</a>;
    if (a.kind === 'instagram') return <a href={`https://ig.me/m/${ZAPATIN_INSTAGRAM}`} target="_blank" rel="noopener noreferrer" className={`${base} text-white bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF]`}><Instagram size={13} /> {a.label}</a>;
    const solid = a.kind === 'book' || a.kind === 'track';
    return <button type="button" onClick={() => act(a)} className={`${base} ${solid ? 'bg-brand-blue text-white' : 'bg-white text-brand-navy border border-brand-cyan/40'}`}>{a.label}</button>;
  };

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir Chat Zapatín, asistente de Valdiclean Sneakers"
          className="zapatin-fab fixed z-40 bg-brand-navy text-white shadow-lg shadow-brand-navy/30 hover:brightness-110 active:scale-95 transition
            right-0 top-[56%] w-7 py-2.5 rounded-l-xl flex flex-col items-center gap-1.5 border border-r-0 border-white/70
            lg:top-auto lg:right-6 lg:w-auto lg:h-12 lg:py-0 lg:pl-2 lg:pr-3.5 lg:rounded-full lg:flex-row lg:border-2 lg:border-r-2">
          <span className="text-sm lg:w-8 lg:h-8 lg:rounded-full lg:bg-white lg:grid lg:place-items-center lg:text-lg" aria-hidden="true">👟</span>
          <span className="text-[11px] font-extrabold tracking-wide [writing-mode:vertical-rl] rotate-180 lg:[writing-mode:horizontal-tb] lg:rotate-0 lg:text-sm lg:tracking-normal">Zapatín</span>
        </button>
      )}

      {open && (
        <section role="dialog" aria-modal="false" aria-label="Chat Zapatín · Valdiclean Sneakers"
          className="fixed z-50 inset-x-2 bottom-2 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[390px] h-[min(78dvh,580px)] flex flex-col rounded-3xl bg-brand-bg shadow-2xl border border-slate-200 overflow-hidden animate-fade-up pb-safe">
          <header className="flex items-center gap-2.5 px-3.5 py-3 bg-gradient-to-r from-brand-navy to-brand-blue text-white">
            <span className="w-9 h-9 rounded-full bg-white grid place-items-center text-xl shrink-0" aria-hidden="true">👟</span>
            <div className="flex-1 min-w-0 leading-tight">
              <p className="font-extrabold text-[15px]">Chat Zapatín</p>
              <p className="text-[11px] text-white/80">Valdiclean Sneakers · respuestas al instante</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="w-9 h-9 rounded-full hover:bg-white/15 grid place-items-center" aria-label="Cerrar chat"><X size={19} /></button>
          </header>

          <div ref={list} className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5" aria-live="polite">
            {msgs.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.from === 'user' ? 'items-end' : 'items-start'}`}>
                <p className={`max-w-[88%] whitespace-pre-line text-sm leading-snug px-3 py-2 rounded-2xl ${m.from === 'user'
                  ? 'bg-brand-blue text-white rounded-br-md'
                  : 'bg-white text-slate-700 shadow-sm border border-slate-100 rounded-bl-md'}`}>{m.text}</p>
                {m.from === 'bot' && m.actions && m.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5 max-w-[95%]">{m.actions.map((a) => <ActionBtn key={a.label} a={a} />)}</div>
                )}
              </div>
            ))}
            {typing && (
              <div className="flex gap-1 px-3 py-2.5 bg-white rounded-2xl rounded-bl-md w-fit shadow-sm border border-slate-100" aria-label="Zapatín está escribiendo">
                {[0, 1, 2].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
              </div>
            )}
          </div>

          <div className="px-3 pt-2 pb-1 flex gap-1.5 overflow-x-auto no-scrollbar border-t border-slate-200 bg-white">
            {QUICK_CHIPS.map((c) => (
              <button key={c.label} type="button" onClick={() => act(c)} className="shrink-0 rounded-full bg-brand-cyan/10 text-brand-navy border border-brand-cyan/30 px-3 py-1.5 text-xs font-bold whitespace-nowrap active:scale-95">{c.label}</button>
            ))}
          </div>
          <form className="flex items-center gap-2 px-3 py-2.5 bg-white" onSubmit={(e) => { e.preventDefault(); ask(text); setText(''); }}>
            <label htmlFor="zapatin-input" className="sr-only">Escribe tu pregunta</label>
            <input id="zapatin-input" ref={input} className="input py-2 text-sm flex-1" placeholder="Escribe tu duda…" maxLength={300} autoComplete="off"
              value={text} onChange={(e) => setText(e.target.value)} />
            <button className="w-10 h-10 rounded-full bg-brand-blue text-white grid place-items-center disabled:opacity-40 shrink-0" disabled={!text.trim()} aria-label="Enviar"><Send size={17} /></button>
          </form>
        </section>
      )}
    </>
  );
}
