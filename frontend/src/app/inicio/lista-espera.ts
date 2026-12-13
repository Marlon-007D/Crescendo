import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BarraSobre } from '../barra/variante-barra';
import { DESTINO_CTA, FRASE_LISTA, TEXTO_CTA } from '../contenido';
import { FOTOS, Foto, srcset } from '../temas';
import { Aparece } from './aparece';
import { Provisional } from './provisional';

interface Suelto {
  foto: Foto;
  clase: string;
  sizes: string;
}

/** Accesorios reales sueltos a los lados (la púa verde por fin se ve: sobre crema contrasta). */
const SUELTOS: readonly Suelto[] = [
  { foto: FOTOS.puaVerde, clase: 's1', sizes: '(max-width: 767px) 64px, 7vw' },
  { foto: FOTOS.colofonia, clase: 's2', sizes: '(max-width: 767px) 96px, 11vw' },
  { foto: FOTOS.puaTerracota, clase: 's3', sizes: '(max-width: 767px) 56px, 6vw' },
];

/**
 * Lista de espera (plan 6.6): bloque crema, texto tinta, barra oscura.
 * Mientras no exista el backend, el botón lleva a /registro (pregunta 7) y no se guarda ningún correo.
 */
@Component({
  selector: 'app-lista-espera',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BarraSobre, Aparece, Provisional],
  template: `
    <section id="lista-de-espera" class="seccion-inicio" appBarra="oscura" aria-labelledby="lista-titulo">
      @for (s of sueltos; track s.clase) {
        <picture class="suelto" [class]="s.clase" aria-hidden="true">
          <source type="image/avif" [attr.srcset]="srcset(s.foto, 'avif')" [attr.sizes]="s.sizes" />
          <img [attr.srcset]="srcset(s.foto, 'webp')" [attr.sizes]="s.sizes"
               [src]="'fotos/' + s.foto.base + '-' + s.foto.anchos[0] + '.webp'"
               [style.aspect-ratio]="s.foto.ratio" alt="" loading="lazy" decoding="async" />
        </picture>
      }
      <div class="contenedor">
        <div class="cabeza-seccion">
          <p class="etiqueta">Lista de espera</p>
          <app-provisional />
        </div>
        <h2 id="lista-titulo" class="titular-inicio" appAparece>{{ frase }}</h2>
        <a class="boton-principal" [routerLink]="destino" appAparece [style.--retraso]="'0.08s'">
          {{ textoCta }}
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" /></svg>
        </a>
      </div>
    </section>
  `,
  styles: `
    .seccion-inicio {
      overflow: hidden;
      background: var(--dc-crema);
      color: var(--dc-tinta);
      text-align: center;
    }
    .contenedor {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .cabeza-seccion {
      justify-content: center;
    }
    .etiqueta {
      font-weight: 700;
    }
    .titular-inicio {
      max-width: 14ch;
      margin: 0 auto;
    }
    .boton-principal {
      margin-top: clamp(32px, 3.4vw, 48px);
      font-size: 18px;
    }
    .boton-principal svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .suelto {
      position: absolute;
      display: block;
      pointer-events: none;
    }
    .suelto img {
      display: block;
      width: 100%;
      height: auto;
      filter: drop-shadow(0 10px 14px rgb(20 40 29 / 0.22));
    }
    .s1 { top: 14%; left: 7%; width: 7vw; rotate: -18deg; }
    .s2 { bottom: 12%; right: 6%; width: 11vw; rotate: 8deg; }
    .s3 { top: 18%; right: 14%; width: 5vw; rotate: 24deg; }
    @media (max-width: 1023px) {
      .s1 { top: 6%; left: 5%; width: 9vw; }
      .s2 { bottom: 5%; right: 4%; width: 15vw; }
      .s3 { top: 7%; right: 8%; width: 7vw; }
    }
    @media (max-width: 767px) {
      .s1 { top: 22px; left: 16px; width: 48px; }
      .s2 { bottom: 20px; right: 14px; width: 72px; }
      .s3 { display: none; }
    }
  `,
})
export class ListaEspera {
  protected readonly frase = FRASE_LISTA;
  protected readonly textoCta = TEXTO_CTA;
  protected readonly destino = DESTINO_CTA;
  protected readonly sueltos = SUELTOS;
  protected readonly srcset = srcset;
}
