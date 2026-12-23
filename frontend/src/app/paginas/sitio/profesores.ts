import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NOMBRE_INSTRUMENTO, PROFESORES, PROFESORES_PROVISIONALES, inicial } from '../../datos/profesores';
import { disponible } from '../../lanzamiento';

/**
 * /profesores — una tarjeta por profesor (foto o inicial, nombre, instrumento y dos líneas), leídas de
 * datos/profesores.ts. Mientras esos datos sean provisionales la página lo indica con "Datos de prueba".
 * Solo se muestran los de instrumentos disponibles (lanzamiento.ts); los demás siguen en la lista.
 */
@Component({
  selector: 'app-profesores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pagina" aria-labelledby="titulo-profesores">
      <header class="cabecera">
        <div class="linea">
          <p class="etiqueta">Quiénes enseñan</p>
          @if (provisionales) {
            <span class="insignia-prueba">Datos de prueba</span>
          }
        </div>
        <h1 id="titulo-profesores" class="titulo-gigante">Profesores</h1>
      </header>

      <ul class="tarjetas">
        @for (p of profesores; track p.id) {
          <li class="tarjeta superficie">
            @if (p.foto) {
              <img class="retrato" [src]="p.foto" alt="" width="96" height="96" loading="lazy" decoding="async" />
            } @else {
              <span class="retrato inicial" aria-hidden="true">{{ inicial(p.nombre) }}</span>
            }
            <div class="texto">
              <h2 class="nombre">{{ p.nombre }}</h2>
              <p class="instrumento">{{ nombreInstrumento[p.instrumento] }}</p>
              <p class="descripcion texto-suave">{{ p.descripcion }}</p>
            </div>
          </li>
        }
      </ul>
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
    .tarjetas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
      margin: 56px 0 0;
      padding: 0;
      list-style: none;
    }
    .tarjeta {
      display: grid;
      align-content: start;
      gap: 20px;
      padding: 32px;
    }
    .retrato {
      display: grid;
      place-items: center;
      width: 96px;
      height: 96px;
      border-radius: 50%;
      object-fit: cover;
    }
    /* sin foto: la inicial en Newsreader cursiva sobre ámbar (tinta sobre ámbar: 5,9:1) */
    .inicial {
      background: var(--dc-ambar);
      color: var(--dc-tinta);
      font-family: var(--font-serif);
      font-style: italic;
      font-size: 56px;
      line-height: 1;
    }
    .texto {
      display: grid;
      gap: 4px;
    }
    .nombre {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
      line-height: 1.25;
    }
    .instrumento {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }
    .descripcion {
      margin: 8px 0 0;
      font-size: 16px;
      line-height: 1.5;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      overflow: hidden;
    }
    @media (max-width: 1023px) {
      .tarjetas {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 767px) {
      .tarjetas {
        grid-template-columns: 1fr;
        gap: 16px;
        margin-top: 40px;
      }
      .tarjeta {
        grid-template-columns: 72px 1fr;
        align-items: start;
        gap: 16px;
        padding: 24px;
      }
      .retrato {
        width: 72px;
        height: 72px;
      }
      .inicial {
        font-size: 42px;
      }
    }
  `,
})
export class ProfesoresPagina {
  protected readonly profesores = PROFESORES.filter((p) => disponible(p.instrumento));
  protected readonly provisionales = PROFESORES_PROVISIONALES;
  protected readonly nombreInstrumento = NOMBRE_INSTRUMENTO;
  protected readonly inicial = inicial;
}
