import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { cargaPorParametro, duracion, pendiente } from '../../datos/carga';
import { CatalogoRepositorio } from '../../datos/catalogo.repositorio';
import { ENLACES } from '../../datos/enlaces';
import { Curso } from '../../datos/modelos';
import { NOMBRE_INSTRUMENTO } from '../../datos/profesores';
import { INSTRUMENTOS_DISPONIBLES, disponible } from '../../lanzamiento';
import { Sesion } from '../../sesion/sesion';
import { TemaService } from '../../tema.service';
import { InstrumentoId, esInstrumento } from '../../temas';
import { EstadoCarga } from '../estado-carga';
import { FotoInstrumento } from '../foto-instrumento';

/**
 * /instrumentos/:slug — cursos del instrumento con sus clases. Entrar aquí elige ese tema.
 * Un instrumento que existe pero no está disponible (lanzamiento.ts) muestra "Próximamente", sin pedir ni
 * enlazar sus cursos.
 */
@Component({
  selector: 'app-instrumento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FotoInstrumento, EstadoCarga],
  template: `
    <section class="pagina">
      <nav class="migas" aria-label="Ruta">
        <ol>
          <li><a [routerLink]="enlaces.catalogo">{{ enlaces.modo === 'estudiante' ? 'Explorar' : 'Instrumentos' }}</a></li>
          @if (datos(); as d) {
            <li><span aria-current="page">{{ d.nombre }}</span></li>
          } @else if (cerrado(); as nombre) {
            <li><span aria-current="page">{{ nombre }}</span></li>
          }
        </ol>
      </nav>

      @if (cerrado(); as nombre) {
        <header class="cabecera">
          <div class="texto">
            <span class="insignia">Próximamente</span>
            <h1 class="titulo-gigante">{{ nombre }}</h1>
            <p class="resumen">Todavía no hay cursos de {{ nombre.toLocaleLowerCase('es') }} abiertos. Empezamos con el piano.</p>
            @if (primerDisponible; as p) {
              <a class="boton-principal" [routerLink]="enlaces.instrumento(p)">Ver los cursos de {{ nombreDe(p) }}</a>
            }
          </div>
          <app-foto-instrumento class="foto apagada" [class]="'foto apagada foto-' + slug()" [instrumento]="instrumentoCerrado()!"
                                [alt]="''" sizes="(max-width: 1023px) 70vw, 34vw" [prioridad]="true" />
        </header>
      } @else if (pendiente(); as e) {
        <app-estado-carga [estado]="e" que="este instrumento" forma="instrumento" [esTitulo]="true" (reintentar)="carga.reintentar()" />
      } @else if (carga().estado === 'no-existe') {
        <h1 class="titulo-seccion espacio">No encontramos ese instrumento</h1>
        <p><a class="boton-principal" [routerLink]="enlaces.catalogo">Ver todos los instrumentos</a></p>
      }

      @if (datos(); as d) {
        <header class="cabecera">
          <div class="texto">
            <span class="insignia-prueba">Datos de prueba</span>
            <h1 class="titulo-gigante">{{ d.nombre }}</h1>
            <p class="resumen">{{ d.resumen }}</p>
            <p class="cifras">{{ d.cursos.length }} cursos · {{ totalClases() }} clases · {{ duracion(totalMin()) }}</p>
          </div>
          <app-foto-instrumento class="foto" [class]="'foto foto-' + d.slug" [instrumento]="d.slug"
                                [alt]="''" sizes="(max-width: 1023px) 70vw, 34vw" [prioridad]="true" />
        </header>

        <h2 class="titulo-seccion">Cursos</h2>
        <div class="cursos">
          @for (c of d.cursos; track c.id; let n = $index) {
            <article class="curso superficie" [attr.aria-labelledby]="'curso-' + c.id">
              <div class="curso-cabecera">
                <p class="etiqueta texto-suave">Curso {{ n + 1 }}</p>
                <span class="insignia">{{ c.nivel }}</span>
              </div>
              <h3 [id]="'curso-' + c.id" class="curso-titulo">{{ c.titulo }}</h3>
              <p class="texto-suave">{{ c.descripcion }}</p>
              <p class="curso-datos">{{ c.clases.length }} clases · {{ duracion(minutos(c)) }}</p>
              @if (enlaces.plan; as plan) {
                <a class="ver-plan" [routerLink]="plan(c.id)">Ver el plan de estudio<span class="sr-only"> de {{ c.titulo }}</span></a>
              }
              <ol class="clases">
                @for (k of c.clases; track k.id; let i = $index) {
                  <li>
                    <a class="clase" [routerLink]="enlaces.clase(k.id)">
                      <span class="num" aria-hidden="true">{{ i + 1 }}</span>
                      <span class="clase-titulo">{{ k.titulo }}</span>
                      <span class="clase-meta texto-suave">
                        {{ k.nivel }}{{ k.duracionMin ? ' · ' + k.duracionMin + ' min' : '' }}
                        @if (!conSesion()) {
                          <span class="acceso">{{ i === 0 ? '· Abierta' : '· Con cuenta' }}</span>
                        }
                      </span>
                    </a>
                  </li>
                }
              </ol>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .espacio {
      margin: 48px 0 24px;
    }
    .cabecera {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      align-items: end;
      gap: 40px;
      margin: 40px 0 72px;
      min-height: 440px;
    }
    .texto {
      display: grid;
      justify-items: start;
      gap: 20px;
    }
    .resumen,
    .cifras {
      margin: 0;
      font-size: 20px;
    }
    .cifras {
      font-weight: 600;
    }
    .foto {
      align-self: end;
      height: 440px;
    }
    .foto-violin {
      height: 330px;
    }
    .apagada {
      filter: saturate(0.45);
      opacity: 0.85;
    }
    .cursos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 32px;
      margin-top: 28px;
    }
    .curso {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 36px;
    }
    .curso p {
      margin: 0;
    }
    .curso-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .curso-titulo {
      margin: 0;
      font-weight: 800;
      font-size: 32px;
      line-height: 1.1;
      letter-spacing: -0.025em;
    }
    .curso-datos {
      font-weight: 600;
    }
    .ver-plan {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      min-height: 44px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    .clases {
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
      border-top: 1px solid var(--tema-linea);
    }
    .clase {
      display: grid;
      grid-template-columns: 48px 1fr auto;
      align-items: center;
      gap: 16px;
      padding: 16px 8px;
      border-bottom: 1px solid var(--tema-linea);
      color: inherit;
      text-decoration: none;
      border-radius: 12px;
      transition: background-color 0.2s;
    }
    @media (hover: hover) {
      .clase:hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
    }
    .clase:active {
      background: color-mix(in srgb, currentColor 12%, transparent);
    }
    .num {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: var(--dc-ambar);
      color: var(--dc-tinta);
      font-weight: 700;
    }
    .clase-titulo {
      font-weight: 600;
    }
    .clase-meta {
      font-size: 15px;
      white-space: nowrap;
    }

    @media (max-width: 1023px) {
      .cabecera {
        grid-template-columns: 1fr;
        min-height: 0;
        gap: 24px;
        margin: 28px 0 56px;
      }
      .foto {
        order: -1;
        justify-self: center;
        height: 320px;
      }
      .foto-violin {
        height: 240px;
      }
      .cursos {
        grid-template-columns: minmax(0, 1fr);
        gap: 24px;
      }
    }
    @media (max-width: 767px) {
      .foto {
        height: 240px;
      }
      .foto-violin {
        height: 170px;
      }
      .resumen,
      .cifras {
        font-size: 18px;
      }
      .curso {
        padding: 24px 20px;
      }
      .curso-titulo {
        font-size: 26px;
      }
      /* número a la izquierda; título y datos uno debajo del otro */
      .clase {
        grid-template-columns: 40px 1fr;
        gap: 4px 14px;
        padding: 14px 4px;
      }
      .num {
        grid-row: span 2;
        width: 36px;
        height: 36px;
      }
      .clase-meta {
        grid-column: 2;
        font-size: 14px;
      }
    }
  `,
})
export class InstrumentoPagina {
  readonly slug = input.required<string>();

