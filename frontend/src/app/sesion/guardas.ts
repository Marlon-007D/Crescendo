import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { INICIO_DE, Sesion, destinoSeguro } from './sesion';

/**
 * Guardas del sitio público (las de los módulos están en modulos/modulo.ts, que se carga en diferido).
 * Las guardas esperan a saber si hay sesión (sin pintar nada mientras tanto) y deciden con el rol que ya
 * tiene la sesión, sin llamar a la API (la API vuelve a comprobarlo en cada petición).
 */

/** /ingresar y /registro con la sesión ya abierta: directo al destino (o al inicio de su rol). */
export const sinSesion: CanActivateFn = async (ruta) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  await sesion.comprobada();
  if (sesion.estado() !== 'con-sesion') return true;
  return router.parseUrl(destinoSeguro(ruta.queryParamMap.get('volver'), sesion.usuario()?.rol));
};

/**
 * La portada y las páginas informativas (planes, profesores, recursos, ayuda) son para visitantes: con
 * sesión llevan al inicio del módulo del rol, salvo que se llegue desde "Ver sitio público" o desde un enlace
 * de la barra o del pie mientras se ve el sitio público (estado de navegación { publico: true }).
 */
export const portada: CanActivateFn = async () => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  const publico = (router.currentNavigation()?.extras.state as { publico?: unknown } | undefined)?.publico === true;
  if (publico) return true;
  await sesion.comprobada();
  const rol = sesion.usuario()?.rol;
  if (sesion.estado() !== 'con-sesion' || !rol) return true;
  return router.parseUrl(INICIO_DE[rol].ruta);
};

/**
 * /clases/:id con sesión: a la misma clase dentro del módulo del rol (ESTUDIANTE, a la suya; PROFESOR y
 * ADMIN, a la vista previa del área de profesor). Sin sesión se queda en el sitio público.
 */
export const claseEnModulo: CanActivateFn = async (ruta) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  await sesion.comprobada();
  const rol = sesion.usuario()?.rol;
  if (sesion.estado() !== 'con-sesion' || !rol) return true;
  const modulo = rol === 'ESTUDIANTE' ? 'estudiante' : 'profesor';
  return router.createUrlTree([`/${modulo}/clases`, ruta.paramMap.get('id') ?? '']);
};
