import { Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { Carga } from './modelos';

/** Convierte una consulta (que devuelve null si no existe) en un estado de carga. */
export function aCarga<T>(consulta: Observable<T | null>): Observable<Carga<T>> {
  return consulta.pipe(
    map((datos): Carga<T> => (datos === null ? { estado: 'no-existe' } : { estado: 'listo', datos })),
    catchError(() => of<Carga<T>>({ estado: 'error' })),
    startWith<Carga<T>>({ estado: 'cargando' }),
  );
}

/** Estado de carga que se rehace cada vez que cambia el parámetro (p. ej. el :slug de la ruta). */
export function cargaPorParametro<P, T>(param: Signal<P>, consulta: (p: P) => Observable<T | null>): Signal<Carga<T>> {
  return toSignal(toObservable(param).pipe(switchMap((p) => aCarga(consulta(p)))), {
    initialValue: { estado: 'cargando' } as Carga<T>,
  });
}

export function duracion(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}
