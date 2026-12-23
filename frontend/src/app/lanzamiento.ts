import { InstrumentoId } from './temas';

/**
 * Instrumentos abiertos al público. ÚNICO punto de configuración del lanzamiento: para reactivar uno,
 * añádelo a esta lista. Con eso el catálogo enlaza sus cursos, su página los muestra, la portada lo incluye
 * en el cambio automático y deja de llevar la marca "Próximamente". Los textos fijos que nombran los
 * instrumentos (SEO de index.html y seo.ts, descripciones de las rutas, contenido.ts y contenido-sitio.ts)
 * se revisan a mano: buscar "lanzamiento solo con piano".
 *
 * Los demás siguen existiendo (temas de color, fotos, cursos en la base): solo no se ofrecen todavía.
 */
export const INSTRUMENTOS_DISPONIBLES: readonly InstrumentoId[] = ['piano'];

export function disponible(id: string): boolean {
  return (INSTRUMENTOS_DISPONIBLES as readonly string[]).includes(id);
}
