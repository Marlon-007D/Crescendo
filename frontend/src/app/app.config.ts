import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { CatalogoRepositorio } from './datos/catalogo.repositorio';
import { CatalogoHttpRepositorio } from './datos/catalogo-http.repositorio';
import { TemaService } from './tema.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
    ),
    provideHttpClient(withFetch()),
    // Datos: la API de Spring Boot. Para volver al JSON de prueba: useClass: CatalogoJsonRepositorio.
    { provide: CatalogoRepositorio, useClass: CatalogoHttpRepositorio },
    // Aplica el tema guardado antes del primer pintado.
    provideAppInitializer(() => {
      inject(TemaService);
    }),
  ],
};
