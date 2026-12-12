import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AprendizajeApi, MiAprendizajeDatos } from '../../datos/aprendizaje-api';
import { Sesion } from '../../sesion/sesion';
import { leerProblema } from '../cuenta/formulario';

/**
 * /mi-aprendizaje: la pantalla de inicio del ESTUDIANTE (guarda soloEstudiante). El botón grande lleva a la
 * próxima clase del curso que estaba siguiendo; debajo, cada curso iniciado con su avance. Sin progreso,
 * una invitación a elegir instrumento.
 */
@Component({
  selector: 'app-mi-aprendizaje',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina mi">
      <p class="etiqueta">Tu espacio</p>
      <h1 class="titulo-gigante">Mi aprendizaje</h1>
      @if (nombre(); as n) {
        <p class="saludo">Hola, {{ n }}.</p>
      }

      @if (cargando() && !datos()) {
        <div class="esqueleto superficie" aria-hidden="true"></div>
        <p class="sr-only" role="status">Cargando tu progreso…</p>
      } @else if (error(); as e) {
        <div class="aviso" role="alert">
          <span>{{ e }}</span>
        </div>
        <button type="button" class="boton-borde" (click)="cargar()">Reintentar</button>
      } @else if (datos(); as d) {
        @if (d.continuar; as c) {
          <a class="continuar" [routerLink]="['/clases', c.claseId]">
            <span class="continuar-texto">
              <span class="etiqueta">Continuar donde lo dejaste</span>
              <span class="continuar-clase">{{ c.titulo }}</span>
              <span class="continuar-curso">{{ c.cursoTitulo }} · {{ c.instrumento.nombre }}</span>
            </span>
            <span class="flecha" aria-hidden="true">→</span>
          </a>
        }

        @if (d.cursos.length === 0) {
          <div class="vacio superficie">
            <h2 class="vacio-titulo">Aún no has empezado ningún curso</h2>
            <p>Elige un instrumento, abre su primera clase y márcala como vista cuando la termines: aquí verás tu avance.</p>
            <a class="boton-principal" routerLink="/instrumentos">Elegir instrumento</a>
          </div>
        } @else {
          <h2 class="titulo-seccion">Tus cursos</h2>
          <ul class="cursos">
            @for (c of d.cursos; track c.id) {
              <li class="curso superficie">
                <div class="curso-cabecera">
                  <span class="etiqueta texto-suave">{{ c.instrumento.nombre }}</span>
                  <span class="insignia">{{ c.nivel }}</span>
                </div>
                <h3 class="curso-titulo">{{ c.titulo }}</h3>
                <div class="avance">
                  <div class="barra" role="progressbar" [attr.aria-valuenow]="c.porcentaje" aria-valuemin="0"
                       aria-valuemax="100" [attr.aria-label]="'Avance en ' + c.titulo"
                       [attr.aria-valuetext]="c.vistas + ' de ' + c.totalClases + ' clases vistas (' + c.porcentaje + ' %)'">
                    <span class="relleno" [style.width.%]="c.porcentaje"></span>
                  </div>
                  <p class="cifras"><strong>{{ c.porcentaje }} %</strong> · {{ c.vistas }} de {{ c.totalClases }} clases</p>
                </div>
                <p class="texto-suave ultima">Última vista: {{ c.ultimaVista.titulo }}</p>
                @if (c.proxima; as p) {
                  <a class="siguiente" [routerLink]="['/clases', p.id]">
                    <span class="sr-only">Siguiente clase de {{ c.titulo }}: </span>{{ p.titulo }}
                    <span aria-hidden="true">→</span>
                  </a>
                } @else {
                  <p class="completo"><span aria-hidden="true">✓</span> Curso completado</p>
                }
              </li>
            }
          </ul>
          <p class="mas"><a routerLink="/instrumentos">Ver más instrumentos y cursos</a></p>
        }
      }
    </section>
  `,
  styles: `
    .mi {
      display: grid;
      gap: 24px;
      min-height: 70vh;
      align-content: start;
    }
    .saludo {
      margin: -8px 0 8px;
      font-size: 24px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .esqueleto {
      height: 160px;
      opacity: 0.5;
    }
    .aviso {
      max-width: 640px;
      padding: 16px 18px;
      border: 2px solid currentColor;
      border-radius: 16px;
      font-weight: 600;
    }
    .boton-borde {
      justify-self: start;
      min-height: 56px;
      padding: 0 26px;
      border: 2px solid currentColor;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .continuar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      max-width: 880px;
      min-height: 120px;
      padding: 24px 36px;
      border-radius: 32px;
      background: var(--dc-ambar);
      color: var(--dc-tinta);
      text-decoration: none;
      transition: transform 0.2s;
    }
    .continuar:focus-visible {
      outline: 3px solid currentColor;
      outline-offset: 4px;
    }
    @media (hover: hover) {
      .continuar:hover {
        transform: translateY(-2px);
      }
    }
    .continuar-texto {
      display: grid;
      gap: 6px;
      min-width: 0;
    }
    .continuar-clase {
      font-size: 30px;
      font-weight: 800;
      line-height: 1.1;
      letter-spacing: -0.02em;
      overflow-wrap: anywhere;
    }
    .continuar-curso {
      font-weight: 600;
    }
    .flecha {
      flex: none;
      font-size: 36px;
    }
    .vacio {
      display: grid;
      justify-items: start;
      gap: 16px;
      max-width: 640px;
      padding: 36px;
    }
    .vacio p,
    .vacio-titulo {
      margin: 0;
    }
    .vacio-titulo {
      font-size: 28px;
      font-weight: 800;
      line-height: 1.15;
    }
    .titulo-seccion {
      margin: 24px 0 0;
    }
    .cursos {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
      gap: 24px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .curso {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 32px;
    }
    .curso p {
      margin: 0;
    }
    .curso-cabecera {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .curso-titulo {
      margin: 0;
      font-size: 24px;
      font-weight: 800;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .avance {
      display: grid;
      gap: 8px;
    }
    .barra {
      overflow: hidden;
      height: 12px;
      border-radius: 999px;
      background: color-mix(in srgb, currentColor 18%, transparent);
    }
    .relleno {
      display: block;
      height: 100%;
      min-width: 0;
      border-radius: 999px;
      background: var(--dc-ambar);
    }
    .ultima {
      font-size: 15px;
      overflow-wrap: anywhere;
    }
    .siguiente {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 48px;
      margin-top: auto;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
      overflow-wrap: anywhere;
    }
    .completo {
      margin-top: auto !important;
      font-weight: 700;
    }
    .mas a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    @media (max-width: 767px) {
      .continuar {
        min-height: 104px;
        padding: 20px 22px;
        border-radius: 24px;
      }
      .continuar-clase {
        font-size: 24px;
      }
      .vacio,
      .curso {
        padding: 24px 20px;
      }
    }
  `,
})
export class MiAprendizaje {
  private readonly api = inject(AprendizajeApi);
  private readonly sesion = inject(Sesion);
  protected readonly nombre = () => this.sesion.usuario()?.nombre ?? null;
  protected readonly datos = signal<MiAprendizajeDatos | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.datos.set(await this.api.miAprendizaje());
    } catch (e) {
      // un 401 lo resuelve el interceptor (renueva o lleva a /ingresar)
      this.error.set(`No se ha podido cargar tu progreso. ${leerProblema(e).mensaje}`);
    } finally {
      this.cargando.set(false);
    }
  }
}
