import { DestroyRef, Directive, ElementRef, Injectable, afterNextRender, inject, input, signal } from '@angular/core';

/** Variante de la barra: la del tema, o clara/oscura impuesta por la sección que tiene debajo. */
export type Variante = 'tema' | 'clara' | 'oscura';

/** Altura (px desde arriba) de la línea que se compara con las secciones: el centro de la barra. */
const LINEA = 44;

/**
 * Sabe qué sección pasa por debajo de la barra y qué variante pide (plan, sección 3: columna "Barra").
 * Un solo IntersectionObserver vigila una franja fina a la altura de la barra; solo cuando una
 * sección entra o sale de esa franja se recalcula (sin escuchar el scroll).
 */
@Injectable({ providedIn: 'root' })
export class VarianteBarra {
  readonly actual = signal<Variante>('tema');
  private readonly secciones = new Map<Element, Variante>();
  private io?: IntersectionObserver;

  registrar(el: Element, v: Variante): void {
    this.io ??= new IntersectionObserver(() => this.recalcular(), {
      rootMargin: `-${LINEA - 14}px 0px -90% 0px`,
    });
    this.secciones.set(el, v);
    this.io.observe(el);
    this.recalcular();
  }

  quitar(el: Element): void {
    this.secciones.delete(el);
    this.io?.unobserve(el);
    this.recalcular();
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
