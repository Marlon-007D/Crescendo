import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, inject, signal, viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Params, Router } from '@angular/router';
import { errorCorreo, leerProblema, valor } from '../cuenta/formulario';
import {
  AdminApi, EstadoSuscripcionAdmin, FiltroSuscripciones, PaginaSuscripciones, PlanAdmin, SuscripcionAdmin,
} from './admin-api';
import { paginasVisibles } from './paginas-visibles';

type Accion =
  | { tipo: 'activar'; correo: string; plan: PlanAdmin; hasta: Date }
  | { tipo: 'cancelar'; s: SuscripcionAdmin };

const ESTADOS: readonly EstadoSuscripcionAdmin[] = ['vigente', 'programada', 'vencida', 'cancelada', 'pendiente'];
const NOMBRES_ESTADO: Record<EstadoSuscripcionAdmin, string> = {
  vigente: 'Vigente', programada: 'Programada', vencida: 'Vencida', cancelada: 'Cancelada', pendiente: 'Pendiente',
};
/** Seis columnas junto al menú: tabla desde 1280 px, tarjetas por debajo */
const ANCHO_TABLA = '(min-width: 1280px)';

/** ?estado=&plan=&pagina= (la página desde 1). Lo que no vale se ignora; el plan lo comprueba la API. */
function leerFiltro(p: ParamMap): FiltroSuscripciones {
  const estado = p.get('estado') ?? '';
  const plan = p.get('plan') ?? '';
  const pagina = Number.parseInt(p.get('pagina') ?? '', 10);
  return {
    estado: (ESTADOS as readonly string[]).includes(estado) ? (estado as EstadoSuscripcionAdmin) : '',
    plan: plan.length <= 40 ? plan : '',
    pagina: Number.isSafeInteger(pagina) && pagina > 1 ? pagina - 1 : 0,
  };
}

/** Hoy + meses en UTC, como el backend (el día 31 pasa al último día del mes si no existe). */
function sumarMeses(desde: Date, meses: number): Date {
  const d = new Date(desde.getTime());
  const dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return d;
}

/**
 * /admin/suscripciones: todas las suscripciones (10 por página, de la más reciente a la más antigua) con
 * filtros de estado y plan en la URL; y, para un ADMIN, activar una suscripción MANUAL a una cuenta (pruebas,
 * regalos o pagos fuera de la plataforma) o cancelarla, siempre con confirmación en un diálogo. Cada fila dice
 * quién la creó o la canceló y cuándo. Las de la pasarela se gestionarán desde la pasarela cuando exista.
 * Ningún dato de pago: no los hay.
 */
