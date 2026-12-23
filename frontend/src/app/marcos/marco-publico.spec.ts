import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { fijarMedio } from '../../pruebas/navegador';
import {
  abrir, asentar, boton, conSesionDe, fallar, hayBoton, preparar, pulsar, tecla, texto, textos, todos, uno, url,
} from '../../pruebas/utiles';
import { BarraSobre } from '../barra/variante-barra';
import { Rol, Sesion } from '../sesion/sesion';
import { MarcoPublico } from './marco-publico';

@Component({ imports: [BarraSobre], template: '<section id="s1" appBarra="clara">A</section><section id="s2" appBarra="oscura">B</section>' })
class Pagina {}

describe('Marco del sitio público', () => {
  let f: ComponentFixture<unknown>;
  async function entrar(rol: Rol | null = null, direccion = '/'): Promise<void> {
    preparar({ rutas: [{ path: '', component: MarcoPublico, children: [{ path: '**', component: Pagina }] }] });
    if (rol) await conSesionDe(rol);
    f = await abrir(direccion);
  }
  const barra = () => uno(f, 'app-barra');
  const pie = () => uno(f, 'app-pie');
  const menu = () => uno(barra(), '.hamburguesa');
  const abierto = () => menu().getAttribute('aria-expanded') === 'true';

  describe('barra', () => {
    it('sin sesión ofrece ingresar y empezar, y marca la página actual', async () => {
      await entrar(null, '/instrumentos/piano');
      expect(textos(barra(), '.enlaces a')).toEqual(['Instrumentos', 'Planes', 'Profesores', 'Recursos', 'Ayuda']);
      expect(textos(barra(), '[aria-current=page]')).toEqual(['Instrumentos']);
      expect(boton(barra(), 'Ingresar').getAttribute('href')).toBe('/ingresar');
      expect(boton(barra(), 'Empezar').getAttribute('href')).toBe('/registro');
    });

    it.each<[Rol, string, string]>([
      ['ESTUDIANTE', 'Mi aprendizaje', '/estudiante'], ['PROFESOR', 'Área de profesor', '/profesor'], ['ADMIN', 'Administración', '/admin'],
    ])('con sesión de %s solo ofrece volver a su zona', async (rol, nombre, ruta) => {
      await entrar(rol);
      expect(textos(barra(), '.lado a')).toEqual([nombre]);
      expect(boton(barra(), nombre).getAttribute('href')).toBe(ruta);
      expect(textos(pie(), '[aria-label=Cuenta] a')).toEqual([nombre]);
    });

    it('mientras se comprueba la sesión no enseña «Ingresar» para luego quitarlo', async () => {
      localStorage.setItem('dacapo.sesion', '1');
      await entrar();
      const s = TestBed.inject(Sesion);
      s.recuperar();
      await asentar();
      if (s.estado() !== 'comprobando') throw new Error('La prueba necesita una sesión a medio comprobar');
      expect(hayBoton(barra(), 'Ingresar')).toBe(false);
      await fallar('POST', '/api/auth/renovar', 401);
      expect(hayBoton(barra(), 'Ingresar')).toBe(true);
    });

    it('los enlaces conservan el permiso para ver el sitio público con sesión', async () => {
      await entrar('ESTUDIANTE');
      await pulsar(boton(barra(), 'Planes'));
      expect(url()).toBe('/planes');
      expect(TestBed.inject(Router).lastSuccessfulNavigation()?.extras.state).toEqual({ publico: true });
    });
  });

  describe('menú en celular y tableta', () => {
    beforeEach(async () => {
      await entrar();
      await pulsar(menu());
      expect(abierto()).toBe(true);
    });

    it('el Tab da la vuelta dentro del menú, en los dos sentidos', async () => {
      const ultimo = boton(barra(), 'Empezar');
      ultimo.focus();
      expect((await tecla(ultimo, 'Tab')).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(menu());
      expect((await tecla(menu(), 'Tab', { shiftKey: true })).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(ultimo);
      const primero = boton(barra(), 'Instrumentos');
      primero.focus();
      expect((await tecla(primero, 'Tab')).defaultPrevented).toBe(false);
    });

    it('Escape lo cierra y devuelve el foco', async () => {
      boton(barra(), 'Planes').focus();
      await tecla(document, 'Escape');
      expect(abierto()).toBe(false);
      expect(document.activeElement).toBe(menu());
    });

    it.each<[string, () => Promise<unknown>]>([
      ['tocar fuera', () => pulsar(uno(barra(), '.velo'))],
      ['elegir una página', () => pulsar(boton(barra(), 'Ayuda'))],
      ['pasar a escritorio', async () => { fijarMedio('(min-width: 1280px)', true); await asentar(); }],
      ['llevar el foco fuera de la barra', async () => { menu().focus(); uno(f, 'main').focus(); await asentar(); }],
    ])('%s lo cierra', async (_caso, cerrar) => {
      await cerrar();
      expect(abierto()).toBe(false);
      expect(todos(barra(), '.velo')).toHaveLength(0);
    });

    it('cerrado, el Tab es el del navegador', async () => {
      await pulsar(menu());
      const ultimo = boton(barra(), 'Empezar');
      ultimo.focus();
      expect((await tecla(ultimo, 'Tab')).defaultPrevented).toBe(false);
    });
  });

  describe('color de la barra según lo que tiene debajo', () => {
    const colocar = (id: string, top: number, bottom: number) =>
      vi.spyOn(document.getElementById(id)!, 'getBoundingClientRect').mockReturnValue({ top, bottom } as DOMRect);
    const variante = () => ['clara', 'oscura'].filter((v) => uno(barra(), 'header').classList.contains(v));
    const mover = async () => {
      dispatchEvent(new Event('scroll'));
      await new Promise((r) => requestAnimationFrame(r));
      await asentar();
    };

    it('toma la de la sección que cruza su centro (44 px); si no hay, la del tema', async () => {
      await entrar();
      colocar('s1', 0, 45);
      colocar('s2', 45, 500);
      await mover();
      expect(variante()).toEqual(['clara']);
      colocar('s1', -10, 44);
      colocar('s2', 44, 500);
      await mover();
      expect(variante()).toEqual(['oscura']);
      colocar('s2', -500, 10);
      await mover();
      expect(variante()).toEqual([]);
    });
  });

  describe('secciones con #ancla', () => {
    it('desde el pie, el foco pasa a la sección; en la primera carga no', async () => {
      await entrar(null, '/#s1');
      expect(document.activeElement).toBe(document.body);
      await TestBed.inject(Router).navigateByUrl('/#s2');
      await asentar();
      expect(document.activeElement?.id).toBe('s2');
    });

    it('un ancla que no existe no rompe nada', async () => {
      await entrar();
      await TestBed.inject(Router).navigateByUrl('/#nada');
      await asentar();
      expect(document.activeElement).toBe(document.body);
    });

    it('volver a pulsar la sección en la que ya se está vuelve a llevar a ella', async () => {
      await entrar();
      const enlace = () => boton(pie(), 'Cómo funciona');
      await pulsar(enlace());
      expect(url()).toBe('/#como-funciona');
      const antes = TestBed.inject(Router).lastSuccessfulNavigation()!.id;
      await pulsar(enlace());
      expect(TestBed.inject(Router).lastSuccessfulNavigation()!.id).toBeGreaterThan(antes);
    });

    it('«Saltar al contenido» enfoca el contenido sin ir a la portada', async () => {
      await entrar(null, '/planes');
      await pulsar(boton(f, 'Saltar al contenido'));
      expect([document.activeElement?.id, url()]).toEqual(['contenido', '/planes']);
    });
  });

  it('el pie sin sesión ofrece ingresar y registrarse', async () => {
    await entrar();
    expect(textos(pie(), '[aria-label=Cuenta] a')).toEqual(['Ingresar', 'Registro']);
    expect(texto(uno(pie(), '[aria-label=Aprender]'))).toContain('Mi aprendizaje');
  });
});
