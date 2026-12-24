import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { MODULO_DE, Modulo, Sesion } from '../sesion/sesion';

interface Destino {
  texto: string;
  ruta: string;
  /** solo activo en esa ruta exacta (el inicio del módulo); los demás, también en sus subrutas */
  exacto?: boolean;
}

const NOMBRES: Record<Modulo, string> = {
  estudiante: 'Mi aprendizaje',
  profesor: 'Área de profesor',
  admin: 'Administración',
};

/** El menú de cada módulo: solo sus propias secciones, nunca las de otro rol. */
const DESTINOS: Record<Modulo, readonly Destino[]> = {
  estudiante: [
    { texto: 'Inicio', ruta: '/estudiante', exacto: true },
    { texto: 'Mis cursos', ruta: '/estudiante/cursos' },
    { texto: 'Explorar', ruta: '/estudiante/explorar' },
    { texto: 'Mi progreso', ruta: '/estudiante/progreso' },
    { texto: 'Mi cuenta', ruta: '/estudiante/cuenta' },
  ],
  profesor: [
    { texto: 'Resumen', ruta: '/profesor', exacto: true },
    { texto: 'Mis cursos', ruta: '/profesor/cursos' },
    { texto: 'Mi cuenta', ruta: '/profesor/cuenta' },
  ],
  admin: [
    { texto: 'Resumen', ruta: '/admin', exacto: true },
    { texto: 'Usuarios', ruta: '/admin/usuarios' },
    { texto: 'Suscripciones', ruta: '/admin/suscripciones' },
    { texto: 'Planes', ruta: '/admin/planes' },
    // Ingresos (/admin/ingresos) irá aquí cuando esté conectada la pasarela de pago; hoy el resumen solo
    // enseña su espacio vacío.
    { texto: 'Mi cuenta', ruta: '/admin/cuenta' },
  ],
};

/**
 * Marco de la aplicación, el mismo para los tres módulos con el menú de cada uno (data.modulo en la ruta;
 * sin módulo, como en /acceso-denegado, el del rol de la sesión). Sin la barra ni el pie del sitio público.
 *
 * - Escritorio (≥ 1024 px): menú lateral fijo con el logo y el nombre del módulo.
 * - Celular y tableta: barra superior con el botón de menú, que abre un panel lateral modal (<dialog>:
 *   el foco queda dentro, Escape o tocar fuera cierran y el foco vuelve al botón; la página no se desplaza
 *   debajo mientras tanto, y conserva su posición).
 * - Arriba a la derecha, el menú de la cuenta: Mi cuenta, Ver sitio público y Salir.
 */
