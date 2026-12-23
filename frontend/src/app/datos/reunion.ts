/**
 * Reunión semanal de seguimiento de un curso: comprobaciones que comparten el editor del profesor (al
 * guardarla) y el plan del estudiante (antes de enlazarla), y ayudas para la zona horaria.
 */

/**
 * Enlace https de una reunión de Google Meet (meet.google.com/abc-defg-hij) o de Zoom (zoom.us/j/…, /my/…,
 * /w/…, también en subdominios como us02web.zoom.us). Lo mismo que comprueba el servidor, sin expresiones
 * regulares: carácter a carácter.
 */
export function esEnlaceReunion(texto: string): boolean {
  const t = texto.trim();
  if (!t || t.length > 500 || [...t].some((c) => c.trim() === '')) return false;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  const host = u.hostname.toLowerCase();
  if (host === 'meet.google.com') return esSalaMeet(u.pathname);
  if (host === 'zoom.us' || host === 'www.zoom.us' || esSubdominioZoom(host)) return esSalaZoom(u.pathname);
  return false;
}

const MINUSCULA = (c: string) => c >= 'a' && c <= 'z';
const CIFRA = (c: string) => c >= '0' && c <= '9';

function esSalaMeet(ruta: string): boolean {
  if (ruta.length !== 13 || ruta[0] !== '/' || ruta[4] !== '-' || ruta[9] !== '-') return false;
  return [...ruta].every((c, i) => i === 0 || i === 4 || i === 9 || MINUSCULA(c));
}

function esSubdominioZoom(host: string): boolean {
  if (!host.endsWith('.zoom.us')) return false;
  const etiqueta = host.slice(0, -'.zoom.us'.length);
  if (!etiqueta || etiqueta.length > 63 || etiqueta.startsWith('-') || etiqueta.endsWith('-')) return false;
  return [...etiqueta].every((c) => MINUSCULA(c) || CIFRA(c) || c === '-');
}

function esSalaZoom(ruta: string): boolean {
  const prefijo = ['/j/', '/my/', '/w/'].find((p) => ruta.startsWith(p));
  if (!prefijo) return false;
  let resto = ruta.slice(prefijo.length);
  if (resto.endsWith('/')) resto = resto.slice(0, -1);
  return !!resto && resto.length <= 64
    && [...resto].every((c) => MINUSCULA(c) || CIFRA(c) || (c >= 'A' && c <= 'Z') || c === '.' || c === '-' || c === '_');
}

/** Zonas horarias que conoce el navegador (IANA), para elegir la de la reunión. */
export function zonasHorarias(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (clave: string) => string[] };
  const lista = intl.supportedValuesOf?.('timeZone') ?? [];
  return lista.length ? lista : ['America/Lima', 'America/Bogota', 'America/Mexico_City', 'America/Argentina/Buenos_Aires', 'Europe/Madrid'];
}

/** La zona del navegador, si la conoce. */
export function zonaLocal(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
}

/** "America/Lima" → "Lima"; "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function ciudadDeZona(zona: string): string {
  const partes = zona.split('/');
  return (partes.at(-1) ?? zona).replaceAll('_', ' ');
}

/**
 * Desfase de la zona respecto a UTC en la fecha dada, como lo escribe el navegador: "GMT-5", "GMT+1".
 * Cambia con el horario de verano, por eso depende de la fecha. Cadena vacía si la zona no es válida.
 */
export function desfaseDeZona(zona: string, fecha: Date = new Date()): string {
  try {
    const partes = new Intl.DateTimeFormat('es', { timeZone: zona, timeZoneName: 'shortOffset' }).formatToParts(fecha);
    return partes.find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}
