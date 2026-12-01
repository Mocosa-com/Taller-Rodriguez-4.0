import React, { useState } from 'react';
import { Usuario, Vehiculo, ReporteTrabajador, Factura, RegistroSueldo, RegistroVacacion, NuevoReporte, TipoPeriodoPago } from '../types';
import { todayLocal } from '../utils/dates';
import { currentPeriod, periodLabel, periodTypesFor, suggestedPay } from '../utils/payroll';
import type { NuevoPago } from '../api';
import { DUI_PATTERN, EMAIL_PATTERN, PHONE_HINT, PHONE_PATTERN, clampPercent, formatDui, formatPhone } from '../utils/formatters';
import {
  Ban,
  Car,
  Briefcase,
  Search,
  Plus,
  Edit3,
  Trash2,
  AlertTriangle,
  FileText,
  CheckCircle,
  DollarSign,
  UserCheck,
  Wrench,
  Lock,
  Clock,
  Calendar,
  X,
  CreditCard,
  UserX,
  LockKeyhole,
  Image as ImageIcon
} from 'lucide-react';

interface EmpleadosProps {
  empleados: Usuario[];
  vehiculos: Vehiculo[];
  facturas: Factura[];
  currentUser: Usuario;
  reportesTrabajadores: ReporteTrabajador[];
  pagosSueldos: RegistroSueldo[];
  vacaciones: RegistroVacacion[];
  onAddEmpleado: (u: Usuario, password: string) => Promise<boolean>;
  onUpdateEmpleado: (u: Usuario, password?: string) => Promise<boolean>;
  onDeleteEmpleado: (id: string) => Promise<boolean>;
  onAddReporte: (r: NuevoReporte) => Promise<boolean>;
  onRegistrarPago: (p: NuevoPago) => Promise<boolean>;
  onEditarPago: (id: string, p: Omit<NuevoPago, 'empleadoId'>) => Promise<boolean>;
  onAnularPago: (id: string, motivo: string) => Promise<boolean>;
  onAddVacacion: (v: Omit<RegistroVacacion, 'id' | 'empleadoNombre' | 'totalDias'>) => Promise<boolean>;
  onUpdateVacacionEstado: (id: string, estado: RegistroVacacion['estado']) => Promise<boolean>;
  onDeleteVacacion: (id: string) => Promise<boolean>;
}

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
const PASSWORD_HINT = 'La contraseña debe tener entre 8 y 128 caracteres e incluir letras y números.';
const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200';

// Clases para los modales de nómina y vacaciones. El tema (index.css) remapea la escala slate:
// slate-100/200 son textos oscuros, slate-500 texto tenue y slate-800/900/950 bordes y fondos claros.
const fieldLabel = 'block text-[10px] font-bold text-slate-300 mb-1';
const fieldInput = 'w-full text-xs bg-slate-950 border border-slate-800 text-slate-100 rounded-lg p-2 outline-none focus:border-violet-500 font-semibold';
const btnSecondary = 'text-[11px] font-bold text-slate-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 px-3 py-1.5 rounded-lg transition-colors cursor-pointer';
const fieldError = 'text-[10px] text-red-600 font-semibold mt-1';

