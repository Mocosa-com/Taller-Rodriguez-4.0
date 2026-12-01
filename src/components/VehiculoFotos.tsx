import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Pencil, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { Usuario, Vehiculo } from '../types';
import { notifyError } from '../utils/formatters';

export const MAX_FOTOS = 5;
const MAX_LADO = 1600;

interface VehiculoFotosProps {
  vehiculo: Vehiculo;
  currentUser: Usuario;
  onActualizado: (vehiculo: Vehiculo) => void;
}

interface Pendiente { id: string; archivo: File; preview: string; descripcion: string; }

/** Reduce la foto (máx. 1600 px, JPEG) para que suba rápido incluso desde el celular del taller. */
async function comprimir(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`No se pudo leer la imagen ${archivo.name}.`));
      el.src = url;
    });
    const escala = Math.min(1, MAX_LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * escala);
    canvas.height = Math.round(img.naturalHeight * escala);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Miniatura que descarga la foto con el token de sesión (una <img> normal no puede enviarlo). */
function Miniatura({ vehiculoId, fotoId, alt, className }: { vehiculoId: string; fotoId: string; alt: string; className: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    let cancelado = false;
    api.vehiclePhotoBlob(vehiculoId, fotoId)
      .then(blob => { if (!cancelado) { url = URL.createObjectURL(blob); setSrc(url); } })
      .catch(() => { if (!cancelado) setError(true); });
    return () => { cancelado = true; if (url) URL.revokeObjectURL(url); };
  }, [vehiculoId, fotoId]);
  if (error) return <div className={`${className} flex items-center justify-center text-[10px] text-slate-500 bg-slate-950`}>Sin vista previa</div>;
  if (!src) return <div className={`${className} flex items-center justify-center bg-slate-950`}><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>;
  return <img src={src} alt={alt} className={className} />;
}

