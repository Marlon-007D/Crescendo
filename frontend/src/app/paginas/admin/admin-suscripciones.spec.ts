import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import {
  PaginaVacia, abrir, asentar, aviso, boton, conSesionDe, dialogo, elegir, errorDe, escribir, fallar, hayBoton, peticion, preparar,
  pulsar, responder, sinPeticiones, texto, textos, todos, uno, url,
} from '../../../pruebas/utiles';
import { fijarMedio } from '../../../pruebas/navegador';
import { PaginaSuscripciones, SuscripcionAdmin } from './admin-api';
import { AdminSuscripciones } from './admin-suscripciones';

const LISTA = '/api/admin/suscripciones';
const PLANES = [
  { id: 'mes', instrumento: 'piano', nombre: 'Mensual', meses: 1, activo: true },
  { id: 'ano', instrumento: 'piano', nombre: 'Anual', meses: 12, activo: true },
  { id: 'viejo', instrumento: 'violín', nombre: 'Mensual', meses: 1, activo: false },
];
const suscripcion = (n: number, cambios: Partial<SuscripcionAdmin> = {}): SuscripcionAdmin => ({
  id: `s${n}`, cuenta: { id: `u${n}`, nombre: `Persona ${n}`, correo: `persona${n}@ejemplo.test` },
  plan: { id: 'mes', nombre: 'Mensual', instrumento: 'piano' }, estado: 'vigente', inicio: '2026-03-01T00:30:00Z',
  fin: '2026-04-01T00:30:00Z', origen: 'MANUAL', creadaEn: '2026-03-01T00:30:00Z', creadaPor: { nombre: 'Admin Uno' }, cancelable: true,
  ...cambios,
});
const pagina = (suscripciones: SuscripcionAdmin[], cambios: Partial<PaginaSuscripciones> = {}): PaginaSuscripciones => ({
  suscripciones, pagina: 0, tamano: 10, totalElementos: suscripciones.length, totalPaginas: 1, ...cambios,
});

