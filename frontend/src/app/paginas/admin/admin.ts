import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, inject, signal, viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Params, Router } from '@angular/router';
import { Rol, Sesion } from '../../sesion/sesion';
import { leerProblema, valor } from '../cuenta/formulario';
import { AdminApi, CuentaAdmin, EstadoCuenta, FiltroCuentas, NOMBRES_ROL, PaginaCuentas } from './admin-api';
import { CrearUsuario } from './crear-usuario';
import { paginasVisibles } from './paginas-visibles';

type Accion = { tipo: 'rol'; cuenta: CuentaAdmin; nuevo: Rol } | { tipo: 'estado'; cuenta: CuentaAdmin };

const ROLES: readonly Rol[] = ['ESTUDIANTE', 'PROFESOR', 'ADMIN'];
const ESTADOS: readonly EstadoCuenta[] = ['activa', 'desactivada'];
/** Por debajo de este ancho (contenido de unos 850 px junto al menú), tarjetas en vez de tabla */
const ANCHO_TABLA = '(min-width: 1200px)';

/**
 * Lee el filtro de la URL (?q=&rol=&estado=&pagina=, la página contada desde 1). Lo que no es válido se ignora:
 * un enlace viejo o editado a mano da la lista sin ese filtro, nunca un error.
 */
function leerFiltro(p: ParamMap): FiltroCuentas {
  const rol = p.get('rol') ?? '';
  const estado = p.get('estado') ?? '';
  const pagina = Number.parseInt(p.get('pagina') ?? '', 10);
  return {
    q: (p.get('q') ?? '').slice(0, 254),
    rol: (ROLES as readonly string[]).includes(rol) ? (rol as Rol) : '',
    estado: (ESTADOS as readonly string[]).includes(estado) ? (estado as EstadoCuenta) : '',
    pagina: Number.isSafeInteger(pagina) && pagina > 1 ? pagina - 1 : 0,
  };
}

/**
 * /admin/usuarios (módulo de administración): cuentas con búsqueda, filtros por rol y estado y páginas de 10;
 * crear, cambiar rol y activar o desactivar, siempre con confirmación (diálogo modal). Página, búsqueda y filtros
 * viven en la URL (se pueden recargar, compartir y recorrer con Atrás). La API aplica las reglas (último ADMIN,
 * no tocarse a sí mismo) y cierra las sesiones de la cuenta cambiada; aquí se explica antes y después.
 */
