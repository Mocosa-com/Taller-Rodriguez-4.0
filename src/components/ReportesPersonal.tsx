import React, { useMemo, useState } from 'react';
import { ReporteTrabajador, Usuario } from '../types';
import { lastMonths } from '../utils/dates';
import { Briefcase, Calendar, FileText, Search, Trash2, User, UserX, Users } from 'lucide-react';

interface ReportesPersonalProps {
  reportes: ReporteTrabajador[];
  empleados: Usuario[];
  onDeleteReporte: (id: string) => Promise<boolean>;
}

type Modo = 'empleados' | 'clientes';
const TODOS = 'todos';

interface Sujeto {
  id: string;
  nombre: string;
  detalle: string;
  avatarUrl?: string;
  enPeriodo: number;
  total: number;
}

// Colores por tipo de reporte (empleados y clientes). Tipos nuevos usan el estilo neutro.
const TIPO_STYLES: Record<string, string> = {
  'Comportamiento': 'bg-rose-100 text-rose-800 border-rose-200',
  'Retraso matutino': 'bg-amber-100 text-amber-800 border-amber-200',
  'Felicitación': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Mala conducta': 'bg-rose-100 text-rose-800 border-rose-200',
  'Mala paga': 'bg-amber-100 text-amber-800 border-amber-200',
  'Reclamaciones injustificadas': 'bg-orange-100 text-orange-800 border-orange-200',
  'Insolvente': 'bg-red-100 text-red-800 border-red-200',
};
const TIPO_NEUTRO = 'bg-slate-950 text-slate-300 border-slate-800';
const TIPO_LABELS: Record<string, string> = { 'Retraso matutino': 'Retraso de turno' };
const tipoLabel = (tipo: string) => TIPO_LABELS[tipo] ?? tipo;

const iniciales = (nombre: string) => nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || '?';

