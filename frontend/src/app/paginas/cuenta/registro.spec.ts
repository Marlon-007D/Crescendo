import { ComponentFixture } from '@angular/core/testing';
import {
  aviso, boton, errorDe, escribir, fallar, hayBoton, montar, peticion, preparar, pulsar, responder, respuestaSesion,
  salirDe, sinPeticiones, texto, uno, url,
} from '../../../pruebas/utiles';
import { Registro } from './registro';

describe('/registro', () => {
  let f: ComponentFixture<Registro>;
  const campo = (id: string) => uno<HTMLInputElement>(f, `#${id}`);
  const enviar = () => uno(f, 'button[type=submit]');
  const RUTA = '/api/auth/registro';

  async function rellenar(datos: Partial<Record<'nombre' | 'correo' | 'clave', string>> = {}): Promise<void> {
    const d = { nombre: 'Ana Prueba', correo: 'ana@ejemplo.com', clave: 'una frase larga', ...datos };
    for (const [k, v] of Object.entries(d)) await escribir(campo(k), v);
  }

  beforeEach(async () => {
    preparar();
    f = await montar(Registro, { volver: '/clases/k1' });
  });
  afterEach(() => vi.useRealTimers());

  it('vacío no se envía: dice qué falta en cada campo y enfoca el primero', async () => {
    await pulsar(enviar());
    expect(errorDe(campo('nombre'))).toBe('Escribe tu nombre.');
    expect(errorDe(campo('correo'))).toBe('Escribe tu correo.');
    expect(errorDe(campo('clave'))).toBe('Escribe una contraseña.');
    expect(document.activeElement).toBe(campo('nombre'));
    await sinPeticiones();
  });

  it.each([
    ['nombre', { nombre: 'a'.repeat(81) }, 'El nombre puede tener hasta 80 caracteres.'],
    ['correo', { correo: 'ana@ejemplo' }, 'Escribe un correo válido, como nombre@ejemplo.com.'],
    ['clave', { clave: 'corta' }, 'La contraseña debe tener al menos 12 caracteres (llevas 5).'],
    ['clave', { clave: 'yo soy ana y ya está' }, 'La contraseña no puede contener tu correo.'],
  ])('no envía un %s que el servidor rechazaría: %j', async (id, datos, mensaje) => {
    await rellenar(datos);
    await pulsar(enviar());
    expect(errorDe(campo(id))).toBe(mensaje);
    expect(document.activeElement).toBe(campo(id));
    await sinPeticiones();
  });

  it('el contador acompaña a la contraseña: lo que falta y lo que queda', async () => {
    const cuenta = () => texto(uno(f, '#clave-cuenta'));
    expect(cuenta()).toBe('Llevas 0 de 12 caracteres.');
    await escribir(campo('clave'), 'ñ'.repeat(12));
    expect(cuenta()).toBe('Longitud correcta.');
    await escribir(campo('clave'), 'ñ'.repeat(31));
    expect(cuenta()).toBe('Longitud correcta. Te quedan 10 bytes de 72.');
  });

  it('el error de un campo sale al dejarlo con algo escrito, no antes', async () => {
    await escribir(campo('correo'), 'ana');
    expect(errorDe(campo('correo'))).toBeNull();
    await salirDe(campo('correo'));
    expect(errorDe(campo('correo'))).not.toBeNull();
    expect(errorDe(campo('nombre'))).toBeNull();
  });

  it('crea la cuenta, entra y sigue adonde se iba, sin enviarla dos veces', async () => {
    await rellenar({ nombre: '  Ana Prueba ', correo: ' ana@ejemplo.com ' });
    await pulsar(enviar());
    expect(texto(enviar())).toBe('Creando la cuenta…');
    await pulsar(enviar());
    const p = await responder('POST', RUTA, respuestaSesion('ESTUDIANTE'));
    expect(p.request.body).toEqual({ nombre: 'Ana Prueba', correo: 'ana@ejemplo.com', clave: 'una frase larga' });
    expect(url()).toBe('/clases/k1');
  });

  it('si el correo ya tiene cuenta lo dice y ofrece ingresar con el mismo destino', async () => {
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 409);
    expect(errorDe(campo('correo'))).toBe('Ya existe una cuenta con ese correo.');
    expect(aviso(f)).toContain('Ya existe una cuenta con ese correo.');
    expect(boton(f, 'Ingresa con ella').getAttribute('href')).toBe('/ingresar?volver=%2Fclases%2Fk1');
    expect(document.activeElement).toBe(uno(f, '[role=alert]'));
    await escribir(campo('correo'), 'otra@ejemplo.com');
    expect(errorDe(campo('correo'))).toBeNull();
    expect(hayBoton(f, 'Ingresa con ella')).toBe(false);
  });

  it('pinta en su campo lo que solo sabe el servidor y lo borra al corregirlo', async () => {
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 400, { errores: { clave: 'Esa contraseña es de las más usadas.' } });
    expect(errorDe(campo('clave'))).toBe('Esa contraseña es de las más usadas.');
    expect(document.activeElement).toBe(campo('clave'));
    await escribir(campo('clave'), 'otra frase bien larga');
    expect(errorDe(campo('clave'))).toBeNull();
  });

  it('un 400 que no es de ningún campo del formulario no se queda en silencio', async () => {
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 400, { detail: 'Los datos no son válidos.', errores: { otro: 'x' } });
    expect(aviso(f)).toBe('Los datos no son válidos.');
    expect(document.activeElement).toBe(uno(f, '[role=alert]'));
  });

  it('tras un 429 espera antes de volver a enviar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 429, {}, { 'Retry-After': '90' });
    await pulsar(enviar());
    expect(aviso(f)).toContain('Espera 2 minutos');
    await sinPeticiones();
    vi.setSystemTime(Date.now() + 91_000);
    await pulsar(enviar());
    await peticion('POST', RUTA);
    expect(aviso(f)).toBeNull();
  });

  it('un fallo del servidor se explica y no borra lo escrito', async () => {
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 500);
    expect(aviso(f)).toBe('Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.');
    expect(campo('nombre').value).toBe('Ana Prueba');
    expect(texto(enviar())).toBe('Crear la cuenta');
  });

  it('se puede ver la contraseña', async () => {
    await pulsar(boton(f, 'Mostrar contraseña'));
    expect(campo('clave').type).toBe('text');
  });
});
