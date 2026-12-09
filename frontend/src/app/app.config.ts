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
import { CatalogoJsonRepositorio } from './datos/catalogo-json.repositorio';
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
    // Datos: hoy el JSON de prueba. Con Spring Boot se cambia solo esta línea por el repositorio HTTP.
    { provide: CatalogoRepositorio, useClass: CatalogoJsonRepositorio },
    // Aplica el tema guardado antes del primer pintado.
    provideAppInitializer(() => {
      inject(TemaService);
    }),
  ],
};
