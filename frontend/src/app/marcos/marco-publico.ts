import { ViewportScroller } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { Barra } from '../barra/barra';
import { Pie } from '../pie/pie';

/**
 * Marco del sitio público (visitantes): la barra flotante y el pie de siempre alrededor de la página.
 * Se carga en diferido: dentro de los módulos de la aplicación ni se descarga su código.
 *
 * Enlaces a una sección (/#como-funciona desde el pie, /ayuda#contacto): el router hace el scroll, respetando
 * el scroll-margin-top del destino (hueco de la barra flotante), y aquí se lleva el foco a esa sección para
 * que el lector la anuncie y el Tab siga desde ella. En la primera carga no se mueve el foco.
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

  constructor() {
    const router = inject(Router);
    const injector = inject(Injector);
    const scroller = inject(ViewportScroller);
    scroller.setOffset(() => {
      const el = destino(router.url);
      return [0, el ? Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0 : 0];
    });
    const sub = router.events.subscribe((e) => {
      if (!(e instanceof NavigationEnd) || e.id === 1 || !e.urlAfterRedirects.includes('#')) return;
      afterNextRender(() => {
        const el = destino(router.url);
        if (!el) return;
        if (!el.hasAttribute('tabindex')) {
          el.tabIndex = -1;
          el.style.outline = 'none'; // sin anillo en todo el bloque: el lector ya la anuncia
        }
        el.focus({ preventScroll: true });
      }, { injector });
    });
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      scroller.setOffset([0, 0]);
    });
  }

  /** Con <base href="/"> un "#contenido" navegaría a la portada: se enfoca el main a mano. */
  protected saltar(ev: Event): void {
    ev.preventDefault();
    this.principal().nativeElement.focus();
  }
}

/** El elemento del #ancla de la URL, si está en la página. */
function destino(url: string): HTMLElement | null {
  const i = url.indexOf('#');
  return i >= 0 ? document.getElementById(decodeURIComponent(url.slice(i + 1))) : null;
}
