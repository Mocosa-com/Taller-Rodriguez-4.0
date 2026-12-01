import React, { Suspense, useCallback, useEffect, useState } from 'react';
import {
  Sidebar,
  type ActiveView,
  Dashboard,
  Vehiculos,
  Caja,
  Clientes,
  Facturacion,
  Inventario,
  Offers,
  Proveedores,
  Empleados,
  PerfilEditar,
  MenuDashboard
} from './views';

import {
  Usuario,
  Vehiculo,
  Cliente,
  Producto,
  Oferta,
  Proveedor,
  Factura,
  NuevaFactura,
  NuevoReporte,
  TurnoCaja,
  ReporteTrabajador,
  RegistroSueldo,
  RegistroVacacion
} from './types';
import { type NuevoPago, api } from './api';
import { useAuthController } from './controllers/useAuthController';
import { canView, isFrontDesk, isManagement } from './utils/permissions';
import { lastMonths } from './utils/dates';
import {
  AlertTriangle,
  Loader2,
  Menu,
  RotateCw
} from 'lucide-react';

import { notifyError } from './utils/formatters';

/** Ejecuta una acción contra la API; muestra el error al usuario y devuelve si tuvo éxito. */
async function act(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (error) {
    notifyError(error);
    return false;
  }
}

const replaceById = <T extends { id: string }>(list: T[], item: T) => list.map(entry => entry.id === item.id ? item : entry);

