import React, { useState } from 'react';
import { Oferta, Producto } from '../types';
import { todayLocal } from '../utils/dates';
import {
  Percent,
  Trash2,
  ToggleRight,
  ToggleLeft,
  Edit3,
  X,
  Power
} from 'lucide-react';

interface OffersProps {
  ofertas: Oferta[];
  productos: Producto[];
  canManage: boolean;
  onAddOferta: (o: Omit<Oferta, 'id'>) => Promise<boolean>;
  onUpdateOferta: (o: Oferta) => Promise<boolean>;
  onToggleOfertaActivo: (id: string) => Promise<boolean>;
  onDeleteOferta: (id: string) => Promise<boolean>;
}

export type EstadoOferta = 'Vigente' | 'Programada' | 'Vencida' | 'Desactivada';

/**
 * Estado real de la oferta. Las fechas son inclusivas: una oferta del 3 al 3 se puede usar todo el día 3.
 * Solo "Vigente" se puede aplicar en Facturación (el servidor valida lo mismo).
 */
export function estadoOferta(o: Oferta, hoy: string): EstadoOferta {
  if (!o.activo) return 'Desactivada';
  if (o.fechaInicio > hoy) return 'Programada';
  if (o.fechaFin < hoy) return 'Vencida';
  return 'Vigente';
}

const ESTADO_STYLES: Record<EstadoOferta, string> = {
  Vigente: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Programada: 'bg-blue-100 text-blue-800 border-blue-200',
  Vencida: 'bg-amber-100 text-amber-800 border-amber-200',
  Desactivada: 'bg-slate-950 text-slate-500 border-slate-800',
};

const nextMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toLocaleDateString('en-CA');
};

const emptyForm = () => ({ nombre: '', descripcion: '', descuento: '15', productoId: '', fechaInicio: todayLocal(), fechaFin: nextMonth() });

