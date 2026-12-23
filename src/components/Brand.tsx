/**
 * Isotipo de Valdiclean Sneakers en un contenedor cuadrado limpio.
 * Siempre object-contain: nunca recorta la zapatilla ni las salpicaduras.
 * La imagen sale de public/logo-isotipo.png (generada por scripts/generate-icons.mjs desde el logo oficial).
 */
export function BrandIcon({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const box = size === 'sm' ? 'w-9 h-9 rounded-lg' : size === 'lg' ? 'w-16 h-16 rounded-2xl p-1.5' : 'w-12 h-12 rounded-xl';
  return (
    <span className={`${box} bg-white p-1 shrink-0 grid place-items-center shadow-sm ${className}`}>
      <img src="./logo-isotipo.png" alt="" aria-hidden="true" className="w-full h-full object-contain" draggable={false} />
    </span>
  );
}

/** Isotipo + nombre en HTML/CSS (texto al lado, nunca encima del ícono) */
export function BrandLockup({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  // tone 'dark' = sobre fondo #0D3B66 (texto blanco); 'light' = sobre fondo claro (texto navy)
  return (
    <span className="flex items-center gap-2 min-[380px]:gap-2.5 min-w-0">
      <BrandIcon />
      <span className="text-left min-w-0">
        <span className={`block font-bold text-[17px] leading-tight tracking-tight ${tone === 'dark' ? 'text-white' : 'text-[#0D3B66]'}`}>
          Valdiclean Sneakers
        </span>
        <span className={`block mt-0.5 text-[10px] min-[380px]:text-[10.5px] leading-snug font-semibold uppercase tracking-[0.04em] min-[380px]:tracking-[0.08em] ${tone === 'dark' ? 'text-brand-cyan' : 'text-brand-blue'}`}>
          Limpieza profesional · Valdivia
        </span>
      </span>
    </span>
  );
}
