import { Signal, computed, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, startWith, switchMap } from 'rxjs';
import { Carga, ClaseRestringida } from './modelos';

/** Error de una clase que exige sesión: lo lanza el repositorio y aCarga lo convierte en 'restringida'. */
export class AccesoRestringido extends Error {
  constructor(readonly info: ClaseRestringida) {
    super('Inicia sesión para ver esta clase.');
  }
}

/** Convierte una consulta (que devuelve null si no existe) en un estado de carga. */
export function aCarga<T>(consulta: Observable<T | null>): Observable<Carga<T>> {
  return consulta.pipe(
    map((datos): Carga<T> => (datos === null ? { estado: 'no-existe' } : { estado: 'listo', datos })),
    catchError((e: unknown) =>
      of<Carga<T>>(e instanceof AccesoRestringido ? { estado: 'restringida', info: e.info } : { estado: 'error' }),
    ),
    startWith<Carga<T>>({ estado: 'cargando' }),
  );
}

/** Estado de carga que además se puede volver a pedir (botón "Reintentar"). */
export type CargaConReintento<T> = Signal<Carga<T>> & { reintentar(): void };

/**
 * Estado de carga que se rehace cada vez que cambia el parámetro (p. ej. el :slug de la ruta)
 * o cuando se llama a reintentar(). Una petición nueva cancela la anterior.
 */
export function cargaPorParametro<P, T>(
  param: Signal<P>,
  consulta: (p: P) => Observable<T | null>,
): CargaConReintento<T> {
  const intento = signal(0);
  const pedido = computed(() => ({ p: param(), n: intento() }));
  const carga = toSignal(toObservable(pedido).pipe(switchMap(({ p }) => aCarga(consulta(p)))), {
    initialValue: { estado: 'cargando' } as Carga<T>,
  });
  return Object.assign(carga, { reintentar: () => intento.update((n) => n + 1) });
}

/** 'cargando' o 'error' mientras no hay datos que pintar; null en otro caso (listo o no existe). */
export function pendiente<T>(c: Carga<T>): 'cargando' | 'error' | null {
  return c.estado === 'cargando' || c.estado === 'error' ? c.estado : null;
}

/** Igual, para una consulta sin parámetro (el catálogo). */
export function cargaUnica<T>(consulta: () => Observable<T | null>): CargaConReintento<T> {
  return cargaPorParametro(signal(null), consulta);
}

export function duracion(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}
