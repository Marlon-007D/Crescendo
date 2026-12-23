import { ciudadDeZona, desfaseDeZona, esEnlaceReunion, zonaLocal, zonasHorarias } from './reunion';

describe('esEnlaceReunion', () => {
  it.each([
    'https://meet.google.com/abc-defg-hij',
    '  https://meet.google.com/abc-defg-hij  ',
    'https://meet.google.com:443/abc-defg-hij',
    'https://meet.google.com/abc-defg-hij?authuser=0',
    'https://zoom.us/j/123456789',
    'https://www.zoom.us/my/docente.uno',
    'https://us02web.zoom.us/j/123456789?pwd=abc',
    'https://us02web.zoom.us/w/123_4-5/',
    `https://zoom.us/j/${'9'.repeat(64)}`,
  ])('acepta %s', (e) => {
    expect(esEnlaceReunion(e)).toBe(true);
  });

  it.each([
    ['', 'vacío'],
    ['reunión del jueves', 'no es un enlace'],
    ['http://meet.google.com/abc-defg-hij', 'sin https'],
    ['javascript:alert(1)//meet.google.com/abc-defg-hij', 'javascript:'],
    ['https://usuario:clave@meet.google.com/abc-defg-hij', 'con credenciales'],
    ['https://meet.google.com@malo.test/abc-defg-hij', 'el host de verdad es otro'],
    ['https://meet.google.com:8443/abc-defg-hij', 'otro puerto'],
    ['https://meet.google.com.malo.test/abc-defg-hij', 'parece Meet y no lo es'],
    ['https://malo.test/abc-defg-hij', 'otro servicio'],
    ['https://meet.google.com/', 'Meet sin sala'],
    ['https://meet.google.com/abc-defg-hi', 'sala corta'],
    ['https://meet.google.com/ABC-defg-hij', 'sala con mayúsculas'],
    ['https://meet.google.com/abcd-efg-hij', 'guiones en otro sitio'],
    ['https://meet.google.com/abc-defg-hij/x', 'ruta de más'],
    ['https://zoom.us/', 'Zoom sin sala'],
    ['https://zoom.us/j/', 'sala vacía'],
    ['https://zoom.us/j//', 'sala vacía con barra'],
    ['https://zoom.us/j/1/2', 'dos tramos'],
    ['https://zoom.us/signin/1', 'otra página de Zoom'],
    [`https://zoom.us/j/${'9'.repeat(65)}`, 'sala demasiado larga'],
    ['https://malozoom.us/j/1', 'termina en zoom.us sin ser suyo'],
    ['https://a.b.zoom.us/j/1', 'dos subdominios'],
    ['https://-a.zoom.us/j/1', 'subdominio con guion delante'],
    ['https://zoom.us.malo.test/j/1', 'zoom.us como subdominio de otro'],
    ['https://zoom.us/j/12 34', 'con un espacio'],
    [`https://zoom.us/j/1?pwd=${'a'.repeat(500)}`, 'más de 500 caracteres'],
  ])('rechaza %s (%s)', (e) => {
    expect(esEnlaceReunion(e)).toBe(false);
  });
});

describe('zonas horarias', () => {
  it('ofrece las que conoce el navegador y, si no las dice, unas cuantas', () => {
    expect(zonasHorarias()).toContain('America/Lima');
    vi.stubGlobal('Intl', Object.create(Intl, { supportedValuesOf: { value: undefined } }));
    expect(zonasHorarias()).toEqual(expect.arrayContaining(['America/Lima', 'Europe/Madrid']));
  });

  it('la local es la del dispositivo', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Europe/Madrid' } as Intl.ResolvedDateTimeFormatOptions);
    expect(zonaLocal()).toBe('Europe/Madrid');
  });

  it.each([['America/Argentina/Buenos_Aires', 'Buenos Aires'], ['America/Lima', 'Lima'], ['UTC', 'UTC']])('%s → %s', (zona, ciudad) => {
    expect(ciudadDeZona(zona)).toBe(ciudad);
  });

  it('el desfase cambia con el horario de verano', () => {
    expect(desfaseDeZona('Europe/Madrid', new Date('2026-01-15T12:00:00Z'))).toBe('GMT+1');
    expect(desfaseDeZona('Europe/Madrid', new Date('2026-07-15T12:00:00Z'))).toBe('GMT+2');
    expect(desfaseDeZona('No/Existe')).toBe('');
  });
});
