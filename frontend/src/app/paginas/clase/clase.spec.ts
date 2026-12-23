import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ENLACES, ENLACES_ESTUDIANTE, ENLACES_PUBLICOS, ENLACES_VISTA_PREVIA, Enlaces } from '../../datos/enlaces';
import { ClaseEnContexto } from '../../datos/modelos';
import { Rol } from '../../sesion/sesion';
import {
  asentar, boton, conSesionDe, fallar, hayBoton, montar, peticion, preparar, pulsar, responder, sinPeticiones, texto, textos, todos, uno,
} from '../../../pruebas/utiles';
import { ClasePagina } from './clase';

const RUTA = '/api/clases/k2';
const VIDEO = { proveedor: 'youtube' as const, id: 'dQw4w9WgXcQ' };
const resumen = (n: number) => ({ id: `k${n}`, titulo: `Clase ${n}`, nivel: 'Inicial' as const, duracionMin: 10 });

function contexto(cambios: Partial<ClaseEnContexto> = {}, clase: Partial<ClaseEnContexto['clase']> = {}): ClaseEnContexto {
  return {
    clase: { ...resumen(2), material: [], ...clase }, numero: 2,
    curso: { id: 'c1', titulo: 'Primeras notas', nivel: 'Inicial', descripcion: '', clases: [resumen(1), resumen(2), resumen(3)] },
    instrumento: { slug: 'piano', nombre: 'Piano', resumen: '' },
    anterior: { id: 'k1', titulo: 'Clase 1' }, siguiente: { id: 'k3', titulo: 'Clase 3' }, siguienteEsOtroCurso: false, ...cambios,
  };
}
const PLAN = {
  curso: { id: 'c1', titulo: 'Primeras notas', nivel: 'Inicial', descripcion: '' }, instrumento: { slug: 'piano', nombre: 'Piano', resumen: '' }, totalClases: 3,
  unidades: [
    { id: 'u1', numero: 1, titulo: 'Unidad 1', clases: [{ id: 'k1', titulo: 'Clase 1', libre: true }] },
    { id: 'u2', numero: 2, titulo: 'Las manos', clases: [{ id: 'k2', titulo: 'Clase 2', libre: false }, { id: 'k3', titulo: 'Clase 3', libre: false }] },
    { id: 'u3', numero: 3, titulo: 'Vacía', clases: [] },
  ],
};

