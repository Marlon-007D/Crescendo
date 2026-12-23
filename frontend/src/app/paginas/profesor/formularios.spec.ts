import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture } from '@angular/core/testing';
import {
  asentar, aviso, boton, elegir, errorDe, escribir, fallar, hayBoton, montar, preparar, pulsar, responder, salirDe, texto, textos, uno,
} from '../../../pruebas/utiles';
import { FormClase } from './form-clase';
import { FormCurso } from './form-curso';
import { FormReunion } from './form-reunion';
import { FormUnidad } from './form-unidad';

/** Un guardado que la prueba termina cuando quiere, bien o mal. */
function guardado<T>() {
  const recibidos: T[] = [];
  let bien!: () => void;
  let mal!: (e: unknown) => void;
  const accion = (d: T) => {
    recibidos.push(d);
    return new Promise<void>((r, x) => ([bien, mal] = [r, x]));
  };
  return {
    recibidos,
    accion,
    terminar: async () => (bien(), asentar()),
    rechazar: async (status: number, error: unknown = {}) => (mal(new HttpErrorResponse({ status, error })), asentar()),
  };
}

const enviar = (f: ComponentFixture<unknown>) => pulsar(uno(f, 'button[type=submit]'));
const boton1 = (f: ComponentFixture<unknown>) => uno(f, 'button[type=submit]');

describe('Formulario de clase', () => {
  let f: ComponentFixture<FormClase>;
  let g: ReturnType<typeof guardado<unknown>>;
  const campo = (id: string) => uno<HTMLInputElement>(f, `#c-${id}`);
  async function abrir(entradas: Record<string, unknown> = {}): Promise<void> {
    preparar();
    g = guardado();
    f = await montar(FormClase, { prefijo: 'c', accion: g.accion, ...entradas });
  }

  it('solo el título es obligatorio: sin él no se guarda y el foco va ahí', async () => {
    await abrir();
    await enviar(f);
    expect(errorDe(campo('titulo'))).toBe('Escribe el título.');
    expect(document.activeElement).toBe(campo('titulo'));
    expect(['descripcion', 'objetivos', 'video', 'duracion'].map((c) => errorDe(campo(c)))).toEqual([null, null, null, null]);
    expect(g.recibidos).toEqual([]);
  });

  it.each([
    ['descripcion', '<b>hola</b>', 'No se admite HTML: quita los signos < y >.'],
    ['descripcion', 'a'.repeat(8001), 'El texto de la clase puede tener como máximo 8000 caracteres (tiene 8001).'],
    ['objetivos', 'a'.repeat(1001), 'Los objetivos pueden tener como máximo 1000 caracteres (tiene 1001).'],
    ['video', 'https://vimeo.com/1', 'El enlace tiene que ser de un video de YouTube'],
    ['duracion', '0', 'La duración es un número de minutos entre 1 y 600.'],
    ['duracion', '601', 'La duración es un número de minutos entre 1 y 600.'],
    ['duracion', '1e2', 'La duración es un número de minutos entre 1 y 600.'],
    ['duracion', '-5', 'La duración es un número de minutos entre 1 y 600.'],
  ])('no guarda con %s = %.12s', async (id, valor, mensaje) => {
    await abrir();
    await escribir(campo('titulo'), 'Las notas');
    await escribir(campo(id), valor);
    expect(errorDe(campo(id))).toBeNull();
    await salirDe(campo(id));
    expect(errorDe(campo(id))).toContain(mensaje);
    await enviar(f);
    expect(document.activeElement).toBe(campo(id));
    expect(g.recibidos).toEqual([]);
  });

  it('guarda una vez, con los textos recortados y lo vacío como «sin valor»', async () => {
    await abrir();
    await escribir(campo('titulo'), '  Las notas ');
    await enviar(f);
    expect(texto(boton1(f))).toBe('Guardando…');
    await enviar(f);
    expect(g.recibidos).toEqual([{ titulo: 'Las notas', descripcion: '', objetivos: '', videoUrl: '', duracionMin: null, acceso: null }]);
    await g.terminar();
    expect(texto(boton1(f))).toBe('Añadir clase');
  });

  it('al editar parte de lo guardado, también con su acceso propio', async () => {
    const inicial = { titulo: 'Las notas', descripcion: 'Texto', objetivos: 'Leer', videoUrl: 'https://youtu.be/dQw4w9WgXcQ', duracionMin: 12, acceso: 'GRATIS' };
    await abrir({ inicial, accesoCurso: 'SUSCRIPTORES' });
    const acceso = uno<HTMLSelectElement>(f, '#c-acceso');
    expect(texto(acceso.selectedOptions[0])).toBe('Gratis');
    expect(texto(acceso.options[0])).toBe('Igual que el curso (Solo suscriptores)');
    await escribir(campo('duracion'), '600');
    await elegir(acceso, '');
    await enviar(f);
    expect(g.recibidos).toEqual([{ ...inicial, duracionMin: 600, acceso: null }]);
  });

  it('cuenta los caracteres del texto como el servidor', async () => {
    await abrir();
    await escribir(campo('descripcion'), ' 🎹 hola ');
    expect(texto(uno(f, '#c-descripcion-cuenta'))).toBe('6 de 8000 caracteres');
  });

  it('un error del servidor va a su campo, con el foco, y se borra al corregirlo', async () => {
    await abrir();
    await escribir(campo('titulo'), 'Las notas');
    await enviar(f);
    await g.rechazar(400, { errores: { duracionMin: 'No vale.' } });
    expect(errorDe(campo('duracion'))).toBe('No vale.');
    expect(document.activeElement).toBe(campo('duracion'));
    await escribir(campo('duracion'), '10');
    expect(errorDe(campo('duracion'))).toBeNull();
  });

  it('un fallo que no es de un campo sale en el aviso y no borra lo escrito', async () => {
    await abrir();
    await escribir(campo('titulo'), 'Las notas');
    await enviar(f);
    await g.rechazar(409, { detail: 'El curso ha cambiado.' });
    expect(aviso(f)).toBe('El curso ha cambiado.');
    expect(document.activeElement).toBe(uno(f, '[role=alert]'));
    expect(campo('titulo').value).toBe('Las notas');
  });
});

