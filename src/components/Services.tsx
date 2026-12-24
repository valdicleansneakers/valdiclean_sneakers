import { Droplets, Gem, Sparkles, Footprints } from 'lucide-react';
import { useState } from 'react';
import { BrandIcon } from './Brand';

/**
 * Sección "Lo que ofrecemos" (vista de clientes, antes de "Últimos resultados").
 * Si existe public/servicios_banner.jpg se muestra esa imagen publicitaria tal cual;
 * si no existe o falla al cargar, se muestra la tarjeta equivalente hecha con Tailwind.
 */
const BANNER_SRC = `${import.meta.env.BASE_URL}servicios_banner.jpeg`;

const SERVICES = [
  { icon: Footprints, name: 'Limpieza Estándar', desc: 'Suela, exterior, interior, cordones.' },
  { icon: Droplets, name: 'Limpieza Malla / Tela', desc: 'Remojo intensivo y secado lento.' },
  { icon: Gem, name: 'Limpieza Especializada', desc: 'Tratamiento para Gamuza o Nobuck.' },
];
const EXTRAS = ['Suciedad Extrema', 'Blanqueamiento de Suela', 'Aplicación de Repelente'];

/** zapatilla simple en línea (decorativa) */
function SneakerArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 64" className={className} aria-hidden="true">
      <path d="M8 44c0-9 4-20 10-24 5-3 11 2 16 4 7 3 13 1 18 6 6 6 15 9 26 11 14 2 30 4 34 10 2 3 1 6-3 7H14c-4 0-6-3-6-6v-8z" fill="#fff" stroke="#0D3B66" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M8 50h106" stroke="#0D3B66" strokeWidth="2.5" />
      <path d="M8 54h104c0 3-2 5-5 5H14c-3 0-6-2-6-5z" fill="#29B6D6" />
      <path d="M36 30l6 6M44 32l6 6M52 34l6 6" stroke="#1B6EC2" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M70 38c8 3 18 5 28 6" stroke="#F5B727" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="104" cy="14" r="3" fill="#29B6D6" /><circle cx="94" cy="8" r="2" fill="#29B6D6" opacity=".7" /><circle cx="112" cy="24" r="2" fill="#29B6D6" opacity=".5" />
    </svg>
  );
}

function ServicesCard() {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-white via-[#F2FAFD] to-[#E3F5FB] shadow-card border border-brand-cyan/20">
      {/* detalles celestes */}
      <div className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-brand-cyan/15" />
      <div className="pointer-events-none absolute -bottom-12 -left-8 w-28 h-28 rounded-full bg-brand-blue/10" />

      <div className="relative p-3.5">
        <div className="flex items-center gap-2.5">
          <BrandIcon size="sm" />
          <div className="leading-tight min-w-0">
            <p className="font-extrabold text-brand-navy text-[15px]">Valdiclean Sneakers</p>
            <p className="text-[10px] font-bold tracking-[0.14em] text-brand-blue uppercase">Limpieza profesional</p>
          </div>
          <SneakerArt className="ml-auto w-20 shrink-0 -my-1" />
        </div>

        <div className="mt-3 rounded-xl bg-white/90 border border-brand-cyan/25 p-3">
          <p className="text-[11px] font-extrabold tracking-[0.16em] text-brand-navy mb-2">SERVICIOS DE LIMPIEZA</p>
          <ul className="space-y-2">
            {SERVICES.map(({ icon: Icon, name, desc }) => (
              <li key={name} className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-brand-cyan/15 text-brand-blue grid place-items-center shrink-0"><Icon size={16} /></span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-brand-navy leading-tight">{name}</p>
                  <p className="text-xs text-slate-500 leading-snug">{desc}</p>
                </div>
              </li>
            ))}
            <li className="flex items-start gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-brand-amber/20 text-[#9a6b00] grid place-items-center shrink-0"><Sparkles size={16} /></span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-brand-navy leading-tight">Servicios Extra</p>
                <div className="flex flex-wrap gap-1 mt-1">
                  {EXTRAS.map((x) => (
                    <span key={x} className="text-[11px] font-semibold text-brand-navy bg-brand-amber/15 border border-brand-amber/40 rounded-full px-2 py-0.5">{x}</span>
                  ))}
                </div>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function Services() {
  // 'probando' → intenta la imagen; si falla, queda la tarjeta CSS
  const [img, setImg] = useState<'probando' | 'ok' | 'no'>('probando');
  return (
    <section className="mb-5" aria-label="Lo que ofrecemos">
      <h2 className="section-title">✨ Lo que ofrecemos</h2>
      <p className="text-xs text-slate-500 mb-2">Conoce nuestros servicios y tratamientos</p>

      {img !== 'no' && (
        <img src={BANNER_SRC} alt="Servicios de limpieza Valdiclean Sneakers: Estándar, Malla / Tela, Especializada y extras"
          className={img === 'ok' ? 'w-full max-h-[70vh] object-contain rounded-2xl shadow-card bg-white' : 'hidden'}
          decoding="async" onLoad={() => setImg('ok')} onError={() => setImg('no')} />
      )}
      {img !== 'ok' && <ServicesCard />}
    </section>
  );
}
