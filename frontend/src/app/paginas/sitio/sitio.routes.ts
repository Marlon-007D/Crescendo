import { Routes } from '@angular/router';
import { Ayuda } from './ayuda';
import { Planes } from './planes';
import { ProfesoresPagina } from './profesores';
import { Recursos } from './recursos';

/**
 * Páginas informativas del sitio público, dentro del marco público. Van juntas en un solo archivo en
 * diferido (son pequeñas y comparten textos): ni la carga inicial ni la portada descargan su código.
 * Son para visitantes, como la portada: la guarda "portada" está en la ruta que carga este archivo
 * (app.routes.ts); con sesión llevan al módulo del rol, salvo viendo el sitio público (la barra y el pie
 * mandan el estado { publico: true }).
 */
export const RUTAS_SITIO: Routes = [
  {
    path: 'planes',
    title: 'Planes · Da Capo',
    data: { descripcion: 'Qué incluye cada plan de Da Capo y cómo empezar gratis.' },
    component: Planes,
  },
  {
    path: 'profesores',
    title: 'Profesores · Da Capo',
    data: { descripcion: 'Quién enseña en Da Capo: el profesorado de guitarra, piano y violín.' },
    component: ProfesoresPagina,
  },
  {
    path: 'recursos',
    title: 'Recursos · Da Capo',
    data: { descripcion: 'Partituras, ejercicios y guías para acompañar tus clases de música.' },
    component: Recursos,
  },
  {
    path: 'ayuda',
    title: 'Ayuda · Da Capo',
    data: { descripcion: 'Respuestas a las dudas frecuentes sobre cuentas, clases y planes, y cómo contactar.' },
    component: Ayuda,
  },
];
