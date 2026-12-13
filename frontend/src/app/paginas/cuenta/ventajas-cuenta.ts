import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { TemaService } from '../../tema.service';
import { Tema, srcset } from '../../temas';

export type IconoVentaja = 'gratis' | 'ritmo' | 'volver' | 'retomar' | 'progreso' | 'materiales';

export interface Ventaja {
  icono: IconoVentaja;
  texto: string;
}

/**
 * Columna de /registro e /ingresar, bajo el título: tres ventajas con un icono sencillo (decorativo: el texto
 * lo dice todo) y la foto recortada del instrumento del tema activo, grande, anclada abajo y cortada por el
 * borde de la página, como en la portada. La foto es decorativa (alt vacío y aria-hidden), solo se pinta en
 * escritorio (≥ 1024 px; con loading="lazy", en móvil ni se descarga) y al cambiar de tema se funde con la
 * misma duración y curva que los colores (0,6 s; 0,15 s sin movimiento con prefers-reduced-motion).
 *
 * El anfitrión es display: contents: la lista y la foto se colocan en la rejilla de la página (cuenta.css).
 */
@Component({
  selector: 'app-ventajas-cuenta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="ventajas" [attr.aria-label]="etiqueta()">
      @for (v of ventajas(); track v.texto) {
        <li>
          <span class="icono" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round" focusable="false">
              @switch (v.icono) {
                @case ('gratis') {
                  <rect x="3.5" y="8.5" width="17" height="12" rx="2" /><path d="M12 8.5v12M3.5 13h17" />
                  <path d="M12 8.5C10.5 5 7 4.5 7 6.8 7 8.5 12 8.5 12 8.5ZM12 8.5c1.5-3.5 5-4 5-1.7 0 1.7-5 1.7-5 1.7Z" />
                }
                @case ('ritmo') {
                  <path d="M9 3.5h6l3.5 17h-13Z" /><path d="M12 15.5l4.5-8" /><path d="M7.4 14.5h9.2" />
                }
                @case ('volver') {
                  <path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /><path d="M10.5 9.2l4.3 2.8-4.3 2.8Z" />
                }
                @case ('retomar') {
                  <circle cx="12" cy="12" r="8.5" /><path d="M10 8.6l5.2 3.4-5.2 3.4Z" />
                }
                @case ('progreso') {
                  <path d="M4 20h16" /><path d="M7 16v-3M12 16V9M17 16V5" />
                }
                @case ('materiales') {
                  <path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5Z" /><path d="M14 3.5v5h5" />
                  <path d="M12 11v6M9.5 14.5 12 17l2.5-2.5" />
                }
              }
            </svg>
          </span>
          <span>{{ v.texto }}</span>
        </li>
      }
    </ul>

    <div class="escena" aria-hidden="true">
      @for (c of capas(); track c.tema.id) {
        <picture class="foto" [class.entra]="c.estado === 'entra'" [class.sale]="c.estado === 'sale'"
                 [attr.data-id]="c.tema.id">
          <source type="image/avif" [attr.srcset]="srcset(c.tema.foto, 'avif')" [attr.sizes]="sizes" />
          <img [attr.srcset]="srcset(c.tema.foto, 'webp')" [attr.sizes]="sizes"
               [src]="'fotos/' + c.tema.foto.base + '-' + c.tema.foto.anchos[0] + '.webp'" alt=""
               loading="lazy" decoding="async" />
        </picture>
      }
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
    .ventajas {
      grid-area: ventajas;
      display: grid;
      gap: 14px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .ventajas li {
      display: flex;
      align-items: center;
      gap: 16px;
      font-size: 19px;
      font-weight: 600;
      line-height: 1.35;
    }
    .icono {
      flex: none;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: color-mix(in srgb, currentColor 11%, transparent);
    }

    /* Foto: ocupa lo que queda de la columna hasta el borde inferior de la página y se corta en él */
    .escena {
      grid-area: escena;
      align-self: stretch;
      display: none;
      position: relative;
      min-height: clamp(300px, 26vw, 420px);
      overflow-x: visible;
      overflow-y: clip;
    }
    .foto {
      position: absolute;
      inset: 0;
    }
    .foto img {
      position: absolute;
      left: 0;
      bottom: -14%;
      width: 100%;
      height: 114%;
      object-fit: contain;
      object-position: left bottom;
      filter: drop-shadow(0 2.4vh 3.2vh rgb(20 40 29 / 0.35));
    }
    .foto[data-id='guitarra'] img {
      object-position: 12% bottom;
    }
    .entra {
      animation: entra 0.6s cubic-bezier(0.45, 0, 0.55, 1) both;
    }
    .sale {
      animation: sale 0.6s cubic-bezier(0.45, 0, 0.55, 1) both;
    }
    @keyframes entra {
      from {
        opacity: 0;
        transform: translateY(28px);
      }
    }
    @keyframes sale {
      to {
        opacity: 0;
        transform: translateY(28px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .entra {
        animation: funde 0.15s linear both;
      }
      .sale {
        animation: funde 0.15s linear reverse both;
      }
      @keyframes funde {
        from {
          opacity: 0;
        }
      }
    }
    @media (min-width: 1024px) {
      .escena {
        display: block;
      }
    }
  `,
})
export class VentajasCuenta {
  readonly ventajas = input.required<readonly Ventaja[]>();
  readonly etiqueta = input.required<string>();

  private readonly temas = inject(TemaService);
  /** La foto del tema actual y, durante el fundido, la del anterior saliendo (sin animate.enter, que sumaría
   *  código de animación a la carga inicial). */
  protected readonly capas = signal<readonly Capa[]>([{ tema: this.temas.tema(), estado: 'entra' }]);
  protected readonly srcset = srcset;
  /** la columna izquierda mide como mucho unos 680 px (página de 1360 px menos la tarjeta) */
  protected readonly sizes = '(min-width: 1440px) 680px, (min-width: 1024px) 45vw, 1px';

  constructor() {
    let quitar: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const tema = this.temas.tema();
      untracked(() => {
        const capas = this.capas();
        if (capas.at(-1)?.tema.id === tema.id) return;
        const actual = capas.filter((c) => c.estado === 'entra' && c.tema.id !== tema.id);
        this.capas.set([...actual.map((c) => ({ tema: c.tema, estado: 'sale' as const })), { tema, estado: 'entra' }]);
        clearTimeout(quitar);
        // lo mismo que dura el cambio de colores de TemaService
        quitar = setTimeout(
          () => this.capas.update((cs) => cs.filter((c) => c.estado === 'entra')),
          this.temas.movimientoReducido() ? 150 : 600,
        );
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(quitar));
  }
}

interface Capa {
  tema: Tema;
  estado: 'entra' | 'sale';
}
