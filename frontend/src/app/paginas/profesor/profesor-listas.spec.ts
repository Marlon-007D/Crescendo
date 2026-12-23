import { ComponentFixture } from '@angular/core/testing';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import {
  aviso, boton, conSesionDe, elegir, escribir, fallar, montar, peticion, preparar, pulsar, responder, texto, textos, todos, uno, url,
} from '../../../pruebas/utiles';
import { AlumnosCurso } from './alumnos-curso';
import { MisCursos } from './mis-cursos';
import { CursoFila } from './profesor-api';
import { ResumenProfesor } from './resumen-profesor';

const LISTA = '/api/profesor/cursos';
const fila = (n: number, cambios: Partial<CursoFila> = {}): CursoFila => ({
  id: `c${n}`, titulo: `Curso ${n}`, instrumento: { slug: 'piano', nombre: 'Piano' }, nivel: 'Inicial', estado: 'BORRADOR', acceso: 'GRATIS',
  clases: n, profesor: null, actualizadoEn: `2026-03-0${n}T12:00:00Z`, ...cambios,
});

describe('Mis cursos (docente)', () => {
  let f: ComponentFixture<MisCursos>;
  beforeEach(async () => {
    preparar();
    await conSesionDe('PROFESOR');
  });

  it('enseña cada curso con su estado y el enlace a su editor', async () => {
    f = await montar(MisCursos);
    await responder('GET', LISTA, [fila(1), fila(2, { estado: 'PUBLICADO', acceso: 'SUSCRIPTORES' })]);
    expect(textos(f, '.insignia-estado')).toEqual(['Borrador', 'Publicado']);
    expect(textos(f, '.datos')[0]).toContain('1 clase · Gratis · editado 1 mar 2026');
    expect(textos(f, '.datos')[1]).toContain('2 clases · Solo suscriptores');
    expect(boton(f, 'Editar Curso 2').getAttribute('href')).toBe('/profesor/cursos/c2');
  });

  it('crea uno y va directo a su editor', async () => {
    f = await montar(MisCursos);
    await responder('GET', LISTA, []);
    expect(texto(uno(f, '.vacio'))).toContain('Todavía no tienes cursos');
    await pulsar(boton(f, 'Nuevo curso'));
    await responder('GET', '/api/catalogo', { instrumentos: [{ slug: 'piano', nombre: 'Piano', resumen: '', cursos: [] }] });
    expect(document.activeElement).toBe(uno(f, '#nuevo-instrumento'));
    await elegir(uno(f, '#nuevo-instrumento'), 'piano');
    await elegir(uno(f, '#nuevo-nivel'), 'Inicial');
    await escribir(uno(f, '#nuevo-titulo'), 'Primeras notas');
    await escribir(uno(f, '#nuevo-descripcion'), 'Diez caracteres o más');
    await pulsar(boton(f, 'Crear curso'));
    await responder('POST', LISTA, { id: 'c9' });
    expect(url()).toBe('/profesor/cursos/c9');
    expect(TestBed.inject(Location).getState()).toMatchObject({ aviso: 'Curso creado como borrador. Añade su primera clase.' });
  });

  it('cancelar devuelve el foco a «Nuevo curso»', async () => {
    f = await montar(MisCursos);
    await responder('GET', LISTA, [fila(1)]);
    await pulsar(boton(f, 'Nuevo curso'));
    await pulsar(boton(f, 'Cancelar'));
    expect(document.activeElement).toBe(boton(f, 'Nuevo curso'));
  });

  it('enseña una vez el aviso con el que se llega (curso borrado)', async () => {
    history.replaceState({ aviso: 'Curso «Uno» borrado.' }, '');
    f = await montar(MisCursos);
    expect(texto(uno(f, '.anuncio'))).toContain('Curso «Uno» borrado.');
    expect((history.state as { aviso?: string }).aviso).toBeUndefined();
  });

  it('un fallo se explica y se puede reintentar', async () => {
    f = await montar(MisCursos);
    await fallar('GET', LISTA, 500);
    expect(aviso(f)).toContain('No se han podido cargar tus cursos.');
    await pulsar(boton(f, 'Reintentar'));
    await responder('GET', LISTA, [fila(1)]);
    expect(todos(f, '.curso')).toHaveLength(1);
  });
});

