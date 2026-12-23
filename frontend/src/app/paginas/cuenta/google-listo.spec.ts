import { fallar, montar, preparar, responder, respuestaSesion, texto, url } from '../../../pruebas/utiles';
import { GoogleListo } from './google-listo';

describe('/auth/google/listo', () => {
  const VOLVER = 'dacapo.volver-google';
  beforeEach(() => preparar());

  it('abre la sesión y sigue adonde se iba, una sola vez', async () => {
    sessionStorage.setItem(VOLVER, '/estudiante/clases/k1');
    const f = await montar(GoogleListo);
    expect(texto(f)).toBe('Entrando con Google…');
    await responder('POST', '/api/auth/renovar', respuestaSesion('ESTUDIANTE'));
    expect(url()).toBe('/estudiante/clases/k1');
    expect(sessionStorage.getItem(VOLVER)).toBeNull();
  });

  it('sin destino guardado, al inicio de su rol', async () => {
    await montar(GoogleListo);
    await responder('POST', '/api/auth/renovar', respuestaSesion('ADMIN'));
    expect(url()).toBe('/admin');
  });

  it('si no hay sesión vuelve a ingresar con el aviso y el destino', async () => {
    sessionStorage.setItem(VOLVER, '/clases/k1');
    await montar(GoogleListo);
    await fallar('POST', '/api/auth/renovar', 401);
    expect(url()).toBe('/ingresar?error=google&volver=%2Fclases%2Fk1');
  });

  it('un destino de fuera manipulado no sobrevive', async () => {
    sessionStorage.setItem(VOLVER, '//malo.test');
    await montar(GoogleListo);
    await fallar('POST', '/api/auth/renovar', 401);
    expect(url()).toBe('/ingresar?error=google');
  });
});