export function Offers({
  ofertas,
  productos,
  canManage,
  onAddOferta,
  onUpdateOferta,
  onToggleOfertaActivo,
  onDeleteOferta
}: OffersProps) {
  const hoy = todayLocal();

  // Formulario compartido para crear y editar. El % se guarda como texto para poder borrarlo y escribir otro valor.
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Oferta | null>(null);
  const descuentoPct = form.descuento === '' ? NaN : Number(form.descuento);

  // Con el switch apagado solo se ven las ofertas que se pueden usar (vigentes o programadas).
  const [showInactive, setShowInactive] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState(false);

  const startEdit = (of: Oferta) => {
    setEditing(of);
    setForm({ nombre: of.nombre, descripcion: of.descripcion, descuento: String(of.porcentajeDescuento), productoId: of.idProducto || '', fechaInicio: of.fechaInicio, fechaFin: of.fechaFin });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditing(null);
    setForm(emptyForm());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!canManage) {
      alert('Solo Administradores o Súper Usuarios pueden crear o editar ofertas.');
      return;
    }
    if (!form.nombre.trim() || !Number.isFinite(descuentoPct) || descuentoPct < 1 || descuentoPct > 100) {
      alert('Por favor complete un nombre y descuento válido (1% - 100%).');
      return;
    }
    if (form.fechaFin < form.fechaInicio) {
      alert('La fecha de vencimiento no puede ser anterior a la de inicio.');
      return;
    }

    const data = {
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim(),
      porcentajeDescuento: descuentoPct,
      idProducto: form.productoId || undefined,
      fechaInicio: form.fechaInicio,
      fechaFin: form.fechaFin,
    };

    setIsSaving(true);
    const ok = editing
      ? await onUpdateOferta({ ...editing, ...data })
      : await onAddOferta({ ...data, activo: true });
    setIsSaving(false);
    if (!ok) return;

    alert(editing ? 'Oferta actualizada. Las facturas emitidas antes conservan su descuento original.' : 'Nueva oferta registrada y cargada con éxito.');
    cancelEdit();
  };

  const handleDelete = (of: Oferta) => {
    if (window.confirm('¿Seguro que desea eliminar esta oferta? Las facturas que la usaron conservan su descuento.')) {
      if (editing?.id === of.id) cancelEdit();
      void onDeleteOferta(of.id);
    }
  };

  const filteredOffers = ofertas.filter(o => {
    const estado = estadoOferta(o, hoy);
    return showInactive || estado === 'Vigente' || estado === 'Programada';
  });
  const ocultas = ofertas.length - filteredOffers.length;

  const inputClass = 'w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none focus:border-violet-500 transition-colors';

  const acciones = (of: Oferta) => canManage && (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => startEdit(of)}
        className="p-2 text-orange-600 hover:text-white bg-slate-950 hover:bg-orange-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
        title="Editar oferta"
      >
        <Edit3 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => void onToggleOfertaActivo(of.id)}
        className={`p-2 bg-slate-950 border border-slate-800 rounded-xl transition-all cursor-pointer ${of.activo ? 'text-emerald-700 hover:bg-emerald-600 hover:text-white' : 'text-slate-500 hover:bg-violet-600 hover:text-white'}`}
        title={of.activo ? 'Desactivar oferta' : 'Activar oferta'}
        aria-pressed={of.activo}
      >
        <Power className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleDelete(of)}
        className="p-2 text-red-600 hover:text-white bg-slate-950 hover:bg-red-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
        title="Eliminar oferta"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const estadoBadge = (of: Oferta) => {
    const estado = estadoOferta(of, hoy);
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-block border ${ESTADO_STYLES[estado]}`} title={estado === 'Vencida' ? 'Ya pasó la fecha de fin; edítela para extenderla.' : undefined}>
        {estado}
      </span>
    );
  };

  return (
    <div className="space-y-6 relative z-10">

      <div className="bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border border-slate-800">
        <h2 className="font-display font-medium text-white text-lg flex items-center gap-2">
          <Percent className="w-5 h-5 text-orange-400 animate-pulse" />
          Módulo de Campañas y Ofertas
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Configuración y activación de descuentos, promociones temporales e incentivos especiales para clientes del taller.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Formulario: crear o editar */}
        <div className={`lg:col-span-4 bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border space-y-4 h-fit ${editing ? 'border-orange-400' : 'border-slate-800'}`}>
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <h3 className="font-display font-bold text-sm text-white uppercase tracking-widest">
              {editing ? 'Editar oferta' : 'Agregar nueva oferta'}
            </h3>
            {editing && (
              <button type="button" onClick={cancelEdit} className="p-1 text-slate-500 hover:text-slate-100 cursor-pointer" aria-label="Cancelar edición">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {!canManage && <p className="text-[11px] text-slate-400">Solo la gerencia puede crear o modificar ofertas.</p>}
          <form onSubmit={(e) => void handleSubmit(e)} hidden={!canManage} className="space-y-4 text-xs font-semibold text-slate-300">
            {editing && (
              <p className="text-[11px] text-slate-400 bg-orange-50 border border-orange-200 rounded-xl p-2.5 font-medium">
                Editando <span className="font-bold text-slate-100">{editing.nombre}</span>. Las facturas ya emitidas no cambian.
              </p>
            )}
            <div>
              <label className="block mb-1.5 text-slate-400">Nombre de la oferta *</label>
              <input
                type="text"
                required
                maxLength={150}
                value={form.nombre}
                onChange={(e) => setForm(prev => ({ ...prev, nombre: e.target.value }))}
                placeholder="Ej. Descuento invierno"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block mb-1.5 font-sans text-slate-400">Detalle / Descripción</label>
              <textarea
                value={form.descripcion}
                maxLength={1000}
                onChange={(e) => setForm(prev => ({ ...prev, descripcion: e.target.value }))}
                placeholder="Descripción para visualización en terminal..."
                rows={2}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1.5 text-slate-400">% de descuento</label>
                <div className="relative">
                  <span className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-500 font-bold">%</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    required
                    placeholder="1 - 100"
                    value={form.descuento}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                      setForm(prev => ({ ...prev, descuento: digits !== '' && Number(digits) > 100 ? '100' : digits }));
                    }}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl py-2 pl-7 pr-3 outline-none focus:border-violet-500 transition-colors font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1.5 text-slate-400">Producto opcional</label>
                <select
                  value={form.productoId}
                  onChange={(e) => setForm(prev => ({ ...prev, productoId: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-300 rounded-xl p-2.5 outline-none focus:border-violet-500 transition-colors"
                >
                  <option value="" className="bg-slate-950 text-slate-100">Aplica a todo el carro</option>
                  {productos.filter(p => p.tipo === 'Producto').map(prod => (
                    <option key={prod.id} value={prod.id} className="bg-slate-950 text-slate-100">{prod.nombre}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1.5 text-slate-400">Fecha inicio</label>
                <input
                  type="date"
                  required
                  value={form.fechaInicio}
                  onChange={(e) => {
                    const fechaInicio = e.target.value;
                    setForm(prev => ({ ...prev, fechaInicio, fechaFin: prev.fechaFin < fechaInicio ? fechaInicio : prev.fechaFin }));
                  }}
                  className={`${inputClass} font-sans font-medium`}
                />
              </div>

              <div>
                <label className="block mb-1.5 text-slate-400">Fecha fin</label>
                <input
                  type="date"
                  required
                  min={form.fechaInicio}
                  value={form.fechaFin}
                  onChange={(e) => setForm(prev => ({ ...prev, fechaFin: e.target.value }))}
                  className={`${inputClass} font-sans font-medium`}
                />
              </div>
            </div>
            <p className="text-[10px] text-slate-500 font-medium -mt-2">
              Ambas fechas cuentan: una oferta del 3 al 3 se puede usar durante todo el día 3.
            </p>

            <div className="flex gap-2">
              {editing && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="flex-1 py-3 text-center text-slate-300 font-bold bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl cursor-pointer text-xs"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 py-3 text-center text-white font-black bg-gradient-to-r from-orange-500 to-red-600 hover:brightness-105 disabled:opacity-60 rounded-xl shadow-lg shadow-orange-500/15 cursor-pointer uppercase tracking-wider text-xs"
              >
                {editing ? 'Guardar cambios' : 'Agregar Oferta'}
              </button>
            </div>
          </form>
        </div>

        {/* Lista de ofertas */}
        <div className="lg:col-span-8 bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-slate-800/85">
            <h3 className="font-display font-bold text-sm text-white uppercase tracking-wider">
              Lista de Ofertas registradas
            </h3>

            <button
              type="button"
              role="switch"
              aria-checked={showInactive}
              onClick={() => setShowInactive(!showInactive)}
              className="flex items-center gap-1.5 text-xs text-slate-400 font-semibold cursor-pointer"
            >
              <span>Mostrar vencidas y desactivadas{!showInactive && ocultas > 0 ? ` (${ocultas} ocultas)` : ''}</span>
              {showInactive ? (
                <ToggleRight className="w-8 h-8 text-orange-500" />
              ) : (
                <ToggleLeft className="w-8 h-8 text-slate-500" />
              )}
            </button>
          </div>

          {/* Celular */}
          <div className="md:hidden divide-y divide-slate-800/60 rounded-2xl border border-slate-800 overflow-hidden">
            {filteredOffers.map((of) => {
              const linkedProduct = productos.find(p => p.id === of.idProducto);
              const usable = estadoOferta(of, hoy) === 'Vigente';
              return (
                <div key={of.id} className={`p-4 space-y-3 text-xs ${!usable ? 'bg-slate-950/40' : ''} ${editing?.id === of.id ? 'ring-2 ring-orange-400 ring-inset' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-white text-sm">{of.nombre}</div>
                      <div className="text-[10px] text-slate-400 font-medium italic mt-0.5">{of.descripcion}</div>
                      {linkedProduct && (
                        <span className="text-[9px] bg-indigo-500/10 text-indigo-700 border border-indigo-500/20 px-2 py-0.5 rounded font-mono font-bold mt-1 inline-block">
                          Exclusivo: {linkedProduct.nombre}
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-black text-rose-600 text-sm flex-shrink-0">{of.porcentajeDescuento}%</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 font-mono">
                    <span>{of.fechaInicio === of.fechaFin ? `Solo el ${of.fechaInicio}` : `${of.fechaInicio} al ${of.fechaFin}`}</span>
                    {estadoBadge(of)}
                  </div>
                  {acciones(of)}
                </div>
              );
            })}
            {filteredOffers.length === 0 && (
              <div className="py-8 text-center text-slate-500 italic text-xs">No hay ofertas registradas con este filtro.</div>
            )}
          </div>

          {/* Escritorio */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950/40 text-[10px] font-bold uppercase tracking-widest border-b border-slate-800">
                  <th className="py-3.5 px-4 text-slate-400">Oferta</th>
                  <th className="py-3.5 px-4 text-slate-400">Descuento</th>
                  <th className="py-3.5 px-4 text-slate-400">Vigencia</th>
                  <th className="py-3.5 px-4 text-center text-slate-400">Estado</th>
                  {canManage && <th className="py-3.5 px-4 text-right text-slate-400">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {filteredOffers.map((of) => {
                  const linkedProduct = productos.find(p => p.id === of.idProducto);
                  const usable = estadoOferta(of, hoy) === 'Vigente';
                  return (
                    <tr key={of.id} className={`hover:bg-slate-800/30 transition-colors ${!usable ? 'bg-slate-950/40' : ''} ${editing?.id === of.id ? 'outline outline-2 outline-orange-400 -outline-offset-2' : ''}`}>
                      <td className="py-4 px-4">
                        <div className="font-extrabold text-white text-sm">{of.nombre}</div>
                        <div className="text-[10px] text-slate-400 font-medium italic mt-0.5">{of.descripcion}</div>
                        {linkedProduct && (
                          <span className="text-[9px] bg-indigo-500/10 text-indigo-700 border border-indigo-500/20 px-2 py-0.5 rounded font-mono font-bold mt-1 inline-block">
                            Exclusivo: {linkedProduct.nombre}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 font-mono font-black text-rose-600 text-sm">{of.porcentajeDescuento}%</td>
                      <td className="py-4 px-4 font-mono text-slate-300 text-[11px] whitespace-nowrap">
                        {of.fechaInicio === of.fechaFin ? `Solo el ${of.fechaInicio}` : `${of.fechaInicio} al ${of.fechaFin}`}
                      </td>
                      <td className="py-4 px-4 text-center">{estadoBadge(of)}</td>
                      {canManage && <td className="py-4 px-4 text-right">{acciones(of)}</td>}
                    </tr>
                  );
                })}
                {filteredOffers.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="py-8 text-center text-slate-500 italic text-xs">No hay ofertas registradas con este filtro.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="text-[10px] text-slate-500 font-medium">
            Solo las ofertas <span className="font-bold text-emerald-700">Vigentes</span> aparecen en Facturación. Una oferta <span className="font-bold text-amber-700">Vencida</span> se puede editar para extender sus fechas.
          </p>
        </div>

      </div>
    </div>
  );
}
