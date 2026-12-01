import React, { useEffect, useState } from 'react';
import { Producto, Vehiculo, Factura, TurnoCaja, ReporteTrabajador, Cliente, Usuario } from '../types';
import { ReportesPersonal } from './ReportesPersonal';
import { 
  DollarSign, 
  Package, 
  Warehouse, 
  Car, 
  TrendingUp, 
  AlertTriangle, 
  RotateCw, 
  PieChart as PieIcon, 
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText
} from 'lucide-react';
import { lastMonths, todayLocal } from '../utils/dates';
import { ModoPeriodo, addDays, desplazar, periodoDe, rangoPersonalizado, tramoDe, tramos } from '../utils/periods';
import { api } from '../api';
import { notifyError } from '../utils/formatters';

interface DashboardProps {
  productos: Producto[];
  vehiculos: Vehiculo[];
  facturas: Factura[];
  activeTurno: TurnoCaja | null;
  reportes: ReporteTrabajador[];
  empleados: Usuario[];
  clientes: Cliente[];
  canManageReports: boolean;
  onSetView: (view: any) => void;
  onDeleteReporte: (id: string) => Promise<boolean>;
}

export function Dashboard({
  productos,
  vehiculos,
  facturas,
  activeTurno,
  reportes,
  empleados,
  clientes,
  canManageReports,
  onSetView,
  onDeleteReporte
}: DashboardProps) {

  // Período a observar: día, semana, mes, año o un rango libre.
  const hoy = todayLocal();
  const [modo, setModo] = useState<ModoPeriodo>('mes');
  const [referencia, setReferencia] = useState(hoy);
  const [rangoDesde, setRangoDesde] = useState(hoy.slice(0, 8) + '01');
  const [rangoHasta, setRangoHasta] = useState(hoy);
  const periodo = modo === 'rango' ? rangoPersonalizado(rangoDesde, rangoHasta) : periodoDe(modo, referencia);
  const selectedMonthLabel = periodo.label;
  const [isRefreshing, setIsRefreshing] = useState(false);

  // App carga las facturas de los últimos 12 meses; si el período es más antiguo se piden al servidor.
  const cargadasDesde = `${lastMonths(12)[11].key}-01`;
  const [facturasAntiguas, setFacturasAntiguas] = useState<{ key: string; data: Factura[] } | null>(null);
  const claveAntigua = periodo.from < cargadasDesde ? `${periodo.from}|${periodo.to}` : null;
  useEffect(() => {
    if (!claveAntigua || facturasAntiguas?.key === claveAntigua) return;
    let cancelado = false;
    api.invoices(periodo.from, periodo.to)
      .then(data => { if (!cancelado) setFacturasAntiguas({ key: claveAntigua, data }); })
      .catch(error => { if (!cancelado) notifyError(error); });
    return () => { cancelado = true; };
  }, [claveAntigua]);
  const cargandoPeriodo = Boolean(claveAntigua) && facturasAntiguas?.key !== claveAntigua;
  const fuenteFacturas = claveAntigua ? (facturasAntiguas?.key === claveAntigua ? facturasAntiguas.data : []) : facturas;
  const [section, setSection] = useState<'estadisticas' | 'reportes'>('estadisticas');

  const handleRefresh = () => {
    setIsRefreshing(true);
    if (claveAntigua) setFacturasAntiguas(null);
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const activeInvoices = facturas.filter(f => f.estado === 'Activa');

  // 1. Indicadores calculados con los datos reales
  const totalStockItems = productos.reduce((acc, p) => p.tipo === 'Producto' ? acc + p.stock : acc, 0);
  const lowStockItems = productos.filter(p => p.tipo === 'Producto' && p.stock <= p.stockMinimo);
  const activeVehiculos = vehiculos.filter(v => v.estado !== 'Entregado').length;

  const todayStr = todayLocal();
  const todayInvoices = activeInvoices.filter(f => f.fecha === todayStr);
  const salesToday = todayInvoices.reduce((acc, f) => acc + f.total, 0);

  const currentCash = activeTurno ? activeTurno.efectivo : 0;

  // Proporción del descuento de cada factura aplicada a sus líneas, para repartir ventas netas por tipo.
  const netLines = (f: Factura) => {
    const gross = f.items.reduce((acc, it) => acc + it.precioUnitario * it.cantidad, 0);
    const factor = gross > 0 ? f.total / gross : 0;
    return f.items.map(it => ({ ...it, neto: it.precioUnitario * it.cantidad * factor }));
  };

  // Ventas del período agrupadas por hora, día, semana o mes según su duración.
  const monthInvoices = fuenteFacturas.filter(f => f.estado === 'Activa' && f.fecha >= periodo.from && f.fecha <= periodo.to);
  const listaTramos = tramos(modo, periodo);
  const porTramo = listaTramos.map(() => ({ productos: 0, servicios: 0 }));
  monthInvoices.forEach(f => {
    const idx = tramoDe(listaTramos, f.fecha, f.emitidaEn ? new Date(f.emitidaEn).getHours() : undefined);
    if (idx < 0) return;
    netLines(f).forEach(it => { porTramo[idx][it.tipo === 'Producto' ? 'productos' : 'servicios'] += it.neto; });
  });
  const t0 = listaTramos[0];
  const unidadTramo = !t0 ? 'día' : t0.hour !== undefined ? 'hora' : t0.from === t0.to ? 'día' : addDays(t0.from, 7) <= t0.to ? 'mes' : 'semana';
  const datasetWeekly = listaTramos.map((t, i) => ({ name: t.label, productos: Math.round(porTramo[i].productos), servicios: Math.round(porTramo[i].servicios) }));

  // Resumen del período
  const ventasPeriodo = monthInvoices.reduce((acc, f) => acc + f.total, 0);
  const descuentosPeriodo = monthInvoices.reduce((acc, f) => acc + f.descuento, 0);
  const anuladasPeriodo = fuenteFacturas.filter(f => f.estado === 'Anulada' && f.fecha >= periodo.from && f.fecha <= periodo.to).length;
  const ticketPromedio = monthInvoices.length ? ventasPeriodo / monthInvoices.length : 0;
  const maxWeekly = Math.max(1, ...datasetWeekly.flatMap(w => [w.productos, w.servicios]));

  // Distribución productos vs servicios en el mes seleccionado.
  const monthLines = monthInvoices.flatMap(netLines);
  const totalProductsSold = monthLines.filter(it => it.tipo === 'Producto').reduce((acc, it) => acc + it.neto, 0);
  const totalServicesSold = monthLines.filter(it => it.tipo === 'Servicio').reduce((acc, it) => acc + it.neto, 0);
  const totalRevenue = totalProductsSold + totalServicesSold;
  const prodPct = totalRevenue > 0 ? Math.round((totalProductsSold / totalRevenue) * 100) : 0;
  const servPct = totalRevenue > 0 ? 100 - prodPct : 0;

  // Más vendidos del mes seleccionado (unidades reales facturadas).
  const unitsByProduct = new Map<string, number>();
  monthInvoices.flatMap(f => f.items).filter(it => it.tipo === 'Producto').forEach(it => unitsByProduct.set(it.productoId, (unitsByProduct.get(it.productoId) ?? 0) + it.cantidad));
  const sortedBestSellers = [...unitsByProduct.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, unidades]) => {
      const prod = productos.find(p => p.id === id);
      const item = monthInvoices.flatMap(f => f.items).find(it => it.productoId === id);
      return { id, nombre: prod?.nombre ?? item?.nombre ?? 'Producto', sku: prod?.sku ?? '', unidades };
    });

  return (
    <div className="space-y-6 relative z-10">

      {/* Gerencia alterna entre estadísticas del negocio y el apartado de reportes por persona */}
      {canManageReports && (
        <div className="flex bg-slate-900/40 backdrop-blur-md border border-slate-800 rounded-2xl p-1 w-full sm:w-fit" role="tablist">
          {([['estadisticas', 'Estadísticas', BarChart3], ['reportes', 'Reportes de personal y clientes', FileText]] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={section === id}
              onClick={() => setSection(id)}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${section === id ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-100'}`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      )}

      {canManageReports && section === 'reportes' ? (
        <ReportesPersonal reportes={reportes} empleados={empleados} onDeleteReporte={onDeleteReporte} />
      ) : (<>

      {/* Upper Month Selector and Controls (Cambio 1: que se vean los distintos meses) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/40 backdrop-blur-md p-4 rounded-3xl border border-slate-800">
        <div>
          <h2 className="font-display font-bold text-white text-lg flex items-center gap-2">
            <Calendar className="w-5 h-5 text-violet-400 animate-pulse" />
            Panel de Control Rodríguez
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {selectedMonthLabel}{cargandoPeriodo ? ' · cargando…' : ''}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs font-bold" role="tablist" aria-label="Tipo de período">
            {([['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año'], ['rango', 'Rango']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={modo === id}
                onClick={() => setModo(id)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${modo === id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-slate-100'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {modo === 'rango' ? (
              <>
                <input type="date" aria-label="Desde" value={rangoDesde} max={rangoHasta} onChange={(e) => e.target.value && setRangoDesde(e.target.value)} className="text-xs font-semibold bg-slate-950 text-slate-200 border border-slate-800 rounded-xl py-2 px-3 outline-none" />
                <span className="text-xs text-slate-400">a</span>
                <input type="date" aria-label="Hasta" value={rangoHasta} min={rangoDesde} onChange={(e) => e.target.value && setRangoHasta(e.target.value)} className="text-xs font-semibold bg-slate-950 text-slate-200 border border-slate-800 rounded-xl py-2 px-3 outline-none" />
              </>
            ) : (
              <>
                <button type="button" aria-label="Período anterior" onClick={() => setReferencia(r => desplazar(modo, r, -1))} className="p-2 bg-slate-950 border border-slate-800 text-slate-300 hover:text-violet-400 rounded-xl cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
                <input
                  type={modo === 'mes' ? 'month' : 'date'}
                  aria-label="Fecha del período"
                  value={modo === 'mes' ? referencia.slice(0, 7) : referencia}
                  onChange={(e) => e.target.value && setReferencia(modo === 'mes' ? `${e.target.value}-01` : e.target.value)}
                  className="text-xs font-semibold bg-slate-950 text-slate-200 border border-slate-800 rounded-xl py-2 px-3 outline-none"
                />
                <button type="button" aria-label="Período siguiente" onClick={() => setReferencia(r => desplazar(modo, r, 1))} className="p-2 bg-slate-950 border border-slate-800 text-slate-300 hover:text-violet-400 rounded-xl cursor-pointer"><ChevronRight className="w-4 h-4" /></button>
                {referencia !== hoy && (
                  <button type="button" onClick={() => setReferencia(hoy)} className="text-xs font-bold text-violet-400 hover:underline cursor-pointer">Hoy</button>
                )}
              </>
            )}

          <button
            id="btn-refresh-dashboard"
            onClick={handleRefresh}
            className="p-2.5 bg-slate-950 border border-slate-800 text-slate-300 hover:bg-violet-600 hover:text-white rounded-xl transition-all cursor-pointer"
            title="Sincronizar Datos"
          >
            <RotateCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-violet-400' : ''}`} />
          </button>
          </div>
        </div>
      </div>

      {/* Resumen del período seleccionado */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          ['Ventas del período', `${ventasPeriodo.toFixed(2)}`],
          ['Facturas emitidas', String(monthInvoices.length)],
          ['Ticket promedio', `${ticketPromedio.toFixed(2)}`],
          ['Descuentos otorgados', `${descuentosPeriodo.toFixed(2)}`],
          ['Facturas anuladas', String(anuladasPeriodo)],
        ].map(([label, value]) => (
          <div key={label} className="bg-slate-900/40 border border-slate-800 rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-slate-400">{label}</p>
            <p className="text-lg font-bold font-mono text-white mt-1">{value}</p>
          </div>
        ))}
      </div>

      {/* 4 Cards Grid - Modern and Immersive Vibrant Colors! */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        
        {/* Card 1: Ventas del día */}
        <div 
          onClick={() => onSetView('facturacion')}
          className="bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border border-slate-800 hover:border-violet-500/50 transition-all cursor-pointer relative overflow-hidden group"
        >
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-[0.02] text-violet-400 group-hover:scale-110 group-hover:opacity-10 transition-all duration-300">
            <TrendingUp className="w-32 h-32" />
          </div>
          <div className="flex justify-between items-start">
            <div className="p-3 bg-violet-500/10 text-violet-400 rounded-xl group-hover:bg-violet-600 group-hover:text-white transition-colors">
              <DollarSign className="w-5 h-5 font-bold" />
            </div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
              Hoy
            </span>
          </div>
          <div className="mt-4">
            <p className="text-sm font-medium text-slate-400">Ventas del día</p>
            <p className="text-2xl font-bold font-mono text-white mt-1">
              ${salesToday.toFixed(2)}
            </p>
            <p className="text-xs text-violet-400 font-medium mt-1">
              {todayInvoices.length} factura(s) activa(s)
            </p>
          </div>
        </div>

        {/* Card 2: Inventario */}
        <div 
          onClick={() => onSetView('inventario')}
          className="bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border border-slate-800 hover:border-cyan-500/50 transition-all cursor-pointer relative overflow-hidden group"
        >
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-[0.02] text-cyan-400 group-hover:scale-110 group-hover:opacity-10 transition-all duration-300">
            <Package className="w-32 h-32" />
          </div>
          <div className="flex justify-between items-start">
            <div className="p-3 bg-cyan-500/10 text-cyan-400 rounded-xl group-hover:bg-cyan-600 group-hover:text-white transition-colors">
              <Package className="w-5 h-5" />
            </div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
              Stock
            </span>
          </div>
          <div className="mt-4">
            <p className="text-sm font-medium text-slate-400">Inventario total</p>
            <p className="text-2xl font-bold font-mono text-white mt-1">
              {totalStockItems} uds.
            </p>
            <div className="flex items-center gap-1.5 mt-1 text-xs text-red-400 font-bold bg-red-500/10 px-2 py-0.5 rounded-lg w-max border border-red-500/20">
              <AlertTriangle className="w-3.5 h-3.5 animate-bounce" />
              <span>{lowStockItems.length} en stock bajo</span>
            </div>
          </div>
        </div>

        {/* Card 3: Saldo en Caja */}
        <div 
          onClick={() => onSetView('caja')}
          className="bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border border-slate-800 hover:border-emerald-500/50 transition-all cursor-pointer relative overflow-hidden group"
        >
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-[0.02] text-emerald-400 group-hover:scale-110 group-hover:opacity-10 transition-all duration-300">
            <DollarSign className="w-32 h-32" />
          </div>
          <div className="flex justify-between items-start">
            <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <DollarSign className="w-5 h-5" />
            </div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
              Cerradura
            </span>
          </div>
          <div className="mt-4">
            <p className="text-sm font-medium text-slate-400">Saldo en caja</p>
            <p className="text-2xl font-bold font-mono text-white mt-1">
              ${currentCash.toFixed(2)}
            </p>
            <p className="text-xs text-emerald-400 font-medium mt-1">
              {activeTurno ? `Turno #${activeTurno.turnoNumero} en curso` : 'Caja cerrada'}
            </p>
          </div>
        </div>

        {/* Card 4: Vehículos taller */}
        <div 
          onClick={() => onSetView('vehiculos')}
          className="bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border border-slate-800 hover:border-fuchsia-500/50 transition-all cursor-pointer relative overflow-hidden group"
        >
          <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-[0.02] text-fuchsia-400 group-hover:scale-110 group-hover:opacity-10 transition-all duration-300">
            <Car className="w-32 h-32" />
          </div>
          <div className="flex justify-between items-start">
            <div className="p-3 bg-fuchsia-500/10 text-fuchsia-400 rounded-xl group-hover:bg-fuchsia-600 group-hover:text-white transition-colors">
              <Car className="w-5 h-5" />
            </div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
              Citas
            </span>
          </div>
          <div className="mt-4">
            <p className="text-sm font-medium text-slate-400">Vehículos en taller</p>
            <p className="text-2xl font-bold font-mono text-white mt-1">
              {activeVehiculos} activos
            </p>
            <p className="text-xs text-fuchsia-400 font-medium mt-1">
              Trabajos mecánicos en cola
            </p>
          </div>
        </div>

      </div>

      {/* Main Charts Row with gorgeous modern colors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Weekly Bar Chart Simulation (Left, 8-span) */}
        <div className="lg:col-span-8 bg-slate-900/40 backdrop-blur-md p-6 rounded-3xl border border-slate-800">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-display font-semibold text-white text-sm">
                Ventas – {selectedMonthLabel}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Ventas netas en repuestos y servicios, por {unidadTramo}.
              </p>
            </div>
            
            <div className="flex gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-slate-300">
                <span className="w-3 h-3 rounded-md bg-violet-500"></span>
                <span>Productos</span>
              </div>
              <div className="flex items-center gap-1.5 font-medium text-slate-300">
                <span className="w-3 h-3 rounded-md bg-fuchsia-500"></span>
                <span>Servicios</span>
              </div>
            </div>
          </div>

          {/* Simple Vector-based Bar Chart with neat hover behaviors & vibrant colors */}
          <div className={`h-64 flex items-end justify-between px-1 font-mono select-none ${datasetWeekly.length > 8 ? 'gap-1' : 'gap-4'}`}>
            {datasetWeekly.map((week, idx) => {
              const prodHeight = `${(week.productos / maxWeekly) * 100}%`;
              const servHeight = `${(week.servicios / maxWeekly) * 100}%`;

              return (
                <div key={week.name} className="flex-1 flex flex-col items-center h-full justify-end group">
                  <div className="relative w-full flex items-end gap-1.5 h-full max-w-[70px]">
                    {/* Products Bar */}
                    <div 
                      className="flex-1 bg-gradient-to-t from-violet-600 to-violet-400 rounded-t-lg transition-all duration-500 group-hover:brightness-110 shadow-[0_0_15px_rgba(139,92,246,0.15)]" 
                      style={{ height: prodHeight }}
                      title={`Productos: $${week.productos}`}
                    >
                      <div className="absolute -top-8 left-0 right-0 bg-slate-950 text-white rounded text-[10px] p-1 opacity-0 group-hover:opacity-100 transition-opacity text-center z-10 font-sans pointer-events-none border border-slate-800 shadow-xl">
                        P: ${week.productos}
                      </div>
                    </div>
                    {/* Services Bar */}
                    <div 
                      className="flex-1 bg-gradient-to-t from-fuchsia-600 to-fuchsia-400 rounded-t-lg transition-all duration-500 group-hover:brightness-110 shadow-[0_0_15px_rgba(217,70,239,0.15)]" 
                      style={{ height: servHeight }}
                      title={`Servicios: $${week.servicios}`}
                    >
                      <div className="absolute -top-8 left-0 right-0 bg-slate-950 text-white rounded text-[10px] p-1 opacity-0 group-hover:opacity-100 transition-opacity text-center z-10 font-sans pointer-events-none border border-slate-800 shadow-xl">
                        S: ${week.servicios}
                      </div>
                    </div>
                  </div>
                  {/* Label */}
                  <span className="text-xs text-slate-400 font-sans font-medium mt-3.5 group-hover:text-slate-700 transition-colors">
                    {week.name}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Most sold / Más vendidos Right Side (4-span) */}
        <div className="lg:col-span-4 bg-slate-900/40 backdrop-blur-md p-6 rounded-3xl border border-slate-800 flex flex-col justify-between">
          <div>
            <h3 className="font-display font-semibold text-white text-sm">
              Más vendidos
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Unidades facturadas · {selectedMonthLabel}.
            </p>
          </div>

          <div className="space-y-3.5 mt-5 flex-1">
            {sortedBestSellers.map((prod, index) => (
              <div key={prod.id} className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-950/40 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold ${
                    index === 0 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/20' : 'bg-slate-800 text-slate-300'
                  }`}>
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-200 truncate">{prod.nombre}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5 uppercase tracking-wide font-mono">{prod.sku}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-slate-950/60 text-slate-300 border border-slate-800">
                    {prod.unidades} uds.
                  </span>
                </div>
              </div>
            ))}
            {sortedBestSellers.length === 0 && (
              <p className="text-center py-6 text-slate-500 text-xs">Sin ventas de productos en este mes.</p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 mt-4 text-center">
            <button 
              onClick={() => onSetView('inventario')}
              className="text-xs font-bold text-violet-400 hover:text-violet-300 flex items-center gap-1 mx-auto transition-colors cursor-pointer"
            >
              Ver inventario completo
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>

      {/* Doughnut distribution chart + Stock alert panel & behavior reports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Doughnut chart of Products vs Services (4-span) */}
        <div className="lg:col-span-4 bg-slate-900/40 backdrop-blur-md p-6 rounded-3xl border border-slate-800 flex flex-col justify-between">
          <div>
            <h3 className="font-display font-semibold text-white text-sm">
              Ventas por tipo
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">Distribución de ingresos · {selectedMonthLabel}.</p>
          </div>

          {/* SVG Pie Chart Mockup */}
          <div className="flex justify-center items-center py-6">
            <div className="relative w-40 h-40 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 42 42">
                {/* Background Ring */}
                <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#1e293b" strokeWidth="4"></circle>
                
                {/* Services arc (8%) */}
                <circle 
                  cx="21" cy="21" r="15.915" 
                  fill="transparent" 
                  stroke="#22d3ee" 
                  strokeWidth="5" 
                  strokeDasharray={`${servPct} ${100 - servPct}`} 
                  strokeDashoffset="0"
                ></circle>

                {/* Products arc (92%) */}
                <circle 
                  cx="21" cy="21" r="15.915" 
                  fill="transparent" 
                  stroke="#8b5cf6" 
                  strokeWidth="5" 
                  strokeDasharray={`${prodPct} ${100 - prodPct}`} 
                  strokeDashoffset={servPct}
                ></circle>
              </svg>
              
              {/* Central Text */}
              <div className="absolute text-center bg-slate-950 rounded-full w-28 h-28 flex flex-col justify-center border border-slate-900 shadow-xl">
                <span className="text-2xl font-black text-white">{prodPct}%</span>
                <span className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase">Repuestos</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-center border-t border-slate-800 pt-3">
            <div>
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-violet-400">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-500"></span>
                <span>Productos</span>
              </div>
              <p className="text-xs font-mono font-bold text-slate-300 mt-1">{prodPct}%</p>
            </div>
            <div>
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-cyan-400">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400"></span>
                <span>Servicios</span>
              </div>
              <p className="text-xs font-mono font-bold text-slate-300 mt-1">{servPct}%</p>
            </div>
          </div>
        </div>

        {/* Low Stock Alert box (8-span, Page 2 format) */}
        <div className="lg:col-span-8 bg-slate-900/40 backdrop-blur-md p-6 rounded-3xl border border-slate-800 flex flex-col justify-between">
          <div>
            <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              </span>
              Alerta de inventario crítico
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Productos que han alcanzado o superado el stock mínimo sugerido de operaciones.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4 overflow-y-auto max-h-56 pr-1">
            {lowStockItems.map((prod) => (
              <div 
                key={prod.id} 
                className="flex items-center justify-between p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 hover:bg-amber-500/10 transition-colors"
                id={`alert-row-${prod.id}`}
              >
                <div className="min-w-0 pr-2">
                  <p className="text-xs font-semibold text-slate-200 truncate">{prod.nombre}</p>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                    Mínimo requerido: {prod.stockMinimo} uds.
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                    {prod.stock} uds.
                  </span>
                </div>
              </div>
            ))}
            {lowStockItems.length === 0 && (
              <div className="col-span-2 text-center py-6 text-slate-400 text-xs">
                Perfecto. No hay productos críticos en inventario.
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 mt-4 text-right">
            <button 
              onClick={() => onSetView('inventario')}
              className="text-xs font-bold text-violet-600 hover:text-white bg-slate-950 hover:bg-violet-600 border border-slate-800 hover:border-violet-500 px-4 py-2 rounded-xl transition-all cursor-pointer"
            >
              Reabastecer Stock de Producto
            </button>
          </div>
        </div>

      </div>

      </>)}

    </div>
  );
}
