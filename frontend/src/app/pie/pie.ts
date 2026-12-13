import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BarraSobre } from '../barra/variante-barra';
import { SECCIONES_INICIO } from '../contenido';
import { INICIO_DE, Sesion } from '../sesion/sesion';

/**
 * Pie persistente: bosque-profundo fijo (no cambia con el tema), como pide el plan.
 * Enlaza las páginas del sitio y las secciones de la portada (/#como-funciona, etc.): el router hace el
 * scroll al ancla y el marco público lleva el foco a la sección. Si ya se está en esa misma URL, se vuelve a
 * navegar a ella (onSameUrlNavigation: 'reload') para que el scroll y el foco ocurran igual.
 */
@Component({
  selector: 'app-pie',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BarraSobre],
  template: `
    <footer class="pie" appBarra="clara">
      <div class="columnas">
        <nav aria-label="Aprender">
          <p class="etiqueta">Aprender</p>
          <ul>
            <li><a routerLink="/instrumentos">Instrumentos</a></li>
            <li><a routerLink="/planes" [state]="estado()">Planes</a></li>
            <li><a routerLink="/profesores" [state]="estado()">Profesores</a></li>
            <li><a routerLink="/recursos" [state]="estado()">Recursos</a></li>
            @if (!conSesion()) {
              <li><a routerLink="/estudiante">Mi aprendizaje</a></li>
            }
          </ul>
        </nav>
        <nav aria-label="Da Capo">
          <p class="etiqueta">Da Capo</p>
          <ul>
            @for (s of secciones; track s.ancla) {
              <li>
                <a routerLink="/" [fragment]="s.ancla" [state]="estado()" (click)="irASeccion(s.ancla)">{{ s.texto }}</a>
              </li>
            }
          </ul>
        </nav>
        <nav aria-label="Cuenta">
          <p class="etiqueta">Cuenta</p>
          <ul>
            @if (conSesion()) {
              <!-- el módulo de su rol (allí están Mi cuenta y Salir) -->
              @if (inicio(); as i) {
                <li><a [routerLink]="i.ruta">{{ i.texto }}</a></li>
              }
            } @else {
              <li><a routerLink="/ingresar">Ingresar</a></li>
              <li><a routerLink="/registro">Registro</a></li>
            }
          </ul>
        </nav>
        <nav aria-label="Ayuda">
          <p class="etiqueta">Ayuda</p>
          <ul>
            <li><a routerLink="/ayuda" [state]="estado()">Preguntas frecuentes</a></li>
            <li><a routerLink="/ayuda" fragment="contacto" [state]="estado()">Contacto</a></li>
          </ul>
        </nav>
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
      grid-template-columns: repeat(4, minmax(0, 1fr));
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
    }
    /* objetivos táctiles de 44 px en todos los anchos */
    ul a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
    }
    a {
      color: inherit;
      text-decoration: none;
      font-weight: 500;
    }
    @media (hover: hover) {
      a:hover {
        text-decoration: underline;
        text-underline-offset: 4px;
      }
    }
    @media (max-width: 1023px) {
      .columnas {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 767px) {
      .pie {
        padding: 56px 20px 0;
      }
      .columnas {
        grid-template-columns: 1fr;
        gap: 32px;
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
  private readonly router = inject(Router);
  protected readonly secciones = SECCIONES_INICIO;
  /** Viendo el sitio público con sesión, los enlaces no llevan al módulo del rol (guarda "portada"). */
  protected readonly estado = computed(() => (this.sesion.estado() === 'con-sesion' ? { publico: true } : undefined));
  protected readonly conSesion = () => this.sesion.estado() === 'con-sesion';
  protected readonly inicio = () => {
    const rol = this.sesion.usuario()?.rol;
    return rol ? INICIO_DE[rol] : null;
  };

  /** Misma URL (p. ej. se bajó de nuevo tras saltar a la sección): RouterLink no navega; se fuerza aquí. */
  protected irASeccion(ancla: string): void {
    if (this.router.url !== `/#${ancla}`) return;
    void this.router.navigate(['/'], { fragment: ancla, state: this.estado(), onSameUrlNavigation: 'reload' });
  }
}
