import { InjectionToken, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/**
 * Adónde llevan los enlaces del catálogo y de las clases según dónde se muestren: en el sitio público, a
 * /instrumentos y /clases; dentro del módulo del estudiante, a /estudiante/explorar y /estudiante/clases;
 * en la vista previa del profesor, a /profesor/clases. Así los mismos componentes sirven en los tres sitios.
 * Cada módulo lo cambia con un proveedor en su ruta (ver app.routes.ts).
 */
export interface Enlaces {
  /** 'publico': visitantes; 'estudiante': dentro de su módulo; 'vista-previa': área de profesor */
  modo: 'publico' | 'estudiante' | 'vista-previa';
  catalogo: string;
  instrumento: (slug: string) => string[];
  clase: (id: string) => string[];
  /** el plan de un curso (unidades y avance); null donde no hay pantalla de plan (sitio público) */
  plan: ((cursoId: string) => string[]) | null;
}

export const ENLACES_PUBLICOS: Enlaces = {
  modo: 'publico',
  catalogo: '/instrumentos',
  instrumento: (slug) => ['/instrumentos', slug],
  clase: (id) => ['/clases', id],
  plan: null,
};

export const ENLACES_ESTUDIANTE: Enlaces = {
  modo: 'estudiante',
  catalogo: '/estudiante/explorar',
  instrumento: (slug) => ['/estudiante/explorar', slug],
  clase: (id) => ['/estudiante/clases', id],
  plan: (id) => ['/estudiante/cursos', id],
};

/** En la vista previa el catálogo no forma parte del área: se vuelve a "Mis cursos". */
export const ENLACES_VISTA_PREVIA: Enlaces = {
  modo: 'vista-previa',
  catalogo: '/profesor/cursos',
  instrumento: () => ['/profesor/cursos'],
  clase: (id) => ['/profesor/clases', id],
  plan: (id) => ['/profesor/cursos', id, 'plan'],
};

export const ENLACES = new InjectionToken<Enlaces>('enlaces', { providedIn: 'root', factory: () => ENLACES_PUBLICOS });

/**
 * El inicio del marco en el que se muestra la pantalla: el del módulo (data.modulo de una ruta superior)
 * o la portada en el sitio público. Para "Ir al inicio" de la 404 y de los errores de carga.
 * Llamar en un contexto de inyección (campo o constructor del componente).
 */
export function inicioDelMarco(): { ruta: string; texto: string } {
  const modulo = inject(ActivatedRoute).snapshot.pathFromRoot.map((r) => r.data['modulo']).find(Boolean) as string | undefined;
  return modulo ? { ruta: `/${modulo}`, texto: 'Ir al inicio' } : { ruta: '/', texto: 'Volver a la portada' };
}
