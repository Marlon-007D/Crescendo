#!/usr/bin/env node
/**
 * Compilación de producción para un hosting estático (Cloudflare Pages, Netlify…): docs/despliegue.md.
 *
 *   DACAPO_API_URL=https://api.TU-DOMINIO DACAPO_SITIO_URL=https://www.TU-DOMINIO npm run build:produccion
 *
 * - DACAPO_API_URL: origen de la API (https://…, sin barra final). Va al código con ng build --define y a la
 *   Content-Security-Policy (connect-src) de dist/frontend/browser/_headers.
 * - DACAPO_SITIO_URL: origen de la web. Va a robots.txt, sitemap.xml y las etiquetas Open Graph.
 *
 * Además quita del index.html el onload que Angular añade para cargar los estilos sin bloquear: con la
 * Content-Security-Policy (script-src 'self') ese manejador en línea no se ejecutaría y la página se
 * quedaría sin estilos.
 *
 * Opcional: DACAPO_SALIDA (carpeta de salida; por defecto dist/frontend). En local se admite http://localhost.
 * Lo que vaya tras -- pasa a ng build (p. ej. npm run build:produccion -- --stats-json).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const api = origen('DACAPO_API_URL');
const sitio = origen('DACAPO_SITIO_URL');
const salida = resolve(process.env.DACAPO_SALIDA || 'dist/frontend');

// ng con el mismo node y sin shell: el valor de --define llega tal cual, con sus comillas, en cualquier sistema
const cli = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
const ng = spawnSync(
  process.execPath,
  [cli, 'build', '--configuration', 'production', '--output-path', salida, '--define', `DACAPO_API_URL=${JSON.stringify(api)}`, ...process.argv.slice(2)],
  { stdio: 'inherit' },
);
if (ng.status !== 0) process.exit(ng.status ?? 1);

const web = join(salida, 'browser');
cambiar('_headers', (t) => t.replaceAll('__DACAPO_API__', api));
for (const f of ['robots.txt', 'sitemap.xml', 'index.html']) cambiar(f, (t) => t.replaceAll('__DACAPO_SITIO__', sitio));
cambiar('index.html', (t) => {
  const sinOnload = t
    .replace(/ media="print" onload="this\.media='all'"/g, '')
    .replace(/<noscript><link rel="stylesheet" href="[^"]+"><\/noscript>/g, '');
  if (/\son[a-z]+="/i.test(sinOnload)) fallo('index.html sigue teniendo un manejador en línea: revisa la CSP.');
  return sinOnload;
});
console.log(`\nListo en ${web}\n  API: ${api}\n  Sitio: ${sitio}`);

/** Un origen https (o http://localhost para probar en local), sin ruta ni barra final. */
function origen(nombre) {
  const v = (process.env[nombre] || '').trim();
  if (!v) fallo(`Falta la variable ${nombre} (ver docs/despliegue.md).`);
  let u;
  try {
    u = new URL(v);
  } catch {
    fallo(`${nombre} no es una dirección válida.`);
  }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) fallo(`${nombre} tiene que empezar por https://.`);
  if (u.pathname !== '/' || u.search || u.hash || v.endsWith('/')) fallo(`${nombre} tiene que ser solo el origen, sin ruta ni barra final.`);
  return u.origin;
}

function cambiar(archivo, f) {
  const ruta = join(web, archivo);
  if (!existsSync(ruta)) fallo(`No se encuentra ${ruta}.`);
  writeFileSync(ruta, f(readFileSync(ruta, 'utf8')));
}

function fallo(mensaje) {
  console.error(`compilar-produccion: ${mensaje}`);
  process.exit(1);
}
