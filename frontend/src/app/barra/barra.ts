import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IsActiveMatchOptions, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { DESTINO_CTA, ENLACES_BARRA, TEXTO_CTA } from '../contenido';
import { INICIO_DE, Sesion } from '../sesion/sesion';
import { VarianteBarra } from './variante-barra';

/**
 * Barra flotante en píldora, persistente en todas las rutas. Sus colores son variables CSS
 * (--barra-*, --boton-*, --punto) que TemaService anima al cambiar de instrumento.
 * Por debajo de 1280 px los enlaces, "Ingresar" y el botón van en un menú desplegable
 * (patrón de divulgación): aria-expanded, Escape cierra y devuelve el foco al botón,
 * se cierra al navegar, al salir el foco de la barra o al tocar fuera. El toque fuera cae en
 * un velo que solo cierra: no llega a la tarjeta, enlace o botón que hay debajo.
 *
 * Con sesión, "Ingresar" y el botón de la lista de espera se cambian por el nombre de la persona, que
 * abre un menú (también de divulgación) con la zona de su rol ("Mi aprendizaje" para ESTUDIANTE, "Mis
 * cursos" para PROFESOR, "Administración" para ADMIN: nadie ve la de otro), "Mi cuenta" y "Salir"; en celular y tableta esas
 * opciones van directamente en el panel. Mientras se comprueba la sesión al cargar, ese hueco se
 * reserva vacío: no aparece "Ingresar" para luego cambiar.
 */