export function VehiculoFotos({ vehiculo, currentUser, onActualizado }: VehiculoFotosProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [ampliada, setAmpliada] = useState<string | null>(null);
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null);

  const fotos = vehiculo.fotos;
  const libres = MAX_FOTOS - fotos.length - pendientes.length;
  const esMecanico = currentUser.cargo === 'Mecánico';
  const puedeModificar = (subidaPorId: string) => !esMecanico || subidaPorId === currentUser.id;

  useEffect(() => () => pendientes.forEach(p => URL.revokeObjectURL(p.preview)), []);

  const elegir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(e.target.files ?? []);
    e.target.value = '';
    const imagenes = archivos.filter(f => /^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name));
    if (imagenes.length < archivos.length) alert('Solo se permiten fotos (JPG, PNG o WebP).');
    if (imagenes.length > libres) alert(`Solo puede agregar ${Math.max(0, libres)} foto(s) más (máximo ${MAX_FOTOS} por vehículo).`);
    const nuevas = imagenes.slice(0, Math.max(0, libres)).map(archivo => ({ id: `${archivo.name}-${archivo.lastModified}-${Math.random()}`, archivo, preview: URL.createObjectURL(archivo), descripcion: '' }));
    setPendientes(prev => [...prev, ...nuevas]);
  };

  const quitarPendiente = (id: string) => setPendientes(prev => {
    const p = prev.find(x => x.id === id);
    if (p) URL.revokeObjectURL(p.preview);
    return prev.filter(x => x.id !== id);
  });

  const subir = async () => {
    if (subiendo || pendientes.length === 0) return;
    setSubiendo(true);
    let actual = vehiculo;
    try {
      for (const p of pendientes) {
        actual = await api.addVehiclePhoto(vehiculo.id, await comprimir(p.archivo), p.descripcion.trim());
        URL.revokeObjectURL(p.preview);
        setPendientes(prev => prev.filter(x => x.id !== p.id));
        onActualizado(actual);
      }
    } catch (error) {
      notifyError(error);
    } finally {
      setSubiendo(false);
    }
  };

  const guardarDescripcion = async () => {
    if (!editando) return;
    try {
      onActualizado(await api.describeVehiclePhoto(vehiculo.id, editando.id, editando.texto.trim()));
      setEditando(null);
    } catch (error) { notifyError(error); }
  };

  const eliminar = async (fotoId: string) => {
    if (!window.confirm('¿Eliminar esta foto del vehículo?')) return;
    try { onActualizado(await api.removeVehiclePhoto(vehiculo.id, fotoId)); } catch (error) { notifyError(error); }
  };

  const fotoAmpliada = fotos.find(f => f.id === ampliada);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-slate-400 tracking-widest uppercase">Fotos del estado del vehículo ({fotos.length}/{MAX_FOTOS})</span>
        {libres > 0 && (
          <button type="button" onClick={() => inputRef.current?.click()} disabled={subiendo} className="flex items-center gap-1 text-[11px] font-bold text-violet-500 hover:underline disabled:opacity-50 cursor-pointer">
            <Camera className="w-3.5 h-3.5" /> Agregar fotos
          </button>
        )}
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple className="hidden" onChange={elegir} />
      </div>

      {fotos.length === 0 && pendientes.length === 0 && (
        <button type="button" onClick={() => inputRef.current?.click()} className="w-full border border-dashed border-slate-800 rounded-xl py-6 text-[11px] text-slate-500 hover:border-violet-500 hover:text-violet-500 transition-colors cursor-pointer flex flex-col items-center gap-1">
          <Camera className="w-5 h-5" />
          Tome o suba hasta {MAX_FOTOS} fotos y describa, si quiere, qué está mal.
        </button>
      )}

      {fotos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {fotos.map(foto => (
            <div key={foto.id} className="rounded-xl border border-slate-800 overflow-hidden bg-slate-950">
              <button type="button" onClick={() => setAmpliada(foto.id)} className="block w-full cursor-zoom-in" aria-label="Ampliar foto">
                <Miniatura vehiculoId={vehiculo.id} fotoId={foto.id} alt={foto.descripcion || 'Foto del vehículo'} className="w-full h-24 object-cover" />
              </button>
              <div className="p-2 space-y-1">
                {editando?.id === foto.id ? (
                  <div className="space-y-1">
                    <textarea value={editando.texto} maxLength={500} rows={2} autoFocus onChange={(e) => setEditando({ id: foto.id, texto: e.target.value })} placeholder="¿Qué está mal? (opcional)" className="w-full text-[11px] bg-slate-900 border border-slate-800 rounded-lg p-1.5 outline-none" />
                    <div className="flex justify-end gap-2 text-[10px] font-bold">
                      <button type="button" onClick={() => setEditando(null)} className="text-slate-400 cursor-pointer">Cancelar</button>
                      <button type="button" onClick={() => void guardarDescripcion()} className="text-violet-500 cursor-pointer">Guardar</button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-300 leading-snug break-words">{foto.descripcion || <span className="italic text-slate-500">Sin descripción</span>}</p>
                )}
                <div className="flex items-center justify-between text-[9px] text-slate-500">
                  <span className="truncate">{foto.subidaPor} · {foto.fecha}</span>
                  {puedeModificar(foto.subidaPorId) && editando?.id !== foto.id && (
                    <span className="flex gap-1.5 flex-shrink-0">
                      <button type="button" onClick={() => setEditando({ id: foto.id, texto: foto.descripcion })} aria-label="Editar descripción" className="hover:text-violet-500 cursor-pointer"><Pencil className="w-3 h-3" /></button>
                      <button type="button" onClick={() => void eliminar(foto.id)} aria-label="Eliminar foto" className="hover:text-red-500 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {pendientes.length > 0 && (
        <div className="space-y-2 border border-violet-500/30 bg-violet-500/5 rounded-xl p-2.5">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Por subir</p>
          {pendientes.map(p => (
            <div key={p.id} className="flex gap-2 items-start">
              <img src={p.preview} alt="Vista previa" className="w-16 h-16 rounded-lg object-cover border border-slate-800 flex-shrink-0" />
              <textarea value={p.descripcion} maxLength={500} rows={2} disabled={subiendo} onChange={(e) => setPendientes(prev => prev.map(x => x.id === p.id ? { ...x, descripcion: e.target.value } : x))} placeholder="¿Qué está mal? (opcional) Ej. golpe en la puerta trasera" className="flex-1 text-[11px] bg-slate-900 border border-slate-800 rounded-lg p-1.5 outline-none" />
              <button type="button" disabled={subiendo} onClick={() => quitarPendiente(p.id)} aria-label="Quitar" className="text-slate-500 hover:text-red-500 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
          ))}
          <div className="flex justify-end">
            <button type="button" onClick={() => void subir()} disabled={subiendo} className="flex items-center gap-1.5 text-[11px] font-black text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-3 py-1.5 rounded-lg cursor-pointer">
              {subiendo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {subiendo ? 'Subiendo…' : `Subir ${pendientes.length} foto(s)`}
            </button>
          </div>
        </div>
      )}

      {fotoAmpliada && (
        <div className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4" onClick={() => setAmpliada(null)} role="dialog" aria-modal="true">
          <div className="max-w-3xl w-full space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end">
              <button type="button" onClick={() => setAmpliada(null)} aria-label="Cerrar" className="p-1.5 rounded-lg bg-white/10 text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <Miniatura vehiculoId={vehiculo.id} fotoId={fotoAmpliada.id} alt={fotoAmpliada.descripcion || 'Foto del vehículo'} className="w-full max-h-[75vh] object-contain rounded-xl" />
            {fotoAmpliada.descripcion && <p className="text-sm text-white text-center text-white-override">{fotoAmpliada.descripcion}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
