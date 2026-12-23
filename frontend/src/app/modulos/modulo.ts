import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Enlaces, ENLACES } from '../datos/enlaces';
import { MODULO_DE, Modulo, ROLES_DE, Sesion } from '../sesion/sesion';

/**
 * Lo común a los tres módulos (se carga en diferido con ellos, no con el sitio público): el marco de la
 * aplicación como ruta padre, con su guarda de rol, y las pantallas del módulo como hijas.
 * data.protegida: si la sesión se pierde estando dentro, se pide volver a ingresar y se vuelve aquí.
 * data.roles: si el rol cambia (otra pestaña), App lleva al inicio del rol nuevo.
 */
export function rutasDeModulo(modulo: Modulo, hijas: Routes, enlaces?: Enlaces): Routes {
  return [
    {
      path: '',
      canActivate: [soloModulo(modulo)],
      data: { protegida: true, modulo, roles: ROLES_DE[modulo] },
      providers: enlaces ? [{ provide: ENLACES, useValue: enlaces }] : [],
      loadComponent: () => import('../marcos/marco-app').then((m) => m.MarcoApp),
      children: hijas,
    },
  ];
}

/** Un módulo: sin sesión, a /ingresar (y vuelta aquí); con un rol que no entra, a /acceso-denegado. */
export function soloModulo(modulo: Modulo): CanActivateFn {
  return async (_ruta, estado) => {
    const sesion = inject(Sesion);
    const router = inject(Router);
    await sesion.comprobada();
    if (sesion.estado() !== 'con-sesion') return router.createUrlTree(['/ingresar'], { queryParams: { volver: estado.url } });
    const rol = sesion.usuario()?.rol;
    if (rol && ROLES_DE[modulo].includes(rol)) return true;
    return router.createUrlTree(['/acceso-denegado']);
  };
}

/** Pantallas con sesión de cualquier rol; sin ella, a /ingresar y vuelta aquí después. */
export const conSesion: CanActivateFn = async (_ruta, estado) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  await sesion.comprobada();
  if (sesion.estado() === 'con-sesion') return true;
  return router.createUrlTree(['/ingresar'], { queryParams: { volver: estado.url } });
};

/** /admin?pestana=usuarios|cursos (enlaces de cuando eran pestañas): a su página nueva. */
export const pestanaAntigua: CanActivateFn = (ruta) => {
  const p = ruta.queryParamMap.get('pestana');
  // los cursos ya no son parte del panel de administración
  return p === 'usuarios' ? inject(Router).parseUrl('/admin/usuarios') : true;
};

/** /mi-cuenta (ruta antigua): a "Mi cuenta" del módulo del rol; sin sesión, a ingresar y vuelta. */
const aCuentaDelRol: CanActivateFn = async (_ruta, estado) => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  await sesion.comprobada();
  const rol = sesion.usuario()?.rol;
  if (sesion.estado() !== 'con-sesion' || !rol) {
    return router.createUrlTree(['/ingresar'], { queryParams: { volver: estado.url } });
  }
  return router.parseUrl(`/${MODULO_DE[rol]}/cuenta`);
};

export const RUTAS_MI_CUENTA: Routes = [{ path: '', canActivate: [aCuentaDelRol], children: [] }];

/** /acceso-denegado: con sesión pero sin el rol de la pantalla pedida, dentro del marco del rol propio. */
export const RUTAS_ACCESO_DENEGADO: Routes = [
  {
    path: '',
    canActivate: [conSesion],
    data: { protegida: true },
    loadComponent: () => import('../marcos/marco-app').then((m) => m.MarcoApp),
    children: [
      {
        path: '',
        title: 'Sin acceso · Da Capo',
        loadComponent: () => import('../paginas/acceso-denegado').then((m) => m.AccesoDenegado),
      },
    ],
  },
];
