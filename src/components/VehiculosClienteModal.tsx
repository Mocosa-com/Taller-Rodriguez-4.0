import React, { useEffect } from 'react';
import { Cliente, Usuario, Vehiculo } from '../types';
import { Calendar, Car, CheckCircle, ClipboardList, Clock, Wrench, X } from 'lucide-react';

/** Vehículos del cliente que siguen en el taller (en revisión o en espera); los entregados no cuentan. */
export const vehiculosActivos = (vehiculos: Vehiculo[], clienteId: string) =>
  vehiculos.filter(v => v.clienteId === clienteId && v.estado !== 'Entregado');

const ESTADO_STYLES: Record<Vehiculo['estado'], string> = {
  'En revisión': 'bg-amber-100 text-amber-800 border-amber-200',
  'En espera': 'bg-blue-100 text-blue-800 border-blue-200',
  'Entregado': 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

interface VehiculosClienteModalProps {
  cliente: Cliente;
  /** Solo vehículos activos del cliente. */
  vehiculos: Vehiculo[];
  empleados: Usuario[];
  onClose: () => void;
}

/** Consulta de lo que se le está haciendo a cada vehículo activo del cliente. */
export function VehiculosClienteModal({ cliente, vehiculos, empleados, onClose }: VehiculosClienteModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mecanico = (id?: string) => (id ? empleados.find(e => e.id === id)?.nombre : undefined);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vehiculos-cliente-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-200"
      >
        <div className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white p-5 flex justify-between items-center gap-3">
          <div className="min-w-0">
            <h3 id="vehiculos-cliente-title" className="font-display font-bold text-base flex items-center gap-2">
              <Car className="w-5 h-5" />
              Vehículos en el taller
            </h3>
            <p className="text-[11px] opacity-90 mt-0.5 truncate">
              {cliente.nombre} • {vehiculos.length} {vehiculos.length === 1 ? 'vehículo activo' : 'vehículos activos'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-white hover:opacity-80 cursor-pointer" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
          {vehiculos.map(v => (
            <article key={v.id} className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-sm font-black text-slate-100">{v.marca} {v.modelo} <span className="font-semibold text-slate-500">{v.año}</span></h4>
                  <p className="font-mono text-xs font-bold text-orange-700 mt-0.5">{v.placa || 'Placa en trámite'}</p>
                </div>
                <span className={`shrink-0 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border ${ESTADO_STYLES[v.estado]}`}>
                  {v.estado}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <p className="flex items-center gap-1.5 text-slate-300">
                  <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  Ingreso: <span className="font-mono font-bold text-slate-100">{v.fechaIngreso}</span>
                </p>
                <p className="flex items-center gap-1.5 text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  Salida est.: <span className="font-mono font-bold text-slate-100">{v.fechaSalida || 'Sin definir'}</span>
                </p>
                <p className="flex items-center gap-1.5 text-slate-300 min-w-0">
                  <Wrench className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">Mecánico: <span className="font-bold text-slate-100">{mecanico(v.empleadoId) || 'Sin asignar'}</span></span>
                </p>
              </div>

              <div className="rounded-xl bg-slate-900 border border-slate-800 p-3">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5" /> Diagnóstico
                </p>
                <p className="text-xs text-slate-200 mt-1 whitespace-pre-line break-words">{v.diagnostico || 'Sin diagnóstico registrado.'}</p>
              </div>

              <div>
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                  Trabajos realizados ({v.trabajosRealizados.length})
                </p>
                {v.trabajosRealizados.length > 0 ? (
                  <ul className="space-y-1">
                    {v.trabajosRealizados.map(t => (
                      <li key={t.id} className="flex items-start gap-1.5 text-xs text-slate-200">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="break-words">{t.descripcion}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 italic">Aún no se registran trabajos.</p>
                )}
              </div>
            </article>
          ))}

          {vehiculos.length === 0 && (
            <p className="text-center text-xs text-slate-500 italic py-8 border border-dashed border-slate-800 rounded-2xl">
              Este cliente no tiene vehículos activos en el taller.
            </p>
          )}
        </div>

        <div className="p-4 bg-slate-950 border-t border-slate-800 text-right">
          <button type="button" onClick={onClose} className="bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold px-5 py-2 cursor-pointer transition-colors">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
