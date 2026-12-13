import { DestroyRef, Directive, ElementRef, Injectable, afterNextRender, inject, input, signal } from '@angular/core';

/** Variante de la barra: la del tema, o clara/oscura impuesta por la sección que tiene debajo. */
export type Variante = 'tema' | 'clara' | 'oscura';

/** Altura (px desde arriba) de la línea que se compara con las secciones: el centro de la barra. */
const LINEA = 44;

/**
 * Sabe qué sección pasa por debajo de la barra y qué variante pide (plan, sección 3: columna "Barra").
 * Se recalcula al hacer scroll (pasivo, como mucho una vez por fotograma) y cuando cambia el alto
 * de la página (contenido que llega, imágenes, cambio de ruta). Solo lee unos pocos rectángulos.
 */
@Injectable({ providedIn: 'root' })
export class VarianteBarra {
  readonly actual = signal<Variante>('tema');
  private readonly secciones = new Map<Element, Variante>();
  private pendiente = false;
  private escuchando = false;

  registrar(el: Element, v: Variante): void {
    this.secciones.set(el, v);
    this.escuchar();
    this.pedir();
  }

  quitar(el: Element): void {
    this.secciones.delete(el);
    this.pedir();
  }

  private escuchar(): void {
    if (this.escuchando) return;
    this.escuchando = true;
    addEventListener('scroll', () => this.pedir(), { passive: true });
    addEventListener('resize', () => this.pedir(), { passive: true });
    new ResizeObserver(() => this.pedir()).observe(document.body);
  }

  private pedir(): void {
    if (this.pendiente) return;
    this.pendiente = true;
    requestAnimationFrame(() => {
      this.pendiente = false;
      this.recalcular();
    });
  }

  private recalcular(): void {
    let v: Variante = 'tema';
    for (const [el, val] of this.secciones) {
      const r = el.getBoundingClientRect();
      if (r.top <= LINEA && r.bottom > LINEA) v = val;
    }
    this.actual.set(v);
  }
}

/** Uso: `<section appBarra="clara">`. La sección pide esa variante mientras pasa bajo la barra. */
@Directive({ selector: '[appBarra]' })
export class BarraSobre {
  readonly appBarra = input.required<Variante>();

  constructor() {
    const el = inject<ElementRef<Element>>(ElementRef).nativeElement;
    const servicio = inject(VarianteBarra);
    afterNextRender(() => servicio.registrar(el, this.appBarra()));
    inject(DestroyRef).onDestroy(() => servicio.quitar(el));
  }
}
