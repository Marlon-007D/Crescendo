import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BarraSobre } from '../barra/variante-barra';
import { Sesion } from '../sesion/sesion';
import { QUIENES_SOMOS } from '../contenido';
import { Aparece } from './aparece';
import { Provisional } from './provisional';

/**
 * ★ Quiénes somos (plan 6.5): bloque bosque, texto crema, barra clara. Solo texto, sin nombres ni fotos;
 * el botón lleva a /profesores.
 */
@Component({
  selector: 'app-quienes-somos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BarraSobre, Aparece, Provisional],
  template: `
    <section id="quienes-somos" class="seccion-inicio" appBarra="clara" aria-labelledby="quienes-titulo">
      <div class="contenedor">
        <div class="cabeza-seccion">
          <h2 id="quienes-titulo" class="etiqueta">Quiénes somos</h2>
          <app-provisional />
        </div>
        <p class="texto" appAparece>{{ texto }}</p>
        <a class="boton-claro" routerLink="/profesores" [state]="estado()" appAparece [style.--retraso]="'0.08s'">
          Conoce a los profesores
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" /></svg>
        </a>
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
    /* Botón crema sobre bosque (tinta sobre crema: 15:1); el ámbar se reserva a la lista de espera */
    .boton-claro {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      min-height: 56px;
      margin-top: clamp(32px, 3.4vw, 48px);
      padding: 0 26px;
      border-radius: 999px;
      background: var(--dc-crema);
      color: var(--dc-tinta);
      font-size: 18px;
      font-weight: 600;
      text-decoration: none;
      transition: transform 0.2s;
    }
    .boton-claro svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    @media (hover: hover) {
      .boton-claro:hover {
        transform: translateY(-2px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .boton-claro { transition: none; }
      .boton-claro:hover { transform: none; }
    }
  `,
})
export class QuienesSomos {
  protected readonly texto = QUIENES_SOMOS;
  private readonly sesion = inject(Sesion);
  /** Viendo el sitio público con sesión, el enlace no lleva al módulo del rol (guarda "portada"). */
  protected readonly estado = computed(() => (this.sesion.estado() === 'con-sesion' ? { publico: true } : undefined));
}
