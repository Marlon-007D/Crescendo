import { ComponentFixture } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import {
  PaginaVacia, abrir as abrirDireccion, asentar, aviso, boton, conSesionDe, dialogo, errorDe, escribir, fallar, hayBoton, peticion,
  preparar, pulsar, responder, sinPeticiones, texto, textos, todos, uno, url,
} from '../../../pruebas/utiles';
import { EditorCurso } from './editor-curso';
import { ClaseEdicion, CursoEdicion, MaterialEdicion } from './profesor-api';

const RUTA = '/api/profesor/cursos/c1';

const clase = (id: string, cambios: Partial<ClaseEdicion> = {}): ClaseEdicion => ({
  id, orden: 1, unidadId: '', titulo: `Clase ${id.toUpperCase()}`, descripcion: null, objetivos: null, videoUrl: null, videoId: null,
  duracionMin: null, acceso: null, accesoEfectivo: 'GRATIS', materiales: [], ...cambios,
});
const enlace = (id: string): MaterialEdicion => ({ id, titulo: `Enlace ${id}`, url: `https://ejemplo.test/${id}`, tipo: null, descripcion: null });
const conArchivo = (id: string): MaterialEdicion => ({
  id, titulo: `Archivo ${id}`, url: null, tipo: null, descripcion: null,
  archivo: { url: '/api/materiales/0f8fad5b-d9cb-469f-a165-70867728950e/archivo', nombre: `${id}.pdf`, tipo: 'application/pdf', tamano: 2048 },
});

/** Un curso con las unidades y clases que diga el mapa: { u1: ['a', 'b'], u2: ['c'] }. */
function curso(plan: Record<string, string[]>, cambios: Partial<CursoEdicion> = {}, clases: Record<string, Partial<ClaseEdicion>> = {}): CursoEdicion {
  return {
    id: 'c1', titulo: 'Curso uno', descripcion: 'Descripción del curso.', instrumento: { slug: 'piano', nombre: 'Piano' }, nivel: 'Inicial',
    estado: 'BORRADOR', acceso: 'GRATIS', profesor: null, creadoEn: '2026-01-01T00:00:00Z', actualizadoEn: '2026-01-01T00:00:00Z',
    clases: Object.values(plan).flat().map((id) => clase(id, clases[id])),
    unidades: Object.entries(plan).map(([id, ids], i) => ({ id, orden: i + 1, titulo: `Unidad ${id}`, descripcion: null, clases: ids })),
    reunion: null, espacio: null, ...cambios,
  };
}

