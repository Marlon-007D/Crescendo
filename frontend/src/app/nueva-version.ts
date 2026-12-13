import { NavigationError } from '@angular/router';

const CLAVE = 'dacapo-recarga-version';
/** Chrome y Edge, Firefox y Safari al fallar un import() de una parte de la app. */
const FALTA_MODULO = /dynamically imported module|Importing a module script failed|error loading dynamically/i;
const ARCHIVO = /https?:\/\/\S+?\.js/;

/**
 * Tras un despliegue, una pestaña abierta con la versión anterior pide partes de la app (chunk-*.js) que ya
 * no existen, y el hosting responde con index.html. En vez de dejar la navegación rota, se carga esa
 * dirección de nuevo (con el index.html y la versión nuevos). Solo una vez por dirección y sesión, para no
 * entrar en un bucle si falla otra cosa.
 *
 * Antes se vuelve a pedir el archivo que falló sin pasar por la caché: el index.html que llegó en su lugar
 * se guardó con la caché larga de los chunk-*, y tras volver a una versión anterior ese nombre vuelve a
 * existir.
 */
export function recargarSiFaltaVersion(e: NavigationError): void {
  const error = String(e.error);
  if (!FALTA_MODULO.test(error)) return;
  try {
    if (sessionStorage.getItem(CLAVE) === e.url) return;
    sessionStorage.setItem(CLAVE, e.url);
  } catch {
    return; // sin sessionStorage no hay forma de evitar un bucle
  }
  const archivo = ARCHIVO.exec(error)?.[0];
  const renovar = archivo?.startsWith(location.origin) ? fetch(archivo, { cache: 'reload' }) : Promise.resolve();
  void renovar.catch(() => undefined).finally(() => location.assign(e.url));
}
