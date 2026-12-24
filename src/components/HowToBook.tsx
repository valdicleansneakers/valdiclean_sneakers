import { ChevronDown, CircleHelp, FileCheck2, HandCoins, ReceiptText, ShoppingBag } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { PACK_MIN_PAIRS, PACK_RATE } from '../lib/catalog';

/** Guía breve "¿Cómo agendar?" (acordeón compacto, cerrado por defecto para no alargar el scroll) */
export default function HowToBook({ dailyCapacity, onStart }: { dailyCapacity: number; onStart: () => void }) {
  const [open, setOpen] = useState(false);
  const steps: { icon: typeof ShoppingBag; title: string; body: ReactNode }[] = [
    {
      icon: ShoppingBag, title: 'Elige tu servicio',
      body: <>En el <b>Bloque 1</b> suma pares con <b>+</b>, o toca <b>“Quiero este servicio”</b> en Últimos resultados. Pack {PACK_MIN_PAIRS}+ pares = <b>{Math.round(PACK_RATE * 100)}% OFF</b> · máximo {dailyCapacity} pares por día.</>,
    },
    { icon: ReceiptText, title: 'Revisa tu total', body: <>Míralo en la barra de abajo y toca <b>“Ver resumen →”</b>.</> },
    {
      icon: FileCheck2, title: 'Agenda y guarda tu comprobante',
      body: <>Completa tus datos, fecha y cupo, y confirma. Guarda tu <b>comprobante PDF</b>: su código QR te sirve para seguir tu pedido.</>,
    },
    { icon: HandCoins, title: 'Pagas al retirar', body: <>Por transferencia o en efectivo. La web <b>no hace cobros automáticos</b>.</> },
  ];

  return (
    <div className="card overflow-hidden">
      <button type="button" className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left" aria-expanded={open} aria-controls="como-agendar" onClick={() => setOpen(!open)}>
        <span className="w-8 h-8 rounded-full bg-brand-cyan/15 text-brand-blue grid place-items-center shrink-0"><CircleHelp size={17} /></span>
        <span className="flex-1 min-w-0">
          <span className="block font-extrabold text-brand-navy text-[15px] leading-tight">¿Cómo agendar?</span>
          <span className="block text-xs text-slate-500">4 pasos simples · toca para ver</span>
        </span>
        <ChevronDown size={18} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id="como-agendar" className="px-3.5 pb-3.5">
          <ol className="relative space-y-3 border-t border-slate-100 pt-3">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="flex gap-2.5">
                <div className="relative flex flex-col items-center shrink-0">
                  <span className="w-7 h-7 rounded-full bg-brand-blue text-white text-xs font-extrabold grid place-items-center">{i + 1}</span>
                  {i < steps.length - 1 && <span className="flex-1 w-0.5 bg-brand-cyan/30 mt-1 -mb-2" />}
                </div>
                <div className="min-w-0 pb-0.5">
                  <p className="text-sm font-bold text-brand-navy leading-tight flex items-center gap-1.5"><Icon size={14} className="text-brand-cyan shrink-0" /> {title}</p>
                  <p className="text-xs text-slate-600 leading-snug mt-0.5">{body}</p>
                </div>
              </li>
            ))}
          </ol>
          <button type="button" className="btn-primary w-full py-2.5 text-sm mt-3" onClick={() => { setOpen(false); onStart(); }}>
            Empezar: elegir zapatillas
          </button>
        </div>
      )}
    </div>
  );
}
