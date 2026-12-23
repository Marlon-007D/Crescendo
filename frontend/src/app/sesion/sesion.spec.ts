import { HttpErrorResponse } from '@angular/common/http';
import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import {
  PaginaVacia, asentar, conSesionDe, fallar, peticion, preparar, responder, respuestaSesion, sinPeticiones, url, usuario,
} from '../../pruebas/utiles';
import { Rol, Sesion, destinoSeguro } from './sesion';

const PISTA = 'dacapo.sesion';

function otraPestana(pista: '1' | null, key: string | null = PISTA): void {
  if (pista) localStorage.setItem(PISTA, pista);
  else localStorage.removeItem(PISTA);
  dispatchEvent(new StorageEvent('storage', { key }));
}

describe('Sesion', () => {
  beforeEach(() =>
    preparar({
      rutas: [
        { path: 'privada', component: PaginaVacia, data: { protegida: true } },
        { path: '**', component: PaginaVacia },
      ],
    }),
  );
  afterEach(() => vi.useRealTimers());

  describe('al cargar la página', () => {
    it('sin la pista de una sesión anterior no pregunta nada al servidor', async () => {
      const s = TestBed.inject(Sesion);
      expect(s.estado()).toBe('sin-sesion');
      s.recuperar();
      await sinPeticiones();
      expect(s.estado()).toBe('sin-sesion');
    });

    it('con la pista renueva con la cookie y abre la sesión sin guardar el token', async () => {
      localStorage.setItem(PISTA, '1');
      const s = TestBed.inject(Sesion);
      expect(s.estado()).toBe('comprobando');
      s.recuperar();
      const p = await responder('POST', '/api/auth/renovar', respuestaSesion('PROFESOR', 'token-secreto'));
      expect(p.request.withCredentials).toBe(true);
      expect(s.estado()).toBe('con-sesion');
      expect(s.usuario()).toEqual(usuario('PROFESOR'));
      expect(await s.tokenParaPeticion()).toBe('token-secreto');
      expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('token-secreto');
      expect(document.cookie).not.toContain('token-secreto');
    });

    it('si el servidor dice que ya no hay sesión (401), olvida la pista', async () => {
      localStorage.setItem(PISTA, '1');
      const s = TestBed.inject(Sesion);
      s.recuperar();
      await fallar('POST', '/api/auth/renovar', 401);
      expect(s.estado()).toBe('sin-sesion');
      expect(localStorage.getItem(PISTA)).toBeNull();
    });

    it.each([500, 0])('con un fallo pasajero (%i) sigue sin sesión, pero conserva la pista para la próxima carga', async (estado) => {
      localStorage.setItem(PISTA, '1');
      const s = TestBed.inject(Sesion);
      s.recuperar();
      await fallar('POST', '/api/auth/renovar', estado);
      expect(s.estado()).toBe('sin-sesion');
      expect(localStorage.getItem(PISTA)).toBe('1');
    });

    it('no se queda comprobando para siempre: a los 8 s sin respuesta sigue sin sesión', async () => {
      vi.useFakeTimers();
      localStorage.setItem(PISTA, '1');
      const s = TestBed.inject(Sesion);
      s.recuperar();
      const p = await peticion('POST', '/api/auth/renovar');
      await vi.advanceTimersByTimeAsync(7_900);
      expect(s.estado()).toBe('comprobando');
      await vi.advanceTimersByTimeAsync(200);
      expect(s.estado()).toBe('sin-sesion');
      expect(p.cancelled).toBe(true);
    });

    it('funciona aunque el navegador bloquee el almacenamiento', async () => {
      const bloqueado = () => {
        throw new DOMException('bloqueado', 'SecurityError');
      };
      vi.stubGlobal('localStorage', { getItem: bloqueado, setItem: bloqueado, removeItem: bloqueado, clear: () => undefined });
      const s = await conSesionDe('ESTUDIANTE');
      expect(s.estado()).toBe('con-sesion');
      const fuera = s.salir();
      await responder('POST', '/api/auth/salir', null);
      await fuera;
      expect(s.estado()).toBe('sin-sesion');
    });
  });

  it('ingresar y registrar envían los datos con la cookie y abren la sesión', async () => {
    const s = TestBed.inject(Sesion);
    const ingreso = s.ingresar({ correo: 'ana@ejemplo.test', clave: 'frase larga de prueba' });
    const p = await responder('POST', '/api/auth/ingresar', respuestaSesion('ADMIN'));
    await ingreso;
    expect(p.request.body).toEqual({ correo: 'ana@ejemplo.test', clave: 'frase larga de prueba' });
    expect(p.request.withCredentials).toBe(true);
    expect(s.usuario()?.rol).toBe('ADMIN');
    expect(localStorage.getItem(PISTA)).toBe('1');

    const alta = s.registrar({ nombre: 'Ana', correo: 'ana@ejemplo.test', clave: 'frase larga de prueba' });
    const r = await responder('POST', '/api/auth/registro', respuestaSesion('ESTUDIANTE'));
    await alta;
    expect(r.request.body).toEqual({ nombre: 'Ana', correo: 'ana@ejemplo.test', clave: 'frase larga de prueba' });
    expect(s.usuario()?.rol).toBe('ESTUDIANTE');
  });

  it('un ingreso rechazado no abre nada', async () => {
    const s = TestBed.inject(Sesion);
    const ingreso = s.ingresar({ correo: 'ana@ejemplo.test', clave: 'mal' });
    const rechazo = expect(ingreso).rejects.toMatchObject({ status: 401 });
    await fallar('POST', '/api/auth/ingresar', 401);
    await rechazo;
    expect(s.estado()).toBe('sin-sesion');
    expect(localStorage.getItem(PISTA)).toBeNull();
  });

  describe('renovación', () => {
    async function conTokenPorCaducar(segundos: number): Promise<Sesion> {
      const s = TestBed.inject(Sesion);
      const dentro = s.ingresar({ correo: 'a@ejemplo.test', clave: 'x' });
      (await peticion('POST', '/api/auth/ingresar')).flush(respuestaSesion('ESTUDIANTE', 'viejo', segundos / 60));
      await dentro;
      return s;
    }

    it('usa el token mientras le quede más de medio minuto', async () => {
      const s = await conTokenPorCaducar(40);
      expect(await s.tokenParaPeticion()).toBe('viejo');
      await sinPeticiones();
    });

    it('lo cambia antes de usarlo si está a punto de caducar, una sola vez para todas las peticiones', async () => {
      const s = await conTokenPorCaducar(20);
      const tokens = Promise.all([s.tokenParaPeticion(), s.tokenParaPeticion(), s.tokenParaPeticion()]);
      await responder('POST', '/api/auth/renovar', respuestaSesion('ESTUDIANTE', 'nuevo'));
      expect(await tokens).toEqual(['nuevo', 'nuevo', 'nuevo']);
      await sinPeticiones();
    });

    it('dos pestañas nunca renuevan a la vez: la segunda espera a que termine la primera', async () => {
      localStorage.setItem(PISTA, '1');
      const una = TestBed.inject(Sesion);
      const otra = runInInjectionContext(TestBed.inject(EnvironmentInjector), () => new Sesion());
      una.recuperar();
      otra.recuperar();
      // peticion() falla si hay dos a la vez
      const primera = await peticion('POST', '/api/auth/renovar');
      await sinPeticiones();
      expect(otra.estado()).toBe('comprobando');
      primera.flush(respuestaSesion('ESTUDIANTE', 'de-la-primera'));
      const segunda = await peticion('POST', '/api/auth/renovar');
      expect(una.estado()).toBe('con-sesion');
      segunda.flush(respuestaSesion('ESTUDIANTE', 'de-la-segunda'));
      await asentar();
      expect(await otra.tokenParaPeticion()).toBe('de-la-segunda');
    });

    it('sin Web Locks en el navegador también renueva', async () => {
      Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
      localStorage.setItem(PISTA, '1');
      const s = TestBed.inject(Sesion);
      s.recuperar();
      await responder('POST', '/api/auth/renovar', respuestaSesion('ESTUDIANTE'));
      expect(s.estado()).toBe('con-sesion');
    });

    it('si se sale mientras la renovación está en camino, su respuesta no vuelve a abrir la sesión', async () => {
      const s = await conTokenPorCaducar(20);
      const token = s.tokenParaPeticion();
      const p = await peticion('POST', '/api/auth/renovar');
      otraPestana(null);
      expect(s.estado()).toBe('sin-sesion');
      p.flush(respuestaSesion('ESTUDIANTE', 'tardio'));
      expect(await token).toBeNull();
      expect(s.estado()).toBe('sin-sesion');
      expect(s.usuario()).toBeNull();
      expect(localStorage.getItem(PISTA)).toBeNull();
    });

    it('tras un rechazo, si otra petición ya lo renovó usa ese token sin pedir otro', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      expect(await s.tokenTrasRechazo('uno-anterior')).toBe('token-1');
      await sinPeticiones();
    });

    it('tras un rechazo renueva y, si ya no hay sesión, lleva a ingresar recordando dónde estaba', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      await TestBed.inject(Router).navigateByUrl('/privada?x=1');
      const token = s.tokenTrasRechazo('token-1');
      await fallar('POST', '/api/auth/renovar', 401);
      expect(await token).toBeNull();
      expect(s.estado()).toBe('sin-sesion');
      expect(TestBed.inject(Router).parseUrl(url()).queryParams).toEqual({ volver: '/privada?x=1', motivo: 'caducada' });
      expect(url()).toMatch(/^\/ingresar\?/);
    });

    it('tras un rechazo, un fallo pasajero del servidor no echa a nadie', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      const token = s.tokenTrasRechazo('token-1');
      await fallar('POST', '/api/auth/renovar', 503);
      expect(await token).toBeNull();
      expect(s.estado()).toBe('con-sesion');
    });
  });

  it('cerrar por caducidad estando ya en /ingresar no cambia la dirección', async () => {
    const s = await conSesionDe('ESTUDIANTE');
    await TestBed.inject(Router).navigateByUrl('/ingresar?volver=%2Fplanes');
    s.cerrarYPedirIngreso();
    await asentar();
    expect(url()).toBe('/ingresar?volver=%2Fplanes');
    expect(s.estado()).toBe('sin-sesion');
  });

  it.each([null, 0])('salir avisa al servidor y limpia la sesión, también si el aviso falla (%s)', async (fallo) => {
    const s = await conSesionDe('ESTUDIANTE');
    const fuera = s.salir();
    const p = fallo === null ? await responder('POST', '/api/auth/salir', null) : await fallar('POST', '/api/auth/salir', fallo);
    await fuera;
    expect(p.request.withCredentials).toBe(true);
    expect(s.estado()).toBe('sin-sesion');
    expect(s.usuario()).toBeNull();
    expect(await s.tokenParaPeticion()).toBeNull();
    expect(localStorage.getItem(PISTA)).toBeNull();
  });

  describe('otra pestaña', () => {
    it('sale: aquí también, y desde una pantalla privada se pide volver a ingresar', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      await TestBed.inject(Router).navigateByUrl('/privada');
      otraPestana(null);
      await asentar();
      expect(s.estado()).toBe('sin-sesion');
      expect(url()).toBe('/ingresar?volver=%2Fprivada&motivo=caducada');
    });

    it('sale: en una pantalla pública se queda donde está', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      await TestBed.inject(Router).navigateByUrl('/planes');
      otraPestana(null, null); // key null: se borró todo el almacenamiento
      await asentar();
      expect(s.estado()).toBe('sin-sesion');
      expect(url()).toBe('/planes');
    });

    it('entra: aquí se recupera la sesión', async () => {
      const s = TestBed.inject(Sesion);
      otraPestana('1');
      expect(s.estado()).toBe('comprobando');
      await responder('POST', '/api/auth/renovar', respuestaSesion('ADMIN'));
      expect(s.usuario()?.rol).toBe('ADMIN');
    });

    it('cambia otra cosa guardada: no pasa nada', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      otraPestana(null, 'dacapo.instrumento');
      expect(s.estado()).toBe('con-sesion');
      await sinPeticiones();
    });
  });

  describe('cambiar la contraseña', () => {
    const datos = { claveActual: 'la de antes', claveNueva: 'la que viene ahora' };

    it('va con el token y la cookie, y se queda con la sesión nueva', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      const cambio = s.cambiarClave(datos);
      const p = await responder('POST', '/api/auth/cambiar-clave', respuestaSesion('ESTUDIANTE', 'tras-el-cambio'));
      await cambio;
      expect(p.request.headers.get('Authorization')).toBe('Bearer token-1');
      expect(p.request.withCredentials).toBe(true);
      expect(p.request.body).toEqual(datos);
      expect(await s.tokenParaPeticion()).toBe('tras-el-cambio');
    });

    it('sin sesión se rechaza como un 401, sin enviar las contraseñas', async () => {
      await expect(TestBed.inject(Sesion).cambiarClave(datos)).rejects.toEqual(new HttpErrorResponse({ status: 401 }));
      await sinPeticiones();
    });
  });

  it('refrescar trae los datos de la cuenta al día', async () => {
    const s = await conSesionDe('ESTUDIANTE');
    const r = s.refrescarUsuario();
    await responder('GET', '/api/auth/yo', usuario('ESTUDIANTE', { nombre: 'Nombre nuevo', tieneClave: false }));
    await r;
    expect(s.usuario()).toMatchObject({ nombre: 'Nombre nuevo', tieneClave: false });
  });

  describe('al volver de Google', () => {
    it('renueva con la cookie que dejó el servidor', async () => {
      const s = TestBed.inject(Sesion);
      const dentro = s.entrarTrasGoogle();
      await asentar();
      expect(s.estado()).toBe('comprobando');
      await responder('POST', '/api/auth/renovar', respuestaSesion('ESTUDIANTE'));
      expect(await dentro).toBe(true);
    });

    it.each([401, 500])('si no hay sesión (%i) lo dice y no se queda comprobando', async (estado) => {
      const s = TestBed.inject(Sesion);
      const dentro = s.entrarTrasGoogle();
      await fallar('POST', '/api/auth/renovar', estado);
      expect(await dentro).toBe(false);
      expect(s.estado()).toBe('sin-sesion');
    });

    it('si la sesión ya está abierta no la renueva otra vez', async () => {
      const s = await conSesionDe('ESTUDIANTE');
      expect(await s.entrarTrasGoogle()).toBe(true);
      await sinPeticiones();
    });
  });
});

