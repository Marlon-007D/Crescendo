import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
} from '@angular/router';
import { recargarSiFaltaVersion } from './nueva-version';
import { routes } from './app.routes';
import { CatalogoRepositorio } from './datos/catalogo.repositorio';
import { CatalogoHttpRepositorio } from './datos/catalogo-http.repositorio';
import { autenticacion } from './sesion/autenticacion';
import { Sesion } from './sesion/sesion';
import { TemaService } from './tema.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      withNavigationErrorHandler(recargarSiFaltaVersion),
    ),
    provideHttpClient(withFetch(), withInterceptors([autenticacion])),
    // Datos: la API de Spring Boot. Para volver al JSON de prueba: useClass: CatalogoJsonRepositorio.
    { provide: CatalogoRepositorio, useClass: CatalogoHttpRepositorio },
    // Aplica el tema guardado antes del primer pintado y, si hubo sesión, la recupera en silencio
    // (sin esperar: la portada no depende de la API).
    provideAppInitializer(() => {
      inject(TemaService);
      inject(Sesion).recuperar();
    }),
  ],
};