@Component({
  selector: 'app-admin-suscripciones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  styleUrls: ['../cuenta/cuenta.css', './admin.css'],
  template: `
    <section class="pagina admin">
      <header class="encabezado">
        <div class="titulos">
          <h1 class="titulo-gigante">Suscripciones</h1>
          <p class="subtitulo">
            Activa o cancela suscripciones manuales: pruebas, regalos o pagos fuera de la plataforma. Todavía no hay
            cobro en línea.
          </p>
        </div>
        @if (!activando()) {
          <div class="acciones-cabeza">
            <button #botonActivar type="button" class="boton-principal" (click)="abrirActivar()">Activar suscripción</button>
          </div>
        }
      </header>

      <p #anuncioEl class="anuncio" role="status" tabindex="-1" [hidden]="!anuncio()">
        <span class="ok" aria-hidden="true">✓</span><span>{{ anuncio() }}</span>
      </p>

      @if (activando()) {
        <form class="activar superficie" novalidate (submit)="revisar($event)" aria-labelledby="titulo-activar">
          <h2 id="titulo-activar" class="activar-titulo">Activar una suscripción manual</h2>
          <div class="activar-campos">
            <div class="campo" [class.invalido]="errorCorreoCampo()">
              <label for="activar-correo">Correo de la cuenta</label>
              <input #campoCorreo id="activar-correo" type="email" inputmode="email" autocomplete="off" autocapitalize="none"
                     spellcheck="false" maxlength="254" [value]="correo()" (input)="correo.set(valor($event)); errorCorreoCampo.set(null)"
                     [attr.aria-invalid]="errorCorreoCampo() ? true : null"
                     [attr.aria-describedby]="errorCorreoCampo() ? 'activar-correo-error' : 'activar-correo-ayuda'" />
              @if (errorCorreoCampo(); as e) {
                <p class="error-campo" id="activar-correo-error">{{ e }}</p>
              } @else {
                <p class="ayuda-campo" id="activar-correo-ayuda">La cuenta tiene que existir y estar activa.</p>
              }
            </div>
            <div class="campo">
              <label for="activar-plan">Plan</label>
              <select id="activar-plan" (change)="planElegido.set(valor($event))">
                <!-- [selected] y no [value] en la lista: al pintar, [value] llega antes de que existan las opciones -->
                @for (p of planesActivos(); track p.id) {
                  <option [value]="p.id" [selected]="p.id === planElegido()">{{ etiqueta(p) }}</option>
                }
              </select>
            </div>
          </div>
          @if (planesActivos().length === 0) {
            <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>No hay planes activos.</span></p>
          }
          <div class="botones">
            <button type="submit" class="boton-principal" [attr.aria-disabled]="planesActivos().length === 0">Revisar y activar</button>
            <button type="button" class="boton-secundario" (click)="cerrarActivar()">Cancelar</button>
          </div>
        </form>
      }

      <form class="filtros filtros-suscripciones" aria-label="Filtrar suscripciones" (submit)="$event.preventDefault()">
        <div class="campo">
          <label for="filtro-estado">Estado</label>
          <select id="filtro-estado" (change)="filtrar({ estado: $any(valor($event)) })">
            <option value="" [selected]="filtro().estado === ''">Todos</option>
            @for (e of estados; track e) {
              <option [value]="e" [selected]="filtro().estado === e">{{ nombresEstado[e] }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="filtro-plan">Plan</label>
          <select id="filtro-plan" (change)="filtrar({ plan: valor($event) })">
            <option value="" [selected]="filtro().plan === ''">Todos</option>
            @for (p of planes(); track p.id) {
              <option [value]="p.id" [selected]="filtro().plan === p.id">{{ etiqueta(p) }}</option>
            }
          </select>
        </div>
        @if (hayFiltros()) {
          <button type="button" class="boton-secundario limpiar" (click)="limpiar()">Quitar filtros</button>
        }
      </form>

      <div class="resultados" [attr.aria-busy]="cargando()">
        <p class="sr-only" role="status">{{ cargando() ? 'Cargando suscripciones…' : '' }}</p>
        @if (error(); as e) {
          <div class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></div>
          <button type="button" class="boton-secundario reintentar" (click)="cargar()">Reintentar</button>
        } @else if (datos(); as d) {
          @if (d.totalElementos > 0) {
            <p class="resumen" #resumenEl tabindex="-1" [class.atenuado]="cargando()">{{ mostrando(d) }}</p>
          }
          @if (d.suscripciones.length === 0) {
            <div class="vacio-lista">
              <p class="vacio">{{ hayFiltros() ? 'No hay suscripciones con esos filtros.' : 'Todavía no hay ninguna suscripción.' }}</p>
              @if (hayFiltros()) {
                <button type="button" class="boton-secundario" (click)="limpiar()">Quitar los filtros</button>
              }
            </div>
          } @else if (tabla()) {
            <div class="marco superficie">
              <table class="tabla" [class.atenuado]="cargando()">
                <caption class="sr-only">Suscripciones, {{ mostrando(d) }}</caption>
                <colgroup>
                  <col /><col class="s-plan" /><col class="s-estado" /><col class="s-vigencia" /><col class="s-origen" /><col class="s-acciones" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Cuenta</th><th scope="col">Plan</th><th scope="col">Estado</th>
                    <th scope="col">Vigencia</th><th scope="col">Registro</th><th scope="col"><span class="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of d.suscripciones; track s.id) {
                    <tr>
                      <th scope="row">
                        <span class="nombre">{{ s.cuenta.nombre }}</span>
                        <span class="correo">{{ s.cuenta.correo }}</span>
                      </th>
                      <td>{{ etiqueta(s.plan) }}</td>
                      <td><span class="estado" [class.off]="s.estado !== 'vigente'">{{ nombresEstado[s.estado] }}</span></td>
                      <td class="vigencia"><span>Desde {{ fecha(s.inicio) }}</span><span>hasta {{ fecha(s.fin) }}</span></td>
                      <td><ng-container *ngTemplateOutlet="registro; context: { $implicit: s }" /></td>
                      <td class="celda-acciones"><ng-container *ngTemplateOutlet="acciones; context: { $implicit: s }" /></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <ul class="tarjetas" [class.atenuado]="cargando()">
              @for (s of d.suscripciones; track s.id) {
                <li class="tarjeta superficie">
                  <p class="nombre">{{ s.cuenta.nombre }}</p>
                  <p class="correo">{{ s.cuenta.correo }}</p>
                  <dl class="datos">
                    <div><dt>Plan</dt><dd>{{ etiqueta(s.plan) }}</dd></div>
                    <div><dt>Estado</dt><dd><span class="estado" [class.off]="s.estado !== 'vigente'">{{ nombresEstado[s.estado] }}</span></dd></div>
                    <div><dt>Vigencia</dt><dd>{{ fecha(s.inicio) }} – {{ fecha(s.fin) }}</dd></div>
                    <div><dt>Registro</dt><dd><ng-container *ngTemplateOutlet="registro; context: { $implicit: s }" /></dd></div>
                  </dl>
                  <ng-container *ngTemplateOutlet="acciones; context: { $implicit: s }" />
                </li>
              }
            </ul>
          }
          @if (d.totalPaginas > 1) {
            <nav class="paginas" aria-label="Páginas de suscripciones">
              <button type="button" class="paso anterior" [disabled]="d.pagina === 0 || cargando()" (click)="irA(d.pagina - 1)">
                <span aria-hidden="true">←</span> Anterior<span class="sr-only"> página</span>
              </button>
              <ol class="numeros">
                @for (n of numeros(); track $index) {
                  <li>
                    @if (n === null) {
                      <span class="hueco" aria-hidden="true">…</span>
                    } @else if (n === d.pagina) {
                      <span class="numero actual" aria-current="page"><span class="sr-only">Página </span>{{ n + 1 }}</span>
                    } @else {
                      <button type="button" class="numero" [disabled]="cargando()" (click)="irA(n)">
                        <span class="sr-only">Página </span>{{ n + 1 }}
                      </button>
                    }
                  </li>
                }
              </ol>
              <button type="button" class="paso siguiente" [disabled]="d.pagina + 1 >= d.totalPaginas || cargando()" (click)="irA(d.pagina + 1)">
                Siguiente<span class="sr-only"> página</span> <span aria-hidden="true">→</span>
              </button>
            </nav>
          }
        } @else {
          <div class="esqueleto" aria-hidden="true">
            @for (n of [1, 2, 3, 4]; track n) { <div class="fila"></div> }
          </div>
        }
      </div>

      <ng-template #registro let-s>
        <span class="registro">
          <span>{{ s.origen === 'MANUAL' ? 'Manual' : 'Pasarela' }}, {{ fecha(s.creadaEn) }}{{ s.creadaPor ? ' · ' + s.creadaPor.nombre : '' }}</span>
          @if (s.canceladaEn) {
            <span class="detalle">Cancelada el {{ fecha(s.canceladaEn) }}{{ s.canceladaPor ? ' · ' + s.canceladaPor.nombre : '' }}</span>
          }
        </span>
      </ng-template>

      <ng-template #acciones let-s>
        @if (s.cancelable) {
          <div class="acciones">
            <button type="button" class="accion peligro" (click)="pedirCancelar(s, $event)">
              Cancelar<span class="sr-only"> la suscripción de {{ s.cuenta.nombre }}</span>
            </button>
          </div>
        } @else if (s.origen === 'PASARELA' && (s.estado === 'vigente' || s.estado === 'programada')) {
          <p class="tuya">Se gestiona desde la pasarela</p>
        }
      </ng-template>

      <dialog #dialogo class="dialogo superficie" aria-labelledby="dialogo-titulo" aria-describedby="dialogo-texto"
              (close)="alCerrarDialogo()" (cancel)="alCancelar($event)">
        @if (accion(); as a) {
          <form class="dialogo-cuerpo" novalidate (submit)="confirmar($event)">
            @if (a.tipo === 'activar') {
              <h2 id="dialogo-titulo">Activar el {{ nombrePlan(a.plan) }}</h2>
              <p id="dialogo-texto">
                Para la cuenta <strong>{{ a.correo }}</strong>, desde hoy hasta el <strong>{{ fechaLarga(a.hasta) }}</strong>
                ({{ a.plan.meses === 1 ? '1 mes' : a.plan.meses + ' meses' }}). Tendrá todas las clases con suscripción y la
                reunión semanal. Quedará registrado que la activaste tú. No se cobra nada.
              </p>
            } @else {
              <h2 id="dialogo-titulo">Cancelar la suscripción de {{ a.s.cuenta.nombre }}</h2>
              <p id="dialogo-texto">
                Dejará de tener las clases con suscripción y la reunión semanal desde este momento, aunque su
                {{ nombrePlan(a.s.plan) }} vencía el {{ fecha(a.s.fin) }}. Quedará registrado que la cancelaste tú.
              </p>
            }
            <p class="aviso" role="alert" [hidden]="!errorAccion()">
              <span class="marca" aria-hidden="true">!</span><span>{{ errorAccion() }}</span>
            </p>
            <div class="botones">
              <button type="submit" class="boton-principal" [class.peligro]="a.tipo === 'cancelar'" [attr.aria-disabled]="enviando()">
                {{ enviando() ? 'Guardando…' : a.tipo === 'activar' ? 'Activar la suscripción' : 'Cancelar la suscripción' }}
              </button>
              <!-- el foco empieza en Volver: Enter no cancela ni activa por descuido -->
              <button type="button" class="boton-secundario" autofocus (click)="cerrarDialogo()" [disabled]="enviando()">Volver</button>
            </div>
          </form>
        }
      </dialog>
    </section>
  `,
  styles: `
    .activar {
      display: grid;
      gap: 20px;
      padding: 32px;
      border-radius: 28px;
    }
    .activar-titulo {
      margin: 0;
      font-size: 24px;
      font-weight: 800;
    }
    .activar-campos {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 320px);
      gap: 16px 20px;
      align-items: start;
    }
    .ayuda-campo,
    .error-campo {
      margin: 0;
      font-size: 15px;
      line-height: 1.45;
    }
    .ayuda-campo {
      color: var(--tema-superficie-suave);
    }
    .error-campo {
      font-weight: 700;
    }
    .filtros-suscripciones {
      grid-template-columns: minmax(0, 220px) minmax(0, 320px) auto;
      justify-content: start;
    }
    /* la cuenta (nombre y correo) se lleva lo que sobra */
    .s-plan {
      width: 150px;
    }
    .s-estado {
      width: 130px;
    }
    .s-vigencia {
      width: 170px;
    }
    .s-origen {
      width: 190px;
    }
    .s-acciones {
      width: 130px;
    }
    .vigencia {
      font-variant-numeric: tabular-nums;
    }
    .vigencia span {
      display: block;
      white-space: nowrap;
    }
    .registro {
      display: grid;
      gap: 2px;
      overflow-wrap: anywhere;
    }
    .accion.peligro {
      font-weight: 700;
    }
    .reintentar {
      justify-self: start;
    }
    @media (max-width: 1023px) {
      .filtros-suscripciones {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      }
    }
    @media (max-width: 767px) {
      .activar {
        padding: 24px 20px;
      }
      .activar-campos,
      .filtros-suscripciones {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class AdminSuscripciones implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly anuncioEl = viewChild.required<ElementRef<HTMLElement>>('anuncioEl');
  private readonly botonActivar = viewChild<ElementRef<HTMLButtonElement>>('botonActivar');
  private readonly campoCorreo = viewChild<ElementRef<HTMLInputElement>>('campoCorreo');
  private readonly resumenEl = viewChild<ElementRef<HTMLElement>>('resumenEl');

  protected readonly estados = ESTADOS;
  protected readonly nombresEstado = NOMBRES_ESTADO;
  protected readonly valor = valor;
  private readonly numero = new Intl.NumberFormat('es');

  protected readonly filtro = signal<FiltroSuscripciones>({ estado: '', plan: '', pagina: 0 });
  protected readonly hayFiltros = computed(() => this.filtro().estado !== '' || this.filtro().plan !== '');
  protected readonly datos = signal<PaginaSuscripciones | null>(null);
  protected readonly numeros = computed(() => {
    const d = this.datos();
    return d ? paginasVisibles(d.pagina, d.totalPaginas) : [];
  });
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly anuncio = signal<string | null>(null);

  protected readonly planes = signal<PlanAdmin[]>([]);
  protected readonly planesActivos = computed(() => this.planes().filter((p) => p.activo !== false));

  protected readonly activando = signal(false);
  protected readonly correo = signal('');
  protected readonly planElegido = signal('');
  protected readonly errorCorreoCampo = signal<string | null>(null);

  protected readonly accion = signal<Accion | null>(null);
  protected readonly enviando = signal(false);
  protected readonly errorAccion = signal<string | null>(null);

  private readonly ancho = matchMedia(ANCHO_TABLA);
  protected readonly tabla = signal(this.ancho.matches);

  private peticion = 0;
  private enfocarResumen = false;
  private origen: HTMLElement | null = null;

  constructor() {
    const alCambiar = (e: MediaQueryListEvent) => this.tabla.set(e.matches);
    this.ancho.addEventListener('change', alCambiar);
    this.destroyRef.onDestroy(() => this.ancho.removeEventListener('change', alCambiar));
  }

  ngOnInit(): void {
    void this.cargarPlanes();
    this.ruta.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      this.filtro.set(leerFiltro(p));
      void this.cargar();
    });
  }

  private async cargarPlanes(): Promise<void> {
    try {
      const { planes } = await this.api.planes();
      this.planes.set(planes);
      if (!this.planElegido()) this.planElegido.set(this.planesActivos()[0]?.id ?? '');
    } catch {
      // sin planes, los filtros solo ofrecen «Todos»; el listado da su propio error si la API falla
    }
  }

  async cargar(): Promise<void> {
    const n = ++this.peticion;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const d = await this.api.suscripciones(this.filtro());
      if (n !== this.peticion) return;
      if (d.suscripciones.length === 0 && d.totalElementos > 0 && d.pagina > 0) {
        this.navegar({ ...this.filtro(), pagina: d.totalPaginas - 1 }, true);
        return;
      }
      this.datos.set(d);
      if (this.enfocarResumen) {
        this.enfocarResumen = false;
        afterNextRender(() => this.resumenEl()?.nativeElement.focus(), { injector: this.injector });
      }
    } catch (e) {
      if (n !== this.peticion) return;
      const p = leerProblema(e);
      this.error.set(
        p.estado === 403
          ? 'Tu cuenta ya no tiene permiso de administración. Si te lo han cambiado, sal y vuelve a ingresar.'
          : p.estado === 400
            ? 'Ese filtro ya no existe. Quita los filtros y vuelve a intentarlo.'
            : p.estado === 0
              ? p.mensaje
              : 'No se han podido cargar las suscripciones. ' + p.mensaje,
      );
    } finally {
      if (n === this.peticion) this.cargando.set(false);
    }
  }

  protected filtrar(cambio: Partial<Pick<FiltroSuscripciones, 'estado' | 'plan'>>): void {
    this.navegar({ ...this.filtro(), ...cambio, pagina: 0 });
  }

  protected limpiar(): void {
    this.navegar({ estado: '', plan: '', pagina: 0 });
  }

  protected irA(p: number): void {
    this.enfocarResumen = true;
    this.navegar({ ...this.filtro(), pagina: p });
  }

  private navegar(f: FiltroSuscripciones, reemplazar = false): void {
    const params: Params = {};
    if (f.estado) params['estado'] = f.estado;
    if (f.plan) params['plan'] = f.plan;
    if (f.pagina > 0) params['pagina'] = f.pagina + 1;
    const a = this.filtro();
    if (f.estado === a.estado && f.plan === a.plan && f.pagina === a.pagina) {
      this.enfocarResumen = false;
      void this.cargar();
      return;
    }
    void this.router.navigate([], { relativeTo: this.ruta, queryParams: params, replaceUrl: reemplazar });
  }

  // --- activar ---------------------------------------------------------------------------------

  protected abrirActivar(): void {
    this.anuncio.set(null);
    this.errorCorreoCampo.set(null);
    this.activando.set(true);
    afterNextRender(() => this.campoCorreo()?.nativeElement.focus(), { injector: this.injector });
  }

  protected cerrarActivar(): void {
    this.activando.set(false);
    afterNextRender(() => this.botonActivar()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Comprueba el formulario y pide la confirmación (todavía no guarda nada). */
  protected revisar(ev: Event): void {
    ev.preventDefault();
    const correo = this.correo().trim();
    const e = errorCorreo(correo);
    if (e) {
      this.errorCorreoCampo.set(e === 'Escribe tu correo.' ? 'Escribe el correo de la cuenta.' : e);
      this.campoCorreo()?.nativeElement.focus();
      return;
    }
    const plan = this.planesActivos().find((p) => p.id === this.planElegido());
    if (!plan) return;
    this.abrirDialogo({ tipo: 'activar', correo, plan, hasta: sumarMeses(new Date(), plan.meses) }, ev);
  }

  // --- cancelar --------------------------------------------------------------------------------

  protected pedirCancelar(s: SuscripcionAdmin, ev: Event): void {
    this.abrirDialogo({ tipo: 'cancelar', s }, ev);
  }

  private abrirDialogo(a: Accion, ev: Event): void {
    const desde = ev.type === 'submit' ? (ev as SubmitEvent).submitter : (ev.currentTarget as HTMLElement | null);
    this.origen = desde instanceof HTMLElement ? desde : null;
    this.errorAccion.set(null);
    this.accion.set(a);
    afterNextRender(() => this.dialogo().nativeElement.showModal(), { injector: this.injector });
  }

  /** Escape cierra salvo mientras se guarda (sin devolver false: Angular llamaría a preventDefault). */
  protected alCancelar(ev: Event): void {
    if (this.enviando()) ev.preventDefault();
  }

  protected cerrarDialogo(): void {
    this.dialogo().nativeElement.close();
  }

  protected alCerrarDialogo(): void {
    this.accion.set(null);
    this.origen?.focus();
  }

  protected async confirmar(ev: Event): Promise<void> {
    ev.preventDefault();
    const a = this.accion();
    if (!a || this.enviando()) return;
    this.enviando.set(true);
    this.errorAccion.set(null);
    try {
      let mensaje: string;
      if (a.tipo === 'activar') {
        const s = await this.api.activarSuscripcion(a.correo, a.plan.id);
        mensaje = `Suscripción activada para ${s.cuenta.nombre} (${s.cuenta.correo}) hasta el ${this.fecha(s.fin)}.`;
        this.activando.set(false);
        this.correo.set('');
      } else {
        await this.api.cancelarSuscripcion(a.s.id);
        mensaje = `Suscripción de ${a.s.cuenta.nombre} cancelada.`;
      }
      this.origen = null;
      this.dialogo().nativeElement.close();
      this.anunciar(mensaje);
      // la nueva es la más reciente: primera página sin filtros; al cancelar, la misma vista
      if (a.tipo === 'activar') this.navegar({ estado: '', plan: '', pagina: 0 });
      else void this.cargar();
    } catch (e) {
      const p = leerProblema(e);
      // 404 y 409 traen su explicación del backend (cuenta o plan inexistente, ya vigente, de la pasarela…)
      this.errorAccion.set(p.estado === 403 ? 'Tu cuenta ya no tiene permiso de administración.' : p.mensaje);
    } finally {
      this.enviando.set(false);
    }
  }

  private anunciar(mensaje: string): void {
    this.anuncio.set(mensaje);
    afterNextRender(() => this.anuncioEl().nativeElement.focus(), { injector: this.injector });
  }

  // --- formato ---------------------------------------------------------------------------------

  /** Dentro de una frase: «plan mensual de piano» */
  protected nombrePlan(p: { nombre: string; instrumento: string }): string {
    return `plan ${p.nombre.toLowerCase()} de ${p.instrumento}`;
  }

  /** En tablas y selectores: «Mensual (piano)» */
  protected etiqueta(p: { nombre: string; instrumento: string }): string {
    return `${p.nombre} (${p.instrumento})`;
  }

  protected mostrando(d: PaginaSuscripciones): string {
    const total = d.totalElementos;
    if (total === 0) return 'Ninguna suscripción';
    const desde = d.pagina * d.tamano + 1;
    const hasta = Math.min(total, desde + d.suscripciones.length - 1);
    const n = this.numero.format(total);
    if (d.totalPaginas === 1) return total === 1 ? '1 suscripción' : `${n} suscripciones`;
    return `Mostrando ${this.numero.format(desde)}–${this.numero.format(hasta)} de ${n} suscripciones`;
  }

  /** Las fechas de las suscripciones son instantes UTC: se enseñan como día UTC, igual que en el backend. */
  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  protected fechaLarga(d: Date): string {
    return d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
}