describe('Formulario de unidad', () => {
  let f: ComponentFixture<FormUnidad>;
  let g: ReturnType<typeof guardado<unknown>>;
  const campo = (id: string) => uno<HTMLInputElement>(f, `#u-${id}`);
  beforeEach(async () => {
    preparar();
    g = guardado();
    f = await montar(FormUnidad, { prefijo: 'u', accion: g.accion });
  });

  it('exige un título de al menos 3 caracteres', async () => {
    await enviar(f);
    expect(errorDe(campo('titulo'))).toBe('Escribe el título de la unidad.');
    await escribir(campo('titulo'), 'ab');
    expect(errorDe(campo('titulo'))).toContain('al menos 3');
    expect(document.activeElement).toBe(campo('titulo'));
    expect(g.recibidos).toEqual([]);
  });

  it('no admite una descripción con HTML ni de más de 1000 caracteres', async () => {
    await escribir(campo('titulo'), 'Postura');
    await escribir(campo('descripcion'), 'a'.repeat(1001));
    await salirDe(campo('descripcion'));
    expect(errorDe(campo('descripcion'))).toContain('como máximo 1000');
    await escribir(campo('descripcion'), '<i>');
    await enviar(f);
    expect(document.activeElement).toBe(campo('descripcion'));
    expect(g.recibidos).toEqual([]);
  });

  it('guarda una vez y enseña los errores del servidor', async () => {
    await escribir(campo('titulo'), ' Postura ');
    await enviar(f);
    await enviar(f);
    expect(g.recibidos).toEqual([{ titulo: 'Postura', descripcion: '' }]);
    await g.rechazar(400, { errores: { descripcion: 'No vale.' } });
    expect(errorDe(campo('descripcion'))).toBe('No vale.');
    expect(document.activeElement).toBe(campo('descripcion'));
    await enviar(f);
    await g.rechazar(0);
    expect(aviso(f)).toContain('Comprueba tu conexión');
    expect(texto(boton1(f))).toBe('Añadir unidad');
  });

  it('se puede editar una y cancelar', async () => {
    let cancelado = 0;
    f.componentInstance.cancelado.subscribe(() => cancelado++);
    f.componentRef.setInput('inicial', { titulo: 'Postura', descripcion: 'Espalda' });
    await asentar();
    expect([campo('titulo').value, campo('descripcion').value]).toEqual(['Postura', 'Espalda']);
    await pulsar(boton(f, 'Cancelar'));
    expect(cancelado).toBe(1);
    expect(g.recibidos).toEqual([]);
  });
});