describe('Editor del curso', () => {
  let f: ComponentFixture<unknown>;
  const anuncio = () => (uno(f, '.anuncio').hidden ? null : texto(uno(f, '.anuncio')).replace(/^✓\s*/, ''));
  /** El plan como se ve: los títulos de las clases de cada unidad. */
  const planVisto = () => todos(f, '.unidad').map((u) => [...u.querySelectorAll('.clase-titulo')].map((t) => texto(t).slice(-1).toLowerCase()).join(''));
  const id = (s: string) => uno<HTMLButtonElement>(f, `#${s}`);
  const enviado = async (ids: Record<string, string[]>) => {
    const p = await peticion('PATCH', `${RUTA}/plan`);
    expect(p.request.body).toEqual({ unidades: Object.entries(ids).map(([u, clases]) => ({ id: u, clases })) });
    p.flush(curso(ids));
    await asentar();
  };

  async function abrir(c: CursoEdicion): Promise<void> {
    preparar({ rutas: [{ path: 'profesor/cursos/:id', component: EditorCurso }, { path: '**', component: PaginaVacia }] });
    await conSesionDe('PROFESOR');
    f = await abrirDireccion('/profesor/cursos/c1');
    await responder('GET', RUTA, c);
    await responder('GET', '/api/catalogo', { instrumentos: [{ slug: 'piano', nombre: 'Piano', resumen: '', cursos: [] }] });
  }

  describe('carga', () => {
    it('enseña el plan y pone el título del curso en la pestaña', async () => {
      await abrir(curso({ u1: ['a', 'b'], u2: [] }, {}, { b: { duracionMin: 12, acceso: 'SUSCRIPTORES', accesoEfectivo: 'SUSCRIPTORES', videoId: 'x', materiales: [enlace('m1')] } }));
      expect(TestBed.inject(Title).getTitle()).toBe('Curso uno · Mis cursos · Da Capo');
      expect(texto(uno(f, '.meta'))).toContain('Piano · Inicial · 2 unidades · 2 clases · Gratis');
      expect(planVisto()).toEqual(['ab', '']);
      expect(textos(f, '.clase-datos')).toEqual([
        'Sin video · Gratis · 0 materiales · abierta sin cuenta',
        'Con video · 12 min · Solo suscriptores (propio) · 1 material',
      ]);
      expect(texto(uno(f, '.vacio'))).toBe('Esta unidad aún no tiene clases.');
    });

    it.each([
      [404, 'No existe ese curso o no es tuyo.'],
      [500, 'No se ha podido cargar el curso. Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.'],
    ])('un %i se explica y se puede reintentar', async (estado, mensaje) => {
      preparar({ rutas: [{ path: 'profesor/cursos/:id', component: EditorCurso }] });
      f = await abrirDireccion('/profesor/cursos/c1');
      await fallar('GET', RUTA, estado);
      expect(aviso(f)).toBe(mensaje);
      await pulsar(boton(f, 'Reintentar'));
      await responder('GET', RUTA, curso({ u1: [] }));
      expect(texto(uno(f, 'h1'))).toBe('Curso uno');
    });

    it('enseña una sola vez el aviso con el que se llega de crear el curso', async () => {
      history.replaceState({ aviso: 'Curso creado como borrador.' }, '');
      await abrir(curso({ u1: [] }));
      expect(anuncio()).toBe('Curso creado como borrador.');
      expect((history.state as { aviso?: string }).aviso).toBeUndefined();
    });

    it('dice cuánto espacio de archivos queda', async () => {
      await abrir(curso({ u1: [] }, { espacio: { usado: 3 * 1024 * 1024, cuota: 200 * 1024 * 1024 } }));
      expect(texto(uno(f, '#espacio-texto'))).toContain('3 MB de 200 MB (1 %)');
    });
  });

  describe('orden', () => {
    it('subir y bajar dentro de la unidad, con el foco en el mismo botón', async () => {
      await abrir(curso({ u1: ['a', 'b', 'c'] }));
      await pulsar(id('bajar-a'));
      await enviado({ u1: ['b', 'a', 'c'] });
      expect(planVisto()).toEqual(['bac']);
      expect(anuncio()).toBe('«Clase A» ahora es la clase 2 de 3 de la unidad 1 («Unidad u1»).');
      expect(document.activeElement).toBe(id('bajar-a'));
      await pulsar(id('subir-c'));
      await enviado({ u1: ['b', 'c', 'a'] });
      expect(document.activeElement).toBe(id('subir-c'));
    });

    it('en el borde pasa a la unidad vecina: al final de la anterior o al principio de la siguiente', async () => {
      await abrir(curso({ u1: ['a', 'b'], u2: ['c', 'd'] }));
      await pulsar(id('bajar-b'));
      await enviado({ u1: ['a'], u2: ['b', 'c', 'd'] });
      await pulsar(id('subir-b'));
      await enviado({ u1: ['a', 'b'], u2: ['c', 'd'] });
      await pulsar(id('bajar-b'));
      await enviado({ u1: ['a'], u2: ['b', 'c', 'd'] });
      expect(anuncio()).toBe('«Clase B» ahora es la clase 1 de 3 de la unidad 2 («Unidad u2»).');
    });

    it('en los extremos del plan no se mueve nada', async () => {
      await abrir(curso({ u1: ['a'], u2: ['b'] }));
      expect(id('subir-a').getAttribute('aria-disabled')).toBe('true');
      expect(id('bajar-a').getAttribute('aria-disabled')).toBe('false');
      expect(id('bajar-b').getAttribute('aria-disabled')).toBe('true');
      await pulsar(id('subir-a'));
      await pulsar(id('bajar-b'));
      await pulsar(id('subir-u-u1'));
      await pulsar(id('bajar-u-u2'));
      await sinPeticiones();
    });

    it('mueve unidades enteras con sus clases', async () => {
      await abrir(curso({ u1: ['a'], u2: ['b', 'c'], u3: [] }));
      await pulsar(id('bajar-u-u1'));
      await enviado({ u2: ['b', 'c'], u1: ['a'], u3: [] });
      expect(anuncio()).toBe('La unidad «Unidad u1» ahora es la 2 de 3.');
      expect(document.activeElement).toBe(id('bajar-u-u1'));
    });

    it('mientras guarda un cambio no admite otro', async () => {
      await abrir(curso({ u1: ['a', 'b', 'c'] }));
      await pulsar(id('bajar-a'));
      await pulsar(id('bajar-b'));
      await enviado({ u1: ['b', 'a', 'c'] });
      await sinPeticiones();
    });

    it('si falla, lo dice y vuelve a lo que hay guardado', async () => {
      await abrir(curso({ u1: ['a', 'b'] }));
      await pulsar(id('bajar-a'));
      await fallar('PATCH', `${RUTA}/plan`, 409, { detail: 'El plan ha cambiado en otra pestaña.' });
      expect(anuncio()).toBe('No se ha podido cambiar el orden. El plan ha cambiado en otra pestaña.');
      await responder('GET', RUTA, curso({ u1: ['a', 'b', 'c'] }));
      expect(planVisto()).toEqual(['abc']);
    });

    describe('arrastrando', () => {
      const fila = (k: string) => id(`subir-${k}`).closest<HTMLElement>('li.clase')!;
      const arrastre = async (tipo: string, k: string) => {
        const datos = { setData: () => undefined, effectAllowed: '', dropEffect: '' };
        const ev = Object.assign(new Event(tipo, { bubbles: true, cancelable: true }), { dataTransfer: datos });
        fila(k).dispatchEvent(ev);
        await asentar();
        return ev;
      };

      it.each([
        ['a', 'c', { u1: ['b', 'c', 'a'], u2: ['d'] }], // hacia abajo: ocupa el sitio de c
        ['c', 'a', { u1: ['c', 'a', 'b'], u2: ['d'] }], // hacia arriba
        ['a', 'd', { u1: ['b', 'c'], u2: ['a', 'd'] }], // a otra unidad
      ])('%s sobre %s', async (origen, destino, plan) => {
        await abrir(curso({ u1: ['a', 'b', 'c'], u2: ['d'] }));
        await arrastre('dragstart', origen);
        expect((await arrastre('dragover', destino)).defaultPrevented).toBe(true);
        expect(fila(destino).classList.contains('destino')).toBe(true);
        await arrastre('drop', destino);
        await enviado(plan);
        expect(fila(destino).classList.contains('destino')).toBe(false);
      });

      it('soltarla donde estaba, o soltar otra cosa, no cambia nada', async () => {
        await abrir(curso({ u1: ['a', 'b'] }));
        expect((await arrastre('dragover', 'b')).defaultPrevented).toBe(false);
        await arrastre('drop', 'b');
        await arrastre('dragstart', 'a');
        await arrastre('drop', 'a');
        await sinPeticiones();
      });
    });
  });

  describe('unidades', () => {
    it('añade una y la anuncia', async () => {
      await abrir(curso({ u1: [] }));
      await pulsar(boton(f, 'Añadir unidad'));
      expect(document.activeElement).toBe(uno(f, '#nueva-unidad-titulo'));
      await escribir(uno(f, '#nueva-unidad-titulo'), 'Postura');
      await pulsar(uno(f, '.form-unidad button[type=submit]'));
      const p = await responder('POST', `${RUTA}/unidades`, curso({ u1: [], u2: [] }));
      expect(p.request.body).toEqual({ titulo: 'Postura', descripcion: '' });
      expect(anuncio()).toBe('Unidad «Postura» añadida como unidad 2.');
      expect(todos(f, '.form-unidad')).toHaveLength(0);
    });

    it('edita y, al cancelar, devuelve el foco a su botón', async () => {
      await abrir(curso({ u1: [] }));
      await pulsar(id('editar-u-u1'));
      expect(uno<HTMLInputElement>(f, '#editar-u-u1-titulo').value).toBe('Unidad u1');
      await pulsar(boton(uno(f, '.form-unidad'), 'Cancelar'));
      expect(document.activeElement).toBe(id('editar-u-u1'));
      await pulsar(id('editar-u-u1'));
      await escribir(uno(f, '#editar-u-u1-titulo'), 'Otra');
      await pulsar(uno(f, '.form-unidad button[type=submit]'));
      await responder('PATCH', '/api/profesor/unidades/u1', curso({ u1: [] }));
      expect(anuncio()).toBe('Unidad «Otra» guardada.');
    });

    it('no deja el curso sin unidades, ni sin clases si está publicado', async () => {
      await abrir(curso({ u1: ['a'] }));
      await pulsar(id('borrar-u-u1'));
      expect(anuncio()).toBe('Es la única unidad del curso: un curso necesita al menos una.');
      expect(dialogo(f)).toBeNull();
      TestBed.resetTestingModule();
      await abrir(curso({ u1: ['a'], u2: [] }, { estado: 'PUBLICADO' }));
      await pulsar(id('borrar-u-u1'));
      expect(anuncio()).toContain('El curso quedaría sin clases');
      expect(dialogo(f)).toBeNull();
      await pulsar(id('borrar-u-u2'));
      expect(texto(uno(dialogo(f)!, 'p'))).toBe('La unidad no tiene clases. No se puede deshacer.');
    });

    it('antes de borrar dice todo lo que se pierde', async () => {
      await abrir(curso({ u1: ['a', 'b'], u2: ['c'] }, {}, { a: { materiales: [conArchivo('x'), enlace('y')] }, b: { materiales: [conArchivo('z')] } }));
      await pulsar(id('borrar-u-u1'));
      const d = dialogo(f)!;
      expect(texto(uno(d, 'p'))).toBe('Se borrarán sus 2 clases, 2 archivos, su material y el progreso de quien las haya visto. No se puede deshacer.');
      expect(document.activeElement).toBe(boton(d, 'Cancelar'));
      await pulsar(boton(d, 'Borrar la unidad'));
      await responder('DELETE', '/api/profesor/unidades/u1', curso({ u2: ['c'] }));
      expect(planVisto()).toEqual(['c']);
      expect(anuncio()).toBe('Unidad «Unidad u1» borrada.');
    });
  });

  describe('clases', () => {
    it('añade una en la unidad elegida', async () => {
      await abrir(curso({ u1: [], u2: [] }));
      await pulsar(id('nueva-en-u2'));
      expect(document.activeElement).toBe(uno(f, '#nueva-u2-titulo'));
      await escribir(uno(f, '#nueva-u2-titulo'), 'Nueva');
      await pulsar(uno(f, '.form-clase button[type=submit]'));
      await responder('POST', '/api/profesor/unidades/u2/clases', curso({ u1: [], u2: ['a'] }));
      expect(anuncio()).toBe('Clase «Nueva» añadida a «Unidad u2».');
      expect(todos(f, '.form-clase')).toHaveLength(0);
    });

    it('si el servidor la rechaza, el formulario sigue abierto con su error', async () => {
      await abrir(curso({ u1: [] }));
      await pulsar(id('nueva-en-u1'));
      await escribir(uno(f, '#nueva-u1-titulo'), 'Nueva');
      await pulsar(uno(f, '.form-clase button[type=submit]'));
      await fallar('POST', '/api/profesor/unidades/u1/clases', 400, { errores: { titulo: 'Repetido.' } });
      expect(errorDe(uno(f, '#nueva-u1-titulo'))).toBe('Repetido.');
      await pulsar(boton(uno(f, '.form-clase'), 'Cancelar'));
      expect(document.activeElement).toBe(id('nueva-en-u1'));
    });

    it('edita con sus datos; solo hay un formulario abierto a la vez', async () => {
      await abrir(curso({ u1: ['a', 'b'] }, {}, { a: { duracionMin: 9 } }));
      await pulsar(id('nueva-en-u1'));
      await pulsar(id('datos-a'));
      expect(todos(f, '.form-clase')).toHaveLength(1);
      expect(uno<HTMLInputElement>(f, '#editar-a-duracion').value).toBe('9');
      expect(id('datos-a').getAttribute('aria-expanded')).toBe('true');
      await pulsar(id('datos-b'));
      expect(uno<HTMLInputElement>(f, '#editar-b-titulo').value).toBe('Clase B');
      await escribir(uno(f, '#editar-b-titulo'), 'Otra B');
      await pulsar(uno(f, '.form-clase button[type=submit]'));
      const p = await responder('PATCH', '/api/profesor/clases/b', curso({ u1: ['a', 'b'] }));
      expect(p.request.body).toMatchObject({ titulo: 'Otra B' });
      expect(anuncio()).toBe('Clase «Otra B» guardada.');
      await pulsar(id('datos-a'));
      await pulsar(id('datos-a'));
      expect(document.activeElement).toBe(id('datos-a'));
      expect(todos(f, '.form-clase')).toHaveLength(0);
    });

    it('la última clase de un curso publicado no se borra; en un borrador, sí', async () => {
      await abrir(curso({ u1: ['a'] }, { estado: 'PUBLICADO' }));
      await pulsar(id('borrar-a'));
      expect(anuncio()).toContain('Es la única clase de un curso publicado');
      expect(dialogo(f)).toBeNull();
      TestBed.resetTestingModule();
      await abrir(curso({ u1: ['a'] }, {}, { a: { materiales: [conArchivo('x')] } }));
      await pulsar(id('borrar-a'));
      expect(texto(uno(dialogo(f)!, 'p'))).toContain('Se borrará con su material (1 archivo)');
      await pulsar(boton(dialogo(f)!, 'Borrar la clase'));
      await responder('DELETE', '/api/profesor/clases/a', curso({ u1: [] }));
      expect(planVisto()).toEqual(['']);
    });

    it('si no se puede borrar, el diálogo lo dice y no se cierra', async () => {
      await abrir(curso({ u1: ['a'] }));
      await pulsar(id('borrar-a'));
      await pulsar(boton(dialogo(f)!, 'Borrar la clase'));
      expect(texto(uno(dialogo(f)!, 'button[type=submit]'))).toBe('Guardando…');
      await pulsar(uno(dialogo(f)!, 'button[type=submit]'));
      const escape = new Event('cancel', { cancelable: true });
      dialogo(f)!.dispatchEvent(escape);
      expect(escape.defaultPrevented).toBe(true);
      await fallar('DELETE', '/api/profesor/clases/a', 409, { detail: 'No se puede.' });
      expect(aviso(dialogo(f)!)).toBe('No se puede.');
      await pulsar(boton(dialogo(f)!, 'Cancelar'));
      expect(document.activeElement).toBe(id('borrar-a'));
      expect(planVisto()).toEqual(['a']);
    });
  });

  describe('material', () => {
    const SUBIR = '/api/profesor/clases/a/materiales/archivo';
    const pdf = (nombre: string, tipo = 'application/pdf') => new File(['contenido'], nombre, { type: tipo });
    const campo = (s: string) => uno<HTMLInputElement>(f, `#mat-${s}-a`);
    const enviar = () => pulsar(uno(f, '.nuevo-material button[type=submit]'));
    async function elegirArchivos(...files: File[]): Promise<void> {
      Object.defineProperty(campo('archivo'), 'files', { value: files, configurable: true });
      campo('archivo').dispatchEvent(new Event('change'));
      await asentar();
    }
    async function abrirMaterial(...materiales: MaterialEdicion[]): Promise<void> {
      await abrir(curso({ u1: ['a'] }, {}, { a: { materiales } }));
      await pulsar(id('material-a'));
    }

    it('sube varios de uno en uno, cada uno con su nombre como título', async () => {
      await abrirMaterial();
      expect(document.activeElement).toBe(campo('archivo'));
      await elegirArchivos(pdf('Escalas <mayores>.pdf'), pdf('.pdf'));
      expect(texto(uno(f, '.total-elegidos'))).toContain('2 archivos');
      expect(texto(uno(f, '.nuevo-material button[type=submit]'))).toBe('Subir 2 archivos');
      await enviar();
      expect(texto(uno(f, '.estado-subida'))).toBe('Subiendo 1 de 2: Escalas <mayores>.pdf…');
      await enviar();
      const p1 = await responder('POST', SUBIR, curso({ u1: ['a'] }));
      const d1 = p1.request.body as FormData;
      expect([d1.get('titulo'), (d1.get('archivo') as File).name]).toEqual(['Escalas mayores', 'Escalas <mayores>.pdf']);
      const p2 = await responder('POST', SUBIR, curso({ u1: ['a'] }));
      expect((p2.request.body as FormData).get('titulo')).toBe('.pdf');
      expect(anuncio()).toBe('2 archivos subidos.');
      expect(todos(f, '.elegidos li')).toHaveLength(0);
    });

    it('si uno falla, para, dice cuáles se subieron y deja los demás para reintentar', async () => {
      await abrirMaterial();
      await elegirArchivos(pdf('uno.pdf'), pdf('dos.pdf'), pdf('tres.pdf'));
      await enviar();
      await responder('POST', SUBIR, curso({ u1: ['a'] }));
      await fallar('POST', SUBIR, 400, { errores: { archivo: 'No parece un PDF.' } });
      expect(aviso(uno(f, '.nuevo-material'))).toBe('Se subieron 1 de 3. No se pudo subir «dos.pdf»: No parece un PDF.');
      expect(textos(f, '.elegido-nombre')).toEqual(['dos.pdf', 'tres.pdf']);
      await sinPeticiones();
    });

    it('un 429 al subir explica el límite de subidas, no el de intentos de ingreso', async () => {
      await abrirMaterial();
      await elegirArchivos(pdf('uno.pdf'));
      await enviar();
      await fallar('POST', SUBIR, 429, { detail: 'Has llegado al límite de subidas por hora.' });
      expect(aviso(uno(f, '.nuevo-material'))).toBe('No se pudo subir «uno.pdf»: Has llegado al límite de subidas por hora.');
    });

    it('no envía nada sin archivos o con uno que no vale', async () => {
      await abrirMaterial();
      await enviar();
      expect(errorDe(campo('archivo'))).toBe('Elige al menos un archivo.');
      await elegirArchivos(pdf('bien.pdf'), pdf('mal.exe', 'application/x'));
      expect(errorDe(campo('archivo'))).toBe('Solo se admiten archivos PDF, PNG, JPG o MP3.');
      await enviar();
      expect(document.activeElement).toBe(campo('archivo'));
      await sinPeticiones();
    });

    it('añade un enlace, solo si es https', async () => {
      await abrirMaterial();
      await pulsar(uno(f, 'input[value=enlace]'));
      await enviar();
      expect([errorDe(campo('titulo')), errorDe(campo('url'))]).toEqual(['Escribe el título del material.', 'Pega el enlace del material.']);
      expect(document.activeElement).toBe(campo('titulo'));
      await escribir(campo('titulo'), 'Partitura');
      await escribir(campo('url'), 'javascript:alert(1)');
      await enviar();
      expect(errorDe(campo('url'))).toBe('El enlace tiene que empezar por https:// y no llevar espacios.');
      expect(document.activeElement).toBe(campo('url'));
      await escribir(campo('url'), ' https://ejemplo.test/p ');
      await enviar();
      const p = await responder('POST', '/api/profesor/clases/a/materiales', curso({ u1: ['a'] }, {}, { a: { materiales: [enlace('m1')] } }));
      expect(p.request.body).toEqual({ titulo: 'Partitura', url: 'https://ejemplo.test/p' });
      expect(anuncio()).toBe('Enlace «Partitura» añadido.');
      expect([campo('titulo').value, errorDe(campo('titulo'))]).toEqual(['', null]);
      const a = uno<HTMLAnchorElement>(f, '.materiales a');
      expect([a.getAttribute('href'), a.rel]).toEqual(['https://ejemplo.test/m1', 'noopener noreferrer']);
    });

    it('los errores del servidor en el enlace van a su campo', async () => {
      await abrirMaterial();
      await pulsar(uno(f, 'input[value=enlace]'));
      await escribir(campo('titulo'), 'Partitura');
      await escribir(campo('url'), 'https://ejemplo.test/p');
      await enviar();
      await fallar('POST', '/api/profesor/clases/a/materiales', 400, { errores: { url: 'No vale.' } });
      expect(errorDe(campo('url'))).toBe('No vale.');
      await escribir(campo('url'), 'https://ejemplo.test/q');
      expect(errorDe(campo('url'))).toBeNull();
      await enviar();
      await fallar('POST', '/api/profesor/clases/a/materiales', 409, { detail: 'Ya hay 20 materiales.' });
      expect(aviso(uno(f, '.nuevo-material'))).toBe('Ya hay 20 materiales.');
    });

    it('quita un material y, si no puede, lo dice', async () => {
      await abrirMaterial(enlace('m1'), conArchivo('m2'));
      expect(texto(todos(f, '.material')[1])).toContain('PDF · 2 KB · m2.pdf');
      await pulsar(boton(f, 'Quitar «Enlace m1»'));
      await fallar('DELETE', '/api/profesor/materiales/m1', 0);
      expect(aviso(uno(f, '.nuevo-material'))).toContain('No se ha podido quitar.');
      await pulsar(boton(f, 'Quitar «Enlace m1»'));
      await responder('DELETE', '/api/profesor/materiales/m1', curso({ u1: ['a'] }, {}, { a: { materiales: [conArchivo('m2')] } }));
      expect(todos(f, '.material')).toHaveLength(1);
      expect(anuncio()).toBe('Material «Enlace m1» quitado.');
    });

    it('si un archivo ya no está, lo dice al descargarlo', async () => {
      await abrirMaterial(conArchivo('m2'));
      await pulsar(boton(f, 'Archivo m2 (descargar)'));
      await fallar('GET', '/api/materiales/0f8fad5b-d9cb-469f-a165-70867728950e/archivo', 404, new Blob());
      expect(aviso(uno(f, '.nuevo-material'))).toBe('Ese archivo ya no está disponible.');
    });

    it('cerrar devuelve el foco al botón «Material»', async () => {
      await abrirMaterial();
      await pulsar(boton(uno(f, '.nuevo-material'), 'Cerrar'));
      expect(document.activeElement).toBe(id('material-a'));
    });
  });

  describe('publicar, despublicar y borrar', () => {
    it('sin clases no se publica', async () => {
      await abrir(curso({ u1: [] }));
      expect(boton(f, 'Publicar').getAttribute('aria-disabled')).toBe('true');
      await pulsar(boton(f, 'Publicar'));
      expect(anuncio()).toBe('Añade al menos una clase antes de publicar el curso.');
      expect(dialogo(f)).toBeNull();
    });

    it('publica y despublica con confirmación', async () => {
      await abrir(curso({ u1: ['a'] }));
      await pulsar(boton(f, 'Publicar'));
      await sinPeticiones();
      await pulsar(boton(dialogo(f)!, 'Publicar el curso'));
      const p = await responder('PATCH', `${RUTA}/estado`, curso({ u1: ['a'] }, { estado: 'PUBLICADO' }));
      expect(p.request.body).toEqual({ estado: 'PUBLICADO' });
      expect(anuncio()).toBe('Curso publicado. Ya aparece en el catálogo.');
      // publicado: primero hay que despublicarlo para borrarlo
      expect(hayBoton(f, 'Borrar curso')).toBe(false);
      await pulsar(boton(f, 'Despublicar'));
      await pulsar(boton(dialogo(f)!, 'Despublicar'));
      expect((await responder('PATCH', `${RUTA}/estado`, curso({ u1: ['a'] }))).request.body).toEqual({ estado: 'BORRADOR' });
      expect(hayBoton(f, 'Publicar')).toBe(true);
    });

    it('borrar el curso vuelve a «Mis cursos» con el aviso', async () => {
      await abrir(curso({ u1: ['a'] }));
      await pulsar(boton(f, 'Borrar curso'));
      expect(texto(uno(dialogo(f)!, 'p'))).toBe('Se borrará el curso con su clase y su material. No se puede deshacer.');
      await pulsar(boton(dialogo(f)!, 'Borrar el curso'));
      await responder('DELETE', RUTA, null);
      expect(url()).toBe('/profesor/cursos');
    });
  });

  describe('datos y reunión', () => {
    it('guarda los datos del curso', async () => {
      await abrir(curso({ u1: ['a'] }));
      await escribir(uno(f, '#editar-curso-titulo'), 'Curso dos');
      await pulsar(boton(f, 'Guardar cambios'));
      const p = await responder('PATCH', RUTA, curso({ u1: ['a'] }, { titulo: 'Curso dos' }));
      expect(p.request.body).toEqual({ instrumento: 'piano', nivel: 'Inicial', titulo: 'Curso dos', descripcion: 'Descripción del curso.', acceso: 'GRATIS' });
      expect(texto(uno(f, 'h1'))).toBe('Curso dos');
    });

    it('un cambio en el plan no borra lo que se estaba escribiendo en los datos', async () => {
      await abrir(curso({ u1: ['a', 'b'] }));
      await escribir(uno(f, '#editar-curso-titulo'), 'A medias');
      await pulsar(id('bajar-a'));
      await enviado({ u1: ['b', 'a'] });
      expect(uno<HTMLInputElement>(f, '#editar-curso-titulo').value).toBe('A medias');
    });

    it('ni lo que se estaba escribiendo en la reunión', async () => {
      await abrir(curso({ u1: ['a', 'b'] }));
      await escribir(uno(f, '#reunion-horario'), 'Jueves a las');
      await pulsar(id('bajar-a'));
      await enviado({ u1: ['b', 'a'] });
      expect(uno<HTMLInputElement>(f, '#reunion-horario').value).toBe('Jueves a las');
    });

    it('ni los cambios sin guardar de una reunión que ya existe', async () => {
      const reunion = { url: 'https://zoom.us/j/1', horario: 'Lunes a las 10:00', zona: 'America/Lima' };
      await abrir(curso({ u1: ['a', 'b'] }, { reunion }));
      await escribir(uno(f, '#reunion-horario'), 'Martes a las 11:00');
      await pulsar(id('bajar-a'));
      (await peticion('PATCH', `${RUTA}/plan`)).flush(curso({ u1: ['b', 'a'] }, { reunion: { ...reunion } }));
      await asentar();
      expect(uno<HTMLInputElement>(f, '#reunion-horario').value).toBe('Martes a las 11:00');
    });

    it('añade la reunión y la quita con confirmación', async () => {
      const reunion = { url: 'https://zoom.us/j/1', horario: 'Lunes a las 10:00', zona: 'America/Lima' };
      await abrir(curso({ u1: ['a'] }));
      await escribir(uno(f, '#reunion-url'), reunion.url);
      await escribir(uno(f, '#reunion-horario'), reunion.horario);
      const zona = uno<HTMLSelectElement>(f, '#reunion-zona');
      zona.value = reunion.zona;
      zona.dispatchEvent(new Event('change'));
      await pulsar(boton(f, 'Añadir reunión'));
      expect((await responder('PUT', `${RUTA}/reunion`, curso({ u1: ['a'] }, { reunion }))).request.body).toEqual(reunion);
      expect(anuncio()).toBe('Reunión semanal añadida. La verán quienes tengan una suscripción vigente.');
      await pulsar(boton(f, 'Quitar la reunión'));
      await pulsar(boton(dialogo(f)!, 'Quitar la reunión'));
      await responder('DELETE', `${RUTA}/reunion`, curso({ u1: ['a'] }));
      expect(anuncio()).toBe('Reunión semanal quitada.');
      expect(hayBoton(f, 'Añadir reunión')).toBe(true);
    });
  });
});
