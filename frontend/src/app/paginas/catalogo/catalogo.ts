import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { aCarga, duracion } from '../../datos/carga';
import { CatalogoRepositorio } from '../../datos/catalogo.repositorio';
import { Carga, InstrumentoResumen } from '../../datos/modelos';
import { TemaService } from '../../tema.service';
import { FotoInstrumento } from '../foto-instrumento';

/** /instrumentos — catálogo: una tarjeta por instrumento con la foto saliéndose del borde. */
@Component({
  selector: 'app-catalogo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FotoInstrumento],
  template: `
    <section class="pagina" aria-labelledby="titulo-catalogo">
      <header class="cabecera">
        <div class="linea">
          <p class="etiqueta">Catálogo</p>
          <span class="insignia-prueba">Datos de prueba</span>
        </div>
        <h1 id="titulo-catalogo" class="titulo-gigante">Instrumentos</h1>
      </header>

      @switch (carga().estado) {
        @case ('cargando') {
          <p class="aviso-estado" role="status">Cargando instrumentos…</p>
        }
        @case ('listo') {
          <ul class="tarjetas">
            @for (i of lista(); track i.slug; let primera = $first) {
              <li>
                <a class="tarjeta superficie" [routerLink]="['/instrumentos', i.slug]"
                   [class.elegido]="i.slug === tema.instrumento()">
                  <app-foto-instrumento class="foto" [class]="'foto foto-' + i.slug"
                                        [instrumento]="i.slug" [prioridad]="primera" [diferir]="false"
                                        sizes="(max-width: 1023px) 60vw, 22vw" />
                  <h2 class="nombre">{{ i.nombre }}</h2>
                  <p class="resumen texto-suave">{{ i.resumen }}</p>
                  <p class="datos">{{ i.cursos }} cursos · {{ i.clases }} clases · {{ duracion(i.minutos) }}</p>
                  <span class="ir" aria-hidden="true">Ver cursos <span class="flecha">→</span></span>
                </a>
              </li>
            }
          </ul>
        }
        @default {
          <p class="aviso-estado" role="alert">No se pudo cargar el catálogo. Prueba a recargar la página.</p>
        }
      }
    </section>
  `,
  styles: `
    .cabecera {
      display: grid;
      gap: 16px;
    }
    .linea {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .tarjetas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 32px;
      margin: 0;
      padding: 200px 0 0;
      list-style: none;
    }
    .tarjeta {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 10px;
      height: 100%;
      box-sizing: border-box;
      padding: 150px 36px 36px;
      text-decoration: none;
      transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    @media (hover: hover) {
      .tarjeta:hover {
        transform: translateY(-6px);
      }
      .tarjeta:hover .foto {
        transform: translateY(-10px) rotate(-2deg);
      }
      .tarjeta:hover .flecha {
        transform: translateX(4px);
      }
    }
    .tarjeta:active {
      transform: scale(0.98);
    }
    .tarjeta.elegido {
      box-shadow: 0 0 0 3px var(--dc-ambar);
    }
    .foto {
      position: absolute;
      left: 50%;
      translate: -50% 0;
      transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .foto-guitarra {
      top: -190px;
      height: 330px;
    }
    .foto-violin {
      top: -110px;
      height: 230px;
      width: 88%;
    }
    .foto-piano {
      top: -150px;
      height: 280px;
    }
    .nombre {
      margin: 0;
      font-weight: 900;
      font-size: 56px;
      line-height: 1;
      letter-spacing: -0.04em;
    }
    .resumen,
    .datos {
      margin: 0;
    }
    .datos {
      font-weight: 500;
    }
    .ir {
      margin-top: auto;
      padding-top: 20px;
      font-weight: 600;
    }
    .flecha {
      display: inline-block;
      transition: transform 0.2s;
    }

    /* Tableta y celular: una columna; cada tarjeta deja sitio arriba a su foto */
    @media (max-width: 1023px) {
      .tarjetas {
        grid-template-columns: minmax(0, 560px);
        justify-content: center;
        gap: 150px;
        padding-top: 170px;
      }
      .tarjeta {
        padding: 128px 28px 28px;
      }
      .foto-guitarra {
        top: -170px;
        height: 290px;
      }
      .foto-violin {
        top: -100px;
        height: 210px;
        width: 86%;
      }
      .foto-piano {
        top: -130px;
        height: 240px;
      }
      .nombre {
        font-size: 48px;
      }
    }
    @media (max-width: 767px) {
      .tarjetas {
        gap: 130px;
        padding-top: 172px;
      }
      .tarjeta {
        padding: 110px 24px 24px;
      }
      .foto-guitarra {
        top: -150px;
        height: 250px;
      }
      .foto-violin {
        top: -84px;
        height: 180px;
        width: 92%;
      }
      .foto-piano {
        top: -112px;
        height: 205px;
      }
      .nombre {
        font-size: 42px;
      }
    }
  `,
})
export class Catalogo {
  protected readonly tema = inject(TemaService);
  protected readonly duracion = duracion;
  protected readonly carga = toSignal(aCarga(inject(CatalogoRepositorio).instrumentos()), {
    initialValue: { estado: 'cargando' } as Carga<InstrumentoResumen[]>,
  });

  protected lista(): InstrumentoResumen[] {
    const c = this.carga();
    return c.estado === 'listo' ? c.datos : [];
  }
}