export default function App() {
  const [currentPage, setCurrentPage] = useState<ActiveView>('home');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [dataState, setDataState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [dataError, setDataError] = useState('');

  const [empleados, setEmpleados] = useState<Usuario[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [reportes, setReportes] = useState<ReporteTrabajador[]>([]);
  const [pagosSueldos, setPagosSueldos] = useState<RegistroSueldo[]>([]);
  const [vacaciones, setVacaciones] = useState<RegistroVacacion[]>([]);
  const [turnosHistory, setTurnosHistory] = useState<TurnoCaja[]>([]);
  const [activeTurno, setActiveTurno] = useState<TurnoCaja | null>(null);

  const {
    isLogged,
    authReady,
    isSubmitting,
    currentUser,
    loginUserDui,
    loginPassword,
    loginError,
    setLoginUserDui,
    setLoginPassword,
    handleLogin,
    handleLogout,
    updateCurrentUser
  } = useAuthController();

  const frontDesk = isFrontDesk(currentUser);
  const management = isManagement(currentUser);
  // Se cargan los últimos 12 meses de facturas: suficiente para caja, reportes y comisiones sin que la carga crezca con los años.
  const invoicesFrom = `${lastMonths(12)[11].key}-01`;

  const loadData = useCallback(async () => {
    setDataState('loading');
    setDataError('');
    try {
      const [users, customers, vehicles, products, suppliers, offers] = await Promise.all([api.users(), api.customers(), api.vehicles(), api.products(), api.suppliers(), api.offers()]);
      setEmpleados(users); setClientes(customers); setVehiculos(vehicles); setProductos(products); setProveedores(suppliers); setOfertas(offers);
      if (frontDesk) {
        const [invoices, shift, shifts] = await Promise.all([api.invoices(invoicesFrom), api.activeShift(), api.shifts()]);
        setFacturas(invoices); setActiveTurno(shift); setTurnosHistory(shifts);
      }
      if (management) {
        const [reports, payments, vacations] = await Promise.all([api.reports(), api.salaryPayments(), api.vacations()]);
        setReportes(reports); setPagosSueldos(payments); setVacaciones(vacations);
      }
      setDataState('ready');
    } catch (error) {
      setDataError(error instanceof Error ? error.message : 'No se pudieron cargar los datos.');
      setDataState('error');
    }
  }, [frontDesk, management, invoicesFrom]);

  useEffect(() => {
    if (isLogged && currentUser.id) {
      void loadData();
      return;
    }
    // Al cerrar sesión no deben quedar datos del usuario anterior en memoria.
    setEmpleados([]); setClientes([]); setVehiculos([]); setProductos([]); setProveedores([]); setOfertas([]); setFacturas([]);
    setReportes([]); setPagosSueldos([]); setVacaciones([]); setTurnosHistory([]); setActiveTurno(null);
    setCurrentPage('home');
    setDataState('idle');
  }, [isLogged, currentUser.id, loadData]);

  const refreshShift = async () => {
    const [shift, shifts] = await Promise.all([api.activeShift(), api.shifts()]);
    setActiveTurno(shift); setTurnosHistory(shifts);
  };

  // A. Vehículos
  const handleAddVehiculo = (v: Omit<Vehiculo, 'id' | 'trabajosRealizados' | 'fotos'>) => act(async () => {
    const created = await api.createVehicle(v);
    setVehiculos(prev => [created, ...prev]);
  });

  const handleUpdateVehiculo = (updated: Vehiculo, intakeChanged = false) => act(async () => {
    // El mecánico solo puede actualizar estado y diagnóstico; el resto lo valida y bloquea el servidor.
    const saved = frontDesk ? await api.updateVehicle(updated, intakeChanged) : await api.updateVehicleWork(updated.id, updated.estado, updated.diagnostico);
    setVehiculos(prev => replaceById(prev, saved));
  });

  const handleDeleteVehiculo = (id: string) => act(async () => {
    await api.deleteVehicle(id);
    setVehiculos(prev => prev.filter(v => v.id !== id));
  });

  const handleChangeEstadoVehiculo = (id: string, estado: Vehiculo['estado']) => act(async () => {
    const saved = await api.updateVehicleWork(id, estado);
    setVehiculos(prev => replaceById(prev, saved));
  });

  const handleAddTrabajo = async (id: string, descripcion: string) => {
    try {
      const saved = await api.addVehicleTask(id, descripcion);
      setVehiculos(prev => replaceById(prev, saved));
      return saved;
    } catch (error) { notifyError(error); return undefined; }
  };

  const handleRemoveTrabajo = async (id: string, taskId: string) => {
    try {
      const saved = await api.removeVehicleTask(id, taskId);
      setVehiculos(prev => replaceById(prev, saved));
      return saved;
    } catch (error) { notifyError(error); return undefined; }
  };

  const handleAddClienteRapido = async (c: { nombre: string; telefono: string; dui: string; correo: string }) => {
    try {
      const created = await api.createCustomer({ ...c, frecuenciaVisita: 'Regular', direccion: '', activo: true });
      setClientes(prev => [created, ...prev]);
      return created.id;
    } catch (error) { notifyError(error); return undefined; }
  };

  // B. Clientes
  const handleAddCliente = (c: Omit<Cliente, 'id'>) => act(async () => {
    const created = await api.createCustomer(c);
    setClientes(prev => [created, ...prev]);
  });

  const handleUpdateCliente = (updated: Cliente) => act(async () => {
    const saved = await api.updateCustomer(updated);
    setClientes(prev => replaceById(prev, saved));
  });

  const handleDeleteCliente = (id: string) => act(async () => {
    await api.deleteCustomer(id);
    setClientes(prev => prev.filter(c => c.id !== id));
  });

  // C. Caja
  const handleAbrirCaja = (baseAmount: number) => act(async () => {
    setActiveTurno(await api.openShift(baseAmount));
  });

  const handleCerrarCaja = async (contado: number, notas?: string) => {
    if (!activeTurno) return undefined;
    try {
      const closed = await api.closeShift(activeTurno.id, contado, notas);
      setActiveTurno(null);
      setTurnosHistory(prev => [closed, ...prev.filter(t => t.id !== closed.id)]);
      return closed;
    } catch (error) {
      notifyError(error);
      await refreshShift().catch(() => undefined);
      return undefined;
    }
  };

  const handleAnularFactura = (id: string, motivo: string) => act(async () => {
    const saved = await api.annulInvoice(id, motivo);
    setFacturas(prev => replaceById(prev, saved));
    const [, products] = await Promise.all([refreshShift(), api.products()]);
    setProductos(products);
  });

  // D. Facturación: el servidor calcula precios, descuentos, IVA y stock en una sola transacción.
  const handleEmitirFactura = async (f: NuevaFactura) => {
    const created = await api.createInvoice(f);
    setFacturas(prev => [created, ...prev]);
    const [products] = await Promise.all([api.products(), refreshShift()]).catch(() => [null]);
    if (products) setProductos(products);
    return created;
  };

  // E. Inventario
  const handleAddProducto = (p: Omit<Producto, 'id'>) => act(async () => {
    const created = await api.createProduct(p);
    setProductos(prev => [created, ...prev]);
  });

  const handleUpdateProducto = (updated: Producto) => act(async () => {
    const saved = await api.updateProduct(updated);
    setProductos(prev => replaceById(prev, saved));
  });

  const handleDeleteProducto = (id: string) => act(async () => {
    await api.deleteProduct(id);
    setProductos(prev => prev.filter(p => p.id !== id));
  });

  const handleAdjustStock = (prodId: string, qty: number, motivo = 'Ajuste manual desde inventario') => act(async () => {
    const saved = await api.adjustStock(prodId, qty, motivo);
    setProductos(prev => replaceById(prev, saved));
  });

  // F. Ofertas
  const handleAddOferta = (o: Omit<Oferta, 'id'>) => act(async () => {
    const created = await api.createOffer(o);
    setOfertas(prev => [created, ...prev]);
  });

  const handleUpdateOferta = (o: Oferta) => act(async () => {
    const saved = await api.updateOffer(o);
    setOfertas(prev => replaceById(prev, saved));
  });

  const handleToggleOferta = (id: string) => act(async () => {
    const offer = ofertas.find(o => o.id === id);
    if (!offer) return;
    const saved = await api.setOfferActive(id, !offer.activo);
    setOfertas(prev => replaceById(prev, saved));
  });

  const handleDeleteOferta = (id: string) => act(async () => {
    await api.deleteOffer(id);
    setOfertas(prev => prev.filter(o => o.id !== id));
  });

  // G. Proveedores
  const handleAddProveedor = (p: Omit<Proveedor, 'id'>) => act(async () => {
    const created = await api.createSupplier(p);
    setProveedores(prev => [created, ...prev]);
  });

  const handleUpdateProveedor = (updated: Proveedor) => act(async () => {
    const saved = await api.updateSupplier(updated);
    setProveedores(prev => replaceById(prev, saved));
    setProductos(prev => prev.map(p => p.proveedorId === saved.id ? { ...p, proveedor: saved.nombre } : p));
  });

  const handleDeleteProveedor = (id: string) => act(async () => {
    await api.deleteSupplier(id);
    setProveedores(prev => prev.filter(p => p.id !== id));
  });

  // H. Empleados
  const handleAddUsuario = (user: Usuario, password: string) => act(async () => {
    const created = await api.createUser(user, password);
    setEmpleados(prev => [created, ...prev]);
  });

  const handleUpdateUsuario = (user: Usuario, password?: string) => act(async () => {
    const saved = await api.updateUser(user, password);
    setEmpleados(prev => replaceById(prev, saved));
    if (saved.id === currentUser.id) updateCurrentUser(saved);
  });

  const handleDeleteUsuario = async (id: string) => {
    if (id === currentUser.id) {
      alert('No puede eliminar a su propio usuario activo en sesión.');
      return false;
    }
    return act(async () => {
      await api.deactivateUser(id);
      setEmpleados(prev => prev.filter(e => e.id !== id));
      setVehiculos(await api.vehicles());
    });
  };

  // I. Reportes, nómina y vacaciones
  const handleAddReporte = (rep: NuevoReporte) => act(async () => {
    const created = await api.createReport(rep);
    if (management) setReportes(prev => [created, ...prev]);
  });

  const handleDeleteReporte = (id: string) => act(async () => {
    await api.deleteReport(id);
    setReportes(prev => prev.filter(r => r.id !== id));
  });

  const handleRegistrarPago = (pago: NuevoPago) => act(async () => {
    const created = await api.createSalaryPayment(pago);
    setPagosSueldos(prev => [created, ...prev]);
  });

  const handleEditarPago = (id: string, pago: Omit<NuevoPago, 'empleadoId'>) => act(async () => {
    const saved = await api.updateSalaryPayment(id, pago);
    setPagosSueldos(prev => replaceById(prev, saved));
  });

  const handleAnularPago = (id: string, motivo: string) => act(async () => {
    const saved = await api.annulSalaryPayment(id, motivo);
    setPagosSueldos(prev => replaceById(prev, saved));
  });

  const handleAddVacacion = (vac: Omit<RegistroVacacion, 'id' | 'empleadoNombre' | 'totalDias'>) => act(async () => {
    const created = await api.createVacation(vac);
    setVacaciones(prev => [created, ...prev]);
  });

  const handleUpdateVacacionEstado = (id: string, estado: RegistroVacacion['estado']) => act(async () => {
    const saved = await api.setVacationStatus(id, estado);
    setVacaciones(prev => replaceById(prev, saved));
  });

  const handleDeleteVacacion = (id: string) => act(async () => {
    await api.deleteVacation(id);
    setVacaciones(prev => prev.filter(v => v.id !== id));
  });

  // J. Perfil propio
  const handleUpdatePerfil = (data: { nombre: string; telefono: string; correo?: string; avatarUrl?: string }) => act(async () => {
    const saved = await api.updateProfile(data);
    updateCurrentUser(saved);
    setEmpleados(prev => prev.some(e => e.id === saved.id) ? replaceById(prev, saved) : prev);
  });

  const handleChangePassword = (actual: string, nueva: string) => act(() => api.changePassword(actual, nueva));

  const goTo = (view: ActiveView) => setCurrentPage(canView(currentUser, view) ? view : 'home');

  const renderMainContent = () => {
    if (!canView(currentUser, currentPage)) return null;
    switch (currentPage) {
      case 'home':
        return (
          <MenuDashboard
            onSetView={goTo}
            canView={(view) => canView(currentUser, view)}
            activeVehiculosCount={vehiculos.filter(v => v.estado !== 'Entregado').length}
            lowStockCount={productos.filter(p => p.tipo === 'Producto' && p.stock <= p.stockMinimo).length}
            activeTurnoState={!!activeTurno}
          />
        );
      case 'reportes':
        return (
          <Dashboard
            vehiculos={vehiculos}
            productos={productos}
            facturas={facturas}
            reportes={reportes}
            empleados={empleados}
            activeTurno={activeTurno}
            clientes={clientes}
            canManageReports={management}
            onSetView={goTo}
            onDeleteReporte={handleDeleteReporte}
          />
        );
      case 'vehiculos':
        return (
          <Vehiculos
            vehiculos={vehiculos}
            clientes={clientes}
            empleados={empleados}
            currentUser={currentUser}
            onAddVehiculo={handleAddVehiculo}
            onUpdateVehiculo={handleUpdateVehiculo}
            onDeleteVehiculo={handleDeleteVehiculo}
            onChangeEstado={handleChangeEstadoVehiculo}
            onAddTrabajo={handleAddTrabajo}
            onRemoveTrabajo={handleRemoveTrabajo}
            onAddClienteRapido={handleAddClienteRapido}
            onVehiculoActualizado={(v) => setVehiculos(prev => replaceById(prev, v))}
          />
        );
      case 'caja':
        return (
          <Caja
            activeTurno={activeTurno}
            facturas={facturas}
            currentUser={currentUser}
            historialTurnos={turnosHistory}
            onSetView={goTo}
            onAbrirCaja={handleAbrirCaja}
            onCerrarCaja={handleCerrarCaja}
            onAnularFactura={handleAnularFactura}
          />
        );
      case 'clientes':
        return (
          <Clientes
            clientes={clientes}
            vehiculos={vehiculos}
            empleados={empleados}
            currentUser={currentUser}
            onAddCliente={handleAddCliente}
            onUpdateCliente={handleUpdateCliente}
            onDeleteCliente={handleDeleteCliente}
            onAddReporteCliente={handleAddReporte}
          />
        );
      case 'facturacion':
        return (
          <Facturacion
            clientes={clientes}
            vehiculos={vehiculos}
            productos={productos}
            ofertas={ofertas}
            activeTurno={activeTurno}
            cashierName={currentUser.nombre}
            maxDescuento={currentUser.maxDescuento ?? (management ? 100 : 0)}
            onEmitirFactura={handleEmitirFactura}
          />
        );
      case 'inventario':
        return (
          <Inventario
            productos={productos}
            proveedores={proveedores}
            canEdit={frontDesk}
            canDelete={management}
            onAddProducto={handleAddProducto}
            onUpdateProducto={handleUpdateProducto}
            onDeleteProducto={handleDeleteProducto}
            onAdjustStock={handleAdjustStock}
          />
        );
      case 'ofertas':
        return (
          <Offers
            ofertas={ofertas}
            productos={productos}
            canManage={management}
            onAddOferta={handleAddOferta}
            onUpdateOferta={handleUpdateOferta}
            onToggleOfertaActivo={handleToggleOferta}
            onDeleteOferta={handleDeleteOferta}
          />
        );
      case 'proveedores':
        return (
          <Proveedores
            proveedores={proveedores}
            canEdit={frontDesk}
            canDelete={management}
            onAddProveedor={handleAddProveedor}
            onUpdateProveedor={handleUpdateProveedor}
            onDeleteProveedor={handleDeleteProveedor}
          />
        );
      case 'empleados':
        return (
          <Empleados
            empleados={empleados}
            vehiculos={vehiculos}
            facturas={facturas}
            currentUser={currentUser}
            reportesTrabajadores={reportes}
            pagosSueldos={pagosSueldos}
            vacaciones={vacaciones}
            onAddEmpleado={handleAddUsuario}
            onUpdateEmpleado={handleUpdateUsuario}
            onDeleteEmpleado={handleDeleteUsuario}
            onAddReporte={handleAddReporte}
            onRegistrarPago={handleRegistrarPago}
            onEditarPago={handleEditarPago}
            onAnularPago={handleAnularPago}
            onAddVacacion={handleAddVacacion}
            onUpdateVacacionEstado={handleUpdateVacacionEstado}
            onDeleteVacacion={handleDeleteVacacion}
          />
        );
      case 'perfil':
        return (
          <PerfilEditar
            currentUser={currentUser}
            onUpdateProfile={handleUpdatePerfil}
            onChangePassword={handleChangePassword}
            onLogout={handleLogout}
          />
        );
      default:
        return <div className="text-center font-bold text-slate-500 py-10">Módulo no identificado.</div>;
    }
  };

  // Mientras se verifica si hay una sesión guardada no se muestra el formulario (evita parpadeos).
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-xs gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Verificando sesión...
      </div>
    );
  }

  if (!isLogged) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 selection:bg-violet-500 selection:text-white relative overflow-hidden">

        <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-violet-600/10 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-fuchsia-650/10 rounded-full blur-3xl animate-pulse duration-5000"></div>

        <div className="w-full max-w-md bg-slate-900/60 backdrop-blur-md border border-slate-800 rounded-3xl p-7 relative z-10 shadow-2xl space-y-6">

          <div className="text-center space-y-2">
            <div className="inline-flex p-2">
              <img src="/assets/logo_taller.png" alt="Logo Taller Rodríguez" className="w-16 h-16 object-contain" />
            </div>

            <h1 className="text-2xl font-black font-display text-white tracking-tight mt-3">
              Taller Rodríguez
            </h1>
            <p className="text-xs text-slate-400 max-w-xs mx-auto">
              Ingrese con su DUI, correo o nombre de usuario y su contraseña personal.
            </p>
          </div>

          {loginError && (
            <div role="alert" className="bg-red-500/15 border border-red-500/30 text-red-400 p-3 rounded-xl text-xs flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Empleado (DUI, correo o nombre)
              </label>
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                maxLength={254}
                value={loginUserDui}
                onChange={(e) => setLoginUserDui(e.target.value)}
                placeholder="00000000-0"
                className="w-full text-xs bg-slate-950 border border-slate-800 text-white rounded-xl p-3 outline-none focus:border-violet-500 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Contraseña de Acceso
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                maxLength={128}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full text-xs bg-slate-950 border border-slate-800 text-white rounded-xl p-3 outline-none focus:border-violet-500 transition-colors font-mono"
              />
            </div>

            <button
              id="login-submit-btn"
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 text-xs font-black text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-105 rounded-xl shadow-lg shadow-violet-500/10 cursor-pointer uppercase tracking-wider disabled:opacity-60 disabled:cursor-wait"
            >
              {isSubmitting ? 'Verificando...' : 'Iniciar sesión'}
            </button>
          </form>

        </div>
      </div>
    );
  }

  return (
    <div id="app-wrapper" className="min-h-screen bg-slate-950 font-sans text-slate-100 flex selection:bg-violet-500 selection:text-white relative">
      <div className="absolute top-0 right-0 w-[500px] max-w-full h-[500px] bg-violet-600/5 blur-[120px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-0 left-0 w-[400px] max-w-full h-[400px] bg-cyan-600/4 blur-[100px] rounded-full pointer-events-none"></div>

      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden animate-in fade-in duration-200"
        />
      )}

      <Sidebar
        currentView={currentPage}
        onSetView={goTo}
        canView={(view) => canView(currentUser, view)}
        currentUser={currentUser}
        activeTurno={activeTurno}
        onLogout={handleLogout}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 font-sans relative z-10">

        <div className="md:hidden flex items-center justify-between bg-slate-900/60 backdrop-blur-md border-b border-slate-900 p-4 sticky top-0 z-30">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="p-2 text-slate-300 hover:text-white bg-slate-950 hover:bg-slate-800 rounded-xl border border-slate-800 transition-all cursor-pointer"
              title="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-black text-sm text-white uppercase tracking-wider pl-1 font-semibold">
              {currentPage === 'home' && 'Menú Principal'}
              {currentPage === 'reportes' && 'Reportes'}
              {currentPage === 'vehiculos' && 'Vehículos'}
              {currentPage === 'caja' && 'Caja'}
              {currentPage === 'clientes' && 'Clientes'}
              {currentPage === 'ofertas' && 'Ofertas'}
              {currentPage === 'facturacion' && 'Facturación'}
              {currentPage === 'inventario' && 'Inventario'}
              {currentPage === 'proveedores' && 'Proveedores'}
              {currentPage === 'empleados' && 'Empleados'}
              {currentPage === 'perfil' && 'Perfil'}
            </span>
          </div>

          <div
            onClick={() => setCurrentPage('perfil')}
            className="flex items-center gap-2 cursor-pointer bg-slate-950 p-1.5 px-3 rounded-full border border-slate-800 hover:border-violet-500 transition-colors"
          >
            <img
              src={currentUser.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150'}
              alt={currentUser.nombre}
              className="w-5 h-5 rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
            <span className="text-[10px] text-slate-300 font-extrabold max-w-[70px] truncate">{currentUser.nombre.split(' ')[0]}</span>
          </div>
        </div>

        <main className="p-4 md:p-6 lg:p-8 flex-1 space-y-6 max-w-7xl w-full mx-auto animate-in fade-in duration-300">
          {dataState === 'ready' && (
            <Suspense fallback={<div className="flex justify-center py-16 text-xs font-semibold text-slate-500">Cargando módulo…</div>}>
              {renderMainContent()}
            </Suspense>
          )}
          {(dataState === 'loading' || dataState === 'idle') && (
            <div className="flex items-center justify-center gap-2 py-24 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" /> Cargando información del taller...
            </div>
          )}
          {dataState === 'error' && (
            <div className="max-w-md mx-auto mt-16 bg-red-500/10 border border-red-500/25 rounded-2xl p-6 text-center space-y-4">
              <AlertTriangle className="w-6 h-6 text-red-400 mx-auto" />
              <p className="text-sm text-red-300 font-semibold">No se pudieron cargar los datos.</p>
              <p className="text-xs text-slate-400">{dataError}</p>
              <button onClick={() => void loadData()} className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-slate-800 hover:bg-slate-700 rounded-xl px-4 py-2 cursor-pointer">
                <RotateCw className="w-3.5 h-3.5" /> Reintentar
              </button>
            </div>
          )}
        </main>

      </div>

    </div>
  );
}
