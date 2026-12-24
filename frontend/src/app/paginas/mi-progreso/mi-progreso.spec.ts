import { inicioVideo } from '../clase/clase';
import { agruparPorDia } from './mi-progreso';

describe('progreso del estudiante', () => {
  it('retoma el video 3 s antes, y desde el principio si no pasó de 10 s', () => {
    expect(inicioVideo(0)).toBe(0);
    expect(inicioVideo(10)).toBe(0);
    expect(inicioVideo(130)).toBe(127);
    expect(inicioVideo(-5)).toBe(0);
    expect(inicioVideo(1.5)).toBe(0);
  });

  it('agrupa el historial por día sin cambiar el orden', () => {
    const g = agruparPorDia([
      { cuando: '2026-12-20T15:00:00Z', id: 'a' },
      { cuando: '2026-12-20T14:00:00Z', id: 'b' },
      { cuando: '2026-12-18T14:00:00Z', id: 'c' },
    ]);
    expect(g.map((x) => x.entradas.map((e) => e.id))).toEqual([['a', 'b'], ['c']]);
  });
});