describe('Formulario de la reunión semanal', () => {
  let f: ComponentFixture<FormReunion>;
  let g: ReturnType<typeof guardado<unknown>>;
  const campo = (id: string) => uno<HTMLInputElement>(f, `#reunion-${id}`);
  const enZona = (timeZone: string) =>
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
  async function abrir(actual: unknown = null, zona = 'America/Lima'): Promise<void> {
    enZona(zona);
    preparar();
    g = guardado();
    f = await montar(FormReunion, { accion: g.accion, actual });
  }

  it('una nueva empieza con la zona del dispositivo; si no se conoce, hay que elegirla', async () => {
    await abrir();
    expect(campo('zona').value).toBe('America/Lima');
    await abrirOtra('Zona/Rara');
    expect(texto(uno<HTMLSelectElement>(f, '#reunion-zona').selectedOptions[0])).toBe('Elige la zona');
    await escribir(campo('url'), 'https://zoom.us/j/1');
    await escribir(campo('horario'), 'Jueves a las 19:00');
    await enviar(f);
    expect(errorDe(campo('zona'))).toBe('Elige la zona horaria de la reunión.');
    expect(document.activeElement).toBe(campo('zona'));
    expect(g.recibidos).toEqual([]);
  });
  async function abrirOtra(zona: string): Promise<void> {
    enZona(zona);
    f = await montar(FormReunion, { accion: g.accion });
  }

  it.each([
    ['', 'Pega el enlace de la reunión de Google Meet o de Zoom.'],
    ['http://meet.google.com/abc-defg-hij', 'El enlace tiene que ser https de Google Meet'],
    ['https://malo.test/abc-defg-hij', 'El enlace tiene que ser https de Google Meet'],
  ])('no guarda el enlace %j', async (url, mensaje) => {
    await abrir();
    await escribir(campo('horario'), 'Jueves a las 19:00');
    await escribir(campo('url'), url);
    await enviar(f);
    expect(errorDe(campo('url'))).toContain(mensaje);
    expect(document.activeElement).toBe(campo('url'));
    expect(g.recibidos).toEqual([]);
  });

  it('exige el día y la hora', async () => {
    await abrir();
    await escribir(campo('url'), 'https://zoom.us/j/1');
    await enviar(f);
    expect(errorDe(campo('horario'))).toBe('Escribe el día y la hora.');
    expect(document.activeElement).toBe(campo('horario'));
  });

  it('guarda una vez, con la zona elegida', async () => {
    await abrir();
    expect(hayBoton(f, 'Quitar la reunión')).toBe(false);
    await escribir(campo('url'), ' https://meet.google.com/abc-defg-hij ');
    await escribir(campo('horario'), ' Jueves a las 19:00 ');
    await elegir(campo('zona'), 'Europe/Madrid');
    expect(texto(boton1(f))).toBe('Añadir reunión');
    await enviar(f);
    await enviar(f);
    expect(g.recibidos).toEqual([{ url: 'https://meet.google.com/abc-defg-hij', horario: 'Jueves a las 19:00', zona: 'Europe/Madrid' }]);
    await g.rechazar(400, { errores: { horario: 'No vale.' } });
    expect(errorDe(campo('horario'))).toBe('No vale.');
    await enviar(f);
    await g.rechazar(500);
    expect(aviso(f)).toContain('Algo ha fallado en el servidor');
  });

  it('la guardada se puede cambiar o quitar, y al recargarse no arrastra errores', async () => {
    const actual = { url: 'https://zoom.us/j/1', horario: 'Lunes a las 10:00', zona: 'Europe/Madrid' };
    await abrir(actual);
    expect([campo('url').value, campo('horario').value, campo('zona').value]).toEqual(Object.values(actual));
    expect(texto(boton1(f))).toBe('Guardar reunión');
    let quitar = 0;
    f.componentInstance.quitar.subscribe(() => quitar++);
    await pulsar(boton(f, 'Quitar la reunión'));
    expect(quitar).toBe(1);
    await escribir(campo('horario'), '');
    await enviar(f);
    expect(errorDe(campo('horario'))).not.toBeNull();
    f.componentRef.setInput('actual', null);
    await asentar();
    expect(campo('url').value).toBe('');
    expect(errorDe(campo('horario'))).toBeNull();
  });
});

