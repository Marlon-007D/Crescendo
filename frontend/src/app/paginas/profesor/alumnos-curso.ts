import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { leerProblema } from '../cuenta/formulario';
import { Alumnos, ProfesorApi } from './profesor-api';

/**
 * /profesor/cursos/:id/alumnos: quién sigue el curso y cuánto lleva. Un alumno es quien ha marcado al menos
 * una clase como vista (aún no hay matrícula). Solo nombre y avance: el correo no hace falta para esto.
 */
@Component({
  selector: 'app-alumnos-curso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  styleUrls: ['../cuenta/cuenta.css', './profesor.css'],
  template: `
    <section class="pagina alumnos">
      <nav class="migas" aria-label="Ruta">
        <ol>
          <li><a routerLink="/profesor/cursos">Mis cursos</a></li>
          <li><a [routerLink]="['/profesor/cursos', id()]">{{ datos()?.cursoTitulo ?? 'Curso' }}</a></li>
          <li><span aria-current="page">Alumnos</span></li>
        </ol>
      </nav>

      <div class="cabeza">
        <p class="etiqueta">Alumnos del curso</p>
        <h1 class="titulo-gigante">{{ datos()?.cursoTitulo ?? 'Alumnos' }}</h1>
      </div>

      @if (cargando() && !datos()) {
        <div class="esqueleto" aria-hidden="true"><div></div><div></div></div>
        <p class="sr-only" role="status">Cargando los alumnos…</p>
      } @else if (error(); as e) {
        <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></p>
        <div class="botones">
          <button type="button" class="boton-secundario" (click)="cargar()">Reintentar</button>
          <a class="boton-secundario enlace-boton" routerLink="/profesor/cursos">Volver a mis cursos</a>
        </div>
      } @else if (datos(); as d) {
        <ul class="tarjetas" aria-label="Cifras del curso">
          <li class="tarjeta superficie">
            <span class="cifra">{{ d.alumnos.length }}</span>
            <span class="nombre">{{ d.alumnos.length === 1 ? 'Alumno' : 'Alumnos' }}</span>
          </li>
          <li class="tarjeta superficie">
            <span class="cifra">{{ media() }} %</span>
            <span class="nombre">Avance medio</span>
          </li>
          <li class="tarjeta superficie">
            <span class="cifra">{{ terminados() }}</span>
            <span class="nombre">{{ terminados() === 1 ? 'Lo ha terminado' : 'Lo han terminado' }}</span>
          </li>
        </ul>

        @if (d.alumnos.length === 0) {
          <div class="vacio superficie">
            <h2 class="subtitulo">Todavía no hay alumnos</h2>
            <p>Aparecerán aquí cuando alguien marque como vista una clase de este curso.</p>
          </div>
        } @else {
          <div class="tabla-envoltura superficie">
            <table class="tabla">
              <caption class="sr-only">Avance de cada alumno en las {{ d.totalClases }} clases del curso</caption>
              <thead>
                <tr>
                  <th scope="col">Alumno</th>
                  <th scope="col">Clases vistas</th>
                  <th scope="col">Avance</th>
                  <th scope="col">Última vez</th>
                </tr>
              </thead>
              <tbody>
                @for (a of d.alumnos; track $index) {
                  <tr>
                    <th scope="row">{{ a.nombre }}</th>
                    <td>{{ a.vistas }} de {{ d.totalClases }}</td>
                    <td>
                      <span class="barra" aria-hidden="true"><span [style.width.%]="a.porcentaje"></span></span>
                      <span class="porcentaje">{{ a.porcentaje }} %</span>
                    </td>
                    <td>{{ fecha(a.ultimaVista) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .alumnos {
      display: grid;
      gap: 28px;
      align-content: start;
      min-height: 70vh;
    }
    .cabeza {
      display: grid;
      gap: 8px;
    }
    .esqueleto {
      display: grid;
      gap: 12px;
    }
    .esqueleto div {
      height: 96px;
      border-radius: 24px;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    .enlace-boton {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
    }
    .botones {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .tarjetas {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .tarjeta {
      display: grid;
      gap: 6px;
      padding: 20px 24px;
    }
    .cifra {
      font-weight: 900;
      font-size: clamp(32px, 5vw, 56px);
      line-height: 1;
    }
    .nombre {
      font-weight: 600;
    }
    .vacio {
      display: grid;
      gap: 8px;
      padding: 24px;
    }
    .vacio p {
      margin: 0;
      line-height: 1.5;
    }
    .tabla-envoltura {
      overflow-x: auto;
      padding: 8px 16px;
    }
    .tabla {
      width: 100%;
      border-collapse: collapse;
      min-width: 520px;
    }
    .tabla th,
    .tabla td {
      padding: 14px 10px;
      text-align: start;
      vertical-align: middle;
    }
    .tabla thead th {
      font-size: 14px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .tabla tbody tr + tr {
      border-top: 2px solid color-mix(in srgb, currentColor 15%, transparent);
    }
    .tabla tbody th {
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .barra {
      display: inline-block;
      width: 120px;
      height: 10px;
      margin-inline-end: 10px;
      border-radius: 999px;
      background: color-mix(in srgb, currentColor 15%, transparent);
      vertical-align: middle;
      overflow: hidden;
    }
    .barra span {
      display: block;
      height: 100%;
      background: var(--dc-ambar);
    }
    .porcentaje {
      font-weight: 700;
    }
  `,
})
export class AlumnosCurso {
  readonly id = input.required<string>();

  private readonly api = inject(ProfesorApi);
  private readonly titulo = inject(Title);

  protected readonly datos = signal<Alumnos | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly media = computed(() => {
    const l = this.datos()?.alumnos ?? [];
    return l.length ? Math.round(l.reduce((s, a) => s + a.porcentaje, 0) / l.length) : 0;
  });
  protected readonly terminados = computed(() => (this.datos()?.alumnos ?? []).filter((a) => a.porcentaje >= 100).length);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.cargar());
    });
    effect(() => {
      const d = this.datos();
      this.titulo.setTitle(d ? `Alumnos · ${d.cursoTitulo} · Da Capo` : 'Alumnos · Área de profesor · Da Capo');
    });
  }

  protected async cargar(): Promise<void> {
    const id = this.id();
    this.cargando.set(true);
    this.error.set(null);
    try {
      const datos = await this.api.alumnos(id);
      if (id === this.id()) this.datos.set(datos);
    } catch (e) {
      if (id !== this.id()) return;
      const p = leerProblema(e);
      this.datos.set(null);
      this.error.set(p.estado === 404 ? 'No existe ese curso o no es tuyo.'
        : p.estado === 403 ? 'Este curso es de otro docente.'
        : `No se han podido cargar los alumnos. ${p.mensaje}`);
    } finally {
      if (id === this.id()) this.cargando.set(false);
    }
  }

  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
