import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Confirmar } from '../confirmar';
import { leerProblema } from '../cuenta/formulario';
import { CursoFila, NOMBRES_ACCESO, NOMBRES_ESTADO } from '../profesor/profesor-api';
import { AdminApi } from './admin-api';

/**
 * /admin/cursos: todos los cursos (de cualquier docente y estado) con su profesor, y
 * despublicar cualquiera con confirmación. Solo el nombre del profesor: ningún otro dato personal.
 */
@Component({
  selector: 'app-admin-cursos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Confirmar],
  styleUrls: ['../cuenta/cuenta.css', '../profesor/profesor.css', './admin.css'],
  template: `
    <section class="pagina admin">
    <div class="cabeza">
      <div>
        <p class="etiqueta">Administración</p>
        <h1 class="titulo-gigante">Cursos</h1>
      </div>
    </div>
    <p #anuncioEl class="anuncio" role="status" tabindex="-1" [hidden]="!anuncio()">
      <span class="ok" aria-hidden="true">✓</span><span>{{ anuncio() }}</span>
    </p>
    @if (error(); as e) {
      <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></p>
      <button type="button" class="boton-secundario reintentar" (click)="cargar()">Reintentar</button>
    } @else if (cursos(); as lista) {
      <p class="cuenta">{{ lista.length === 1 ? '1 curso' : lista.length + ' cursos' }} · {{ publicados(lista) }} publicados</p>
      @if (lista.length === 0) {
        <p>Todavía no hay cursos.</p>
      } @else {
        <ul class="lista">
          @for (c of lista; track c.id) {
            <li class="curso superficie">
              <div class="cabecera">
                <span class="insignia-estado" [class.publicado]="c.estado === 'PUBLICADO'" [class.borrador]="c.estado === 'BORRADOR'">
                  {{ estados[c.estado] }}
                </span>
                <span class="texto-suave">{{ c.instrumento.nombre }} · {{ c.nivel }}</span>
              </div>
              <h3 class="titulo">{{ c.titulo }}</h3>
              <p class="texto-suave datos">
                {{ c.profesor ? 'De ' + c.profesor : 'Curso de prueba sin profesor' }} · {{ c.clases }} {{ c.clases === 1 ? 'clase' : 'clases' }} · {{ accesos[c.acceso] }}
              </p>
              <div class="acciones">
                @if (c.estado === 'PUBLICADO') {
                  <a class="accion" [routerLink]="['/profesor/cursos', c.id]">Ver en el área de profesor<span class="sr-only">: {{ c.titulo }}</span></a>
                  <button type="button" class="accion peligro" [id]="'despublicar-' + c.id" (click)="pedirDespublicar(c, $event)">
                    Despublicar<span class="sr-only"> {{ c.titulo }}</span>
                  </button>
                } @else {
                  <span class="texto-suave sin-accion">Solo lo ve su profesor</span>
                }
              </div>
            </li>
          }
        </ul>
      }
    } @else {
      <div class="esqueleto" aria-hidden="true"><div></div><div></div></div>
      <p class="sr-only" role="status">Cargando los cursos…</p>
    }
    <app-confirmar #confirmar />
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: 20px;
    }
    .reintentar {
      justify-self: start;
    }
    .cuenta {
      margin: 0;
      font-weight: 700;
    }
    .lista {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
      gap: 16px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .curso {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 24px;
      border-radius: 24px;
    }
    .cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
    }
    .titulo {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }
    .datos {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .acciones {
      margin-top: auto;
    }
    .sin-accion {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-style: italic;
    }
    .esqueleto {
      display: grid;
      gap: 12px;
    }
    .esqueleto div {
      height: 150px;
      border-radius: 24px;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    @media (max-width: 767px) {
      .curso {
        padding: 20px 18px;
      }
      .acciones > * {
        flex: 1 1 100%;
      }
    }
  `,
})
export class AdminCursos implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly injector = inject(Injector);
  protected readonly estados = NOMBRES_ESTADO;
  protected readonly accesos = NOMBRES_ACCESO;
  protected readonly cursos = signal<CursoFila[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly anuncio = signal<string | null>(null);
  private readonly anuncioEl = viewChild.required<ElementRef<HTMLElement>>('anuncioEl');
  private readonly confirmar = viewChild.required<Confirmar>('confirmar');

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.error.set(null);
    try {
      this.cursos.set(await this.api.cursos());
    } catch (e) {
      this.error.set(`No se han podido cargar los cursos. ${leerProblema(e).mensaje}`);
    }
  }

  protected publicados(lista: CursoFila[]): number {
    return lista.filter((c) => c.estado === 'PUBLICADO').length;
  }

  protected pedirDespublicar(c: CursoFila, ev: Event): void {
    this.confirmar().abrir(
      {
        titulo: `Despublicar «${c.titulo}»`,
        texto: `Dejará de verse en el catálogo y sus clases no se podrán abrir. ${c.profesor ? c.profesor + ' podrá' : 'Se podrá'} volver a publicarlo; el progreso de los estudiantes se conserva.`,
        boton: 'Despublicar',
        peligro: true,
        accion: async () => {
          await this.api.despublicar(c.id);
          await this.cargar();
          this.anuncio.set(`«${c.titulo}» despublicado: vuelve a ser un borrador.`);
          afterNextRender(() => this.anuncioEl().nativeElement.focus(), { injector: this.injector });
        },
      },
      ev,
    );
  }
}
