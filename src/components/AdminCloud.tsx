import { Cloud, CloudOff, LogIn, LogOut, RefreshCw, UploadCloud } from 'lucide-react';
import { useState } from 'react';
import { ownerSignIn, ownerSignOut, pullAll, remoteEnabled, uploadAll, useRemoteStatus } from '../lib/remote';
import { BrandIcon } from './Brand';

/** Inicio de sesión del dueño en Supabase (sólo si está configurado) */
export function OwnerLogin({ onSkip }: { onSkip: () => void }) {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    setBusy(true); setErr('');
    try { await ownerSignIn(email.trim(), pass); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="max-w-xs mx-auto py-6 space-y-3 animate-fade-up" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <BrandIcon size="lg" className="mx-auto" />
      <div className="text-center">
        <h2 className="section-title">Conectar con la agenda en línea</h2>
        <p className="text-sm text-slate-500">Entra con tu correo y contraseña de Supabase para ver y gestionar las reservas de todos tus clientes.</p>
      </div>
      <input className="input" type="email" autoComplete="username" placeholder="tu-correo@ejemplo.cl" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Correo" />
      <input className="input" type="password" autoComplete="current-password" placeholder="Contraseña" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="Contraseña" />
      {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
      <button className="btn-primary w-full" disabled={busy || !email || !pass}><LogIn size={17} /> {busy ? 'Conectando…' : 'Entrar'}</button>
      <button type="button" className="w-full text-xs font-semibold text-slate-400" onClick={onSkip}>Usar sólo los datos de este dispositivo</button>
    </form>
  );
}

/** Chip de estado de sincronización para la cabecera del panel */
export function SyncChip() {
  const st = useRemoteStatus();
  if (!remoteEnabled) return null;
  if (st.mode !== 'owner') return <span className="chip bg-slate-100 text-slate-500"><CloudOff size={11} /> Local</span>;
  return st.online && !st.error
    ? <span className="chip bg-emerald-100 text-emerald-700" title={st.email}><Cloud size={11} /> En línea</span>
    : <span className="chip bg-red-100 text-red-700" title={st.error}><CloudOff size={11} /> Sin conexión</span>;
}

/** Tarjeta de Supabase en Ajustes */
export function CloudSettings({ notify }: { notify: (m: string, k?: 'ok' | 'error') => void }) {
  const st = useRemoteStatus();
  const [busy, setBusy] = useState(false);
  if (!remoteEnabled) {
    return (
      <div className="card p-4 space-y-1">
        <p className="font-bold text-brand-navy flex items-center gap-1.5"><CloudOff size={16} /> Agenda en línea (Supabase)</p>
        <p className="text-xs text-slate-500">No configurada: los datos viven sólo en este dispositivo. Para compartir reservas y “Sigue tu pedido” entre celulares, sigue los pasos del README (sección Supabase).</p>
      </div>
    );
  }
  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try { await fn(); notify(ok); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="card p-4 space-y-2">
      <p className="font-bold text-brand-navy flex items-center gap-1.5"><Cloud size={16} /> Agenda en línea (Supabase)</p>
      {st.mode === 'owner' ? (
        <>
          <p className="text-xs text-slate-500">Conectado como <b>{st.email}</b>{st.lastSync && ` · última sincronización ${new Date(st.lastSync).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`}.</p>
          {st.error && <p className="text-xs text-red-600">{st.error}</p>}
          {st.empty && (
            <div className="rounded-lg bg-brand-amber/10 border border-brand-amber/40 p-2.5 text-xs text-[#7a5600] space-y-2">
              <p>La base en línea está vacía. Sube los datos de este dispositivo (pedidos, clientes, horarios y resultados) para empezar.</p>
              <button className="btn-navy w-full py-2 text-sm" disabled={busy} onClick={() => run(uploadAll, 'Datos subidos a Supabase')}><UploadCloud size={15} /> Subir datos de este dispositivo</button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost py-2 text-sm" disabled={busy} onClick={() => run(pullAll, 'Datos actualizados')}><RefreshCw size={15} /> Actualizar</button>
            <button className="btn-ghost py-2 text-sm" disabled={busy} onClick={() => run(ownerSignOut, 'Sesión cerrada')}><LogOut size={15} /> Cerrar sesión</button>
          </div>
        </>
      ) : (
        <p className="text-xs text-slate-500">No has iniciado sesión: el panel muestra sólo los datos de este dispositivo. Sal y vuelve a entrar al panel para conectarte.</p>
      )}
    </div>
  );
}
