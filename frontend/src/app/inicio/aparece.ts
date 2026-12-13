import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/**
 * Entrada corta al aparecer en pantalla: sube 28 px y gana opacidad, una sola vez.
 * Solo se aplica a lo que aún está por debajo de la pantalla; con movimiento reducido no hace nada.
 */
@Directive({ selector: '[appAparece]' })
export class Aparece {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let io: IntersectionObserver | undefined;
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add('aparece');
      io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          el.classList.add('visto');
          io?.disconnect();
        },
        { rootMargin: '0px 0px -12% 0px' },
      );
      io.observe(el);
    });
    inject(DestroyRef).onDestroy(() => io?.disconnect());
  }
}
