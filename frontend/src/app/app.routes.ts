import { Routes } from '@angular/router';
import { precargarFotoPortada } from './portada/precarga';
import { conSesion, sinSesion, soloAdmin, soloEstudiante, soloProfesor } from './sesion/guardas';

/** Todas las pantallas se cargan bajo demanda (lazy). La barra y el pie viven en App. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Da Capo',
    // la foto del tema guardado empieza a bajar a la vez que el código de inicio
    loadComponent: () => {
      precargarFotoPortada();
      return import('./inicio/inicio').then((m) => m.Inicio);
    },
  },
  {
    path: 'instrumentos',
    title: 'Instrumentos · Da Capo',
    loadComponent: () => import('./paginas/catalogo/catalogo').then((m) => m.Catalogo),
  },
  {
    // el título lo pone la propia pantalla con el nombre del instrumento
    path: 'instrumentos/:slug',
    loadComponent: () => import('./paginas/instrumento/instrumento').then((m) => m.InstrumentoPagina),
  },
  {
    path: 'clases/:id',
    loadComponent: () => import('./paginas/clase/clase').then((m) => m.ClasePagina),
  },
  {
    path: 'ingresar',
    title: 'Ingresar · Da Capo',
    canActivate: [sinSesion],
    loadComponent: () => import('./paginas/cuenta/ingresar').then((m) => m.Ingresar),
  },
  {
    path: 'registro',
    title: 'Crea tu cuenta · Da Capo',
    canActivate: [sinSesion],
    loadComponent: () => import('./paginas/cuenta/registro').then((m) => m.Registro),
  },
  {
    // vuelta del ingreso con Google (el backend redirige aquí tras poner la cookie)
    path: 'auth/google/listo',
    title: 'Entrando · Da Capo',
    loadComponent: () => import('./paginas/cuenta/google-listo').then((m) => m.GoogleListo),
  },
  {
    // inicio del ESTUDIANTE: sin sesión lleva a /ingresar y vuelve aquí; con otro rol, a /acceso-denegado
    path: 'mi-aprendizaje',
    title: 'Mi aprendizaje · Da Capo',
    canActivate: [soloEstudiante],
    data: { protegida: true },
    loadComponent: () => import('./paginas/mi-aprendizaje/mi-aprendizaje').then((m) => m.MiAprendizaje),
  },
  {
    // inicio del PROFESOR
    path: 'profesor',
    title: 'Mis cursos · Da Capo',
    canActivate: [soloProfesor],
    data: { protegida: true },
    loadComponent: () => import('./paginas/profesor/mis-cursos').then((m) => m.MisCursos),
  },
  {
    // el título lo pone el editor con el del curso
    path: 'profesor/cursos/:id',
    canActivate: [soloProfesor],
    data: { protegida: true },
    loadComponent: () => import('./paginas/profesor/editor-curso').then((m) => m.EditorCurso),
  },
  {
    path: 'mi-cuenta',
    title: 'Mi cuenta · Da Capo',
    canActivate: [conSesion],
    data: { protegida: true },
    loadComponent: () => import('./paginas/mi-cuenta/mi-cuenta').then((m) => m.MiCuenta),
  },
  {
    // inicio del ADMIN; otro rol va a /acceso-denegado sin llamar a la API
    path: 'admin',
    title: 'Administración · Da Capo',
    canActivate: [soloAdmin],
    data: { protegida: true },
    loadComponent: () => import('./paginas/admin/admin').then((m) => m.Admin),
  },
  {
    path: 'acceso-denegado',
    title: 'Sin acceso · Da Capo',
    loadComponent: () => import('./paginas/acceso-denegado').then((m) => m.AccesoDenegado),
  },
  {
    path: '**',
    title: 'Página no encontrada · Da Capo',
    loadComponent: () => import('./paginas/no-encontrada').then((m) => m.NoEncontrada),
  },
];
