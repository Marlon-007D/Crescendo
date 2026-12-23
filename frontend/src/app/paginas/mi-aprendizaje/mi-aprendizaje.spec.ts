import { ComponentFixture } from '@angular/core/testing';
import { CursoIniciado, MiAprendizajeDatos } from '../../datos/aprendizaje-api';
import { MiSuscripcion } from '../../datos/suscripcion-api';
import {
  aviso, boton, conSesionDe, fallar, hayBoton, montar, preparar, pulsar, responder, sinPeticiones, texto, textos, todos, uno,
} from '../../../pruebas/utiles';
import { MiAprendizaje } from './mi-aprendizaje';

const PIANO = { slug: 'piano', nombre: 'Piano' };
const curso = (n: number, vistas: number, total = 4): CursoIniciado => ({
  id: `c${n}`, titulo: `Curso ${n}`, nivel: 'Inicial', instrumento: PIANO, totalClases: total, vistas, porcentaje: Math.floor((vistas * 100) / total),
  completado: vistas === total, ultimaVista: { id: 'k', titulo: 'La anterior', vistaEn: '2026-01-01T00:00:00Z' },
  proxima: vistas === total ? null : { id: `k${n}`, titulo: `Siguiente de ${n}` },
});
const datos = (cursos: CursoIniciado[]): MiAprendizajeDatos => {
  const c = cursos.find((x) => x.proxima);
  return { cursos, continuar: c ? { claseId: c.proxima!.id, titulo: c.proxima!.titulo, cursoId: c.id, cursoTitulo: c.titulo, instrumento: PIANO } : null };
};

describe('Mi aprendizaje', () => {
  let f: ComponentFixture<MiAprendizaje>;
  beforeEach(async () => {
    preparar();
    await conSesionDe('ESTUDIANTE');
  });
  async function abrir(d: MiAprendizajeDatos, vista: 'inicio' | 'cursos' = 'inicio', s: MiSuscripcion = { estado: 'ninguna' }): Promise<void> {
    f = await montar(MiAprendizaje, { vista });
    await responder('GET', '/api/mi-aprendizaje', d);
    if (vista === 'inicio') await responder('GET', '/api/suscripcion', s);
  }

  describe('Inicio', () => {
    it('el botón grande lleva a la próxima clase y debajo solo salen los cursos a medias', async () => {
      await abrir(datos([curso(1, 1), curso(2, 4)]));
      expect(texto(uno(f, '.saludo'))).toBe('Hola, Persona de prueba.');
      const c = uno(f, 'a.continuar');
      expect(c.getAttribute('href')).toBe('/estudiante/clases/k1');
      expect(texto(c)).toContain('Curso 1 · Piano');
      expect(textos(f, '.curso-titulo')).toEqual(['Curso 1']);
      expect(boton(f, 'Ver todos mis cursos (1 terminados)').getAttribute('href')).toBe('/estudiante/cursos');
    });

    it('con todo terminado lo celebra, sin botón de continuar', async () => {
      await abrir(datos([curso(1, 4)]));
      expect(todos(f, 'a.continuar, .curso')).toHaveLength(0);
      expect(texto(uno(f, '.terminados'))).toContain('Has terminado todos los cursos');
    });

    it('sin progreso invita a empezar por el piano', async () => {
      await abrir(datos([]));
      expect(texto(uno(f, '.vacio'))).toContain('Aún no has empezado ningún curso');
      expect(boton(f, 'Ver los cursos de piano').getAttribute('href')).toBe('/estudiante/explorar/piano');
    });
  });

  describe('Mis cursos', () => {
    it('enseña todos con su avance; los terminados, sin clase siguiente', async () => {
      await abrir(datos([curso(1, 1), curso(2, 4)]), 'cursos');
      const [a, b] = todos(f, '.curso');
      expect(texto(a.querySelector('.cifras'))).toBe('25 % · 1 de 4 clases');
      expect(uno(a, '[role=progressbar]').getAttribute('aria-valuetext')).toBe('1 de 4 clases vistas (25 %)');
      expect(uno(a, '.relleno').style.width).toBe('25%');
      expect(uno(a, 'a.siguiente').getAttribute('href')).toBe('/estudiante/clases/k1');
      expect(uno(a, 'a.ver-plan').getAttribute('href')).toBe('/estudiante/cursos/c1');
      expect(texto(b)).toContain('Curso completado');
      expect(b.querySelector('a.siguiente')).toBeNull();
      await sinPeticiones(); // la suscripción solo se pide en Inicio
    });
  });

  describe('tu suscripción', () => {
    const plan = { id: 'p', nombre: 'Mensual', instrumento: 'piano' };
    // instantes que en América todavía son el día anterior: las fechas son días UTC
    const inicio = '2026-03-01T01:00:00Z';
    const fin = '2026-04-01T01:00:00Z';

    it.each<[MiSuscripcion, string, boolean]>([
      [{ estado: 'vigente', plan, inicio, fin }, 'Activa · plan de piano mensual Vence el 1 de abril de 2026.', false],
      [{ estado: 'programada', plan, inicio, fin }, 'Programada · plan de piano mensual Empieza el 1 de marzo de 2026 y vence el 1 de abril de 2026.', false],
      [{ estado: 'vencida', plan, inicio, fin }, 'Vencida Venció el 1 de abril de 2026.', true],
      [{ estado: 'cancelada', plan, inicio, fin }, 'Cancelada Sigues teniendo la primera clase', true],
      [{ estado: 'pendiente', plan }, 'Pendiente de confirmar Te avisaremos', false],
      [{ estado: 'ninguna' }, 'Sin suscripción Puedes abrir la primera clase', true],
    ])('$estado', async (s, esperado, ofrecePlanes) => {
      await abrir(datos([]), 'inicio', s);
      const t = todos(f, 'section.suscripcion p').map(texto).join(' ');
      expect(t).toContain(esperado);
      expect(hayBoton(f, 'Ver los planes')).toBe(ofrecePlanes);
    });

    it('si no se puede consultar, el progreso se ve igual', async () => {
      f = await montar(MiAprendizaje);
      await fallar('GET', '/api/suscripcion', 500);
      await responder('GET', '/api/mi-aprendizaje', datos([curso(1, 1)]));
      expect(todos(f, 'section.suscripcion')).toHaveLength(0);
      expect(textos(f, '.curso-titulo')).toEqual(['Curso 1']);
      expect(aviso(f)).toBeNull();
    });
  });

  it('un fallo al cargar el progreso se explica y se puede reintentar', async () => {
    f = await montar(MiAprendizaje, { vista: 'cursos' });
    await fallar('GET', '/api/mi-aprendizaje', 0);
    expect(aviso(f)).toContain('No se ha podido cargar tu progreso.');
    await pulsar(boton(f, 'Reintentar'));
    await responder('GET', '/api/mi-aprendizaje', datos([curso(1, 1)]));
    expect(todos(f, '.curso')).toHaveLength(1);
  });
});