  private readonly repo = inject(CatalogoRepositorio);
  protected readonly enlaces = inject(ENLACES);
  private readonly sesion = inject(Sesion);
  /** Sin sesión se avisa de qué clases son abiertas (la primera de cada curso) y cuáles piden cuenta. */
  protected readonly conSesion = computed(() => this.sesion.estado() === 'con-sesion');
  private readonly tema = inject(TemaService);
  private readonly titulo = inject(Title);
  protected readonly duracion = duracion;

  /** Instrumento conocido pero todavía no disponible: no se piden sus cursos. */
  protected readonly instrumentoCerrado = computed(() => {
    const s = this.slug();
    return esInstrumento(s) && !disponible(s) ? s : null;
  });
  protected readonly cerrado = computed(() => {
    const s = this.instrumentoCerrado();
    return s ? NOMBRE_INSTRUMENTO[s] : null;
  });
  protected readonly primerDisponible = INSTRUMENTOS_DISPONIBLES[0] ?? null;
  protected nombreDe(s: InstrumentoId): string {
    return NOMBRE_INSTRUMENTO[s].toLocaleLowerCase('es');
  }

  protected readonly carga = cargaPorParametro(this.slug, (s) =>
    esInstrumento(s) && !disponible(s) ? of(null) : this.repo.instrumento(s),
  );
  protected readonly pendiente = computed(() => pendiente(this.carga()));
  protected readonly datos = computed(() => {
    const c = this.carga();
    return c.estado === 'listo' ? c.datos : null;
  });
  protected readonly totalClases = computed(() => this.datos()?.cursos.reduce((n, c) => n + c.clases.length, 0) ?? 0);
  protected readonly totalMin = computed(() => this.datos()?.cursos.reduce((n, c) => n + this.minutos(c), 0) ?? 0);

  constructor() {
    effect(() => {
      const cerrado = this.instrumentoCerrado();
      if (cerrado) {
        this.titulo.setTitle(`${NOMBRE_INSTRUMENTO[cerrado]} (próximamente) · Da Capo`);
        this.tema.elegir(cerrado);
        return;
      }
      const c = this.carga();
      if (c.estado === 'listo') {
        this.titulo.setTitle(`${c.datos.nombre} · Da Capo`);
        if (esInstrumento(c.datos.slug)) this.tema.elegir(c.datos.slug);
      } else if (c.estado === 'no-existe') {
        this.titulo.setTitle('Instrumento no encontrado · Da Capo');
      }
    });
  }

  protected minutos(c: Curso): number {
    return c.clases.reduce((m, k) => m + (k.duracionMin ?? 0), 0);
  }
}
