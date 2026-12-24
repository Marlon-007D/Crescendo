import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AprendizajeApi, MiProgresoDatos } from '../../datos/aprendizaje-api';
import { leerProblema } from '../cuenta/formulario';

/**
 * /estudiante/progreso: la racha de días seguidos con al menos una clase vista, la mejor racha, los días con
 * actividad en los últimos 30, el total y las 30 últimas clases vistas, agrupadas por día. Los días se cuentan
 * en la zona horaria del navegador.
 */
@Component({
  selector: 'app-mi-progreso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina progreso">
      <h1 class="titulo-gigante">Mi progreso</h1>
      <div [attr.aria-busy]="cargando()">
        @if (error(); as e) {
          <div class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></div>
          <button type="button" class="boton-secundario" (click)="cargar()">Reintentar</button>
        } @else if (datos(); as d) {
          <ul class="cifras">
            <li class="superficie">
              <span class="cifra">{{ d.rachaDias }}</span>
              <span class="rotulo">{{ d.rachaDias === 1 ? 'día seguido' : 'días seguidos' }}</span>
            </li>
            <li class="superficie">
              <span class="cifra">{{ d.mejorRacha }}</span>
              <span class="rotulo">mejor racha</span>
            </li>
            <li class="superficie">
              <span class="cifra">{{ d.diasActivos30 }}</span>
              <span class="rotulo">días con práctica en 30 días</span>
            </li>
            <li class="superficie">
              <span class="cifra">{{ d.totalVistas }}</span>
              <span class="rotulo">{{ d.totalVistas === 1 ? 'clase vista' : 'clases vistas' }}</span>
            </li>
          </ul>
          <p class="animo">{{ animo(d) }}</p>

          <h2 class="subtitulo-seccion">Últimas clases vistas</h2>
          @if (d.historial.length === 0) {
            <div class="vacio superficie">
              <p>Todavía no has marcado ninguna clase como vista.</p>
              <a class="boton-principal" routerLink="/estudiante/explorar">Explorar cursos</a>
            </div>
          } @else {
            @for (g of dias(d); track g.dia) {
              <h3 class="dia">{{ g.dia }}</h3>
              <ul class="historial">
                @for (e of g.entradas; track e.claseId) {
                  <li>
                    <a [routerLink]="['/estudiante/clases', e.claseId]">{{ e.claseTitulo }}</a>
                    <span class="curso"> · {{ e.cursoTitulo }}</span>
                  </li>
                }
              </ul>
            }
          }
        } @else {
          <p role="status">Cargando tu progreso…</p>
        }
      </div>
    </section>
  `,
  styles: `
    .cifras {
      list-style: none;
      padding: 0;
      margin: 24px 0 8px;
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    }
    .cifras li {
      padding: 20px;
      border-radius: 20px;
      display: grid;
      gap: 4px;
    }
    .cifra {
      font-size: 44px;
      font-weight: 800;
      line-height: 1;
    }
    .rotulo {
      font-size: 15px;
    }
    .animo {
      margin: 8px 0 32px;
      font-size: 17px;
    }
    .subtitulo-seccion {
      font-size: 26px;
      margin: 0 0 8px;
    }
    .dia {
      font-size: 16px;
      margin: 20px 0 6px;
      text-transform: capitalize;
    }
    .historial {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 6px;
    }
    .historial a {
      font-weight: 600;
      color: inherit;
    }
    .vacio {
      padding: 24px;
      border-radius: 20px;
      display: grid;
      gap: 12px;
      justify-items: start;
    }
  `,
})
export class MiProgreso implements OnInit {
  private readonly api = inject(AprendizajeApi);
  protected readonly datos = signal<MiProgresoDatos | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly cargando = signal(true);

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.datos.set(await this.api.miProgreso());
    } catch (e) {
      this.error.set(`No se ha podido cargar tu progreso. ${leerProblema(e).mensaje}`);
    } finally {
      this.cargando.set(false);
    }
  }

  protected animo(d: MiProgresoDatos): string {
    if (d.totalVistas === 0) return 'Marca tu primera clase como vista para empezar tu racha.';
    if (d.rachaDias === 0) return 'Ve una clase hoy para empezar una racha nueva.';
    if (d.rachaDias >= d.mejorRacha && d.rachaDias > 1) return '¡Es tu mejor racha! Sigue así.';
    return 'Ve una clase hoy para que tu racha siga creciendo.';
  }

  /** El historial agrupado por día, en el orden en que llega (lo más reciente primero). */
  protected dias(d: MiProgresoDatos): { dia: string; entradas: MiProgresoDatos['historial'] }[] {
    return agruparPorDia(d.historial);
  }
}

export function agruparPorDia<T extends { cuando: string }>(lista: T[]): { dia: string; entradas: T[] }[] {
  const grupos: { dia: string; entradas: T[] }[] = [];
  for (const e of lista) {
    const dia = new Date(e.cuando).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    const ultimo = grupos.at(-1);
    if (ultimo?.dia === dia) ultimo.entradas.push(e);
    else grupos.push({ dia, entradas: [e] });
  }
  return grupos;
}