describe('Formulario de curso', () => {
  let f: ComponentFixture<FormCurso>;
  let g: ReturnType<typeof guardado<unknown>>;
  const campo = (id: string) => uno<HTMLInputElement>(f, `#curso-${id}`);
  const PIANO = { slug: 'piano', nombre: 'Piano', resumen: '', cursos: [] };
  beforeEach(async () => {
    preparar();
    g = guardado();
    f = await montar(FormCurso, { accion: g.accion });
  });

  it('dice todo lo que falta y enfoca el primero', async () => {
    await responder('GET', '/api/catalogo', { instrumentos: [PIANO] });
    await enviar(f);
    expect(['instrumento', 'nivel', 'titulo', 'descripcion'].map((c) => errorDe(campo(c)))).toEqual([
      'Elige el instrumento.', 'Elige el nivel.', 'Escribe el título.', 'Escribe la descripción.',
    ]);
    expect(document.activeElement).toBe(campo('instrumento'));
    expect(g.recibidos).toEqual([]);
  });

  it('crea el curso con lo elegido y recortado', async () => {
    await responder('GET', '/api/catalogo', { instrumentos: [PIANO] });
    await elegir(campo('instrumento'), 'piano');
    await elegir(campo('nivel'), 'Básico');
    await escribir(campo('titulo'), ' Primeras piezas ');
    await escribir(campo('descripcion'), 'corta');
    await enviar(f);
    expect(errorDe(campo('descripcion'))).toContain('al menos 10');
    expect(document.activeElement).toBe(campo('descripcion'));
    await escribir(campo('descripcion'), 'Tocar con las dos manos.');
    await pulsar(uno(f, 'input[value=SUSCRIPTORES]'));
    await enviar(f);
    expect(texto(boton1(f))).toBe('Creando…');
    await enviar(f);
    expect(g.recibidos).toEqual([
      { instrumento: 'piano', nivel: 'Básico', titulo: 'Primeras piezas', descripcion: 'Tocar con las dos manos.', acceso: 'SUSCRIPTORES' },
    ]);
    await g.rechazar(400, { errores: { titulo: 'Ya tienes un curso con ese título.' } });
    expect(errorDe(campo('titulo'))).toBe('Ya tienes un curso con ese título.');
    expect(document.activeElement).toBe(campo('titulo'));
    await enviar(f);
    await g.rechazar(403, { detail: 'No puedes crear cursos.' });
    expect(aviso(f)).toBe('No puedes crear cursos.');
  });

  it('al editar, la lista enseña el instrumento del curso aunque los instrumentos lleguen después', async () => {
    f.componentRef.setInput('inicial', { instrumento: 'piano', nivel: 'Intermedio', titulo: 'Uno', descripcion: 'x'.repeat(10), acceso: 'GRATIS' });
    await asentar();
    await responder('GET', '/api/catalogo', { instrumentos: [{ ...PIANO, slug: 'violin', nombre: 'Violín' }, PIANO] });
    expect([campo('instrumento').value, campo('nivel').value]).toEqual(['piano', 'Intermedio']);
  });

  it('si no llegan los instrumentos, el formulario sigue en pie y no deja enviar sin uno', async () => {
    await fallar('GET', '/api/catalogo', 500);
    expect(textos(f, '#curso-instrumento option')).toEqual(['Elige…']);
    await enviar(f);
    expect(errorDe(campo('instrumento'))).toBe('Elige el instrumento.');
  });

  it('dice lo que de verdad hace cada acceso', () => {
    expect(texto(uno(f, '#curso-acceso-nota'))).toContain('con «Solo suscriptores» hace falta una suscripción vigente');
  });
});
