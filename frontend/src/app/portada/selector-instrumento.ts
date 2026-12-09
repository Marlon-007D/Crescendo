import { ChangeDetectionStrategy, Component, ElementRef, input, output, viewChildren } from '@angular/core';
import { InstrumentoId, TEMAS } from '../temas';

/**
 * Selector de instrumento: grupo de radio accesible.
 * Flechas, Inicio y Fin mueven y eligen; solo la opción elegida entra en el orden de tabulación.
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
          <span class="mini" aria-hidden="true">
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
          <span class="nombre">{{ t.nombre }}</span>
        </button>
      }
    </div>
  `,
  styles: `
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
    .opcion:hover {
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    .opcion[aria-checked='true'] {
      background: var(--boton-bg);
      color: var(--boton-texto);
    }
    .mini {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: color-mix(in srgb, var(--hero-bg) 85%, transparent);
      overflow: hidden;
    }
    .mini img {
      display: block;
      max-width: 34px;
      max-height: 34px;
      width: auto;
      height: auto;
    }
  `,
})
export class SelectorInstrumento {
  readonly valor = input.required<InstrumentoId>();
  readonly cambio = output<InstrumentoId>();
  protected readonly temas = TEMAS;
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
