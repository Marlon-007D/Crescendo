import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Sesion } from '../../sesion/sesion';
import { leerProblema } from '../cuenta/formulario';
import { FormCurso } from './form-curso';
import { CursoFila, DatosCurso, NOMBRES_ACCESO, NOMBRES_ESTADO, ProfesorApi } from './profesor-api';

/**
 * /profesor/cursos (módulo del profesor; un ADMIN ve aquí solo los suyos): sus cursos con estado (borrador o
 * publicado) y el alta de uno nuevo, que lleva directo a su editor para añadirle clases.
 */
@Component({
  selector: 'app-mis-cursos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormCurso],
  styleUrls: ['../cuenta/cuenta.css', './profesor.css'],
  template: `
    <section class="pagina profesor">
      <div class="cabeza">
        <div>
          <p class="etiqueta">Área de profesor</p>
          <h1 class="titulo-gigante">Mis cursos</h1>
          @if (nombre(); as n) {
            <p class="saludo">Hola, {{ n }}.</p>
          }
        </div>
        @if (!creando()) {
          <button #botonNuevo type="button" class="boton-principal" (click)="abrirNuevo()">Nuevo curso</button>
        }
      </div>

      <p #anuncioEl class="anuncio" role="status" tabindex="-1" [hidden]="!anuncio()">
        <span class="ok" aria-hidden="true">✓</span><span>{{ anuncio() }}</span>
      </p>

      @if (creando()) {
        <app-form-curso #form class="nuevo" prefijo="nuevo" idTitulo="titulo-nuevo" [accion]="crear"
                        (cancelado)="cerrarNuevo()">
          <h2 id="titulo-nuevo" class="subtitulo">Nuevo curso</h2>
          <p class="ayuda">Se crea como borrador: nadie lo ve hasta que lo publiques. Después podrás añadirle las clases.</p>
        </app-form-curso>
      }

      @if (cargando() && !cursos()) {
        <div class="esqueleto" aria-hidden="true"><div class="fila"></div><div class="fila"></div></div>
        <p class="sr-only" role="status">Cargando tus cursos…</p>
      } @else if (error(); as e) {
        <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></p>
        <button type="button" class="boton-secundario reintentar" (click)="cargar()">Reintentar</button>
      } @else if (cursos(); as lista) {
        @if (lista.length === 0) {
          @if (!creando()) {
            <div class="vacio superficie">
              <h2 class="subtitulo">Todavía no tienes cursos</h2>
              <p>Crea el primero: título, instrumento y nivel. Luego lo organizas en unidades y clases con tu material (el video de YouTube es opcional).</p>
            </div>
          }
        } @else {
          <ul class="lista" aria-label="Tus cursos">
            @for (c of lista; track c.id) {
              <li class="curso superficie">
                <div class="curso-cabecera">
                  <span class="insignia-estado" [class.publicado]="c.estado === 'PUBLICADO'" [class.borrador]="c.estado === 'BORRADOR'">
                    {{ estados[c.estado] }}
                  </span>
                  <span class="texto-suave">{{ c.instrumento.nombre }} · {{ c.nivel }}</span>
                </div>
                <h2 class="curso-titulo">{{ c.titulo }}</h2>
                <p class="texto-suave datos">
                  {{ c.clases }} {{ c.clases === 1 ? 'clase' : 'clases' }} · {{ accesos[c.acceso] }} · editado {{ fecha(c.actualizadoEn) }}
                </p>
                <a class="boton-principal editar" [routerLink]="['/profesor/cursos', c.id]">
                  Editar<span class="sr-only"> {{ c.titulo }}</span>
                </a>
              </li>
            }
          </ul>
        }
      }
      <p class="insignia-prueba prueba">Datos de prueba</p>
    </section>
  `,
  styles: `
    .profesor {
      display: grid;
      gap: 28px;
      align-content: start;
      min-height: 70vh;
    }
    .cabeza {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px 32px;
    }
    .cabeza > div {
      display: grid;
      gap: 16px;
    }
    .cabeza .titulo-gigante {
      font-size: clamp(44px, 8vw, 112px);
      line-height: 0.9;
    }
    .saludo {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .cabeza > .boton-principal {
      width: auto;
    }
    .nuevo {
      display: block;
      max-width: 760px;
    }
    .reintentar {
      justify-self: start;
    }
    .esqueleto {
      display: grid;
      gap: 12px;
    }
    .esqueleto .fila {
      height: 140px;
      border-radius: 28px;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    .vacio {
      display: grid;
      gap: 12px;
      max-width: 640px;
      padding: 36px;
    }
    .vacio p {
      margin: 0;
    }
    .lista {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr));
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
    .curso-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 14px;
    }
    .curso-titulo {
      margin: 0;
      font-size: 26px;
      font-weight: 800;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .datos {
      margin: 0;
    }
    .editar {
      align-self: flex-start;
      margin-top: auto;
    }
    .prueba {
      justify-self: start;
    }
    @media (max-width: 767px) {
      .curso,
      .vacio {
        padding: 24px 20px;
      }
      .cabeza > .boton-principal,
      .editar {
        align-self: stretch;
        justify-content: center;
        width: 100%;
      }
    }
  `,
})
export class MisCursos implements OnInit {
  private readonly api = inject(ProfesorApi);
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly estados = NOMBRES_ESTADO;
  protected readonly accesos = NOMBRES_ACCESO;
  protected readonly nombre = () => this.sesion.usuario()?.nombre ?? null;

  protected readonly cursos = signal<CursoFila[] | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly creando = signal(false);
  /** p. ej. "Curso «…» borrado." al volver del editor */
  protected readonly anuncio = signal<string | null>(null);

  private readonly botonNuevo = viewChild<ElementRef<HTMLButtonElement>>('botonNuevo');
  private readonly form = viewChild<FormCurso>('form');

  /** Crear y abrir su editor (con el aviso de que se ha creado). */
  protected readonly crear = async (d: DatosCurso): Promise<void> => {
    const curso = await this.api.crearCurso(d);
    await this.router.navigate(['/profesor/cursos', curso.id], { state: { aviso: 'Curso creado como borrador. Añade su primera clase.' } });
  };

  constructor() {
    const aviso = (history.state as { aviso?: unknown } | null)?.aviso;
    if (typeof aviso === 'string') {
      this.anuncio.set(aviso);
      history.replaceState({ ...history.state, aviso: undefined }, '');
    }
  }

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.cursos.set(await this.api.misCursos());
    } catch (e) {
      this.error.set(`No se han podido cargar tus cursos. ${leerProblema(e).mensaje}`);
    } finally {
      this.cargando.set(false);
    }
  }

  protected abrirNuevo(): void {
    this.creando.set(true);
    afterNextRender(() => this.form()?.enfocarInicio(), { injector: this.injector });
  }

  protected cerrarNuevo(): void {
    this.creando.set(false);
    afterNextRender(() => this.botonNuevo()?.nativeElement.focus(), { injector: this.injector });
  }

  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