const VACATION_STYLES: Record<RegistroVacacion['estado'], { card: string; badge: string }> = {
  Pendiente: { card: 'bg-amber-50/60 border-amber-200', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  Aprobado: { card: 'bg-emerald-50/60 border-emerald-200', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  Gozado: { card: 'bg-violet-50 border-violet-200', badge: 'bg-violet-100 text-violet-800 border-violet-200' },
  Rechazado: { card: 'bg-rose-50/60 border-rose-200', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
};

const VACATION_ACTIONS: { estado: RegistroVacacion['estado']; label: string; className: string }[] = [
  { estado: 'Pendiente', label: 'Pendiente', className: 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-amber-100 hover:text-amber-800' },
  { estado: 'Aprobado', label: 'Aprobar', className: 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200' },
  { estado: 'Gozado', label: 'Marcar gozado', className: 'bg-violet-100 text-violet-800 border-violet-200 hover:bg-violet-200' },
  { estado: 'Rechazado', label: 'Rechazar', className: 'bg-rose-100 text-rose-800 border-rose-200 hover:bg-rose-200' },
];

type EmpleadoForm ={ dui: string; telefono: string; correo: string; porcentajeGanancia: number };

/** Errores de formato por campo; vacío = válido. El servidor valida las mismas reglas. */
function validateEmpleado(form: EmpleadoForm) {
  return {
    dui: DUI_PATTERN.test(form.dui) ? '' : 'El DUI debe tener 9 dígitos (00000000-0).',
    telefono: !form.telefono || PHONE_PATTERN.test(form.telefono) ? '' : PHONE_HINT,
    correo: !form.correo.trim() || EMAIL_PATTERN.test(form.correo.trim()) ? '' : 'Ingrese un correo válido (ej. nombre@dominio.com).',
    porcentajeGanancia: form.porcentajeGanancia >= 0 && form.porcentajeGanancia <= 100 ? '' : 'El porcentaje debe estar entre 0 y 100.',
  };
}

export function Empleados({
  empleados,
  vehiculos,
  facturas,
  currentUser,
  reportesTrabajadores,
  pagosSueldos,
  vacaciones,
  onAddEmpleado,
  onUpdateEmpleado,
  onDeleteEmpleado,
  onAddReporte,
  onRegistrarPago,
  onEditarPago,
  onAnularPago,
  onAddVacacion,
  onUpdateVacacionEstado,
  onDeleteVacacion
}: EmpleadosProps) {
  const [isSaving, setIsSaving] = useState(false);

  // Table filters
  const [searchQuery, setSearchQuery] = useState('');

  const [isPaying, setIsPaying] = useState(false);
  // Período estructurado: mes (YYYY-MM) y tipo (mes completo o quincena).
  const [payPeriodMonth, setPayPeriodMonth] = useState(todayLocal().slice(0, 7));
  const [payPeriodType, setPayPeriodType] = useState<TipoPeriodoPago>('MENSUAL');
  const [payDetail, setPayDetail] = useState('Sueldo base + comisiones por servicios');
  const [payAmount, setPayAmount] = useState<string>('');

  const [isVacacionesOpen, setIsVacacionesOpen] = useState(false);
  const [vacForm, setVacForm] = useState({
    fechaInicio: todayLocal(),
    fechaFin: todayLocal(),
    tipo: 'Vacación Anual Regular',
    estado: 'Pendiente' as 'Pendiente' | 'Aprobado' | 'Gozado' | 'Rechazado',
    comentarios: ''
  });

  const confirmPayment = async (emp: Usuario) => {
    const finalMonto = parseFloat(payAmount);
    if (isNaN(finalMonto) || finalMonto < 0) {
      alert("Por favor, ingrese un monto de pago válido mayor o igual a cero.");
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(payPeriodMonth)) {
      alert('Seleccione el mes del pago.');
      return;
    }
    if (isSaving) return;
    setIsSaving(true);
    const ok = await onRegistrarPago({ empleadoId: emp.id, monto: Math.round(finalMonto * 100) / 100, periodoMes: payPeriodMonth, periodoTipo: payPeriodType, detalle: payDetail.trim() });
    setIsSaving(false);
    if (!ok) return;
    setIsPaying(false);
    alert(`Se ha registrado y guardado el pago de sueldo de ${finalMonto.toFixed(2)} correspondiente a ${periodLabel(payPeriodMonth, payPeriodType)} para ${emp.nombre}.`);
  };

  // Corrección y anulación de pagos ya registrados
  const [editingPayId, setEditingPayId] = useState<string | null>(null);
  const [editPay, setEditPay] = useState({ periodoMes: '', periodoTipo: 'MENSUAL' as TipoPeriodoPago, monto: '', detalle: '' });
  const [annulPayId, setAnnulPayId] = useState<string | null>(null);
  const [annulReason, setAnnulReason] = useState('');

  const startEditPay = (pay: RegistroSueldo) => {
    setAnnulPayId(null);
    setEditingPayId(pay.id);
    setEditPay({ periodoMes: pay.periodoMes || '', periodoTipo: pay.periodoTipo, monto: pay.monto.toFixed(2), detalle: pay.detalle });
  };

  const saveEditPay = async () => {
    if (!editingPayId || isSaving) return;
    const monto = parseFloat(editPay.monto);
    if (isNaN(monto) || monto < 0) {
      alert('Ingrese un monto válido mayor o igual a cero.');
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(editPay.periodoMes)) {
      alert('Seleccione el mes del pago.');
      return;
    }
    setIsSaving(true);
    const ok = await onEditarPago(editingPayId, { periodoMes: editPay.periodoMes, periodoTipo: editPay.periodoTipo, monto: Math.round(monto * 100) / 100, detalle: editPay.detalle.trim() });
    setIsSaving(false);
    if (ok) setEditingPayId(null);
  };

  const startAnnulPay = (id: string) => {
    setEditingPayId(null);
    setAnnulPayId(id);
    setAnnulReason('');
  };

  const confirmAnnulPay = async () => {
    if (!annulPayId || isSaving) return;
    if (annulReason.trim().length < 3) {
      alert('Indique el motivo de la anulación (mínimo 3 caracteres).');
      return;
    }
    setIsSaving(true);
    const ok = await onAnularPago(annulPayId, annulReason.trim());
    setIsSaving(false);
    if (ok) setAnnulPayId(null);
  };

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);

  // Focus targets
  const [selectedEmp, setSelectedEmp] = useState<Usuario | null>(null);

  // Form entries
  const [formData, setFormData] = useState({
    nombre: '',
    dui: '',
    telefono: '',
    correo: '',
    cargo: 'Mecánico' as 'Administrador' | 'Recepcionista' | 'Mecánico' | 'Súper Usuario',
    sueldoBase: 400.00,
    frecuenciaPago: 'Mensual' as Usuario['frecuenciaPago'],
    porcentajeGanancia: 0,
    fechaContratacion: todayLocal(),
    tieneLicencia: true,
    avatarUrl: '',
    password: ''
  });

  const formErrors = validateEmpleado(formData);
  const formHasErrors = Object.values(formErrors).some(Boolean);
  // Los errores se muestran bajo cada campo solo cuando ya tiene contenido, para no alarmar al abrir el formulario.
  const showError = (field: keyof typeof formErrors) => (field === 'porcentajeGanancia' || formData[field] ? formErrors[field] : '');

  // Report Form state (Page 9: "Reporte - Marlon Chicas")
  const [reportNotes, setReportNotes] = useState('');
  const [reportType, setReportType] = useState('Incidencia');

  // Filter list
  const filteredEmpleados = empleados.filter(e => {
    const q = searchQuery.toLowerCase();
    return (
      e.nombre.toLowerCase().includes(q) ||
      e.telefono.includes(q) ||
      e.cargo.toLowerCase().includes(q) ||
      (e.correo && e.correo.toLowerCase().includes(q))
    );
  });

  const isSuperUser = currentUser.cargo === 'Súper Usuario';

  // Handlers
  const handleOpenAdd = () => {
    setFormData({
      nombre: '',
      dui: '',
      telefono: '',
      correo: '',
      cargo: 'Mecánico',
      sueldoBase: 400.00,
      frecuenciaPago: 'Mensual',
      porcentajeGanancia: 0,
      fechaContratacion: todayLocal(),
      tieneLicencia: true,
      avatarUrl: '',
      password: ''
    });
    setIsAddOpen(true);
  };

  const handleOpenEdit = (emp: Usuario) => {
    setSelectedEmp(emp);
    setFormData({
      nombre: emp.nombre,
      dui: formatDui(emp.dui),
      telefono: formatPhone(emp.telefono),
      correo: emp.correo || '',
      cargo: emp.cargo,
      sueldoBase: emp.sueldoBase,
      frecuenciaPago: emp.frecuenciaPago,
      porcentajeGanancia: emp.porcentajeGanancia || 0,
      fechaContratacion: emp.fechaContratacion,
      tieneLicencia: emp.tieneLicencia,
      avatarUrl: emp.avatarUrl || '',
      password: ''
    });
    setIsEditOpen(true);
  };

  const handleOpenReport = (emp: Usuario) => {
    setSelectedEmp(emp);
    setReportNotes('');
    setReportType('Comportamiento');
    setIsReportOpen(true);
  };

  const handleOpenStats = (emp: Usuario) => {
    setSelectedEmp(emp);
    setIsPaying(false);
    setEditingPayId(null);
    setAnnulPayId(null);
    setIsStatsOpen(true);
  };

  const handleOpenVacaciones = (emp: Usuario) => {
    setSelectedEmp(emp);
    setVacForm({
      fechaInicio: todayLocal(),
      fechaFin: todayLocal(),
      tipo: 'Vacación Anual Regular',
      estado: 'Pendiente',
      comentarios: ''
    });
    setIsVacacionesOpen(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nombre.trim() || !formData.dui.trim() || isSaving) return;
    if (formHasErrors) {
      alert(Object.values(formErrors).filter(Boolean).join('\n'));
      return;
    }

    // "El cargo ADMIN solo lo puede configurar super usuario" (también lo valida el servidor).
    if ((formData.cargo === 'Administrador' || formData.cargo === 'Súper Usuario') && !isSuperUser) {
      alert('Error de Permisos: los cargos Administrador y Súper Usuario solo los asigna un Súper Usuario.');
      return;
    }
    // La contraseña inicial es obligatoria y segura (antes era el DUI, fácil de adivinar).
    if (!PASSWORD_RULE.test(formData.password)) {
      alert(PASSWORD_HINT);
      return;
    }

    setIsSaving(true);
    const ok = await onAddEmpleado({
      id: '',
      nombre: formData.nombre.trim(),
      dui: formData.dui.trim(),
      telefono: formData.telefono.trim(),
      correo: formData.correo.trim() || undefined,
      cargo: formData.cargo,
      sueldoBase: formData.sueldoBase,
      frecuenciaPago: formData.frecuenciaPago,
      porcentajeGanancia: formData.porcentajeGanancia > 0 ? formData.porcentajeGanancia : undefined,
      fechaContratacion: formData.fechaContratacion,
      tieneLicencia: formData.tieneLicencia,
      avatarUrl: formData.avatarUrl || undefined
    }, formData.password);
    setIsSaving(false);
    if (!ok) return;

    setIsAddOpen(false);
    alert('Empleado agregado correctamente. Entréguele su contraseña inicial de forma privada.');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || isSaving) return;
    if (formHasErrors) {
      alert(Object.values(formErrors).filter(Boolean).join('\n'));
      return;
    }

    if ((formData.cargo === 'Administrador' || formData.cargo === 'Súper Usuario') && formData.cargo !== selectedEmp.cargo && !isSuperUser) {
      alert('Error de Permisos: los cargos Administrador y Súper Usuario solo los asigna un Súper Usuario.');
      return;
    }
    if (formData.password && !PASSWORD_RULE.test(formData.password)) {
      alert(PASSWORD_HINT);
      return;
    }

    setIsSaving(true);
    const ok = await onUpdateEmpleado({
      ...selectedEmp,
      nombre: formData.nombre.trim(),
      dui: formData.dui.trim(),
      telefono: formData.telefono.trim(),
      correo: formData.correo.trim() || undefined,
      cargo: formData.cargo,
      sueldoBase: formData.sueldoBase,
      frecuenciaPago: formData.frecuenciaPago,
      porcentajeGanancia: formData.porcentajeGanancia > 0 ? formData.porcentajeGanancia : undefined,
      fechaContratacion: formData.fechaContratacion,
      tieneLicencia: formData.tieneLicencia,
      avatarUrl: formData.avatarUrl || undefined
    }, isSuperUser && formData.password ? formData.password : undefined);
    setIsSaving(false);
    if (!ok) return;

    setIsEditOpen(false);
    alert('Ficha editada correctamente.');
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !reportNotes.trim() || isSaving) return;

    setIsSaving(true);
    const ok = await onAddReporte({
      empleadoId: selectedEmp.id,
      tipo: reportType,
      resumen: `Reporte de cargo: ${selectedEmp.cargo}`,
      notas: reportNotes.trim()
    });
    setIsSaving(false);
    if (!ok) return;

    setIsReportOpen(false);
    alert(`Nota guardada correctamente para ${selectedEmp.nombre}.`);
  };

  const handleAddVacacionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || isSaving) return;

    if (vacForm.fechaFin < vacForm.fechaInicio) {
      alert("Error: La fecha de fin no puede ser anterior a la fecha de inicio.");
      return;
    }

    setIsSaving(true);
    const ok = await onAddVacacion({
      empleadoId: selectedEmp.id,
      fechaInicio: vacForm.fechaInicio,
      fechaFin: vacForm.fechaFin,
      tipo: vacForm.tipo,
      estado: vacForm.estado,
      comentarios: vacForm.comentarios.trim() || 'Sin observaciones adicionales.'
    });
    setIsSaving(false);
    if (!ok) return;

    setVacForm(prev => ({
      ...prev,
      comentarios: ''
    }));
    alert(`Se ha registrado el período de vacaciones para ${selectedEmp.nombre}.`);
  };

  const handleUpdateVacacionEstado = (id: string, nuevoEstado: RegistroVacacion['estado']) => {
    void onUpdateVacacionEstado(id, nuevoEstado);
  };

  const handleDeleteVacacion = (id: string) => {
    if (window.confirm("¿Está seguro de eliminar esta vacación o permiso registrado?")) {
      void onDeleteVacacion(id);
    }
  };

  // Helper helper stats calculations
  const getEmployeeStats = (emp: Usuario) => {
    // 1. Cars currently working on
    const assignedCars = vehiculos.filter(v => v.empleadoId === emp.id && v.estado !== 'Entregado');

    // 2. Services processed on facturas where this mechanic was associated
    // Sueldo estimado del período en curso: base (mitad si es quincenal) + comisión sobre servicios del período.
    const period = isPaying ? { month: payPeriodMonth, type: payPeriodType } : currentPeriod(emp);
    const pay = suggestedPay(emp, facturas, vehiculos, period.month, period.type);
    const serviceSalesTotal = pay.serviceSales;
    const bonus = pay.commission;
    const estimatedTotalWage = pay.total;
    const periodBase = pay.base;
    const periodName = periodLabel(period.month, period.type);

    // Filter from our pagosSueldos state
    const payrollHistory = pagosSueldos.filter(pay => pay.empleadoId === emp.id);
    // Los pagos anulados se muestran en el historial pero no suman.
    const totalPaid = payrollHistory.filter(pay => !pay.anulado).reduce((acc, pay) => acc + pay.monto, 0);

    return {
      assignedCars,
      serviceSalesTotal,
      periodBase,
      periodName,
      bonus,
      estimatedTotalWage,
      payrollHistory,
      totalPaid
    };
  };

  const selectedStats = isStatsOpen && selectedEmp ? getEmployeeStats(selectedEmp) : null;
  const employeeVacations = selectedEmp ? vacaciones.filter(v => v.empleadoId === selectedEmp.id) : [];

  return (
    <div className="space-y-6 relative z-10">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/40 backdrop-blur-md p-5 rounded-3xl border border-slate-800 shadow-sm">
        <div>
          <h2 className="font-display font-medium text-white text-lg flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-orange-400 animate-pulse" />
            Nómina de Empleados del Taller
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Gestión de mecánicos, administración de comisiones de servicios, salarios base y reportes de personal técnico.
          </p>
        </div>

        <button
          id="btn-open-add-empleado"
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 text-xs font-black text-white bg-gradient-to-r from-orange-500 to-red-600 hover:brightness-105 px-4 py-3 rounded-xl shadow-lg shadow-orange-500/10 cursor-pointer uppercase tracking-wider scale-100 hover:scale-[1.02] active:scale-[0.98] transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar nuevo empleado</span>
        </button>
      </div>

      {/* Filter and Search row */}
      <div className="flex bg-slate-900/40 backdrop-blur-md p-4 rounded-3xl border border-slate-800 shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-500 w-4 h-4" />
          <input
            id="search-empleados"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar por nombre, teléfono o cargo de personal..."
            className="w-full text-xs font-semibold bg-slate-950 border border-slate-800 text-white rounded-xl py-2.5 pl-9 pr-4 outline-none focus:border-orange-500"
          />
        </div>
      </div>

      {/* Main Table list (Page 6) with high contrast colors! */}
      <div className="bg-slate-900/40 backdrop-blur-md rounded-3xl border border-slate-800 shadow-sm overflow-hidden">

        {/* Mobile card list */}
        <div className="md:hidden divide-y divide-slate-800/80">
          {filteredEmpleados.map((emp) => (
            <div key={emp.id} className="p-4 space-y-3 text-xs">
              <div className="flex items-center gap-3">
                <img
                  src={emp.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200'}
                  alt={emp.nombre}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-slate-800 flex-shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-white text-sm">{emp.nombre}</div>
                  <div className="text-[10px] text-slate-400 font-medium space-y-0.5">
                    <div>{emp.cargo} • Telf: {emp.telefono}</div>
                    {emp.correo && (
                      <div className="text-violet-400 font-mono text-[10px] lowercase flex items-center gap-1 truncate">
                        <span className="text-slate-500">@</span>{emp.correo}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="font-mono font-bold text-white text-sm">${emp.sueldoBase.toFixed(2)}</div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">{emp.dui}</div>
                </div>
              </div>

              {emp.porcentajeGanancia ? (
                <span className="bg-orange-500/10 text-orange-400 border border-orange-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold inline-block">
                  {emp.porcentajeGanancia}% de ganancia
                </span>
              ) : (
                <span className="text-slate-500 italic text-[10px]">Sin porcentaje</span>
              )}

              <div className="flex items-center justify-end gap-1.5 pt-1">
                <button
                  onClick={() => handleOpenStats(emp)}
                  className="p-2 text-emerald-600 hover:text-white bg-slate-950 hover:bg-emerald-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                  title="Visualizar Carga de Trabajo, Coche y Saldo"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleOpenVacaciones(emp)}
                  className="p-2 text-violet-600 hover:text-white bg-slate-950 hover:bg-violet-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                  title="Registrar y ver vacaciones"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleOpenEdit(emp)}
                  className="p-2 text-orange-600 hover:text-white bg-slate-950 hover:bg-orange-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                  title="Editar"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    if (window.confirm(`¿Seguro de remover al empleado ${emp.nombre}?`)) {
                      void onDeleteEmpleado(emp.id);
                    }
                  }}
                  className="p-2 text-red-600 hover:text-white bg-slate-950 hover:bg-red-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                  title="Eliminar"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleOpenReport(emp)}
                  className="p-2 text-indigo-600 hover:text-white bg-slate-950 hover:bg-indigo-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                  title="Filing Report Card (Reportar comportamiento)"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}

          {filteredEmpleados.length === 0 && (
            <div className="text-center py-10 font-medium text-slate-400 italic text-xs">
              Sin empleados encontrados en este momento.
            </div>
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-950/40 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-800">
                <th className="py-4 px-5 text-slate-400">Nombre / Teléfono</th>
                <th className="py-4 px-5 text-slate-400">DUI</th>
                <th className="py-4 px-5 text-slate-400">Porcentaje de ganancia</th>
                <th className="py-4 px-5 text-slate-400">Sueldo base</th>
                <th className="py-4 px-5 text-right text-slate-400">ACCIONES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {filteredEmpleados.map((emp) => {
                const stats = getEmployeeStats(emp);

                return (
                  <tr key={emp.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <img
                          src={emp.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200'}
                          alt={emp.nombre}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover border border-slate-800"
                        />
                        <div>
                          <div className="font-extrabold text-white text-sm">{emp.nombre}</div>
                          <div className="text-[10px] text-slate-400 font-medium space-y-0.5">
                            <div>{emp.cargo} • Telf: {emp.telefono}</div>
                            {emp.correo && (
                              <div className="text-violet-400 font-mono text-[10px] lowercase flex items-center gap-1">
                                <span className="text-slate-500">@</span>{emp.correo}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-5 font-mono text-slate-300 font-bold">
                      {emp.dui}
                    </td>
                    <td className="py-4 px-5 font-semibold text-slate-300">
                      {emp.porcentajeGanancia ? (
                        <span className="bg-orange-500/10 text-orange-400 border border-orange-500/20 px-2.5 py-1 rounded-full text-[10px] font-bold">
                          {emp.porcentajeGanancia}% de ganancia
                        </span>
                      ) : (
                        <span className="text-slate-500 italic">Sin porcentaje</span>
                      )}
                    </td>
                    <td className="py-4 px-5 font-mono font-bold text-white text-sm">
                      ${emp.sueldoBase.toFixed(2)}
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">

                        {/* Page 6 requested detail button: "Visualizar carros trabajando y estimación" */}
                        <button
                          onClick={() => handleOpenStats(emp)}
                          className="p-2 text-emerald-600 hover:text-white bg-slate-950 hover:bg-emerald-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                          title="Visualizar Carga de Trabajo, Coche y Saldo"
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleOpenVacaciones(emp)}
                          className="p-2 text-violet-600 hover:text-white bg-slate-950 hover:bg-violet-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                          title="Registrar y ver vacaciones"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleOpenEdit(emp)}
                          className="p-2 text-orange-600 hover:text-white bg-slate-950 hover:bg-orange-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                          title="Editar"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            if (window.confirm(`¿Seguro de remover al empleado ${emp.nombre}?`)) {
                              void onDeleteEmpleado(emp.id);
                            }
                          }}
                          className="p-2 text-red-600 hover:text-white bg-slate-950 hover:bg-red-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleOpenReport(emp)}
                          className="p-2 text-indigo-600 hover:text-white bg-slate-950 hover:bg-indigo-600 border border-slate-800 rounded-xl transition-all cursor-pointer"
                          title="Filing Report Card (Reportar comportamiento)"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </button>

                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>


      {/* Modal 1: Agregar Empleado (Page 7) */}
      {isAddOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in duration-200 text-slate-200">

            <div className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white p-5 flex justify-between items-center">
              <div>
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <UserCheck className="w-5 h-5 animate-pulse" />
                  Agregar Empleado
                </h3>
                <p className="text-[11px] opacity-90 mt-0.5">Asignación de cargos, nómina fiscal y licencias viales.</p>
              </div>
              <button onClick={() => setIsAddOpen(false)} className="text-white hover:opacity-80 cursor-pointer">✕</button>
            </div>

            <form onSubmit={(e) => void handleAddSubmit(e)} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto font-semibold text-xs text-slate-300">

              {/* Avatar / Foto de perfil */}
              <div className="flex justify-center">
                <div className="relative inline-block group/avatar">
                  <img
                    src={formData.avatarUrl || DEFAULT_AVATAR}
                    alt="Avatar del empleado"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-full object-cover border-4 border-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => alert("Simulación: Cambiar foto de perfil")}
                    className="absolute inset-0 rounded-full bg-black/50 text-white flex items-center justify-center gap-1 text-[9px] font-black opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Editar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1.5 text-slate-300">Nombre *</label>
                  <input
                    type="text"
                    required
                    value={formData.nombre}
                    onChange={(e) => setFormData(prev => ({ ...prev, nombre: e.target.value }))}
                    placeholder="Ej. Marlon Chicas"
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-medium outline-none"
                  />
                </div>
                <div>
                  <label className="block mb-1.5 text-slate-300">DUI *</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    value={formData.dui}
                    onChange={(e) => setFormData(prev => ({ ...prev, dui: formatDui(e.target.value) }))}
                    placeholder="00000000-0"
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-mono outline-none"
                  />
                  {showError('dui') && <p className={fieldError}>{showError('dui')}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1.5 text-slate-300">Número de teléfono</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={9}
                    placeholder="7000-0000"
                    value={formData.telefono}
                    onChange={(e) => setFormData(prev => ({ ...prev, telefono: formatPhone(e.target.value) }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-mono outline-none"
                  />
                  {showError('telefono') && <p className={fieldError}>{showError('telefono')}</p>}
                </div>
                <div>
                  <label className="block mb-1.5 text-slate-300">Correo electrónico</label>
                  <input
                    type="email"
                    maxLength={254}
                    placeholder="correo@ejemplo.com"
                    value={formData.correo}
                    onChange={(e) => setFormData(prev => ({ ...prev, correo: e.target.value.replace(/\s/g, '') }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-medium outline-none"
                  />
                  {showError('correo') && <p className={fieldError}>{showError('correo')}</p>}
                </div>
              </div>

              <div>
                <label className="block mb-1.5 text-slate-300">Contraseña inicial *</label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  placeholder="Mín. 8 caracteres, letras y números"
                  value={formData.password}
                  onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-slate-800/60 pt-3">
                <div>
                  <label className="block mb-1.5 text-slate-300 font-sans">Sueldo base ($)</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    value={formData.sueldoBase}
                    onChange={(e) => setFormData(prev => ({ ...prev, sueldoBase: parseFloat(e.target.value) || 0 }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-mono font-bold"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block mb-1.5 text-slate-300">Frecuencia de pago</label>
                  <select
                    value={formData.frecuenciaPago}
                    onChange={(e) => setFormData(prev => ({ ...prev, frecuenciaPago: e.target.value as Usuario['frecuenciaPago'] }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-semibold"
                  >
                    <option value="Mensual">Mensual (un pago al mes)</option>
                    <option value="Quincenal">Quincenal (día 15 y fin de mes, mitad del sueldo en cada pago)</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1.5 text-slate-300">Porcentaje de ganancia (0-100 %)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    placeholder="Opcional"
                    value={formData.porcentajeGanancia}
                    onChange={(e) => setFormData(prev => ({ ...prev, porcentajeGanancia: clampPercent(e.target.value) }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-slate-800/60 pt-3">
                <div>
                  <label className="block mb-1.5 text-slate-300">Cargo de operación</label>
                  <select
                    value={formData.cargo}
                    onChange={(e) => setFormData(prev => ({ ...prev, cargo: e.target.value as any }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-bold [&>option]:bg-slate-950"
                  >
                    <option value="Mecánico">Mecánico</option>
                    <option value="Recepcionista">Recepcionista</option>
                    {isSuperUser && <option value="Administrador">Administrador (Solo Súper)</option>}
                    {isSuperUser && <option value="Súper Usuario">Súper Usuario (Solo Súper)</option>}
                  </select>
                </div>
                <div>
                  <label className="block mb-1.5 text-slate-300 font-sans">Fecha de contratación</label>
                  <input
                    type="date"
                    required
                    value={formData.fechaContratacion}
                    onChange={(e) => setFormData(prev => ({ ...prev, fechaContratacion: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-sans font-medium"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-slate-800/60 pt-3">
                <input
                  type="checkbox"
                  id="add-tiene-licencia"
                  checked={formData.tieneLicencia}
                  onChange={(e) => setFormData(prev => ({ ...prev, tieneLicencia: e.target.checked }))}
                  className="w-4 h-4 text-violet-500 border-slate-800 rounded focus:ring-violet-500 bg-slate-950"
                />
                <label htmlFor="add-tiene-licencia" className="text-slate-300 font-bold select-none cursor-pointer">
                  El empleado tiene licencia
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800/60">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="bg-slate-800 hover:bg-slate-800 text-slate-300 px-4 py-2.5 rounded-xl cursor-pointer font-semibold transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-105 text-white rounded-xl px-5 py-2.5 font-black shadow-md cursor-pointer uppercase tracking-wider"
                >
                  Agregar empleado
                </button>
              </div>

            </form>

          </div>
        </div>
      )}


      {/* Modal 2: Editar Empleado (Page 8) */}
      {isEditOpen && selectedEmp && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in duration-200 text-slate-200">

            <div className="bg-slate-950 text-white p-5 flex justify-between items-center border-b border-slate-800">
              <div>
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-violet-400 animate-pulse" />
                  Editar empleado – {selectedEmp.nombre}
                </h3>
              </div>
              <button onClick={() => setIsEditOpen(false)} className="text-slate-400 hover:text-violet-600 cursor-pointer">✕</button>
            </div>

            <form onSubmit={(e) => void handleEditSubmit(e)} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto font-semibold text-xs text-slate-300">

              {/* Avatar / Foto de perfil */}
              <div className="flex justify-center">
                <div className="relative inline-block group/avatar">
                  <img
                    src={formData.avatarUrl || DEFAULT_AVATAR}
                    alt="Avatar del empleado"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-full object-cover border-4 border-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => alert("Simulación: Cambiar foto de perfil")}
                    className="absolute inset-0 rounded-full bg-black/50 text-white flex items-center justify-center gap-1 text-[9px] font-black opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Editar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1 text-slate-300">Nombre</label>
                  <input
                    type="text"
                    required
                    value={formData.nombre}
                    onChange={(e) => setFormData(prev => ({ ...prev, nombre: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-semibold text-slate-100"
                  />
                </div>
                <div>
                  <label className="block mb-1 text-slate-300">DUI</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="00000000-0"
                    value={formData.dui}
                    onChange={(e) => setFormData(prev => ({ ...prev, dui: formatDui(e.target.value) }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-mono outline-none text-slate-100"
                  />
                  {showError('dui') && <p className={fieldError}>{showError('dui')}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1 text-slate-300">Número de teléfono</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={9}
                    placeholder="7000-0000"
                    value={formData.telefono}
                    onChange={(e) => setFormData(prev => ({ ...prev, telefono: formatPhone(e.target.value) }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-mono outline-none text-slate-100"
                  />
                  {showError('telefono') && <p className={fieldError}>{showError('telefono')}</p>}
                </div>
                <div>
                  <label className="block mb-1 text-slate-300">Correo electrónico</label>
                  <input
                    type="email"
                    maxLength={254}
                    placeholder="correo@ejemplo.com"
                    value={formData.correo}
                    onChange={(e) => setFormData(prev => ({ ...prev, correo: e.target.value.replace(/\s/g, '') }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none text-slate-100 font-semibold"
                  />
                  {showError('correo') && <p className={fieldError}>{showError('correo')}</p>}
                </div>
              </div>

              <div>
                {/* Page 8 constraint: No se podrá editar contraseña desde admin solo super usuario */}
                <label className="block mb-1 text-slate-300 flex items-center gap-1">
                  Contraseña
                  {!isSuperUser && <LockKeyhole className="w-3 h-3 text-red-500" aria-label="Bloqueado para Administrador" />}
                </label>
                <input
                  type="password"
                  disabled={!isSuperUser}
                  value={formData.password}
                  onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  placeholder={!isSuperUser ? "Solo un Súper Usuario puede cambiarla" : "Dejar vacío para no cambiarla"}
                  className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-mono disabled:opacity-40"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-slate-800/60 pt-3">
                <div>
                  <label className="block mb-1 text-slate-300 font-sans">Sueldo base ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.sueldoBase}
                    onChange={(e) => setFormData(prev => ({ ...prev, sueldoBase: parseFloat(e.target.value) || 0 }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-mono font-bold"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block mb-1 text-slate-300">Frecuencia de pago</label>
                  <select
                    value={formData.frecuenciaPago}
                    onChange={(e) => setFormData(prev => ({ ...prev, frecuenciaPago: e.target.value as Usuario['frecuenciaPago'] }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-semibold"
                  >
                    <option value="Mensual">Mensual (un pago al mes)</option>
                    <option value="Quincenal">Quincenal (día 15 y fin de mes, mitad del sueldo en cada pago)</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-slate-300">Porcentaje de ganancia (0-100 %)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={formData.porcentajeGanancia}
                    onChange={(e) => setFormData(prev => ({ ...prev, porcentajeGanancia: clampPercent(e.target.value) }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 outline-none font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-slate-800/60 pt-3">
                <div>
                  <label className="block mb-1 text-slate-300 font-semibold">Cargo</label>
                  <select
                    value={formData.cargo}
                    onChange={(e) => setFormData(prev => ({ ...prev, cargo: e.target.value as any }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-bold outline-none [&>option]:bg-slate-950"
                  >
                    <option value="Mecánico">Mecánico</option>
                    <option value="Recepcionista">Recepcionista</option>
                    {isSuperUser && <option value="Administrador">Administrador</option>}
                    {isSuperUser && <option value="Súper Usuario">Súper Usuario</option>}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-slate-300 font-sans">Fecha de contratación</label>
                  <input
                    type="date"
                    value={formData.fechaContratacion}
                    onChange={(e) => setFormData(prev => ({ ...prev, fechaContratacion: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl p-2.5 font-sans font-medium outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-slate-800/60 pt-3">
                <input
                  type="checkbox"
                  id="edit-tiene-licencia"
                  checked={formData.tieneLicencia}
                  onChange={(e) => setFormData(prev => ({ ...prev, tieneLicencia: e.target.checked }))}
                  className="w-4 h-4 text-violet-500 border-slate-800 rounded focus:ring-violet-500 bg-slate-950"
                />
                <label htmlFor="edit-tiene-licencia" className="text-slate-300 font-bold select-none cursor-pointer">
                  El empleado tiene licencia
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800/60">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="bg-slate-800 hover:bg-slate-800 text-slate-300 px-4 py-2.5 rounded-xl cursor-pointer font-semibold transition-all"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  className="bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-105 text-white rounded-xl px-5 py-2.5 font-black uppercase tracking-wider shadow-md cursor-pointer"
                >
                  Guardar cambios
                </button>
              </div>

            </form>

          </div>
        </div>
      )}


      {/* Modal 3: Reporte - Marlon Chicas behavior uploader logs (Page 9) */}
      {isReportOpen && selectedEmp && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in duration-200 text-slate-200">

            <div className="bg-gradient-to-r from-red-600 to-rose-600 text-white p-5 flex justify-between items-center bg-red-600">
              <div className="flex items-center gap-2">
                <UserX className="w-5 h-5 animate-bounce text-white" />
                <h3 className="font-display font-bold text-base">
                  Reporte – {selectedEmp.nombre}
                </h3>
              </div>
              <button onClick={() => setIsReportOpen(false)} className="text-white hover:opacity-80 cursor-pointer">✕</button>
            </div>

            <form onSubmit={(e) => void handleReportSubmit(e)} className="p-6 space-y-4">

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs text-slate-300 space-y-1">
                <p><span className="font-bold text-slate-500">Nombre:</span> <span className="text-white font-semibold">{selectedEmp.nombre}</span></p>
                <p><span className="font-bold text-slate-500">Teléfono:</span> <span className="text-white font-mono">{selectedEmp.telefono}</span></p>
                <p><span className="font-bold text-slate-500">Cargo:</span> <span className="text-white font-semibold">{selectedEmp.cargo}</span></p>
                <p><span className="font-bold text-slate-500">Base:</span> <span className="text-white font-mono">${selectedEmp.sueldoBase}</span></p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Tipo de Reporte</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="w-full text-xs bg-slate-950 border border-slate-800 rounded-xl p-2.5 outline-none font-bold text-white [&>option]:bg-slate-950"
                >
                  <option value="Comportamiento">Comportamiento / Indisciplinado</option>
                  <option value="Retraso matutino">Retraso de Turno</option>
                  <option value="Felicitación">Felicitación de cliente</option>
                  <option value="Otro">Otro reporte</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Notas del reporte</label>
                <textarea
                  required
                  rows={4}
                  value={reportNotes}
                  onChange={(e) => setReportNotes(e.target.value)}
                  placeholder="Escribe observaciones, motivo del reporte..."
                  className="w-full text-xs bg-slate-950 border border-slate-800 rounded-xl p-3 outline-none text-white focus:border-red-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800/65">
                <button
                  type="button"
                  onClick={() => setIsReportOpen(false)}
                  className="bg-slate-800 hover:bg-slate-800 text-slate-300 text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="text-xs font-black text-white bg-red-600 hover:bg-red-500 rounded-xl px-5 py-2.5 shadow-md cursor-pointer uppercase tracking-wider transition-all"
                >
                  Guardar reporte
                </button>
              </div>

            </form>

          </div>
        </div>
      )}


      {/* Modal 4: Carga de trabajo, sueldo estimado e historial de pagos */}
      {isStatsOpen && selectedEmp && selectedStats && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-200">

            <div className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white p-5 flex justify-between items-center">
              <div>
                <h3 className="font-display font-bold text-base flex items-center gap-1.5">
                  <Wrench className="w-5 h-5 text-orange-400" />
                  Carga de Trabajo y Salario Estimado
                </h3>
                <p className="text-[11px] opacity-90 mt-0.5">Vehículos activos, comisiones del mes y pagos registrados.</p>
              </div>
              <button onClick={() => setIsStatsOpen(false)} className="text-white hover:opacity-80 cursor-pointer" aria-label="Cerrar">✕</button>
            </div>

            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto text-xs">

              <div className="flex gap-4 items-center">
                <img
                  src={selectedEmp.avatarUrl || DEFAULT_AVATAR}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-800"
                />
                <div>
                  <h4 className="text-sm font-bold text-slate-100">{selectedEmp.nombre}</h4>
                  <p className="text-xs text-slate-500 font-semibold">{selectedEmp.cargo}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <span className="text-[10px] bg-slate-950 text-slate-300 border border-slate-800 font-bold px-2 py-0.5 rounded">
                      Sueldo base: ${selectedEmp.sueldoBase.toFixed(2)}
                    </span>
                    {!!selectedEmp.porcentajeGanancia && (
                      <span className="text-[10px] bg-orange-50 text-orange-700 font-bold px-2 py-0.5 rounded border border-orange-200">
                        {selectedEmp.porcentajeGanancia}% de ganancia
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <section className="border-t border-slate-800 pt-4 space-y-3">
                <h5 className="font-display font-bold text-[11px] text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-slate-500" />
                  Vehículos asignados trabajando actualmente
                </h5>
                <div className="space-y-2">
                  {selectedStats.assignedCars.map(veh => (
                    <div key={veh.id} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex justify-between items-center gap-3">
                      <div>
                        <p className="font-bold text-slate-100">{veh.marca} {veh.modelo}</p>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">Placa: {veh.placa || 'En trámite'} • Ingreso: {veh.fechaIngreso}</p>
                      </div>
                      <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                        {veh.estado}
                      </span>
                    </div>
                  ))}
                  {selectedStats.assignedCars.length === 0 && (
                    <p className="text-slate-500 italic text-center py-4 bg-slate-950 rounded-xl border border-dashed border-slate-800">
                      Sin tareas o vehículos activos asignados.
                    </p>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-orange-200 bg-orange-50/60 p-4 space-y-3">
                <h5 className="font-display font-bold text-[11px] text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-orange-500" />
                  Sueldo estimado – {selectedStats.periodName}
                </h5>

                <div className="grid grid-cols-2 gap-4 font-semibold">
                  <div>
                    <span className="text-slate-500 block">Sueldo base {selectedEmp.frecuenciaPago === 'Quincenal' ? '(media quincena)' : 'mensual'}</span>
                    <span className="font-bold font-mono text-slate-100 text-sm">${selectedStats.periodBase.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">
                      Comisión {selectedEmp.porcentajeGanancia || 0}% sobre servicios (${selectedStats.serviceSalesTotal.toFixed(2)})
                    </span>
                    <span className="font-black font-mono text-emerald-700 text-sm">+${selectedStats.bonus.toFixed(2)}</span>
                  </div>
                </div>

                <div className="border-t border-dashed border-orange-200 pt-3 flex justify-between items-center">
                  <span className="font-bold text-slate-200">SUELDO LIQUIDADO ESTIMADO</span>
                  <span className="text-base font-mono font-black text-slate-100 border-b-2 border-orange-500">
                    ${selectedStats.estimatedTotalWage.toFixed(2)}
                  </span>
                </div>

                {isPaying ? (
                  <div className="bg-slate-900 border border-emerald-200 p-3 rounded-xl space-y-3 shadow-sm">
                    <div className="flex justify-between items-center pb-2 border-b border-emerald-100">
                      <h6 className="text-[10px] font-bold text-emerald-800 uppercase tracking-widest">Registrar pago de nómina</h6>
                      <span className="text-[10px] text-slate-500 font-medium">Sugerido: ${selectedStats.estimatedTotalWage.toFixed(2)}</span>
                    </div>

                    <div>
                      <label className={fieldLabel}>Monto real del pago ($) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className={`${fieldInput} font-mono font-bold`}
                        placeholder="Monto a pagar"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={fieldLabel}>Mes *</label>
                        <input
                          type="month"
                          value={payPeriodMonth}
                          onChange={(e) => {
                            setPayPeriodMonth(e.target.value);
                            if (/^\d{4}-\d{2}$/.test(e.target.value)) setPayAmount(suggestedPay(selectedEmp, facturas, vehiculos, e.target.value, payPeriodType).total.toFixed(2));
                          }}
                          className={fieldInput}
                        />
                        <label className={`${fieldLabel} mt-2`}>{selectedEmp.frecuenciaPago === 'Quincenal' ? 'Quincena *' : 'Período'}</label>
                        <select
                          value={payPeriodType}
                          disabled={selectedEmp.frecuenciaPago !== 'Quincenal'}
                          onChange={(e) => {
                            const tipo = e.target.value as TipoPeriodoPago;
                            setPayPeriodType(tipo);
                            setPayAmount(suggestedPay(selectedEmp, facturas, vehiculos, payPeriodMonth, tipo).total.toFixed(2));
                          }}
                          className={`${fieldInput} disabled:opacity-60`}
                        >
                          {periodTypesFor(selectedEmp).map(op => <option key={op.value} value={op.value}>{op.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className={fieldLabel}>Concepto o detalle</label>
                        <input
                          type="text"
                          maxLength={1000}
                          value={payDetail}
                          onChange={(e) => setPayDetail(e.target.value)}
                          className={fieldInput}
                          placeholder="Detalle..."
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 justify-end pt-1">
                      <button type="button" onClick={() => setIsPaying(false)} className={btnSecondary}>
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => void confirmPayment(selectedEmp)}
                        disabled={isSaving}
                        className="text-[11px] font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3.5 py-1.5 rounded-lg shadow-sm transition-colors cursor-pointer uppercase tracking-wider"
                      >
                        Guardar pago
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const period = currentPeriod(selectedEmp);
                      setIsPaying(true);
                      setPayPeriodMonth(period.month);
                      setPayPeriodType(period.type);
                      setPayDetail(`Sueldo base + comisiones por servicios de ${periodLabel(period.month, period.type)}`);
                      setPayAmount(selectedStats.estimatedTotalWage.toFixed(2));
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 transition-all text-white font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/15 cursor-pointer uppercase tracking-wider"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    Registrar pago de sueldo
                  </button>
                )}
              </section>

              <section className="border-t border-slate-800 pt-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h5 className="font-display font-bold text-[11px] text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-slate-500" />
                    Historial de sueldos pagados
                  </h5>
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full font-mono">
                    Total pagado: ${selectedStats.totalPaid.toFixed(2)}
                  </span>
                </div>

                <div className="space-y-2">
                  {selectedStats.payrollHistory.map((pay) => editingPayId === pay.id ? (
                    <div key={pay.id} className="p-3 rounded-xl border border-violet-300 bg-slate-900 space-y-2.5">
                      <h6 className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Editar pago</h6>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={fieldLabel}>Monto ($) *</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={editPay.monto}
                            onChange={(e) => setEditPay(prev => ({ ...prev, monto: e.target.value }))}
                            className={`${fieldInput} font-mono font-bold`}
                          />
                        </div>
                        <div>
                          <label className={fieldLabel}>Período *</label>
                          <input
                            type="month"
                            value={editPay.periodoMes}
                            onChange={(e) => setEditPay(prev => ({ ...prev, periodoMes: e.target.value }))}
                            className={fieldInput}
                          />
                          <select
                            value={editPay.periodoTipo}
                            onChange={(e) => setEditPay(prev => ({ ...prev, periodoTipo: e.target.value as TipoPeriodoPago }))}
                            className={`${fieldInput} mt-1`}
                          >
                            <option value="MENSUAL">Mes completo</option>
                            <option value="QUINCENA_1">1ra quincena</option>
                            <option value="QUINCENA_2">2da quincena</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className={fieldLabel}>Concepto o detalle</label>
                        <input
                          type="text"
                          maxLength={1000}
                          value={editPay.detalle}
                          onChange={(e) => setEditPay(prev => ({ ...prev, detalle: e.target.value }))}
                          className={fieldInput}
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setEditingPayId(null)} className={btnSecondary}>Cancelar</button>
                        <button
                          type="button"
                          onClick={() => void saveEditPay()}
                          disabled={isSaving}
                          className="text-[11px] font-black text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer uppercase tracking-wider"
                        >
                          Guardar cambios
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={pay.id} className={`p-3 rounded-xl border ${pay.anulado ? 'bg-rose-50/60 border-rose-200' : 'bg-slate-950 border-slate-800'}`}>
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className={`font-bold ${pay.anulado ? 'text-slate-500 line-through' : 'text-slate-100'}`}>{pay.mes}</p>
                            {pay.anulado && (
                              <span className="text-[9px] font-extrabold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200 px-1.5 py-0.5 rounded-full">
                                Anulado
                              </span>
                            )}
                          </div>
                          {pay.detalle && <p className="text-[11px] text-slate-300 mt-1">{pay.detalle}</p>}
                          <p className="text-[10px] text-slate-500 font-mono mt-1">
                            Pagado el {pay.fechaPago}{pay.registradoPor ? ` • por ${pay.registradoPor}` : ''}
                          </p>
                          {pay.anulado && (
                            <p className="text-[10px] text-rose-700 mt-1 font-semibold">
                              Anulado el {pay.fechaAnulacion}{pay.anuladoPor ? ` por ${pay.anuladoPor}` : ''}: {pay.motivoAnulacion}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className={`font-mono font-black text-sm ${pay.anulado ? 'text-slate-500 line-through' : 'text-slate-100'}`}>
                            ${pay.monto.toFixed(2)}
                          </span>
                          {!pay.anulado && (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => startEditPay(pay)}
                                className="p-1.5 text-slate-500 hover:text-violet-600 bg-slate-900 border border-slate-800 hover:border-violet-300 rounded-lg transition-colors cursor-pointer"
                                title="Editar pago"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startAnnulPay(pay.id)}
                                className="p-1.5 text-slate-500 hover:text-rose-600 bg-slate-900 border border-slate-800 hover:border-rose-300 rounded-lg transition-colors cursor-pointer"
                                title="Anular pago"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {annulPayId === pay.id && (
                        <div className="mt-3 pt-3 border-t border-dashed border-rose-200 space-y-2">
                          <label className={fieldLabel}>Motivo de la anulación *</label>
                          <input
                            type="text"
                            maxLength={255}
                            autoFocus
                            value={annulReason}
                            onChange={(e) => setAnnulReason(e.target.value)}
                            placeholder="Ej. Monto digitado incorrectamente"
                            className={fieldInput}
                          />
                          <p className="text-[10px] text-slate-500">
                            El pago quedará en el historial marcado como anulado y dejará de sumar al total pagado.
                          </p>
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setAnnulPayId(null)} className={btnSecondary}>Cancelar</button>
                            <button
                              type="button"
                              onClick={() => void confirmAnnulPay()}
                              disabled={isSaving}
                              className="text-[11px] font-black text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer uppercase tracking-wider"
                            >
                              Confirmar anulación
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {selectedStats.payrollHistory.length === 0 && (
                    <p className="text-slate-500 italic text-center py-4 bg-slate-950 rounded-xl border border-dashed border-slate-800">
                      Aún no hay pagos registrados para este empleado.
                    </p>
                  )}
                </div>
              </section>

            </div>

            <div className="p-4 bg-slate-950 border-t border-slate-800 text-right">
              <button
                onClick={() => setIsStatsOpen(false)}
                className="bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold px-5 py-2 cursor-pointer transition-colors"
              >
                Cerrar consulta
              </button>
            </div>

          </div>
        </div>
      )}


      {/* Modal 5: Registro de Vacaciones y Descansos */}
      {isVacacionesOpen && selectedEmp && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl w-full max-w-3xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-200">

            <div className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white p-5 flex justify-between items-center">
              <div>
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  Registro de Vacaciones y Permisos
                </h3>
                <p className="text-[11px] opacity-90 mt-0.5">
                  Control interno de días, solicitudes de descanso y licencias del personal.
                </p>
              </div>
              <button onClick={() => setIsVacacionesOpen(false)} className="text-white hover:opacity-80 cursor-pointer" aria-label="Cerrar">✕</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 max-h-[72vh] overflow-y-auto divide-y md:divide-y-0 md:divide-x divide-slate-800">

              {/* Formulario para registrar un nuevo período */}
              <div className="md:col-span-5 p-6 space-y-4">
                <div className="flex gap-3 items-center pb-3 border-b border-slate-800">
                  <img
                    src={selectedEmp.avatarUrl || DEFAULT_AVATAR}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-lg object-cover border border-slate-800"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-slate-100 leading-tight">{selectedEmp.nombre}</h4>
                    <p className="text-[10px] text-slate-500 font-bold mt-0.5">{selectedEmp.cargo}</p>
                  </div>
                </div>

                <div className="bg-violet-50 rounded-xl p-3 border border-violet-200 text-[11px]">
                  <p className="font-bold flex items-center gap-1 text-slate-100">
                    <CheckCircle className="w-3.5 h-3.5 text-violet-500" />
                    Cálculo automático de días
                  </p>
                  <p className="mt-1 text-slate-300 leading-normal font-medium">
                    El sistema calcula los días naturales comprendidos en el rango de fechas registrado.
                  </p>
                </div>

                <form onSubmit={(e) => void handleAddVacacionSubmit(e)} className="space-y-3 font-semibold text-xs">
                  <h4 className="text-[10px] font-extrabold text-slate-300 uppercase tracking-wider">
                    Registrar período
                  </h4>

                  <div>
                    <label className={fieldLabel}>Fecha de inicio *</label>
                    <input
                      type="date"
                      required
                      value={vacForm.fechaInicio}
                      onChange={(e) => setVacForm(prev => ({ ...prev, fechaInicio: e.target.value }))}
                      className={fieldInput}
                    />
                  </div>

                  <div>
                    <label className={fieldLabel}>Fecha final *</label>
                    <input
                      type="date"
                      required
                      min={vacForm.fechaInicio}
                      value={vacForm.fechaFin}
                      onChange={(e) => setVacForm(prev => ({ ...prev, fechaFin: e.target.value }))}
                      className={fieldInput}
                    />
                  </div>

                  <div>
                    <label className={fieldLabel}>Tipo de licencia *</label>
                    <select
                      value={vacForm.tipo}
                      onChange={(e) => setVacForm(prev => ({ ...prev, tipo: e.target.value }))}
                      className={fieldInput}
                    >
                      <option value="Vacación Anual Regular">Vacación Anual Regular</option>
                      <option value="Permiso con Goce de Sueldo">Permiso con Goce de Sueldo</option>
                      <option value="Permiso sin Goce de Sueldo">Permiso sin Goce de Sueldo</option>
                      <option value="Incapacidad Médica">Incapacidad Médica</option>
                      <option value="Licencia Especial (Paternidad/Matrimonio)">Licencia Especial</option>
                    </select>
                  </div>

                  <div>
                    <label className={fieldLabel}>Estado</label>
                    <select
                      value={vacForm.estado}
                      onChange={(e) => setVacForm(prev => ({ ...prev, estado: e.target.value as RegistroVacacion['estado'] }))}
                      className={fieldInput}
                    >
                      <option value="Pendiente">Pendiente de Aprobación</option>
                      <option value="Aprobado">Aprobado / Programado</option>
                      <option value="Gozado">Gozado / Culminado</option>
                      <option value="Rechazado">Rechazado / Cancelado</option>
                    </select>
                  </div>

                  <div>
                    <label className={fieldLabel}>Comentarios u observaciones</label>
                    <textarea
                      value={vacForm.comentarios}
                      onChange={(e) => setVacForm(prev => ({ ...prev, comentarios: e.target.value }))}
                      placeholder="Ej. Correspondiente al período de vacaciones anual..."
                      rows={2}
                      className={`${fieldInput} font-medium`}
                    ></textarea>
                  </div>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-full mt-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-all uppercase tracking-wider"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Guardar período de vacación
                  </button>
                </form>
              </div>

              {/* Bitácora de períodos del empleado */}
              <div className="md:col-span-7 p-6 space-y-4">
                <h4 className="text-[10px] font-extrabold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                  <span>Bitácora de días</span>
                  <span className="text-violet-700 bg-violet-100 border border-violet-200 px-2 py-0.5 rounded font-mono font-black text-[10px]">
                    Total: {employeeVacations.filter(v => v.estado !== 'Rechazado').reduce((acc, v) => acc + v.totalDias, 0)} días
                  </span>
                </h4>

                <div className="space-y-3 overflow-y-auto max-h-[48vh] pr-1.5">
                  {employeeVacations.map(vac => (
                    <div key={vac.id} className={`p-3.5 rounded-xl border flex flex-col text-xs ${VACATION_STYLES[vac.estado].card}`}>
                      <div className="flex justify-between items-start gap-3">
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`inline-block text-[9px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full border ${VACATION_STYLES[vac.estado].badge}`}>
                              {vac.estado}
                            </span>
                            <span className="font-mono text-[10px] bg-slate-900 border border-slate-800 px-1.5 rounded text-slate-100 font-bold">
                              {vac.totalDias} {vac.totalDias === 1 ? 'día' : 'días'}
                            </span>
                          </div>

                          <div className="font-bold text-slate-100 text-xs">{vac.tipo}</div>

                          <div className="text-[10px] text-slate-500 font-bold font-mono py-0.5 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Del {vac.fechaInicio} al {vac.fechaFin}</span>
                          </div>

                          <p className="text-[11px] text-slate-300 mt-1.5 bg-slate-900/80 p-2 rounded border border-slate-800 italic leading-normal font-medium">
                            &ldquo;{vac.comentarios}&rdquo;
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteVacacion(vac.id)}
                          className="p-1 text-slate-500 hover:text-red-600 transition-colors cursor-pointer shrink-0"
                          title="Eliminar este registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Cambio rápido de estado */}
                      <div className="border-t border-dashed border-slate-800 pt-2 mt-2.5 flex flex-wrap justify-end gap-1.5 text-[10px] font-bold">
                        {VACATION_ACTIONS.filter(action => action.estado !== vac.estado).map(action => (
                          <button
                            key={action.estado}
                            type="button"
                            onClick={() => handleUpdateVacacionEstado(vac.id, action.estado)}
                            className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${action.className}`}
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}

                  {employeeVacations.length === 0 && (
                    <div className="text-center py-12 bg-slate-950 rounded-2xl border border-dashed border-slate-800 text-slate-500 text-xs italic">
                      No hay vacaciones o permisos registrados para este empleado. Puede registrarlos en el formulario.
                    </div>
                  )}
                </div>
              </div>

            </div>

            <div className="p-4 bg-slate-950 border-t border-slate-800 text-right">
              <button
                onClick={() => setIsVacacionesOpen(false)}
                className="bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold px-5 py-2 cursor-pointer transition-colors"
              >
                Cerrar ventana
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
