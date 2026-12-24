import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { conSesionDe, fallar, boton, montar, preparar, pulsar, responder, sinPeticiones, tecla, texto, textos, todos, uno } from '../pruebas/utiles';
import { ENLACES, ENLACES_ESTUDIANTE } from './datos/enlaces';
import { disponible } from './lanzamiento';
import { Catalogo } from './paginas/catalogo/catalogo';
import { InstrumentoPagina } from './paginas/instrumento/instrumento';
import { Planes } from './paginas/sitio/planes';
import { ProfesoresPagina } from './paginas/sitio/profesores';
import { SelectorInstrumento } from './portada/selector-instrumento';
import { TemaService } from './tema.service';
import { InstrumentoId } from './temas';

const instrumento = (slug: string, nombre: string) => ({
  slug, nombre, resumen: `Resumen de ${slug}`,
  cursos: [{ id: `c-${slug}`, titulo: `Curso de ${slug}`, nivel: 'Inicial', descripcion: '', clases: [
    { id: 'k1', titulo: 'Primera', nivel: 'Inicial', duracionMin: 50 }, { id: 'k2', titulo: 'Segunda', nivel: 'Inicial', duracionMin: 25 },
  ] }],
});

describe('Lanzamiento solo con piano', () => {
  it('solo el piano está abierto', () => {
    expect(['guitarra', 'violin', 'piano', 'arpa', ''].filter(disponible)).toEqual(['piano']);
  });

  describe('catálogo', () => {
    it('el piano va primero y es el único que se puede abrir; los demás, «Próximamente» y sin cifras', async () => {
      preparar();
      const f = await montar(Catalogo);
      await responder('GET', '/api/catalogo', { instrumentos: [instrumento('guitarra', 'Guitarra'), instrumento('violin', 'Violín'), instrumento('piano', 'Piano')] });
      expect(textos(f, '.nombre')).toEqual(['Piano', 'Guitarra', 'Violín']);
      expect(todos(f, 'a').map((a) => a.getAttribute('href'))).toEqual(['/instrumentos/piano']);
      expect(texto(uno(f, 'a .datos'))).toBe('1 cursos · 2 clases · 1 h 15 min');
      const proximas = textos(f, '.proxima');
      expect(proximas).toHaveLength(2);
      for (const p of proximas) {
        expect(p).toContain('Próximamente');
        expect(p).not.toMatch(/\d/);
      }
    });

    it('si no carga, se puede reintentar', async () => {
      preparar();
      const f = await montar(Catalogo);
      await fallar('GET', '/api/catalogo', 500);
      await pulsar(boton(f, 'Reintentar'));
      await responder('GET', '/api/catalogo', { instrumentos: [instrumento('piano', 'Piano')] });
      expect(textos(f, '.nombre')).toEqual(['Piano']);
    });
  });

  describe('página del instrumento', () => {
    const titulo = () => TestBed.inject(Title).getTitle();

    it('uno cerrado se anuncia sin pedir sus cursos y lleva al piano', async () => {
      preparar();
      const f = await montar(InstrumentoPagina, { slug: 'violin' });
      await sinPeticiones();
      expect(texto(uno(f, '.cabecera'))).toContain('Próximamente');
      expect(texto(uno(f, 'h1'))).toBe('Violín');
      expect(boton(f, 'Ver los cursos de piano').getAttribute('href')).toBe('/instrumentos/piano');
      expect(titulo()).toBe('Violín (próximamente) · Da Capo');
      expect(TestBed.inject(TemaService).guardado()).toBe('violin');
    });

    it('el piano enseña sus cursos con las cifras; sin sesión dice qué clase es abierta', async () => {
      preparar();
      const f = await montar(InstrumentoPagina, { slug: 'piano' });
      await responder('GET', '/api/instrumentos/piano', instrumento('piano', 'Piano'));
      expect(texto(uno(f, '.cifras'))).toBe('1 cursos · 2 clases · 1 h 15 min');
      expect(textos(f, '.acceso')).toEqual(['· Abierta', '· Con cuenta']);
      expect(todos(f, 'a.clase').map((a) => a.getAttribute('href'))).toEqual(['/clases/k1', '/clases/k2']);
      expect(todos(f, 'a.ver-plan')).toHaveLength(0);
      expect(titulo()).toBe('Piano · Da Capo');
    });

    it('dentro del módulo del estudiante enlaza al plan y no habla de crear cuenta', async () => {
      preparar({ proveedores: [{ provide: ENLACES, useValue: ENLACES_ESTUDIANTE }] });
      await conSesionDe('ESTUDIANTE');
      const f = await montar(InstrumentoPagina, { slug: 'piano' });
      await responder('GET', '/api/instrumentos/piano', instrumento('piano', 'Piano'));
      expect(todos(f, '.acceso')).toHaveLength(0);
      expect(uno(f, 'a.ver-plan').getAttribute('href')).toBe('/estudiante/cursos/c-piano');
      expect(uno(f, 'a.clase').getAttribute('href')).toBe('/estudiante/clases/k1');
    });

    it('uno que no existe', async () => {
      preparar();
      const f = await montar(InstrumentoPagina, { slug: 'arpa' });
      await fallar('GET', '/api/instrumentos/arpa', 404);
      expect(texto(uno(f, 'h1'))).toBe('No encontramos ese instrumento');
      expect(titulo()).toBe('Instrumento no encontrado · Da Capo');
      expect(TestBed.inject(TemaService).guardado()).toBe('piano'); // no toca el tema
    });
  });

  describe('selector de la portada', () => {
    let f: ComponentFixture<SelectorInstrumento>;
    let elegidos: InstrumentoId[];
    beforeEach(async () => {
      f = await montar(SelectorInstrumento, { valor: 'piano' });
      elegidos = [];
      f.componentInstance.cambio.subscribe((i) => {
        elegidos.push(i);
        f.componentRef.setInput('valor', i);
      });
    });
    const opciones = () => todos(f, '[role=radio]');

    it('el piano primero; los otros llevan «Próximamente» en su nombre', () => {
      expect(opciones().map(texto)).toEqual(['Piano', 'Guitarra, Próximamente', 'Violín, Próximamente']);
      expect(opciones().map((o) => o.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    });

    it('las flechas dan la vuelta, Inicio y Fin van a los extremos, y el foco acompaña', async () => {
      const grupo = uno(f, '[role=radiogroup]');
      for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'End', 'Home']) {
        expect((await tecla(grupo, k)).defaultPrevented).toBe(true);
        const i = opciones().findIndex((o) => o.getAttribute('aria-checked') === 'true');
        expect(document.activeElement).toBe(opciones()[i]);
        expect(opciones().map((o) => o.tabIndex)).toEqual(opciones().map((_, j) => (i === j ? 0 : -1)));
      }
      expect(elegidos).toEqual(['violin', 'piano', 'guitarra', 'piano', 'violin', 'piano']);
    });

    it('las demás teclas siguen siendo del navegador; un clic elige', async () => {
      expect((await tecla(uno(f, '[role=radiogroup]'), 'Tab')).defaultPrevented).toBe(false);
      expect(elegidos).toEqual([]);
      await pulsar(opciones()[1]);
      expect(elegidos).toEqual(['guitarra']);
    });
  });

  it('los profesores que se muestran son solo los de piano, y como datos de prueba', async () => {
    const f = await montar(ProfesoresPagina);
    expect(textos(f, '.instrumento')).toEqual(['Piano']);
    expect(texto(uno(f, '.retrato'))).toBe('N');
    expect(texto(uno(f, '.insignia-prueba'))).toBe('Datos de prueba');
  });

  describe('planes', () => {
    const plan = (cambios: object) => ({ id: 'p1', instrumento: 'piano', nombre: 'Mensual', periodicidad: 'MENSUAL', meses: 1, precioCentavos: 0, moneda: 'USD', inscripcionCentavos: 0, ...cambios });
    beforeEach(() => preparar());

    it('sin precio no inventa cifras, y no se puede pagar', async () => {
      const f = await montar(Planes);
      await responder('GET', '/api/planes', { planes: [plan({}), plan({ id: 'p2', instrumento: 'guitarra', nombre: 'De guitarra' })] });
      expect(textos(f, '.periodo h2')).toEqual(['Mensual']);
      const p = uno(f, '.periodo');
      expect(texto(uno(p, '.cifra'))).toBe('[precio por definir]');
      expect(textos(p, 'dd')).toEqual(['[por definir]', '[por definir]']);
      const b = boton<HTMLButtonElement>(f, 'Suscribirme');
      expect(b.disabled).toBe(true);
      expect(texto(document.getElementById(b.getAttribute('aria-describedby')!))).toContain('Próximamente');
    });

    it('con precio, descuento e inscripción los enseña', async () => {
      const f = await montar(Planes);
      await responder('GET', '/api/planes', { planes: [plan({ periodicidad: 'ANUAL', precioCentavos: 9900, inscripcionCentavos: 500, descuentoPorcentaje: 15 })] });
      expect(texto(uno(f, '.cifra'))).toContain('99,00');
      expect(texto(uno(f, '.cada'))).toBe('al año');
      expect(textos(f, 'dd')[0]).toBe('15 %');
      expect(textos(f, 'dd')[1]).toContain('5,00');
      const b = boton<HTMLButtonElement>(f, 'Suscribirme');
      expect(b.disabled).toBe(false);
      expect(texto(document.getElementById(b.getAttribute('aria-describedby')!))).toContain('PayPal');
    });

    it('una periodicidad que la página no conoce no la rompe', async () => {
      const f = await montar(Planes);
      await responder('GET', '/api/planes', { planes: [plan({ periodicidad: 'SEMANAL' })] });
      expect(texto(f)).toContain('Todavía no hay planes publicados.');
    });

    it('si no cargan, se puede reintentar', async () => {
      const f = await montar(Planes);
      await fallar('GET', '/api/planes', 0);
      expect(texto(uno(f, '[role=alert]'))).toContain('No se han podido cargar los planes.');
      await pulsar(boton(f, 'Reintentar'));
      await responder('GET', '/api/planes', { planes: [plan({})] });
      expect(todos(f, '.periodo')).toHaveLength(1);
      expect(todos(f, '[role=alert]')).toHaveLength(0);
    });
  });
});
