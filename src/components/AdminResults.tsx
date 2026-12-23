import { ArrowDown, ArrowUp, Check, Eye, EyeOff, ImagePlus, Maximize2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ExtraId, Material, ResultCase, ServiceId } from '../types';
import { EXTRA_IDS, EXTRAS, MATERIALS, SERVICE_IDS, SERVICES } from '../lib/catalog';
import { uid } from '../lib/format';
import { compressImage } from '../lib/image';
import { deleteResult, moveResult, toggleResultVisible, upsertResult, useStore } from '../lib/store';
import { BeforeAfter, DEFAULT_FOCUS, PhotoLightbox } from './Results';
import { Modal } from './ui';

const empty = (): ResultCase => ({ id: uid(), title: '', material: 'cuero', service: 'estandar', extras: [], before: '', after: '', visible: true });

const parseFocus = (f?: string): [number, number] => {
  const m = (f || DEFAULT_FOCUS).match(/(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/);
  return m ? [Number(m[1]), Number(m[2])] : [50, 45];
};

function ImageField({ label, value, onChange, onError, focus, onFocus }: {
  label: string; value: string; onChange: (v: string) => void; onError: (m: string) => void;
  focus?: string; onFocus: (f: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [fx, fy] = parseFocus(focus);
  return (
    <div>
      <p className="label">{label}</p>
      <label className={`relative block aspect-[4/5] rounded-xl border-2 border-dashed overflow-hidden cursor-pointer ${value ? 'border-brand-cyan' : 'border-slate-300'} bg-brand-bg`}>
        {value
          ? <img src={value} alt="" className="absolute inset-0 w-full h-full object-cover object-center" style={{ objectPosition: `${fx}% ${fy}%` }} />
          : <span className="absolute inset-0 grid place-items-center text-slate-400 text-xs text-center p-2"><span><ImagePlus className="mx-auto mb-1" />{busy ? 'Procesando…' : 'Toca para subir foto'}</span></span>}
        <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          try { onChange(await compressImage(f)); } catch (err) { onError((err as Error).message); } finally { setBusy(false); }
        }} />
      </label>
      {value && (
        <div className="mt-1.5 space-y-1">
          <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">↔
            <input type="range" min={0} max={100} value={fx} className="flex-1 accent-[#1B6EC2]" aria-label={`${label}: encuadre horizontal`}
              onChange={(e) => onFocus(`${e.target.value}% ${fy}%`)} />
          </label>
          <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">↕
            <input type="range" min={0} max={100} value={fy} className="flex-1 accent-[#1B6EC2]" aria-label={`${label}: encuadre vertical`}
              onChange={(e) => onFocus(`${fx}% ${e.target.value}%`)} />
          </label>
          <button type="button" className="text-[10px] font-semibold text-brand-blue inline-flex items-center gap-1" onClick={() => onFocus(DEFAULT_FOCUS)}>
            <RotateCcw size={10} /> Encuadre por defecto
          </button>
        </div>
      )}
    </div>
  );
}

function ResultForm({ initial, onClose, notify }: { initial: ResultCase; onClose: () => void; notify: (m: string, k?: 'ok' | 'error') => void }) {
  const [r, setR] = useState<ResultCase>(initial);
  const toggleExtra = (e: ExtraId) => setR({ ...r, extras: r.extras.includes(e) ? r.extras.filter((x) => x !== e) : [...r.extras, e] });
  const valid = r.title.trim().length >= 2 && !!r.before && !!r.after;
  const save = () => {
    if (!upsertResult({ ...r, title: r.title.trim() })) {
      notify('No hay espacio para guardar más fotos en este dispositivo. Elimina casos antiguos o usa fotos más livianas.', 'error');
      return;
    }
    notify('Caso guardado');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={initial.title ? 'Editar caso' : 'Nuevo caso'}
      footer={(
        <>
          {!valid && <p className="text-[11px] text-center text-slate-500 mb-2">Falta: {[!r.before && 'foto ANTES', !r.after && 'foto DESPUÉS', r.title.trim().length < 2 && 'nombre de la zapatilla'].filter(Boolean).join(', ')}.</p>}
          <button className="btn-primary w-full" disabled={!valid} onClick={save}><Check size={18} /> Guardar caso</button>
        </>
      )}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <ImageField label="Foto ANTES" value={r.before} onChange={(v) => setR({ ...r, before: v })} onError={(m) => notify(m, 'error')}
            focus={r.focusBefore} onFocus={(f) => setR({ ...r, focusBefore: f })} />
          <ImageField label="Foto DESPUÉS" value={r.after} onChange={(v) => setR({ ...r, after: v })} onError={(m) => notify(m, 'error')}
            focus={r.focusAfter} onFocus={(f) => setR({ ...r, focusAfter: f })} />
        </div>
        <p className="text-[11px] text-slate-500 -mt-1">Ajusta ↔ ↕ para que no se corte la puntera ni el talón. El cliente siempre puede tocar “Ver completa”.</p>
        <div>
          <label className="label" htmlFor="rt">Zapatilla</label>
          <input id="rt" className="input" placeholder='Ej. "Air Force 1 blancas"' maxLength={50} value={r.title} onChange={(e) => setR({ ...r, title: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="rm">Material</label>
            <select id="rm" className="input py-2.5" value={r.material} onChange={(e) => setR({ ...r, material: e.target.value as Material })}>
              {(Object.keys(MATERIALS) as Material[]).map((m) => <option key={m} value={m}>{MATERIALS[m]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rs">Servicio</label>
            <select id="rs" className="input py-2.5" value={r.service} onChange={(e) => setR({ ...r, service: e.target.value as ServiceId })}>
              {SERVICE_IDS.map((s) => <option key={s} value={s}>{SERVICES[s].name.replace('Limpieza ', '')}</option>)}
            </select>
          </div>
        </div>
        <div>
          <p className="label flex items-center justify-between">
            Extras aplicados
            <span className={`text-xs font-bold ${r.extras.length ? 'text-[#8a6200]' : 'text-slate-400'}`}>{r.extras.length ? `${r.extras.length} seleccionado${r.extras.length > 1 ? 's' : ''}` : 'Ninguno'}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {EXTRA_IDS.map((e) => {
              const on = r.extras.includes(e);
              return (
                <button key={e} type="button" onClick={() => toggleExtra(e)} aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition active:scale-95 ${on
                    ? 'bg-brand-amber border-brand-amber text-brand-navy shadow-sm'
                    : 'bg-white border-slate-200 text-slate-600'}`}>
                  <span className={`w-4 h-4 rounded-full grid place-items-center shrink-0 ${on ? 'bg-brand-navy text-white' : 'border-2 border-slate-300'}`}>
                    {on && <Check size={10} strokeWidth={3.5} />}
                  </span>
                  {EXTRAS[e].name}
                </button>
              );
            })}
          </div>
        </div>
        <label className="flex items-center justify-between text-sm font-semibold text-brand-navy">
          Visible para clientes
          <input type="checkbox" className="w-5 h-5 accent-[#1B6EC2]" checked={r.visible} onChange={(e) => setR({ ...r, visible: e.target.checked })} />
        </label>
      </div>
    </Modal>
  );
}

export default function AdminResults({ notify }: { notify: (m: string, k?: 'ok' | 'error') => void }) {
  const results = useStore((s) => s.results);
  const [editing, setEditing] = useState<ResultCase | null>(null);
  const [viewing, setViewing] = useState<ResultCase | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Casos de <b className="text-brand-navy">Últimos resultados</b>. Los ocultos no se muestran a los clientes.</p>
        <button className="btn-primary py-2 px-3 text-sm flex-shrink-0" onClick={() => setEditing(empty())}><Plus size={16} /> Agregar</button>
      </div>
      {results.length === 0 && <p className="card p-4 text-center text-sm text-slate-400">Sin casos. Agrega el primero con tus fotos.</p>}
      {results.map((r, i) => (
        <div key={r.id} className={`card p-2.5 flex gap-3 ${r.visible ? '' : 'opacity-55'}`}>
          <div className="w-24 flex-shrink-0 relative">
            <BeforeAfter before={r.before} after={r.after} title={r.title} focusBefore={r.focusBefore} focusAfter={r.focusAfter} interactive={false} small />
            <button className="absolute bottom-1 right-1 p-1 rounded-full bg-white/90 text-brand-navy shadow" onClick={() => setViewing(r)} aria-label="Ver completa"><Maximize2 size={12} /></button>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-brand-navy truncate">{r.title}</p>
            <p className="text-xs text-slate-500 truncate">{MATERIALS[r.material]} · {SERVICES[r.service].name.replace('Limpieza ', '')}</p>
            {r.extras.length > 0 && <p className="text-[11px] text-[#8a6200] truncate">+ {r.extras.map((e) => EXTRAS[e].name).join(', ')}</p>}
            <div className="flex gap-0.5 mt-1.5 -ml-1.5 text-slate-500">
              <button className="p-1.5 rounded-lg hover:bg-slate-100" onClick={() => toggleResultVisible(r.id)} aria-label={r.visible ? 'Ocultar' : 'Mostrar'}>{r.visible ? <Eye size={17} /> : <EyeOff size={17} />}</button>
              <button className="p-1.5 rounded-lg hover:bg-slate-100 text-brand-blue" onClick={() => setEditing(r)} aria-label="Editar"><Pencil size={17} /></button>
              <button className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => moveResult(r.id, -1)} aria-label="Subir"><ArrowUp size={17} /></button>
              <button className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30" disabled={i === results.length - 1} onClick={() => moveResult(r.id, 1)} aria-label="Bajar"><ArrowDown size={17} /></button>
              <button className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 ml-auto" onClick={() => { if (window.confirm(`¿Eliminar "${r.title}"?`)) deleteResult(r.id); }} aria-label="Eliminar"><Trash2 size={17} /></button>
            </div>
          </div>
        </div>
      ))}
      <p className="text-[11px] text-slate-400">Las fotos se reducen automáticamente antes de guardarse. Se guardan en este dispositivo: exporta un respaldo JSON desde Ajustes.</p>
      {viewing && <PhotoLightbox item={viewing} onClose={() => setViewing(null)} />}
      {editing && <ResultForm initial={editing} onClose={() => setEditing(null)} notify={notify} />}
    </div>
  );
}
