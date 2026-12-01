import { Cliente, Factura, NuevaFactura, NuevoReporte, Oferta, Producto, Proveedor, RegistroSueldo, RegistroVacacion, ReporteTrabajador, TipoPeriodoPago, TurnoCaja, Usuario, Vehiculo } from './types';
import { toDateOnly, toLocalDate, toLocalTime } from './utils/dates';

// En producción la API vive en el mismo dominio (/api/v1); en desarrollo Vite la redirige al backend.
const API_URL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '');

// El token de acceso vive solo en memoria (no en localStorage) para que un script inyectado no pueda robarlo.
// La sesión persiste mediante una cookie HttpOnly que solo el servidor puede leer.
let accessToken: string | null = null;
let refreshInFlight: Promise<any | null> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const setSessionExpiredHandler = (handler: (() => void) | null) => { sessionExpiredHandler = handler; };

const errorMessage = (body: any, status: number) => {
  const message = Array.isArray(body?.message) ? body.message.join('. ') : body?.message;
  if (message) return String(message);
  if (status === 0) return 'No se pudo conectar con el servidor. Verifique su conexión.';
  if (status === 429) return 'Demasiados intentos. Espere un momento e intente de nuevo.';
  return 'No se pudo completar la operación.';
};

async function send(path: string, options: RequestInit = {}): Promise<{ response: Response | null; body: any }> {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(options.headers || {}) },
    });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    return { response, body };
  } catch {
    return { response: null, body: null };
  }
}

/** Renueva la sesión con la cookie; varias peticiones simultáneas comparten una sola renovación. */
function refreshSession(): Promise<any | null> {
  refreshInFlight ??= send('/auth/refresh', { method: 'POST' }).then(({ response, body }) => {
    if (!response?.ok) { accessToken = null; return null; }
    accessToken = body.accessToken;
    return body.user;
  }).finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let { response, body } = await send(path, options);
  if (response?.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) ({ response, body } = await send(path, options));
    if (response?.status === 401) { sessionExpiredHandler?.(); throw new ApiError(401, 'Su sesión expiró. Inicie sesión nuevamente.'); }
  }
  if (!response) throw new ApiError(0, errorMessage(null, 0));
  if (!response.ok) throw new ApiError(response.status, errorMessage(body, response.status));
  return body as T;
}

