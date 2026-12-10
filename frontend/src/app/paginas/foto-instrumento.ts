import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FOTOS, InstrumentoId, srcset } from '../temas';

/** Foto recortada de un instrumento con AVIF/WebP, tamaño reservado y sombra en tinta. */
@Component({
  selector: 'app-foto-instrumento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <picture>
      <source type="image/avif" [attr.srcset]="srcAvif()" [attr.sizes]="sizes()" />
      <img
        [attr.srcset]="srcWebp()"
        [attr.sizes]="sizes()"
        [src]="'fotos/' + foto().base + '-' + foto().anchos[0] + '.webp'"
        [alt]="alt()"
        [style.aspect-ratio]="foto().ratio"
        [attr.fetchpriority]="prioridad() ? 'high' : 'auto'"
        [attr.loading]="prioridad() || !diferir() ? 'eager' : 'lazy'"
        decoding="async"
      />
    </picture>
  `,
  styles: `
    :host {
      display: block;
    }
    img {
      display: block;
      width: auto;
      height: 100%;
      max-width: 100%;
      margin: 0 auto;
      object-fit: contain;
      filter: drop-shadow(0 18px 24px rgb(20 40 29 / 0.35));
    }
  `,
})
export class FotoInstrumento {
  readonly instrumento = input.required<InstrumentoId>();
  readonly alt = input('');
  readonly sizes = input('30vw');
  readonly prioridad = input(false);
  /** carga diferida (lazy); se desactiva para fotos que se ven al abrir la pantalla */
  readonly diferir = input(true);

  protected readonly foto = computed(() => FOTOS[this.instrumento()]);
  protected readonly srcAvif = computed(() => srcset(this.foto(), 'avif'));
  protected readonly srcWebp = computed(() => srcset(this.foto(), 'webp'));
}
