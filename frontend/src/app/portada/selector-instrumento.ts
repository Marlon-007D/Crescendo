import { ChangeDetectionStrategy, Component, ElementRef, input, output, viewChildren } from '@angular/core';
import { disponible } from '../lanzamiento';
import { InstrumentoId, TEMAS } from '../temas';

/**
 * Selector de instrumento: grupo de radio accesible.
 * Flechas, Inicio y Fin mueven y eligen; solo la opción elegida entra en el orden de tabulación.
 * Los instrumentos disponibles (lanzamiento.ts) van primero; los demás se pueden elegir como tema de color
 * y llevan debajo "Próximamente", que también forma parte de su nombre accesible.
 */
@Component({
  selector: 'app-selector-instrumento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grupo" role="radiogroup" aria-label="Elige un instrumento" (keydown)="teclado($event)">
      @for (t of temas; track t.id; let i = $index) {
        <button
          #opcion
          type="button"
          role="radio"
          class="opcion"
          [attr.aria-checked]="t.id === valor()"
          [tabIndex]="t.id === valor() ? 0 : -1"
          (click)="cambio.emit(t.id)"
        >
          <span class="mini" aria-hidden="true" [style.background]="t.miniFondo">
            <picture>
              <source type="image/avif" [attr.srcset]="'fotos/' + t.foto.base + '-mini.avif'" />
              <img
                [src]="'fotos/' + t.foto.base + '-mini.webp'"
                alt=""
                [width]="t.mini.ancho"
                [height]="t.mini.alto"
                decoding="async"
              />
            </picture>
          </span>
          <span class="textos">
            <span class="nombre">{{ t.nombre }}</span>
            @if (!disponible(t.id)) {
              <span class="pronto"><span class="sr-only">, </span>Próximamente</span>
            }
          </span>
          @if (progreso() && t.id === valor()) {
            <!-- cuánto falta para el cambio automático; el lector no la lee -->
            <span class="progreso" aria-hidden="true"></span>
          }
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .grupo {
      display: flex;
      gap: 6px;
      padding: 6px;
      border-radius: 999px;
      background: var(--barra-bg);
      color: var(--barra-texto);
      box-shadow: 0 10px 30px -18px rgb(20 40 29 / 0.45);
    }
    .opcion {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      height: 52px;
      padding: 0 20px 0 8px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.25s, color 0.25s;
    }
    @media (hover: hover) {
      .opcion:hover {
        background: color-mix(in srgb, currentColor 10%, transparent);
      }
    }
    .opcion[aria-checked='true'] {
      background: var(--boton-bg);
      color: var(--boton-texto);
    }
    /* Barra fina del cambio automático: la anima GSAP con la variable --progreso (0 → 1) */
    .progreso {
      position: absolute;
      left: 18px;
      right: 18px;
      bottom: 5px;
      height: 3px;
      border-radius: 3px;
      background: currentColor;
      opacity: 0.8;
      transform-origin: left center;
      transform: scaleX(var(--progreso, 0));
      pointer-events: none;
    }
    .textos {
      display: grid;
      justify-items: start;
      line-height: 1.1;
    }
    .pronto {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.02em;
      opacity: 0.8;
    }
    .mini {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      overflow: hidden;
    }
    .mini img {
      display: block;
      max-width: 34px;
      max-height: 34px;
      width: auto;
      height: auto;
    }

    /* Escritorio estrecho: selector más compacto para no tocar la peana */
    @media (min-width: 1280px) and (max-width: 1439px) {
      .opcion {
        gap: 8px;
        padding: 0 14px 0 6px;
      }
    }
    /* Celular y tableta: ancho completo, tres opciones iguales para el pulgar */
    @media (max-width: 1279px) {
      :host {
        width: 100%;
        max-width: 460px;
      }
      .opcion {
        flex: 1 1 0;
        min-width: 0;
        justify-content: center;
        padding: 0 12px 0 6px;
        -webkit-tap-highlight-color: transparent;
      }
    }
    /* Celular estrecho: miniatura sobre el nombre (cada opción mide ~105 x 64 px) */
    @media (max-width: 479px) {
      .grupo {
        border-radius: 30px;
      }
      .opcion {
        flex-direction: column;
        gap: 2px;
        height: auto;
        min-height: 64px;
        padding: 6px 4px;
        border-radius: 24px;
        font-size: 14px;
      }
      .mini {
        width: 34px;
        height: 34px;
      }
      .textos {
        justify-items: center;
      }
      .pronto {
        font-size: 10px;
      }
      .progreso {
        left: 14px;
        right: 14px;
        bottom: 4px;
      }
      .mini img {
        max-width: 28px;
        max-height: 28px;
      }
    }
  `,
})
export class SelectorInstrumento {
  readonly valor = input.required<InstrumentoId>();
  /** muestra la barra de progreso del cambio automático en la opción activa */
  readonly progreso = input(false);
  readonly cambio = output<InstrumentoId>();
  protected readonly temas = [...TEMAS].sort((a, b) => Number(disponible(b.id)) - Number(disponible(a.id)));
  protected readonly disponible = disponible;
  private readonly opciones = viewChildren<ElementRef<HTMLButtonElement>>('opcion');

  protected teclado(ev: KeyboardEvent): void {
    const i = this.temas.findIndex((t) => t.id === this.valor());
    const n = this.temas.length;
    let j: number;
    switch (ev.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        j = (i + 1) % n;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        j = (i - 1 + n) % n;
        break;
      case 'Home':
        j = 0;
        break;
      case 'End':
        j = n - 1;
        break;
      default:
        return;
    }
    ev.preventDefault();
    this.cambio.emit(this.temas[j].id);
    this.opciones()[j]?.nativeElement.focus();
  }
}
