import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { conSesionDe, fallar, preparar, peticion, respuestaSesion, texto, url } from '../../pruebas/utiles';
import { routes } from '../app.routes';
import { Rol, Sesion } from './sesion';

/** Las rutas de verdad de la aplicación: lo que se comprueba es adónde acaba llegando cada cuenta. */
describe('Guardas y redirecciones', () => {
  beforeEach(() => preparar({ rutas: routes }));

  async function ir(destino: string): Promise<string> {
    const h = await RouterTestingHarness.create();
    await h.navigateByUrl(destino);
    return url();
  }

  describe('sin sesión', () => {
    it.each([
      ['/estudiante', '/ingresar?volver=%2Festudiante'],
      ['/estudiante/cursos/c1', '/ingresar?volver=%2Festudiante%2Fcursos%2Fc1'],
      ['/profesor/cursos', '/ingresar?volver=%2Fprofesor%2Fcursos'],
      ['/admin/usuarios?pagina=2', '/ingresar?volver=%2Fadmin%2Fusuarios%3Fpagina%3D2'],
      ['/mi-cuenta', '/ingresar?volver=%2Fmi-cuenta'],
      ['/mi-aprendizaje', '/ingresar?volver=%2Festudiante'],
      ['/acceso-denegado', '/ingresar?volver=%2Facceso-denegado'],
      ['/ingresar', '/ingresar'],
      ['/clases/k1', '/clases/k1'],
      ['/planes', '/planes'],
      ['/no-existe', '/no-existe'],
    ])('%s → %s', async (pedida, final) => {
      expect(await ir(pedida)).toBe(final);
    });
  });

  describe('con sesión', () => {
    it.each<[Rol, string, string]>([
      // cada cual, a su módulo
      ['ESTUDIANTE', '/', '/estudiante'],
      ['PROFESOR', '/', '/profesor'],
      ['ADMIN', '/', '/admin'],
      ['ESTUDIANTE', '/planes', '/estudiante'],
      // los módulos ajenos no se abren
      ['ESTUDIANTE', '/admin', '/acceso-denegado'],
      ['ESTUDIANTE', '/profesor/cursos', '/acceso-denegado'],
      ['PROFESOR', '/admin/usuarios', '/acceso-denegado'],
      ['PROFESOR', '/estudiante', '/acceso-denegado'],
      ['ADMIN', '/estudiante', '/acceso-denegado'],
      // administración sí entra en el área de profesor
      ['ADMIN', '/profesor/cursos', '/profesor/cursos'],
      ['PROFESOR', '/profesor/cursos', '/profesor/cursos'],
      ['ADMIN', '/admin/suscripciones', '/admin/suscripciones'],
      // ingresar y registro, con la sesión ya abierta
      ['ESTUDIANTE', '/ingresar?volver=%2Festudiante%2Fcursos', '/estudiante/cursos'],
      ['ESTUDIANTE', '/ingresar?volver=%2Fadmin', '/estudiante'],
      ['PROFESOR', '/registro', '/profesor'],
      ['ADMIN', '/ingresar?volver=%2F%2Fmalo.test', '/admin'],
      // una clase pública, dentro del módulo
      ['ESTUDIANTE', '/clases/k1', '/estudiante/clases/k1'],
      ['PROFESOR', '/clases/k1', '/profesor/clases/k1'],
      ['ADMIN', '/clases/k1', '/profesor/clases/k1'],
      // rutas antiguas
      ['PROFESOR', '/mi-cuenta', '/profesor/cuenta'],
      ['ADMIN', '/mi-cuenta', '/admin/cuenta'],
      ['ADMIN', '/admin?pestana=usuarios', '/admin/usuarios'],
      ['ADMIN', '/admin?pestana=cursos', '/admin?pestana=cursos'],
    ])('%s: %s → %s', async (rol, pedida, final) => {
      await conSesionDe(rol);
      expect(await ir(pedida)).toBe(final);
    });

    it('«Ver sitio público» deja ver la portada y sus páginas sin salir de la sesión', async () => {
      await conSesionDe('ESTUDIANTE');
      await RouterTestingHarness.create();
      await TestBed.inject(Router).navigateByUrl('/planes', { state: { publico: true } });
      expect(url()).toBe('/planes');
      expect(TestBed.inject(Sesion).estado()).toBe('con-sesion');
    });
  });

  describe('mientras se comprueba la sesión', () => {
    async function abrirConPista(): Promise<{ h: RouterTestingHarness; navegacion: Promise<unknown> }> {
      localStorage.setItem('dacapo.sesion', '1');
      TestBed.inject(Sesion).recuperar();
      const h = await RouterTestingHarness.create();
      return { h, navegacion: h.navigateByUrl('/admin/usuarios') };
    }

    it('espera sin enseñar nada y entra si la sesión vale', async () => {
      const { h, navegacion } = await abrirConPista();
      const p = await peticion('POST', '/api/auth/renovar');
      expect(url()).toBe('/');
      expect(texto(h.fixture)).toBe('');
      p.flush(respuestaSesion('ADMIN'));
      await navegacion;
      expect(url()).toBe('/admin/usuarios');
    });

    it('espera y manda a ingresar si ya no vale', async () => {
      const { navegacion } = await abrirConPista();
      await fallar('POST', '/api/auth/renovar', 401);
      await navegacion;
      expect(url()).toBe('/ingresar?volver=%2Fadmin%2Fusuarios');
    });
  });

  it('un estudiante que entra donde no debe no llega a pedir los datos de administración', async () => {
    await conSesionDe('ESTUDIANTE');
    await ir('/admin/usuarios');
    TestBed.inject(HttpTestingController).expectNone((p) => p.url.includes('/api/admin/'));
    expect(texto(document.querySelector('h1'))).toBe('Esta sección no es para tu cuenta');
  });
});
