import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BarraSobre } from '../barra/variante-barra';
import { PARA_QUIEN } from '../contenido';
import { Aparece } from './aparece';
import { Provisional } from './provisional';

/** ★ Para quién es (plan 6.5): bloque crema-suave, texto tinta, barra oscura. Tres filas tipográficas. */
@Component({
  selector: 'app-para-quien',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarraSobre, Aparece, Provisional],
  template: `
    <section id="para-quien-es" class="seccion-inicio" appBarra="oscura" aria-labelledby="para-quien-titulo">
      <div class="contenedor">
        <div class="cabeza-seccion">
          <h2 id="para-quien-titulo" class="etiqueta">Para quién es</h2>
          <app-provisional />
        </div>
        <ul class="filas">
          @for (b of bloques; track b.titulo; let i = $index) {
            <li class="fila" appAparece [style.--retraso]="i * 0.06 + 's'">
              <h3>{{ b.titulo }}</h3>
              <p>{{ b.texto }}</p>
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: `
    .seccion-inicio {
      background: var(--dc-crema-suave);
      color: var(--dc-tinta);
    }
    .etiqueta {
      font-weight: 700;
    }
    .filas {
      margin: clamp(16px, 2vw, 32px) 0 0;
      padding: 0;
      list-style: none;
      border-bottom: 2px solid var(--dc-tinta);
    }
    .fila {
      display: grid;
      grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr);
      align-items: end;
      gap: 32px;
      padding: clamp(24px, 2.6vw, 40px) 0;
      border-top: 2px solid var(--dc-tinta);
    }
    h3 {
      margin: 0;
      font-weight: 900;
      font-size: clamp(44px, 6.2vw, 100px);
      line-height: 0.92;
      letter-spacing: -0.045em;
    }
    p {
      margin: 0;
      padding-bottom: 0.35em;
      font-size: clamp(19px, 1.6vw, 24px);
      line-height: 1.4;
      max-width: 32ch;
      text-wrap: pretty;
    }
    @media (max-width: 1023px) {
      .fila {
        grid-template-columns: minmax(0, 1fr);
        gap: 12px;
      }
      p {
        padding-bottom: 0;
      }
    }
  `,
})
export class ParaQuien {
  protected readonly bloques = PARA_QUIEN;
}
