import { boton, montar, preparar, pulsar, texto, textos, todos, uno } from '../../../pruebas/utiles';
import { Ayuda } from './ayuda';
import { Recursos } from './recursos';

describe('Ayuda', () => {
  it('cada pregunta abre su respuesta, sin cerrar las demás', async () => {
    const f = await montar(Ayuda);
    const botones = todos(f, '.pregunta button');
    const respuesta = (b: HTMLElement) => document.getElementById(b.getAttribute('aria-controls')!)!;
    const abiertas = () => botones.map((b) => [b.getAttribute('aria-expanded') === 'true', !respuesta(b).hidden]);
    expect(abiertas().flat()).not.toContain(true);
    await pulsar(botones[0]);
    await pulsar(botones[2]);
    expect(abiertas()).toEqual([[true, true], [false, false], [true, true], [false, false]]);
    expect(respuesta(botones[0]).getAttribute('aria-labelledby')).toBe(botones[0].id);
    await pulsar(botones[0]);
    expect(abiertas()[0]).toEqual([false, false]);
  });

  it('el contacto sin confirmar va entre corchetes, no inventado', async () => {
    const f = await montar(Ayuda);
    for (const t of textos(f, '#contacto dd')) expect(t).toMatch(/^\[.+\]$/);
  });
});

describe('Recursos', () => {
  it('lo que aún no existe dice «Próximamente» y no enlaza a nada', async () => {
    preparar();
    const f = await montar(Recursos);
    expect(textos(f, '.nombre')).toEqual(['Afinador', 'Canciones', 'Tutoriales']);
    for (const t of todos(f, '.tarjeta')) {
      expect(texto(uno(t, '.insignia'))).toBe('Próximamente');
      expect(todos(t, 'a, button')).toHaveLength(0);
    }
    expect(boton(f, 'Únete a la lista de espera').getAttribute('href')).toBe('/registro');
  });
});
