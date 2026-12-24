import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DESTINO_CTA } from '../../contenido';
import { Plan, SuscripcionApi, precio } from '../../datos/suscripcion-api';
import { disponible } from '../../lanzamiento';
import { Pagos } from '../../datos/pagos';
import { Sesion } from '../../sesion/sesion';
import { leerProblema } from '../cuenta/formulario';
import { PLANES } from './contenido-sitio';

/**
 * /planes — la suscripción al plan de piano en sus periodos, leídos de la base (GET /api/planes) con sus
 * precios configurados: mientras valgan 0 se lee «[precio por definir]», sin cifras inventadas. Todavía no hay
 * cobro: «Suscribirme» está deshabilitado con «Próximamente». Ni pasarela ni datos de tarjeta en esta página.
 */
@Component({
  selector: 'app-planes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina" aria-labelledby="titulo-planes">
      <header class="cabecera">
        <div class="linea">
          <p class="etiqueta">Suscripción</p>
          <span class="insignia-prueba">[texto provisional]</span>
        </div>
        <h1 id="titulo-planes" class="titulo-gigante">Planes</h1>
        <p class="resumen">{{ planes.resumen }}</p>
      </header>

      <p class="aviso" role="note">
        <strong>Precios no definitivos.</strong> {{ planes.aviso }}
      </p>

      @if (error()) {
        <div class="estado-planes" role="alert">
          <p>No se han podido cargar los planes. Comprueba tu conexión.</p>
          <button type="button" class="boton-secundario" (click)="cargar()">Reintentar</button>
        </div>
      } @else if (lista(); as l) {
        @if (l.length === 0) {
          <p class="estado-planes">Todavía no hay planes publicados.</p>
        } @else {
          <ul class="periodos" aria-label="Periodos de pago">
            @for (p of l; track p.id) {
              <li class="periodo superficie">
                <h2 class="nombre">{{ p.nombre }}</h2>
                <p class="precio">
                  <span class="cifra" [class.por-definir]="!p.precioCentavos">{{ precio(p.precioCentavos, p.moneda) }}</span>
                  <span class="cada">{{ planes.periodos[p.periodicidad].cada }}</span>
                </p>
                <p class="detalle texto-suave">{{ planes.periodos[p.periodicidad].detalle }}</p>
                <dl class="extras">
                  <div>
                    <dt>Descuento</dt>
                    <dd>{{ p.descuentoPorcentaje ? p.descuentoPorcentaje + ' %' : '[por definir]' }}</dd>
                  </div>
                  <div>
                    <dt>Inscripción única</dt>
                    <dd>{{ p.inscripcionCentavos ? precio(p.inscripcionCentavos, p.moneda) : '[por definir]' }}</dd>
                  </div>
                </dl>
                @if (p.precioCentavos) {
                  <button type="button" class="suscribirme" [attr.aria-describedby]="'pago-' + p.id"
                          [attr.aria-disabled]="pagando() === p.id" (click)="pagar(p)">
                    {{ pagando() === p.id ? 'Abriendo el pago…' : 'Suscribirme' }}
                  </button>
                  <p class="pronto" [id]="'pago-' + p.id" role="status">
                    {{ mensajes()[p.id] ?? 'Con tarjeta de crédito o débito, PayPal, Apple Pay o Google Pay.' }}
                  </p>
                } @else {
                  <button type="button" class="suscribirme" disabled [attr.aria-describedby]="'pronto-' + p.id">
                    Suscribirme
                  </button>
                  <p class="pronto" [id]="'pronto-' + p.id">Próximamente: el pago en línea todavía no está abierto.</p>
                }
              </li>
            }
          </ul>
          <p class="moneda texto-suave">Precios en dólares estadounidenses (USD).</p>
        }
      } @else {
        <div class="periodos" aria-hidden="true">
          @for (n of [1, 2, 3]; track n) { <div class="periodo superficie esqueleto"></div> }
        </div>
        <p class="sr-only" role="status">Cargando los planes…</p>
      }

      <div class="incluye">
        <h2 class="titulo-seccion">Todos los periodos incluyen</h2>
        <ul class="lista">
          @for (b of planes.incluye; track b) {
            <li>{{ b }}</li>
          }
        </ul>
        <a class="boton-principal" [routerLink]="destino">{{ planes.textoBoton }}</a>
      </div>
    </section>
  `,
  styles: `
    .cabecera {
      display: grid;
      gap: 16px;
    }
    .linea {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 16px;
    }
    .resumen {
      margin: 8px 0 0;
      max-width: 28ch;
      font-family: var(--font-serif);
      font-style: italic;
      font-size: clamp(26px, 3.2vw, 40px);
      line-height: 1.15;
      text-wrap: balance;
    }
    .aviso {
      margin: 48px 0 0;
      max-width: 68ch;
      padding: 18px 22px;
      border-left: 4px solid var(--dc-ambar);
      border-radius: 4px 16px 16px 4px;
      background: var(--tema-superficie);
      color: var(--tema-superficie-texto);
      font-size: 17px;
    }
    .periodos {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
      margin: 40px 0 0;
      padding: 0;
      list-style: none;
    }
    .periodo {
      display: grid;
      align-content: start;
      gap: 12px;
      padding: 32px;
    }
    .nombre {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
    }
    .precio {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 10px;
      margin: 0;
    }
    .cifra {
      font-weight: 900;
      font-size: clamp(44px, 5vw, 64px);
      line-height: 1;
      letter-spacing: -0.04em;
    }
    .cada {
      font-size: 17px;
      font-weight: 500;
    }
    .detalle {
      margin: 0;
      font-size: 16px;
    }
    .por-definir {
      font-size: clamp(28px, 3vw, 36px);
      letter-spacing: -0.02em;
    }
    .extras {
      display: grid;
      gap: 6px;
      margin: 4px 0 0;
      font-size: 16px;
    }
    .extras div {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 4px 12px;
      padding-top: 6px;
      border-top: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    }
    .extras dt {
      font-weight: 600;
    }
    .extras dd {
      margin: 0;
    }
    /* deshabilitado hasta conectar el cobro: se ve apagado, con su motivo en texto debajo */
    .suscribirme {
      min-height: 56px;
      margin-top: 8px;
      padding: 0 26px;
      border: 2px dashed currentColor;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 700;
      opacity: 0.7;
      cursor: not-allowed;
    }
    .pronto {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
    }
    .moneda {
      margin: 16px 0 0;
      font-size: 15px;
    }
    .estado-planes {
      display: grid;
      justify-items: start;
      gap: 16px;
      margin: 40px 0 0;
      font-size: 18px;
    }
    .estado-planes p {
      margin: 0;
    }
    .boton-secundario {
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
    .boton-secundario:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 2px;
    }
    .esqueleto {
      min-height: 320px;
      opacity: 0.5;
    }
    .incluye {
      display: grid;
      justify-items: start;
      gap: 24px;
      margin-top: 72px;
    }
    .lista {
      display: grid;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
      max-width: 60ch;
    }
    .lista li {
      position: relative;
      padding-left: 30px;
    }
    /* marca de la lista: un punto en el color de la forma del tema */
    .lista li::before {
      content: '';
      position: absolute;
      left: 4px;
      top: 0.55em;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--tema-forma);
    }
    @media (max-width: 1023px) {
      .periodos {
        grid-template-columns: 1fr;
        gap: 16px;
      }
      .periodo {
        padding: 24px 28px;
      }
    }
    @media (max-width: 767px) {
      .aviso {
        margin-top: 32px;
      }
      .incluye {
        margin-top: 56px;
      }
      .boton-principal {
        width: 100%;
        justify-content: center;
        box-sizing: border-box;
      }
    }
  `,
})
export class Planes implements OnInit {
  private readonly api = inject(SuscripcionApi);
  protected readonly planes = PLANES;
  protected readonly destino = DESTINO_CTA;
  protected readonly precio = precio;
  private readonly pagos = inject(Pagos);
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  /** id del plan cuyo pago se está abriendo */
  protected readonly pagando = signal<string | null>(null);
  /** aviso por plan (error o pago recibido) */
  protected readonly mensajes = signal<Partial<Record<string, string>>>({});
  /** null mientras carga */
  protected readonly lista = signal<Plan[] | null>(null);
  protected readonly error = signal(false);

  ngOnInit(): void {
    void this.cargar();
  }

  /** Sin sesión, a ingresar (y vuelve aquí); con sesión, abre el cobro de Paddle con el precio de la base. */
  protected async pagar(p: Plan): Promise<void> {
    if (this.pagando()) return;
    if (this.sesion.estado() !== 'con-sesion') {
      await this.router.navigate(['/ingresar'], { queryParams: { volver: '/planes' } });
      return;
    }
    this.pagando.set(p.id);
    this.avisar(p.id, null);
    try {
      const cobro = await this.pagos.cobrar(p.id);
      await this.pagos.abrir(cobro, () =>
        this.avisar(p.id, 'Pago recibido. Tu acceso se activa en cuanto Paddle lo confirme, normalmente en segundos.'),
      );
    } catch (e) {
      const problema = leerProblema(e);
      this.avisar(p.id, problema.estado ? problema.mensaje : 'No hemos podido abrir el pago. Inténtalo de nuevo en unos minutos.');
    } finally {
      this.pagando.set(null);
    }
  }

  private avisar(plan: string, texto: string | null): void {
    this.mensajes.update((m) => {
      const { [plan]: _anterior, ...resto } = m;
      return texto ? { ...resto, [plan]: texto } : resto;
    });
  }

  protected async cargar(): Promise<void> {
    this.error.set(false);
    this.lista.set(null);
    try {
      const { planes } = await firstValueFrom(this.api.planes());
      // solo los instrumentos abiertos (lanzamiento.ts): hoy, el piano
      this.lista.set(planes.filter((p) => disponible(p.instrumento) && p.periodicidad in PLANES.periodos));
    } catch {
      this.error.set(true);
    }
  }
}
