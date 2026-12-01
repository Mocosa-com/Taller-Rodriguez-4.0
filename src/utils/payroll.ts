import type { Factura, TipoPeriodoPago, Usuario, Vehiculo } from '../types';
import { todayLocal } from './dates';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Misma etiqueta que guarda el servidor: "Noviembre 2026" o "1ra quincena Noviembre 2026". */
export function periodLabel(month: string, type: TipoPeriodoPago): string {
  const [year, m] = month.split('-').map(Number);
  const base = `${MESES[m - 1]} ${year}`;
  return type === 'MENSUAL' ? base : `${type === 'QUINCENA_1' ? '1ra' : '2da'} quincena ${base}`;
}

/** Días que cubre el período: la 1ra quincena va del 1 al 15 y la 2da del 16 al fin de mes. */
export function periodRange(month: string, type: TipoPeriodoPago): { from: string; to: string } {
  const [year, m] = month.split('-').map(Number);
  const lastDay = new Date(year, m, 0).getDate();
  const day = (d: number) => `${month}-${String(d).padStart(2, '0')}`;
  if (type === 'QUINCENA_1') return { from: day(1), to: day(15) };
  if (type === 'QUINCENA_2') return { from: day(16), to: day(lastDay) };
  return { from: day(1), to: day(lastDay) };
}

/** Período que corresponde pagar hoy según la frecuencia del empleado. */
export function currentPeriod(emp: Pick<Usuario, 'frecuenciaPago'>): { month: string; type: TipoPeriodoPago } {
  const today = todayLocal();
  const month = today.slice(0, 7);
  if (emp.frecuenciaPago !== 'Quincenal') return { month, type: 'MENSUAL' };
  return { month, type: Number(today.slice(8, 10)) <= 15 ? 'QUINCENA_1' : 'QUINCENA_2' };
}

/**
 * Sueldo sugerido del período: sueldo base (completo si es mensual, la mitad si es quincena)
 * más la comisión sobre los servicios facturados en vehículos asignados al empleado en esas fechas.
 */
export function suggestedPay(emp: Usuario, facturas: Factura[], vehiculos: Vehiculo[], month: string, type: TipoPeriodoPago) {
  const { from, to } = periodRange(month, type);
  const assigned = new Set(vehiculos.filter(v => v.empleadoId === emp.id).map(v => v.id));
  const serviceSales = facturas
    .filter(f => f.estado === 'Activa' && f.vehiculoId && assigned.has(f.vehiculoId) && f.fecha >= from && f.fecha <= to)
    .flatMap(f => f.items)
    .filter(it => it.tipo === 'Servicio')
    .reduce((acc, it) => acc + it.precioUnitario * it.cantidad, 0);
  const base = type === 'MENSUAL' ? emp.sueldoBase : emp.sueldoBase / 2;
  const commission = ((emp.porcentajeGanancia || 0) * serviceSales) / 100;
  const round = (n: number) => Math.round(n * 100) / 100;
  return { base: round(base), serviceSales: round(serviceSales), commission: round(commission), total: round(base + commission), from, to };
}

/** Tipos de período que puede elegir un empleado según su frecuencia de pago. */
export const periodTypesFor = (emp: Pick<Usuario, 'frecuenciaPago'>): { value: TipoPeriodoPago; label: string }[] =>
  emp.frecuenciaPago === 'Quincenal'
    ? [{ value: 'QUINCENA_1', label: '1ra quincena (1 al 15)' }, { value: 'QUINCENA_2', label: '2da quincena (16 al fin de mes)' }]
    : [{ value: 'MENSUAL', label: 'Mes completo' }];
