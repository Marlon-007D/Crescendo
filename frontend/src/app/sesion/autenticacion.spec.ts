import { HttpClient } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import {
  API, asentar, conSesionDe, fallar, peticion, preparar, responder, respuestaSesion, sinPeticiones, url,
} from '../../pruebas/utiles';

const pedir = (ruta: string) => firstValueFrom(TestBed.inject(HttpClient).get(API + ruta));

describe('Interceptor de autenticación', () => {
  beforeEach(() => preparar());

  it('pone el token en las peticiones a la API', async () => {
    await conSesionDe('ESTUDIANTE');
    const r = pedir('/api/catalogo');
    const p = await responder('GET', '/api/catalogo', { ok: 1 });
    expect(p.request.headers.get('Authorization')).toBe('Bearer token-1');
    expect(await r).toEqual({ ok: 1 });
  });

  it('sin sesión la petición sale sin token', async () => {
    const r = pedir('/api/catalogo');
    const p = await responder('GET', '/api/catalogo', {});
    await r;
    expect(p.request.headers.has('Authorization')).toBe(false);
  });

  it('nunca manda el token fuera de la API, aunque la dirección se parezca', async () => {
    await conSesionDe('ESTUDIANTE');
    const http = TestBed.inject(HttpTestingController);
    const cliente = TestBed.inject(HttpClient);
    for (const u of ['https://otro.test/api/x', `${API}.malo.test/api/x`, 'datos/catalogo.json', `${API}/otra`]) {
      cliente.get(u).subscribe();
      const p = http.expectOne(u);
      expect(p.request.headers.has('Authorization'), u).toBe(false);
      expect(p.request.withCredentials, u).toBe(false);
      p.flush({});
    }
  });

  it('un 401 renueva una vez y repite la petición con el token nuevo', async () => {
    await conSesionDe('ESTUDIANTE');
    const r = pedir('/api/mi-aprendizaje');
    await fallar('GET', '/api/mi-aprendizaje', 401);
    await responder('POST', '/api/auth/renovar', respuestaSesion('ESTUDIANTE', 'token-2'));
    const p = await responder('GET', '/api/mi-aprendizaje', { cursos: [] });
    expect(p.request.headers.get('Authorization')).toBe('Bearer token-2');
    expect(await r).toEqual({ cursos: [] });
    expect(url()).toBe('/');
  });

  it('varias peticiones rechazadas a la vez comparten una sola renovación', async () => {
    await conSesionDe('ESTUDIANTE');
    const r = Promise.all([pedir('/api/a'), pedir('/api/b')]);
    await fallar('GET', '/api/a', 401);
    await fallar('GET', '/api/b', 401);
    await responder('POST', '/api/auth/renovar', respuestaSesion('ESTUDIANTE', 'token-2'));
    await responder('GET', '/api/a', { a: 1 });
    await responder('GET', '/api/b', { b: 1 });
    expect(await r).toEqual([{ a: 1 }, { b: 1 }]);
    await sinPeticiones();
  });

  it('si la repetición también da 401 cierra la sesión, sin entrar en un bucle', async () => {
    const s = await conSesionDe('ESTUDIANTE');
    const r = expect(pedir('/api/a')).rejects.toMatchObject({ status: 401 });
    await fallar('GET', '/api/a', 401);
    await responder('POST', '/api/auth/renovar', respuestaSesion('ESTUDIANTE', 'token-2'));
    await fallar('GET', '/api/a', 401);
    await r;
    expect(s.estado()).toBe('sin-sesion');
    expect(url()).toBe('/ingresar?volver=%2F&motivo=caducada');
    await sinPeticiones();
  });

  it('si no se puede renovar, quien pidió recibe el 401 original', async () => {
    const s = await conSesionDe('ESTUDIANTE');
    const r = expect(pedir('/api/a')).rejects.toMatchObject({ status: 401, error: { detail: 'el original' } });
    await fallar('GET', '/api/a', 401, { detail: 'el original' });
    await fallar('POST', '/api/auth/renovar', 500);
    await r;
    expect(s.estado()).toBe('con-sesion');
  });

  it.each([403, 404, 500])('un %i pasa tal cual, sin renovar', async (estado) => {
    const s = await conSesionDe('ESTUDIANTE');
    const r = expect(pedir('/api/a')).rejects.toMatchObject({ status: estado });
    await fallar('GET', '/api/a', estado);
    await r;
    await sinPeticiones();
    expect(s.estado()).toBe('con-sesion');
  });

  it('las rutas de cuenta llevan la cookie y no el token (un 401 suyo no renueva)', async () => {
    await conSesionDe('ESTUDIANTE');
    const r = expect(firstValueFrom(TestBed.inject(HttpClient).post(`${API}/api/auth/ingresar`, {}))).rejects.toMatchObject({ status: 401 });
    const p = await peticion('POST', '/api/auth/ingresar');
    expect(p.request.withCredentials).toBe(true);
    expect(p.request.headers.has('Authorization')).toBe(false);
    p.flush({}, { status: 401, statusText: 'No' });
    await r;
    await asentar();
    await sinPeticiones();
  });
});
