import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild,
} from '@angular/core';
import { IsActiveMatchOptions, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { DESTINO_CTA, ENLACES_BARRA, TEXTO_EMPEZAR } from '../contenido';
import { INICIO_DE, Sesion } from '../sesion/sesion';
import { VarianteBarra } from './variante-barra';

/**
 * Barra flotante en píldora del sitio público (solo en el marco público, nunca dentro de los módulos). Sus colores son variables CSS
 * (--barra-*, --boton-*, --punto) que TemaService anima al cambiar de instrumento.
 * Enlaces a páginas propias (Instrumentos, Planes, Profesores, Recursos, Ayuda); las secciones de la portada
 * están en el pie. El de la página actual lleva aria-current="page" y se marca con fondo y subrayado.
 * Por debajo de 1280 px los enlaces, "Ingresar" y "Empezar" van en un menú desplegable
 * (patrón de divulgación): aria-expanded, el Tab da la vuelta dentro del botón y el menú mientras está
 * abierto, Escape cierra y devuelve el foco al botón, y se cierra al navegar, al pasar a escritorio o al
 * tocar fuera. El toque fuera cae en un velo que solo cierra: no llega a lo que hay debajo.
 *
 * Con sesión (se llega con "Ver sitio público"), "Ingresar" y "Empezar" se cambian
 * por un único botón de vuelta al módulo de su rol ("Mi aprendizaje", "Área de profesor" o
 * "Administración": nadie ve el de otro). La cuenta y "Salir" están en el marco de la aplicación.
 * Mientras se comprueba la sesión al cargar, ese hueco se reserva vacío: no aparece "Ingresar" para luego cambiar.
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
    <header class="barra" #cabecera (focusout)="alSalirFoco($event)" (keydown)="alTeclear($event)"
            [class.clara]="variante() === 'clara'" [class.oscura]="variante() === 'oscura'">
      <nav class="pildora" aria-label="Principal">
        <a class="logo" routerLink="/" aria-label="DaCapo, ir al inicio">DaCapo</a>
        <button #botonMenu type="button" class="hamburguesa" aria-controls="menu-principal"
                [attr.aria-expanded]="abierto()" (click)="alternar()">
          <span class="sr-only">{{ abierto() ? 'Cerrar el menú' : 'Abrir el menú' }}</span>
          <span class="rayas" aria-hidden="true" [class.cruz]="abierto()"><span></span><span></span><span></span></span>
        </button>
        <!-- En escritorio el menú se integra en la píldora (display: contents); en celular y tableta es un panel. -->
        <div #menu id="menu-principal" class="menu" [class.abierto]="abierto()" (click)="alElegir($event)">
          <ul class="enlaces">
            @for (e of enlaces; track e.ruta) {
              <li>
                <a [routerLink]="e.ruta" [state]="estadoNavegacion()"
                   routerLinkActive="activo" [routerLinkActiveOptions]="subruta"
                   ariaCurrentWhenActive="page">{{ e.texto }}</a>
              </li>
            }
          </ul>
          <div class="lado">
            @switch (estado()) {
              @case ('con-sesion') {
                <!-- con sesión (p. ej. desde "Ver sitio público"): solo el camino de vuelta a su módulo;
                     la cuenta y "Salir" están en el marco de la aplicación -->
                @if (inicio(); as i) {
                  <a class="cta" [routerLink]="i.ruta">
                    <span class="punto" aria-hidden="true"></span>
                    {{ i.texto }}
                  </a>
                }
              }
              @case ('comprobando') {
                <span class="reserva" aria-hidden="true"></span>
              }
              @default {
                <a class="ingresar" routerLink="/ingresar" routerLinkActive="activo"
                   ariaCurrentWhenActive="page">Ingresar</a>
                <a class="cta" [routerLink]="destino" routerLinkActive="activo" ariaCurrentWhenActive="page">
                  <span class="punto" aria-hidden="true"></span>
                  {{ textoEmpezar }}
                </a>
              }
            }
          </div>
        </div>
      </nav>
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
      display: flex;
      align-items: center;
      min-height: 44px; /* objetivo táctil */
      box-sizing: border-box;
      padding: 0 14px;
      border-radius: 999px;
      font-size: 16px;
      font-weight: 500;
      line-height: 1.2;
      color: inherit;
      text-decoration: none;
      white-space: nowrap;
      transition: background-color 0.2s;
    }
    /* Página actual: fondo y subrayado en el color del texto (se ve igual en los tres temas y variantes) */
    .enlaces a.activo,
    .ingresar.activo {
      background: color-mix(in srgb, currentColor 14%, transparent);
      text-decoration: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 6px;
    }
    .cta.activo {
      box-shadow: 0 0 0 2px var(--barra-bg), 0 0 0 4px var(--boton-bg);
    }
    .ingresar {
      flex: none;
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      box-sizing: border-box;
      padding: 0 14px;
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
      min-width: 240px; /* "Ingresar" + 16 + "Empezar" a 1440 px; con sesión cabe el botón de vuelta */
    }
    .reserva {
      display: block;
      height: 48px;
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
      .reserva {
        display: none;
      }
    }
    @media (max-width: 1279px) and (prefers-reduced-motion: reduce) {
      .menu.abierto,
      .velo { animation: none; }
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
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);
  protected readonly estado = this.sesion.estado;
  protected readonly inicio = computed(() => {
    const rol = this.sesion.usuario()?.rol;
    return rol ? INICIO_DE[rol] : null;
  });
  protected readonly variante = inject(VarianteBarra).actual;
  private readonly cabecera = viewChild.required<ElementRef<HTMLElement>>('cabecera');
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  /**
   * Con sesión (viendo el sitio público), los enlaces mantienen ese modo: sin esto, las páginas para
   * visitantes llevarían al módulo del rol (guarda "portada").
   */
  protected readonly estadoNavegacion = computed(() =>
    this.estado() === 'con-sesion' ? { publico: true } : undefined,
  );
  private readonly botonMenu = viewChild.required<ElementRef<HTMLButtonElement>>('botonMenu');

  constructor() {
    // se cierra al navegar
    const sub = this.router.events.subscribe((e) => e instanceof NavigationEnd && this.abierto.set(false));
    const escape = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && this.abierto()) {
        this.abierto.set(false);
        this.botonMenu().nativeElement.focus();
      }
    };
    document.addEventListener('keydown', escape);
    // al pasar a escritorio (o girar la tableta) el menú desaparece: se cierra para no atrapar el foco
    const escritorio = matchMedia('(min-width: 1280px)');
    const alCambiar = (ev: MediaQueryListEvent) => ev.matches && this.abierto.set(false);
    escritorio.addEventListener('change', alCambiar);
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      document.removeEventListener('keydown', escape);
      escritorio.removeEventListener('change', alCambiar);
    });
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

  /**
   * Con el menú abierto el Tab no sale de él: del último enlace vuelve al botón del menú y, con
   * Mayús+Tab, del botón va al último enlace.
   */
  protected alTeclear(ev: KeyboardEvent): void {
    if (ev.key !== 'Tab' || !this.abierto()) return;
    const boton = this.botonMenu().nativeElement;
    const enlaces = Array.from(this.menu().nativeElement.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
    const ultimo = enlaces.at(-1) ?? boton;
    const activo = document.activeElement;
    if (ev.shiftKey && (activo === boton || !this.menu().nativeElement.contains(activo))) {
      ev.preventDefault();
      ultimo.focus();
    } else if (!ev.shiftKey && activo === ultimo) {
      ev.preventDefault();
      boton.focus();
    }
  }

  /** Respaldo: si el foco sale de la barra de otra forma (lector de pantalla, clic), el menú se cierra. */
  protected alSalirFoco(ev: FocusEvent): void {
    const destino = ev.relatedTarget as Node | null;
    if (destino && !this.cabecera().nativeElement.contains(destino)) this.abierto.set(false);
  }

  protected readonly enlaces = ENLACES_BARRA;
  protected readonly textoEmpezar = TEXTO_EMPEZAR;
  protected readonly destino = DESTINO_CTA;
  /** /instrumentos queda activo también en /instrumentos/:slug */
  protected readonly subruta: IsActiveMatchOptions = {
    paths: 'subset', fragment: 'ignored', queryParams: 'ignored', matrixParams: 'ignored',
  };
}
