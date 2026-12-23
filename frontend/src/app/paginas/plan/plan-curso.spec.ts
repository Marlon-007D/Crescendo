import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ENLACES, ENLACES_ESTUDIANTE, ENLACES_VISTA_PREVIA, Enlaces } from '../../datos/enlaces';
import { PlanClase, PlanCurso } from '../../datos/plan-api';
import {
  asentar, aviso, boton, fallar, hayBoton, montar, preparar, pulsar, responder, texto, textos, todos, uno,
} from '../../../pruebas/utiles';
import { PlanCursoPagina } from './plan-curso';

const RUTA = '/api/cursos/c1/plan';
const REUNION = { url: 'https://us02web.zoom.us/j/123', horario: 'Jueves a las 19:00', zona: 'America/Lima' };

const clase = (id: string, cambios: Partial<PlanClase> = {}): PlanClase => ({ id, titulo: `Clase ${id}`, libre: id === 'a', ...cambios });

/** Plan de dos unidades (a, b · c) con las clases vistas que se digan, como lo calcula el servidor. */
function plan(vistas: string[] | null, cambios: Partial<PlanCurso> = {}, clases: Record<string, Partial<PlanClase>> = {}): PlanCurso {
  const unidades = [['a', 'b'], ['c']].map((ids, i) => ({
    id: `u${i + 1}`, numero: i + 1, titulo: ['Unidad 1', 'Las manos'][i],
    clases: ids.map((id) => clase(id, { ...(vistas ? { vista: vistas.includes(id) } : {}), ...clases[id] })),
    ...(vistas ? { vistas: ids.filter((x) => vistas.includes(x)).length, porcentaje: Math.floor((ids.filter((x) => vistas.includes(x)).length * 100) / ids.length) } : {}),
  }));
  const pendiente = ['a', 'b', 'c'].find((x) => !vistas?.includes(x));
  return {
    curso: { id: 'c1', titulo: 'Primeras notas', nivel: 'Inicial', descripcion: 'Empieza aquí.' },
    instrumento: { slug: 'piano', nombre: 'Piano', resumen: '' }, totalClases: 3, unidades,
    ...(vistas
      ? { progreso: { vistas: vistas.length, porcentaje: Math.floor((vistas.length * 100) / 3), completado: !pendiente, continuar: pendiente ? { id: pendiente, titulo: `Clase ${pendiente}` } : null } }
      : {}),
    ...cambios,
  };
}

