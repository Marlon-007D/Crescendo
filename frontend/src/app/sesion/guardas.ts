import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Sesion, destinoSeguro } from './sesion';

/**
 * Pantallas con sesión: esperan a saber si la hay (sin pintar nada mientras tanto) y, si no,
 * llevan a /ingresar con la ruta pedida para volver a ella después.
 */
export const conSesion: CanActivateFn = async (_ruta, estado) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  await sesion.comprobada();
  if (sesion.estado() === 'con-sesion') return true;
  return router.createUrlTree(['/ingresar'], { queryParams: { volver: estado.url } });
};

/** /ingresar y /registro con la sesión ya abierta: directo al destino. */
export const sinSesion: CanActivateFn = async (ruta) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  await sesion.comprobada();
  if (sesion.estado() !== 'con-sesion') return true;
  return router.parseUrl(destinoSeguro(ruta.queryParamMap.get('volver')));
};
