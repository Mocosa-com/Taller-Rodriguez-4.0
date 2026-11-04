import { Transform } from 'class-transformer';
import { Matches, ValidationOptions } from 'class-validator';

// Acepta cualquier UUID con formato canonico (incluye los fijos del seed).
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const IsUuid = (options?: ValidationOptions) => Matches(UUID_PATTERN, { message: '$property debe ser un identificador valido', ...options });

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const IsDateOnly = (options?: ValidationOptions) => Matches(DATE_PATTERN, { message: '$property debe tener formato AAAA-MM-DD', ...options });

/** Quita espacios al inicio y final de los textos recibidos. */
export const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** Igual que Trim, pero convierte '' en undefined para campos opcionales. */
export const TrimToUndefined = () => Transform(({ value }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
});

/** Igual que Trim, pero convierte '' en null para poder limpiar campos opcionales en un PATCH. */
export const TrimToNull = () => Transform(({ value }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
});

// Telefono de El Salvador: 8 digitos que inician en 2 (fijo), 6 o 7 (movil). Vacio = sin telefono.
export const PHONE_PATTERN = /^$|^[267]\d{3}-\d{4}$/;
export const PHONE_MESSAGE = 'El telefono debe tener el formato 0000-0000 e iniciar con 2, 6 o 7';

/** Normaliza el telefono a 0000-0000 (acepta espacios, sin guion o con prefijo +503). */
export const NormalizePhone = () => Transform(({ value }) => {
  if (typeof value !== 'string') return value;
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('503')) digits = digits.slice(3);
  return digits.length === 8 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : value.trim();
});

// DUI salvadoreno: 8 digitos, guion y digito verificador. Se acepta sin guion y se normaliza.
export const DUI_PATTERN = /^\d{8}-\d$/;
export const DUI_MESSAGE = 'El DUI debe tener el formato 00000000-0';
export const NormalizeDui = () => Transform(({ value }) => {
  if (typeof value !== 'string') return value;
  const digits = value.replace(/\D/g, '');
  if (digits.length === 0) return value.trim() === '' ? null : value.trim();
  return digits.length === 9 ? `${digits.slice(0, 8)}-${digits.slice(8)}` : value.trim();
});

// NIT: 14 digitos (0000-000000-000-0) o, para personas naturales, el DUI.
export const NIT_PATTERN = /^(\d{4}-\d{6}-\d{3}-\d|\d{8}-\d)$/;
export const NIT_MESSAGE = 'El NIT debe tener el formato 0000-000000-000-0 o ser un DUI 00000000-0';
export const NormalizeNit = () => Transform(({ value }) => {
  if (typeof value !== 'string') return value;
  const d = value.replace(/\D/g, '');
  if (d.length === 0) return value.trim() === '' ? null : value.trim();
  if (d.length === 14) return `${d.slice(0, 4)}-${d.slice(4, 10)}-${d.slice(10, 13)}-${d.slice(13)}`;
  if (d.length === 9) return `${d.slice(0, 8)}-${d.slice(8)}`;
  return value.trim();
});

// NRC: de 2 a 8 digitos con guion antes del digito verificador.
export const NRC_PATTERN = /^\d{1,7}-\d$/;
export const NRC_MESSAGE = 'El NRC debe tener el formato 123456-7';
export const NormalizeNrc = () => Transform(({ value }) => {
  if (typeof value !== 'string') return value;
  const d = value.replace(/\D/g, '');
  if (d.length === 0) return value.trim() === '' ? null : value.trim();
  return d.length >= 2 && d.length <= 8 ? `${d.slice(0, -1)}-${d.slice(-1)}` : value.trim();
});

export const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
export const PASSWORD_MESSAGE = 'La contrasena debe tener entre 8 y 128 caracteres e incluir letras y numeros.';