describe('Plan de estudio', () => {
  let f: ComponentFixture<PlanCursoPagina>;
  async function abrir(p: PlanCurso, enlaces: Enlaces = ENLACES_ESTUDIANTE): Promise<void> {
    preparar({ proveedores: [{ provide: ENLACES, useValue: enlaces }] });
    f = await montar(PlanCursoPagina, { id: 'c1' });
    await responder('GET', RUTA, p);
  }
  const abiertas = () => todos<HTMLDetailsElement>(f, 'details').map((d) => d.open);
  const continuar = () => f.nativeElement.querySelector('a.continuar') as HTMLAnchorElement | null;

  describe('avance', () => {
    it('enseña el total y el de cada unidad, también para el lector de pantalla', async () => {
      await abrir(plan(['a']));
      const barra = uno(f, '[role=progressbar]');
      expect(texto(uno(f, '.avance'))).toContain('33 % del curso');
      expect([barra.getAttribute('aria-valuenow'), barra.getAttribute('aria-valuetext')]).toEqual(['33', '1 de 3 clases vistas (33 %)']);
      expect(uno(barra, '.relleno').style.width).toBe('33%');
      expect(textos(f, '.unidad-estado')).toEqual(['1 de 2 vistas · 50 %', '0 de 1 vistas · 0 %']);
      expect(todos(f, '.mini-barra .relleno').map((r) => r.style.width)).toEqual(['50%', '0%']);
    });

    it('el estado de cada clase se lee en texto y la siguiente está marcada', async () => {
      await abrir(plan(['a']));
      expect(textos(f, '.clase .estado')).toEqual(['Vista', 'Siguiente', 'Pendiente']);
      expect(todos(f, '.clase').map((c) => c.getAttribute('aria-current'))).toEqual([null, 'step', null]);
    });

    it('sin sesión no hay avance: solo qué clase está abierta', async () => {
      await abrir(plan(null));
      expect(todos(f, '[role=progressbar]')).toHaveLength(0);
      expect(textos(f, '.unidad-estado')).toEqual(['2 clases', '1 clase']);
      expect(textos(f, '.clase .estado')).toEqual(['Abierta']);
      expect(texto(continuar())).toContain('Primera clase');
    });
  });

  describe('«Continuar donde lo dejaste»', () => {
    it('lleva a la primera clase sin ver y abre su unidad', async () => {
      await abrir(plan(['a', 'b']));
      expect(texto(continuar())).toBe('Continuar donde lo dejasteClase c→');
      expect(continuar()!.getAttribute('href')).toBe('/estudiante/clases/c');
      expect(abiertas()).toEqual([false, true]);
    });

    it('si se saltó una, vuelve a la que falta', async () => {
      await abrir(plan(['a', 'c']));
      expect(continuar()!.getAttribute('href')).toBe('/estudiante/clases/b');
      expect(abiertas()).toEqual([true, false]);
    });

    it('sin nada visto invita a empezar', async () => {
      await abrir(plan([]));
      expect(texto(continuar())).toContain('Empieza por aquí');
      expect(continuar()!.getAttribute('href')).toBe('/estudiante/clases/a');
    });

    it('con todo visto felicita y no enlaza a ninguna', async () => {
      await abrir(plan(['a', 'b', 'c']));
      expect(continuar()).toBeNull();
      expect(texto(uno(f, '.completo'))).toContain('Has visto todas las clases del curso.');
      expect(abiertas()).toEqual([true, false]);
    });

    it('si la siguiente pide suscripción no enlaza a ella: explica la suscripción, una sola vez', async () => {
      await abrir(plan(['a'], {}, { b: { bloqueada: true }, c: { bloqueada: true } }));
      expect(continuar()).toBeNull();
      expect(todos(f, 'section.suscripcion')).toHaveLength(1);
      expect(texto(uno(f, 'section.suscripcion'))).toContain('suscripción al plan de piano');
    });
  });

  describe('candados', () => {
    it('una clase con candado se ve, pero no es un enlace; las demás sí', async () => {
      await abrir(plan(['a'], {}, { c: { bloqueada: true } }));
      expect(todos<HTMLAnchorElement>(f, 'a.clase').map((a) => a.getAttribute('href'))).toEqual(['/estudiante/clases/a', '/estudiante/clases/b']);
      const cerrada = uno(f, '.bloqueada');
      expect(texto(cerrada)).toContain('Clase c');
      expect(texto(cerrada)).toContain('Con suscripción');
      expect(cerrada.querySelector('a, button')).toBeNull();
      expect(continuar()!.getAttribute('href')).toBe('/estudiante/clases/b');
      expect(todos(f, 'section.suscripcion')).toHaveLength(1);
      expect(boton(f, 'Ver los planes').getAttribute('href')).toBe('/planes');
    });

    it('sin candados no se habla de suscripción', async () => {
      await abrir(plan(['a']));
      expect(todos(f, 'section.suscripcion')).toHaveLength(0);
      expect(hayBoton(f, 'Ver los planes')).toBe(false);
    });
  });

  describe('reunión semanal', () => {
    const enZona = (timeZone: string) =>
      vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);

    it('enseña cuándo es, con su zona, y el enlace seguro', async () => {
      enZona('America/Lima');
      await abrir(plan([], { reunion: REUNION }));
      expect(texto(uno(f, '.reunion-datos'))).toContain('Jueves a las 19:00hora de Lima (GMT-5)');
      const a = uno<HTMLAnchorElement>(f, '.reunion-boton');
      expect([a.getAttribute('href'), a.target, a.rel]).toEqual([REUNION.url, '_blank', 'noopener noreferrer']);
      expect(texto(uno(f, '.servicio'))).toBe('En Zoom');
      expect(todos(f, '.nota-zona')).toHaveLength(0);
    });

    it('avisa solo si la hora del dispositivo es otra, no si la zona se llama distinto', async () => {
      enZona('America/Guayaquil');
      await abrir(plan([], { reunion: REUNION }));
      expect(todos(f, '.nota-zona')).toHaveLength(0);
      TestBed.resetTestingModule();
      enZona('Asia/Tokyo');
      await abrir(plan([], { reunion: { ...REUNION, url: 'https://meet.google.com/abc-defg-hij' } }));
      expect(texto(uno(f, '.nota-zona'))).toContain('(Tokyo, GMT+9)');
      expect(texto(uno(f, '.servicio'))).toBe('En Google Meet');
    });

    it('nunca enlaza una dirección que no sea de Meet o Zoom, aunque llegue del servidor', async () => {
      await abrir(plan([], { reunion: { ...REUNION, url: 'https://malo.test/j/1' } }));
      expect(todos(f, '.reunion a')).toHaveLength(0);
      expect(texto(uno(f, '.reunion'))).toContain('Jueves a las 19:00');
    });

    it('sin suscripción se sabe que existe, sin enlace ni horario', async () => {
      await abrir(plan([], { reunionSoloSuscriptores: true }));
      expect(todos(f, '.reunion-boton, .reunion-datos')).toHaveLength(0);
      expect(uno(f, '.reunion').classList.contains('cerrada')).toBe(true);
      expect(todos(f, 'a[href="/planes"]')).toHaveLength(1);
    });

    it('si también hay clases con candado, el enlace a los planes sale una sola vez', async () => {
      await abrir(plan([], { reunionSoloSuscriptores: true }, { c: { bloqueada: true } }));
      expect(todos(f, 'a[href="/planes"]')).toHaveLength(1);
    });
  });

  describe('unidades', () => {
    it('abrir y cerrar todas, y una a una', async () => {
      await abrir(plan(null));
      expect(abiertas()).toEqual([true, false]);
      await pulsar(boton(f, 'Abrir todas'));
      expect(abiertas()).toEqual([true, true]);
      const segunda = todos<HTMLDetailsElement>(f, 'details')[1];
      segunda.open = false;
      segunda.dispatchEvent(new Event('toggle'));
      await asentar();
      expect(abiertas()).toEqual([true, false]);
      await pulsar(boton(f, 'Cerrar todas'));
      expect(abiertas()).toEqual([false, false]);
    });

    it('no repite «Unidad 1» si se llama así', async () => {
      await abrir(plan(null));
      expect(textos(f, 'summary').map((t) => t.match(/Unidad 1/g)?.length ?? 0)).toEqual([1, 0]);
      expect(textos(f, '.unidad-num')).toEqual(['Unidad 2']);
    });
  });

  describe('vista previa del docente', () => {
    it('un borrador lo dice y enlaza a su editor, sin avance', async () => {
      await abrir(plan([], { borrador: true }), ENLACES_VISTA_PREVIA);
      expect(texto(uno(f, '[role=note]'))).toContain('Este curso es un borrador');
      expect(boton(f, 'Volver al editor').getAttribute('href')).toBe('/profesor/cursos/c1');
      expect(todos(f, '[role=progressbar]')).toHaveLength(0);
      expect(continuar()!.getAttribute('href')).toBe('/profesor/clases/a');
    });

    it('uno publicado puede ser de otro docente: no enlaza al editor', async () => {
      await abrir(plan(['a']), ENLACES_VISTA_PREVIA);
      expect(texto(uno(f, '[role=note]'))).toContain('Así ve el plan un estudiante');
      expect(todos(f, 'a[href="/profesor/cursos/c1"]')).toHaveLength(0);
    });
  });

  describe('carga', () => {
    it.each([404, 400])('un %i es «no existe», con salida al catálogo', async (estado) => {
      preparar({ proveedores: [{ provide: ENLACES, useValue: ENLACES_ESTUDIANTE }] });
      f = await montar(PlanCursoPagina, { id: 'c1' });
      await fallar('GET', RUTA, estado);
      expect(texto(uno(f, 'h1'))).toBe('No encontramos ese curso');
      expect(boton(f, 'Explorar cursos').getAttribute('href')).toBe('/estudiante/explorar');
      expect(TestBed.inject(Title).getTitle()).toBe('Curso no encontrado · Da Capo');
    });

    it('un fallo se explica y se puede reintentar', async () => {
      preparar();
      f = await montar(PlanCursoPagina, { id: 'c1' });
      await fallar('GET', RUTA, 500);
      expect(aviso(f)).toContain('No se ha podido cargar el plan.');
      await pulsar(boton(f, 'Reintentar'));
      await responder('GET', RUTA, plan(null));
      expect(aviso(f)).toBeNull();
      expect(TestBed.inject(Title).getTitle()).toBe('Primeras notas · Plan de estudio · Da Capo');
    });

    it('al cambiar de curso pide el nuevo', async () => {
      await abrir(plan(null));
      f.componentRef.setInput('id', 'c2');
      await asentar();
      await responder('GET', '/api/cursos/c2/plan', plan(null, { curso: { id: 'c2', titulo: 'Otro', nivel: 'Básico', descripcion: '' } }));
      expect(texto(uno(f, 'h1'))).toBe('Otro');
    });
  });
});
