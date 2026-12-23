import { correoValido, recortarComoJava } from './correo';

/** Un correo de n caracteres con todas sus partes dentro de sus propios límites. */
function deLargo(n: number): string {
  const base = `a@${'b'.repeat(63)}.${'b'.repeat(63)}.${'b'.repeat(63)}.`;
  return `${base}${'c'.repeat(n - base.length - 4)}.com`;
}

/**
 * Las dos listas salen de pasar cada caso por las anotaciones de Cuentas.java (strip, @Size, @Pattern y @Email)
 * con Hibernate Validator 9.1.6, el mismo que usa el backend: lo que aquí se acepta es lo que él aceptó.
 */
describe('correoValido: lo mismo que el servidor', () => {
  it.each([
    'ana@ejemplo.com',
    '  ana@ejemplo.com  ',
    'ana.b+etiqueta@sub.ejemplo.com',
    'A_1%x@ejemplo.co',
    'ñandú@correo.com',
    '\u3000ana@ejemplo.com\u3000',
    '\u00a0ana@ejemplo.com',
    '\u2007ana@ejemplo.com',
    '\u001cana@ejemplo.com',
    'ana@ejem--plo.com',
    'ana@ejem_plo.com',
    'an\u00a0a@ejemplo.com',
    '"ana"@ejemplo.com',
    '"an.a(x)"@ejemplo.com',
    '"an\\"a"@ejemplo.com',
    '"an\\\\a"@ejemplo.com',
    '"ana".b@ejemplo.com',
    'ana@[192.168.1.10]',
    'ana@[999.1.1.1]',
    'ana@[IPv6:::ffff:1.2.3.4]',
    'ana@[ipv6:::ffff:0:1.2.3.4]',
    'ana@[IPv6:::1.2.3.4]',
    'ana@[IPv6:2001:db8::1.2.3.4]',
    `${'a'.repeat(64)}@ejemplo.com`,
    `ana@${'e'.repeat(63)}.com`,
    deLargo(254),
  ])('acepta %j', (correo) => {
    expect(correoValido(correo)).toBe(true);
  });

  it.each([
    '',
    '   ',
    'ana',
    'ana@',
    '@ejemplo.com',
    'ana@@ejemplo.com',
    'ana@otra@ejemplo.com',
    'ana@ejemplo',
    'ana@ejemplo.',
    'ana@.com',
    'ana@ejemplo..com',
    'ana@-ejemplo.com',
    'ana@ejemplo-.com',
    '.ana@ejemplo.com',
    'ana.@ejemplo.com',
    'an..a@ejemplo.com',
    'an a@ejemplo.com',
    'ana@ejem plo.com',
    'an\ta@ejemplo.com',
    '"an a"@ejemplo.com',
    '"an\\\\"a"@ejemplo.com',
    '"an\\xa"@ejemplo.com',
    '""@ejemplo.com',
    '"ana@ejemplo.com',
    '"ana"b@ejemplo.com',
    'ana(x)@ejemplo.com',
    'ana,b@ejemplo.com',
    'ana<b@ejemplo.com',
    'ana@ejem,plo.com',
    'ana@ejem(plo.com',
    'ana😀@ejemplo.com',
    '"a😀"@ejemplo.com',
    'ana@ejem😀.com',
    'ana@[1.2.3]',
    'ana@[1.2.3.4',
    'ana@[1.2.3.x]',
    'ana@[1.2.3.4444]',
    'ana@[IPv6:::fffe:1.2.3.4]',
    'ana@[IPv6:::ffff:1:1.2.3.4]',
    'ana@[IPv6:::ffff:0:0:1.2.3.4]',
    'ana@[IPv6:1:2:3:4:5::1.2.3.4]',
    'ana@[IPv6:xyz::1.2.3.4]',
    'ana@[IPv6:2001:db8:1.2.3.4]',
    'ana@[IPv6:::ffff:256.2.3.4]',
    'ana@[IPv6:::ffff:1.2.3]',
    'ana@[IPv6:::ffff:099.2.3.4]',
    'ana@[IPv6:::ffff:1.2.3.a]',
    'ana@[IPv6:1.2.3.4]',
    `${'a'.repeat(65)}@ejemplo.com`,
    `ana@${'e'.repeat(64)}.com`,
    deLargo(255),
  ])('rechaza %j', (correo) => {
    expect(correoValido(correo)).toBe(false);
  });

  it('tarda lo mismo aunque el texto esté pensado para colgarlo', () => {
    const inicio = performance.now();
    expect(correoValido(`${'a.'.repeat(50_000)}@`)).toBe(false);
    expect(correoValido(`${' '.repeat(100_000)}a`)).toBe(false);
    expect(correoValido(`a@${'b-'.repeat(50_000)}`)).toBe(false);
    expect(performance.now() - inicio).toBeLessThan(1_000);
  });
});

describe('recortarComoJava', () => {
  it('quita los mismos espacios que String.strip(), no los de trim()', () => {
    expect(recortarComoJava('\u2028\t\u001f hola \u3000\n')).toBe('hola');
    // el espacio duro y el BOM no son espacios para Java, y para trim() sí
    expect(recortarComoJava('\u00a0hola\ufeff')).toBe('\u00a0hola\ufeff');
  });

  it('deja vacío lo que solo tiene espacios', () => {
    expect(recortarComoJava(' \t\n ')).toBe('');
  });
});
