import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BarraSobre } from '../barra/variante-barra';
import { QUIENES_SOMOS } from '../contenido';
import { Aparece } from './aparece';
import { Provisional } from './provisional';

/** ★ Quiénes somos (plan 6.5): bloque bosque, texto crema, barra clara. Solo texto, sin nombres ni fotos. */
@Component({
  selector: 'app-quienes-somos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarraSobre, Aparece, Provisional],
  template: `
    <section id="quienes-somos" class="seccion-inicio" appBarra="clara" aria-labelledby="quienes-titulo">
      <div class="contenedor">
        <div class="cabeza-seccion">
          <h2 id="quienes-titulo" class="etiqueta">Quiénes somos</h2>
          <app-provisional />
        </div>
        <p class="texto" appAparece>{{ texto }}</p>
      </div>
    </section>
  `,
  styles: `
    .seccion-inicio {
      background: var(--dc-bosque);
      color: var(--dc-crema);
    }
    .etiqueta {
      font-weight: 700;
      color: var(--dc-crema);
    }
    .texto {
      margin: clamp(8px, 1.6vw, 24px) 0 0;
      max-width: 18ch;
      font-family: var(--font-serif);
      font-style: italic;
      font-size: clamp(40px, 6.4vw, 104px);
      line-height: 1.02;
      letter-spacing: -0.02em;
      text-wrap: balance;
    }
  `,
})
export class QuienesSomos {
  protected readonly texto = QUIENES_SOMOS;
}