@Component({
  selector: 'app-barra',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <!-- Velo bajo el menú abierto: un toque fuera solo cierra el menú y no activa lo de debajo. -->
    @if (abierto()) {
      <div class="velo" aria-hidden="true" (click)="cerrar()"></div>
    }
    <header class="barra" #cabecera (focusout)="alSalirFoco($event)"
            [class.clara]="variante() === 'clara'" [class.oscura]="variante() === 'oscura'">
      <nav class="pildora" aria-label="Principal">
        <a class="logo" routerLink="/" aria-label="DaCapo, ir al inicio">DaCapo</a>
        <button #botonMenu type="button" class="hamburguesa" aria-controls="menu-principal"
                [attr.aria-expanded]="abierto()" (click)="alternar()">
          <span class="sr-only">{{ abierto() ? 'Cerrar el menú' : 'Abrir el menú' }}</span>
          <span class="rayas" aria-hidden="true" [class.cruz]="abierto()"><span></span><span></span><span></span></span>
        </button>
        <!-- En escritorio el menú se integra en la píldora (display: contents); en celular y tableta es un panel. -->
        <div id="menu-principal" class="menu" [class.abierto]="abierto()" (click)="alElegir($event)">
          <ul class="enlaces">
            @for (e of enlaces; track e.texto) {
              <li>
                <a [routerLink]="e.ruta" [fragment]="e.fragmento"
                   routerLinkActive="activo" [routerLinkActiveOptions]="e.fragmento ? conFragmento : subruta"
                   ariaCurrentWhenActive="page">{{ e.texto }}</a>
              </li>
            }
          </ul>
          <div class="lado">
            @switch (estado()) {
              @case ('con-sesion') {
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
                  <div id="menu-cuenta" class="menu-cuenta" [class.abierto]="cuentaAbierta()">
                    <p class="quien">
                      <span class="sr-only">Sesión iniciada como </span>
                      <span class="quien-nombre">{{ usuario()?.nombre }}</span>
                      <span class="quien-correo">{{ usuario()?.correo }}</span>
                    </p>
                    <!-- solo la zona de su rol: Mi aprendizaje, Mis cursos o Administración -->
                    @if (inicio(); as i) {
                      <a class="opcion" [routerLink]="i.ruta" routerLinkActive="activo"
                         ariaCurrentWhenActive="page">{{ i.texto }}</a>
                    }
                    <a class="opcion" routerLink="/mi-cuenta" routerLinkActive="activo"
                       ariaCurrentWhenActive="page">Mi cuenta</a>
                    <button type="button" class="opcion" (click)="salir()">Salir</button>
                  </div>
                </div>
              }
              @case ('comprobando') {
                <span class="reserva" aria-hidden="true"></span>
              }
              @default {
                <a #enlaceIngresar class="ingresar" routerLink="/ingresar" routerLinkActive="activo"
                   ariaCurrentWhenActive="page">Ingresar</a>
                <a class="cta" [routerLink]="destino">
                  <span class="punto" aria-hidden="true"></span>
                  {{ textoCta }}
                </a>
              }
            }
          </div>
        </div>
      </nav>
      <p class="sr-only" role="status">{{ anuncio() }}</p>
    </header>
  `,
  styles: `
    .barra {
      position: fixed;
      inset: 16px 16px auto 16px;
      z-index: 50;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }
    /* Variante impuesta por la sección de debajo (si no, la del tema) */
    .barra.clara {
      --barra-bg: var(--dc-crema);
      --barra-texto: var(--dc-tinta);
      --boton-bg: var(--dc-tinta);
      --boton-texto: var(--dc-crema);
    }
    .barra.oscura {
      --barra-bg: var(--dc-bosque-profundo);
      --barra-texto: var(--dc-crema);
      --boton-bg: var(--dc-crema);
      --boton-texto: var(--dc-tinta);
    }
    .pildora,
    .cta,
    .hamburguesa {
      transition: background-color 0.35s ease, color 0.35s ease;
    }
    .pildora {
      pointer-events: auto;
      width: 100%;
      max-width: 1360px;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 8px 8px 8px 28px;
      border-radius: 999px;
      background: var(--barra-bg);
      color: var(--barra-texto);
      box-shadow: 0 10px 30px -18px rgb(20 40 29 / 0.45);
    }
    .logo {
      display: inline-flex;
      align-items: center;
      min-height: 44px; /* área táctil; el alto de la píldora no cambia */
      font-weight: 900;
      font-size: 26px;
      letter-spacing: -0.04em;
      line-height: 1;
      color: inherit;
      text-decoration: none;
      flex: none;
    }
    .enlaces {
      display: flex;
      gap: 4px;
      margin: 0 auto;
      padding: 0;
      list-style: none;
    }
    .enlaces a {
      display: block;
      padding: 10px 14px;
      border-radius: 999px;
      font-size: 16px;
      font-weight: 500;
      line-height: 1.2;
      color: inherit;
      text-decoration: none;
      white-space: nowrap;
      transition: background-color 0.2s;
    }
    .enlaces a.activo,
    .ingresar.activo {
      background: color-mix(in srgb, currentColor 12%, transparent);
    }
    .ingresar {
      flex: none;
      padding: 10px 14px;
      border-radius: 999px;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.2;
      color: inherit;
      text-decoration: none;
    }
    @media (hover: hover) {
      .ingresar:hover,
      .enlaces a:hover {
        background: color-mix(in srgb, currentColor 10%, transparent);
      }
    }
    .cta {
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 14px 22px 14px 18px;
      border-radius: 999px;
      background: var(--boton-bg);
      color: var(--boton-texto);
      font-size: 16px;
      font-weight: 600;
      line-height: 1.2;
      text-decoration: none;
      white-space: nowrap;
      transition: transform 0.2s;
    }
    .punto {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--punto);
      flex: none;
    }
    .menu {
      display: contents;
    }

    /* Lado derecho: ancho fijo en escritorio para que los enlaces centrados no se muevan
       al cambiar "Ingresar" + botón por el nombre (o mientras se comprueba la sesión). */
    .lado {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 16px;
      min-width: 368px; /* "Ingresar" (94) + 16 + botón (255) a 1440 px */
    }
    .reserva {
      display: block;
      height: 48px;
    }
    .cuenta {
      position: relative;
    }
    .usuario {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      min-height: 48px;
      max-width: 300px;
      padding: 6px 18px 6px 6px;
      border: 0;
      border-radius: 999px;
      background: var(--boton-bg);
      color: var(--boton-texto);
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.2;
      cursor: pointer;
      transition: background-color 0.35s ease, color 0.35s ease;
    }
    .inicial {
      flex: none;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: var(--punto);
      color: var(--dc-tinta);
      font-size: 16px;
      font-weight: 800;
    }
    .nombre {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .flecha {
      flex: none;
      width: 12px;
      height: 8px;
      transition: transform 0.2s;
    }
    .usuario[aria-expanded='true'] .flecha {
      transform: rotate(180deg);
    }
    .menu-cuenta {
      display: none;
      position: absolute;
      top: calc(100% + 14px);
      right: 0;
      width: 290px;
      padding: 8px;
      border-radius: 24px;
      background: var(--barra-bg);
      color: var(--barra-texto);
      box-shadow: 0 18px 40px -20px rgb(20 40 29 / 0.55);
    }
    .menu-cuenta.abierto {
      display: grid;
      gap: 2px;
      animation: aparecer 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .quien {
      display: grid;
      gap: 2px;
      margin: 0 0 4px;
      padding: 10px 14px 12px;
      border-bottom: 1px solid color-mix(in srgb, currentColor 15%, transparent);
      line-height: 1.3;
    }
    .quien-nombre {
      font-weight: 700;
      overflow-wrap: anywhere;
    }
    .quien-correo {
      font-size: 14px;
      overflow-wrap: anywhere;
    }
    .opcion {
      display: flex;
      align-items: center;
      width: 100%;
      min-height: 44px;
      padding: 0 14px;
      border: 0;
      border-radius: 14px;
      background: none;
      color: inherit;
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      text-align: left;
      text-decoration: none;
      cursor: pointer;
    }
    .opcion.activo {
      background: color-mix(in srgb, currentColor 12%, transparent);
    }
    @media (hover: hover) {
      .opcion:hover {
        background: color-mix(in srgb, currentColor 10%, transparent);
      }
    }

    .velo {
      display: none;
    }
    .hamburguesa {
      display: none;
    }

    /* Celular y tableta: logo + botón de menú; el menú es un panel bajo la píldora */
    @media (max-width: 1279px) {
      .velo {
        display: block;
        position: fixed;
        inset: 0;
        z-index: 49;
        background: rgb(20 40 29 / 0.28);
        animation: velar 0.22s ease-out;
        -webkit-tap-highlight-color: transparent;
      }
      .barra {
        inset: 12px 12px auto 12px;
      }
      .pildora {
        position: relative;
        justify-content: space-between;
        padding: 6px 6px 6px 22px;
      }
      .logo {
        font-size: 24px;
      }
      .hamburguesa {
        display: grid;
        place-items: center;
        width: 48px;
        height: 48px;
        border: 0;
        border-radius: 50%;
        background: var(--boton-bg);
        color: var(--boton-texto);
        cursor: pointer;
      }
      .rayas {
        position: relative;
        width: 20px;
        height: 14px;
      }
      .rayas span {
        position: absolute;
        left: 0;
        width: 100%;
        height: 2px;
        border-radius: 2px;
        background: currentColor;
        transition: transform 0.25s, opacity 0.2s;
      }
      .rayas span:nth-child(1) { top: 0; }
      .rayas span:nth-child(2) { top: 6px; }
      .rayas span:nth-child(3) { top: 12px; }
      .cruz span:nth-child(1) { transform: translateY(6px) rotate(45deg); }
      .cruz span:nth-child(2) { opacity: 0; }
      .cruz span:nth-child(3) { transform: translateY(-6px) rotate(-45deg); }
      .menu {
        display: none;
        position: absolute;
        top: calc(100% + 8px);
        left: 0;
        right: 0;
        max-height: calc(100svh - 96px);
        overflow-y: auto;
        flex-direction: column;
        gap: 6px;
        padding: 12px;
        border-radius: 28px;
        background: var(--barra-bg);
        color: var(--barra-texto);
        box-shadow: 0 18px 40px -20px rgb(20 40 29 / 0.55);
      }
      .menu.abierto {
        display: flex;
        animation: aparecer 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
      }
      .enlaces {
        flex-direction: column;
        gap: 2px;
        margin: 0;
      }
      .enlaces a,
      .ingresar {
        display: flex;
        align-items: center;
        min-height: 48px;
        padding: 0 16px;
        border-radius: 16px;
        font-size: 18px;
      }
      .ingresar {
        border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent);
        border-radius: 0 0 16px 16px;
        padding-top: 4px;
      }
      .cta {
        justify-content: center;
        min-height: 56px;
        margin-top: 6px;
        white-space: normal;
        text-align: center;
      }
      /* La cuenta va dentro del panel: sin botón con el nombre, las opciones a la vista */
      .lado {
        display: contents;
      }
      .reserva,
      .usuario {
        display: none;
      }
      .menu-cuenta,
      .menu-cuenta.abierto {
        display: grid;
        gap: 2px;
        position: static;
        width: auto;
        margin-top: 4px;
        padding: 6px 0 0;
        border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent);
        border-radius: 0;
        box-shadow: none;
        animation: none;
      }
      .quien {
        margin: 0;
        padding: 8px 16px 10px;
        border-bottom: 0;
      }
      .opcion {
        min-height: 48px;
        padding: 0 16px;
        border-radius: 16px;
        font-size: 18px;
      }
    }
    @media (max-width: 1279px) and (prefers-reduced-motion: reduce) {
      .menu.abierto,
      .velo { animation: none; }
      .flecha { transition: none; }
      .rayas span { transition: none; }
    }
    @keyframes velar {
      from { opacity: 0; }
    }
    @keyframes aparecer {
      from { opacity: 0; transform: translateY(-8px); }
    }
    @media (hover: hover) {
      .cta:hover {
        transform: translateY(-1px);
      }
    }
  `,
})
export class Barra {
  protected readonly abierto = signal(false);
  protected readonly cuentaAbierta = signal(false);
  /** Aviso para lectores de pantalla ("Has salido de tu cuenta.") */
  protected readonly anuncio = signal('');
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly estado = this.sesion.estado;
  protected readonly usuario = this.sesion.usuario;
  protected readonly inicio = computed(() => {
    const rol = this.usuario()?.rol;
    return rol ? INICIO_DE[rol] : null;
  });
  protected readonly inicial = computed(() => ([...(this.usuario()?.nombre.trim() ?? '')][0] ?? '·').toLocaleUpperCase('es'));
  private readonly cuenta = viewChild<ElementRef<HTMLElement>>('cuenta');
  private readonly botonCuenta = viewChild<ElementRef<HTMLButtonElement>>('botonCuenta');
  private readonly enlaceIngresar = viewChild<ElementRef<HTMLElement>>('enlaceIngresar');
  protected readonly variante = inject(VarianteBarra).actual;
  private readonly cabecera = viewChild.required<ElementRef<HTMLElement>>('cabecera');
  private readonly botonMenu = viewChild.required<ElementRef<HTMLButtonElement>>('botonMenu');

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => {
        this.abierto.set(false);
        this.cuentaAbierta.set(false);
      });

    const escape = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (this.cuentaAbierta()) {
        this.cuentaAbierta.set(false);
        this.botonCuenta()?.nativeElement.focus();
      } else if (this.abierto()) {
        this.abierto.set(false);
        this.botonMenu().nativeElement.focus();
      }
    };
    // un clic fuera del menú de la cuenta lo cierra
    const fuera = (ev: MouseEvent) => {
      const cuenta = this.cuenta()?.nativeElement;
      if (this.cuentaAbierta() && cuenta && !cuenta.contains(ev.target as Node)) this.cuentaAbierta.set(false);
    };
    document.addEventListener('keydown', escape);
    document.addEventListener('click', fuera);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('click', fuera);
    });
  }

  /** Salir: avisa al backend, limpia la sesión y, si la pantalla la exigía, vuelve a la portada. */
  protected async salir(): Promise<void> {
    this.cuentaAbierta.set(false);
    this.anuncio.set('');
    const protegida = this.sesion.enRutaProtegida();
    await this.sesion.salir();
    this.anuncio.set('Has salido de tu cuenta.');
    if (protegida) {
      await this.router.navigateByUrl('/');
    } else {
      // el botón ya no existe: el foco pasa a "Ingresar", que ocupa su lugar
      afterNextRender(() => this.enlaceIngresar()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  /** Si el foco sale del menú de la cuenta, se cierra. */
  protected alSalirFocoCuenta(ev: FocusEvent): void {
    const destino = ev.relatedTarget as Node | null;
    if (destino && !this.cuenta()?.nativeElement.contains(destino)) this.cuentaAbierta.set(false);
  }

  protected cerrar(): void {
    this.abierto.set(false);
  }

  /** Cualquier enlace del menú lo cierra, también el de la página en la que ya se está. */
  protected alElegir(ev: Event): void {
    if ((ev.target as Element).closest('a')) this.abierto.set(false);
  }

  protected alternar(): void {
    this.abierto.update((v) => !v);
  }

  /** Si el foco sale de la barra (Tab más allá del último enlace), el menú se cierra. */
  protected alSalirFoco(ev: FocusEvent): void {
    const destino = ev.relatedTarget as Node | null;
    if (destino && !this.cabecera().nativeElement.contains(destino)) this.abierto.set(false);
  }

  protected readonly enlaces = ENLACES_BARRA;
  protected readonly textoCta = TEXTO_CTA;
  protected readonly destino = DESTINO_CTA;
  /** /instrumentos queda activo también en /instrumentos/:slug */
  protected readonly subruta: IsActiveMatchOptions = {
    paths: 'subset', fragment: 'ignored', queryParams: 'ignored', matrixParams: 'ignored',
  };
  /** los enlaces a secciones de inicio solo se marcan con su fragmento */
  protected readonly conFragmento: IsActiveMatchOptions = {
    paths: 'exact', fragment: 'exact', queryParams: 'ignored', matrixParams: 'ignored',
  };
}
