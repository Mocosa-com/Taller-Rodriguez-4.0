// Valida la configuracion al arrancar: si falta algo critico, la API no inicia.
const WEAK_SECRET_MARKERS = ['change-this', 'cambiar', 'generar', 'secret', 'example'];

export function validateEnv(raw: Record<string, unknown>): Record<string, unknown> {
  const env = { ...raw } as Record<string, string | undefined>;
  const errors: string[] = [];
  const production = env.NODE_ENV === 'production';

  if (!env.DATABASE_URL) errors.push('DATABASE_URL es obligatoria.');

  const secret = env.JWT_ACCESS_SECRET ?? '';
  if (secret.length < 32) errors.push('JWT_ACCESS_SECRET debe tener al menos 32 caracteres.');
  if (production && WEAK_SECRET_MARKERS.some((marker) => secret.toLowerCase().includes(marker))) {
    errors.push('JWT_ACCESS_SECRET parece un valor de ejemplo; genere uno aleatorio (openssl rand -base64 48).');
  }

  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('PORT no es valido.');

  const iva = Number(env.IVA_RATE ?? 0.13);
  if (!Number.isFinite(iva) || iva < 0 || iva >= 1) errors.push('IVA_RATE debe estar entre 0 y 1 (ej. 0.13).');

  const refreshDays = Number(env.REFRESH_TOKEN_TTL_DAYS ?? 7);
  if (!Number.isInteger(refreshDays) || refreshDays < 1 || refreshDays > 90) errors.push('REFRESH_TOKEN_TTL_DAYS debe ser un entero entre 1 y 90.');

  const maxDiscount = Number(env.MAX_FRONTDESK_DISCOUNT_PERCENT ?? 15);
  if (!Number.isFinite(maxDiscount) || maxDiscount < 0 || maxDiscount > 100) errors.push('MAX_FRONTDESK_DISCOUNT_PERCENT debe estar entre 0 y 100.');

  if (production && !env.CORS_ORIGIN) errors.push('CORS_ORIGIN es obligatoria en produccion.');

  if (errors.length) throw new Error(`Configuracion invalida:\n- ${errors.join('\n- ')}`);
  return env;
}
