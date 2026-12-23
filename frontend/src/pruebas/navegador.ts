/**
 * Lo que jsdom no trae y la aplicación usa: matchMedia, Web Locks, <dialog> modal, IntersectionObserver,
 * ResizeObserver y CSS.escape. Cada sustituto hace lo mismo que el navegador en lo que la aplicación necesita,
 * y las pruebas lo manejan desde aquí (cambiar un medio, hacer visible un elemento…).
 */

// --- matchMedia --------------------------------------------------------------------------------

class Medio extends EventTarget {
  matches = false;
  constructor(readonly media: string) {
    super();
  }
  // forma antigua, que todavía usa GSAP
  addListener(f: EventListener): void {
    this.addEventListener('change', f);
  }
  removeListener(f: EventListener): void {
    this.removeEventListener('change', f);
  }
}

/**
 * El archivo de arranque y las pruebas se empaquetan por separado y cada uno tiene su copia de este módulo:
 * lo que comparten vive en globalThis, para que la prueba maneje el mismo navegador que ve la aplicación.
 */
export function compartido<T>(nombre: string, crear: () => T): T {
  const g = globalThis as unknown as Record<string, T>;
  return (g[`__dacapo_${nombre}`] ??= crear());
}

const medios = compartido('medios', () => new Map<string, Medio>());

function medio(consulta: string): Medio {
  let m = medios.get(consulta);
  if (!m) medios.set(consulta, (m = new Medio(consulta)));
  return m;
}

/** Hace que la consulta de medios se cumpla (o deje de cumplirse) y avisa a quien la escucha. */
export function fijarMedio(consulta: string, seCumple: boolean): void {
  const m = medio(consulta);
  if (m.matches === seCumple) return;
  m.matches = seCumple;
  m.dispatchEvent(Object.assign(new Event('change'), { matches: seCumple, media: consulta }));
}

// --- observadores ------------------------------------------------------------------------------

type Entrada = Pick<IntersectionObserverEntry, 'isIntersecting' | 'intersectionRatio' | 'target'>;

const observadores = compartido('observadores', () => new Set<ObservadorVista>());

class ObservadorVista {
  readonly elementos = new Set<Element>();
  constructor(readonly avisar: (e: Entrada[], o: ObservadorVista) => void, readonly opciones?: IntersectionObserverInit) {
    observadores.add(this);
  }
  observe(el: Element): void {
    this.elementos.add(el);
  }
  unobserve(el: Element): void {
    this.elementos.delete(el);
  }
  disconnect(): void {
    this.elementos.clear();
    observadores.delete(this);
  }
}

/** El elemento entra o sale de la pantalla: avisa a todos los que lo observan. */
export function ponerALaVista(el: Element, visible: boolean): void {
  for (const o of [...observadores]) {
    if (o.elementos.has(el)) o.avisar([{ target: el, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 }], o);
  }
}

/** Cuántos observadores siguen mirando el elemento. */
export function observadoresDe(el: Element): number {
  return [...observadores].filter((o) => o.elementos.has(el)).length;
}

class ObservadorTamano {
  observe(): void {
    // jsdom no calcula tamaños: nunca hay nada que avisar
  }
  unobserve(): void {
    // ídem
  }
  disconnect(): void {
    // ídem
  }
}

// --- Web Locks ---------------------------------------------------------------------------------

/** Una cola por nombre: la tarea siguiente empieza cuando termina la anterior, como en el navegador. */
class Candados {
  private readonly colas = new Map<string, Promise<unknown>>();
  request<T>(nombre: string, tarea: () => Promise<T>): Promise<T> {
    const anterior = this.colas.get(nombre) ?? Promise.resolve();
    const turno = anterior.then(tarea, tarea);
    this.colas.set(nombre, turno.catch(() => undefined));
    return turno;
  }
}

// --- instalación -------------------------------------------------------------------------------

function definir(objeto: object, nombre: string, value: unknown): void {
  Object.defineProperty(objeto, nombre, { value, configurable: true, writable: true });
}

export function prepararNavegador(): void {
  definir(globalThis, 'matchMedia', medio);
  definir(window, 'matchMedia', medio);
  definir(globalThis, 'IntersectionObserver', ObservadorVista);
  definir(globalThis, 'ResizeObserver', ObservadorTamano);
  definir(globalThis, 'CSS', { escape: (s: string) => s.replace(/[^\w-]/g, (c) => `\\${c}`) });
  definir(globalThis, 'scrollTo', () => undefined);
  definir(HTMLDialogElement.prototype, 'showModal', function (this: HTMLDialogElement) {
    if (this.open) throw new DOMException('Ya está abierto', 'InvalidStateError');
    this.open = true;
    this.querySelector<HTMLElement>('[autofocus]')?.focus();
  });
  definir(HTMLDialogElement.prototype, 'close', function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    queueMicrotask(() => this.dispatchEvent(new Event('close')));
  });
}

/** Antes de cada prueba: como un navegador recién abierto. */
export function navegadorNuevo(): void {
  const { window: ventana } = (globalThis as unknown as { jsdom: { window: Window } }).jsdom;
  // Node define su propio localStorage (vacío sin un archivo): se usa el de jsdom
  definir(globalThis, 'localStorage', ventana.localStorage);
  definir(globalThis, 'sessionStorage', ventana.sessionStorage);
  localStorage.clear();
  sessionStorage.clear();
  medios.clear();
  medio('(prefers-reduced-motion: no-preference)').matches = true;
  observadores.clear();
  definir(navigator, 'locks', new Candados());
  history.replaceState(null, '', '/');
}
