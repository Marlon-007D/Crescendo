import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { bytes, caracteres, errorClaveNueva, errorCorreo, leerProblema, mensajeEspera } from './formulario';

describe('errorCorreo', () => {
  it.each([
    ['', 'Escribe tu correo.'],
    ['   ', 'Escribe tu correo.'],
    ['ana', 'Escribe un correo válido, como nombre@ejemplo.com.'],
    ['ana@ejemplo', 'Escribe un correo válido, como nombre@ejemplo.com.'],
    [' ana@ejemplo.com ', null],
    // trim() (lo que se envía) sí quita el espacio duro
    ['\u00a0ana@ejemplo.com', null],
  ])('%j → %j', (correo, esperado) => {
    expect(errorCorreo(correo)).toBe(esperado);
  });
});

describe('errorClaveNueva', () => {
  const correo = 'marta@ejemplo.com';

  it('pide una contraseña si no hay', () => {
    expect(errorClaveNueva('', correo)).toBe('Escribe una contraseña.');
  });

  it('exige 12 caracteres y dice cuántos lleva', () => {
    expect(errorClaveNueva('a'.repeat(11), correo)).toBe('La contraseña debe tener al menos 12 caracteres (llevas 11).');
    expect(errorClaveNueva('a'.repeat(12), correo)).toBeNull();
  });

  it('cuenta un emoji como un carácter, como el servidor', () => {
    expect(caracteres('😀'.repeat(6))).toBe(6);
    expect(errorClaveNueva('😀'.repeat(6), correo)).toContain('(llevas 6)');
  });

  it('el máximo son 72 bytes, no 72 letras', () => {
    expect(errorClaveNueva('a'.repeat(72), correo)).toBeNull();
    expect(errorClaveNueva('a'.repeat(73), correo)).toContain('demasiado larga');
    expect(bytes('ñ'.repeat(36))).toBe(72);
    expect(errorClaveNueva('ñ'.repeat(36), correo)).toBeNull();
    expect(errorClaveNueva('ñ'.repeat(37), correo)).toContain('demasiado larga');
  });

  it('no puede llevar dentro el nombre del correo, en mayúsculas o minúsculas', () => {
    expect(errorClaveNueva('me llamo MARTA y ya', correo)).toBe('La contraseña no puede contener tu correo.');
    expect(errorClaveNueva('me llamo Marina y ya', correo)).toBeNull();
  });

  it('un nombre de una o dos letras no cuenta: estaría en casi todas', () => {
    expect(errorClaveNueva('una frase cualquiera', 'an@ejemplo.com')).toBeNull();
    expect(errorClaveNueva('una frase cualquiera', '')).toBeNull();
  });
});

describe('leerProblema', () => {
  const respuesta = (status: number, error: unknown = null, headers = new HttpHeaders()) =>
    leerProblema(new HttpErrorResponse({ status, error, headers }));

  it.each([['sin red', new HttpErrorResponse({ status: 0 })], ['sin respuesta a tiempo', new TimeoutError()]])(
    '%s: habla de la conexión',
    (_caso, e) => {
      expect(leerProblema(e)).toMatchObject({ estado: 0, campos: {} });
      expect(leerProblema(e).mensaje).toContain('Comprueba tu conexión');
    },
  );

  it('un error que no viene de la API no enseña sus detalles', () => {
    expect(leerProblema(new Error('undefined is not a function'))).toEqual({
      estado: -1, mensaje: 'Algo ha fallado. Vuelve a intentarlo.', campos: {},
    });
  });

  it('un 400 trae los mensajes por campo', () => {
    expect(respuesta(400, { detail: 'Revisa los datos.', errores: { correo: 'No vale.' } })).toEqual({
      estado: 400, mensaje: 'Revisa los datos.', campos: { correo: 'No vale.' },
    });
  });

  it('aguanta un cuerpo que no es el esperado', () => {
    expect(respuesta(400, '<html>')).toEqual({ estado: 400, mensaje: 'No se ha podido completar. Revisa los datos.', campos: {} });
    expect(respuesta(404, { detail: 7, errores: 'x' })).toEqual({ estado: 404, mensaje: 'No se ha podido completar. Revisa los datos.', campos: {} });
  });

  it('un 500 no repite lo que diga el servidor', () => {
    expect(respuesta(500, { detail: 'NullPointerException en Cuentas.java' }).mensaje).toBe(
      'Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.',
    );
  });

  it.each([['120', 120], [null, 60], ['mañana', 60], ['-5', 1]])('un 429 con Retry-After %j espera %i s', (cabecera, espera) => {
    const h = cabecera === null ? new HttpHeaders() : new HttpHeaders({ 'Retry-After': cabecera });
    const p = respuesta(429, { detail: 'Has subido demasiados archivos.' }, h);
    expect(p.espera).toBe(espera);
    expect(p.detalle).toBe('Has subido demasiados archivos.');
    expect(p.mensaje).toContain('Demasiados intentos.');
  });
});

describe('mensajeEspera', () => {
  afterEach(() => vi.useRealTimers());

  it('redondea los minutos hacia arriba y dice la hora', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 10, 16, 27, 0), toFake: ['Date'] });
    expect(mensajeEspera(900)).toBe('Demasiados intentos. Espera 15 minutos y vuelve a intentarlo (a partir de las 16:42).');
    expect(mensajeEspera(61)).toContain('Espera 2 minutos');
    expect(mensajeEspera(20)).toContain('Espera 1 minuto ');
  });
});
