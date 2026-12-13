import { ChangeDetectionStrategy, Component, ElementRef, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Barra } from '../barra/barra';
import { Pie } from '../pie/pie';

/**
 * Marco del sitio público (visitantes): la barra flotante y el pie de siempre alrededor de la página.
 * Se carga en diferido: dentro de los módulos de la aplicación ni se descarga su código.
 */
@Component({
  selector: 'app-marco-publico',
  imports: [RouterOutlet, Barra, Pie],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="saltar" href="#contenido" (click)="saltar($event)">Saltar al contenido</a>
    <app-barra />
    <main #principal id="contenido" tabindex="-1">
      <router-outlet />
    </main>
    <app-pie />
  `,
  styles: `
    :host {
      display: block;
    }
    .saltar {
      position: fixed;
      left: 16px;
      top: -80px;
      z-index: 100;
      padding: 12px 18px;
      border-radius: 999px;
      background: var(--dc-tinta);
      color: var(--dc-crema);
      font-weight: 600;
      text-decoration: none;
    }
    .saltar:focus {
      top: 96px;
    }
    main:focus {
      outline: none;
    }
  `,
})
export class MarcoPublico {
  private readonly principal = viewChild.required<ElementRef<HTMLElement>>('principal');

  /** Con <base href="/"> un "#contenido" navegaría a la portada: se enfoca el main a mano. */
  protected saltar(ev: Event): void {
    ev.preventDefault();
    this.principal().nativeElement.focus();
  }
}
