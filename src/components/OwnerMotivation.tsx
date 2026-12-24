import { Eye, EyeOff, ImagePlus, Lock, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { compressImage } from '../lib/image';
import { getMotivation, removeMotivationPhoto, saveMotivation, uploadMotivationPhoto, useRemoteStatus, type Motivation } from '../lib/remote';
import { ConfirmDialog } from './ui';

const DEFAULT_FOCUS = '50% 45%';
const parseFocus = (f: string): [number, number] => {
  const m = f.match(/(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/);
  return m ? [Number(m[1]), Number(m[2])] : [50, 45];
};

/**
 * Foto privada de motivación (sólo Panel del dueño, con sesión de Supabase).
 * La imagen vive en el bucket privado "owner-motivation" y se muestra con una URL firmada temporal.
 * Si no hay sesión de dueño, la migración no está aplicada o algo falla → no se renderiza nada.
 */
export default function OwnerMotivation({ notify }: { notify: (m: string, k?: 'ok' | 'error') => void }) {
  const remote = useRemoteStatus();
  const isOwner = remote.mode === 'owner';
  const [data, setData] = useState<Motivation | null>(null);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState('');
  const [focus, setFocus] = useState(DEFAULT_FOCUS);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const load = async () => {
    const m = await getMotivation().catch(() => null);
    setData(m);
    if (m) { setMsg(m.message); setFocus(m.focus || DEFAULT_FOCUS); }
  };
  useEffect(() => { if (isOwner) load(); else setData(null); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [isOwner]);

  // URL firmada de 1 hora: se renueva cada 50 minutos mientras el panel está abierto
  useEffect(() => {
    if (!isOwner || !data?.photoPath) return;
    const t = setInterval(load, 50 * 60 * 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, data?.photoPath]);

  if (!isOwner || !data) return null;

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try { await fn(); await load(); notify(ok); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const pick = async (file?: File) => {
    if (!file) return;
    await run(async () => uploadMotivationPhoto(await compressImage(file, 1080, 0.8)), 'Foto guardada (privada)');
  };
  const [fx, fy] = parseFocus(focus);
  const fileInput = (
    <input type="file" accept="image/*" className="sr-only" disabled={busy}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; pick(f); }} />
  );

  // oculta: sólo una franja para volver a mostrarla
  if (data.hidden && !editing) {
    return (
      <div className="card px-3 py-2 flex items-center justify-between gap-2 text-xs text-slate-500 mb-3">
        <span className="flex items-center gap-1.5"><Lock size={13} /> Foto de motivación oculta</span>
        <button className="font-bold text-brand-blue inline-flex items-center gap-1" disabled={busy} onClick={() => run(() => saveMotivation({ hidden: false }), 'Visible de nuevo')}><Eye size={13} /> Mostrar</button>
      </div>
    );
  }

  return (
    <section className="card overflow-hidden mb-3" aria-label="Foto privada de motivación">
      {data.url ? (
        <div className="relative aspect-[4/3] bg-slate-100">
          <img src={data.url} alt="Tu foto de motivación" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: editing ? `${fx}% ${fy}%` : data.focus }} draggable={false} />
          {(editing ? msg : data.message) && (
            <p className="absolute inset-x-0 bottom-0 p-3 pt-10 bg-gradient-to-t from-black/70 to-transparent text-white font-extrabold text-lg leading-tight">{editing ? msg : data.message}</p>
          )}
          <span className="absolute top-2 left-2 chip bg-black/45 text-white backdrop-blur"><Lock size={11} /> Privada · sólo tú</span>
        </div>
      ) : (
        <label className={`flex flex-col items-center justify-center gap-1 aspect-[4/3] bg-brand-bg text-slate-500 text-sm cursor-pointer ${busy ? 'opacity-60' : ''}`}>
          <ImagePlus size={26} />
          <span className="font-semibold">{busy ? 'Subiendo…' : 'Sube tu foto de motivación'}</span>
          <span className="text-[11px] flex items-center gap-1"><Lock size={11} /> Privada: nunca la ven los clientes</span>
          {fileInput}
        </label>
      )}

      <div className="p-3 space-y-2">
        {editing ? (
          <>
            {data.url && (
              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">↔
                  <input type="range" min={0} max={100} value={fx} className="flex-1 accent-[#1B6EC2]" aria-label="Encuadre horizontal" onChange={(e) => setFocus(`${e.target.value}% ${fy}%`)} />
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">↕
                  <input type="range" min={0} max={100} value={fy} className="flex-1 accent-[#1B6EC2]" aria-label="Encuadre vertical" onChange={(e) => setFocus(`${fx}% ${e.target.value}%`)} />
                </label>
                <button type="button" className="text-[11px] font-semibold text-brand-blue inline-flex items-center gap-1" onClick={() => setFocus(DEFAULT_FOCUS)}><RotateCcw size={11} /> Encuadre por defecto</button>
              </div>
            )}
            <input className="input py-2 text-sm" maxLength={80} placeholder="Mensaje corto, ej. Por mi familia 💙" value={msg} onChange={(e) => setMsg(e.target.value)} aria-label="Mensaje de motivación" />
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-ghost py-2 text-sm" disabled={busy} onClick={() => { setEditing(false); setMsg(data.message); setFocus(data.focus); }}>Cancelar</button>
              <button className="btn-primary py-2 text-sm" disabled={busy}
                onClick={() => run(async () => { await saveMotivation({ message: msg.trim(), focus }); setEditing(false); }, 'Guardado')}>Guardar</button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-1 flex-wrap">
            <button className="chip bg-brand-blue/10 text-brand-blue py-1.5" onClick={() => setEditing(true)}><Pencil size={12} /> Mensaje y encuadre</button>
            <label className="chip bg-brand-blue/10 text-brand-blue py-1.5 cursor-pointer"><ImagePlus size={12} /> {data.url ? 'Cambiar foto' : 'Subir'}{fileInput}</label>
            <button className="chip bg-slate-100 text-slate-600 py-1.5" disabled={busy} onClick={() => run(() => saveMotivation({ hidden: true }), 'Foto oculta')}><EyeOff size={12} /> Ocultar</button>
            {data.photoPath && <button className="chip bg-red-50 text-red-600 py-1.5" disabled={busy} onClick={() => setConfirmRemove(true)}><Trash2 size={12} /> Quitar</button>}
          </div>
        )}
      </div>

      <ConfirmDialog open={confirmRemove} title="Quitar foto" message="Se borrará la foto del almacenamiento privado. El mensaje se conserva."
        confirmLabel="Quitar" onCancel={() => setConfirmRemove(false)}
        onConfirm={() => { setConfirmRemove(false); run(() => removeMotivationPhoto(data.photoPath), 'Foto quitada'); }} />
    </section>
  );
}
