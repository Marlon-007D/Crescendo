import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Location } from '@angular/common';
import {
  PaginaVacia, abrir, asentar, aviso, boton, conSesionDe, dialogo, elegir, escribir, fallar, hayBoton, peticion, preparar, pulsar,
  responder, sinPeticiones, texto, textos, todos, uno, url,
} from '../../../pruebas/utiles';
import { fijarMedio } from '../../../pruebas/navegador';
import { Admin } from './admin';
import { CuentaAdmin, PaginaCuentas } from './admin-api';

const LISTA = '/api/admin/usuarios';
const cuenta = (n: number, cambios: Partial<CuentaAdmin> = {}): CuentaAdmin => ({
  id: `u${n}`, correo: `persona${n}@ejemplo.test`, nombre: `Persona ${n}`, rol: 'ESTUDIANTE', activo: true, tieneClave: true,
  conGoogle: false, creadoEn: '2026-03-05T12:00:00Z', ...cambios,
});
const pagina = (usuarios: CuentaAdmin[], cambios: Partial<PaginaCuentas> = {}): PaginaCuentas => ({
  usuarios, pagina: 0, tamano: 10, totalElementos: usuarios.length, totalPaginas: 1, ...cambios,
});
const diez = (desde = 0): CuentaAdmin[] => Array.from({ length: 10 }, (_, i) => cuenta(desde + i));

