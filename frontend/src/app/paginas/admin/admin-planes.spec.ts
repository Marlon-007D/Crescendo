import { aCentavos, aTexto } from './admin-planes';

describe('montos de /admin/planes', () => {
  it('pasa dólares a centavos con punto o coma', () => {
    expect(aCentavos('29.99')).toBe(2999);
    expect(aCentavos('29,9')).toBe(2990);
    expect(aCentavos(' 15 ')).toBe(1500);
    expect(aCentavos('')).toBe(0);
  });

  it('rechaza negativos, más de 2 decimales, texto y más de 100000 USD', () => {
    expect(aCentavos('-1')).toBeNull();
    expect(aCentavos('1.999')).toBeNull();
    expect(aCentavos('abc')).toBeNull();
    expect(aCentavos('100000.01')).toBeNull();
    expect(aCentavos('100000')).toBe(10_000_000);
  });

  it('muestra los centavos como dólares y 0 como vacío', () => {
    expect(aTexto(2999)).toBe('29.99');
    expect(aTexto(1500)).toBe('15.00');
    expect(aTexto(5)).toBe('0.05');
    expect(aTexto(0)).toBe('');
    expect(aTexto(undefined)).toBe('');
  });
});