describe('Resumen (docente)', () => {
  let f: ComponentFixture<ResumenProfesor>;
  beforeEach(async () => {
    preparar();
    await conSesionDe('PROFESOR');
    f = await montar(ResumenProfesor);
  });

  it('cuenta sus cursos y clases, y enseña los tres últimos editados', async () => {
    await responder('GET', LISTA, [fila(1), fila(4, { estado: 'PUBLICADO' }), fila(2, { clases: 0 }), fila(3)]);
    expect(textos(f, '.tarjeta')).toEqual(['1Curso publicado', '3Cursos en borrador', '8Clases en total']);
    expect(textos(f, '.reciente-titulo')).toEqual(['Curso 4', 'Curso 3', 'Curso 2']);
    expect(texto(uno(f, '.info'))).toContain('Un curso no tiene clases todavía');
  });

  it('sin cursos, invita a crear el primero', async () => {
    await responder('GET', LISTA, []);
    expect(boton(f, 'Ir a mis cursos').getAttribute('href')).toBe('/profesor/cursos');
    expect(todos(f, '.tarjeta')).toHaveLength(0);
  });

  it('un fallo se explica y se puede reintentar', async () => {
    await fallar('GET', LISTA, 0);
    expect(aviso(f)).toContain('No se ha podido cargar el resumen.');
    await pulsar(boton(f, 'Reintentar'));
    await peticion('GET', LISTA);
  });
});

describe('Alumnos de un curso', () => {
  let f: ComponentFixture<AlumnosCurso>;
  const RUTA = '/api/profesor/cursos/c1/alumnos';
  const alumno = (nombre: string, porcentaje: number) => ({ nombre, vistas: 1, porcentaje, ultimaVista: '2026-03-02T12:00:00Z' });
  beforeEach(async () => {
    preparar();
    f = await montar(AlumnosCurso, { id: 'c1' });
  });

  it('calcula el avance medio y cuántos han terminado', async () => {
    await responder('GET', RUTA, { cursoId: 'c1', cursoTitulo: 'Curso uno', totalClases: 3, alumnos: [alumno('Ana', 100), alumno('Luis', 33), alumno('Eva', 66)] });
    expect(textos(f, '.tarjeta')).toEqual(['3Alumnos', '66 %Avance medio', '1Lo ha terminado']);
    expect(textos(f, 'tbody tr')[1]).toBe('Luis1 de 333 %2 mar 2026');
  });

  it('sin alumnos el avance medio es 0, no un error', async () => {
    await responder('GET', RUTA, { cursoId: 'c1', cursoTitulo: 'Curso uno', totalClases: 3, alumnos: [] });
    expect(textos(f, '.cifra')).toEqual(['0', '0 %', '0']);
    expect(texto(uno(f, '.vacio'))).toContain('Todavía no hay alumnos');
  });

  it.each([
    [404, 'No existe ese curso o no es tuyo.'],
    [403, 'Este curso es de otro docente.'],
    [500, 'No se han podido cargar los alumnos.'],
  ])('un %i se explica', async (estado, mensaje) => {
    await fallar('GET', RUTA, estado);
    expect(aviso(f)).toContain(mensaje);
    await pulsar(boton(f, 'Reintentar'));
    await peticion('GET', RUTA);
  });

  it('la respuesta del curso anterior no pisa a la del nuevo', async () => {
    const vieja = await peticion('GET', RUTA);
    f.componentRef.setInput('id', 'c2');
    await responder('GET', '/api/profesor/cursos/c2/alumnos', { cursoId: 'c2', cursoTitulo: 'Curso dos', totalClases: 1, alumnos: [] });
    vieja.flush({ cursoId: 'c1', cursoTitulo: 'Curso uno', totalClases: 1, alumnos: [] });
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    expect(texto(uno(f, 'h1'))).toBe('Curso dos');
  });
});
