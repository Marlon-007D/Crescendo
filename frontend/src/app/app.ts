import { ChangeDetectionStrategy, Component, ElementRef, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Barra } from './barra/barra';
import { Pie } from './pie/pie';

@Component({
  selector: 'app-root',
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
export class App {
  private readonly principal = viewChild.required<ElementRef<HTMLElement>>('principal');

  /** Con <base href="/"> un "#contenido" navegaría a la portada: se enfoca el main a mano. */
  protected saltar(ev: Event): void {
    ev.preventDefault();
    this.principal().nativeElement.focus();
  }
}