describe('/admin/usuarios', () => {
  let f: ComponentFixture<unknown>;

  beforeEach(async () => {
    preparar({ rutas: [{ path: 'admin/usuarios', component: Admin }, { path: '**', component: PaginaVacia }] });
    await conSesionDe('ADMIN');
  });
  afterEach(() => vi.useRealTimers());

  async function abrirCon(datos: PaginaCuentas, direccion = '/admin/usuarios'): Promise<Record<string, string>> {
    f = await abrir(direccion);
    const p = await responder('GET', LISTA, datos);
    return parametros(p.request.urlWithParams);
  }
  const parametros = (u: string): Record<string, string> => Object.fromEntries(new URL(u).searchParams);
  const filtro = (id: string) => uno<HTMLSelectElement>(f, `#filtro-${id}`);

  describe('listado', () => {
    it('pide la primera página de 10 y enseña cada cuenta', async () => {
      expect(await abrirCon(pagina([
        cuenta(1), cuenta(2, { rol: 'PROFESOR', activo: false, conGoogle: true }), cuenta(3, { tieneClave: false, conGoogle: true }),
      ]))).toEqual({ pagina: '0', tamano: '10' });
      expect(texto(uno(f, '.resumen'))).toBe('3 cuentas');
      const filas = textos(f, '.tarjeta');
      expect(filas).toHaveLength(3);
      expect(filas[0]).toContain('persona1@ejemplo.test');
      expect(filas[0]).toContain('AccesoContraseña');
      expect(filas[1]).toContain('RolDocente');
      expect(filas[1]).toContain('EstadoDesactivada');
      expect(filas[1]).toContain('AccesoContraseña y Google');
      expect(filas[2]).toContain('AccesoSolo Google');
    });

    it('pasa de tarjetas a tabla cuando hay sitio, con las mismas cuentas', async () => {
      await abrirCon(pagina([cuenta(1), cuenta(2, { activo: false })]));
      expect(todos(f, 'table')).toHaveLength(0);
      fijarMedio('(min-width: 1200px)', true);
      await asentar();
      expect(textos(f, 'tbody .nombre')).toEqual(['Persona 1', 'Persona 2']);
      expect(textos(f, 'tbody .estado')).toEqual(['Activa', 'Desactivada']);
      expect(todos(f, '.tarjeta')).toHaveLength(0);
    });

    it('en la propia cuenta no hay botones: nadie se quita el rol a sí mismo', async () => {
      await abrirCon(pagina([cuenta(1, { id: 'id-ADMIN' }), cuenta(2)]));
      const [mia, otra] = todos(f, '.tarjeta');
      expect(hayBoton(mia, 'Cambiar rol')).toBe(false);
      expect(texto(mia)).toContain('Es tu cuenta');
      expect(hayBoton(otra, 'Cambiar rol')).toBe(true);
    });

    it.each([
      [403, 'Tu cuenta ya no tiene permiso de administración. Si te lo han cambiado, sal y vuelve a ingresar.'],
      [0, 'No hemos podido conectar con el servidor. Comprueba tu conexión y vuelve a intentarlo.'],
      [500, 'No se han podido cargar las cuentas. Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.'],
    ])('un fallo %i se explica y se puede reintentar', async (estado, mensaje) => {
      f = await abrir('/admin/usuarios');
      await fallar('GET', LISTA, estado);
      expect(aviso(f)).toBe(mensaje);
      await pulsar(boton(f, 'Reintentar'));
      await responder('GET', LISTA, pagina([cuenta(1)]));
      expect(aviso(f)).toBeNull();
      expect(texto(uno(f, '.resumen'))).toBe('1 cuenta');
    });
  });

  describe('filtros en la dirección', () => {
    it('la dirección manda: se piden y se ven esos filtros', async () => {
      const p = await abrirCon(pagina(diez(20), { pagina: 2, totalPaginas: 6, totalElementos: 1_057 }), '/admin/usuarios?q=ana&rol=PROFESOR&estado=desactivada&pagina=3');
      expect(p).toEqual({ pagina: '2', tamano: '10', q: 'ana', rol: 'PROFESOR', estado: 'desactivada' });
      expect(uno<HTMLInputElement>(f, '#buscar').value).toBe('ana');
      expect([filtro('rol').value, filtro('estado').value]).toEqual(['PROFESOR', 'desactivada']);
      expect(texto(uno(f, '.resumen'))).toBe('Mostrando 21–30 de 1057 cuentas');
    });

    it.each(['?rol=JEFE&estado=rara&pagina=-4', '?pagina=0', '?pagina=1', '?pagina=abc', '?pagina=99999999999999999999'])(
      'lo que no vale se ignora: %s',
      async (busqueda) => {
        expect(await abrirCon(pagina([cuenta(1)]), `/admin/usuarios${busqueda}`)).toEqual({ pagina: '0', tamano: '10' });
      },
    );

    it('cambiar un filtro lo pone en la dirección y vuelve a la primera página', async () => {
      await abrirCon(pagina(diez(10), { pagina: 1, totalPaginas: 3, totalElementos: 25 }), '/admin/usuarios?q=ana&pagina=2');
      await elegir(filtro('rol'), 'ADMIN');
      expect(url()).toBe('/admin/usuarios?q=ana&rol=ADMIN');
      const p = await responder('GET', LISTA, pagina([]));
      expect(parametros(p.request.urlWithParams)).toEqual({ pagina: '0', tamano: '10', q: 'ana', rol: 'ADMIN' });
      expect(texto(uno(f, '.vacio'))).toBe('No hay cuentas que coincidan.');
      await pulsar(boton(f, 'Quitar la búsqueda y los filtros'));
      expect(url()).toBe('/admin/usuarios');
      expect(uno<HTMLInputElement>(f, '#buscar').value).toBe('');
      await responder('GET', LISTA, pagina([cuenta(1)]));
      expect(hayBoton(f, 'Quitar filtros')).toBe(false);
    });

    it('al escribir busca una sola vez, cuando se para de teclear, y sin llenar el historial', async () => {
      await abrirCon(pagina([cuenta(1)]));
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigate');
      vi.useFakeTimers();
      for (const t of ['a', 'an', 'ana ']) {
        await escribir(uno(f, '#buscar'), t);
        await vi.advanceTimersByTimeAsync(200);
      }
      expect(navegar).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(navegar).toHaveBeenCalledTimes(1);
      expect(navegar.mock.calls[0][1]).toMatchObject({ queryParams: { q: 'ana' }, replaceUrl: true });
      const p = await peticion('GET', LISTA);
      expect(parametros(p.request.urlWithParams)['q']).toBe('ana');
    });

    it('Enter busca ya, sin una segunda búsqueda después', async () => {
      await abrirCon(pagina([cuenta(1)]));
      vi.useFakeTimers();
      await escribir(uno(f, '#buscar'), 'ana');
      uno<HTMLFormElement>(f, 'form[role=search]').requestSubmit();
      await asentar();
      expect(url()).toBe('/admin/usuarios?q=ana');
      await responder('GET', LISTA, pagina([cuenta(1)]));
      await vi.advanceTimersByTimeAsync(1_000);
      await sinPeticiones();
    });

    it('la respuesta de una búsqueda vieja que llega tarde no pisa a la nueva', async () => {
      f = await abrir('/admin/usuarios');
      const vieja = await peticion('GET', LISTA);
      await TestBed.inject(Router).navigateByUrl('/admin/usuarios?q=nueva');
      await responder('GET', LISTA, pagina([cuenta(2)]));
      vieja.flush(pagina([cuenta(1)]));
      await asentar();
      expect(textos(f, '.tarjeta .nombre')).toEqual(['Persona 2']);
      expect(uno(f, '.resultados').getAttribute('aria-busy')).toBe('false');
    });

    it('Atrás vuelve al filtro anterior', async () => {
      await abrirCon(pagina([cuenta(1)]));
      await elegir(filtro('estado'), 'activa');
      await responder('GET', LISTA, pagina([cuenta(1)]));
      TestBed.inject(Location).back();
      await vi.waitFor(() => expect(url()).toBe('/admin/usuarios'));
      await asentar();
      expect(url()).toBe('/admin/usuarios');
      const p = await responder('GET', LISTA, pagina([cuenta(1)]));
      expect(parametros(p.request.urlWithParams)).not.toHaveProperty('estado');
      expect(filtro('estado').value).toBe('');
    });
  });

  describe('páginas', () => {
    const tercera = () => pagina(diez(20), { pagina: 2, totalPaginas: 12, totalElementos: 115 });

    it('enseña las páginas alrededor de la actual', async () => {
      await abrirCon(tercera(), '/admin/usuarios?pagina=3');
      expect(textos(f, '.numeros li').map((t) => t.replace('Página ', ''))).toEqual(['1', '2', '3', '4', '5', '…', '12']);
      expect(texto(uno(f, '[aria-current=page]'))).toBe('Página 3');
    });

    it('ir a otra cambia la dirección, bloquea los botones mientras carga y lleva el foco al resumen', async () => {
      await abrirCon(tercera(), '/admin/usuarios?pagina=3');
      await pulsar(boton(f, 'Siguiente página'));
      expect(url()).toBe('/admin/usuarios?pagina=4');
      expect(boton<HTMLButtonElement>(f, 'Siguiente página').disabled).toBe(true);
      const p = await responder('GET', LISTA, pagina(diez(30), { pagina: 3, totalPaginas: 12, totalElementos: 115 }));
      expect(parametros(p.request.urlWithParams)['pagina']).toBe('3');
      expect(document.activeElement).toBe(uno(f, '.resumen'));
      expect(texto(uno(f, '.resumen'))).toBe('Mostrando 31–40 de 115 cuentas');
      await pulsar(boton(f, 'Página 1'));
      expect(url()).toBe('/admin/usuarios');
    });

    it('en los extremos no se puede seguir', async () => {
      await abrirCon(pagina(diez(), { totalPaginas: 2, totalElementos: 15 }));
      expect(boton<HTMLButtonElement>(f, '← Anterior página').disabled).toBe(true);
      expect(boton<HTMLButtonElement>(f, 'Siguiente página').disabled).toBe(false);
      await pulsar(boton(f, 'Página 2'));
      await responder('GET', LISTA, pagina(diez(10).slice(5), { pagina: 1, totalPaginas: 2, totalElementos: 15 }));
      expect(texto(uno(f, '.resumen'))).toBe('Mostrando 11–15 de 15 cuentas');
      expect(boton<HTMLButtonElement>(f, 'Siguiente página').disabled).toBe(true);
    });

    it('con una sola página no hay paginación', async () => {
      await abrirCon(pagina([cuenta(1)]));
      expect(todos(f, 'nav.paginas')).toHaveLength(0);
    });

    it('una página que ya no existe lleva a la última', async () => {
      await abrirCon(pagina([], { pagina: 8, totalPaginas: 2, totalElementos: 14 }), '/admin/usuarios?pagina=9');
      expect(url()).toBe('/admin/usuarios?pagina=2');
      const p = await responder('GET', LISTA, pagina(diez(10).slice(6), { pagina: 1, totalPaginas: 2, totalElementos: 14 }));
      expect(parametros(p.request.urlWithParams)['pagina']).toBe('1');
      expect(texto(uno(f, '.resumen'))).toBe('Mostrando 11–14 de 14 cuentas');
    });
  });

  describe('cambiar el rol', () => {
    const abrirDialogoRol = async () => {
      await abrirCon(pagina([cuenta(1), cuenta(2)]));
      await pulsar(boton(f, 'Cambiar rol de Persona 1'));
      return dialogo(f)!;
    };

    it('pide elegir otro rol: con el actual no se envía nada', async () => {
      const d = await abrirDialogoRol();
      expect(texto(uno(d, '#dialogo-texto'))).toBe('Elige un rol distinto del actual.');
      await pulsar(boton(d, 'Cambiar el rol'));
      expect(aviso(d)).toBe('Elige un rol distinto del actual.');
      await sinPeticiones();
    });

    it('explica qué pasará, lo cambia, lo anuncia y recarga la lista', async () => {
      const d = await abrirDialogoRol();
      await pulsar(uno(d, 'input[value=PROFESOR]'));
      expect(texto(uno(d, '#dialogo-texto'))).toContain('Pasará a Docente. Se cerrarán todas sus sesiones');
      await pulsar(boton(d, 'Cambiar el rol'));
      const p = await responder('PATCH', `${LISTA}/u1/rol`, cuenta(1, { rol: 'PROFESOR' }));
      expect(p.request.body).toEqual({ rol: 'PROFESOR' });
      expect(dialogo(f)).toBeNull();
      expect(texto(uno(f, '.anuncio'))).toContain('Persona 1 ahora es Docente. Sus sesiones se han cerrado.');
      expect(document.activeElement).toBe(uno(f, '.anuncio'));
      await responder('GET', LISTA, pagina([cuenta(1, { rol: 'PROFESOR' }), cuenta(2)]));
      expect(textos(f, '.tarjeta')[0]).toContain('RolDocente');
    });

    it.each([
      [409, 'Tiene que quedar al menos un ADMIN activo.', 'Tiene que quedar al menos un ADMIN activo.'],
      [404, 'x', 'Esa cuenta ya no existe. Recarga la lista.'],
      [403, 'x', 'Tu cuenta ya no tiene permiso de administración.'],
    ])('si el servidor lo rechaza (%i), el motivo sale en el diálogo, que sigue abierto', async (estado, detail, mensaje) => {
      const d = await abrirDialogoRol();
      await pulsar(uno(d, 'input[value=ADMIN]'));
      await pulsar(boton(d, 'Cambiar el rol'));
      await fallar('PATCH', `${LISTA}/u1/rol`, estado, { detail });
      expect(dialogo(f)).not.toBeNull();
      expect(aviso(d)).toBe(mensaje);
      await pulsar(uno(d, 'input[value=PROFESOR]'));
      expect(aviso(d)).toBeNull();
    });

    it('cancelar devuelve el foco al botón que lo abrió', async () => {
      const d = await abrirDialogoRol();
      await pulsar(boton(d, 'Cancelar'));
      expect(dialogo(f)).toBeNull();
      expect(document.activeElement).toBe(boton(f, 'Cambiar rol de Persona 1'));
    });
  });

  describe('activar y desactivar', () => {
    it('desactivar empieza con el foco en Cancelar, avisa y envía el estado contrario', async () => {
      await abrirCon(pagina([cuenta(1)]));
      await pulsar(boton(f, 'Desactivar a Persona 1'));
      const d = dialogo(f)!;
      expect(document.activeElement).toBe(boton(d, 'Cancelar'));
      expect(texto(uno(d, '#dialogo-texto'))).toContain('No podrá ingresar');
      await pulsar(boton(d, 'Desactivar la cuenta'));
      const p = await responder('PATCH', `${LISTA}/u1/estado`, cuenta(1, { activo: false }));
      expect(p.request.body).toEqual({ activo: false });
      expect(texto(uno(f, '.anuncio'))).toContain('Cuenta de Persona 1 desactivada.');
    });

    it('activar una desactivada', async () => {
      await abrirCon(pagina([cuenta(1, { activo: false })]));
      await pulsar(boton(f, 'Activar a Persona 1'));
      await pulsar(boton(dialogo(f)!, 'Activar la cuenta'));
      const p = await responder('PATCH', `${LISTA}/u1/estado`, cuenta(1));
      expect(p.request.body).toEqual({ activo: true });
      expect(texto(uno(f, '.anuncio'))).toContain('Cuenta de Persona 1 activada.');
    });

    it('mientras guarda no se cierra con Escape ni se envía dos veces', async () => {
      await abrirCon(pagina([cuenta(1)]));
      await pulsar(boton(f, 'Desactivar a Persona 1'));
      const d = dialogo(f)!;
      const escape = () => {
        const ev = new Event('cancel', { cancelable: true });
        d.dispatchEvent(ev);
        return ev.defaultPrevented;
      };
      expect(escape()).toBe(false);
      await pulsar(boton(d, 'Desactivar la cuenta'));
      expect(texto(uno(d, 'button[type=submit]'))).toBe('Guardando…');
      expect(escape()).toBe(true);
      await pulsar(uno(d, 'button[type=submit]'));
      await peticion('PATCH', `${LISTA}/u1/estado`);
      await sinPeticiones();
    });
  });

  describe('crear usuario', () => {
    it('abre el formulario con el foco dentro y, al cancelar, lo devuelve al botón', async () => {
      await abrirCon(pagina([cuenta(1)]));
      await pulsar(boton(f, 'Crear usuario'));
      expect(document.activeElement).toBe(uno(f, '#nuevo-nombre'));
      await pulsar(boton(f, 'Cancelar'));
      expect(todos(f, 'app-crear-usuario')).toHaveLength(0);
      expect(document.activeElement).toBe(boton(f, 'Crear usuario'));
    });

    it('al crearla lo anuncia y quita los filtros que la esconderían', async () => {
      await abrirCon(pagina([cuenta(1)]), '/admin/usuarios?rol=ESTUDIANTE&q=per');
      await pulsar(boton(f, 'Crear usuario'));
      await escribir(uno(f, '#nuevo-nombre'), 'Docente Nuevo');
      await escribir(uno(f, '#nuevo-correo'), 'nuevo@ejemplo.test');
      await pulsar(uno(f, 'input[value=PROFESOR]'));
      await escribir(uno(f, '#nuevo-clave'), 'una frase bien larga');
      await pulsar(uno(f, '.crear button[type=submit]'));
      await responder('POST', LISTA, {});
      expect(texto(uno(f, '.anuncio'))).toContain('Cuenta de Docente Nuevo creada.');
      expect(url()).toBe('/admin/usuarios');
      const p = await responder('GET', LISTA, pagina([cuenta(9, { nombre: 'Docente Nuevo' })]));
      expect(parametros(p.request.urlWithParams)).toEqual({ pagina: '0', tamano: '10' });
      expect(todos(f, 'app-crear-usuario')).toHaveLength(0);
    });
  });
});
