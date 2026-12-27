import { CircleHelp, FileCheck2, HandCoins, ReceiptText, ShoppingBag } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { PACK_MIN_PAIRS, PACK_RATE } from '../lib/catalog';
import { Modal } from './ui';

/** Guía breve "¿Cómo agendar?" (acordeón compacto, cerrado por defecto para no alargar el scroll) */
export default function HowToBook({ onStart }: { dailyCapacity?: number; onStart: () => void }) {
  const [open, setOpen] = useState(false);
  const steps: { icon: typeof ShoppingBag; title: string; body: ReactNode }[] = [
    {
      icon: ShoppingBag, title: 'Elige tu servicio',
      body: <>En <b>Agenda tu limpieza</b> elige el material y suma pares, o toca <b>“Quiero este servicio”</b> en Últimos resultados. Pack {PACK_MIN_PAIRS}+ pares = <b>{Math.round(PACK_RATE * 100)}% OFF</b>. Los cupos de cada día los ves en Fecha y horarios.</>,
    },
    { icon: ReceiptText, title: 'Revisa tu total', body: <>Míralo en la barra de abajo y toca <b>“Ver resumen →”</b>.</> },
    {
      icon: FileCheck2, title: 'Agenda y guarda tu comprobante',
      body: <>Elige el día en que nos entregas tus zapatillas, completa tus datos y confirma. Demora estimada: 2 a 3 días después de la recepción. Guarda tu <b>comprobante PDF</b>: su código QR te sirve para seguir tu pedido.</>,
    },
    { icon: HandCoins, title: 'Pagas al retirar', body: <>Por transferencia o en efectivo. La web <b>no hace cobros automáticos</b>.</> },
  ];

  return (
    <>
      {/* ayuda compacta: no corta el embudo; los pasos se abren en un modal */}
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="inline-flex items-center gap-1.5 rounded-full bg-white border border-brand-cyan/40 shadow-sm px-3 py-1.5 text-xs font-bold text-brand-navy hover:bg-brand-cyan/10 active:scale-95">
        <CircleHelp size={15} className="text-brand-blue" /> ¿Cómo agendar? <span className="font-semibold text-slate-500">4 pasos</span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="¿Cómo agendar?"
        footer={<button type="button" className="btn-primary w-full" onClick={() => { setOpen(false); onStart(); }}>Empezar: elegir zapatillas</button>}>
        <ol id="como-agendar" className="space-y-3">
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
      </Modal>
    </>
  );
}
