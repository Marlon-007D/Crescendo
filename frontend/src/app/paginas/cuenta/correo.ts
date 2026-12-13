/**
 * ¿Lo aceptaría el backend como correo de una cuenta nueva? Mismas reglas que Cuentas.java:
 * String.strip(), @Size(max = 254), @Pattern("^[^@\s]+@[^@\s]+\.[^@\s]+$") y @Email (Hibernate
 * Validator 9.1). Se recorre el texto carácter a carácter, sin expresiones regulares, así que el
 * tiempo es lineal con cualquier entrada.
 *
 * Única diferencia: en un dominio con letras no latinas (p. ej. «correo.españa.es») el servidor
 * además aplica IDN (nameprep y punycode); esas reglas las deja aquí al servidor, que responde
 * con el mismo mensaje en el campo.
 */
const MAX_CORREO = 254;
const MAX_LOCAL = 64;
const MAX_ETIQUETA = 63;

/** Lo que quita String.strip() de Java (Character.isWhitespace); no es lo mismo que trim(). */
export function recortarComoJava(s: string): string {
  let i = 0;
  let f = s.length;
  while (i < f && espacioJava(s.charCodeAt(i))) i++;
  while (f > i && espacioJava(s.charCodeAt(f - 1))) f--;
  return s.slice(i, f);
}

export function correoValido(texto: string): boolean {
  const c = recortarComoJava(texto);
  if (!c || c.length > MAX_CORREO) return false;
  const arroba = c.indexOf('@');
  // una sola arroba, con algo a cada lado (@Pattern)
  if (arroba <= 0 || arroba === c.length - 1 || c.indexOf('@', arroba + 1) !== -1) return false;
  for (let i = 0; i < c.length; i++) if (espacioAscii(c.charCodeAt(i))) return false;
  const local = c.slice(0, arroba);
  const dominio = c.slice(arroba + 1);
  // @Pattern pide un punto en el dominio; las reglas del dominio ya impiden que vaya al principio o al final
  return dominio.includes('.') && localValida(local) && dominioValido(dominio);
}

