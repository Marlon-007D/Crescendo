import { ChangeDetectionStrategy, Component, DestroyRef, Injector, afterNextRender, effect, inject, untracked } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { vigilarSeo } from './seo';
import { INICIO_DE, Rol, Sesion, destinoSeguro } from './sesion/sesion';

/**
 * Raíz: solo el router. La barra y el pie públicos viven en el marco público y el menú de cada rol en el
 * marco de la aplicación; los dos se cargan en diferido (ver app.routes.ts).
 *
 * Además vigila la sesión mientras se está en una pantalla (las guardas solo actúan al navegar): si en
 * otra pestaña se entra con otra cuenta o cambia el rol, el módulo que no le corresponde se cambia por el
 * inicio del rol nuevo; y si la sesión aparece estando en /ingresar o /registro, se sigue al destino.
 * Si la sesión se pierde, Sesion ya lleva a /ingresar (y vuelta aquí) desde las pantallas protegidas.
 *
 * Y al cambiar de página (no en la primera carga ni al saltar a una sección con #ancla) lleva el foco al
 * título de la página nueva, o al contenido principal (#contenido, en los dos marcos) si no lo tiene: el
 * lector de pantalla la anuncia y el Tab sigue desde ahí, no desde el enlace que se pulsó.
 *
 * Y mantiene la descripción y el noindex de cada página (seo.ts).
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet />`,
})
export class App {
  private readonly sesion = inject(Sesion);
  private readonly router = inject(Router);

  constructor() {
    this.enfocarAlNavegar();
    inject(DestroyRef).onDestroy(vigilarSeo());
    effect(() => {
      const usuario = this.sesion.usuario();
      if (this.sesion.estado() !== 'con-sesion' || !usuario) return;
      untracked(() => this.ajustarARol(usuario.rol));
    });
  }

  private enfocarAlNavegar(): void {
    const injector = inject(Injector);
    let anterior: string | null = null;
    let cancelar: (() => void) | undefined;
    const sub = this.router.events.subscribe((e) => {
      if (!(e instanceof NavigationEnd)) return;
      const ruta = soloRuta(e.urlAfterRedirects);
      // la primera carga no mueve el foco (el lector empieza por el principio de la página)
      const cambia = anterior !== null && ruta !== anterior;
      anterior = ruta;
      if (!cambia || e.urlAfterRedirects.includes('#')) return;
      cancelar?.();
      afterNextRender(() => (cancelar = enfocarTitulo()), { injector });
    });
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      cancelar?.();
    });
  }

  private ajustarARol(rol: Rol): void {
    // una navegación en marcha ya pasa por las guardas
    if (this.router.currentNavigation()) return;
    const snapshot = this.router.routerState.snapshot;
    const roles = rolesDeRuta(snapshot.root);
    if (roles && !roles.includes(rol)) {
      void this.router.navigateByUrl(INICIO_DE[rol].ruta, { replaceUrl: true });
      return;
    }
    if (/^\/(ingresar|registro)(?:[/?#]|$)/.test(this.router.url)) {
      const volver = this.router.parseUrl(this.router.url).queryParamMap.get('volver');
      void this.router.navigateByUrl(destinoSeguro(volver, rol), { replaceUrl: true });
    }
  }
}

/**
 * Enfoca el h1 de #contenido; si la página aún no lo tiene (llega con los datos), enfoca #contenido y, si el
 * título aparece en los 3 s siguientes y el foco no se ha movido, pasa a él. Devuelve cómo dejar de esperar.
 */
function enfocarTitulo(): (() => void) | undefined {
  const main = document.getElementById('contenido');
  if (!main) return undefined;
  const enfocar = (h1: HTMLElement) => {
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  };
  const titulo = main.querySelector<HTMLElement>('h1');
  if (titulo) {
    enfocar(titulo);
    return undefined;
  }
  main.focus({ preventScroll: true });
  const observador = new MutationObserver(() => {
    const t = main.querySelector<HTMLElement>('h1');
    if (!t) return;
    parar();
    if (document.activeElement === main) enfocar(t);
  });
  const limite = setTimeout(() => parar(), 3000);
  const parar = () => {
    observador.disconnect();
    clearTimeout(limite);
  };
  observador.observe(main, { childList: true, subtree: true });
  return parar;
}

/** La ruta sin parámetros ni #ancla (cambiar solo la búsqueda o el ancla no es cambiar de página). */
function soloRuta(url: string): string {
  return url.split(/[?#]/)[0];
}

/** Los roles que pide la pantalla actual (data.roles del módulo), o null si cualquiera vale. */
function rolesDeRuta(raiz: ActivatedRouteSnapshot): readonly Rol[] | null {
  let roles: readonly Rol[] | null = null;
  for (let r: ActivatedRouteSnapshot | null = raiz; r; r = r.firstChild) {
    if (r.data['roles']) roles = r.data['roles'] as Rol[];
  }
  return roles;
}
