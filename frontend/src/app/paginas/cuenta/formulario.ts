import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { correoValido, recortarComoJava } from './correo';

/** Mismas reglas que el backend (ValidadorClave y Cuentas.java). */
export const MIN_CARACTERES = 12;
export const MAX_BYTES = 72;

export const caracteres = (s: string): number => [...s].length;
export const bytes = (s: string): number => new TextEncoder().encode(s).length;

export function errorCorreo(correo: string): string | null {
  // los formularios envían correo.trim() y el backend aún le aplica strip(): se valida justo eso
  const c = correo.trim();
  if (!recortarComoJava(c)) return 'Escribe tu correo.';
  if (!correoValido(c)) return 'Escribe un correo válido, como nombre@ejemplo.com.';
  return null;
}

/** La política del registro. La lista de contraseñas comunes solo la conoce el backend. */
export function errorClaveNueva(clave: string, correo: string): string | null {
  if (!clave) return 'Escribe una contraseña.';
  const n = caracteres(clave);
  if (n < MIN_CARACTERES) return `La contraseña debe tener al menos ${MIN_CARACTERES} caracteres (llevas ${n}).`;
  if (bytes(clave) > MAX_BYTES) {
    return `La contraseña es demasiado larga: como mucho ${MAX_BYTES} bytes (la ñ y las letras con tilde cuentan doble).`;
  }
  const local = correo.trim().toLowerCase().split('@')[0] ?? '';
  if (local.length >= 3 && clave.toLowerCase().includes(local)) return 'La contraseña no puede contener tu correo.';
  return null;
}

/** Lo que se le dice a la persona cuando la API responde con error. */
export interface Problema {
  estado: number;
  mensaje: string;
  /** Mensajes por campo (problem+json "errores", en 400). */
  campos: Record<string, string>;
  /** Segundos de espera (Retry-After, en 429). */
  espera?: number;
  /** Explicación del servidor en un 429, si la manda (p. ej. el límite de subidas). */
  detalle?: string;
}

export function leerProblema(e: unknown): Problema {
  if (e instanceof TimeoutError || (e instanceof HttpErrorResponse && e.status === 0)) {
    return {
      estado: 0,
      mensaje: 'No hemos podido conectar con el servidor. Comprueba tu conexión y vuelve a intentarlo.',
      campos: {},
    };
  }
  if (!(e instanceof HttpErrorResponse)) {
    return { estado: -1, mensaje: 'Algo ha fallado. Vuelve a intentarlo.', campos: {} };
  }
  const cuerpo = (typeof e.error === 'object' && e.error) || {};
  const campos = typeof cuerpo.errores === 'object' && cuerpo.errores ? (cuerpo.errores as Record<string, string>) : {};
  const detalle = typeof cuerpo.detail === 'string' ? cuerpo.detail : '';
  if (e.status === 429) {
    const espera = Math.max(1, Number.parseInt(e.headers.get('Retry-After') ?? '', 10) || 60);
    return { estado: 429, mensaje: mensajeEspera(espera), campos, espera, detalle: detalle || undefined };
  }
  if (e.status >= 500) {
    return { estado: e.status, mensaje: 'Algo ha fallado en el servidor. Vuelve a intentarlo en un momento.', campos };
  }
  return { estado: e.status, mensaje: detalle || 'No se ha podido completar. Revisa los datos.', campos };
}

/** "Demasiados intentos. Espera 15 minutos y vuelve a intentarlo (a partir de las 16:42)." */
export function mensajeEspera(segundos: number): string {
  const minutos = Math.ceil(segundos / 60);
  const hora = new Date(Date.now() + segundos * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  return `Demasiados intentos. Espera ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} y vuelve a intentarlo (a partir de las ${hora}).`;
}

/** Valor de un <input> desde su evento. */
export const valor = (ev: Event): string => (ev.target as HTMLInputElement).value;
