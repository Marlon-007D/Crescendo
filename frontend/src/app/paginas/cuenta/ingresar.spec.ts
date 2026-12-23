import { ComponentFixture } from '@angular/core/testing';
import {
  API, asentar, aviso, boton, errorDe, escribir, fallar, montar, peticion, preparar, pulsar, responder, respuestaSesion,
  salirDe, sinPeticiones, texto, uno, url,
} from '../../../pruebas/utiles';
import { Ingresar } from './ingresar';

describe('/ingresar', () => {
  let f: ComponentFixture<Ingresar>;
  const correo = () => uno<HTMLInputElement>(f, '#correo');
  const clave = () => uno<HTMLInputElement>(f, '#clave');
  const enviar = () => uno(f, 'button[type=submit]');

  async function abrir(entradas: Record<string, unknown> = {}): Promise<void> {
    f = await montar(Ingresar, entradas);
  }
  async function rellenar(c = 'ana@ejemplo.com', k = 'una frase cualquiera'): Promise<void> {
    await escribir(correo(), c);
    await escribir(clave(), k);
  }

  beforeEach(() => preparar());
  afterEach(() => vi.useRealTimers());

  it('vacío no se envía: marca los dos campos y lleva el foco al primero', async () => {
    await abrir();
    await pulsar(enviar());
    expect(errorDe(correo())).toBe('Escribe tu correo.');
    expect(errorDe(clave())).toBe('Escribe tu contraseña.');
    expect(document.activeElement).toBe(correo());
    await sinPeticiones();
  });

  it('si solo falta la contraseña, el foco va a ella', async () => {
    await abrir();
    await escribir(correo(), 'ana@ejemplo.com');
    await pulsar(enviar());
    expect(errorDe(correo())).toBeNull();
    expect(document.activeElement).toBe(clave());
    await sinPeticiones();
  });

  it('no regaña antes de tiempo: ni al pasar por un campo vacío ni mientras se escribe', async () => {
    await abrir();
    await escribir(correo(), 'ana@');
    expect(errorDe(correo())).toBeNull();
    await escribir(correo(), '');
    await salirDe(correo());
    expect(errorDe(correo())).toBeNull();
    await escribir(correo(), 'ana@');
    await salirDe(correo());
    expect(errorDe(correo())).toBe('Escribe un correo válido, como nombre@ejemplo.com.');
    await escribir(correo(), 'ana@ejemplo.com');
    expect(errorDe(correo())).toBeNull();
  });

  it('ingresa y va al inicio de su rol; mientras, el botón lo dice y no se envía dos veces', async () => {
    await abrir();
    await rellenar('  Ana@Ejemplo.com ');
    await pulsar(enviar());
    expect(texto(enviar())).toBe('Ingresando…');
    expect(enviar().getAttribute('aria-disabled')).toBe('true');
    await pulsar(enviar());
    // responder() falla si hay dos peticiones a la vez
    const p = await responder('POST', '/api/auth/ingresar', respuestaSesion('PROFESOR'));
    expect(p.request.body).toEqual({ correo: 'Ana@Ejemplo.com', clave: 'una frase cualquiera' });
    expect(url()).toBe('/profesor');
    expect(texto(enviar())).toBe('Ingresar');
  });

  it.each([
    ['/estudiante/cursos', '/estudiante/cursos'],
    ['//malo.test', '/estudiante'],
    ['/admin', '/estudiante'],
  ])('con ?volver=%s acaba en %s', async (volver, final) => {
    await abrir({ volver });
    await rellenar();
    await pulsar(enviar());
    await responder('POST', '/api/auth/ingresar', respuestaSesion('ESTUDIANTE'));
    expect(url()).toBe(final);
  });

  it.each([401, 400])('un %i dice siempre lo mismo, sin revelar si el correo existe, y enfoca el aviso', async (estado) => {
    await abrir();
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', '/api/auth/ingresar', estado, { detail: 'No existe esa cuenta' });
    expect(aviso(f)).toBe('Correo o contraseña incorrectos.');
    expect(document.activeElement).toBe(uno(f, '[role=alert]'));
    expect(url()).toBe('/');
    expect(enviar().getAttribute('aria-disabled')).toBe('false');
  });

  it('sin conexión lo dice y deja volver a intentarlo', async () => {
    await abrir();
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', '/api/auth/ingresar', 0);
    expect(aviso(f)).toContain('Comprueba tu conexión');
    await pulsar(enviar());
    expect(aviso(f)).toBeNull();
    await responder('POST', '/api/auth/ingresar', respuestaSesion('ESTUDIANTE'));
    expect(url()).toBe('/estudiante');
  });

  it('tras un 429 no insiste con ese correo hasta que pasa la espera; con otro, sí', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await abrir();
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', '/api/auth/ingresar', 429, {}, { 'Retry-After': '120' });
    expect(aviso(f)).toContain('Espera 2 minutos');

    vi.setSystemTime(Date.now() + 70_000);
    await escribir(correo(), 'ANA@ejemplo.com');
    await pulsar(enviar());
    expect(aviso(f)).toContain('Espera 1 minuto ');
    await sinPeticiones();

    await escribir(correo(), 'otra@ejemplo.com');
    await pulsar(enviar());
    await fallar('POST', '/api/auth/ingresar', 401);

    vi.setSystemTime(Date.now() + 60_000);
    await escribir(correo(), 'ana@ejemplo.com');
    await pulsar(enviar());
    await peticion('POST', '/api/auth/ingresar');
  });

  it('se puede ver y volver a ocultar la contraseña', async () => {
    await abrir();
    expect(clave().type).toBe('password');
    await pulsar(boton(f, 'Mostrar contraseña'));
    expect(clave().type).toBe('text');
    await pulsar(boton(f, 'Ocultar contraseña'));
    expect(clave().type).toBe('password');
  });

  it('avisa si se llega porque la sesión caducó', async () => {
    await abrir({ motivo: 'caducada' });
    expect(texto(uno(f, '[role=status]'))).toBe('Tu sesión ha caducado. Vuelve a ingresar para seguir.');
  });

  it('el enlace a registro conserva el destino', async () => {
    await abrir({ volver: '/clases/k1' });
    expect(boton(f, 'Crea una').getAttribute('href')).toBe('/registro?volver=%2Fclases%2Fk1');
  });

  describe('si falla Google', () => {
    it('lo explica, quita ?error de la dirección y recupera adónde se iba', async () => {
      sessionStorage.setItem('dacapo.volver-google', '/clases/k1');
      await abrir({ error: 'google' });
      expect(aviso(f)).toBe('No se pudo continuar con Google. Vuelve a intentarlo o ingresa con tu correo.');
      expect(url()).toBe('/?volver=%2Fclases%2Fk1');
      expect(sessionStorage.getItem('dacapo.volver-google')).toBeNull();
    });

    it('el inicio del estudiante no se arrastra en la dirección', async () => {
      await abrir({ error: 'google-no-disponible', volver: '/estudiante' });
      expect(aviso(f)).toContain('todavía no está disponible');
      expect(url()).toBe('/');
    });

    it('un ?error= inventado no enseña nada', async () => {
      await abrir({ error: '<b>hola</b>' });
      expect(aviso(f)).toBeNull();
    });
  });

  describe('Continuar con Google', () => {
    const google = () => boton<HTMLAnchorElement>(f, 'Continuar con Google');
    // jsdom no navega: solo interesa lo que se guarda al pulsar
    const irAGoogle = async () => {
      google().addEventListener('click', (e) => e.preventDefault());
      await pulsar(google());
    };

    it('es un enlace al servidor, sin el destino a la vista', async () => {
      await abrir({ volver: '/clases/k1' });
      expect(google().getAttribute('href')).toBe(`${API}/oauth2/authorization/google`);
      await irAGoogle();
      expect(sessionStorage.getItem('dacapo.volver-google')).toBe('/clases/k1');
    });

    it.each([undefined, '//malo.test', '/ingresar'])('no guarda un destino que no vale (%s) y olvida el anterior', async (volver) => {
      sessionStorage.setItem('dacapo.volver-google', '/de-otra-vez');
      await abrir({ volver });
      await irAGoogle();
      await asentar();
      expect(sessionStorage.getItem('dacapo.volver-google')).toBeNull();
    });
  });
});