/** Descarga un archivo protegido (p. ej. una foto) con el token de sesión y lo devuelve como Blob. */
async function requestBlob(path: string): Promise<Blob> {
  const get = () => fetch(`${API_URL}${path}`, { credentials: 'include', headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  let response = await get();
  if (response.status === 401 && (await refreshSession())) response = await get();
  if (!response.ok) throw new ApiError(response.status, 'No se pudo cargar la imagen.');
  return response.blob();
}

export interface NuevoPago { empleadoId: string; periodoMes: string; periodoTipo: TipoPeriodoPago; monto: number; detalle: string; }

/** Si el servidor avisa que el precio de venta es menor al costo, pide confirmación y reintenta. */
async function withBelowCostConfirm<T>(send: (confirmBelowCost?: boolean) => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (error instanceof ApiError && error.status === 422 && /menor al costo/i.test(error.message) && window.confirm(`${error.message}\n\n¿Desea guardarlo de todas formas?`)) return send(true);
    throw error;
  }
}

const json = (method: string, data?: unknown): RequestInit => ({ method, body: data === undefined ? undefined : JSON.stringify(data) });
const blankToNull = (value?: string | null) => (value && value.trim() ? value.trim() : null);

// ---------- Mapeo API (inglés) <-> modelo de la interfaz (español) ----------
const roleMap: Record<string, Usuario['cargo']> = { ADMINISTRADOR: 'Administrador', RECEPCIONISTA: 'Recepcionista', MECANICO: 'Mecánico', SUPER_USUARIO: 'Súper Usuario' };
const roleToApi: Record<Usuario['cargo'], string> = { 'Administrador': 'ADMINISTRADOR', 'Recepcionista': 'RECEPCIONISTA', 'Mecánico': 'MECANICO', 'Súper Usuario': 'SUPER_USUARIO' };
const statusMap: Record<string, Vehiculo['estado']> = { EN_REVISION: 'En revisión', EN_ESPERA: 'En espera', ENTREGADO: 'Entregado' };
const statusToApi: Record<Vehiculo['estado'], string> = { 'En revisión': 'EN_REVISION', 'En espera': 'EN_ESPERA', 'Entregado': 'ENTREGADO' };
const frequencyMap: Record<string, Cliente['frecuenciaVisita']> = { FRECUENTE: 'Frecuente', REGULAR: 'Regular', MUY_POCO: 'Muy poco' };
const frequencyToApi: Record<Cliente['frecuenciaVisita'], string> = { 'Frecuente': 'FRECUENTE', 'Regular': 'REGULAR', 'Muy poco': 'MUY_POCO' };
const vacationMap: Record<string, RegistroVacacion['estado']> = { PENDIENTE: 'Pendiente', APROBADO: 'Aprobado', GOZADO: 'Gozado', RECHAZADO: 'Rechazado' };
const vacationToApi: Record<RegistroVacacion['estado'], string> = { 'Pendiente': 'PENDIENTE', 'Aprobado': 'APROBADO', 'Gozado': 'GOZADO', 'Rechazado': 'RECHAZADO' };

export function mapUser(value: any): Usuario {
  return { id: value.id, nombre: value.name, dui: value.dui ?? '', telefono: value.phone ?? '', correo: value.email || '', cargo: roleMap[value.role] || 'Recepcionista', sueldoBase: Number(value.baseSalary || 0), porcentajeGanancia: Number(value.commissionPercent || 0) || undefined, fechaContratacion: toDateOnly(value.hiredAt), tieneLicencia: Boolean(value.hasLicense), avatarUrl: value.avatarUrl || undefined, frecuenciaPago: value.payFrequency === 'QUINCENAL' ? 'Quincenal' : 'Mensual', maxDescuento: value.maxDiscountPercent == null ? undefined : Number(value.maxDiscountPercent) };
}
export function mapCustomer(value: any): Cliente {
  return { id: value.id, nombre: value.name, telefono: value.phone, dui: value.dui || '', correo: value.email || '', nit: value.nit || '', nrc: value.nrc || '', frecuenciaVisita: frequencyMap[value.visitFrequency] || 'Regular', direccion: value.address || '', activo: value.active };
}
export function mapVehicle(value: any): Vehiculo {
  return {
    id: value.id, placa: value.plate || '', marca: value.make, modelo: value.model, año: value.modelYear, estado: statusMap[value.status] || 'En revisión',
    fechaIngreso: toLocalDate(value.intakeAt), fechaSalida: toDateOnly(value.estimatedExitOn) || undefined, fechaEntrega: toLocalDate(value.deliveredAt) || undefined, diagnostico: value.diagnosis || '', clienteId: value.customerId, empleadoId: value.assignedMechanicId || undefined,
    fotoUrl: value.photoUrl || undefined, tarjetaUrlFront: value.registrationFrontUrl || undefined, tarjetaUrlBack: value.registrationBackUrl || undefined,
    trabajosRealizados: (value.workOrders || []).flatMap((order: any) => (order.tasks || []).map((task: any) => ({ id: task.id, descripcion: task.description }))),
    fotos: (value.photos || []).map((photo: any) => ({ id: photo.id, descripcion: photo.description || '', fecha: toLocalDate(photo.createdAt), subidaPor: photo.uploadedBy?.name || '', subidaPorId: photo.uploadedBy?.id || '' })),
  };
}
export function mapProduct(value: any): Producto {
  return { id: value.id, sku: value.sku, nombre: value.name, tipo: value.type === 'SERVICIO' ? 'Servicio' : 'Producto', stock: Number(value.stock || 0), compra: Number(value.purchasePrice || 0), venta: Number(value.salePrice || 0), proveedor: value.supplier?.name || '', proveedorId: value.supplierId || '', clasificacion: value.classification, stockMinimo: Number(value.minimumStock || 0), stockMaximo: Number(value.maximumStock || 0), descripcion: value.description || '' };
}
export function mapSupplier(value: any): Proveedor {
  return { id: value.id, nombre: value.name, telefono: value.phone || '', locacion: value.location || '', correo: value.email || '', tipo: value.supplierType === 'INTERNACIONAL' ? 'Internacional' : 'Nacional', pais: value.country || undefined };
}
export function mapOffer(value: any): Oferta {
  return { id: value.id, nombre: value.name, descripcion: value.description || '', porcentajeDescuento: Number(value.discountPercent), idProducto: value.productId || undefined, fechaInicio: toDateOnly(value.startsAt), fechaFin: toDateOnly(value.endsAt), activo: value.active };
}
export function mapShift(value: any): TurnoCaja {
  return { id: value.id, turnoNumero: value.shiftNumber, fecha: toLocalDate(value.openedAt), responsableId: value.responsibleId, responsableNombre: value.responsible?.name || '', base: Number(value.openingAmount || 0), efectivo: Number(value.expectedAmount || 0), cierre: value.countedAmount == null ? undefined : Number(value.countedAmount), horaInicio: toLocalTime(value.openedAt) || '', horaCierre: toLocalTime(value.closedAt), estado: value.status === 'ABIERTA' ? 'Abierta' : 'Cerrada', facturasEmitidasCount: value._count?.invoices || 0, ventasTurno: Number(value.expectedAmount || 0) - Number(value.openingAmount || 0) };
}
export function mapInvoice(value: any): Factura {
  return {
    id: value.id, codigo: value.code, clienteId: value.customerId, clienteNombre: value.customerName || value.customer?.name || '', vehiculoId: value.vehicleId || undefined, vehiculoPlaca: value.vehicle ? value.vehicle.plate || 'En trámite' : undefined, turnoId: value.shiftId,
    tipo: value.type === 'CREDITO_FISCAL' ? 'Crédito Fiscal' : 'Consumidor Final', subtotal: Number(value.subtotal || 0), baseGravable: Number(value.taxableBase || 0), impuesto: Number(value.tax || 0), total: Number(value.total || 0),
    fecha: toLocalDate(value.issuedAt), emitidaEn: value.issuedAt, emitidaPor: value.issuedBy?.name || '',
    items: (value.items || []).map((item: any) => ({ productoId: item.productId, nombre: item.description, tipo: item.itemType === 'SERVICIO' ? 'Servicio' : 'Producto', cantidad: Number(item.quantity), precioUnitario: Number(item.unitPrice) })),
    ofertaId: value.offerId || undefined, descuento: Number(value.discount || 0), estado: value.status === 'ANULADA' ? 'Anulada' : 'Activa',
  };
}
export function mapReport(value: any): ReporteTrabajador {
  return { id: value.id, empleadoId: value.employeeId, empleadoNombre: value.customer?.name || value.employee?.name || '', clienteId: value.customerId || undefined, tipo: value.type, resumen: value.summary, fecha: toLocalDate(value.createdAt), notas: value.notes, registradoPor: value.createdBy?.name || '' };
}
export function mapPayment(value: any): RegistroSueldo {
  return {
    id: value.id, empleadoId: value.employeeId, monto: Number(value.amount), mes: value.period, periodoMes: value.periodMonth || undefined, periodoTipo: value.periodType || 'MENSUAL', porcentaje: Number(value.commissionPercent || 0), fechaPago: toLocalDate(value.paidAt), detalle: value.detail || '', registradoPor: value.paidBy?.name || '',
    anulado: Boolean(value.annulledAt), motivoAnulacion: value.annulReason || undefined, anuladoPor: value.annulledBy?.name || undefined, fechaAnulacion: value.annulledAt ? toLocalDate(value.annulledAt) : undefined,
  };
}
export function mapVacation(value: any): RegistroVacacion {
  return { id: value.id, empleadoId: value.employeeId, empleadoNombre: value.employee?.name || '', fechaInicio: toDateOnly(value.startsOn), fechaFin: toDateOnly(value.endsOn), tipo: value.type, estado: vacationMap[value.status] || 'Pendiente', comentarios: value.comments || '', totalDias: value.totalDays };
}

const offerBody = (value: Omit<Oferta, 'id'>) => ({ name: value.nombre, description: value.descripcion, discountPercent: value.porcentajeDescuento, productId: value.idProducto || null, startsAt: value.fechaInicio, endsAt: value.fechaFin });
const userBody = (value: Usuario) => ({ name: value.nombre, dui: value.dui, phone: value.telefono, email: blankToNull(value.correo), role: roleToApi[value.cargo], baseSalary: value.sueldoBase, commissionPercent: value.porcentajeGanancia || 0, hiredAt: value.fechaContratacion, hasLicense: value.tieneLicencia, avatarUrl: blankToNull(value.avatarUrl), payFrequency: value.frecuenciaPago === 'Quincenal' ? 'QUINCENAL' : 'MENSUAL' });
const customerBody = (value: Omit<Cliente, 'id'>) => ({ name: value.nombre, phone: value.telefono, dui: blankToNull(value.dui), email: blankToNull(value.correo), nit: blankToNull(value.nit), nrc: blankToNull(value.nrc), address: value.direccion || '', visitFrequency: frequencyToApi[value.frecuenciaVisita] });
const vehicleBody = (value: Omit<Vehiculo, 'id' | 'trabajosRealizados' | 'fotos'>) => ({ customerId: value.clienteId, plate: blankToNull(value.placa), make: value.marca, model: value.modelo, modelYear: value.año, diagnosis: value.diagnostico, assignedMechanicId: blankToNull(value.empleadoId), status: statusToApi[value.estado], intakeAt: value.fechaIngreso || undefined, estimatedExitOn: value.fechaSalida || null });
const productBody = (value: Omit<Producto, 'id'>) => ({ sku: value.sku, name: value.nombre, type: value.tipo === 'Servicio' ? 'SERVICIO' : 'PRODUCTO', purchasePrice: value.compra, salePrice: value.venta, minimumStock: value.stockMinimo || 0, maximumStock: value.stockMaximo || 0, classification: value.clasificacion, supplierId: blankToNull(value.proveedorId), description: value.descripcion || '' });
const supplierBody = (value: Omit<Proveedor, 'id'>) => ({ name: value.nombre, phone: value.telefono || '', location: value.locacion || '', email: blankToNull(value.correo), supplierType: value.tipo === 'Internacional' ? 'INTERNACIONAL' : 'NACIONAL', country: blankToNull(value.pais) });

export const api = {
  // Sesión
  login: async (identifier: string, password: string) => {
    const result = await request<{ accessToken: string; user: any }>('/auth/login', json('POST', { identifier, password }));
    accessToken = result.accessToken;
    return mapUser(result.user);
  },
  /** Recupera la sesión al recargar la página usando la cookie HttpOnly. */
  restoreSession: async () => { const user = await refreshSession(); return user ? mapUser(user) : null; },
  logout: async () => { await send('/auth/logout', { method: 'POST' }); accessToken = null; },
  me: async () => mapUser(await request<any>('/auth/me')),
  updateProfile: async (value: { nombre: string; telefono: string; correo?: string; avatarUrl?: string }) => mapUser(await request<any>('/auth/me', json('PATCH', { name: value.nombre, phone: value.telefono, email: blankToNull(value.correo), avatarUrl: blankToNull(value.avatarUrl) }))),
  changePassword: (currentPassword: string, newPassword: string) => request<void>('/auth/me/password', json('PATCH', { currentPassword, newPassword })),

  // Empleados
  users: async () => (await request<any[]>('/users')).map(mapUser),
  createUser: async (value: Usuario, password: string) => mapUser(await request<any>('/users', json('POST', { ...userBody(value), password }))),
  updateUser: async (value: Usuario, password?: string) => mapUser(await request<any>(`/users/${value.id}`, json('PATCH', { ...userBody(value), ...(password ? { password } : {}) }))),
  deactivateUser: (id: string) => request<void>(`/users/${id}`, { method: 'DELETE' }),

  // Clientes
  customers: async () => (await request<any[]>('/customers')).map(mapCustomer),
  createCustomer: async (value: Omit<Cliente, 'id'>) => mapCustomer(await request<any>('/customers', json('POST', customerBody(value)))),
  updateCustomer: async (value: Cliente) => mapCustomer(await request<any>(`/customers/${value.id}`, json('PATCH', customerBody(value)))),
  deleteCustomer: (id: string) => request<void>(`/customers/${id}`, { method: 'DELETE' }),

  // Vehículos
  vehicles: async () => (await request<any[]>('/vehicles')).map(mapVehicle),
  createVehicle: async (value: Omit<Vehiculo, 'id' | 'trabajosRealizados' | 'fotos'>) => mapVehicle(await request<any>('/vehicles', json('POST', vehicleBody(value)))),
  /** La fecha de ingreso solo se envía si el usuario la cambió, para no alterar la hora original. */
  updateVehicle: async (value: Vehiculo, intakeChanged = false) => { const { intakeAt, ...body } = vehicleBody(value); return mapVehicle(await request<any>(`/vehicles/${value.id}`, json('PATCH', intakeChanged ? { ...body, intakeAt } : body))); },
  /** Cambio de estado/diagnóstico: lo único que puede tocar un mecánico. */
  deleteVehicle: (id: string) => request<void>(`/vehicles/${id}`, { method: 'DELETE' }),
  updateVehicleWork: async (id: string, estado: Vehiculo['estado'], diagnostico?: string) => mapVehicle(await request<any>(`/vehicles/${id}`, json('PATCH', { status: statusToApi[estado], ...(diagnostico === undefined ? {} : { diagnosis: diagnostico }) }))),
  addVehiclePhoto: async (id: string, dataBase64: string, descripcion: string) => mapVehicle(await request<any>(`/vehicles/${id}/photos`, json('POST', { data: dataBase64, description: descripcion }))),
  describeVehiclePhoto: async (id: string, photoId: string, descripcion: string) => mapVehicle(await request<any>(`/vehicles/${id}/photos/${photoId}`, json('PATCH', { description: descripcion }))),
  removeVehiclePhoto: async (id: string, photoId: string) => mapVehicle(await request<any>(`/vehicles/${id}/photos/${photoId}`, { method: 'DELETE' })),
  vehiclePhotoBlob: (id: string, photoId: string) => requestBlob(`/vehicles/${id}/photos/${photoId}`),
  addVehicleTask: async (id: string, description: string) => mapVehicle(await request<any>(`/vehicles/${id}/tasks`, json('POST', { description }))),
  removeVehicleTask: async (id: string, taskId: string) => mapVehicle(await request<any>(`/vehicles/${id}/tasks/${taskId}`, { method: 'DELETE' })),

  // Inventario
  products: async () => (await request<any[]>('/products')).map(mapProduct),
  createProduct: (value: Omit<Producto, 'id'>) => withBelowCostConfirm((confirmBelowCost) => request<any>('/products', json('POST', { ...productBody(value), initialStock: value.tipo === 'Producto' ? value.stock || 0 : 0, confirmBelowCost }))).then(mapProduct),
  updateProduct: (value: Producto) => withBelowCostConfirm((confirmBelowCost) => request<any>(`/products/${value.id}`, json('PATCH', { ...productBody(value), confirmBelowCost }))).then(mapProduct),
  deleteProduct: (id: string) => request<void>(`/products/${id}`, { method: 'DELETE' }),
  adjustStock: async (id: string, quantity: number, reason: string) => mapProduct(await request<any>(`/products/${id}/stock-adjustments`, json('POST', { quantity, reason }))),

  // Proveedores
  suppliers: async () => (await request<any[]>('/suppliers')).map(mapSupplier),
  createSupplier: async (value: Omit<Proveedor, 'id'>) => mapSupplier(await request<any>('/suppliers', json('POST', supplierBody(value)))),
  updateSupplier: async (value: Proveedor) => mapSupplier(await request<any>(`/suppliers/${value.id}`, json('PATCH', supplierBody(value)))),
  deleteSupplier: (id: string) => request<void>(`/suppliers/${id}`, { method: 'DELETE' }),

  // Ofertas
  offers: async () => (await request<any[]>('/offers')).map(mapOffer),
  createOffer: async (value: Omit<Oferta, 'id'>) => mapOffer(await request<any>('/offers', json('POST', offerBody(value)))),
  updateOffer: async (value: Oferta) => mapOffer(await request<any>(`/offers/${value.id}`, json('PATCH', offerBody(value)))),
  setOfferActive: async (id: string, active: boolean) => mapOffer(await request<any>(`/offers/${id}`, json('PATCH', { active }))),
  deleteOffer: (id: string) => request<void>(`/offers/${id}`, { method: 'DELETE' }),

  // Caja
  activeShift: async () => { const value = await request<any>('/cash/active'); return value ? mapShift(value) : null; },
  shifts: async () => (await request<any[]>('/cash/shifts')).map(mapShift),
  openShift: async (openingAmount: number) => mapShift(await request<any>('/cash/shifts', json('POST', { openingAmount }))),
  closeShift: async (id: string, countedAmount: number, notes?: string) => mapShift(await request<any>(`/cash/shifts/${id}/close`, json('POST', { countedAmount, notes }))),

  // Facturación
  invoices: async (from?: string, to?: string) => {
    const query = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
    return (await request<any[]>(`/invoices${query ? `?${query}` : ''}`)).map(mapInvoice);
  },
  createInvoice: async (value: NuevaFactura) => mapInvoice(await request<any>('/invoices', json('POST', {
    customerId: value.clienteId || undefined, customerName: value.clienteId ? undefined : value.clienteNombre?.trim(), vehicleId: value.vehiculoId || undefined, type: value.tipo === 'Crédito Fiscal' ? 'CREDITO_FISCAL' : 'CONSUMIDOR_FINAL',
    offerId: value.ofertaId || undefined, manualDiscountPercent: value.ofertaId ? undefined : value.descuentoManual || undefined,
    items: value.items.map((item) => ({ productId: item.productoId, quantity: item.cantidad })),
  }))),
  annulInvoice: async (id: string, reason: string) => mapInvoice(await request<any>(`/invoices/${id}/annul`, json('POST', { reason }))),

  // Personal
  reports: async () => (await request<any[]>('/reports')).map(mapReport),
  createReport: async (value: NuevoReporte) => mapReport(await request<any>('/reports', json('POST', { employeeId: value.empleadoId, customerId: value.clienteId, type: value.tipo, summary: value.resumen, notes: value.notas }))),
  deleteReport: (id: string) => request<void>(`/reports/${id}`, { method: 'DELETE' }),
  salaryPayments: async () => (await request<any[]>('/salary-payments')).map(mapPayment),
  createSalaryPayment: async (value: NuevoPago) => mapPayment(await request<any>('/salary-payments', json('POST', { employeeId: value.empleadoId, periodMonth: value.periodoMes, periodType: value.periodoTipo, amount: value.monto, detail: value.detalle }))),
  updateSalaryPayment: async (id: string, value: Omit<NuevoPago, 'empleadoId'>) => mapPayment(await request<any>(`/salary-payments/${id}`, json('PATCH', { periodMonth: value.periodoMes, periodType: value.periodoTipo, amount: value.monto, detail: value.detalle }))),
  annulSalaryPayment: async (id: string, reason: string) => mapPayment(await request<any>(`/salary-payments/${id}/annul`, json('POST', { reason }))),
  vacations: async () => (await request<any[]>('/vacations')).map(mapVacation),
  createVacation: async (value: Omit<RegistroVacacion, 'id' | 'empleadoNombre' | 'totalDias'>) => mapVacation(await request<any>('/vacations', json('POST', { employeeId: value.empleadoId, startsOn: value.fechaInicio, endsOn: value.fechaFin, type: value.tipo, status: vacationToApi[value.estado], comments: value.comentarios }))),
  setVacationStatus: async (id: string, estado: RegistroVacacion['estado']) => mapVacation(await request<any>(`/vacations/${id}/status`, json('PATCH', { status: vacationToApi[estado] }))),
  deleteVacation: (id: string) => request<void>(`/vacations/${id}`, { method: 'DELETE' }),
};
