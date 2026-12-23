import { enlaceValido, errorTexto, idYoutube } from './profesor-api';

const ID = 'dQw4w9WgXcQ';

describe('idYoutube', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?list=x&v=${ID}&t=10`,
    `https://m.youtube.com/watch/?v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://youtu.be/${ID}/`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/shorts/${ID}/`,
    `https://www.youtube.com/live/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `  https://YouTube.com:443/v/${ID} `,
  ])('reconoce %s', (url) => {
    expect(idYoutube(url)).toBe(ID);
  });

  it.each([
    '', ID, `http://www.youtube.com/watch?v=${ID}`, `https://www.youtube.com.malo.test/watch?v=${ID}`,
    `https://malo.test/watch?v=${ID}`, `https://a:b@www.youtube.com/watch?v=${ID}`, `https://www.youtube.com:8080/watch?v=${ID}`,
    'https://www.youtube.com/watch', `https://www.youtube.com/watch?v=${ID}x`, `https://www.youtube.com/watch?v=${ID.slice(1)}`,
    'https://www.youtube.com/watch?v=dQw4w9Wg"cQ', `https://youtu.be/${ID}/otra`, `https://www.youtube.com/embed/${ID}/otra`,
    'https://www.youtube.com/@canal', `https://vimeo.com/${ID}`, `javascript:alert('${ID}')`,
  ])('no acepta %s', (url) => {
    expect(idYoutube(url)).toBeNull();
  });
});

describe('enlaceValido', () => {
  it.each(['https://ejemplo.test/partitura.pdf', ' https://ejemplo.test ', `https://e.test/${'a'.repeat(485)}`])('acepta %s', (u) => {
    expect(enlaceValido(u)).toBe(true);
  });
  it.each([
    '', '   ', 'ejemplo.test', 'http://ejemplo.test', 'javascript:alert(1)', 'data:text/html,x', 'https://', 'https://a:b@ejemplo.test',
    'https://usuario@ejemplo.test', 'https://ejemplo.test/con espacio', `https://e.test/${'a'.repeat(486)}`,
  ])('rechaza %j', (u) => {
    expect(enlaceValido(u)).toBe(false);
  });
});

describe('errorTexto', () => {
  it.each([
    ['', 'Escribe el título.'],
    ['   ', 'Escribe el título.'],
    ['ab', 'El título debe tener al menos 3 caracteres.'],
    [' ab ', 'El título debe tener al menos 3 caracteres.'],
    ['abc', null],
    ['abcde', null],
    ['abcdef', 'El título puede tener como máximo 5 caracteres (tiene 6).'],
    ['🎹🎹🎹🎹🎹', null], // cinco caracteres, aunque para JavaScript midan diez
    ['a<b', 'No se admite HTML: quita los signos < y >.'],
    ['a>b', 'No se admite HTML: quita los signos < y >.'],
  ])('%j → %j', (texto, esperado) => {
    expect(errorTexto(texto, 'el título', 3, 5)).toBe(esperado);
  });

  it('si es opcional puede quedar vacío, pero sus otras reglas siguen', () => {
    expect(errorTexto(' ', 'los objetivos', 0, 5, false)).toBeNull();
    expect(errorTexto('abcdef', 'los objetivos', 0, 5, false)).toContain('como máximo 5');
  });
});
