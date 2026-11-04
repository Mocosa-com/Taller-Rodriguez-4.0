// Vista previa del cálculo del servidor (backend/src/modules/invoices/invoices.service.ts → computeTotals).
// El total definitivo siempre lo devuelve la API; esto solo muestra el mismo resultado antes de cobrar.
export const IVA_RATE = 0.13;

const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export interface PreviewLine { productoId: string; cantidad: number; precioUnitario: number; }

export function previewTotals(lines: PreviewLine[], discountPercent: number, discountProductId?: string) {
  const lineTotals = lines.map((line) => ({ productoId: line.productoId, total: cents(line.precioUnitario * line.cantidad) }));
  const subtotal = cents(lineTotals.reduce((sum, line) => sum + line.total, 0));
  const eligible = discountProductId ? lineTotals.filter((line) => line.productoId === discountProductId).reduce((sum, line) => sum + line.total, 0) : subtotal;
  const discount = cents((eligible * discountPercent) / 100);
  const total = cents(subtotal - discount);
  const taxableBase = cents(total / (1 + IVA_RATE));
  return { subtotal, discount, total, taxableBase, tax: cents(total - taxableBase) };
}
