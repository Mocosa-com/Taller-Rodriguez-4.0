/**
 * Modelos de vehículos por marca: lista local y búsqueda.
 * La lista cubre los modelos más comunes en El Salvador, incluidos los que NHTSA
 * no registra porque no se venden en EE. UU. (Hilux, Frontier/Navara, L200, D-Max, etc.).
 */
export const MODELOS_BASE: Record<string, string[]> = {
  'Audi': ['A1', 'A3', 'A4', 'A5', 'A6', 'Q2', 'Q3', 'Q5', 'Q7', 'Q8'],
  'BMW': ['Serie 1', 'Serie 2', 'Serie 3', 'Serie 4', 'Serie 5', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6'],
  'BYD': ['Dolphin', 'Seal', 'Song Plus', 'Tang', 'Yuan Plus', 'Han'],
  'Changan': ['Alsvin', 'CS15', 'CS35', 'CS55', 'CS75', 'Hunter', 'Uni-T'],
  'Chery': ['Arrizo 5', 'Tiggo 2', 'Tiggo 4', 'Tiggo 7', 'Tiggo 8'],
  'Chevrolet': ['Aveo', 'Beat', 'Captiva', 'Colorado', 'Cruze', 'D-Max', 'Equinox', 'Groove', 'Onix', 'Sail', 'Silverado', 'Spark', 'Suburban', 'Tahoe', 'Tracker', 'Trailblazer'],
  'Dodge': ['Challenger', 'Charger', 'Dakota', 'Durango', 'Journey', 'Ram 1500'],
  'Ford': ['Bronco', 'EcoSport', 'Edge', 'Escape', 'Everest', 'Expedition', 'Explorer', 'F-150', 'Fiesta', 'Focus', 'Maverick', 'Mustang', 'Ranger', 'Territory'],
  'Foton': ['Tunland', 'View', 'Aumark'],
  'Geely': ['Azkarra', 'Coolray', 'Emgrand', 'GX3', 'Okavango'],
  'Great Wall': ['Poer', 'Wingle 5', 'Wingle 7'],
  'Haval': ['H2', 'H6', 'Jolion', 'Dargo'],
  'Honda': ['Accord', 'BR-V', 'City', 'Civic', 'CR-V', 'Fit', 'HR-V', 'Odyssey', 'Pilot', 'Ridgeline', 'WR-V'],
  'Hyundai': ['Accent', 'Creta', 'Elantra', 'Grand i10', 'H-1', 'i10', 'Kona', 'Palisade', 'Santa Fe', 'Sonata', 'Staria', 'Tucson', 'Venue'],
  'Isuzu': ['D-Max', 'ELF', 'MU-X', 'NHR', 'NPR', 'NQR', 'Rodeo', 'Trooper'],
  'JAC': ['JS2', 'JS3', 'JS4', 'S2', 'S3', 'T6', 'T8'],
  'Jeep': ['Cherokee', 'Compass', 'Gladiator', 'Grand Cherokee', 'Renegade', 'Wrangler'],
  'Kia': ['Carnival', 'Forte', 'K2700', 'K3', 'Picanto', 'Rio', 'Seltos', 'Sonet', 'Sorento', 'Soluto', 'Soul', 'Sportage'],
  'Land Rover': ['Defender', 'Discovery', 'Discovery Sport', 'Range Rover', 'Range Rover Evoque', 'Range Rover Sport'],
  'Lexus': ['ES', 'GX', 'IS', 'LX', 'NX', 'RX', 'UX'],
  'Mazda': ['BT-50', 'CX-3', 'CX-30', 'CX-5', 'CX-50', 'CX-9', 'Mazda2', 'Mazda3', 'Mazda6', 'MX-5'],
  'Mercedes-Benz': ['Clase A', 'Clase C', 'Clase E', 'Clase G', 'GLA', 'GLC', 'GLE', 'Sprinter'],
  'MG': ['MG3', 'MG5', 'MG ZS', 'MG HS', 'MG RX5'],
  'Mitsubishi': ['ASX', 'Eclipse Cross', 'L200', 'Lancer', 'Mirage', 'Montero', 'Montero Sport', 'Outlander', 'Pajero', 'Xpander'],
  'Nissan': ['Almera', 'Altima', 'Frontier', 'Kicks', 'March', 'Murano', 'Navara', 'Note', 'Pathfinder', 'Patrol', 'Qashqai', 'Sentra', 'Tiida', 'Urvan', 'Versa', 'X-Trail'],
  'Peugeot': ['208', '2008', '3008', '5008', 'Landtrek', 'Partner'],
  'RAM': ['700', '1500', '2500', 'ProMaster'],
  'Renault': ['Duster', 'Kwid', 'Koleos', 'Logan', 'Oroch', 'Sandero'],
  'Subaru': ['Forester', 'Impreza', 'Outback', 'WRX', 'XV'],
  'Suzuki': ['Alto', 'Baleno', 'Celerio', 'Ciaz', 'Dzire', 'Ertiga', 'Grand Vitara', 'Jimny', 'S-Presso', 'Swift', 'Vitara'],
  'Toyota': ['4Runner', 'Avanza', 'Camry', 'Coaster', 'Corolla', 'Corolla Cross', 'Fortuner', 'Hiace', 'Highlander', 'Hilux', 'Land Cruiser', 'Land Cruiser Prado', 'Raize', 'RAV4', 'Rush', 'Sequoia', 'Tacoma', 'Tundra', 'Yaris'],
  'Volkswagen': ['Amarok', 'Beetle', 'Gol', 'Golf', 'Jetta', 'Polo', 'T-Cross', 'Taos', 'Tiguan', 'Vento', 'Virtus'],
  'Volvo': ['S60', 'XC40', 'XC60', 'XC90'],
};

/** Clave de comparación: sin acentos, mayúsculas, sin espacios ni guiones ("cr-v" = "CRV"). */
export function normalizarModelo(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Une listas de modelos sin duplicados (prioriza el formato de la lista local) y las ordena. */
export function unirModelos(...listas: string[][]): string[] {
  const vistos = new Map<string, string>();
  listas.flat().forEach(m => {
    const limpio = m.trim().replace(/\s+/g, ' ');
    const clave = normalizarModelo(limpio);
    if (clave && !vistos.has(clave)) vistos.set(clave, limpio);
  });
  return Array.from(vistos.values()).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
}

/** Devuelve el nombre del catálogo que coincide con lo escrito, o undefined. */
export function buscarModelo(entrada: string, catalogo: string[]): string | undefined {
  const clave = normalizarModelo(entrada);
  return clave ? catalogo.find(m => normalizarModelo(m) === clave) : undefined;
}
