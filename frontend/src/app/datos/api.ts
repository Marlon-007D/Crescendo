import { InjectionToken } from '@angular/core';
import { environment } from '../../environments/environment';

/** URL base de la API (src/environments): http://localhost:8080 en desarrollo, vacía en producción. */
export const API_URL = new InjectionToken<string>('API_URL', { factory: () => environment.apiUrl });
