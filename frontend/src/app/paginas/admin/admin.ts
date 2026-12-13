import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, inject, signal, viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Rol, Sesion } from '../../sesion/sesion';
import { leerProblema, valor } from '../cuenta/formulario';
import { AdminApi, CuentaAdmin, NOMBRES_ROL, PaginaCuentas } from './admin-api';
import { CrearUsuario } from './crear-usuario';

type Accion = { tipo: 'rol'; cuenta: CuentaAdmin; nuevo: Rol } | { tipo: 'estado'; cuenta: CuentaAdmin };

const ROLES: readonly Rol[] = ['ESTUDIANTE', 'PROFESOR', 'ADMIN'];
/** Por debajo de este ancho, tarjetas en vez de tabla */
const ANCHO_TABLA = '(min-width: 900px)';

/**
 * /admin/usuarios (módulo de administración): cuentas con búsqueda, filtro por rol y páginas; crear, cambiar
 * rol y activar o desactivar, siempre con confirmación (diálogo modal). La API aplica las reglas (último ADMIN, no
 * tocarse a sí mismo) y cierra las sesiones de la cuenta cambiada; aquí se explica antes y después.
 */
@Component({
  selector: 'app-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CrearUsuario, NgTemplateOutlet],
  styleUrls: ['../cuenta/cuenta.css', './admin.css'],
  template: `
    <section class="pagina admin">
      <div class="cabeza">
        <div>
          <p class="etiqueta">Administración</p>
          <h1 class="titulo-gigante">Usuarios</h1>
        </div>
        @if (!creando()) {
          <button #botonCrear type="button" class="boton-principal" (click)="abrirCrear()">Crear usuario</button>
        }
      </div>

      <p #anuncioEl class="anuncio" role="status" tabindex="-1" [hidden]="!anuncio()">
        <span class="ok" aria-hidden="true">✓</span><span>{{ anuncio() }}</span>
      </p>

      @if (creando()) {
        <app-crear-usuario #formCrear (creado)="alCrear($event)" (cancelado)="cerrarCrear()" />
      }

      <form class="filtros" role="search" aria-label="Buscar cuentas" (submit)="buscarYa($event)">
        <div class="campo">
          <label for="buscar">Buscar por nombre o correo</label>
          <input id="buscar" type="search" autocomplete="off" spellcheck="false" maxlength="254"
                 [value]="texto()" (input)="escribir(valor($event))" />
        </div>
        <div class="campo">
          <label for="filtro-rol">Rol</label>
          <select id="filtro-rol" [value]="rol()" (change)="filtrarRol(valor($event))">
            <option value="">Todos</option>
            @for (r of roles; track r) {
              <option [value]="r">{{ nombres[r] }}</option>
            }
          </select>
        </div>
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
          <p class="resumen" #resumenEl tabindex="-1" [class.atenuado]="cargando()">
            {{ d.total === 1 ? '1 cuenta' : d.total + ' cuentas' }}{{ d.paginas > 1 ? ' · página ' + (d.pagina + 1) + ' de ' + d.paginas : '' }}
          </p>
          @if (d.usuarios.length === 0) {
            <p class="vacio">No hay cuentas que coincidan con la búsqueda.</p>
          } @else if (tabla()) {
            <div class="marco superficie">
            <table class="tabla" [class.atenuado]="cargando()">
              <caption class="sr-only">Cuentas de Da Capo</caption>
              <thead>
                <tr><th scope="col">Cuenta</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr>
              </thead>
              <tbody>
                @for (u of d.usuarios; track u.id) {
                  <tr [class.inactiva]="!u.activo">
                    <th scope="row">
                      <span class="nombre">{{ u.nombre }}</span>
                      <span class="correo">{{ u.correo }}</span>
                      <span class="detalle">{{ acceso(u) }} · alta {{ fecha(u.creadoEn) }}</span>
                    </th>
                    <td>{{ nombres[u.rol] }}</td>
                    <td><span class="estado" [class.off]="!u.activo">{{ u.activo ? 'Activa' : 'Desactivada' }}</span></td>
                    <td>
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
          @if (d.paginas > 1) {
            <nav class="paginas" aria-label="Páginas de resultados">
              <button type="button" class="boton-secundario" [disabled]="d.pagina === 0 || cargando()" (click)="irA(d.pagina - 1)">
                Anterior<span class="sr-only"> página</span>
              </button>
              <span>Página {{ d.pagina + 1 }} de {{ d.paginas }}</span>
              <button type="button" class="boton-secundario" [disabled]="d.pagina + 1 >= d.paginas || cargando()" (click)="irA(d.pagina + 1)">
                Siguiente<span class="sr-only"> página</span>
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
              (close)="alCerrarDialogo()" (cancel)="enviandoAccion() && $event.preventDefault()">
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
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly anuncioEl = viewChild.required<ElementRef<HTMLElement>>('anuncioEl');
  private readonly botonCrear = viewChild<ElementRef<HTMLButtonElement>>('botonCrear');
  private readonly resumenEl = viewChild<ElementRef<HTMLElement>>('resumenEl');
  private readonly formCrear = viewChild<CrearUsuario>('formCrear');


  protected readonly roles = ROLES;
  protected readonly nombres = NOMBRES_ROL;
  protected readonly valor = valor;

  protected readonly texto = signal('');
  protected readonly rol = signal<Rol | ''>('');
  private readonly pagina = signal(0);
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
  /** El botón que abrió el diálogo, para devolverle el foco */
  private origen: HTMLElement | null = null;

  constructor() {
    const alCambiar = (e: MediaQueryListEvent) => this.tabla.set(e.matches);
    this.ancho.addEventListener('change', alCambiar);
    inject(DestroyRef).onDestroy(() => {
      this.ancho.removeEventListener('change', alCambiar);
      clearTimeout(this.espera);
    });
  }

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    const n = ++this.peticion;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const d = await this.api.listar({ q: this.texto(), rol: this.rol(), pagina: this.pagina() });
      if (n !== this.peticion) return;
      // si al cambiar algo la página actual se quedó vacía (p. ej. el último de la última), a la última que hay
      if (d.usuarios.length === 0 && d.total > 0 && d.pagina > 0) {
        this.pagina.set(d.paginas - 1);
        return void this.cargar();
      }
      this.datos.set(d);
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
    this.espera = setTimeout(() => this.desdeElPrincipio(), 350);
  }

  protected buscarYa(ev: Event): void {
    ev.preventDefault();
    clearTimeout(this.espera);
    this.desdeElPrincipio();
  }

  protected filtrarRol(v: string): void {
    this.rol.set(v as Rol | '');
    this.desdeElPrincipio();
  }

  protected async irA(p: number): Promise<void> {
    this.pagina.set(p);
    await this.cargar();
    // el botón pulsado queda deshabilitado mientras carga y el foco se iría al principio:
    // se lleva al resumen («página 2 de 3»), justo encima de la nueva lista
    afterNextRender(() => this.resumenEl()?.nativeElement.focus(), { injector: this.injector });
  }

  private desdeElPrincipio(): void {
    this.pagina.set(0);
    void this.cargar();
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
    this.desdeElPrincipio();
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

  protected acceso(u: CuentaAdmin): string {
    if (u.tieneClave && u.conGoogle) return 'Contraseña y Google';
    return u.conGoogle ? 'Solo Google' : 'Contraseña';
  }

  protected fecha(iso: string): string {
    return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
