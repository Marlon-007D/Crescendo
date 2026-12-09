import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { gsap } from 'gsap';
import { DESTINO_CTA, PENDIENTE_FRASE_PORTADA, TEXTO_CTA } from '../contenido';
import { TemaService } from '../tema.service';
import { FOTOS, InstrumentoId, TEMAS, TEMA_INICIAL, Tema, srcset } from '../temas';
import { SelectorInstrumento } from './selector-instrumento';

/**
 * ★ Portada con selector de instrumento (docs/referencias.md, Ramo).
 * El instrumento elegido vive en un signal; los colores son variables CSS en <html>
 * que GSAP anima en ~0.9 s. Un clic a mitad de animación corta la actual y va al último.
 */
@Component({
  selector: 'app-portada',
  imports: [SelectorInstrumento],
  templateUrl: './portada.html',
  styleUrl: './portada.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Portada {
  protected readonly tema = inject(TemaService);
  protected readonly temas = TEMAS;
  protected readonly fotos = FOTOS;
  protected readonly inicial = TEMA_INICIAL;
  protected readonly temaInicial = TEMAS.find((t) => t.id === TEMA_INICIAL)!;
  protected readonly letras = [...'DaCapo'];
  protected readonly srcset = srcset;
  protected readonly textoCta = TEXTO_CTA;
  protected readonly destino = DESTINO_CTA;
  protected readonly frase = PENDIENTE_FRASE_PORTADA;

  /** Las fotos de los otros temas se cargan cuando el navegador queda libre. */
  protected readonly precargar = signal(false);
  protected readonly anuncio = signal('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private ctx?: gsap.Context;
  private mm?: gsap.MatchMedia;
  private tl?: gsap.core.Timeline;
  private reducido = false;

  constructor() {
    afterNextRender(() => {
      const el = this.host.nativeElement;
      this.ctx = gsap.context(() => {
        // El centrado lo pone el CSS (translate: -50%) para el primer pintado; GSAP lo
        // absorbería en píxeles fijos, así que lo pasa a porcentaje y sigue al redimensionar.
        gsap.set(el.querySelectorAll('.instrumento, .sombra'), { x: 0, xPercent: -50 });
        const t0 = this.temaInicial;
        gsap.set(el.querySelector('.peana'), {
          x: 0, xPercent: -50, yPercent: t0.peanaBajar, scaleX: t0.peana, scaleY: t0.peanaAlto,
        });
      }, el);

      this.mm = gsap.matchMedia();
      this.mm.add(
        { reducir: '(prefers-reduced-motion: reduce)', normal: '(prefers-reduced-motion: no-preference)' },
        (c) => {
          this.reducido = !!c.conditions?.['reducir'];
          if (this.reducido) return;
          // flotación lenta de los adornos (se revierte sola si cambia la preferencia)
          el.querySelectorAll<HTMLElement>('.flota').forEach((f, i) => {
            gsap.to(f, {
              y: i % 2 ? 9 : -9,
              rotation: i % 2 ? 2.5 : -2.5,
              duration: 3.2 + (i % 3) * 0.7,
              ease: 'sine.inOut',
              yoyo: true,
              repeat: -1,
            });
          });
        },
      );

      const idle = (cb: () => void) =>
        'requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 1200);
      idle(() => this.precargar.set(true));
    });

    inject(DestroyRef).onDestroy(() => {
      this.tl?.kill();
      this.ctx?.revert();
      this.mm?.revert();
    });
  }

  protected elegir(id: InstrumentoId): void {
    if (id === this.tema.instrumento()) return;
    this.tema.instrumento.set(id);
    this.precargar.set(true);
    const t = TEMAS.find((x) => x.id === id)!;
    this.anuncio.set(`Mostrando ${t.nombre.toLowerCase()}`);
    this.animar(t);
  }

  private animar(t: Tema): void {
    const el = this.host.nativeElement;
    const root = document.documentElement;
    const q = (s: string) => Array.from(el.querySelectorAll<HTMLElement>(s));
    const visible = (n: Element) => Number(gsap.getProperty(n, 'opacity')) > 0.01;

    const nuevo = el.querySelector<HTMLElement>(`.instrumento[data-id="${t.id}"]`)!;
    const sombraNueva = el.querySelector<HTMLElement>(`.sombra[data-id="${t.id}"]`)!;
    const salen = q('.instrumento').filter((n) => n !== nuevo && visible(n));
    const sombrasSalen = q('.sombra').filter((n) => n !== sombraNueva && visible(n));
    const adornosNuevos = q(`.adorno[data-tema="${t.id}"]`);
    const adornosSalen = q('.adorno').filter((n) => n.dataset['tema'] !== t.id && visible(n));
    const peana = el.querySelector('.peana');
    const letras = q('.letra');

    // Sin cola: la animación en curso se corta donde esté y se parte de ese estado.
    this.tl?.kill();

    this.ctx!.add(() => {
      const tl = gsap.timeline();
      this.tl = tl;

      if (this.reducido) {
        // Movimiento reducido: solo un fundido de color.
        const d = { duration: 0.15, ease: 'none' };
        tl.to(root, { ...t.colores, ...d }, 0)
          .to([...salen, ...sombrasSalen, ...adornosSalen], { autoAlpha: 0, ...d }, 0)
          .to([nuevo, sombraNueva, ...adornosNuevos], { autoAlpha: 1, y: 0, rotation: 0, scale: 1, ...d }, 0)
          .set(peana, { scaleX: t.peana, scaleY: t.peanaAlto, yPercent: t.peanaBajar }, 0);
        return;
      }

      // 1. Color de fondo, letras, formas, barra y punto del botón
      tl.to(root, { ...t.colores, duration: 0.6, ease: 'power2.inOut' }, 0);
      tl.to(peana, { scaleX: t.peana, scaleY: t.peanaAlto, yPercent: t.peanaBajar, duration: 0.6, ease: 'power3.inOut' }, 0);

      // 2. Sale lo anterior
      tl.to(salen, { y: 40, rotation: -6, scale: 0.92, autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, 0);
      tl.to(sombrasSalen, { scaleX: 0.3, autoAlpha: 0, duration: 0.25, ease: 'power2.in' }, 0);
      tl.to(adornosSalen, { y: 24, scale: 0.8, autoAlpha: 0, duration: 0.25, stagger: 0.04, ease: 'power2.in' }, 0);

      // 3. Entra el nuevo desde arriba y aterriza
      if (!visible(nuevo)) tl.set(nuevo, { y: -140, rotation: t.giroEntrada, scale: 1.03 }, 0);
      tl.to(nuevo, { autoAlpha: 1, duration: 0.25, ease: 'power1.out' }, 0.2);
      tl.to(nuevo, { y: 0, rotation: 0, scale: 1, duration: 0.7, ease: 'back.out(1.4)' }, 0.2);
      tl.fromTo(
        sombraNueva,
        { scaleX: 0.3, autoAlpha: 0 },
        { scaleX: 1, autoAlpha: 1, duration: 0.4, ease: 'power2.out' },
        0.42,
      );

      // 4. Ola corta en las letras: volver al principio
      tl.to(
        letras,
        {
          keyframes: [
            { y: -8, duration: 0.14, ease: 'power1.out' },
            { y: 0, duration: 0.22, ease: 'power1.in' },
          ],
          stagger: 0.03,
        },
        0.3,
      );

      // 5. Adornos nuevos
      tl.fromTo(
        adornosNuevos,
        { y: -30, scale: 0.8, autoAlpha: 0 },
        { y: 0, scale: 1, autoAlpha: 1, duration: 0.45, stagger: 0.05, ease: 'back.out(1.7)' },
        0.4,
      );
    });
  }
}