describe('Clase', () => {
  let f: ComponentFixture<ClasePagina>;
  async function entrar(rol: Rol | null, enlaces: Enlaces = ENLACES_PUBLICOS): Promise<void> {
    preparar({ proveedores: [{ provide: ENLACES, useValue: enlaces }] });
    if (rol) await conSesionDe(rol);
    f = await montar(ClasePagina, { id: 'k2' });
  }
  async function abrir(d: ClaseEnContexto, rol: Rol | null = 'ESTUDIANTE', enlaces?: Enlaces): Promise<void> {
    await entrar(rol, enlaces);
    await responder('GET', RUTA, d);
  }

  describe('quién la ve', () => {
    const cuerpo = {
      clase: { id: 'k2', titulo: 'Clase 2' }, curso: { id: 'c1', titulo: 'Primeras notas' }, instrumento: { slug: 'piano', nombre: 'Piano' },
      primeraClase: { id: 'k1', titulo: 'Clase 1' },
    };

    it('sin sesión ofrece ingresar y volver aquí, y la primera clase, que es libre', async () => {
      await entrar(null);
      await fallar('GET', RUTA, 401, cuerpo);
      expect(texto(uno(f, 'h1'))).toBe('Clase 2');
      expect(boton(f, 'Ingresar').getAttribute('href')).toBe('/ingresar?volver=%2Fclases%2Fk2');
      expect(boton(f, 'Crear cuenta').getAttribute('href')).toBe('/registro?volver=%2Fclases%2Fk2');
      expect(boton(f, 'Clase 1').getAttribute('href')).toBe('/clases/k1');
      expect(TestBed.inject(Title).getTitle()).toBe('Clase 2 · Ingresa para verla · Da Capo');
    });

    it('con sesión y sin suscripción habla de los planes, no de ingresar', async () => {
      await entrar('ESTUDIANTE', ENLACES_ESTUDIANTE);
      await fallar('GET', RUTA, 403, cuerpo);
      expect(texto(uno(f, '.restringida'))).toContain('suscripción al plan de piano');
      expect(boton(f, 'Ver los planes').getAttribute('href')).toBe('/planes');
      expect(hayBoton(f, 'Ingresar')).toBe(false);
      expect(TestBed.inject(Title).getTitle()).toBe('Clase 2 · Con suscripción · Da Capo');
    });

    it('un 403 sin esos datos es un error, no una clase con candado a medias', async () => {
      await entrar('ESTUDIANTE');
      await fallar('GET', RUTA, 403, { detail: 'x' });
      expect(texto(uno(f, '[role=alert]'))).toContain('No hemos podido cargar esta clase.');
    });

    it('no existe', async () => {
      await entrar('ESTUDIANTE');
      await fallar('GET', RUTA, 404);
      expect(texto(uno(f, 'h1'))).toBe('No encontramos esa clase');
      expect(boton(f, 'Ver instrumentos').getAttribute('href')).toBe('/instrumentos');
    });

    it('si el servidor no responde se puede reintentar sin perder el foco', async () => {
      await entrar('ESTUDIANTE');
      await fallar('GET', RUTA, 0);
      await pulsar(boton(f, 'Reintentar'));
      expect(document.activeElement).toBe(uno(f, 'app-estado-carga'));
      await responder('GET', RUTA, contexto());
      expect(texto(uno(f, 'h1'))).toBe('Clase 2');
    });

    it('al entrar con una cuenta se vuelve a pedir: el aviso de «ingresa» desaparece solo', async () => {
      await entrar(null);
      await fallar('GET', RUTA, 401, cuerpo);
      await conSesionDe('ESTUDIANTE');
      await responder('GET', RUTA, contexto());
      expect(hayBoton(f, 'Ingresar')).toBe(false);
      expect(texto(uno(f, '.etiqueta'))).toBe('Clase 2 de 3');
    });
  });

  describe('video', () => {
    it('incrusta solo youtube-nocookie con el identificador', async () => {
      await abrir(contexto({}, { video: VIDEO }));
      expect(uno<HTMLIFrameElement>(f, 'iframe').src).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
    });

    it.each([
      { ...VIDEO, id: '../../x?a=bc' }, { ...VIDEO, id: 'dQw4w9WgXc' }, { ...VIDEO, id: 'dQw4w9WgXcQ&' }, { ...VIDEO, id: 'dQw4w9Wg/cQ' },
      { proveedor: 'otro' as 'youtube', id: VIDEO.id },
    ])('no incrusta %j', async (video) => {
      await abrir(contexto({}, { video }));
      expect(todos(f, 'iframe')).toHaveLength(0);
      expect(texto(uno(f, '.sin-video'))).toBe('Video no disponible.');
    });

    it('una clase sin video no enseña ni el hueco', async () => {
      await abrir(contexto());
      expect(todos(f, '.video')).toHaveLength(0);
    });
  });

  describe('texto y objetivos', () => {
    it('pinta el texto como texto, nunca como HTML', async () => {
      await abrir(contexto({}, { descripcion: '<img src=x onerror=alert(1)>\nSegunda línea' }));
      expect(uno(f, '.texto-clase').textContent).toBe('<img src=x onerror=alert(1)>\nSegunda línea');
      expect(todos(f, '.texto img')).toHaveLength(0);
    });

    it('un objetivo por línea, sin líneas vacías ni viñetas escritas a mano', async () => {
      await abrir(contexto({}, { objetivos: '- Leer notas\n\n• Contar\n  * Tocar \nEscuchar -bien' }));
      expect(textos(f, '.objetivos li')).toEqual(['Leer notas', 'Contar', 'Tocar', 'Escuchar -bien']);
    });
  });

  describe('marcar como vista', () => {
    const marcar = () => uno(f, '.boton-vista');

    it('la marca, actualiza el temario y dice cuánto lleva', async () => {
      await abrir(contexto({ vistas: ['k1'] }), 'ESTUDIANTE', ENLACES_ESTUDIANTE);
      expect(texto(marcar())).toBe('Marcar como vista');
      await pulsar(marcar());
      expect(marcar().getAttribute('aria-disabled')).toBe('true');
      await pulsar(marcar());
      await responder('PUT', '/api/progreso/k2', { claseId: 'k2', vista: true, vistas: ['k1', 'k2'], totalClases: 3, porcentaje: 66 });
      expect(texto(uno(f, '.estado-vista'))).toBe('Clase marcada como vista. Llevas el 66 % del curso.');
      expect(textos(f, '.temario .num')).toEqual(['✓', '✓', '3']);
      await pulsar(marcar());
      await responder('DELETE', '/api/progreso/k2', { claseId: 'k2', vista: false, vistas: ['k1'], totalClases: 3, porcentaje: 33 });
      expect(texto(marcar())).toBe('Marcar como vista');
      expect(texto(uno(f, '.estado-vista'))).toContain('Ya no cuenta como vista. Llevas el 33 %');
    });

    it('si no se guarda, lo dice y no la da por vista', async () => {
      await abrir(contexto({ vistas: [] }));
      await pulsar(marcar());
      await fallar('PUT', '/api/progreso/k2', 0);
      expect(texto(uno(f, '.estado-vista'))).toContain('No se ha podido guardar.');
      expect(texto(marcar())).toBe('Marcar como vista');
    });

    it.each<[string, Rol | null, Partial<ClaseEnContexto>]>([
      ['sin sesión', null, {}],
      ['un docente', 'PROFESOR', { vistas: [] }],
      ['en la vista previa de un borrador', 'ESTUDIANTE', { vistas: [], borrador: true }],
    ])('no se puede marcar %s', async (_caso, rol, cambios) => {
      await abrir(contexto(cambios), rol);
      expect(todos(f, '.boton-vista')).toHaveLength(0);
    });

    it('al pasar a otra clase no arrastra el mensaje ni las marcas de la anterior', async () => {
      await abrir(contexto({ vistas: [] }));
      await pulsar(marcar());
      await responder('PUT', '/api/progreso/k2', { claseId: 'k2', vista: true, vistas: ['k2'], totalClases: 3, porcentaje: 33 });
      f.componentRef.setInput('id', 'k3');
      await asentar();
      await responder('GET', '/api/clases/k3', contexto({ vistas: [], numero: 3 }, { ...resumen(3) }));
      expect(texto(uno(f, '.estado-vista'))).toBe('');
      expect(texto(marcar())).toBe('Marcar como vista');
    });
  });

  describe('temario', () => {
    it('agrupa por unidades cuando llega el plan, con la clase actual marcada; mientras, la lista entera', async () => {
      await abrir(contexto());
      expect(textos(f, '.temario li a')).toHaveLength(3);
      expect(todos(f, '.temario-unidad')).toHaveLength(0);
      await responder('GET', '/api/cursos/c1/plan', PLAN);
      expect(textos(f, '.temario-unidad')).toEqual(['Unidad 1', 'Unidad 2: Las manos']);
      expect(textos(f, '.temario .num')).toEqual(['1', '2', '3']);
      expect(textos(f, '[aria-current=page]')).toEqual(['2Clase 210 min']);
    });

    it('sin el plan la clase funciona igual', async () => {
      await abrir(contexto());
      await fallar('GET', '/api/cursos/c1/plan', 500);
      expect(textos(f, '.temario li a')).toHaveLength(3);
    });

    it('al pasar de clase dentro del curso no vuelve a pedir el plan', async () => {
      await abrir(contexto());
      await responder('GET', '/api/cursos/c1/plan', PLAN);
      f.componentRef.setInput('id', 'k3');
      await asentar();
      await responder('GET', '/api/clases/k3', contexto({}, { ...resumen(3) }));
      expect(textos(f, '.temario-unidad')).toHaveLength(2);
      await sinPeticiones();
    });
  });

  describe('material', () => {
    const archivo = { url: '/api/materiales/0f8fad5b-d9cb-469f-a165-70867728950e/archivo', nombre: 'a.pdf', tipo: 'application/pdf', tamano: 2048 };

    it('enlaces seguros en otra pestaña y los de prueba como texto', async () => {
      await abrir(contexto({}, { material: [{ titulo: 'Escalas', url: 'https://www.ejemplo.test/x' }, { titulo: 'Ritmo', tipo: 'Lectura', descripcion: 'Un texto' }] }));
      const a = uno<HTMLAnchorElement>(f, 'a.enlace-material');
      expect([a.getAttribute('href'), a.target, a.rel]).toEqual(['https://www.ejemplo.test/x', '_blank', 'noopener noreferrer']);
      expect(texto(a)).toContain('ejemplo.test');
      expect(textos(f, '.pieza')[1]).toBe('LecturaRitmoUn texto');
    });

    it('un archivo se descarga una vez a la vez; si no se puede, dice por qué', async () => {
      await abrir(contexto({}, { material: [{ titulo: 'Partitura', archivo }] }));
      const b = uno(f, '.boton-archivo');
      expect(texto(b)).toContain('Descargar · PDF · 2 KB');
      await pulsar(b);
      expect(texto(b)).toContain('Descargando…');
      await pulsar(b);
      await fallar('GET', archivo.url, 403, new Blob());
      expect(texto(uno(f, '.aviso-descarga'))).toBe('Este archivo es solo para suscriptores.');
      expect(texto(b)).toContain('Descargar ·');
    });

    it('sin material lo dice', async () => {
      await abrir(contexto());
      expect(texto(uno(f, '.sin-material'))).toBe('Esta clase no tiene material.');
    });
  });

  describe('pasos y rutas según dónde se muestre', () => {
    it('anterior y siguiente dentro del módulo del estudiante', async () => {
      await abrir(contexto({ siguienteEsOtroCurso: true }), 'ESTUDIANTE', ENLACES_ESTUDIANTE);
      expect(uno(f, 'a.anterior').getAttribute('href')).toBe('/estudiante/clases/k1');
      expect(uno(f, 'a.siguiente').getAttribute('href')).toBe('/estudiante/clases/k3');
      expect(texto(uno(f, 'a.siguiente'))).toContain('Siguiente curso');
      expect(boton(f, 'Ver el plan de estudio').getAttribute('href')).toBe('/estudiante/cursos/c1');
    });

    it('en la última, vuelta al instrumento', async () => {
      await abrir(contexto({ anterior: null, siguiente: null }), null);
      expect(todos(f, 'a.anterior')).toHaveLength(0);
      expect(uno(f, 'a.siguiente').getAttribute('href')).toBe('/instrumentos/piano');
      expect(texto(uno(f, 'a.siguiente'))).toContain('Volver a Piano');
    });

    it('la vista previa de un borrador enlaza a su editor; la de uno publicado, no', async () => {
      await abrir(contexto({ borrador: true }), 'PROFESOR', ENLACES_VISTA_PREVIA);
      expect(boton(f, 'Volver al editor').getAttribute('href')).toBe('/profesor/cursos/c1');
      TestBed.resetTestingModule();
      await abrir(contexto(), 'PROFESOR', ENLACES_VISTA_PREVIA);
      expect(texto(uno(f, '[role=note]'))).toContain('Así ve esta clase un estudiante');
      expect(todos(f, 'a[href="/profesor/cursos/c1"]')).toHaveLength(0);
    });
  });
});