@Component({
  selector: 'app-marco-app',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet],
  styleUrl: './marco-app.css',
  template: `
    <a class="saltar" href="#contenido" (click)="saltar($event)">Saltar al contenido</a>

    <div class="marco">
      <aside class="lateral">
        <a class="logo" [routerLink]="destinos()[0].ruta">DaCapo<span class="sr-only">, inicio de {{ nombre() }}</span></a>
        <p class="modulo">{{ nombre() }}</p>
        <nav [attr.aria-label]="'Secciones de ' + nombre()">
          <ng-container *ngTemplateOutlet="menu" />
        </nav>
      </aside>

      <div class="columna">
        <header class="superior">
          <button #botonMenu type="button" class="boton-menu" aria-haspopup="dialog" aria-controls="panel-menu"
                  [attr.aria-expanded]="panelAbierto()" (click)="abrirPanel()">
            <span class="rayas" aria-hidden="true"><span></span><span></span><span></span></span>
            <span class="sr-only">Abrir el menú</span>
          </button>
          <a class="logo logo-superior" [routerLink]="destinos()[0].ruta">DaCapo<span class="sr-only">, inicio de {{ nombre() }}</span></a>
          <span class="modulo-superior" aria-hidden="true">{{ nombre() }}</span>

          <div class="cuenta" #cuenta (focusout)="alSalirFocoCuenta($event)">
            <button #botonCuenta type="button" class="usuario" aria-controls="menu-cuenta"
                    [attr.aria-expanded]="cuentaAbierta()" (click)="cuentaAbierta.set(!cuentaAbierta())">
              <span class="inicial" aria-hidden="true">{{ inicial() }}</span>
              <span class="nombre">{{ usuario()?.nombre }}</span>
              <span class="sr-only">, menú de tu cuenta</span>
              <svg class="flecha" viewBox="0 0 12 8" aria-hidden="true">
                <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" stroke-width="2"
                      stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
            <div id="menu-cuenta" class="menu-cuenta" [hidden]="!cuentaAbierta()">
              <p class="quien">
                <span class="sr-only">Sesión iniciada como </span>
                <span class="quien-nombre">{{ usuario()?.nombre }}</span>
                <span class="quien-correo">{{ usuario()?.correo }}</span>
              </p>
              @if (cuentaRuta(); as c) {
                <a class="opcion" [routerLink]="c" routerLinkActive="activo" ariaCurrentWhenActive="page"
                   (click)="cuentaAbierta.set(false)">Mi cuenta</a>
              }
              <button type="button" class="opcion" (click)="verSitioPublico()">Ver sitio público</button>
              <button type="button" class="opcion" (click)="salir()">Salir</button>
            </div>
          </div>
        </header>

        <main #principal id="contenido" class="marco-app" tabindex="-1">
          <router-outlet />
        </main>
      </div>
    </div>

    <dialog #panel id="panel-menu" class="panel" [attr.aria-label]="'Menú de ' + nombre()"
            (close)="alCerrarPanel()" (click)="alTocarPanel($event)">
      <div class="panel-cuerpo">
        <div class="panel-cabeza">
          <div>
            <span class="logo">DaCapo</span>
            <p class="modulo">{{ nombre() }}</p>
          </div>
          <button type="button" class="cerrar" (click)="cerrarPanel()">
            <span aria-hidden="true">✕</span><span class="sr-only">Cerrar el menú</span>
          </button>
        </div>
        <nav [attr.aria-label]="'Secciones de ' + nombre()">
          <ng-container *ngTemplateOutlet="menu" />
        </nav>
      </div>
    </dialog>

    <p class="sr-only" role="status">{{ anuncio() }}</p>

    <ng-template #menu>
      <ul class="destinos">
        @for (d of destinos(); track d.ruta) {
          <li>
            <a [routerLink]="d.ruta" routerLinkActive="activo" [routerLinkActiveOptions]="{ exact: !!d.exacto }"
               ariaCurrentWhenActive="page" (click)="cerrarPanel()">{{ d.texto }}</a>
          </li>
        }
      </ul>
      @if (adminEnProfesor()) {
        <!-- un ADMIN viendo el área de profesor: su propio módulo -->
        <a class="volver-admin" routerLink="/admin" (click)="cerrarPanel()">Volver a administración</a>
      }
    </ng-template>
  `,
})
export class MarcoApp {
  /** data.modulo de la ruta; sin él, el del rol de la sesión */
  readonly modulo = input<Modulo | null>(null);

  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly usuario = this.sesion.usuario;

  protected readonly moduloActual = computed<Modulo>(() => {
    const rol = this.usuario()?.rol;
    return this.modulo() ?? (rol ? MODULO_DE[rol] : 'estudiante');
  });
  protected readonly nombre = computed(() => NOMBRES[this.moduloActual()]);
  protected readonly destinos = computed(() => DESTINOS[this.moduloActual()]);
  protected readonly adminEnProfesor = computed(() => this.moduloActual() === 'profesor' && this.usuario()?.rol === 'ADMIN');
  /** "Mi cuenta" del módulo en el que se está (un ADMIN en el de profesor usa la de profesor). */
  protected readonly cuentaRuta = computed(() => (this.usuario() ? `/${this.moduloActual()}/cuenta` : null));
  protected readonly inicial = computed(() => ([...(this.usuario()?.nombre.trim() ?? '')][0] ?? '·').toLocaleUpperCase('es'));

