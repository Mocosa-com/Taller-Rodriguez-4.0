const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio. */
export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Convierte 'YYYY-MM-DD' en Date a medianoche UTC (como Prisma guarda columnas DATE). */
export function parseDateOnly(value: string): Date {
  if (!DATE_ONLY.test(value)) throw new Error(`Fecha invalida: ${value}`);
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error(`Fecha invalida: ${value}`);
  return date;
}

export const dateOnly = (date: Date): string => date.toISOString().slice(0, 10);

/** Dia (YYYY-MM-DD) de un instante en la zona horaria del negocio. */
export function dateIn(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Dias naturales entre dos fechas, ambos extremos incluidos. */
export const inclusiveDays = (start: Date, end: Date): number => Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;

/**
 * Convierte una fecha elegida en un formulario a un instante para columnas con hora.
 * Hoy => ahora; otro dia => 12:00 UTC, que cae en ese mismo dia en cualquier zona de America.
 */
export function dateOnlyToTimestamp(value: string, timeZone: string): Date {
  if (value === todayIn(timeZone)) return new Date();
  return new Date(parseDateOnly(value).getTime() + 12 * 3_600_000);
}

/** Instante UTC en que empieza el dia 'YYYY-MM-DD' en la zona horaria indicada. */
export function startOfDayIn(value: string, timeZone: string): Date {
  const guess = parseDateOnly(value).getTime();
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return new Date(guess - (asUtc - guess));
}