export function ReportesPersonal({ reportes, empleados, onDeleteReporte }: ReportesPersonalProps) {
  const meses = useMemo(() => lastMonths(12), []);
  const [modo, setModo] = useState<Modo>('empleados');
  const [periodo, setPeriodo] = useState<string>(meses[0].key);
  const [sujetoId, setSujetoId] = useState<string>(TODOS);
  const [tipoFiltro, setTipoFiltro] = useState<string>(TODOS);
  const [busqueda, setBusqueda] = useState('');

  const periodoLabel = periodo === TODOS ? 'todo el historial' : meses.find(m => m.key === periodo)?.label ?? periodo;
  const enPeriodo = (r: ReporteTrabajador) => periodo === TODOS || r.fecha.startsWith(periodo);

  // Reportes de empleados: los registra gerencia sobre un empleado. Reportes de clientes: llevan clienteId.
  const reportesEmpleados = useMemo(() => reportes.filter(r => !r.clienteId), [reportes]);
  const reportesClientes = useMemo(() => reportes.filter(r => r.clienteId), [reportes]);
  const base = modo === 'empleados' ? reportesEmpleados : reportesClientes;
  const sujetoDe = (r: ReporteTrabajador) => (modo === 'empleados' ? r.empleadoId : r.clienteId ?? '');

  const sujetos = useMemo<Sujeto[]>(() => {
    const mapa = new Map<string, Sujeto>();
    if (modo === 'empleados') {
      empleados.forEach(e => mapa.set(e.id, { id: e.id, nombre: e.nombre, detalle: e.cargo, avatarUrl: e.avatarUrl, enPeriodo: 0, total: 0 }));
    }
    base.forEach(r => {
      const id = sujetoDe(r);
      // Empleados dados de baja o clientes: se toman del propio reporte.
      if (!mapa.has(id)) mapa.set(id, { id, nombre: r.empleadoNombre || 'Sin nombre', detalle: modo === 'empleados' ? 'Empleado inactivo' : 'Cliente', enPeriodo: 0, total: 0 });
      const sujeto = mapa.get(id)!;
      sujeto.total += 1;
      if (enPeriodo(r)) sujeto.enPeriodo += 1;
    });
    return [...mapa.values()].sort((a, b) => b.enPeriodo - a.enPeriodo || b.total - a.total || a.nombre.localeCompare(b.nombre));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, empleados, modo, periodo]);

  const q = busqueda.trim().toLowerCase();
  const sujetosVisibles = q ? sujetos.filter(s => s.nombre.toLowerCase().includes(q) || s.detalle.toLowerCase().includes(q)) : sujetos;
  const sujeto = sujetos.find(s => s.id === sujetoId);

  const delSujetoEnPeriodo = base.filter(r => (sujetoId === TODOS || sujetoDe(r) === sujetoId) && enPeriodo(r));
  const conteoPorTipo = [...delSujetoEnPeriodo.reduce((acc, r) => acc.set(r.tipo, (acc.get(r.tipo) ?? 0) + 1), new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]);
  const visibles = tipoFiltro === TODOS ? delSujetoEnPeriodo : delSujetoEnPeriodo.filter(r => r.tipo === tipoFiltro);

  // Con "todo el historial" se agrupan por mes para que la lista sea fácil de recorrer.
  const grupos = useMemo(() => {
    const porMes = new Map<string, ReporteTrabajador[]>();
    visibles.forEach(r => {
      const clave = periodo === TODOS ? r.fecha.slice(0, 7) : periodo;
      porMes.set(clave, [...(porMes.get(clave) ?? []), r]);
    });
    return [...porMes.entries()];
  }, [visibles, periodo]);

  const etiquetaMes = (clave: string) => {
    const [anio, mes] = clave.split('-').map(Number);
    const nombre = new Date(anio, (mes || 1) - 1, 1).toLocaleDateString('es-SV', { month: 'long', year: 'numeric' });
    return nombre.charAt(0).toUpperCase() + nombre.slice(1);
  };

  const cambiarModo = (nuevo: Modo) => {
    setModo(nuevo);
    setSujetoId(TODOS);
    setTipoFiltro(TODOS);
    setBusqueda('');
  };

  const seleccionar = (id: string) => {
    setSujetoId(id);
    setTipoFiltro(TODOS);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('¿Archivar este reporte? Esta acción no se puede deshacer.')) await onDeleteReporte(id);
  };

  const totalModo = (m: Modo) => (m === 'empleados' ? reportesEmpleados : reportesClientes).filter(enPeriodo).length;

  return (
    <div className="space-y-5">

      {/* Encabezado: tipo de reporte y período */}
      <div className="bg-slate-900/40 backdrop-blur-md p-4 rounded-3xl border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-slate-100 text-lg flex items-center gap-2">
            <FileText className="w-5 h-5 text-violet-500" />
            Reportes de personal y clientes
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Consulte los reportes de cada persona por separado, del mes o de todo el historial.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1" role="tablist">
            {(['empleados', 'clientes'] as Modo[]).map(m => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={modo === m}
                onClick={() => cambiarModo(m)}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${modo === m ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-100'}`}
              >
                {m === 'empleados' ? <Briefcase className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
                {m === 'empleados' ? 'Empleados' : 'Clientes'}
                <span className={`text-[10px] font-mono px-1.5 rounded-full ${modo === m ? 'bg-white/20' : 'bg-slate-900 border border-slate-800'}`}>{totalModo(m)}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <select
              aria-label="Período"
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              className="w-full text-xs font-bold bg-slate-950 text-slate-200 border border-slate-800 hover:border-violet-500/50 rounded-xl py-2 pl-3 pr-8 outline-none cursor-pointer appearance-none"
            >
              {meses.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
              <option value={TODOS}>Todos los reportes</option>
            </select>
            <Calendar className="w-3.5 h-3.5 absolute top-1/2 right-3 -translate-y-1/2 pointer-events-none text-violet-500" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

        {/* Lista de personas */}
        <aside className="lg:col-span-4 bg-slate-900/40 backdrop-blur-md rounded-3xl border border-slate-800 p-4 space-y-3 h-fit">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-500 w-4 h-4" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder={modo === 'empleados' ? 'Buscar empleado o cargo...' : 'Buscar cliente...'}
              className="w-full text-xs font-semibold bg-slate-950 border border-slate-800 text-slate-100 rounded-xl py-2.5 pl-9 pr-3 outline-none focus:border-violet-500"
            />
          </div>

          <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
            <SujetoItem
              activo={sujetoId === TODOS}
              onClick={() => seleccionar(TODOS)}
              nombre={modo === 'empleados' ? 'Todos los empleados' : 'Todos los clientes'}
              detalle={`${base.length} reportes en total`}
              enPeriodo={base.filter(enPeriodo).length}
              icono={modo === 'empleados' ? <Users className="w-4 h-4" /> : <UserX className="w-4 h-4" />}
            />
            {sujetosVisibles.map(s => (
              <SujetoItem
                key={s.id}
                activo={sujetoId === s.id}
                onClick={() => seleccionar(s.id)}
                nombre={s.nombre}
                detalle={`${s.detalle} • ${s.total} en total`}
                enPeriodo={s.enPeriodo}
                avatarUrl={s.avatarUrl}
              />
            ))}
            {sujetosVisibles.length === 0 && (
              <p className="text-center text-xs text-slate-500 italic py-6">
                {modo === 'clientes' && !q ? 'Aún no hay clientes reportados.' : 'Sin coincidencias.'}
              </p>
            )}
          </div>
        </aside>

        {/* Detalle de la persona seleccionada */}
        <section className="lg:col-span-8 space-y-4">
          <div className="bg-slate-900/40 backdrop-blur-md rounded-3xl border border-slate-800 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <Avatar nombre={sujeto?.nombre ?? ''} avatarUrl={sujeto?.avatarUrl} grande icono={!sujeto ? <Users className="w-5 h-5" /> : undefined} />
              <div className="min-w-0">
                <h3 className="font-display font-bold text-slate-100 text-base truncate">
                  {sujeto ? sujeto.nombre : modo === 'empleados' ? 'Todos los empleados' : 'Todos los clientes'}
                </h3>
                <p className="text-xs text-slate-500 font-semibold">
                  {delSujetoEnPeriodo.length} {delSujetoEnPeriodo.length === 1 ? 'reporte' : 'reportes'} en {periodoLabel}
                  {sujeto && periodo !== TODOS && ` • ${sujeto.total} en total`}
                </p>
              </div>
            </div>

            {/* Resumen por tipo; cada tarjeta filtra la lista */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <TipoTile label="Todos" valor={delSujetoEnPeriodo.length} activo={tipoFiltro === TODOS} onClick={() => setTipoFiltro(TODOS)} estilo="bg-violet-100 text-violet-800 border-violet-200" />
              {conteoPorTipo.map(([tipo, valor]) => (
                <TipoTile key={tipo} label={tipoLabel(tipo)} valor={valor} activo={tipoFiltro === tipo} onClick={() => setTipoFiltro(tipoFiltro === tipo ? TODOS : tipo)} estilo={TIPO_STYLES[tipo] ?? TIPO_NEUTRO} />
              ))}
            </div>
          </div>

          <div className="bg-slate-900/40 backdrop-blur-md rounded-3xl border border-slate-800 p-5 space-y-5">
            {grupos.map(([clave, lista]) => (
              <div key={clave} className="space-y-2.5">
                {periodo === TODOS && (
                  <h4 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5" />
                    {etiquetaMes(clave)}
                    <span className="font-mono text-slate-500">({lista.length})</span>
                  </h4>
                )}
                {lista.map(rep => (
                  <article key={rep.id} className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-950 border border-slate-800">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${TIPO_STYLES[rep.tipo] ?? TIPO_NEUTRO}`}>{tipoLabel(rep.tipo)}</span>
                        {sujetoId === TODOS && <span className="text-xs font-bold text-slate-100">{rep.empleadoNombre}</span>}
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line break-words">{rep.notas || rep.resumen}</p>
                      <p className="text-[10px] text-slate-500 font-mono flex items-center gap-1 flex-wrap">
                        <Calendar className="w-3 h-3" />
                        {rep.fecha}
                        {rep.registradoPor && <><span>•</span><User className="w-3 h-3" />Registrado por {rep.registradoPor}</>}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(rep.id)}
                      className="p-1.5 bg-slate-900 text-slate-500 hover:text-rose-600 border border-slate-800 hover:border-rose-300 rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Archivar reporte"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </article>
                ))}
              </div>
            ))}

            {visibles.length === 0 && (
              <div className="text-center py-10 text-xs text-slate-500 border border-dashed border-slate-800 rounded-2xl">
                No hay reportes {tipoFiltro !== TODOS ? `de tipo "${tipoLabel(tipoFiltro)}" ` : ''}en {periodoLabel}.
                {periodo !== TODOS && (
                  <button type="button" onClick={() => setPeriodo(TODOS)} className="block mx-auto mt-2 font-bold text-violet-600 hover:underline cursor-pointer">
                    Ver todos los reportes
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Avatar({ nombre, avatarUrl, grande, icono }: { nombre: string; avatarUrl?: string; grande?: boolean; icono?: React.ReactNode }) {
  const size = grande ? 'w-12 h-12 text-sm' : 'w-9 h-9 text-[11px]';
  if (avatarUrl) return <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className={`${size} rounded-full object-cover border border-slate-800 shrink-0`} />;
  return (
    <div className={`${size} rounded-full bg-violet-100 text-violet-700 border border-violet-200 font-black flex items-center justify-center shrink-0`}>
      {icono ?? iniciales(nombre)}
    </div>
  );
}

function SujetoItem({ activo, onClick, nombre, detalle, enPeriodo, avatarUrl, icono }: { activo: boolean; onClick: () => void; nombre: string; detalle: string; enPeriodo: number; avatarUrl?: string; icono?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${activo ? 'bg-violet-50 border-violet-300' : 'bg-transparent border-transparent hover:bg-slate-950 hover:border-slate-800'}`}
    >
      <Avatar nombre={nombre} avatarUrl={avatarUrl} icono={icono} />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold text-slate-100 truncate">{nombre}</span>
        <span className="block text-[10px] text-slate-500 font-semibold truncate">{detalle}</span>
      </span>
      <span
        className={`text-[10px] font-black font-mono min-w-[1.75rem] text-center px-1.5 py-0.5 rounded-full border ${enPeriodo > 0 ? 'bg-violet-100 text-violet-800 border-violet-200' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
        title="Reportes en el período"
      >
        {enPeriodo}
      </span>
    </button>
  );
}

function TipoTile({ label, valor, activo, onClick, estilo }: { label: string; valor: number; activo: boolean; onClick: () => void; estilo: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${estilo} ${activo ? 'ring-2 ring-violet-500 ring-offset-1' : 'opacity-90 hover:opacity-100'}`}
    >
      <span className="block text-xl font-black font-mono leading-none">{valor}</span>
      <span className="block text-[10px] font-bold mt-1 truncate">{label}</span>
    </button>
  );
}
