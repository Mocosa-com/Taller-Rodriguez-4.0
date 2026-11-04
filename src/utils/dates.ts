/** Fecha local (YYYY-MM-DD) de un instante; evita que lo emitido de noche aparezca al día siguiente (UTC). */
export const toLocalDate = (value?: string | Date | null): string => (value ? new Date(value).toLocaleDateString('en-CA') : '');

/** Columnas DATE del servidor (sin hora): se toman tal cual. */
export const toDateOnly = (value?: string | null): string => (value ? String(value).slice(0, 10) : '');

export const todayLocal = (): string => new Date().toLocaleDateString('en-CA');

export const toLocalTime = (value?: string | Date | null): string | undefined => (value ? new Date(value).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' }) : undefined);

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Últimos N meses (el actual primero) como { clave: 'YYYY-MM', etiqueta: 'Octubre 2026' }. */
export function lastMonths(count: number): { key: string; label: string }[] {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    return { key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`, label: `${MESES[date.getMonth()]} ${date.getFullYear()}` };
  });
}

export const currentMonthLabel = (): string => lastMonths(1)[0].label;
