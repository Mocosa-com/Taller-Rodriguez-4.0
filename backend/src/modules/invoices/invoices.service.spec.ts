import { Decimal } from '../../common/utils/money';
import { computeTotals } from './invoices.service';

const IVA = new Decimal('0.13');
const line = (productId: string, total: string) => ({ productId, lineTotal: new Decimal(total) });

describe('computeTotals', () => {
  it('desglosa el IVA incluido en el precio', () => {
    const totals = computeTotals([line('a', '113.00')], IVA, new Decimal(0));
    expect(totals.total.toString()).toBe('113');
    expect(totals.taxableBase.toString()).toBe('100');
    expect(totals.tax.toString()).toBe('13');
  });

  it('aplica descuento general sobre el subtotal', () => {
    const totals = computeTotals([line('a', '70'), line('b', '20')], IVA, new Decimal(10));
    expect(totals.discount.toString()).toBe('9');
    expect(totals.total.toString()).toBe('81');
    expect(totals.taxableBase.toString()).toBe('71.68');
    expect(totals.tax.toString()).toBe('9.32');
  });

  it('una oferta de producto solo descuenta ese producto', () => {
    const totals = computeTotals([line('filtro', '15'), line('servicio', '20')], IVA, new Decimal(50), 'filtro');
    expect(totals.discount.toString()).toBe('7.5');
    expect(totals.total.toString()).toBe('27.5');
  });

  it('base + IVA siempre suman exactamente el total (sin centavos perdidos)', () => {
    for (const amount of ['0.01', '0.99', '1.13', '17.77', '999.99', '12345.67']) {
      const totals = computeTotals([line('a', amount)], IVA, new Decimal('7.5'));
      expect(totals.taxableBase.add(totals.tax).eq(totals.total)).toBe(true);
      expect(totals.discount.decimalPlaces()).toBeLessThanOrEqual(2);
      expect(totals.taxableBase.decimalPlaces()).toBeLessThanOrEqual(2);
    }
  });

  it('descuento del 100% deja la factura en cero', () => {
    const totals = computeTotals([line('a', '50')], IVA, new Decimal(100));
    expect(totals.total.isZero()).toBe(true);
    expect(totals.tax.isZero()).toBe(true);
  });
});
