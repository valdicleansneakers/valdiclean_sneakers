import type { AppState } from '../types';

/**
 * Capa de persistencia intercambiable.
 * Hoy: localStorage. Mañana: implementa esta misma interfaz con Firebase/Supabase
 * (por ejemplo, tablas `orders`, `customers`, `settings`) y cámbiala en store.ts.
 */
export interface Repository {
  load(): AppState | null;
  /** devuelve false si no se pudo guardar (ej. almacenamiento lleno) */
  save(state: AppState): boolean;
  /** notifica cambios hechos desde otra pestaña / dispositivo */
  subscribe(cb: () => void): () => void;
}

const KEY = 'valdiclean:v1';

export const localStorageRepository: Repository = {
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as AppState) : null;
    } catch {
      return null;
    }
  },
  save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch {
      /* almacenamiento lleno o no disponible: la app sigue funcionando en memoria */
      return false;
    }
  },
  subscribe(cb) {
    const h = (e: StorageEvent) => e.key === KEY && cb();
    window.addEventListener('storage', h);
    return () => window.removeEventListener('storage', h);
  },
};

/* Ejemplo de esqueleto para Supabase (no activo):
import { createClient } from '@supabase/supabase-js';
const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY);
export const supabaseRepository: Repository = {
  load: () => cache,                         // carga inicial asíncrona en bootstrap
  save: (s) => { sb.from('app_state').upsert({ id: 1, data: s }) },
  subscribe: (cb) => { const ch = sb.channel('state').on('postgres_changes', { event: '*', schema: 'public', table: 'app_state' }, cb).subscribe(); return () => sb.removeChannel(ch); },
};
*/
