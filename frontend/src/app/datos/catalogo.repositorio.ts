import { Observable } from 'rxjs';
import { ClaseEnContexto, InstrumentoConCursos, InstrumentoResumen } from './modelos';

/**
 * Lo único que conocen las pantallas. Implementaciones:
 * - CatalogoJsonRepositorio: datos de prueba en public/datos/catalogo.json (hoy).
 * - Repositorio HTTP contra Spring Boot (fase 9): se registra en app.config.ts.
 * Las consultas que no encuentran nada devuelven null; los fallos de red, error.
 */
export abstract class CatalogoRepositorio {
  abstract instrumentos(): Observable<InstrumentoResumen[]>;
  abstract instrumento(slug: string): Observable<InstrumentoConCursos | null>;
  abstract clase(id: string): Observable<ClaseEnContexto | null>;
}

/** Cifras de la tarjeta de cada instrumento (común a los dos repositorios). */
export function resumir({ cursos, ...i }: InstrumentoConCursos): InstrumentoResumen {
  return {
    ...i,
    cursos: cursos.length,
    clases: cursos.reduce((n, c) => n + c.clases.length, 0),
    minutos: cursos.reduce((n, c) => n + c.clases.reduce((m, k) => m + (k.duracionMin ?? 0), 0), 0),
  };
}
