import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { initRemote } from './lib/remote';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Supabase (si está configurado en .env); sin configuración la app sigue 100% local
initRemote();

// Service worker sólo en web (no dentro de Capacitor) y en producción
const isNative = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    try { navigator.serviceWorker.register('./sw.js').catch(() => {}); } catch { /* sin SW */ }
  });
}
