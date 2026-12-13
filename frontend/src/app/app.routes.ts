import { Routes } from '@angular/router';
import { precargarFotoPortada } from './portada/precarga';
import { claseEnModulo, portada, sinSesion } from './sesion/guardas';

/**
 * Dos marcos, ambos en diferido:
 * - El público (barra y pie) para visitantes: portada, catálogo, primera clase, planes, profesores, recursos,
 *   ayuda, ingresar, registro y 404.
 * - El de la aplicación, uno por módulo (estudiante, profesor, admin) con su guarda de rol y su menú.
 *   Ninguno descarga el código del otro (ver modulos/modulo.ts).
 */
export const routes: Routes = [
  // --- Módulos de la aplicación (marco, guarda de rol y pantallas, todo en diferido) ----------------
  { path: 'estudiante', loadChildren: () => import('./modulos/estudiante.routes').then((m) => m.RUTAS_ESTUDIANTE) },
  // un ADMIN también puede entrar a ver el de profesor
  { path: 'profesor', loadChildren: () => import('./modulos/profesor.routes').then((m) => m.RUTAS_PROFESOR) },
  { path: 'admin', loadChildren: () => import('./modulos/admin.routes').then((m) => m.RUTAS_ADMIN) },
  // con sesión pero sin el rol de la pantalla pedida: dentro del marco del rol propio
  { path: 'acceso-denegado', loadChildren: () => import('./modulos/modulo').then((m) => m.RUTAS_ACCESO_DENEGADO) },

  // --- Rutas antiguas: siguen funcionando (enlaces guardados, ?volver tras Google) ------------------
  { path: 'mi-aprendizaje', redirectTo: '/estudiante' },
  { path: 'mi-cuenta', loadChildren: () => import('./modulos/modulo').then((m) => m.RUTAS_MI_CUENTA) },

  // --- Sitio público -------------------------------------------------------------------------------
  {
    path: '',
    loadComponent: () => import('./marcos/marco-publico').then((m) => m.MarcoPublico),
    children: [
      {
        // con sesión lleva al inicio del módulo del rol (salvo desde "Ver sitio público")
        path: '',
        pathMatch: 'full',
        title: 'Da Capo',
        canActivate: [portada],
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
        // con sesión, a la misma clase dentro del módulo del rol
        path: 'clases/:id',
        canActivate: [claseEnModulo],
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
        // Páginas informativas (planes, profesores, recursos, ayuda): un solo grupo en diferido.
        // Para visitantes, como la portada: con sesión llevan al módulo del rol (salvo viendo el sitio público).
        path: '',
        canActivate: [portada],
        loadChildren: () => import('./paginas/sitio/sitio.routes').then((m) => m.RUTAS_SITIO),
      },
      {
        path: '**',
        title: 'Página no encontrada · Da Capo',
        loadComponent: () => import('./paginas/no-encontrada').then((m) => m.NoEncontrada),
      },
    ],
  },
];
