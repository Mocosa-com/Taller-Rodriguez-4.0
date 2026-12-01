// Períodos de consulta para Reportes: día, semana, mes, año o un rango elegido por el usuario.
// Todas las fechas son 'YYYY-MM-DD' en hora local del taller.

export type ModoPeriodo = 'dia' | 'semana' | 'mes' | 'anio' | 'rango';

export interface Periodo { from: string; to: string; label: string; }

/** Grupo de la gráfica: [desde, hasta] inclusive, con su etiqueta corta. */
export interface Tramo { key: string; label: string; from: string; to: string; hour?: number; }

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const pad = (n: number) => String(n).padStart(2, '0');
/** Date local (mediodía para evitar saltos por horario) a partir de 'YYYY-MM-DD'. */
export const parseLocal = (value: string) => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const formatLocal = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const addDays = (value: string, days: number) => { const d = parseLocal(value); d.setDate(d.getDate() + days); return formatLocal(d); };
const daysBetween = (from: string, to: string) => Math.round((parseLocal(to).getTime() - parseLocal(from).getTime()) / 86_400_000);
const humanDate = (value: string) => { const d = parseLocal(value); return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()}`; };

/** Lunes de la semana que contiene la fecha. */
export const startOfWeek = (value: string) => { const d = parseLocal(value); return addDays(value, -((d.getDay() + 6) % 7)); };

/** Rango del período que contiene la fecha de referencia. */
export function periodoDe(modo: Exclude<ModoPeriodo, 'rango'>, ref: string): Periodo {
  const d = parseLocal(ref);
  if (modo === 'dia') return { from: ref, to: ref, label: `${DIAS[d.getDay()]} ${humanDate(ref)}` };
  if (modo === 'semana') {
    const from = startOfWeek(ref);
    const to = addDays(from, 6);
    return { from, to, label: `Semana del ${humanDate(from)} al ${humanDate(to)}` };
  }
  if (modo === 'mes') {
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return { from: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, to: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(last)}`, label: `${MESES[d.getMonth()]} ${d.getFullYear()}` };
  }
  return { from: `${d.getFullYear()}-01-01`, to: `${d.getFullYear()}-12-31`, label: `Año ${d.getFullYear()}` };
}

export const rangoPersonalizado = (from: string, to: string): Periodo => (
  from > to ? rangoPersonalizado(to, from) : { from, to, label: from === to ? humanDate(from) : `Del ${humanDate(from)} al ${humanDate(to)}` }
);

/** Mueve la fecha de referencia al período anterior (-1) o siguiente (+1). */
export function desplazar(modo: Exclude<ModoPeriodo, 'rango'>, ref: string, paso: -1 | 1): string {
  if (modo === 'dia') return addDays(ref, paso);
  if (modo === 'semana') return addDays(ref, 7 * paso);
  const d = parseLocal(ref);
  if (modo === 'mes') return formatLocal(new Date(d.getFullYear(), d.getMonth() + paso, 1, 12));
  return formatLocal(new Date(d.getFullYear() + paso, 0, 1, 12));
}

/**
 * Divide el período en tramos para la gráfica: horas para un día, días para una semana o rangos cortos,
 * semanas para un mes o rangos medianos, y meses para un año o rangos largos.
 */
export function tramos(modo: ModoPeriodo, periodo: Periodo): Tramo[] {
  const { from, to } = periodo;
  const length = daysBetween(from, to) + 1;
  if (modo === 'dia' || (modo === 'rango' && length === 1)) {
    return Array.from({ length: 13 }, (_, i) => {
      const hour = i + 7; // 7:00 a 19:00; las ventas fuera de horario se agrupan en el extremo más cercano
      return { key: `${from}-${hour}`, label: `${hour}h`, from, to, hour };
    });
  }
  if (modo === 'semana' || (modo === 'rango' && length <= 14)) {
    return Array.from({ length }, (_, i) => {
      const day = addDays(from, i);
      const d = parseLocal(day);
      return { key: day, label: length <= 7 ? DIAS[d.getDay()] : `${d.getDate()}/${d.getMonth() + 1}`, from: day, to: day };
    });
  }
  if (modo === 'mes' || (modo === 'rango' && length <= 92)) {
    const result: Tramo[] = [];
    for (let start = from, n = 1; start <= to; start = addDays(start, 7), n++) {
      const end = addDays(start, 6) < to ? addDays(start, 6) : to;
      result.push({ key: start, label: modo === 'mes' ? `Sem ${n}` : `${parseLocal(start).getDate()}/${parseLocal(start).getMonth() + 1}`, from: start, to: end });
    }
    return result;
  }
  const result: Tramo[] = [];
  let cursor = parseLocal(from);
  cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12);
  while (formatLocal(cursor) <= to) {
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 12);
    const start = formatLocal(cursor) < from ? from : formatLocal(cursor);
    const end = formatLocal(last) > to ? to : formatLocal(last);
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    result.push({ key: start, label: sameYear ? MESES_CORTOS[cursor.getMonth()] : `${MESES_CORTOS[cursor.getMonth()]} ${String(cursor.getFullYear()).slice(2)}`, from: start, to: end });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1, 12);
  }
  return result;
}

/** Índice del tramo al que pertenece una venta (fecha y hora local). */
export function tramoDe(lista: Tramo[], fecha: string, hora?: number): number {
  if (lista[0]?.hour !== undefined) {
    const h = Math.min(19, Math.max(7, hora ?? 12));
    return lista.findIndex(t => t.hour === h);
  }
  return lista.findIndex(t => fecha >= t.from && fecha <= t.to);
}
