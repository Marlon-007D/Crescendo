import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { DESTINO_CTA, ENLACES_BARRA, TEXTO_CTA } from '../contenido';

/**
 * Barra flotante en píldora, persistente en todas las rutas. Sus colores son variables CSS
 * (--barra-*, --boton-*, --punto) que TemaService anima al cambiar de instrumento.
 */
@Component({
  selector: 'app-barra',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="barra">
      <nav class="pildora" aria-label="Principal">
        <a class="logo" routerLink="/" aria-label="DaCapo, ir al inicio">DaCapo</a>
        <ul class="enlaces">
          @for (e of enlaces; track e.texto) {
            <li>
              <a [routerLink]="e.ruta" [fragment]="e.fragmento"
                 routerLinkActive="activo" [routerLinkActiveOptions]="e.fragmento ? conFragmento : subruta"
                 ariaCurrentWhenActive="page">{{ e.texto }}</a>
            </li>
          }
        </ul>
        <a class="ingresar" routerLink="/ingresar" routerLinkActive="activo" ariaCurrentWhenActive="page">Ingresar</a>
        <a class="cta" [routerLink]="destino">
          <span class="punto" aria-hidden="true"></span>
          {{ textoCta }}
        </a>
      </nav>
    </header>
  `,
  styles: `
    .barra {
      position: fixed;
      inset: 16px 16px auto 16px;
      z-index: 50;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }
    .pildora {
      pointer-events: auto;
      width: 100%;
      max-width: 1360px;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 8px 8px 8px 28px;
      border-radius: 999px;
      background: var(--barra-bg);
      color: var(--barra-texto);
      box-shadow: 0 10px 30px -18px rgb(20 40 29 / 0.45);
    }
    .logo {
      font-weight: 900;
      font-size: 26px;
      letter-spacing: -0.04em;
      line-height: 1;
      color: inherit;
      text-decoration: none;
      flex: none;
    }
    .enlaces {
      display: flex;
      gap: 4px;
      margin: 0 auto;
      padding: 0;
      list-style: none;
    }
    .enlaces a {
      display: block;
      padding: 10px 14px;
      border-radius: 999px;
      font-size: 16px;
      font-weight: 500;
      line-height: 1.2;
      color: inherit;
      text-decoration: none;
      white-space: nowrap;
      transition: background-color 0.2s;
    }
    .enlaces a.activo,
    .ingresar.activo {
      background: color-mix(in srgb, currentColor 12%, transparent);
    }
    .ingresar {
      flex: none;
      padding: 10px 14px;
      border-radius: 999px;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.2;
      color: inherit;
      text-decoration: none;
    }
    .ingresar:hover,
    .enlaces a:hover {
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    .cta {
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 14px 22px 14px 18px;
      border-radius: 999px;
      background: var(--boton-bg);
      color: var(--boton-texto);
      font-size: 16px;
      font-weight: 600;
      line-height: 1.2;
      text-decoration: none;
      white-space: nowrap;
      transition: transform 0.2s;
    }
    .cta:hover {
      transform: translateY(-1px);
    }
    .punto {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--punto);
      flex: none;
    }
  `,
})
export class Barra {
  protected readonly enlaces = ENLACES_BARRA;
  protected readonly textoCta = TEXTO_CTA;
  protected readonly destino = DESTINO_CTA;
  /** /instrumentos queda activo también en /instrumentos/:slug */
  protected readonly subruta: IsActiveMatchOptions = {
    paths: 'subset', fragment: 'ignored', queryParams: 'ignored', matrixParams: 'ignored',
  };
  /** los enlaces a secciones de inicio solo se marcan con su fragmento */
  protected readonly conFragmento: IsActiveMatchOptions = {
    paths: 'exact', fragment: 'exact', queryParams: 'ignored', matrixParams: 'ignored',
  };
}
