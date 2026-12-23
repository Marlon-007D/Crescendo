import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AprendizajeApi, MiAprendizajeDatos } from '../../datos/aprendizaje-api';
import { MiSuscripcion, SuscripcionApi, fechaUtc } from '../../datos/suscripcion-api';
import { Sesion } from '../../sesion/sesion';
import { leerProblema } from '../cuenta/formulario';

/**
 * Módulo del estudiante. Dos vistas (data.vista de la ruta):
 * - /estudiante (Inicio): el botón grande lleva a la próxima clase del curso que estaba siguiendo y, debajo,
 *   el avance de los cursos que tiene a medias.
 * - /estudiante/cursos (Mis cursos): todos los que ha empezado, también los terminados.
 * Sin progreso, una invitación a empezar con el piano (lanzamiento solo con piano, lanzamiento.ts).
 * En Inicio, además, el estado de su suscripción y cuándo vence (todavía no se puede contratar en la web).
 */
@Component({
  selector: 'app-mi-aprendizaje',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina mi">
      <p class="etiqueta">{{ vista() === 'inicio' ? 'Tu espacio' : 'Mi aprendizaje' }}</p>
      <h1 class="titulo-gigante">{{ vista() === 'inicio' ? 'Mi aprendizaje' : 'Mis cursos' }}</h1>
      @if (vista() === 'inicio' && nombre(); as n) {
        <p class="saludo">Hola, {{ n }}.</p>
      }

      @if (vista() === 'inicio' && suscripcion(); as s) {
        <section class="suscripcion superficie" aria-labelledby="titulo-suscripcion" [class.activa]="s.estado === 'vigente'">
          <h2 id="titulo-suscripcion" class="suscripcion-titulo">Tu suscripción</h2>
          @switch (s.estado) {
            @case ('vigente') {
              <p class="suscripcion-estado"><span class="punto" aria-hidden="true"></span>Activa{{ s.plan ? ' · ' + nombrePlan(s) : '' }}</p>
              <p>Vence el <strong>{{ fecha(s.fin) }}</strong>.</p>
            }
            @case ('programada') {
              <p class="suscripcion-estado">Programada{{ s.plan ? ' · ' + nombrePlan(s) : '' }}</p>
              <p>Empieza el <strong>{{ fecha(s.inicio) }}</strong> y vence el <strong>{{ fecha(s.fin) }}</strong>.</p>
            }
            @case ('vencida') {
              <p class="suscripcion-estado">Vencida</p>
              <p>Venció el <strong>{{ fecha(s.fin) }}</strong>. Sigues teniendo la primera clase de cada curso y los cursos gratuitos.</p>
            }
            @case ('cancelada') {
              <p class="suscripcion-estado">Cancelada</p>
              <p>Sigues teniendo la primera clase de cada curso y los cursos gratuitos.</p>
            }
            @case ('pendiente') {
              <p class="suscripcion-estado">Pendiente de confirmar</p>
              <p>Te avisaremos cuando quede activa.</p>
            }
            @default {
              <p class="suscripcion-estado">Sin suscripción</p>
              <p>Puedes abrir la primera clase de cada curso y los cursos gratuitos. Las demás clases tienen candado.</p>
            }
          }
          @if (s.estado !== 'vigente' && s.estado !== 'programada' && s.estado !== 'pendiente') {
            <a class="boton-borde" routerLink="/planes" [state]="{ publico: true }">Ver los planes</a>
          }
        </section>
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
        @if (vista() === 'inicio' && d.continuar; as c) {
          <a class="continuar" [routerLink]="['/estudiante/clases', c.claseId]">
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
            <p>Abre la primera clase de piano y márcala como vista cuando la termines: aquí verás tu avance.</p>
            <a class="boton-principal" routerLink="/estudiante/explorar/piano">Ver los cursos de piano</a>
          </div>
        } @else {
          @if (vista() === 'inicio') {
            <h2 class="titulo-seccion">Tu avance</h2>
            @if (visibles().length === 0) {
              <p class="terminados">Has terminado todos los cursos que empezaste. ¡Bien hecho!</p>
            }
          }
          <ul class="cursos">
            @for (c of visibles(); track c.id) {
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
                  <a class="siguiente" [routerLink]="['/estudiante/clases', p.id]">
                    <span class="sr-only">Siguiente clase de {{ c.titulo }}: </span>{{ p.titulo }}
                    <span aria-hidden="true">→</span>
                  </a>
                } @else {
                  <p class="completo"><span aria-hidden="true">✓</span> Curso completado</p>
                }
                <a class="ver-plan" [routerLink]="['/estudiante/cursos', c.id]">Ver el plan de estudio<span class="sr-only"> de {{ c.titulo }}</span></a>
              </li>
            }
          </ul>
          <p class="mas">
            @if (vista() === 'inicio' && completados() > 0) {
              <a routerLink="/estudiante/cursos">Ver todos mis cursos ({{ completados() }} terminados)</a>
            }
            <a routerLink="/estudiante/explorar">Explorar los cursos</a>
          </p>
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
    .suscripcion {
      display: grid;
      justify-items: start;
      gap: 8px;
      max-width: 640px;
      padding: 24px 28px;
    }
    .suscripcion p {
      margin: 0;
      line-height: 1.5;
    }
    .suscripcion-titulo {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
    }
    .suscripcion-estado {
      display: inline-flex;
      align-items: baseline;
      gap: 10px;
      font-size: 24px;
      font-weight: 800;
      overflow-wrap: anywhere;
    }
    .punto {
      align-self: flex-start;
      width: 12px;
      height: 12px;
      margin-top: 0.45em;
      flex: none;
      border-radius: 50%;
      background: var(--tema-forma);
    }
    .suscripcion .boton-borde {
      display: inline-flex;
      align-items: center;
      margin-top: 8px;
      text-decoration: none;
    }
    .boton-borde:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 2px;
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
    .ver-plan {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      font-size: 15px;
      font-weight: 600;
      text-underline-offset: 4px;
    }
    .terminados {
      margin: 0;
      font-weight: 600;
    }
    .mas {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 28px;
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
export class MiAprendizaje implements OnInit {
  private readonly api = inject(AprendizajeApi);
  private readonly sesion = inject(Sesion);
  private readonly suscripciones = inject(SuscripcionApi);
  /** 'inicio' o 'cursos' (data.vista de la ruta) */
  readonly vista = input<'inicio' | 'cursos'>('inicio');
  protected readonly nombre = () => this.sesion.usuario()?.nombre ?? null;
  protected readonly datos = signal<MiAprendizajeDatos | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  /** null mientras carga o si falla (no tapa el progreso: solo no se enseña) */
  protected readonly suscripcion = signal<MiSuscripcion | null>(null);
  /** En Inicio, solo los cursos a medias; en Mis cursos, todos. */
  protected readonly visibles = computed(() => {
    const cursos = this.datos()?.cursos ?? [];
    return this.vista() === 'inicio' ? cursos.filter((c) => !c.completado) : cursos;
  });
  protected readonly completados = computed(() => (this.datos()?.cursos ?? []).filter((c) => c.completado).length);

  ngOnInit(): void {
    void this.cargar();
    if (this.vista() === 'inicio') void this.cargarSuscripcion();
  }

  private async cargarSuscripcion(): Promise<void> {
    try {
      this.suscripcion.set(await firstValueFrom(this.suscripciones.mia()));
    } catch {
      this.suscripcion.set(null);
    }
  }

  protected nombrePlan(s: MiSuscripcion): string {
    return s.plan ? `plan de ${s.plan.instrumento} ${s.plan.nombre.toLowerCase()}` : '';
  }

  protected fecha(iso: string | undefined): string {
    return iso ? fechaUtc(iso) : '';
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