@Component({
  selector: 'app-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CrearUsuario, NgTemplateOutlet],
  styleUrls: ['../cuenta/cuenta.css', './admin.css'],
  template: `
    <section class="pagina admin">
      <header class="encabezado">
        <div class="titulos">
          <h1 class="titulo-gigante">Usuarios</h1>
          <p class="subtitulo">Busca cuentas, cambia su rol y actívalas o desactívalas. Las altas de docentes y de administración se crean aquí.</p>
        </div>
        @if (!creando()) {
          <div class="acciones-cabeza">
            <button #botonCrear type="button" class="boton-principal" (click)="abrirCrear()">Crear usuario</button>
          </div>
        }
      </header>

      <p #anuncioEl class="anuncio" role="status" tabindex="-1" [hidden]="!anuncio()">
        <span class="ok" aria-hidden="true">✓</span><span>{{ anuncio() }}</span>
      </p>

      @if (creando()) {
        <app-crear-usuario #formCrear (creado)="alCrear($event)" (cancelado)="cerrarCrear()" />
      }

      <form class="filtros" role="search" aria-label="Buscar cuentas" (submit)="buscarYa($event)">
        <div class="campo buscar">
          <label for="buscar">Buscar por nombre o correo</label>
          <input id="buscar" type="search" autocomplete="off" spellcheck="false" maxlength="254"
                 [value]="texto()" (input)="escribir(valor($event))" />
        </div>
        <div class="campo">
          <label for="filtro-rol">Rol</label>
          <select id="filtro-rol" (change)="filtrar({ rol: $any(valor($event)) })">
            <!-- [selected] y no [value] en la lista: al pintar, [value] llega antes de que existan las opciones -->
            <option value="" [selected]="filtro().rol === ''">Todos</option>
            @for (r of roles; track r) {
              <option [value]="r" [selected]="filtro().rol === r">{{ nombres[r] }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="filtro-estado">Estado</label>
          <select id="filtro-estado" (change)="filtrar({ estado: $any(valor($event)) })">
            <option value="" [selected]="filtro().estado === ''">Todas</option>
            <option value="activa" [selected]="filtro().estado === 'activa'">Activas</option>
            <option value="desactivada" [selected]="filtro().estado === 'desactivada'">Desactivadas</option>
          </select>
        </div>
        @if (hayFiltros()) {
          <button type="button" class="boton-secundario limpiar" (click)="limpiar()">Quitar filtros</button>
        }
      </form>

      <div class="resultados" [attr.aria-busy]="cargando()">
        <p class="sr-only" role="status">{{ cargando() ? 'Cargando cuentas…' : '' }}</p>
        @if (error(); as e) {
          <div class="aviso" role="alert">
            <span class="marca" aria-hidden="true">!</span>
            <span>{{ e }}</span>
          </div>
          <button type="button" class="boton-secundario" (click)="cargar()">Reintentar</button>
        } @else if (datos(); as d) {
          <p class="resumen" #resumenEl tabindex="-1" [class.atenuado]="cargando()">{{ mostrando(d) }}</p>
          @if (d.usuarios.length === 0) {
            <div class="vacio-lista">
              <p class="vacio">No hay cuentas que coincidan.</p>
              @if (hayFiltros()) {
                <button type="button" class="boton-secundario" (click)="limpiar()">Quitar la búsqueda y los filtros</button>
              }
            </div>
          } @else if (tabla()) {
            <div class="marco superficie">
            <table class="tabla" [class.atenuado]="cargando()">
              <caption class="sr-only">Cuentas de Da Capo, {{ mostrando(d) }}</caption>
              <colgroup>
                <col class="c-cuenta" /><col class="c-rol" /><col class="c-estado" /><col class="c-alta" /><col class="c-acciones" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Cuenta</th><th scope="col">Rol</th><th scope="col">Estado</th>
                  <th scope="col">Alta</th><th scope="col"><span class="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                @for (u of d.usuarios; track u.id) {
                  <tr [class.inactiva]="!u.activo">
                    <th scope="row">
                      <span class="nombre">{{ u.nombre }}</span>
                      <span class="correo">{{ u.correo }}</span>
                      <span class="detalle">{{ acceso(u) }}</span>
                    </th>
                    <td>{{ nombres[u.rol] }}</td>
                    <td><span class="estado" [class.off]="!u.activo">{{ u.activo ? 'Activa' : 'Desactivada' }}</span></td>
                    <td class="alta">{{ fecha(u.creadoEn) }}</td>
                    <td class="celda-acciones">
                      <ng-container *ngTemplateOutlet="acciones; context: { $implicit: u }" />
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            </div>
          } @else {
            <ul class="tarjetas" [class.atenuado]="cargando()">
              @for (u of d.usuarios; track u.id) {
                <li class="tarjeta superficie" [class.inactiva]="!u.activo">
                  <p class="nombre">{{ u.nombre }}</p>
                  <p class="correo">{{ u.correo }}</p>
                  <dl class="datos">
                    <div><dt>Rol</dt><dd>{{ nombres[u.rol] }}</dd></div>
                    <div><dt>Estado</dt><dd><span class="estado" [class.off]="!u.activo">{{ u.activo ? 'Activa' : 'Desactivada' }}</span></dd></div>
                    <div><dt>Acceso</dt><dd>{{ acceso(u) }}</dd></div>
                    <div><dt>Alta</dt><dd>{{ fecha(u.creadoEn) }}</dd></div>
                  </dl>
                  <ng-container *ngTemplateOutlet="acciones; context: { $implicit: u }" />
                </li>
              }
            </ul>
          }
          @if (d.totalPaginas > 1) {
            <nav class="paginas" aria-label="Páginas de resultados">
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

      <ng-template #acciones let-u>
        @if (esYo(u)) {
          <p class="tuya">Es tu cuenta</p>
        } @else {
          <div class="acciones">
            <button type="button" class="accion" (click)="pedirRol(u, $event)">
              Cambiar rol<span class="sr-only"> de {{ u.nombre }}</span>
            </button>
            <button type="button" class="accion" [class.peligro]="u.activo" (click)="pedirEstado(u, $event)">
              {{ u.activo ? 'Desactivar' : 'Activar' }}<span class="sr-only"> a {{ u.nombre }}</span>
            </button>
          </div>
        }
      </ng-template>

      <dialog #dialogo class="dialogo superficie" aria-labelledby="dialogo-titulo" aria-describedby="dialogo-texto"
              (close)="alCerrarDialogo()" (cancel)="alCancelar($event)">
        @if (accion(); as a) {
          <form class="dialogo-cuerpo" novalidate (submit)="confirmar($event)">
            @if (a.tipo === 'rol') {
              <h2 id="dialogo-titulo">Cambiar el rol de {{ a.cuenta.nombre }}</h2>
              <fieldset class="opciones">
                <legend class="sr-only">Rol nuevo</legend>
                @for (r of roles; track r) {
                  <label class="opcion-rol">
                    <input type="radio" name="rol-nuevo" [value]="r" [checked]="a.nuevo === r" (change)="elegirRol(r)"
                           [attr.autofocus]="r === a.cuenta.rol ? '' : null" />
                    <span>{{ nombres[r] }}@if (r === a.cuenta.rol) { <span class="sub"> (actual)</span> }</span>
                  </label>
                }
              </fieldset>
              <p id="dialogo-texto">
                @if (a.nuevo === a.cuenta.rol) {
                  Elige un rol distinto del actual.
                } @else {
                  Pasará a {{ nombres[a.nuevo] }}. Se cerrarán todas sus sesiones abiertas y tendrá que volver a ingresar.
                }
              </p>
            } @else {
              <h2 id="dialogo-titulo">{{ a.cuenta.activo ? 'Desactivar' : 'Activar' }} la cuenta de {{ a.cuenta.nombre }}</h2>
              <p id="dialogo-texto">
                @if (a.cuenta.activo) {
                  No podrá ingresar ni seguir con su sesión: se cerrarán todas sus sesiones abiertas. Podrás volver a activarla.
                } @else {
                  Podrá volver a ingresar con sus datos de siempre.
                }
              </p>
            }
            <p class="aviso" role="alert" [hidden]="!errorAccion()">
              <span class="marca" aria-hidden="true">!</span><span>{{ errorAccion() }}</span>
            </p>
            <div class="botones">
              <button type="submit" class="boton-principal" [class.peligro]="a.tipo === 'estado' && a.cuenta.activo"
                      [attr.aria-disabled]="enviandoAccion() || (a.tipo === 'rol' && a.nuevo === a.cuenta.rol)">
                {{ textoConfirmar(a) }}
              </button>
              <!-- en lo que no tiene rol que elegir, el foco empieza en Cancelar: Enter no desactiva por descuido -->
              <button type="button" class="boton-secundario" (click)="cerrarDialogo()" [disabled]="enviandoAccion()"
                      [attr.autofocus]="a.tipo === 'estado' ? '' : null">Cancelar</button>
            </div>
          </form>
        }
      </dialog>
    </section>
  `,
})
export class Admin implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly sesion = inject(Sesion);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly anuncioEl = viewChild.required<ElementRef<HTMLElement>>('anuncioEl');
  private readonly botonCrear = viewChild<ElementRef<HTMLButtonElement>>('botonCrear');
  private readonly resumenEl = viewChild<ElementRef<HTMLElement>>('resumenEl');
  private readonly formCrear = viewChild<CrearUsuario>('formCrear');


  protected readonly roles = ROLES;
  private readonly numero = new Intl.NumberFormat('es');
  protected readonly nombres = NOMBRES_ROL;
  protected readonly valor = valor;

  /** Lo que hay escrito en el buscador (la URL se actualiza al dejar de escribir) */
  protected readonly texto = signal('');
  /** El filtro de la URL, el que se ha pedido a la API */
  protected readonly filtro = signal<FiltroCuentas>({ q: '', rol: '', estado: '', pagina: 0 });
  protected readonly hayFiltros = computed(() => {
    const f = this.filtro();
    return f.q.trim() !== '' || f.rol !== '' || f.estado !== '' || this.texto().trim() !== '';
  });
  protected readonly numeros = computed(() => {
    const d = this.datos();
    return d ? paginasVisibles(d.pagina, d.totalPaginas) : [];
  });
  protected readonly datos = signal<PaginaCuentas | null>(null);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly anuncio = signal<string | null>(null);
  protected readonly creando = signal(false);
  protected readonly accion = signal<Accion | null>(null);
  protected readonly enviandoAccion = signal(false);
  protected readonly errorAccion = signal<string | null>(null);

  private readonly ancho = matchMedia(ANCHO_TABLA);
  protected readonly tabla = signal(this.ancho.matches);
  protected readonly yo = computed(() => this.sesion.usuario()?.id);

  /** La respuesta de una búsqueda vieja que llega tarde no pisa a la nueva */
  private peticion = 0;
  private espera?: ReturnType<typeof setTimeout>;
  /** Tras pulsar una página, el foco va al «Mostrando…» cuando llega la lista */
  private enfocarResumen = false;
  /** El botón que abrió el diálogo, para devolverle el foco */
  private origen: HTMLElement | null = null;

  constructor() {
    const alCambiar = (e: MediaQueryListEvent) => this.tabla.set(e.matches);
    this.ancho.addEventListener('change', alCambiar);
    this.destroyRef.onDestroy(() => {
      this.ancho.removeEventListener('change', alCambiar);
      clearTimeout(this.espera);
    });
  }

  ngOnInit(): void {
    // cada cambio de la URL (filtros, página, Atrás y Adelante) es una carga
    this.ruta.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      const f = leerFiltro(p);
      this.filtro.set(f);
      // no se pisa lo que se está escribiendo si coincide con lo ya buscado
      if (f.q !== this.texto().trim()) this.texto.set(f.q);
      void this.cargar();
    });
  }

  async cargar(): Promise<void> {
    const n = ++this.peticion;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const d = await this.api.listar(this.filtro());
      if (n !== this.peticion) return;
      // una página que ya no existe (enlace viejo, o se vació la última): a la última que hay, sin otra entrada en el historial
      if (d.usuarios.length === 0 && d.totalElementos > 0 && d.pagina > 0) {
        this.navegar({ ...this.filtro(), pagina: d.totalPaginas - 1 }, true);
        return;
      }
      this.datos.set(d);
      if (this.enfocarResumen) {
        this.enfocarResumen = false;
        // el botón pulsado puede desaparecer o quedar deshabilitado: el foco al «Mostrando…», encima de la lista
        afterNextRender(() => this.resumenEl()?.nativeElement.focus(), { injector: this.injector });
      }
    } catch (e) {
      if (n !== this.peticion) return;
      const p = leerProblema(e);
      this.error.set(
        p.estado === 403
          ? 'Tu cuenta ya no tiene permiso de administración. Si te lo han cambiado, sal y vuelve a ingresar.'
          : p.estado === 0
            ? p.mensaje
            : 'No se han podido cargar las cuentas. ' + p.mensaje,
      );
    } finally {
      if (n === this.peticion) this.cargando.set(false);
    }
  }

  protected escribir(v: string): void {
    this.texto.set(v);
    clearTimeout(this.espera);
    // mientras se escribe, la URL se reemplaza (Atrás no recorre letra a letra)
    this.espera = setTimeout(() => this.navegar({ ...this.filtro(), q: v.trim(), pagina: 0 }, true), 350);
  }

  protected buscarYa(ev: Event): void {
    ev.preventDefault();
    clearTimeout(this.espera);
    this.navegar({ ...this.filtro(), q: this.texto().trim(), pagina: 0 });
  }

  protected filtrar(cambio: Partial<Pick<FiltroCuentas, 'rol' | 'estado'>>): void {
    clearTimeout(this.espera);
    this.navegar({ ...this.filtro(), q: this.texto().trim(), ...cambio, pagina: 0 });
  }

  protected limpiar(): void {
    clearTimeout(this.espera);
    this.texto.set('');
    this.navegar({ q: '', rol: '', estado: '', pagina: 0 });
  }

  protected irA(p: number): void {
    this.enfocarResumen = true;
    this.navegar({ ...this.filtro(), pagina: p });
  }

  /** Lleva el filtro a la URL (solo lo que no es el valor por defecto); la carga la hace la suscripción. */
  private navegar(f: FiltroCuentas, reemplazar = false): void {
    const params: Params = {};
    if (f.q) params['q'] = f.q;
    if (f.rol) params['rol'] = f.rol;
    if (f.estado) params['estado'] = f.estado;
    if (f.pagina > 0) params['pagina'] = f.pagina + 1;
    const actual = this.filtro();
    if (f.q === actual.q && f.rol === actual.rol && f.estado === actual.estado && f.pagina === actual.pagina) {
      // misma URL: el router no avisaría, así que se recarga aquí (p. ej. tras crear una cuenta)
      this.enfocarResumen = false;
      void this.cargar();
      return;
    }
    void this.router.navigate([], { relativeTo: this.ruta, queryParams: params, replaceUrl: reemplazar });
  }

  // --- crear ----------------------------------------------------------------------------------

  protected abrirCrear(): void {
    this.anuncio.set(null);
    this.creando.set(true);
    afterNextRender(() => this.formCrear()?.enfocarInicio(), { injector: this.injector });
  }

  protected cerrarCrear(): void {
    this.creando.set(false);
    afterNextRender(() => this.botonCrear()?.nativeElement.focus(), { injector: this.injector });
  }

  protected alCrear(nombre: string): void {
    this.creando.set(false);
    this.anunciar(`Cuenta de ${nombre} creada. Ya puede ingresar con la contraseña inicial.`);
    // la cuenta nueva es la más reciente: primera página, sin filtros que la escondan
    this.texto.set('');
    this.navegar({ q: '', rol: '', estado: '', pagina: 0 });
  }

  // --- rol y estado ---------------------------------------------------------------------------

  protected esYo(u: CuentaAdmin): boolean {
    return u.id === this.yo();
  }

  protected pedirRol(u: CuentaAdmin, ev: Event): void {
    this.abrirDialogo({ tipo: 'rol', cuenta: u, nuevo: u.rol }, ev);
  }

  protected pedirEstado(u: CuentaAdmin, ev: Event): void {
    this.abrirDialogo({ tipo: 'estado', cuenta: u }, ev);
  }

  protected elegirRol(r: Rol): void {
    const a = this.accion();
    if (a?.tipo === 'rol') this.accion.set({ ...a, nuevo: r });
    this.errorAccion.set(null);
  }

  protected textoConfirmar(a: Accion): string {
    if (this.enviandoAccion()) return 'Guardando…';
    if (a.tipo === 'rol') return 'Cambiar el rol';
    return a.cuenta.activo ? 'Desactivar la cuenta' : 'Activar la cuenta';
  }

  private abrirDialogo(a: Accion, ev: Event): void {
    this.origen = ev.currentTarget as HTMLElement;
    this.errorAccion.set(null);
    this.accion.set(a);
    afterNextRender(() => this.dialogo().nativeElement.showModal(), { injector: this.injector });
  }

  /**
   * Escape cierra el diálogo salvo mientras se guarda. Ojo: un manejador de plantilla que devuelve false hace que
   * Angular llame a preventDefault, así que esto no puede escribirse como «enviandoAccion() && …» (anulaba Escape).
   */
  protected alCancelar(ev: Event): void {
    if (this.enviandoAccion()) ev.preventDefault();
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
    if (!a || this.enviandoAccion()) return;
    if (a.tipo === 'rol' && a.nuevo === a.cuenta.rol) {
      this.errorAccion.set('Elige un rol distinto del actual.');
      return;
    }
    this.enviandoAccion.set(true);
    this.errorAccion.set(null);
    try {
      let mensaje: string;
      if (a.tipo === 'rol') {
        await this.api.cambiarRol(a.cuenta.id, a.nuevo);
        mensaje = `${a.cuenta.nombre} ahora es ${this.nombres[a.nuevo]}. Sus sesiones se han cerrado.`;
      } else {
        await this.api.cambiarEstado(a.cuenta.id, !a.cuenta.activo);
        mensaje = a.cuenta.activo
          ? `Cuenta de ${a.cuenta.nombre} desactivada. Sus sesiones se han cerrado.`
          : `Cuenta de ${a.cuenta.nombre} activada.`;
      }
      // el foco va al aviso (el botón que abrió el diálogo puede cambiar de texto o desaparecer)
      this.origen = null;
      this.dialogo().nativeElement.close();
      this.anunciar(mensaje);
      void this.cargar();
    } catch (e) {
      const p = leerProblema(e);
      // 409: las reglas del último ADMIN o de la propia cuenta; el texto del backend ya lo explica
      this.errorAccion.set(
        p.estado === 403
          ? 'Tu cuenta ya no tiene permiso de administración.'
          : p.estado === 404
            ? 'Esa cuenta ya no existe. Recarga la lista.'
            : p.mensaje,
      );
    } finally {
      this.enviandoAccion.set(false);
    }
  }

  private anunciar(mensaje: string): void {
    this.anuncio.set(mensaje);
    afterNextRender(() => this.anuncioEl().nativeElement.focus(), { injector: this.injector });
  }

  // --- formato --------------------------------------------------------------------------------

  /** «Mostrando 11–20 de 57 cuentas» */
  protected mostrando(d: PaginaCuentas): string {
    const total = d.totalElementos;
    if (total === 0) return 'Ninguna cuenta';
    const desde = d.pagina * d.tamano + 1;
    const hasta = Math.min(total, desde + d.usuarios.length - 1);
    const n = this.numero.format(total);
    if (d.totalPaginas === 1) return total === 1 ? '1 cuenta' : `${n} cuentas`;
    return `Mostrando ${this.numero.format(desde)}–${this.numero.format(hasta)} de ${n} cuentas`;
  }

  protected acceso(u: CuentaAdmin): string {
    if (u.tieneClave && u.conGoogle) return 'Contraseña y Google';
    return u.conGoogle ? 'Solo Google' : 'Contraseña';
  }

  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
