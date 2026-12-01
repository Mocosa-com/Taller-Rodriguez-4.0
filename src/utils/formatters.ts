// Máscaras y validaciones de formularios. El servidor aplica las mismas reglas.

/** DUI: 8 dígitos, guion y dígito verificador (00000000-0). El guion se coloca solo. */
export const DUI_PATTERN = /^\d{8}-\d$/;
export function formatDui(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 9);
  return digits.length > 8 ? `${digits.slice(0, 8)}-${digits.slice(8)}` : digits;
}

/** Teléfono de El Salvador: 0000-0000, inicia en 2 (fijo), 6 o 7 (móvil). */
export const PHONE_PATTERN = /^[267]\d{3}-\d{4}$/;
export const PHONE_HINT = 'El teléfono debe tener 8 dígitos (0000-0000) e iniciar con 2, 6 o 7.';
export function formatPhone(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('503')) digits = digits.slice(3);
  digits = digits.slice(0, 8);
  return digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
}

/**
 * NIT: 14 dígitos (0000-000000-000-0). Desde 2021 las personas naturales usan su DUI como NIT,
 * así que con 9 dígitos o menos se muestra con formato de DUI y al pasar de 9 cambia al de NIT.
 */
export const NIT_PATTERN = /^(\d{4}-\d{6}-\d{3}-\d|\d{8}-\d)$/;
export const NIT_HINT = 'El NIT debe tener 14 dígitos (0000-000000-000-0) o ser un DUI (00000000-0).';
export function formatNit(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 9) return formatDui(d);
  return [d.slice(0, 4), d.slice(4, 10), d.slice(10, 13), d.slice(13)].filter(Boolean).join('-');
}

/** NRC: de 2 a 8 dígitos con guion antes del dígito verificador (123456-7). */
export const NRC_PATTERN = /^\d{1,7}-\d$/;
export const NRC_HINT = 'El NRC debe tener de 2 a 8 dígitos con guion antes del último (ej. 123456-7).';
export function formatNrc(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 8);
  return d.length > 1 ? `${d.slice(0, -1)}-${d.slice(-1)}` : d;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Porcentaje entre 0 y 100 con hasta 2 decimales; vacío se toma como 0. */
export function clampPercent(value: string): number {
  const parsed = parseFloat(value);
  if (Number.isNaN(parsed)) return 0;
  return Math.round(Math.min(100, Math.max(0, parsed)) * 100) / 100;
}

/** Muestra al usuario el mensaje de error de una operación fallida. */
export const notifyError = (error: unknown) => alert(error instanceof Error ? error.message : 'No se pudo completar la operación.');
