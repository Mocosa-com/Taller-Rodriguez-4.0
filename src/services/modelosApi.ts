/**
 * Servicio de modelos: consulta los modelos de una marca en la API pública vPIC de NHTSA
 * y los combina con la lista local. Caché en localStorage (7 días) por marca.
 */
import { MODELOS_BASE, unirModelos } from '../models/modelosModel';

const API_BASE = 'https://vpic.nhtsa.dot.gov/api/vehicles';
const CACHE_KEY = 'taller_modelos_cache_v1';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 8000;

type CacheModelos = Record<string, { ts: number; modelos: string[] }>;

function leerCache(): CacheModelos {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed as CacheModelos : {};
  } catch {
    return {};
  }
}

function guardarCache(marca: string, modelos: string[]): void {
  try {
    const cache = leerCache();
    cache[marca] = { ts: Date.now(), modelos };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* almacenamiento lleno o bloqueado: no es crítico */
  }
}

async function modelosDeApi(marca: string): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(`${API_BASE}/GetModelsForMake/${encodeURIComponent(marca)}?format=json`, { signal: controller.signal });
    if (!resp.ok) throw new Error(`NHTSA respondió ${resp.status}`);
    const data = (await resp.json()) as { Results?: Array<{ Model_Name?: string }> };
    return (data.Results ?? []).map(r => (r.Model_Name ?? '').trim()).filter(Boolean);
  } finally {
    clearTimeout(timer);
  }
}

/** Lista local de la marca (disponible al instante, también sin internet). */
export const modelosLocales = (marca: string): string[] => unirModelos(MODELOS_BASE[marca] ?? []);

export async function cargarModelos(marca: string): Promise<{ modelos: string[]; enLinea: boolean }> {
  const local = MODELOS_BASE[marca] ?? [];
  const enCache = leerCache()[marca];
  if (enCache && Date.now() - enCache.ts < CACHE_TTL_MS) return { modelos: unirModelos(local, enCache.modelos), enLinea: true };
  try {
    const remotos = await modelosDeApi(marca);
    if (remotos.length) guardarCache(marca, remotos);
    return { modelos: unirModelos(local, remotos), enLinea: remotos.length > 0 };
  } catch {
    return { modelos: unirModelos(local), enLinea: false };
  }
}
