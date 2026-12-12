import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BarraSobre } from '../barra/variante-barra';
import { INICIO_DE, Sesion } from '../sesion/sesion';

/** Pie persistente: bosque-profundo fijo (no cambia con el tema), como pide el plan. */
@Component({
  selector: 'app-pie',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BarraSobre],
  template: `
    <footer id="contacto" class="pie" appBarra="clara">
      <div class="columnas">
        <nav aria-label="Aprender">
          <p class="etiqueta">Aprender</p>
          <ul>
            <li><a routerLink="/instrumentos">Instrumentos</a></li>
            @if (!conSesion()) {
              <li><a routerLink="/mi-aprendizaje">Mi aprendizaje</a></li>
            }
          </ul>
        </nav>
        <nav aria-label="Cuenta">
          <p class="etiqueta">Cuenta</p>
          <ul>
            @if (conSesion()) {
              <!-- la zona de su rol, una sola vez -->
              @if (inicio(); as i) {
                <li><a [routerLink]="i.ruta">{{ i.texto }}</a></li>
              }
              <li><a routerLink="/mi-cuenta">Mi cuenta</a></li>
            } @else {
              <li><a routerLink="/ingresar">Ingresar</a></li>
              <li><a routerLink="/registro">Registro</a></li>
            }
          </ul>
        </nav>
        <div>
          <p class="etiqueta">Contacto</p>
          <p class="pendiente">[Datos de contacto pendientes]</p>
        </div>
      </div>
      <p class="marca" aria-hidden="true">DaCapo</p>
    </footer>
  `,
  styles: `
    .pie {
      position: relative;
      overflow: hidden;
      background: var(--dc-bosque-profundo);
      color: var(--dc-crema);
      padding: 72px 40px 0;
    }
    .columnas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 40px;
      max-width: 1360px;
      margin: 0 auto;
    }
    .etiqueta {
      margin: 0 0 12px;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--dc-ambar-claro);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 6px;
    }
    a {
      color: inherit;
      text-decoration: none;
      font-weight: 500;
    }
    a:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .pendiente {
      margin: 0;
      color: var(--dc-crema-suave);
    }
    @media (max-width: 767px) {
      .pie {
        padding: 56px 20px 0;
      }
      .columnas {
        grid-template-columns: 1fr;
        gap: 32px;
      }
      ul a {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
      }
      ul {
        gap: 0;
      }
    }
    .marca {
      margin: 48px 0 0;
      font-weight: 900;
      font-size: 22vw;
      line-height: 0.74;
      letter-spacing: -0.05em;
      text-align: center;
      translate: 0 18%;
      color: var(--dc-bosque);
      user-select: none;
    }
  `,
})
export class Pie {
  private readonly sesion = inject(Sesion);
  protected readonly conSesion = () => this.sesion.estado() === 'con-sesion';
  protected readonly inicio = () => {
    const rol = this.sesion.usuario()?.rol;
    return rol ? INICIO_DE[rol] : null;
  };
}
