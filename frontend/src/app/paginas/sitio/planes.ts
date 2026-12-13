import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DESTINO_CTA } from '../../contenido';
import { PLANES } from './contenido-sitio';

/**
 * /planes — una suscripción única (todo el catálogo) en tres periodos. Precios y beneficios provisionales,
 * con aviso de que no son definitivos. Sin pasarela de pago ni datos de tarjeta: el botón lleva a /registro.
 */
@Component({
  selector: 'app-planes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina" aria-labelledby="titulo-planes">
      <header class="cabecera">
        <div class="linea">
          <p class="etiqueta">Suscripción</p>
          <span class="insignia-prueba">[texto provisional]</span>
        </div>
        <h1 id="titulo-planes" class="titulo-gigante">Planes</h1>
        <p class="resumen">{{ planes.resumen }}</p>
      </header>

      <p class="aviso" role="note">
        <strong>Precios no definitivos.</strong> {{ planes.aviso }}
      </p>

      <ul class="periodos" aria-label="Periodos de pago">
        @for (p of planes.periodos; track p.id) {
          <li class="periodo superficie">
            <h2 class="nombre">{{ p.nombre }}</h2>
            <p class="precio">
              <span class="cifra">{{ p.precio }}</span>
              <span class="cada">{{ p.cada }}</span>
            </p>
            <p class="detalle texto-suave">{{ p.detalle }}</p>
          </li>
        }
      </ul>

      <div class="incluye">
        <h2 class="titulo-seccion">Todos los periodos incluyen</h2>
        <ul class="lista">
          @for (b of planes.incluye; track b) {
            <li>{{ b }}</li>
          }
        </ul>
        <a class="boton-principal" [routerLink]="destino">{{ planes.textoBoton }}</a>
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
    .aviso {
      margin: 48px 0 0;
      max-width: 68ch;
      padding: 18px 22px;
      border-left: 4px solid var(--dc-ambar);
      border-radius: 4px 16px 16px 4px;
      background: var(--tema-superficie);
      color: var(--tema-superficie-texto);
      font-size: 17px;
    }
    .periodos {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
      margin: 40px 0 0;
      padding: 0;
      list-style: none;
    }
    .periodo {
      display: grid;
      align-content: start;
      gap: 12px;
      padding: 32px;
    }
    .nombre {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
    }
    .precio {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 10px;
      margin: 0;
    }
    .cifra {
      font-weight: 900;
      font-size: clamp(44px, 5vw, 64px);
      line-height: 1;
      letter-spacing: -0.04em;
    }
    .cada {
      font-size: 17px;
      font-weight: 500;
    }
    .detalle {
      margin: 0;
      font-size: 16px;
    }
    .incluye {
      display: grid;
      justify-items: start;
      gap: 24px;
      margin-top: 72px;
    }
    .lista {
      display: grid;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
      max-width: 60ch;
    }
    .lista li {
      position: relative;
      padding-left: 30px;
    }
    /* marca de la lista: un punto en el color de la forma del tema */
    .lista li::before {
      content: '';
      position: absolute;
      left: 4px;
      top: 0.55em;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--tema-forma);
    }
    @media (max-width: 1023px) {
      .periodos {
        grid-template-columns: 1fr;
        gap: 16px;
      }
      .periodo {
        padding: 24px 28px;
      }
    }
    @media (max-width: 767px) {
      .aviso {
        margin-top: 32px;
      }
      .incluye {
        margin-top: 56px;
      }
      .boton-principal {
        width: 100%;
        justify-content: center;
        box-sizing: border-box;
      }
    }
  `,
})
export class Planes {
  protected readonly planes = PLANES;
  protected readonly destino = DESTINO_CTA;
}
