import { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Usuario } from '../../sesion/sesion';
import {
  aviso, boton, conSesionDe, errorDe, escribir, fallar, montar, peticion, preparar, pulsar, responder, respuestaSesion,
  salirDe, sinPeticiones, texto, todos, uno, url, usuario,
} from '../../../pruebas/utiles';
import { MiCuenta } from './mi-cuenta';

describe('Mi cuenta', () => {
  let f: ComponentFixture<MiCuenta>;
  const RUTA = '/api/auth/cambiar-clave';
  const actual = () => uno<HTMLInputElement>(f, '#clave-actual');
  const nueva = () => uno<HTMLInputElement>(f, '#clave-nueva');
  const enviar = () => uno(f, 'button[type=submit]');

  async function abrir(cambios: Partial<Usuario> = {}): Promise<void> {
    preparar();
    await conSesionDe('PROFESOR', cambios);
    f = await montar(MiCuenta);
    await responder('GET', '/api/auth/yo', usuario('PROFESOR', cambios));
  }
  async function rellenar(): Promise<void> {
    await escribir(actual(), 'la clave de antes');
    await escribir(nueva(), 'una frase bien larga');
  }
  afterEach(() => vi.useRealTimers());

  it('enseña los datos de la cuenta, puestos al día', async () => {
    preparar();
    await conSesionDe('PROFESOR');
    f = await montar(MiCuenta);
    await responder('GET', '/api/auth/yo', usuario('PROFESOR', { nombre: 'Nombre al día' }));
    expect(todos(f, 'dd').map(texto)).toEqual(['Nombre al día', 'profesor@ejemplo.test', 'Docente']);
  });

  it('si no se pueden poner al día, se quedan los de la sesión', async () => {
    preparar();
    await conSesionDe('PROFESOR');
    f = await montar(MiCuenta);
    await fallar('GET', '/api/auth/yo', 500);
    expect(todos(f, 'dd').map(texto)[0]).toBe('Persona de prueba');
  });

  it('quien entra con Google no tiene contraseña que cambiar', async () => {
    await abrir({ tieneClave: false });
    expect(todos(f, 'form')).toHaveLength(0);
    expect(texto(f)).toContain('tu cuenta no tiene contraseña');
  });

  it('comprueba los dos campos antes de enviar', async () => {
    await abrir();
    await pulsar(enviar());
    expect(errorDe(actual())).toBe('Escribe tu contraseña actual.');
    expect(errorDe(nueva())).toBe('Escribe la contraseña nueva.');
    expect(document.activeElement).toBe(actual());
    await escribir(actual(), 'la misma de siempre');
    await escribir(nueva(), 'la misma de siempre');
    await pulsar(enviar());
    expect(errorDe(nueva())).toBe('La contraseña nueva tiene que ser distinta de la actual.');
    expect(document.activeElement).toBe(nueva());
    await sinPeticiones();
  });

  it('cambia la contraseña, vacía los campos y lo confirma', async () => {
    await abrir();
    await rellenar();
    await pulsar(boton(f, 'Mostrar contraseña nueva'));
    expect(nueva().type).toBe('text');
    await pulsar(enviar());
    expect(texto(enviar())).toBe('Cambiando…');
    await pulsar(enviar());
    const p = await responder('POST', RUTA, respuestaSesion('PROFESOR', 'token-2'));
    expect(p.request.body).toEqual({ claveActual: 'la clave de antes', claveNueva: 'una frase bien larga' });
    expect([actual().value, nueva().value, nueva().type]).toEqual(['', '', 'password']);
    const hecho = uno(f, 'form [role=status]');
    expect(texto(hecho)).toContain('Contraseña cambiada.');
    expect(document.activeElement).toBe(hecho);
    expect([errorDe(actual()), errorDe(nueva())]).toEqual([null, null]);
  });

  it.each([
    ['claveActual', () => actual()],
    ['claveNueva', () => nueva()],
  ])('un error del servidor en %s sale en su campo y se borra al corregir', async (campo, el) => {
    await abrir();
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 400, { errores: { [campo]: 'No vale.' } });
    expect(errorDe(el())).toBe('No vale.');
    expect(document.activeElement).toBe(el());
    await escribir(el(), 'algo distinto y largo');
    expect(errorDe(el())).toBeNull();
  });

  it('un 400 que no es de ningún campo se explica en el aviso', async () => {
    await abrir();
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 400, { detail: 'Tu cuenta no tiene contraseña.', errores: { otro: 'x' } });
    expect(aviso(f)).toBe('Tu cuenta no tiene contraseña.');
  });

  it('un 401 cierra la sesión y pide ingresar', async () => {
    await abrir();
    await TestBed.inject(Router).navigateByUrl('/profesor/cuenta');
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 401);
    expect(url()).toBe('/ingresar?volver=%2Fprofesor%2Fcuenta&motivo=caducada');
  });

  it('tras un 429 espera antes de volver a enviar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await abrir();
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 429, {}, { 'Retry-After': '30' });
    await pulsar(enviar());
    expect(aviso(f)).toContain('Espera 1 minuto ');
    await sinPeticiones();
    vi.setSystemTime(Date.now() + 31_000);
    await pulsar(enviar());
    await peticion('POST', RUTA);
  });

  it('el contador y el error al dejar el campo', async () => {
    await abrir();
    await escribir(nueva(), 'corta');
    expect(texto(uno(f, '#clave-nueva-cuenta'))).toBe('Llevas 5 de 12 caracteres.');
    await salirDe(nueva());
    expect(errorDe(nueva())).toBe('La contraseña debe tener al menos 12 caracteres (llevas 5).');
    await escribir(nueva(), 'x'.repeat(70));
    expect(texto(uno(f, '#clave-nueva-cuenta'))).toBe('Longitud correcta. Te quedan 2 bytes de 72.');
  });
});
