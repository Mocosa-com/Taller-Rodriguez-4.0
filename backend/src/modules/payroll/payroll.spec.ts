import { UserRole } from '@prisma/client';
import { maxManualDiscount } from '../../common/auth/auth.types';
import { periodLabel, periodsOverlap } from './payroll.module';

describe('periodos de pago', () => {
  it('genera la etiqueta del mes completo y de cada quincena', () => {
    expect(periodLabel('2026-11', 'MENSUAL')).toBe('Noviembre 2026');
    expect(periodLabel('2026-11', 'QUINCENA_1')).toBe('1ra quincena Noviembre 2026');
    expect(periodLabel('2026-09', 'QUINCENA_2')).toBe('2da quincena Septiembre 2026');
  });

  it('las etiquetas caben en la columna period (30 caracteres)', () => {
    expect(periodLabel('2026-09', 'QUINCENA_2').length).toBeLessThanOrEqual(30);
  });

  it('el mes completo choca con cualquier quincena y una quincena consigo misma', () => {
    expect(periodsOverlap('MENSUAL', 'QUINCENA_1')).toBe(true);
    expect(periodsOverlap('QUINCENA_2', 'MENSUAL')).toBe(true);
    expect(periodsOverlap('QUINCENA_1', 'QUINCENA_1')).toBe(true);
  });

  it('la 1ra y la 2da quincena del mismo mes no chocan', () => {
    expect(periodsOverlap('QUINCENA_1', 'QUINCENA_2')).toBe(false);
  });
});

describe('tope de descuento manual por cargo', () => {
  it('gerencia no tiene tope, recepcion usa el configurado y el mecanico no puede descontar', () => {
    expect(maxManualDiscount(UserRole.SUPER_USUARIO, 15)).toBe(100);
    expect(maxManualDiscount(UserRole.ADMINISTRADOR, 15)).toBe(100);
    expect(maxManualDiscount(UserRole.RECEPCIONISTA, 15)).toBe(15);
    expect(maxManualDiscount(UserRole.MECANICO, 15)).toBe(0);
  });
});
