export type Cargo = 'Administrador' | 'Recepcionista' | 'Mecánico' | 'Súper Usuario';

export interface Usuario {
  id: string;
  nombre: string;
  dui: string;
  telefono: string;
  correo?: string;
  cargo: Cargo;
  sueldoBase: number;
  porcentajeGanancia?: number; // e.g. 55 for 55%
  fechaContratacion: string;
  tieneLicencia: boolean;
  avatarUrl?: string;
  /** Mensual: un pago al mes. Quincenal: dos pagos (1ra y 2da quincena) con la mitad del sueldo base cada uno. */
  frecuenciaPago: 'Mensual' | 'Quincenal';
  /** Descuento manual máximo (%) que este usuario puede aplicar al facturar (lo define el servidor). */
  maxDescuento?: number;
}

export type TipoPeriodoPago = 'MENSUAL' | 'QUINCENA_1' | 'QUINCENA_2';

/** Foto del estado del vehículo; la imagen se descarga aparte con el token de sesión. */
export interface FotoVehiculo {
  id: string;
  descripcion: string;
  fecha: string;
  subidaPor: string;
  subidaPorId: string;
}

export interface TrabajoRealizado {
  id: string;
  descripcion: string;
}

export interface Vehiculo {
  id: string;
  /** Vacío = placa en trámite. */
  placa: string;
  marca: string;
  modelo: string;
  año: number;
  estado: 'En revisión' | 'En espera' | 'Entregado';
  fechaIngreso: string;
  /** Fecha estimada de salida (YYYY-MM-DD). */
  fechaSalida?: string;
  /** Fecha real de entrega, cuando ya se entregó. */
  fechaEntrega?: string;
  diagnostico: string;
  clienteId: string;
  empleadoId?: string; // Mechanic assigned
  fotoUrl?: string;
  tarjetaUrlFront?: string;
  tarjetaUrlBack?: string;
  trabajosRealizados: TrabajoRealizado[];
  fotos: FotoVehiculo[];
}

export interface Cliente {
  id: string;
  nombre: string;
  telefono: string;
  dui: string;
  correo: string;
  nit?: string;
  nrc?: string;
  frecuenciaVisita: 'Frecuente' | 'Regular' | 'Muy poco';
  direccion: string;
  activo: boolean;
}

export interface Producto {
  id: string;
  sku: string;
  nombre: string;
  tipo: 'Producto' | 'Servicio';
  stock: number;
  compra: number;
  venta: number;
  /** Nombre del proveedor (solo lectura). */
  proveedor: string;
  proveedorId: string;
  clasificacion: string;
  stockMinimo: number;
  stockMaximo: number;
  descripcion: string;
}

export interface Oferta {
  id: string;
  nombre: string;
  descripcion: string;
  porcentajeDescuento: number;
  idProducto?: string; // Optional product restriction
  fechaInicio: string;
  fechaFin: string;
  activo: boolean;
}

export interface Proveedor {
  id: string;
  nombre: string;
  telefono: string;
  locacion: string;
  correo: string;
  tipo: 'Nacional' | 'Internacional';
  pais?: string;
}

export interface FacturaItem {
  productoId: string;
  nombre: string;
  tipo: 'Producto' | 'Servicio';
  cantidad: number;
  precioUnitario: number;
}

export interface Factura {
  id: string;
  codigo: string;
  clienteId: string;
  clienteNombre: string;
  vehiculoId?: string;
  vehiculoPlaca?: string;
  turnoId: string;
  tipo: 'Consumidor Final' | 'Crédito Fiscal';
  subtotal: number;
  baseGravable: number;
  impuesto: number;
  total: number;
  fecha: string;
  /** Instante exacto de emisión (ISO), para agrupar ventas por hora. */
  emitidaEn: string;
  emitidaPor: string;
  items: FacturaItem[];
  ofertaId?: string;
  descuento: number;
  estado: 'Activa' | 'Anulada';
}

/** Datos que el POS envía; precios y totales los calcula el servidor. */
export interface NuevaFactura {
  /** Cliente registrado; si se omite se usa clienteNombre (solo Consumidor Final, sin vehículo). */
  clienteId?: string;
  clienteNombre?: string;
  vehiculoId?: string;
  tipo: Factura['tipo'];
  ofertaId?: string;
  descuentoManual?: number;
  items: { productoId: string; cantidad: number }[];
}

export interface TurnoCaja {
  id: string;
  turnoNumero: number;
  fecha: string;
  responsableId: string;
  responsableNombre: string;
  base: number;
  efectivo: number; // efectivo esperado según el sistema
  cierre?: number; // efectivo contado al cerrar
  horaInicio: string;
  horaCierre?: string;
  estado: 'Abierta' | 'Cerrada';
  facturasEmitidasCount: number;
  ventasTurno: number;
}

export interface RegistroSueldo {
  id: string;
  empleadoId: string;
  monto: number;
  /** Etiqueta legible del período, p. ej. "1ra quincena Noviembre 2026". */
  mes: string;
  /** Mes estructurado (YYYY-MM); vacío en pagos antiguos registrados con texto libre. */
  periodoMes?: string;
  periodoTipo: TipoPeriodoPago;
  porcentaje: number;
  fechaPago: string;
  detalle: string;
  registradoPor: string;
  /** Un pago erróneo se anula (no se borra): queda en el historial pero no suma. */
  anulado: boolean;
  motivoAnulacion?: string;
  anuladoPor?: string;
  fechaAnulacion?: string;
}

export interface ReporteTrabajador {
  id: string;
  empleadoId: string;
  /** Nombre del empleado o del cliente reportado. */
  empleadoNombre: string;
  clienteId?: string;
  tipo: string;
  resumen: string;
  fecha: string;
  notas: string;
  /** Usuario que registró el reporte. */
  registradoPor: string;
}

export interface NuevoReporte {
  empleadoId?: string;
  clienteId?: string;
  tipo: string;
  resumen?: string;
  notas: string;
}

export interface RegistroVacacion {
  id: string;
  empleadoId: string;
  empleadoNombre: string;
  fechaInicio: string;
  fechaFin: string;
  tipo: string;
  estado: 'Pendiente' | 'Aprobado' | 'Gozado' | 'Rechazado';
  comentarios: string;
  totalDias: number;
}
