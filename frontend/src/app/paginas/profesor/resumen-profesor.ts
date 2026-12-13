import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Sesion } from '../../sesion/sesion';
import { leerProblema } from '../cuenta/formulario';
import { CursoFila, NOMBRES_ESTADO, ProfesorApi } from './profesor-api';

/**
 * /profesor (Resumen, inicio del módulo del profesor): cuántos cursos tiene publicados y en borrador, cuántas
 * clases suman, y los últimos que ha editado. Todo sale de sus propios cursos (la misma lista que "Mis
 * cursos"): ninguna cifra inventada. Un ADMIN que entra a ver solo encuentra aquí los cursos que son suyos.
 */
@Component({
  selector: 'app-resumen-profesor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  styleUrls: ['../cuenta/cuenta.css', './profesor.css'],
  template: `
    <section class="pagina resumen">
      <div class="cabeza">
        <p class="etiqueta">Área de profesor</p>
        <h1 class="titulo-gigante">Resumen</h1>
        @if (nombre(); as n) {
          <p class="saludo">Hola, {{ n }}.</p>
        }
      </div>

      @if (cargando() && !cursos()) {
        <div class="esqueleto" aria-hidden="true"><div></div><div></div><div></div></div>
        <p class="sr-only" role="status">Cargando el resumen…</p>
      } @else if (error(); as e) {
        <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></p>
        <button type="button" class="boton-secundario reintentar" (click)="cargar()">Reintentar</button>
      } @else if (cursos(); as lista) {
        @if (lista.length === 0) {
          <div class="vacio superficie">
            <h2 class="subtitulo">Todavía no tienes cursos</h2>
            <p>Empieza por crear el primero en «Mis cursos»: título, instrumento y nivel. Luego le añades las clases.</p>
            <a class="boton-principal ir" routerLink="/profesor/cursos">Ir a mis cursos</a>
          </div>
        } @else {
          <ul class="tarjetas" aria-label="Tus cifras">
            <li class="tarjeta superficie"><span class="cifra">{{ cifras().publicados }}</span><span class="nombre">{{ cifras().publicados === 1 ? 'Curso publicado' : 'Cursos publicados' }}</span></li>
            <li class="tarjeta superficie"><span class="cifra">{{ cifras().borradores }}</span><span class="nombre">{{ cifras().borradores === 1 ? 'Curso en borrador' : 'Cursos en borrador' }}</span></li>
            <li class="tarjeta superficie"><span class="cifra">{{ cifras().clases }}</span><span class="nombre">{{ cifras().clases === 1 ? 'Clase en total' : 'Clases en total' }}</span></li>
          </ul>

          @if (sinClases().length > 0) {
            <p class="aviso info">
              {{ sinClases().length === 1 ? 'Un curso no tiene' : sinClases().length + ' cursos no tienen' }} clases todavía:
              no se pueden publicar hasta que tengan al menos una.
            </p>
          }

          <h2 class="subtitulo">Editados hace poco</h2>
          <ul class="recientes">
            @for (c of recientes(); track c.id) {
              <li class="reciente superficie">
                <span class="insignia-estado" [class.publicado]="c.estado === 'PUBLICADO'" [class.borrador]="c.estado === 'BORRADOR'">
                  {{ estados[c.estado] }}
                </span>
                <a class="reciente-titulo" [routerLink]="['/profesor/cursos', c.id]">{{ c.titulo }}</a>
                <span class="texto-suave">{{ c.instrumento.nombre }} · {{ c.clases }} {{ c.clases === 1 ? 'clase' : 'clases' }} · editado {{ fecha(c.actualizadoEn) }}</span>
              </li>
            }
          </ul>
          <p><a class="todos" routerLink="/profesor/cursos">Ver todos mis cursos ({{ lista.length }})</a></p>
        }
      }
    </section>
  `,
  styles: `
    .resumen {
      display: grid;
      gap: 28px;
      align-content: start;
    }
    .cabeza {
      display: grid;
      gap: 16px;
    }
    .saludo {
      margin: 0;
      font-size: 20px;
    }
    .reintentar,
    .ir {
      justify-self: start;
      width: auto;
    }
    .esqueleto {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }
    .esqueleto div {
      height: 120px;
      border-radius: 24px;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    .vacio {
      display: grid;
      gap: 14px;
      max-width: 640px;
      padding: 36px;
    }
    .vacio p {
      margin: 0;
    }
    .tarjetas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .tarjeta {
      display: grid;
      align-content: start;
      gap: 6px;
      padding: 24px;
      border-radius: 24px;
    }
    .cifra {
      font-size: clamp(40px, 5vw, 56px);
      font-weight: 900;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .nombre {
      font-weight: 600;
    }
    .subtitulo {
      margin: 8px 0 0;
    }
    .recientes {
      display: grid;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .reciente {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 16px;
      padding: 18px 24px;
      border-radius: 22px;
    }
    .reciente-titulo {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      font-size: 20px;
      font-weight: 800;
      overflow-wrap: anywhere;
      text-underline-offset: 4px;
    }
    .reciente .texto-suave {
      flex-basis: 100%;
    }
    .todos {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    @media (max-width: 767px) {
      .tarjetas,
      .esqueleto {
        grid-template-columns: minmax(0, 1fr);
      }
      .vacio {
        padding: 24px 20px;
      }
      .reciente {
        padding: 16px 18px;
      }
    }
  `,
})
export class ResumenProfesor implements OnInit {
  private readonly api = inject(ProfesorApi);
  private readonly sesion = inject(Sesion);
  protected readonly estados = NOMBRES_ESTADO;
  protected readonly nombre = () => this.sesion.usuario()?.nombre ?? null;

  protected readonly cursos = signal<CursoFila[] | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly cifras = computed(() => {
    const lista = this.cursos() ?? [];
    return {
      publicados: lista.filter((c) => c.estado === 'PUBLICADO').length,
      borradores: lista.filter((c) => c.estado === 'BORRADOR').length,
      clases: lista.reduce((n, c) => n + c.clases, 0),
    };
  });
  protected readonly sinClases = computed(() => (this.cursos() ?? []).filter((c) => c.clases === 0));
  protected readonly recientes = computed(() =>
    [...(this.cursos() ?? [])].sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn)).slice(0, 3),
  );

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.cursos.set(await this.api.misCursos());
    } catch (e) {
      this.error.set(`No se ha podido cargar el resumen. ${leerProblema(e).mensaje}`);
    } finally {
      this.cargando.set(false);
    }
  }

  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
  }
}