  protected readonly cuentaAbierta = signal(false);
  protected readonly panelAbierto = signal(false);
  protected readonly anuncio = signal('');

  private readonly principal = viewChild.required<ElementRef<HTMLElement>>('principal');
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private readonly botonMenu = viewChild.required<ElementRef<HTMLButtonElement>>('botonMenu');
  private readonly botonCuenta = viewChild.required<ElementRef<HTMLButtonElement>>('botonCuenta');
  private readonly cuenta = viewChild.required<ElementRef<HTMLElement>>('cuenta');

  constructor() {
    const sub = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.cuentaAbierta.set(false);
      this.cerrarPanel();
    });
    const escape = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && this.cuentaAbierta()) {
        this.cuentaAbierta.set(false);
        this.botonCuenta().nativeElement.focus();
      }
    };
    const fuera = (ev: MouseEvent) => {
      if (this.cuentaAbierta() && !this.cuenta().nativeElement.contains(ev.target as Node)) this.cuentaAbierta.set(false);
    };
    // al pasar a escritorio con el panel abierto, se cierra (el menú lateral ya está a la vista)
    const escritorio = matchMedia('(min-width: 1024px)');
    const alCambiarAncho = (e: MediaQueryListEvent) => e.matches && this.cerrarPanel();
    document.addEventListener('keydown', escape);
    document.addEventListener('click', fuera);
    escritorio.addEventListener('change', alCambiarAncho);
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      document.removeEventListener('keydown', escape);
      document.removeEventListener('click', fuera);
      escritorio.removeEventListener('change', alCambiarAncho);
      bloquearDesplazamiento(false);
    });
  }

  protected saltar(ev: Event): void {
    ev.preventDefault();
    this.principal().nativeElement.focus();
  }

  // --- panel del menú (celular y tableta) -------------------------------------------------------

  protected abrirPanel(): void {
    const panel = this.panel().nativeElement;
    if (panel.open) return;
    bloquearDesplazamiento(true);
    panel.showModal();
    this.panelAbierto.set(true);
    // el foco empieza en la sección activa (o en la primera)
    const activo = panel.querySelector<HTMLElement>('a.activo') ?? panel.querySelector<HTMLElement>('nav a');
    activo?.focus();
  }

  protected cerrarPanel(): void {
    const panel = this.panel().nativeElement;
    if (panel.open) panel.close();
  }

  /** Se cierre como se cierre (botón, Escape, tocar fuera, navegar), el foco vuelve al botón de menú. */
  protected alCerrarPanel(): void {
    bloquearDesplazamiento(false);
    this.panelAbierto.set(false);
    const boton = this.botonMenu().nativeElement;
    if (boton.offsetParent) afterNextRender(() => boton.focus({ preventScroll: true }), { injector: this.injector });
  }

  /** Un toque en el fondo (fuera del cuerpo del panel) lo cierra. */
  protected alTocarPanel(ev: MouseEvent): void {
    if (ev.target === this.panel().nativeElement) this.cerrarPanel();
  }

  // --- menú de la cuenta ------------------------------------------------------------------------

  protected alSalirFocoCuenta(ev: FocusEvent): void {
    const destino = ev.relatedTarget as Node | null;
    if (destino && !this.cuenta().nativeElement.contains(destino)) this.cuentaAbierta.set(false);
  }

  /** La portada con la sesión abierta (la guarda deja pasar con este estado de navegación). */
  protected verSitioPublico(): void {
    this.cuentaAbierta.set(false);
    void this.router.navigateByUrl('/', { state: { publico: true } });
  }

  /** Salir: avisa al backend, limpia la sesión y vuelve al sitio público. */
  protected async salir(): Promise<void> {
    this.cuentaAbierta.set(false);
    this.anuncio.set('Saliendo…');
    await this.sesion.salir();
    await this.router.navigateByUrl('/');
  }
}

/** Sin desplazamiento de la página mientras el panel modal está abierto (la posición se conserva). */
function bloquearDesplazamiento(si: boolean): void {
  document.documentElement.classList.toggle('sin-desplazamiento', si);
}
