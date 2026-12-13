import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { BarraSobre } from '../barra/variante-barra';
import { CINTA } from '../contenido';
import { FOTOS, Foto, srcset } from '../temas';

/** Separadores: fotos reales de accesorios (no la púa verde: sobre bosque-profundo se pierde). */
const SEPARADORES: readonly (readonly Foto[])[] = [
  [FOTOS.puaTerracota, FOTOS.puaCrema, FOTOS.cejilla, FOTOS.puaTerracota, FOTOS.puaCrema],
  [FOTOS.metronomo, FOTOS.diapason, FOTOS.colofonia, FOTOS.cejilla],
];

/** Alto del separador respecto a la letra (em) y tamaño de letra mínimo y relativo (ver CSS). */
const SEP_EM = 0.62;

interface Pieza {
  texto: string;
  serif: boolean;
  sep: Foto;
  sizes: string;
}

/**
 * ★ Cinta de texto (plan 6.4, referencia movimiento-1).
 * Dos filas gigantes en sentidos opuestos. Cada fila repite su secuencia dos veces y se desplaza
 * exactamente un -50 % con una animación CSS lineal: el final coincide con el principio y el bucle
 * no salta. Solo se anima transform (en el compositor, sin JS por fotograma).
 * - Fuera de pantalla se pausa (IntersectionObserver).
 * - Con movimiento reducido queda quieta; además hay un botón para pausarla (WCAG 2.2.2).
 * - Las fotos se piden solo al acercarse la cinta; los textos los lee el lector una vez.
 */
@Component({
  selector: 'app-cinta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarraSobre],
  template: `
    <section class="cinta" appBarra="clara" [class.quieta]="!visible() || pausada()">
      <p class="sr-only">{{ lectura }}</p>
      @for (fila of filas; track $index; let i = $index) {
        <div class="fila" [class.inversa]="i % 2 === 1" aria-hidden="true">
          <div class="pista">
            @for (mitad of mitades; track mitad) {
              @for (p of fila; track $index) {
                <span class="palabra" [class.serif]="p.serif">{{ p.texto }}</span>
                <span class="sep" [style.aspect-ratio]="p.sep.ratio">
                  @if (cerca()) {
                    <picture>
                      <source type="image/avif" [attr.srcset]="srcset(p.sep, 'avif')" [attr.sizes]="p.sizes" />
                      <img [attr.srcset]="srcset(p.sep, 'webp')" [attr.sizes]="p.sizes"
                           [src]="'fotos/' + p.sep.base + '-' + p.sep.anchos[0] + '.webp'"
                           alt="" decoding="async" />
                    </picture>
                  }
                </span>
              }
            }
          </div>
        </div>
      }
      <button type="button" class="pausa" (click)="pausada.set(!pausada())">
        <span class="sr-only">{{ pausada() ? 'Reanudar la cinta' : 'Pausar la cinta' }}</span>
        @if (pausada()) {
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" /></svg>
        } @else {
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" /></svg>
        }
      </button>
    </section>
  `,
  styles: `
    :host {
      display: block;
      --letra: clamp(56px, 9vw, 150px);
      --dur: 56s;
    }
    .cinta {
      position: relative;
      overflow: hidden;
      padding: clamp(56px, 8vw, 128px) 0;
      background: var(--dc-bosque-profundo);
      color: var(--dc-crema);
    }
    .fila + .fila {
      margin-top: clamp(4px, 1vw, 16px);
    }
    .pista {
      display: flex;
      align-items: center;
      width: max-content;
      animation: desliza var(--dur) linear infinite;
      will-change: transform;
    }
    .inversa .pista {
      animation-direction: reverse;
      animation-duration: calc(var(--dur) * 1.15);
    }
    .inversa {
      color: var(--dc-ambar);
    }
    .quieta .pista {
      animation-play-state: paused;
    }
    @keyframes desliza {
      to {
        transform: translate3d(-50%, 0, 0);
      }
    }
    .palabra {
      padding-inline: 0.2em;
      font-weight: 900;
      font-size: var(--letra);
      line-height: 1.08;
      letter-spacing: -0.045em;
      white-space: nowrap;
    }
    .serif {
      font-family: var(--font-serif);
      font-style: italic;
      font-weight: 400;
      letter-spacing: -0.015em;
    }
    .sep {
      display: block;
      flex: none;
      height: calc(var(--letra) * 0.62); /* = SEP_EM */
      margin-inline: calc(var(--letra) * 0.12);
    }
    .sep img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
      filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.3));
    }
    .pausa {
      position: absolute;
      right: clamp(12px, 2.5vw, 40px);
      bottom: clamp(10px, 1.6vw, 24px);
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 1.5px solid color-mix(in srgb, var(--dc-crema) 55%, transparent);
      border-radius: 50%;
      background: var(--dc-bosque-profundo);
      color: var(--dc-crema);
      cursor: pointer;
    }
    .pausa svg {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }
    @media (hover: hover) {
      .pausa:hover {
        border-color: var(--dc-crema);
      }
    }
    @media (max-width: 1023px) {
      :host {
        --dur: 40s;
      }
    }
    @media (max-width: 767px) {
      :host {
        --dur: 30s;
      }
    }
    /* Movimiento reducido: la cinta queda quieta y el botón sobra */
    @media (prefers-reduced-motion: reduce) {
      .pista {
        animation: none;
      }
      .pausa {
        display: none;
      }
    }
  `,
})
export class Cinta {
  protected readonly srcset = srcset;
  protected readonly mitades = [0, 1];
  protected readonly lectura = CINTA.map((f) => f.join(', ') + '.').join(' ');
  protected readonly filas: Pieza[][] = CINTA.map((fila, i) =>
    fila.map((texto, j) => {
      const sep = SEPARADORES[i][j % SEPARADORES[i].length];
      const ancho = SEP_EM * sep.ratio;
      return {
        texto,
        serif: texto === 'Da capo',
        sep,
        // ancho real del separador: SEP_EM * ratio * letra (letra = 56 px hasta 622 px, luego 9vw)
        sizes: `(max-width: 622px) ${Math.round(ancho * 56)}px, ${(ancho * 9).toFixed(1)}vw`,
      };
    }),
  );

  /** en pantalla: si no, la animación se pausa */
  protected readonly visible = signal(false);
  /** cerca de la pantalla: a partir de aquí se piden las fotos (una vez) */
  protected readonly cerca = signal(false);
  protected readonly pausada = signal(false);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let vista: IntersectionObserver | undefined;
    let proxima: IntersectionObserver | undefined;
    afterNextRender(() => {
      // intersectionRatio > 0: tocar el borde de la pantalla (portada de 100vh justo encima) no cuenta
      vista = new IntersectionObserver(([e]) => this.visible.set(e.isIntersecting && e.intersectionRatio > 0), {
        threshold: [0, 0.01],
      });
      vista.observe(el);
      proxima = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          this.cerca.set(true);
          proxima?.disconnect();
        },
        { rootMargin: '400px 0px' },
      );
      proxima.observe(el);
    });
    inject(DestroyRef).onDestroy(() => {
      vista?.disconnect();
      proxima?.disconnect();
    });
  }
}
