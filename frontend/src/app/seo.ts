import { DOCUMENT, inject } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';

/** Descripción por defecto (la misma que index.html) para las rutas que no traen la suya. */
/** Lanzamiento solo con piano (lanzamiento.ts): si se reactiva otro instrumento, revisar este texto. */
const DESCRIPCION = 'Aprende piano desde cero con clases en video y materiales para practicar a tu ritmo.';

/**
 * SEO básico al navegar: meta description y og:description de la ruta (data.descripcion), og:title igual que
 * el título, y meta robots "noindex" en las rutas marcadas con data.indexar = false (módulos con sesión,
 * ingresar, registro y 404). Se llama una vez desde App. Con el DOM directamente (no con el servicio Meta)
 * para no sumar peso a la carga inicial.
 */
export function vigilarSeo(): () => void {
  const router = inject(Router);
  const doc = inject(DOCUMENT);
  const poner = (atributo: 'name' | 'property', clave: string, valor: string | null) => {
    let m = doc.head.querySelector<HTMLMetaElement>(`meta[${atributo}="${clave}"]`);
    if (valor === null) return m?.remove();
    if (!m) {
      m = doc.createElement('meta');
      m.setAttribute(atributo, clave);
      doc.head.appendChild(m);
    }
    m.content = valor;
  };
  const sub = router.events.subscribe((e) => {
    if (!(e instanceof NavigationEnd)) return;
    let descripcion = DESCRIPCION;
    let indexar = true;
    for (let r: ActivatedRouteSnapshot | null = router.routerState.snapshot.root; r; r = r.firstChild) {
      const datos = r.routeConfig?.data;
      if (datos?.['descripcion']) descripcion = datos['descripcion'] as string;
      if (datos?.['indexar'] === false) indexar = false;
    }
    poner('name', 'description', descripcion);
    poner('property', 'og:description', descripcion);
    poner('name', 'robots', indexar ? null : 'noindex, nofollow');
    // el título lo pone el router (o la pantalla) después de este evento
    queueMicrotask(() => poner('property', 'og:title', doc.title));
  });
  return () => sub.unsubscribe();
}