describe('destinoSeguro', () => {
  it.each<[string, unknown, Rol | null, string]>([
    ['una ruta interna, con sus parámetros', '/estudiante/clases/7?x=1#nota', 'ESTUDIANTE', '/estudiante/clases/7?x=1#nota'],
    ['una pública con cualquier rol', '/clases/7', 'PROFESOR', '/clases/7'],
    ['otro sitio, sin protocolo', '//malo.test/robar', 'ESTUDIANTE', '/estudiante'],
    ['otro sitio, con barra invertida', '/\\malo.test', 'ESTUDIANTE', '/estudiante'],
    ['otro sitio, completo', 'https://malo.test', 'PROFESOR', '/profesor'],
    ['un javascript:', 'javascript:alert(1)', 'ADMIN', '/admin'],
    ['una ruta relativa', 'admin', 'ADMIN', '/admin'],
    ['nada', undefined, 'ADMIN', '/admin'],
    ['un parámetro repetido (lista)', ['/planes', '/ayuda'], 'ADMIN', '/admin'],
    ['volver a ingresar (daría vueltas)', '/ingresar?volver=/x', 'ESTUDIANTE', '/estudiante'],
    ['volver al registro', '/registro', 'ESTUDIANTE', '/estudiante'],
    ['una que solo empieza igual que /registro', '/registros', 'ESTUDIANTE', '/registros'],
    ['el módulo de otro rol', '/admin/usuarios', 'ESTUDIANTE', '/estudiante'],
    ['el del estudiante para un docente', '/estudiante', 'PROFESOR', '/profesor'],
    ['la ruta antigua del estudiante para un docente', '/mi-aprendizaje', 'PROFESOR', '/profesor'],
    ['el del profesor para administración, que sí entra', '/profesor/cursos', 'ADMIN', '/profesor/cursos'],
    ['una pública que empieza como un módulo', '/profesores', 'ESTUDIANTE', '/profesores'],
    ['sin saber el rol, la ruta tal cual', '/admin', null, '/admin'],
    ['sin rol ni ruta, el inicio del estudiante', null, null, '/estudiante'],
  ])('%s', (_caso, volver, rol, esperado) => {
    expect(destinoSeguro(volver, rol)).toBe(esperado);
  });
});
