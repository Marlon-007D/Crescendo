import { Routes } from '@angular/router';
import { ENLACES_ESTUDIANTE } from '../datos/enlaces';
import { rutasDeModulo } from './modulo';

/** Módulo del estudiante (/estudiante), dentro del marco de la aplicación. */
export const RUTAS_ESTUDIANTE: Routes = rutasDeModulo('estudiante', [
  {
    path: '',
    pathMatch: 'full',
    title: 'Mi aprendizaje · Da Capo',
    data: { vista: 'inicio' },
    loadComponent: () => import('../paginas/mi-aprendizaje/mi-aprendizaje').then((m) => m.MiAprendizaje),
  },
  {
    path: 'cursos',
    title: 'Mis cursos · Mi aprendizaje · Da Capo',
    data: { vista: 'cursos' },
    loadComponent: () => import('../paginas/mi-aprendizaje/mi-aprendizaje').then((m) => m.MiAprendizaje),
  },
  {
    // el plan de un curso: unidades, avance, "Continuar" y la reunión semanal (el título lo pone la página)
    path: 'cursos/:id',
    loadComponent: () => import('../paginas/plan/plan-curso').then((m) => m.PlanCursoPagina),
  },
  {
    // el catálogo, dentro del marco: los enlaces llevan a /estudiante/explorar y /estudiante/clases
    path: 'explorar',
    title: 'Explorar · Mi aprendizaje · Da Capo',
    loadComponent: () => import('../paginas/catalogo/catalogo').then((m) => m.Catalogo),
  },
  {
    path: 'explorar/:slug',
    loadComponent: () => import('../paginas/instrumento/instrumento').then((m) => m.InstrumentoPagina),
  },
  {
    // el mismo componente de clase que el sitio público, con "Marcar como vista"
    path: 'clases/:id',
    loadComponent: () => import('../paginas/clase/clase').then((m) => m.ClasePagina),
  },
  {
    path: 'progreso',
    title: 'Mi progreso · Mi aprendizaje · Da Capo',
    loadComponent: () => import('../paginas/mi-progreso/mi-progreso').then((m) => m.MiProgreso),
  },
  {
    path: 'cuenta',
    title: 'Mi cuenta · Mi aprendizaje · Da Capo',
    loadComponent: () => import('../paginas/mi-cuenta/mi-cuenta').then((m) => m.MiCuenta),
  },
  {
    path: '**',
    title: 'Página no encontrada · Da Capo',
    loadComponent: () => import('../paginas/no-encontrada').then((m) => m.NoEncontrada),
  },
], ENLACES_ESTUDIANTE);
