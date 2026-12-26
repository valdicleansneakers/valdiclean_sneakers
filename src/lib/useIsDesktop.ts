import { useEffect, useState } from 'react';

/** true en escritorio (≥ 1024 px, el breakpoint lg de Tailwind); se actualiza al cambiar el ancho */
export function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}
