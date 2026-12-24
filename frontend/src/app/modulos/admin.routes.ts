import { Routes } from '@angular/router';
import { pestanaAntigua, rutasDeModulo } from './modulo';

/** Módulo de administración (/admin), dentro del marco de la aplicación. */
export const RUTAS_ADMIN: Routes = rutasDeModulo('admin', [
  {
    // /admin?pestana=usuarios (enlaces de cuando eran pestañas) lleva a su página; ?pestana=cursos se queda en el resumen
    path: '',
    pathMatch: 'full',
    title: 'Resumen · Administración · Da Capo',
    canActivate: [pestanaAntigua],
    // también al cambiar solo ?pestana= estando ya en /admin
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
    loadComponent: () => import('../paginas/admin/admin-resumen').then((m) => m.AdminResumen),
  },
  {
    path: 'usuarios',
    title: 'Usuarios · Administración · Da Capo',
    loadComponent: () => import('../paginas/admin/admin').then((m) => m.Admin),
  },
  {
    path: 'suscripciones',
    title: 'Suscripciones · Administración · Da Capo',
    loadComponent: () => import('../paginas/admin/admin-suscripciones').then((m) => m.AdminSuscripciones),
  },
  {
    path: 'planes',
    title: 'Planes · Administración · Da Capo',
    loadComponent: () => import('../paginas/admin/admin-planes').then((m) => m.AdminPlanes),
  },
  {
    path: 'cuenta',
    title: 'Mi cuenta · Administración · Da Capo',
    loadComponent: () => import('../paginas/mi-cuenta/mi-cuenta').then((m) => m.MiCuenta),
  },
  {
    path: '**',
    title: 'Página no encontrada · Da Capo',
    loadComponent: () => import('../paginas/no-encontrada').then((m) => m.NoEncontrada),
  },
]);
