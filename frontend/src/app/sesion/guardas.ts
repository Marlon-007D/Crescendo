import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Rol, Sesion, destinoSeguro } from './sesion';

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

/**
 * Pantallas de un rol: sin sesión, a /ingresar (y vuelta aquí); con otro rol, a /acceso-denegado. Decide con
 * el rol de la sesión, sin llamar a la API (la API vuelve a comprobarlo en cada petición).
 */
export function soloRol(rol: Rol): CanActivateFn {
  return async (_ruta, estado) => {
    const sesion = inject(Sesion);
    const router = inject(Router);
    await sesion.comprobada();
    if (sesion.estado() !== 'con-sesion') return router.createUrlTree(['/ingresar'], { queryParams: { volver: estado.url } });
    if (sesion.usuario()?.rol === rol) return true;
    return router.createUrlTree(['/acceso-denegado']);
  };
}

export const soloAdmin = soloRol('ADMIN');
export const soloProfesor = soloRol('PROFESOR');
export const soloEstudiante = soloRol('ESTUDIANTE');

/** /ingresar y /registro con la sesión ya abierta: directo al destino (o al inicio de su rol). */
export const sinSesion: CanActivateFn = async (ruta) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  await sesion.comprobada();
  if (sesion.estado() !== 'con-sesion') return true;
  return router.parseUrl(destinoSeguro(ruta.queryParamMap.get('volver'), sesion.usuario()?.rol));
};
