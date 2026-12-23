import { ComponentFixture } from '@angular/core/testing';
import {
  aviso, boton, errorDe, escribir, fallar, montar, preparar, pulsar, responder, sinPeticiones, texto, uno,
} from '../../../pruebas/utiles';
import { CrearUsuario } from './crear-usuario';

describe('Crear usuario', () => {
  let f: ComponentFixture<CrearUsuario>;
  let creados: string[];
  const RUTA = '/api/admin/usuarios';
  const campo = (id: string) => uno<HTMLInputElement>(f, `#nuevo-${id}`);
  const enviar = () => uno(f, 'button[type=submit]');
  const errorRol = () => f.nativeElement.querySelector('#nuevo-rol-error');

  async function rellenar(): Promise<void> {
    await escribir(campo('nombre'), ' Docente Nuevo ');
    await escribir(campo('correo'), 'nuevo@ejemplo.test');
    await pulsar(uno(f, 'input[value=ADMIN]'));
    await escribir(campo('clave'), 'una frase bien larga');
  }

  beforeEach(async () => {
    preparar();
    f = await montar(CrearUsuario);
    creados = [];
    f.componentInstance.creado.subscribe((n) => creados.push(n));
  });

  it('vacío no se envía: dice qué falta en cada campo, también el rol', async () => {
    await pulsar(enviar());
    expect(errorDe(campo('nombre'))).toBe('Escribe el nombre.');
    expect(errorDe(campo('correo'))).toBe('Escribe el correo.');
    expect(errorDe(campo('clave'))).toBe('Escribe una contraseña.');
    expect(texto(errorRol())).toContain('Elige el rol: docente o administración.');
    expect(document.activeElement).toBe(campo('nombre'));
    await sinPeticiones();
  });

  it('si solo falta el rol, el foco va a sus opciones', async () => {
    await escribir(campo('nombre'), 'Docente Nuevo');
    await escribir(campo('correo'), 'nuevo@ejemplo.test');
    await escribir(campo('clave'), 'una frase bien larga');
    await pulsar(enviar());
    expect(document.activeElement).toBe(uno(f, 'input[value=PROFESOR]'));
    await pulsar(uno(f, 'input[value=PROFESOR]'));
    expect(errorRol()).toBeNull();
  });

  it('habla del correo de la otra persona, no del tuyo', async () => {
    await rellenar();
    await escribir(campo('clave'), 'es nuevo y es largo');
    await pulsar(enviar());
    expect(errorDe(campo('clave'))).toBe('La contraseña no puede contener el correo.');
  });

  it('crea la cuenta una sola vez y avisa con su nombre', async () => {
    await rellenar();
    await pulsar(enviar());
    expect(texto(enviar())).toBe('Creando…');
    await pulsar(enviar());
    const p = await responder('POST', RUTA, {});
    expect(p.request.body).toEqual({ nombre: 'Docente Nuevo', correo: 'nuevo@ejemplo.test', rol: 'ADMIN', clave: 'una frase bien larga' });
    expect(creados).toEqual(['Docente Nuevo']);
  });

  it('un correo repetido se señala en su campo hasta que se cambia', async () => {
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 409);
    expect(errorDe(campo('correo'))).toBe('Ya existe una cuenta con ese correo.');
    expect(document.activeElement).toBe(campo('correo'));
    expect(creados).toEqual([]);
    await escribir(campo('correo'), 'otro@ejemplo.test');
    expect(errorDe(campo('correo'))).toBeNull();
  });

  it('un 400 va a su campo o, si no es de ninguno, al aviso', async () => {
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, 400, { errores: { clave: 'Es de las más usadas.' } });
    expect(errorDe(campo('clave'))).toBe('Es de las más usadas.');
    await escribir(campo('clave'), 'otra frase bien larga');
    await pulsar(enviar());
    await fallar('POST', RUTA, 400, { detail: 'No se admite.', errores: { otro: 'x' } });
    expect(aviso(f)).toBe('No se admite.');
    expect(document.activeElement).toBe(uno(f, '[role=alert]'));
  });

  it.each([
    [403, 'Tu cuenta ya no tiene permiso de administración.'],
    [500, 'Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.'],
  ])('un %i se explica', async (estado, mensaje) => {
    await rellenar();
    await pulsar(enviar());
    await fallar('POST', RUTA, estado);
    expect(aviso(f)).toBe(mensaje);
  });

  it('contador y ver contraseña', async () => {
    await escribir(campo('clave'), 'corta');
    expect(texto(uno(f, '#nuevo-clave-cuenta'))).toBe('Lleva 5 de 12 caracteres.');
    await escribir(campo('clave'), 'x'.repeat(65));
    expect(texto(uno(f, '#nuevo-clave-cuenta'))).toBe('Longitud correcta. Quedan 7 bytes de 72.');
    await pulsar(boton(f, 'Mostrar contraseña'));
    expect(campo('clave').type).toBe('text');
  });
});
