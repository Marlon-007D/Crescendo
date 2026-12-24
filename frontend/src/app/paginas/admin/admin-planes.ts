import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { leerProblema } from '../cuenta/formulario';
import { AdminApi, PlanAdmin } from './admin-api';

/** Lo que se está escribiendo en la tarjeta de un plan (texto, como en los campos). */
interface Borrador {
  precio: string;
  inscripcion: string;
  descuento: string;
  activo: boolean;
}

const MAXIMO_CENTAVOS = 10_000_000;
const NOMBRES_PERIODO: Record<string, string> = { MENSUAL: 'cada mes', TRIMESTRAL: 'cada 3 meses', ANUAL: 'cada año' };

/** "29.99" o "29,99" a centavos; null si no es un monto válido (hasta 2 decimales, sin negativos). */
export function aCentavos(texto: string): number | null {
  const t = texto.trim().replace(',', '.');
  if (t === '') return 0;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
  const [entero, decimales = ''] = t.split('.');
  const centavos = Number(entero) * 100 + Number(decimales.padEnd(2, '0'));
  return centavos <= MAXIMO_CENTAVOS ? centavos : null;
}

/** 2999 → "29.99"; 0 → "" (sin definir). */
export function aTexto(centavos: number | undefined): string {
  if (!centavos) return '';
  return `${Math.trunc(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;
}

/**
 * /admin/planes: el precio, la inscripción, el descuento informativo y si se ofrece cada plan. Los precios se
 * guardan en centavos en la tabla plan y la página pública /planes los lee de ahí; mientras un precio vale 0,
 * la web lo muestra como "por definir". Cambiar un plan no toca las suscripciones que ya existen.
 */
@Component({
  selector: 'app-admin-planes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../cuenta/cuenta.css', './admin.css'],
  template: `
    <section class="pagina admin">
      <header class="encabezado">
        <div class="titulos">
          <h1 class="titulo-gigante">Planes</h1>
          <p class="subtitulo">
            Pon el precio de cada plan en USD. Mientras un precio esté vacío, la página Planes lo muestra como
            «por definir». Los cambios no tocan las suscripciones que ya existen.
          </p>
        </div>
      </header>

      <p class="anuncio" role="status" [hidden]="!anuncio()">
        <span class="ok" aria-hidden="true">✓</span><span>{{ anuncio() }}</span>
      </p>

      <div [attr.aria-busy]="cargando()">
        @if (error(); as e) {
          <div class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></div>
          <button type="button" class="boton-secundario reintentar" (click)="cargar()">Reintentar</button>
        } @else if (cargando() && planes().length === 0) {
          <p role="status">Cargando planes…</p>
        } @else if (planes().length === 0) {
          <p class="vacio-lista">No hay planes en la base.</p>
        } @else {
          <ul class="lista-planes">
            @for (p of planes(); track p.id) {
              <li>
                <form class="plan superficie" novalidate (submit)="guardar($event, p)" [attr.aria-labelledby]="'plan-' + p.id">
                  <h2 class="plan-titulo" [id]="'plan-' + p.id">
                    {{ p.nombre }} <span class="plan-sub">· {{ p.instrumento }} · {{ periodo(p) }}</span>
                  </h2>
                  <div class="plan-campos">
                    <div class="campo" [class.invalido]="errores()[p.id + ':precio']">
                      <label [for]="p.id + '-precio'">Precio (USD)</label>
                      <input [id]="p.id + '-precio'" inputmode="decimal" autocomplete="off" placeholder="Por definir"
                             [value]="borrador(p).precio" (input)="cambiar(p, 'precio', $event)"
                             [attr.aria-invalid]="errores()[p.id + ':precio'] ? true : null" />
                      @if (errores()[p.id + ':precio']; as e) { <p class="error-campo">{{ e }}</p> }
                    </div>
                    <div class="campo" [class.invalido]="errores()[p.id + ':inscripcion']">
                      <label [for]="p.id + '-inscripcion'">Inscripción (USD)</label>
                      <input [id]="p.id + '-inscripcion'" inputmode="decimal" autocomplete="off" placeholder="Sin inscripción"
                             [value]="borrador(p).inscripcion" (input)="cambiar(p, 'inscripcion', $event)"
                             [attr.aria-invalid]="errores()[p.id + ':inscripcion'] ? true : null" />
                      @if (errores()[p.id + ':inscripcion']; as e) { <p class="error-campo">{{ e }}</p> }
                    </div>
                    <div class="campo" [class.invalido]="errores()[p.id + ':descuento']">
                      <label [for]="p.id + '-descuento'">Descuento (%)</label>
                      <input [id]="p.id + '-descuento'" inputmode="numeric" autocomplete="off" placeholder="Ninguno"
                             [value]="borrador(p).descuento" (input)="cambiar(p, 'descuento', $event)"
                             [attr.aria-invalid]="errores()[p.id + ':descuento'] ? true : null" />
                      @if (errores()[p.id + ':descuento']; as e) {
                        <p class="error-campo">{{ e }}</p>
                      } @else {
                        <p class="ayuda-campo">Solo se muestra; no cambia el precio.</p>
                      }
                    </div>
                  </div>
                  <label class="plan-activo">
                    <input type="checkbox" [checked]="borrador(p).activo" (change)="cambiarActivo(p, $event)" />
                    Se ofrece en la página Planes
                  </label>
                  @if (errores()[p.id]; as e) {
                    <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></p>
                  }
                  <div class="botones">
                    <button type="submit" class="boton-principal" [attr.aria-disabled]="guardando() === p.id">
                      {{ guardando() === p.id ? 'Guardando…' : 'Guardar' }}
                    </button>
                  </div>
                </form>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    .lista-planes {
      list-style: none;
      padding: 0;
      margin: 1.5rem 0 0;
      display: grid;
      gap: 1rem;
    }
    .plan {
      padding: 1.25rem;
      border-radius: 1rem;
    }
    .plan-titulo {
      margin: 0 0 1rem;
      font-size: 1.25rem;
    }
    .plan-sub {
      font-weight: 400;
      opacity: 0.75;
      text-transform: capitalize;
    }
    .plan-campos {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    }
    .plan-activo {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 1rem 0;
    }
    .plan-activo input {
      width: 1.25rem;
      height: 1.25rem;
    }
  `,
})
export class AdminPlanes implements OnInit {
  private readonly api = inject(AdminApi);

  protected readonly planes = signal<PlanAdmin[]>([]);
  protected readonly borradores = signal<Record<string, Borrador>>({});
  protected readonly errores = signal<Record<string, string>>({});
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly guardando = signal<string | null>(null);
  protected readonly anuncio = signal('');

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const { planes } = await this.api.planes();
      this.planes.set(planes);
      this.borradores.set(Object.fromEntries(planes.map((p) => [p.id, this.desde(p)])));
    } catch (e) {
      this.error.set(`No se han podido cargar los planes. ${leerProblema(e).mensaje}`);
    } finally {
      this.cargando.set(false);
    }
  }

  protected borrador(p: PlanAdmin): Borrador {
    return this.borradores()[p.id] ?? this.desde(p);
  }

  protected periodo(p: PlanAdmin): string {
    return NOMBRES_PERIODO[p.periodicidad ?? ''] ?? `cada ${p.meses} meses`;
  }

  protected cambiar(p: PlanAdmin, campo: 'precio' | 'inscripcion' | 'descuento', ev: Event): void {
    const texto = (ev.target as HTMLInputElement).value;
    this.borradores.update((b) => ({ ...b, [p.id]: { ...this.borrador(p), [campo]: texto } }));
    this.quitarError(`${p.id}:${campo}`);
    this.anuncio.set('');
  }

  protected cambiarActivo(p: PlanAdmin, ev: Event): void {
    const activo = (ev.target as HTMLInputElement).checked;
    this.borradores.update((b) => ({ ...b, [p.id]: { ...this.borrador(p), activo } }));
    this.anuncio.set('');
  }

  protected async guardar(ev: Event, p: PlanAdmin): Promise<void> {
    ev.preventDefault();
    if (this.guardando()) return;
    const b = this.borrador(p);
    const precio = aCentavos(b.precio);
    const inscripcion = aCentavos(b.inscripcion);
    const descuentoTexto = b.descuento.trim().replace('%', '');
    const descuento = descuentoTexto === '' ? null : Number(descuentoTexto);
    const errores: Record<string, string> = {};
    if (precio === null) errores[`${p.id}:precio`] = 'Escribe un monto como 29.99 (máximo 100000).';
    if (inscripcion === null) errores[`${p.id}:inscripcion`] = 'Escribe un monto como 15 o déjalo vacío.';
    if (descuento !== null && !(Number.isInteger(descuento) && descuento >= 1 && descuento <= 99)) {
      errores[`${p.id}:descuento`] = 'Escribe un número entero de 1 a 99 o déjalo vacío.';
    }
    this.errores.update((e) => {
      const limpio = Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(p.id)));
      return { ...limpio, ...errores };
    });
    if (Object.keys(errores).length > 0 || precio === null || inscripcion === null) return;

    this.guardando.set(p.id);
    this.anuncio.set('');
    try {
      const nuevo = await this.api.editarPlan(p.id, {
        precioCentavos: precio, inscripcionCentavos: inscripcion, descuentoPorcentaje: descuento, activo: b.activo,
      });
      this.planes.update((l) => l.map((x) => (x.id === nuevo.id ? nuevo : x)));
      this.borradores.update((m) => ({ ...m, [nuevo.id]: this.desde(nuevo) }));
      this.anuncio.set(`Guardado el plan ${nuevo.nombre} de ${nuevo.instrumento}.`);
    } catch (e) {
      const problema = leerProblema(e);
      this.errores.update((m) => ({ ...m, [p.id]: `No se ha podido guardar. ${problema.mensaje}` }));
    } finally {
      this.guardando.set(null);
    }
  }

  private desde(p: PlanAdmin): Borrador {
    return {
      precio: aTexto(p.precioCentavos),
      inscripcion: aTexto(p.inscripcionCentavos),
      descuento: p.descuentoPorcentaje ? String(p.descuentoPorcentaje) : '',
      activo: p.activo !== false,
    };
  }

  private quitarError(clave: string): void {
    this.errores.update((e) => {
      const { [clave]: _quitado, ...resto } = e;
      return resto;
    });
  }
}
