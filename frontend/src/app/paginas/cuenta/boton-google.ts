import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { API_URL } from '../../datos/api';
import { destinoSeguro } from '../../sesion/sesion';

/** Adónde volver tras Google. Viaja en sessionStorage, no en la URL: Google y el backend no lo ven. */
const VOLVER = 'dacapo.volver-google';

/**
 * Lee y borra el destino guardado antes de ir a Google; null si no había (entonces se va a la pantalla de
 * inicio del rol, que aún no se conoce). Quien lo use lo pasa por destinoSeguro.
 */
export function tomarVolverGoogle(): string | null {
  let volver: string | null = null;
  try {
    volver = sessionStorage.getItem(VOLVER);
    sessionStorage.removeItem(VOLVER);
  } catch {
    // almacenamiento bloqueado: se irá a la pantalla de inicio del rol
  }
  return volver;
}

/**
 * "Continuar con Google" según las guías de marca de Google (tema claro: fondo #FFFFFF, borde #747775 de
 * 1 px, texto #1F1F1F; la "G" de cuatro colores sin cambiar). Es igual en los tres temas de la web.
 * Es un enlace normal: navegación completa al backend, que lleva a Google (no puede ser un fetch).
 */
@Component({
  selector: 'app-boton-google',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="google" [href]="destino" (click)="recordar()">
      <svg class="g" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      </svg>
      <span>Continuar con Google</span>
    </a>
    <p class="separador" aria-hidden="true"><span>o</span></p>
  `,
  styles: `
    :host {
      display: grid;
      gap: 20px;
    }
    .google {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-height: 48px;
      padding: 0 12px;
      border: 1px solid #747775;
      border-radius: 999px;
      background: #ffffff;
      color: #1f1f1f;
      font-size: 16px;
      line-height: 20px;
      font-weight: 500;
      text-decoration: none;
      transition: background-color 0.2s;
    }
    .g {
      flex: none;
      width: 20px;
      height: 20px;
    }
    @media (hover: hover) {
      .google:hover {
        background: color-mix(in srgb, #303030 8%, #ffffff);
      }
    }
    .google:active {
      background: color-mix(in srgb, #303030 12%, #ffffff);
    }
    .google:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 2px;
    }
    .separador {
      display: flex;
      align-items: center;
      gap: 16px;
      margin: 0;
      font-size: 15px;
      color: var(--tema-superficie-suave);
    }
    .separador::before,
    .separador::after {
      content: '';
      flex: 1;
      border-top: 1px solid color-mix(in srgb, currentColor 45%, transparent);
    }
  `,
})
export class BotonGoogle {
  /** La ruta a la que volver tras ingresar (la de ?volver=) */
  readonly volver = input<string>();
  protected readonly destino = `${inject(API_URL)}/oauth2/authorization/google`;

  protected recordar(): void {
    try {
      // solo una ruta interna válida; sin ?volver no se guarda nada y se irá al inicio del rol
      const volver = this.volver();
      if (volver && destinoSeguro(volver, null) === volver) sessionStorage.setItem(VOLVER, volver);
      else sessionStorage.removeItem(VOLVER);
    } catch {
      // sin almacenamiento: al volver se irá a la pantalla de inicio del rol
    }
  }
}
