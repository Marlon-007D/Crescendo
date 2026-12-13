import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import type { Semana } from './admin-api';

/**
 * Barras de una sola serie, una por semana (de la más antigua a la actual). Se ve el valor de la semana actual
 * y el de la barra señalada (puntero o toque); los mismos datos, en una tabla desplegable para teclado y lector.
 * Todo se pinta como texto: nada de innerHTML.
 */
@Component({
  selector: 'app-grafico-semanas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 class="titulo" [id]="id() + '-titulo'">{{ titulo() }}</h3>
    <p class="nota">{{ nota() }} {{ total() }} en {{ semanas().length }} semanas.</p>
    <div class="barras" role="img" [attr.aria-label]="descripcion()" (mouseleave)="activa.set(null)">
      @for (s of semanas(); track s.desde; let ultima = $last) {
        <div class="columna" (mouseenter)="activa.set($index)" (click)="activa.set($index)">
          <div class="pista">
            @if (activa() === $index || (ultima && activa() === null)) {
              <span class="valor">{{ s.cantidad }}</span>
            }
            <span class="barra" [class.cero]="s.cantidad === 0" [class.marcada]="activa() === $index"
                  [style.height.%]="alto(s.cantidad)"></span>
          </div>
          <span class="semana" [class.oculta]="!rotulo($index)">{{ corta(s.desde) }}</span>
        </div>
      }
    </div>
    <details class="datos">
      <summary>Ver los datos en una tabla</summary>
      <table>
        <caption class="sr-only">{{ titulo() }}</caption>
        <thead><tr><th scope="col">Semana del</th><th scope="col">{{ unidad() }}</th></tr></thead>
        <tbody>
          @for (s of semanas(); track s.desde) {
            <tr><th scope="row">{{ larga(s.desde) }}</th><td>{{ s.cantidad }}</td></tr>
          }
        </tbody>
      </table>
    </details>
  `,
  styles: `
    :host {
      display: grid;
      gap: 10px;
      align-content: start;
      min-width: 0;
    }
    .titulo {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      line-height: 1.25;
    }
    .nota {
      margin: 0 0 8px;
      font-size: 15px;
      line-height: 1.45;
      color: var(--tema-superficie-suave);
    }
    .barras {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      gap: 2px;
      height: 200px;
      padding-top: 24px;
      border-bottom: 1px solid color-mix(in srgb, currentColor 30%, transparent);
    }
    .columna {
      display: grid;
      grid-template-rows: 1fr auto;
      min-width: 0;
      height: 100%;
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
      width: min(28px, 72%);
      min-height: 2px;
      border-radius: 4px 4px 0 0;
      background: var(--dc-ambar);
    }
    .barra.cero {
      background: color-mix(in srgb, currentColor 28%, transparent);
    }
    .barra.marcada {
      background: var(--dc-terracota);
    }
    .valor {
      margin-bottom: 4px;
      font-size: 14px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    /* una fecha de cada tres: cabe sobre sus vecinas sin cortarse; la última, alineada al borde derecho */
    .semana {
      justify-self: center;
      width: max-content;
      padding-top: 8px;
      font-size: 12px;
      white-space: nowrap;
      color: var(--tema-superficie-suave);
    }
    .columna:last-child .semana {
      justify-self: end;
    }
    .semana.oculta {
      visibility: hidden;
    }
    .datos summary {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-weight: 700;
      cursor: pointer;
    }
    .datos summary:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 2px;
    }
    .datos table {
      border-collapse: collapse;
      margin-top: 4px;
      font-variant-numeric: tabular-nums;
    }
    .datos th,
    .datos td {
      padding: 6px 20px 6px 0;
      text-align: left;
      font-weight: 400;
      border-bottom: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    }
    .datos thead th {
      font-weight: 700;
    }
    .datos td {
      text-align: right;
    }
  `,
})
export class GraficoSemanas {
  readonly id = input.required<string>();
  readonly titulo = input.required<string>();
  /** Qué se cuenta, delante del total («Cuentas nuevas por semana.») */
  readonly nota = input.required<string>();
  /** Cabecera de la columna de la tabla («Altas», «Sesiones») */
  readonly unidad = input.required<string>();
  readonly semanas = input.required<readonly Semana[]>();

  protected readonly activa = signal<number | null>(null);
  private readonly maximo = computed(() => Math.max(1, ...this.semanas().map((s) => s.cantidad)));
  protected readonly total = computed(() => this.semanas().reduce((n, s) => n + s.cantidad, 0));
  protected readonly descripcion = computed(
    () => `${this.titulo()}. ${this.semanas().map((s) => `semana del ${this.larga(s.desde)}: ${s.cantidad}`).join('; ')}.`,
  );

  protected alto(n: number): number {
    return (n / this.maximo()) * 100;
  }

  /** Con 12 semanas no caben todas las fechas: una de cada tres, contando desde la actual. */
  protected rotulo(i: number): boolean {
    return (this.semanas().length - 1 - i) % 3 === 0;
  }

  /** «6 dic» (la fecha llega como AAAA-MM-DD, en UTC) */
  protected corta(iso: string): string {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  protected larga(iso: string): string {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
}
