import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { leerProblema } from '../cuenta/formulario';
import { AdminApi, ResumenAdmin } from './admin-api';
import { GraficoSemanas } from './grafico-semanas';

interface Parte {
  nombre: string;
  cantidad: number;
}

/**
 * /admin (Resumen, inicio del módulo de administración): el negocio y las cuentas, no el contenido.
 * Cuentas (total, activas y desactivadas, por rol y por forma de entrar), altas recientes, altas y sesiones
 * por semana, las suscripciones vigentes de verdad (manuales o de la pasarela) y el espacio de Ingresos vacío
 * hasta que se conecte la pasarela de pago: ninguna cifra inventada.
 */
@Component({
  selector: 'app-admin-resumen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, GraficoSemanas],
  styleUrls: ['../cuenta/cuenta.css', './admin.css'],
  template: `
    <section class="pagina admin">
      <header class="encabezado">
        <div class="titulos">
          <h1 class="titulo-gigante">Resumen</h1>
          <p class="subtitulo">Las cuentas de Da Capo, cuántas se dan de alta y cuánto se usa la app.</p>
        </div>
        <div class="acciones-cabeza">
          <a class="boton-secundario" routerLink="/admin/usuarios">Gestionar usuarios</a>
        </div>
      </header>

      @if (error(); as e) {
        <div class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></div>
        <button type="button" class="boton-secundario reintentar" (click)="cargar()">Reintentar</button>
      } @else if (datos(); as d) {
        <section class="bloque" aria-labelledby="t-cuentas">
          <h2 class="titulo-bloque" id="t-cuentas">Cuentas</h2>
          <div class="rejilla">
            <article class="tarjeta superficie principal">
              <p class="rotulo">Cuentas en total</p>
              <p class="cifra-grande">{{ n(d.cuentas.total) }}</p>
              <div class="reparto" aria-hidden="true">
                <span class="tramo activo" [style.flex-grow]="d.cuentas.activas"></span>
                <span class="tramo" [style.flex-grow]="d.cuentas.desactivadas"></span>
              </div>
              <dl class="pares">
                <div><dt><span class="punto activo" aria-hidden="true"></span>Activas</dt><dd>{{ n(d.cuentas.activas) }}</dd></div>
                <div><dt><span class="punto" aria-hidden="true"></span>Desactivadas</dt><dd>{{ n(d.cuentas.desactivadas) }}</dd></div>
              </dl>
            </article>
            <article class="tarjeta superficie">
              <p class="rotulo">Altas en 7 días</p>
              <p class="cifra">{{ n(d.cuentas.altas7Dias) }}</p>
              <p class="rotulo segundo">Altas en 30 días</p>
              <p class="cifra">{{ n(d.cuentas.altas30Dias) }}</p>
            </article>
            <article class="tarjeta superficie">
              <h3 class="titulo-tarjeta">Por rol</h3>
              <ul class="partes">
                @for (p of porRol(d); track p.nombre) {
                  <li>
                    <span class="parte-nombre">{{ p.nombre }}</span>
                    <span class="parte-cifra">{{ n(p.cantidad) }}</span>
                    <span class="parte-barra" aria-hidden="true"><span [style.width.%]="pct(p.cantidad, d.cuentas.total)"></span></span>
                  </li>
                }
              </ul>
            </article>
            <article class="tarjeta superficie">
              <h3 class="titulo-tarjeta">Cómo entran</h3>
              <ul class="partes">
                @for (p of porAcceso(d); track p.nombre) {
                  <li>
                    <span class="parte-nombre">{{ p.nombre }}</span>
                    <span class="parte-cifra">{{ n(p.cantidad) }}</span>
                    <span class="parte-barra" aria-hidden="true"><span [style.width.%]="pct(p.cantidad, d.cuentas.total)"></span></span>
                  </li>
                }
              </ul>
            </article>
          </div>
        </section>

        <section class="bloque" aria-labelledby="t-actividad">
          <h2 class="titulo-bloque" id="t-actividad">Altas y actividad</h2>
          <div class="rejilla graficos">
            <article class="tarjeta superficie">
              <app-grafico-semanas id="altas" titulo="Altas por semana" unidad="Altas"
                                   nota="Cuentas nuevas por semana, de lunes a domingo." [semanas]="d.altasPorSemana" />
            </article>
            <article class="tarjeta superficie">
              <app-grafico-semanas id="sesiones" titulo="Sesiones iniciadas por semana" unidad="Sesiones"
                                   nota="Cada ingreso con contraseña o con Google, cada registro y cada cambio de contraseña abre una sesión."
                                   [semanas]="d.actividad.sesionesPorSemana" />
            </article>
          </div>
          <dl class="uso">
            <div class="tarjeta superficie"><dt>Cuentas que usaron la app en 7 días</dt><dd class="cifra">{{ n(d.actividad.cuentasConUso7Dias) }}</dd></div>
            <div class="tarjeta superficie"><dt>Cuentas que usaron la app en 30 días</dt><dd class="cifra">{{ n(d.actividad.cuentasConUso30Dias) }}</dd></div>
          </dl>
        </section>

        <section class="bloque" aria-labelledby="t-suscripciones">
          <div class="cabeza-bloque">
            <h2 class="titulo-bloque" id="t-suscripciones">Suscripciones</h2>
            <a class="enlace-bloque" routerLink="/admin/suscripciones">Ver y gestionar las suscripciones</a>
          </div>
          <div class="rejilla">
            <article class="tarjeta superficie principal">
              <p class="rotulo">Suscripciones activas</p>
              <p class="cifra-grande">{{ n(d.suscripciones.vigentes) }}</p>
              <p class="nota">Vigentes hoy: activas y dentro de sus fechas.</p>
            </article>
            <article class="tarjeta superficie">
              <h3 class="titulo-tarjeta">Por origen</h3>
              <ul class="partes">
                @for (p of porOrigen(d); track p.nombre) {
                  <li>
                    <span class="parte-nombre">{{ p.nombre }}</span>
                    <span class="parte-cifra">{{ n(p.cantidad) }}</span>
                    <span class="parte-barra" aria-hidden="true"><span [style.width.%]="pct(p.cantidad, d.suscripciones.vigentes)"></span></span>
                  </li>
                }
              </ul>
            </article>
          </div>
        </section>

        <section class="bloque" aria-labelledby="t-ingresos">
          <h2 class="titulo-bloque" id="t-ingresos">Ingresos</h2>
          <div class="ingresos">
            <p class="vacio-ingresos">Se activará cuando esté conectada la pasarela de pago.</p>
            <ul class="rejilla pendientes">
              @for (p of pendientes; track p) {
                <li class="pendiente"><span class="rotulo">{{ p }}</span><span class="sin-dato">Sin datos todavía</span></li>
              }
            </ul>
          </div>
        </section>
      } @else {
        <div class="esqueleto-resumen" aria-hidden="true"><div></div><div></div><div></div><div></div></div>
        <p class="sr-only" role="status">Cargando el resumen…</p>
      }
    </section>
  `,
  styles: `
    .bloque {
      display: grid;
      gap: 16px;
    }
    .titulo-bloque {
      margin: 0;
      font-size: 24px;
      font-weight: 800;
      line-height: 1.2;
    }
    .rejilla {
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
      min-width: 0;
      padding: 24px;
      border-radius: 24px;
    }
    .principal {
      gap: 10px;
    }
    .rotulo,
    .titulo-tarjeta {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.3;
    }
    .rotulo.segundo {
      margin-top: 12px;
    }
    .cifra,
    .cifra-grande {
      margin: 0;
      font-weight: 900;
      line-height: 1;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }
    .cifra {
      font-size: clamp(32px, 3.2vw, 44px);
    }
    .cifra-grande {
      font-size: clamp(56px, 6vw, 88px);
    }
    .reparto {
      display: flex;
      gap: 2px;
      height: 10px;
      margin-top: 4px;
      border-radius: 999px;
      overflow: hidden;
      background: color-mix(in srgb, currentColor 12%, transparent);
    }
    .tramo {
      flex-basis: 0;
      background: color-mix(in srgb, currentColor 35%, transparent);
    }
    .tramo.activo {
      background: var(--dc-ambar);
    }
    .pares {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 24px;
      margin: 0;
    }
    .pares div {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .pares dt {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--tema-superficie-suave);
    }
    .pares dd {
      margin: 0;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .punto {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 2px currentColor;
    }
    .punto.activo {
      background: var(--dc-ambar);
      box-shadow: none;
    }
    .partes {
      display: grid;
      gap: 12px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }
    .partes li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 4px 12px;
    }
    .parte-nombre {
      overflow-wrap: anywhere;
    }
    .parte-cifra {
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .parte-barra {
      grid-column: 1 / -1;
      height: 6px;
      border-radius: 999px;
      background: color-mix(in srgb, currentColor 12%, transparent);
      overflow: hidden;
    }
    .parte-barra span {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: var(--dc-ambar);
    }
    .graficos {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .uso {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      margin: 0;
    }
    .uso dt {
      font-weight: 700;
      line-height: 1.3;
    }
    .uso dd {
      margin: 4px 0 0;
    }
    .cabeza-bloque {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px 24px;
    }
    .enlace-bloque {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    .enlace-bloque:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 2px;
    }
    .nota {
      margin: 0;
      color: var(--tema-superficie-suave);
    }
    .ingresos {
      display: grid;
      gap: 16px;
      padding: 24px;
      border: 2px dashed color-mix(in srgb, currentColor 45%, transparent);
      border-radius: 24px;
    }
    .vacio-ingresos {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
    }
    .pendiente {
      display: grid;
      gap: 6px;
      padding: 16px 0 0;
      border-top: 1px solid color-mix(in srgb, currentColor 25%, transparent);
    }
    .sin-dato {
      opacity: 0.8;
    }
    .reintentar {
      justify-self: start;
    }
    .esqueleto-resumen {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
    }
    .esqueleto-resumen div {
      height: 160px;
      border-radius: 24px;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    @media (max-width: 1279px) {
      .rejilla,
      .esqueleto-resumen {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .graficos {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    @media (max-width: 767px) {
      .rejilla,
      .uso,
      .esqueleto-resumen {
        grid-template-columns: minmax(0, 1fr);
      }
      .pendientes {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .tarjeta,
      .ingresos {
        padding: 20px;
      }
    }
  `,
})
export class AdminResumen implements OnInit {
  private readonly api = inject(AdminApi);
  protected readonly datos = signal<ResumenAdmin | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly pendientes = ['Ingresos del mes', 'Ingresos del año', 'Cobros fallidos', 'Reembolsos'];
  private readonly numero = new Intl.NumberFormat('es');

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.error.set(null);
    try {
      this.datos.set(await this.api.resumen());
    } catch (e) {
      const p = leerProblema(e);
      this.error.set(
        p.estado === 403
          ? 'Tu cuenta ya no tiene permiso de administración. Si te lo han cambiado, sal y vuelve a ingresar.'
          : `No se ha podido cargar el resumen. ${p.mensaje}`,
      );
    }
  }

  protected porRol(d: ResumenAdmin): Parte[] {
    return [
      { nombre: 'Estudiantes', cantidad: d.cuentas.estudiantes },
      { nombre: 'Docentes', cantidad: d.cuentas.profesores },
      { nombre: 'Administración', cantidad: d.cuentas.admins },
    ];
  }

  protected porOrigen(d: ResumenAdmin): Parte[] {
    return [
      { nombre: 'Manuales (activadas en el panel)', cantidad: d.suscripciones.manuales },
      { nombre: 'De la pasarela de pago', cantidad: d.suscripciones.pasarela },
    ];
  }

  protected porAcceso(d: ResumenAdmin): Parte[] {
    return [
      { nombre: 'Solo con contraseña', cantidad: d.accesos.soloContrasena },
      { nombre: 'Solo con Google', cantidad: d.accesos.soloGoogle },
      { nombre: 'Con las dos', cantidad: d.accesos.ambos },
    ];
  }

  protected n(v: number): string {
    return this.numero.format(v);
  }

  protected pct(v: number, total: number): number {
    return total > 0 ? (v / total) * 100 : 0;
  }
}
