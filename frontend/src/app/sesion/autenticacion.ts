import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { API_URL } from '../datos/api';
import { Sesion } from './sesion';

/**
 * Rutas de cuenta que van con la cookie (credenciales) y sin que el interceptor ponga token:
 * cambiar-clave lleva el suyo, que pone Sesion.cambiarClave (ver allí por qué).
 */
const CUENTA = /\/api\/auth\/(registro|ingresar|renovar|salir|cambiar-clave)$/;

/**
 * Añade el token de acceso a las peticiones a /api/*. Si la API responde 401 con sesión, renueva una vez
 * (la renovación es compartida) y repite la petición; si la repetición vuelve a dar 401, cierra la
 * sesión y lleva a /ingresar.
 */
export const autenticacion: HttpInterceptorFn = (req, next) => {
  const api = inject(API_URL);
  if (!req.url.startsWith(`${api}/api/`)) return next(req);
  if (CUENTA.test(req.url)) return next(req.clone({ withCredentials: true }));

  const sesion = inject(Sesion);
  return from(sesion.tokenParaPeticion()).pipe(
    switchMap((token) => {
      if (!token) return next(req);
      return next(conToken(req, token)).pipe(
        catchError((e: unknown) => {
          if (!(e instanceof HttpErrorResponse) || e.status !== 401) return throwError(() => e);
          return from(sesion.tokenTrasRechazo(token)).pipe(
            switchMap((nuevo) => {
              if (!nuevo) return throwError(() => e);
              return next(conToken(req, nuevo)).pipe(
                catchError((e2: unknown) => {
                  if (e2 instanceof HttpErrorResponse && e2.status === 401) sesion.cerrarYPedirIngreso();
                  return throwError(() => e2);
                }),
              );
            }),
          );
        }),
      );
    }),
  );
};

function conToken<T>(req: HttpRequest<T>, token: string): HttpRequest<T> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}
