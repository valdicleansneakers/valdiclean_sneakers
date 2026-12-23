import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' => rutas relativas: funciona en hosting estático y dentro de Capacitor (Android WebView)
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 700 },
});
