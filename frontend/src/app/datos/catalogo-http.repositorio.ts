import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, throwError, timeout } from 'rxjs';
import { API_URL } from './api';
import { AccesoRestringido } from './carga';
import { CatalogoRepositorio, resumir } from './catalogo.repositorio';
import { ClaseEnContexto, ClaseRestringida, Curso, Instrumento, InstrumentoConCursos, InstrumentoResumen } from './modelos';

/** Sin respuesta en este tiempo se da por caída y se muestra el error con "Reintentar". */
const ESPERA_MAX = 10_000;

interface CatalogoApi {
  instrumentos: (Instrumento & { cursos: Curso[] })[];
}

/** El catálogo desde la API de Spring Boot (GET /api/catalogo, /api/instrumentos/{slug}, /api/clases/{id}). */
@Injectable()
export class CatalogoHttpRepositorio extends CatalogoRepositorio {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  // El catálogo entero se pide una vez y se comparte; si falla, el siguiente intento vuelve a pedirlo.
  private readonly catalogo$ = this.pedir<CatalogoApi>('/api/catalogo').pipe(
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  instrumentos(): Observable<InstrumentoResumen[]> {
    return this.catalogo$.pipe(map((d) => d.instrumentos.map(resumir)));
  }

  instrumento(slug: string): Observable<InstrumentoConCursos | null> {
    return this.pedir<InstrumentoConCursos>(`/api/instrumentos/${encodeURIComponent(slug)}`).pipe(nuloSiNoExiste);
  }

  /** Sin sesión, las clases que no son la primera de su curso dan 401: se lanza AccesoRestringido. */
  clase(id: string): Observable<ClaseEnContexto | null> {
    return this.pedir<ClaseEnContexto>(`/api/clases/${encodeURIComponent(id)}`).pipe(
      catchError((e: unknown) => {
        const info = e instanceof HttpErrorResponse && e.status === 401 ? (e.error as Partial<ClaseRestringida> | null) : null;
        return throwError(() => (info?.primeraClase && info.curso && info.clase && info.instrumento
          ? new AccesoRestringido(info as ClaseRestringida)
          : e));
      }),
      nuloSiNoExiste,
    );
  }

  private pedir<T>(ruta: string): Observable<T> {
    return this.http.get<T>(this.api + ruta).pipe(timeout(ESPERA_MAX));
  }
}

/** 404 (no existe) y 400 (identificador mal formado) son "no existe"; lo demás, error. */
function nuloSiNoExiste<T>(o: Observable<T>): Observable<T | null> {
  return o.pipe(
    catchError((e: unknown) =>
      e instanceof HttpErrorResponse && (e.status === 404 || e.status === 400) ? of(null) : throwError(() => e),
    ),
  );
}
