import { paginasVisibles } from './paginas-visibles';

describe('paginasVisibles', () => {
  it.each([
    [0, 1, [0]],
    [3, 7, [0, 1, 2, 3, 4, 5, 6]],
    [0, 20, [0, 1, 2, 3, 4, null, 19]],
    [3, 20, [0, 1, 2, 3, 4, null, 19]],
    [4, 20, [0, null, 3, 4, 5, null, 19]],
    [9, 20, [0, null, 8, 9, 10, null, 19]],
    [15, 20, [0, null, 14, 15, 16, null, 19]],
    [16, 20, [0, null, 15, 16, 17, 18, 19]],
    [19, 20, [0, null, 15, 16, 17, 18, 19]],
  ])('página %i de %i → %j', (actual, total, esperado) => {
    expect(paginasVisibles(actual, total)).toEqual(esperado);
  });

  it('con cualquier total: caben en la fila, incluyen la actual y los extremos, y «…» nunca esconde una sola página', () => {
    for (let total = 1; total <= 40; total++) {
      for (let actual = 0; actual < total; actual++) {
        const r = paginasVisibles(actual, total);
        const caso = `${actual} de ${total}: ${JSON.stringify(r)}`;
        expect(r.length, caso).toBeLessThanOrEqual(7);
        expect([r[0], r.at(-1)], caso).toEqual([0, total - 1]);
        expect(r, caso).toContain(actual);
        r.forEach((n, i) => {
          if (i === 0) return;
          if (n === null) expect((r[i + 1] as number) - (r[i - 1] as number), caso).toBeGreaterThan(2);
          else if (r[i - 1] !== null) expect(n - (r[i - 1] as number), caso).toBe(1);
        });
      }
    }
  });
});
