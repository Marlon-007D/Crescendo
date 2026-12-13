import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { leerProblema } from '../cuenta/formulario';
import { AdminApi, ResumenAdmin } from './admin-api';

/**
 * /admin (Resumen, inicio del módulo de administración): tarjetas con los totales y los registros de las últimas 8 semanas (barras de
 * una sola serie con su valor al pasar o enfocar, y la misma información en una tabla).
 */
@Component({
  selector: 'app-admin-resumen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  styleUrls: ['../cuenta/cuenta.css', './admin.css'],
  template: `
    <section class="pagina admin">
    <div class="cabeza">
      <div>
        <p class="etiqueta">Administración</p>
        <h1 class="titulo-gigante">Resumen</h1>
      </div>
    </div>
    @if (error(); as e) {
      <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></p>
      <button type="button" class="boton-secundario" (click)="cargar()">Reintentar</button>
    } @else if (datos(); as d) {
      <div class="grupo">
        <h2 class="subtitulo">Cuentas</h2>
        <ul class="tarjetas">
          <li class="tarjeta superficie"><span class="cifra">{{ d.usuarios.estudiantes }}</span><span class="nombre">Estudiantes</span></li>
          <li class="tarjeta superficie"><span class="cifra">{{ d.usuarios.profesores }}</span><span class="nombre">Docentes</span></li>
          <li class="tarjeta superficie"><span class="cifra">{{ d.usuarios.admins }}</span><span class="nombre">Administración</span></li>
          <li class="tarjeta superficie"><span class="cifra">{{ d.usuarios.desactivadas }}</span><span class="nombre">Desactivadas</span></li>
        </ul>
        <p class="nota fuera">Por rol, solo cuentas activas.</p>
        <a class="ir" routerLink="/admin/usuarios">Gestionar usuarios <span aria-hidden="true">→</span></a>
      </div>

      <div class="grupo">
        <h2 class="subtitulo">Contenido y uso</h2>
        <ul class="tarjetas">
          <li class="tarjeta superficie"><span class="cifra">{{ d.cursosPublicados }}</span><span class="nombre">Cursos publicados</span></li>
          <li class="tarjeta superficie"><span class="cifra">{{ d.cursosBorrador }}</span><span class="nombre">Cursos en borrador</span></li>
          <li class="tarjeta superficie"><span class="cifra">{{ d.clasesVistas7Dias }}</span><span class="nombre">Clases vistas en 7 días</span></li>
          <li class="tarjeta superficie"><span class="cifra">{{ d.clasesVistas30Dias }}</span><span class="nombre">Clases vistas en 30 días</span></li>
        </ul>
        <p class="nota fuera">{{ d.clases }} clases en total. «Vistas» cuenta cada clase marcada como vista por un estudiante.</p>
        <a class="ir" routerLink="/admin/cursos">Revisar cursos <span aria-hidden="true">→</span></a>
      </div>

      <div class="grupo superficie grafico">
        <h2 class="subtitulo" id="titulo-registros">Nuevos registros por semana</h2>
        <p class="texto-suave nota">Últimas 8 semanas, de lunes a domingo. {{ totalRegistros() }} en total.</p>
        <div class="barras" role="img" [attr.aria-label]="descripcion()">
          @for (s of d.registrosPorSemana; track s.desde; let ultima = $last) {
            <div class="columna" (mouseenter)="activa.set($index)" (mouseleave)="activa.set(null)">
              <div class="pista">
                @if (activa() === $index || ultima) {
                  <span class="valor" [class.flotante]="activa() === $index">{{ s.registros }}</span>
                }
                <span class="barra" [class.cero]="s.registros === 0" [style.height.%]="alto(s.registros)"></span>
              </div>
              <span class="semana">{{ corta(s.desde) }}</span>
            </div>
          }
        </div>
        <details class="tabla-datos">
          <summary>Ver los datos en una tabla</summary>
          <table>
            <caption class="sr-only">Nuevos registros por semana</caption>
            <thead><tr><th scope="col">Semana del</th><th scope="col">Registros</th></tr></thead>
            <tbody>
              @for (s of d.registrosPorSemana; track s.desde) {
                <tr><th scope="row">{{ larga(s.desde) }}</th><td>{{ s.registros }}</td></tr>
              }
            </tbody>
          </table>
        </details>
      </div>
    } @else {
      <div class="esqueleto" aria-hidden="true"><div></div><div></div><div></div><div></div></div>
      <p class="sr-only" role="status">Cargando el resumen…</p>
    }
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: 36px;
    }
    .grupo {
      display: grid;
      gap: 14px;
    }
    .subtitulo {
      margin: 0;
      font-weight: 800;
      font-size: 24px;
      line-height: 1.2;
    }
    .nota {
      margin: 0;
      font-size: 15px;
    }
    /* sobre el fondo de la página (no en una tarjeta): el texto del tema, algo atenuado */
    .nota.fuera {
      opacity: 0.85;
    }
    .ir {
      justify-self: start;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    .tarjetas {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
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
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }
    .nombre {
      font-weight: 600;
      line-height: 1.3;
    }
    .grafico {
      padding: 28px;
      border-radius: 28px;
    }
    .barras {
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      gap: 2px;
      align-items: end;
      height: 220px;
      padding-top: 8px;
      border-bottom: 1px solid color-mix(in srgb, currentColor 30%, transparent);
    }
    .columna {
      display: grid;
      grid-template-rows: 1fr auto;
      height: 100%;
      min-width: 0;
    }
    .pista {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: center;
      min-height: 0;
    }
    .barra {
      width: min(36px, 70%);
      min-height: 2px;
      border-radius: 4px 4px 0 0;
      background: var(--dc-ambar);
    }
    .barra.cero {
      background: color-mix(in srgb, currentColor 30%, transparent);
    }
    .valor {
      margin-bottom: 4px;
      font-size: 14px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .semana {
      padding-top: 8px;
      font-size: 13px;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      color: var(--tema-superficie-suave);
    }
    .tabla-datos summary {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-weight: 700;
      cursor: pointer;
    }
    .tabla-datos summary:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 2px;
    }
    .tabla-datos table {
      border-collapse: collapse;
      margin-top: 8px;
      font-variant-numeric: tabular-nums;
    }
    .tabla-datos th,
    .tabla-datos td {
      padding: 8px 16px 8px 0;
      text-align: left;
      border-bottom: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    }
    .tabla-datos td {
      text-align: right;
    }
    .esqueleto {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
    }
    .esqueleto div {
      height: 120px;
      border-radius: 24px;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    @media (max-width: 1023px) {
      .tarjetas,
      .esqueleto {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 767px) {
      .tarjeta {
        padding: 18px;
      }
      .grafico {
        padding: 20px 16px;
      }
      .barras {
        height: 180px;
      }
      .semana {
        font-size: 11px;
      }
    }
  `,
})
export class AdminResumen implements OnInit {
  private readonly api = inject(AdminApi);
  protected readonly datos = signal<ResumenAdmin | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly activa = signal<number | null>(null);

  private readonly maximo = computed(() => Math.max(1, ...(this.datos()?.registrosPorSemana.map((s) => s.registros) ?? [])));
  protected readonly totalRegistros = computed(() => this.datos()?.registrosPorSemana.reduce((n, s) => n + s.registros, 0) ?? 0);
  protected readonly descripcion = computed(() => {
    const semanas = this.datos()?.registrosPorSemana ?? [];
    const partes = semanas.map((s) => `semana del ${this.larga(s.desde)}: ${s.registros}`);
    return `Registros por semana. ${partes.join('; ')}.`;
  });

  ngOnInit(): void {
    void this.cargar();
  }

  /** Para que el resumen se actualice al volver a la pestaña. */
  async cargar(): Promise<void> {
    this.error.set(null);
    try {
      this.datos.set(await this.api.resumen());
    } catch (e) {
      this.error.set(`No se ha podido cargar el resumen. ${leerProblema(e).mensaje}`);
    }
  }

  protected alto(n: number): number {
    return (n / this.maximo()) * 100;
  }

  /** "6 dic" (la fecha llega como AAAA-MM-DD, en UTC) */
  protected corta(iso: string): string {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  protected larga(iso: string): string {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
}