function espacioJava(c: number): boolean {
  return (
    (c >= 0x09 && c <= 0x0d) || (c >= 0x1c && c <= 0x20) || c === 0x1680 || (c >= 0x2000 && c <= 0x2006) ||
    (c >= 0x2008 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x205f || c === 0x3000
  );
}

/** \s de Java sin UNICODE_CHARACTER_CLASS: solo los espacios ASCII. */
function espacioAscii(c: number): boolean {
  return c === 0x20 || (c >= 0x09 && c <= 0x0d);
}

const esLetraODigito = (c: number): boolean =>
  (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a);
const esHex = (c: number): boolean => (c >= 0x30 && c <= 0x39) || ((c | 0x20) >= 0x61 && (c | 0x20) <= 0x66);
const esDigito = (c: number): boolean => c >= 0x30 && c <= 0x39;
/** Fuera de ASCII, Hibernate acepta \u0080-￿; un emoji (más allá de ￿) no entra. */
const noAsciiValido = (cp: number): boolean => cp >= 0x80 && cp <= 0xffff;

const SIMBOLOS_ATOMO = "!#$%&'*+/=?^_`{|}~-";
const SIMBOLOS_COMILLAS = "!#$%&'*.(),<>[]:;@+/=?^_`{|}~- \t";
const SIMBOLOS_DOMINIO = "!#$%&'*+/=?^_`{|}~";

function caracterAtomo(cp: number): boolean {
  return esLetraODigito(cp) || noAsciiValido(cp) || (cp < 0x80 && SIMBOLOS_ATOMO.includes(String.fromCharCode(cp)));
}

function caracterComillas(cp: number): boolean {
  return esLetraODigito(cp) || noAsciiValido(cp) || (cp < 0x80 && SIMBOLOS_COMILLAS.includes(String.fromCharCode(cp)));
}

function caracterDominio(cp: number): boolean {
  return esLetraODigito(cp) || noAsciiValido(cp) || (cp < 0x80 && SIMBOLOS_DOMINIO.includes(String.fromCharCode(cp)));
}

/** Partes separadas por puntos; cada una, caracteres permitidos o un texto entre comillas. */
function localValida(local: string): boolean {
  if (local.length > MAX_LOCAL) return false;
  let i = 0;
  while (true) {
    if (local[i] === '"') {
      i = finComillas(local, i + 1);
      if (i < 0) return false;
    } else {
      const inicio = i;
      while (i < local.length) {
        const cp = local.codePointAt(i)!;
        if (!caracterAtomo(cp)) break;
        i += cp > 0xffff ? 2 : 1;
      }
      if (i === inicio) return false;
    }
    if (i === local.length) return true;
    if (local[i] !== '.') return false;
    i++;
  }
}

/** Desde justo después de la comilla de apertura; devuelve la posición tras la de cierre, o -1. */
function finComillas(s: string, desde: number): number {
  let i = desde;
  while (i < s.length) {
    const c = s[i];
    if (c === '"') return i > desde ? i + 1 : -1;
    if (c === '\\') {
      // solo \\ y \" (cada uno, dos caracteres)
      if (s[i + 1] !== '\\' && s[i + 1] !== '"') return -1;
      i += 2;
      continue;
    }
    const cp = s.codePointAt(i)!;
    if (!caracterComillas(cp)) return -1;
    i += cp > 0xffff ? 2 : 1;
  }
  return -1;
}

function dominioValido(d: string): boolean {
  if (d.endsWith('.')) return false;
  if (d.startsWith('[')) return literalIp(d);
  for (const etiqueta of d.split('.')) if (!etiquetaValida(etiqueta)) return false;
  return true;
}

/** Letras, cifras y símbolos; guiones solo entre ellos. En ASCII, hasta 63 caracteres (IDN). */
function etiquetaValida(e: string): boolean {
  if (!e || e.startsWith('-') || e.endsWith('-')) return false;
  let ascii = true;
  for (let i = 0; i < e.length; ) {
    const cp = e.codePointAt(i)!;
    if (cp !== 0x2d && !caracterDominio(cp)) return false;
    if (cp >= 0x80) ascii = false;
    i += cp > 0xffff ? 2 : 1;
  }
  return !ascii || e.length <= MAX_ETIQUETA;
}

/** [1.2.3.4] o, con @Pattern exigiendo un punto, una IPv6 que acaba en IPv4: [IPv6:::ffff:1.2.3.4]. */
function literalIp(d: string): boolean {
  if (!d.endsWith(']')) return false;
  const dentro = d.slice(1, -1);
  if (dentro.slice(0, 5).toLowerCase() === 'ipv6:') return ipv6ConIpv4(dentro.slice(5));
  const partes = dentro.split('.');
  return partes.length === 4 && partes.every((p) => p.length >= 1 && p.length <= 3 && [...p].every((c) => esDigito(c.charCodeAt(0))));
}

function ipv6ConIpv4(s: string): boolean {
  const corte = s.lastIndexOf(':');
  if (corte < 1 || !ipv4Estricta(s.slice(corte + 1))) return false;
  const prefijo = s.slice(0, corte + 1); // termina en ':'
  // ::ffff:IPv4, ::ffff:0:IPv4 (0 a 0000) o ::IPv4
  if (prefijo.startsWith('::')) {
    const resto = prefijo.slice(2);
    if (!resto) return true;
    const partes = resto.slice(0, -1).split(':');
    if (partes[0].toLowerCase() !== 'ffff' || partes.length > 2) return false;
    return partes.length === 1 || (partes[1].length >= 1 && partes[1].length <= 4 && [...partes[1]].every((c) => c === '0'));
  }
  // de 1 a 4 grupos hexadecimales y '::' antes de la IPv4
  if (!prefijo.endsWith('::')) return false;
  const grupos = prefijo.slice(0, -2).split(':');
  return grupos.length <= 4 && grupos.every((g) => g.length >= 1 && g.length <= 4 && [...g].every((c) => esHex(c.charCodeAt(0))));
}

/** Cada número de 0 a 255; con tres cifras, empieza por 1 o 2 (como la expresión de Hibernate). */
function ipv4Estricta(s: string): boolean {
  const partes = s.split('.');
  return (
    partes.length === 4 &&
    partes.every((p) => {
      if (p.length < 1 || p.length > 3 || ![...p].every((c) => esDigito(c.charCodeAt(0)))) return false;
      if (p.length === 3 && p[0] !== '1' && p[0] !== '2') return false;
      return Number(p) <= 255;
    })
  );
}
