import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BarraSobre } from '../barra/variante-barra';
import { COMO_FUNCIONA } from '../contenido';
import { FOTOS, Foto, srcset } from '../temas';
import { Aparece } from './aparece';
import { Provisional } from './provisional';

/** Foto real que acompaña a cada paso (la cejilla es el "capo" de *da capo*). */
const FOTOS_PASO: readonly (Foto | null)[] = [null, FOTOS.diapason, FOTOS.metronomo, FOTOS.cejilla];

/** ★ Cómo funciona (plan 6.5): bloque ámbar, texto tinta, barra clara. */
@Component({
  selector: 'app-como-funciona',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarraSobre, Aparece, Provisional],
  template: `
    <section id="como-funciona" class="seccion-inicio" appBarra="clara" aria-labelledby="como-funciona-titulo">
      <div class="contenedor">
        <div class="cabeza-seccion">
          <p class="etiqueta">Cómo funciona</p>
          <app-provisional />
        </div>
        <h2 id="como-funciona-titulo" class="titular-inicio" appAparece>
          {{ titular[0] }}<em>{{ titular[1] }}</em>
        </h2>
        <ol class="pasos">
          @for (p of pasos; track p.titulo; let i = $index) {
            <li class="paso" appAparece [style.--retraso]="i * 0.08 + 's'">
              <span class="numero" aria-hidden="true">0{{ i + 1 }}</span>
              <span class="foto" aria-hidden="true">
                @if (fotos[i]; as f) {
                  <picture>
                    <source type="image/avif" [attr.srcset]="srcset(f, 'avif')" sizes="96px" />
                    <img [attr.srcset]="srcset(f, 'webp')" sizes="96px"
                         [src]="'fotos/' + f.base + '-' + f.anchos[0] + '.webp'"
                         [style.aspect-ratio]="f.ratio" alt="" loading="lazy" decoding="async" />
                  </picture>
                } @else {
                  @for (m of minis; track m) {
                    <picture>
                      <source type="image/avif" [attr.srcset]="'fotos/' + m + '-mini.avif'" />
                      <img [src]="'fotos/' + m + '-mini.webp'" alt="" loading="lazy" decoding="async" />
                    </picture>
                  }
                }
              </span>
              <h3>{{ p.titulo }}</h3>
              <p>{{ p.texto }}</p>
            </li>
          }
        </ol>
      </div>
    </section>
  `,
  styles: `
    .seccion-inicio {
      background: var(--dc-ambar);
      color: var(--dc-tinta);
    }
    .titular-inicio {
      max-width: 13ch;
    }
    .pasos {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 32px;
      margin: clamp(56px, 6.5vw, 104px) 0 0;
      padding: 0;
      list-style: none;
      counter-reset: none;
    }
    .paso {
      display: grid;
      grid-template-rows: auto 112px auto 1fr;
      padding-top: 20px;
      border-top: 2px solid var(--dc-tinta);
    }
    .numero {
      font-weight: 800;
      font-size: 16px;
      letter-spacing: 0.06em;
      font-variant-numeric: tabular-nums;
    }
    .foto {
      display: flex;
      align-items: flex-end;
      gap: 6px;
      height: 96px;
      margin: 8px 0 0;
    }
    .foto img {
      display: block;
      height: 96px;
      width: auto;
      object-fit: contain;
      filter: drop-shadow(0 8px 10px rgb(20 40 29 / 0.28));
    }
    .foto picture + picture img {
      height: 72px;
    }
    h3 {
      margin: 8px 0 8px;
      font-weight: 800;
      font-size: clamp(24px, 2vw, 30px);
      line-height: 1.08;
      letter-spacing: -0.025em;
      text-wrap: balance;
    }
    p {
      margin: 0;
    }
    .etiqueta {
      font-weight: 700;
    }
    @media (max-width: 1023px) {
      .pasos {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 48px 32px;
      }
    }
    @media (max-width: 767px) {
      .pasos {
        grid-template-columns: minmax(0, 1fr);
        gap: 36px;
      }
      .paso {
        grid-template-columns: 1fr auto;
        grid-template-rows: auto auto auto;
        column-gap: 16px;
      }
      .numero {
        grid-column: 1;
      }
      .foto {
        grid-column: 2;
        grid-row: 1 / span 3;
        align-self: center;
        height: 80px;
        margin: 0;
      }
      .foto img {
        height: 80px;
      }
      .foto picture + picture img {
        height: 60px;
      }
      h3,
      p {
        grid-column: 1;
      }
    }
  `,
})
export class ComoFunciona {
  protected readonly titular = COMO_FUNCIONA.titular;
  protected readonly pasos = COMO_FUNCIONA.pasos;
  protected readonly fotos = FOTOS_PASO;
  protected readonly minis = ['guitarra', 'violin', 'piano'];
  protected readonly srcset = srcset;
}
