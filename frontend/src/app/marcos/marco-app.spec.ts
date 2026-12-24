import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { fijarMedio } from '../../pruebas/navegador';
import {
  PaginaVacia, abrir, asentar, boton, conSesionDe, dialogo, hayBoton, preparar, pulsar, responder, tecla, texto, textos, todos, uno, url,
} from '../../pruebas/utiles';
import { rutasDeModulo } from '../modulos/modulo';
import { AccesoDenegado } from '../paginas/acceso-denegado';
import { NoEncontrada } from '../paginas/no-encontrada';
import { Rol } from '../sesion/sesion';
import { MarcoApp } from './marco-app';

describe('Marco de la aplicación', () => {
  let f: ComponentFixture<unknown>;
  async function entrar(rol: Rol, direccion: string, nombre = 'ámbar Ruiz'): Promise<void> {
    const hijas = [{ path: '404', component: NoEncontrada }, { path: '**', component: PaginaVacia }];
    preparar({
      rutas: [
        { path: 'estudiante', children: rutasDeModulo('estudiante', hijas) },
        { path: 'profesor', children: rutasDeModulo('profesor', hijas) },
        { path: 'admin', children: rutasDeModulo('admin', hijas) },
        { path: 'acceso-denegado', component: MarcoApp, children: [{ path: '', component: AccesoDenegado }] },
        { path: '**', component: PaginaVacia },
      ],
    });
    await conSesionDe(rol, { nombre });
    f = await abrir(direccion);
  }
  const lateral = () => uno(f, '.lateral');
  const cuenta = () => uno<HTMLButtonElement>(f, 'button.usuario');
  const menuCuenta = () => uno(f, '#menu-cuenta');

  describe('menú de cada módulo', () => {
    it.each<[Rol, string, string, string[]]>([
      ['ESTUDIANTE', '/estudiante', 'Mi aprendizaje', ['Inicio', 'Mis cursos', 'Explorar', 'Mi progreso', 'Mi cuenta']],
      ['PROFESOR', '/profesor', 'Área de profesor', ['Resumen', 'Mis cursos', 'Mi cuenta']],
      ['ADMIN', '/admin', 'Administración', ['Resumen', 'Usuarios', 'Suscripciones', 'Planes', 'Mi cuenta']],
    ])('%s solo ve lo suyo', async (rol, ruta, nombre, secciones) => {
      await entrar(rol, ruta);
      expect(texto(uno(f, '.lateral .modulo'))).toBe(nombre);
      expect(textos(lateral(), 'nav a')).toEqual(secciones);
      expect(textos(lateral(), '[aria-current=page]')).toEqual([secciones[0]]);
      for (const a of todos(lateral(), 'nav a')) expect(a.getAttribute('href')).toMatch(new RegExp(`^${ruta}`));
    });

    it('la sección se marca también en sus subrutas; el inicio, solo en la suya', async () => {
      await entrar('ESTUDIANTE', '/estudiante/cursos/c1');
      expect(textos(lateral(), '[aria-current=page]')).toEqual(['Mis cursos']);
    });

    it('administración en el área de profesor tiene cómo volver; un docente no lo ve', async () => {
      await entrar('ADMIN', '/profesor');
      expect(uno(lateral(), '.volver-admin').getAttribute('href')).toBe('/admin');
      expect(textos(lateral(), '.modulo')).toEqual(['Área de profesor']);
    });

    it('un docente no ve «Volver a administración»', async () => {
      await entrar('PROFESOR', '/profesor');
      expect(todos(f, '.volver-admin')).toHaveLength(0);
    });
  });

  describe('menú de la cuenta', () => {
    beforeEach(() => entrar('ESTUDIANTE', '/estudiante'));

    it('se abre con el nombre, el correo y la cuenta de su módulo', async () => {
      expect(menuCuenta().hidden).toBe(true);
      expect(texto(uno(cuenta(), '.inicial'))).toBe('Á');
      await pulsar(cuenta());
      expect([menuCuenta().hidden, cuenta().getAttribute('aria-expanded')]).toEqual([false, 'true']);
      expect(texto(menuCuenta())).toContain('estudiante@ejemplo.test');
      expect(boton(menuCuenta(), 'Mi cuenta').getAttribute('href')).toBe('/estudiante/cuenta');
    });

    it('Escape lo cierra y devuelve el foco al botón', async () => {
      await pulsar(cuenta());
      boton(menuCuenta(), 'Salir').focus();
      await tecla(document, 'Escape');
      expect(menuCuenta().hidden).toBe(true);
      expect(document.activeElement).toBe(cuenta());
    });

    it('se cierra al tocar fuera, no al tocar dentro', async () => {
      await pulsar(cuenta());
      await pulsar(uno(menuCuenta(), '.quien'));
      expect(menuCuenta().hidden).toBe(false);
      await pulsar(uno(f, 'main'));
      expect(menuCuenta().hidden).toBe(true);
    });

    it('se cierra cuando el foco sale con el Tab', async () => {
      await pulsar(cuenta());
      cuenta().focus();
      boton(menuCuenta(), 'Salir').focus();
      await asentar();
      expect(menuCuenta().hidden).toBe(false);
      uno(f, 'main').focus();
      await asentar();
      expect(menuCuenta().hidden).toBe(true);
    });

    it('salir avisa al servidor, cierra la sesión y vuelve al sitio público', async () => {
      await pulsar(cuenta());
      await pulsar(boton(menuCuenta(), 'Salir'));
      await responder('POST', '/api/auth/salir', null);
      expect(url()).toBe('/');
    });

    it('«Ver sitio público» lleva a la portada con el permiso para verla', async () => {
      await pulsar(cuenta());
      await pulsar(boton(menuCuenta(), 'Ver sitio público'));
      expect(url()).toBe('/');
      expect(TestBed.inject(Router).lastSuccessfulNavigation()?.extras.state).toEqual({ publico: true });
    });
  });

  describe('panel del celular', () => {
    beforeEach(() => entrar('ESTUDIANTE', '/estudiante/cursos'));
    const menu = () => {
      const b = uno(f, '.boton-menu');
      // jsdom no calcula posiciones: el botón está a la vista (en celular y tableta)
      Object.defineProperty(b, 'offsetParent', { value: document.body, configurable: true });
      return b;
    };
    const bloqueada = () => document.documentElement.classList.contains('sin-desplazamiento');

    it('se abre en la sección actual, sin que la página se mueva debajo', async () => {
      await pulsar(menu());
      expect(dialogo(f)).not.toBeNull();
      expect(texto(document.activeElement)).toBe('Mis cursos');
      expect([bloqueada(), menu().getAttribute('aria-expanded')]).toEqual([true, 'true']);
    });

    it.each<[string, () => Promise<unknown>]>([
      ['el botón de cerrar', () => pulsar(boton(dialogo(f)!, '✕Cerrar el menú'))],
      ['tocar el fondo', () => pulsar(dialogo(f)!)],
      ['elegir una sección', () => pulsar(boton(dialogo(f)!, 'Explorar'))],
      ['pasar a escritorio', async () => { fijarMedio('(min-width: 1024px)', true); await asentar(); }],
    ])('%s lo cierra, suelta la página y devuelve el foco', async (_caso, cerrar) => {
      await pulsar(menu());
      await cerrar();
      expect(dialogo(f)).toBeNull();
      expect([bloqueada(), menu().getAttribute('aria-expanded')]).toEqual([false, 'false']);
      expect(document.activeElement).toBe(menu());
    });

    it('tocar dentro del panel no lo cierra', async () => {
      await pulsar(menu());
      await pulsar(uno(dialogo(f)!, '.panel-cabeza'));
      expect(dialogo(f)).not.toBeNull();
    });
  });

  it('«Saltar al contenido» enfoca el contenido sin cambiar de página', async () => {
    await entrar('ESTUDIANTE', '/estudiante/cursos');
    await pulsar(boton(f, 'Saltar al contenido'));
    expect(document.activeElement?.id).toBe('contenido');
    expect(url()).toBe('/estudiante/cursos');
  });

  it('acceso denegado: con el menú del rol propio y salida a su zona', async () => {
    await entrar('PROFESOR', '/acceso-denegado');
    expect(texto(uno(f, '.lateral .modulo'))).toBe('Área de profesor');
    expect(boton(f, 'Ir a área de profesor').getAttribute('href')).toBe('/profesor');
    expect(hayBoton(f, 'Ir a administración')).toBe(false);
  });

  it('la 404 dentro de un módulo vuelve al inicio del módulo', async () => {
    await entrar('ESTUDIANTE', '/estudiante/404');
    expect(boton(f, 'Ir al inicio').getAttribute('href')).toBe('/estudiante');
  });
});
