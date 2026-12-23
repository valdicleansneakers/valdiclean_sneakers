/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: 'rgb(var(--brand-navy-rgb) / <alpha-value>)',
          blue: 'rgb(var(--brand-blue-rgb) / <alpha-value>)',
          cyan: 'rgb(var(--brand-cyan-rgb) / <alpha-value>)',
          amber: 'rgb(var(--brand-amber-rgb) / <alpha-value>)',
          bg: 'rgb(var(--brand-bg-rgb) / <alpha-value>)',
          surface: 'rgb(var(--brand-surface-rgb) / <alpha-value>)',
        },
      },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(13,59,102,.06), 0 4px 16px rgba(13,59,102,.06)' },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        pop: { '0%': { transform: 'scale(.6)', opacity: 0 }, '70%': { transform: 'scale(1.1)' }, '100%': { transform: 'scale(1)', opacity: 1 } },
      },
      // 'backwards': al terminar no queda un transform activo (si quedara, los modales `fixed` se ubicarían dentro del bloque animado)
      animation: { 'fade-up': 'fade-up .3s ease-out backwards', pop: 'pop .35s ease-out backwards' },
    },
  },
  plugins: [],
};
