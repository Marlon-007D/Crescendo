import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DESTINO_CTA, TEXTO_CTA } from '../../contenido';
import type { Foto } from '../../temas';
import { RECURSOS } from './contenido-sitio';

/**
 * Foto real que acompaña a cada recurso: los mismos recortes que FOTOS en temas.ts (diapasón, púa y
 * metrónomo). Se copian aquí para no partir temas.ts en otro archivo de la carga inicial.
 */
const FOTO_DE: Record<string, Foto> = {
  afinador: { base: 'diapason', anchos: [160, 320], ratio: 0.2919 },
  canciones: { base: 'pua-terracota', anchos: [160, 320], ratio: 1.0953 },
  tutoriales: { base: 'metronomo', anchos: [240, 480], ratio: 0.6575 },
};

function srcset(foto: Foto, ext: 'avif' | 'webp'): string {
  return foto.anchos.map((w) => `fotos/${foto.base}-${w}.${ext} ${w}w`).join(', ');
}

/**
 * /recursos — bienvenida con tres herramientas que aún no existen (Afinador, Canciones, Tutoriales),
 * marcadas "Próximamente", y el camino a la lista de espera de siempre (TEXTO_CTA y DESTINO_CTA).
 * El afinador no está construido: la tarjeta no enlaza a nada.
 */
@Component({
  selector: 'app-recursos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina" aria-labelledby="titulo-recursos">
      <header class="cabecera">
        <div class="linea">
          <p class="etiqueta">Para practicar</p>
          <span class="insignia-prueba">[texto provisional]</span>
        </div>
        <h1 id="titulo-recursos" class="titulo-gigante">Recursos</h1>
        <p class="resumen">{{ recursos.resumen }}</p>
      </header>

      <ul class="tarjetas">
        @for (r of recursos.tarjetas; track r.id) {
          <li class="tarjeta superficie">
            <picture class="foto" [class]="'foto foto-' + r.id" aria-hidden="true">
              <source type="image/avif" [attr.srcset]="srcset(foto(r.id), 'avif')" sizes="120px" />
              <img [attr.srcset]="srcset(foto(r.id), 'webp')" sizes="120px"
                   [src]="'fotos/' + foto(r.id).base + '-' + foto(r.id).anchos[0] + '.webp'"
                   [style.aspect-ratio]="foto(r.id).ratio" alt="" loading="lazy" decoding="async" />
            </picture>
            <span class="insignia">Próximamente</span>
            <h2 class="nombre">{{ r.titulo }}</h2>
            <p class="texto texto-suave">{{ r.texto }}</p>
          </li>
        }
      </ul>

      <div class="lista-espera">
        <p class="aviso">{{ recursos.avisoLista }}</p>
        <a class="boton-principal" [routerLink]="destino">{{ textoCta }}</a>
      </div>
    </section>
  `,
  styles: `
    .cabecera {
      display: grid;
      gap: 16px;
    }
    .linea {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 16px;
    }
    .resumen {
      margin: 8px 0 0;
      max-width: 28ch;
      font-family: var(--font-serif);
      font-style: italic;
      font-size: clamp(26px, 3.2vw, 40px);
      line-height: 1.15;
      text-wrap: balance;
    }
    .tarjetas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
      margin: 56px 0 0;
      padding: 0;
      list-style: none;
    }
    .tarjeta {
      position: relative;
      display: grid;
      align-content: start;
      justify-items: start;
      gap: 12px;
      min-height: 280px;
      box-sizing: border-box;
      padding: 32px;
      overflow: hidden;
    }
    .foto {
      position: absolute;
      top: 20px;
      right: 24px;
      display: block;
      pointer-events: none;
    }
    .foto img {
      display: block;
      width: 100%;
      height: auto;
      filter: drop-shadow(0 8px 12px rgb(20 40 29 / 0.25));
    }
    .foto-afinador { width: 34px; rotate: 14deg; }
    .foto-canciones { width: 64px; rotate: -16deg; }
    .foto-tutoriales { width: 70px; rotate: 6deg; }
    .nombre {
      margin: auto 0 0;
      padding-top: 96px;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .texto {
      margin: 0;
      font-size: 16px;
      line-height: 1.5;
    }
    .lista-espera {
      display: grid;
      justify-items: start;
      gap: 20px;
      margin-top: 64px;
    }
    .aviso {
      margin: 0;
      max-width: 40ch;
      font-size: 22px;
      font-weight: 500;
      line-height: 1.35;
    }
    @media (max-width: 1023px) {
      .tarjetas {
        grid-template-columns: 1fr;
        gap: 16px;
      }
      .tarjeta {
        min-height: 0;
        padding: 28px;
      }
      .nombre {
        padding-top: 48px;
      }
    }
    @media (max-width: 767px) {
      .tarjetas {
        margin-top: 40px;
      }
      .tarjeta {
        padding: 24px;
      }
      .lista-espera {
        margin-top: 48px;
      }
      .boton-principal {
        width: 100%;
        justify-content: center;
        box-sizing: border-box;
        text-align: center;
      }
    }
  `,
})
export class Recursos {
  protected readonly recursos = RECURSOS;
  protected readonly textoCta = TEXTO_CTA;
  protected readonly destino = DESTINO_CTA;
  protected readonly srcset = srcset;
  protected foto(id: string): Foto {
    return FOTO_DE[id];
  }
}