describe('/admin/suscripciones', () => {
  let f: ComponentFixture<unknown>;
  beforeEach(async () => {
    preparar({ rutas: [{ path: 'admin/suscripciones', component: AdminSuscripciones }, { path: '**', component: PaginaVacia }] });
    await conSesionDe('ADMIN');
  });
  afterEach(() => vi.useRealTimers());

  async function abrirCon(datos: PaginaSuscripciones, busqueda = ''): Promise<Record<string, string>> {
    f = await abrir(`/admin/suscripciones${busqueda}`);
    const p = await responder('GET', LISTA, datos);
    await responder('GET', '/api/admin/planes', { planes: PLANES });
    return parametros(p.request.urlWithParams);
  }
  const parametros = (u: string): Record<string, string> => Object.fromEntries(new URL(u).searchParams);
  const lista = (id: string) => uno<HTMLSelectElement>(f, `#${id}`);
  const elegida = (id: string) => texto(lista(id).selectedOptions[0]);

  it('enseña cada suscripción con sus fechas en UTC y quién la registró', async () => {
    expect(await abrirCon(pagina([
      suscripcion(1),
      suscripcion(2, { estado: 'cancelada', cancelable: false, canceladaEn: '2026-03-09T10:00:00Z', canceladaPor: { nombre: 'Admin Dos' } }),
      suscripcion(3, { origen: 'PASARELA', cancelable: false, creadaPor: undefined }),
    ]))).toEqual({ pagina: '0' });
    const [a, b, c] = todos(f, '.tarjeta');
    expect(texto(a)).toContain('PlanMensual (piano)');
    expect(texto(a)).toContain('EstadoVigente');
    expect(texto(a)).toContain('Vigencia1 mar 2026 – 1 abr 2026');
    expect(texto(a)).toContain('Manual, 1 mar 2026 · Admin Uno');
    expect(texto(b)).toContain('Cancelada el 9 mar 2026 · Admin Dos');
    expect(hayBoton(b, 'Cancelar')).toBe(false);
    expect(texto(c)).toContain('Pasarela, 1 mar 2026');
    expect(texto(c)).toContain('Se gestiona desde la pasarela');
  });

  it('en pantallas anchas, tabla', async () => {
    fijarMedio('(min-width: 1280px)', true);
    await abrirCon(pagina([suscripcion(1), suscripcion(2, { estado: 'vencida' })]));
    expect(textos(f, 'tbody .estado')).toEqual(['Vigente', 'Vencida']);
    fijarMedio('(min-width: 1280px)', false);
    await asentar();
    expect(todos(f, 'table')).toHaveLength(0);
    expect(todos(f, '.tarjeta')).toHaveLength(2);
  });

  describe('filtros y páginas', () => {
    it('la dirección manda, y las listas enseñan el filtro aunque los planes lleguen después', async () => {
      expect(await abrirCon(pagina([suscripcion(1)]), '?estado=vencida&plan=ano&pagina=2')).toEqual({ pagina: '1', estado: 'vencida', plan: 'ano' });
      expect(elegida('filtro-estado')).toBe('Vencida');
      expect(elegida('filtro-plan')).toBe('Anual (piano)');
    });

    it('lo que no vale se ignora', async () => {
      expect(await abrirCon(pagina([]), `?estado=rara&plan=${'x'.repeat(41)}&pagina=0`)).toEqual({ pagina: '0' });
      expect(texto(uno(f, '.vacio'))).toBe('Todavía no hay ninguna suscripción.');
    });

    it('filtrar vuelve a la primera página; quitar los filtros los borra de la dirección', async () => {
      await abrirCon(pagina([suscripcion(1)], { pagina: 1, totalPaginas: 2, totalElementos: 11 }), '?pagina=2');
      expect(texto(uno(f, '.resumen'))).toBe('Mostrando 11–11 de 11 suscripciones');
      await elegir(lista('filtro-plan'), 'ano');
      expect(url()).toBe('/admin/suscripciones?plan=ano');
      await responder('GET', LISTA, pagina([]));
      expect(texto(uno(f, '.vacio'))).toBe('No hay suscripciones con esos filtros.');
      await pulsar(boton(f, 'Quitar los filtros'));
      expect(url()).toBe('/admin/suscripciones');
      await responder('GET', LISTA, pagina([suscripcion(1)]));
      expect(texto(uno(f, '.resumen'))).toBe('1 suscripción');
    });

    it('cambiar de página lleva el foco al resumen', async () => {
      await abrirCon(pagina([suscripcion(1)], { totalPaginas: 9, totalElementos: 85 }));
      expect(textos(f, '.numeros li').map((t) => t.replace('Página ', ''))).toEqual(['1', '2', '3', '4', '5', '…', '9']);
      await pulsar(boton(f, 'Página 9'));
      expect(url()).toBe('/admin/suscripciones?pagina=9');
      await responder('GET', LISTA, pagina([suscripcion(1)], { pagina: 8, totalPaginas: 9, totalElementos: 85 }));
      expect(document.activeElement).toBe(uno(f, '.resumen'));
      expect(boton<HTMLButtonElement>(f, 'Siguiente página').disabled).toBe(true);
    });

    it('una página que ya no existe lleva a la última', async () => {
      await abrirCon(pagina([], { pagina: 5, totalPaginas: 2, totalElementos: 12 }), '?pagina=6');
      expect(url()).toBe('/admin/suscripciones?pagina=2');
    });

    it('una respuesta vieja que llega tarde no pisa a la nueva', async () => {
      f = await abrir('/admin/suscripciones');
      const vieja = await peticion('GET', LISTA);
      await TestBed.inject(Router).navigateByUrl('/admin/suscripciones?estado=vencida');
      await responder('GET', LISTA, pagina([suscripcion(2)]));
      vieja.flush({}, { status: 500, statusText: 'x' });
      await asentar();
      expect(aviso(f)).toBeNull();
      expect(textos(f, '.tarjeta .nombre')).toEqual(['Persona 2']);
    });

    it.each([
      [403, 'Tu cuenta ya no tiene permiso de administración. Si te lo han cambiado, sal y vuelve a ingresar.'],
      [400, 'Ese filtro ya no existe. Quita los filtros y vuelve a intentarlo.'],
      [0, 'No hemos podido conectar con el servidor. Comprueba tu conexión y vuelve a intentarlo.'],
      [500, 'No se han podido cargar las suscripciones. Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.'],
    ])('un fallo %i se explica y se puede reintentar', async (estado, mensaje) => {
      f = await abrir('/admin/suscripciones');
      await fallar('GET', LISTA, estado);
      expect(aviso(f)).toBe(mensaje);
      await pulsar(boton(f, 'Reintentar'));
      await responder('GET', LISTA, pagina([suscripcion(1)]));
      expect(aviso(f)).toBeNull();
    });
  });

  describe('activar', () => {
    async function rellenar(correo: string, plan = 'mes'): Promise<void> {
      await pulsar(boton(f, 'Activar suscripción'));
      await escribir(uno(f, '#activar-correo'), correo);
      await elegir(lista('activar-plan'), plan);
      await pulsar(boton(f, 'Revisar y activar'));
    }

    it('solo ofrece los planes activos y empieza con el foco en el correo', async () => {
      await abrirCon(pagina([]));
      await pulsar(boton(f, 'Activar suscripción'));
      expect(document.activeElement).toBe(uno(f, '#activar-correo'));
      expect(textos(f, '#activar-plan option')).toEqual(['Mensual (piano)', 'Anual (piano)']);
      await pulsar(boton(f, 'Cancelar'));
      expect(document.activeElement).toBe(boton(f, 'Activar suscripción'));
    });

    it.each([['', 'Escribe el correo de la cuenta.'], ['ana@', 'Escribe un correo válido, como nombre@ejemplo.com.']])(
      'con el correo %j no llega a pedir confirmación',
      async (correo, mensaje) => {
        await abrirCon(pagina([]));
        await rellenar(correo);
        expect(errorDe(uno(f, '#activar-correo'))).toBe(mensaje);
        expect(document.activeElement).toBe(uno(f, '#activar-correo'));
        expect(dialogo(f)).toBeNull();
        await escribir(uno(f, '#activar-correo'), 'ana');
        expect(errorDe(uno(f, '#activar-correo'))).toBeNull();
      },
    );

    it.each([
      ['2026-01-31T23:30:00Z', 'mes', '28 de febrero de 2026', '1 mes'],
      ['2027-12-15T00:10:00Z', 'mes', '15 de enero de 2028', '1 mes'],
      ['2028-02-29T12:00:00Z', 'ano', '28 de febrero de 2029', '12 meses'],
    ])('el %s, un plan «%s» se anuncia hasta el %s', async (hoy, plan, hasta, meses) => {
      await abrirCon(pagina([]));
      vi.useFakeTimers({ now: new Date(hoy), toFake: ['Date'] });
      await rellenar('persona1@ejemplo.test', plan);
      const t = texto(uno(dialogo(f)!, '#dialogo-texto'));
      expect(t).toContain(`hasta el ${hasta}`);
      expect(t).toContain(`(${meses})`);
    });

    it('confirma con el foco en Volver, activa, lo anuncia y enseña la lista sin filtros', async () => {
      await abrirCon(pagina([]), '?estado=vencida');
      await rellenar(' persona1@ejemplo.test ', 'ano');
      const d = dialogo(f)!;
      expect(texto(uno(d, 'h2'))).toBe('Activar el plan anual de piano');
      expect(document.activeElement).toBe(boton(d, 'Volver'));
      await sinPeticiones();
      await pulsar(boton(d, 'Activar la suscripción'));
      const p = await responder('POST', LISTA, suscripcion(1));
      expect(p.request.body).toEqual({ correo: 'persona1@ejemplo.test', plan: 'ano' });
      expect(dialogo(f)).toBeNull();
      expect(texto(uno(f, '.anuncio'))).toContain('Suscripción activada para Persona 1 (persona1@ejemplo.test) hasta el 1 abr 2026.');
      expect(url()).toBe('/admin/suscripciones');
      expect(todos(f, 'form.activar')).toHaveLength(0);
    });

    it('al volver a abrir el formulario, el plan que se ve es el que se activa', async () => {
      await abrirCon(pagina([]));
      await pulsar(boton(f, 'Activar suscripción'));
      await elegir(lista('activar-plan'), 'ano');
      await pulsar(boton(f, 'Cancelar'));
      await pulsar(boton(f, 'Activar suscripción'));
      const visto = elegida('activar-plan');
      await escribir(uno(f, '#activar-correo'), 'persona1@ejemplo.test');
      await pulsar(boton(f, 'Revisar y activar'));
      expect(`Activar el plan ${visto.replace(' (', ' de ').replace(')', '').toLowerCase()}`).toBe(texto(uno(dialogo(f)!, 'h2')));
    });

    it('si el servidor lo rechaza, el motivo sale en el diálogo y se puede volver', async () => {
      await abrirCon(pagina([]));
      await rellenar('nadie@ejemplo.test');
      const d = dialogo(f)!;
      await pulsar(boton(d, 'Activar la suscripción'));
      await fallar('POST', LISTA, 404, { detail: 'No hay ninguna cuenta con ese correo.' });
      expect(aviso(d)).toBe('No hay ninguna cuenta con ese correo.');
      await pulsar(boton(d, 'Volver'));
      expect(document.activeElement).toBe(boton(f, 'Revisar y activar'));
      expect(uno<HTMLInputElement>(f, '#activar-correo').value).toBe('nadie@ejemplo.test');
    });

    it('sin planes no se puede activar nada', async () => {
      f = await abrir('/admin/suscripciones');
      await responder('GET', LISTA, pagina([]));
      await fallar('GET', '/api/admin/planes', 500);
      await pulsar(boton(f, 'Activar suscripción'));
      expect(aviso(f)).toBe('No hay planes activos.');
      await escribir(uno(f, '#activar-correo'), 'ana@ejemplo.test');
      await pulsar(boton(f, 'Revisar y activar'));
      expect(dialogo(f)).toBeNull();
    });
  });

  describe('cancelar', () => {
    it('explica qué pierde, la cancela una sola vez y recarga la misma vista', async () => {
      await abrirCon(pagina([suscripcion(1)]), '?estado=vigente');
      await pulsar(boton(f, 'Cancelar la suscripción de Persona 1'));
      const d = dialogo(f)!;
      expect(texto(uno(d, '#dialogo-texto'))).toContain('aunque su plan mensual de piano vencía el 1 abr 2026');
      await pulsar(uno(d, 'button[type=submit]'));
      const escape = new Event('cancel', { cancelable: true });
      d.dispatchEvent(escape);
      expect(escape.defaultPrevented).toBe(true);
      await pulsar(uno(d, 'button[type=submit]'));
      await responder('POST', `${LISTA}/s1/cancelar`, suscripcion(1));
      expect(texto(uno(f, '.anuncio'))).toContain('Suscripción de Persona 1 cancelada.');
      expect(document.activeElement).toBe(uno(f, '.anuncio'));
      const p = await responder('GET', LISTA, pagina([]));
      expect(parametros(p.request.urlWithParams)).toEqual({ pagina: '0', estado: 'vigente' });
    });

    it('un 403 se explica dentro del diálogo', async () => {
      await abrirCon(pagina([suscripcion(1)]));
      await pulsar(boton(f, 'Cancelar la suscripción de Persona 1'));
      await pulsar(uno(dialogo(f)!, 'button[type=submit]'));
      await fallar('POST', `${LISTA}/s1/cancelar`, 403);
      expect(aviso(dialogo(f)!)).toBe('Tu cuenta ya no tiene permiso de administración.');
    });
  });
});
