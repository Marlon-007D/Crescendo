import { Routes } from '@angular/router';
import { ENLACES_VISTA_PREVIA } from '../datos/enlaces';
import { rutasDeModulo } from './modulo';

/** Módulo del profesor (/profesor; un ADMIN también entra), dentro del marco de la aplicación. */
export const RUTAS_PROFESOR: Routes = rutasDeModulo('profesor', [
  {
    path: '',
    pathMatch: 'full',
    title: 'Resumen · Área de profesor · Da Capo',
    loadComponent: () => import('../paginas/profesor/resumen-profesor').then((m) => m.ResumenProfesor),
  },
  {
    path: 'cursos',
    title: 'Mis cursos · Área de profesor · Da Capo',
    loadComponent: () => import('../paginas/profesor/mis-cursos').then((m) => m.MisCursos),
  },
  {
    // el título lo pone la página con el del curso
    path: 'cursos/:id/alumnos',
    loadComponent: () => import('../paginas/profesor/alumnos-curso').then((m) => m.AlumnosCurso),
  },
  {
    // vista previa del plan tal como lo verá el estudiante (también el de un borrador)
    path: 'cursos/:id/plan',
    loadComponent: () => import('../paginas/plan/plan-curso').then((m) => m.PlanCursoPagina),
  },
  {
    // el título lo pone el editor con el del curso
    path: 'cursos/:id',
    loadComponent: () => import('../paginas/profesor/editor-curso').then((m) => m.EditorCurso),
  },
  {
    // vista previa: la clase tal como la verá el estudiante (también la de un borrador)
    path: 'clases/:id',
    loadComponent: () => import('../paginas/clase/clase').then((m) => m.ClasePagina),
  },
  {
    path: 'cuenta',
    title: 'Mi cuenta · Área de profesor · Da Capo',
    loadComponent: () => import('../paginas/mi-cuenta/mi-cuenta').then((m) => m.MiCuenta),
  },
  {
    path: '**',
    title: 'Página no encontrada · Da Capo',
    loadComponent: () => import('../paginas/no-encontrada').then((m) => m.NoEncontrada),
  },
], ENLACES_VISTA_PREVIA);
