import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { DESTINO_CTA, FRASE_PORTADA, TEXTO_CTA } from '../contenido';
import { disponible } from '../lanzamiento';
import { TemaService } from '../tema.service';
import { Adorno, FOTOS, InstrumentoId, TEMAS, Tema, srcset, temaDe } from '../temas';

/** Por debajo de este ancho la portada se compone en columna (celular y tableta). */
const COLUMNA = '(max-width: 1279px)';
import { SelectorInstrumento } from './selector-instrumento';
import { CambioAutomatico, Causa } from './cambio-automatico';

/** Cambio automático: cada cuántos segundos, y cuánto espera la primera vez. */
const INTERVALO = 6;
const INICIO = 3;

/**
 * ★ Portada con selector de instrumento (docs/referencias.md, Ramo).
 * El instrumento elegido vive en TemaService (tema de toda la app, colores incluidos).
 * Aquí solo va la coreografía de la portada (~0.9 s): sale el instrumento, entra el nuevo,
 * ola en las letras y adornos. Un clic a mitad corta la animación y va al último.
 */
@Component({
  selector: 'app-portada',
  imports: [SelectorInstrumento, RouterLink],
  templateUrl: './portada.html',
  styleUrl: './portada.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Portada {
  protected readonly tema = inject(TemaService);
  protected readonly temas = TEMAS;
  protected readonly fotos = FOTOS;
  /** tema al crear la portada (el guardado, o el que se eligió en otra ruta) */
  protected readonly inicial: InstrumentoId = this.tema.instrumento();
  protected readonly temaInicial = temaDe(this.inicial);
  private mostrado: InstrumentoId = this.inicial;
  protected readonly letras = [...'DaCapo'];
  protected readonly srcset = srcset;
  protected readonly textoCta = TEXTO_CTA;
  protected readonly destino = DESTINO_CTA;
  protected readonly frase = FRASE_PORTADA;

  /** Las fotos de los otros temas se cargan cuando el navegador queda libre. */
  protected readonly precargar = signal(false);
  protected readonly anuncio = signal('');
  /** composición en columna (celular y tableta): cambia la posición de los adornos */
  protected readonly movil = signal(matchMedia(COLUMNA).matches);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cancelar = new AbortController();
  /** Cambio automático (no guarda el tema). Solo clic o teclado guardan y lo detienen. */
  /** El cambio automático recorre solo los instrumentos disponibles (lanzamiento.ts): con uno, no hay. */
  private readonly rotacion = TEMAS.filter((t) => disponible(t.id)).map((t) => t.id);
  /** El botón existe si hay automático (más de un instrumento disponible y sin movimiento reducido).
   *  Se decide al crear: no aparece de golpe. */
  protected readonly conAuto = this.rotacion.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  protected readonly auto = new CambioAutomatico({
    intervalo: INTERVALO,
    inicio: INICIO,
    barra: () => this.host.nativeElement.querySelector('app-selector-instrumento'),
    fotosListas: () => this.fotosListas(this.siguiente()),
    avanzar: () => this.tema.mostrar(this.siguiente()),
  });
  private ctx?: gsap.Context;
  private mm?: gsap.MatchMedia;
  private tl?: gsap.core.Timeline;
  private reducido = false;

  constructor() {
    afterNextRender(() => {
      const el = this.host.nativeElement;
      this.ctx = gsap.context(() => {
        // El centrado lo pone el CSS (translate: -50%) para el primer pintado; GSAP lo
        // absorbería en píxeles fijos, así que lo pasa a porcentaje y sigue al redimensionar.
        gsap.set(el.querySelectorAll('.instrumento, .sombra'), { x: 0, xPercent: -50 });
        const t0 = this.temaInicial;
        gsap.set(el.querySelector('.peana'), {
          x: 0, y: 0, xPercent: -50, yPercent: t0.peanaBajar, scaleX: t0.peana, scaleY: t0.peanaAlto,
        });
      }, el);

      this.mm = gsap.matchMedia();
      this.mm.add(
        { reducir: '(prefers-reduced-motion: reduce)', normal: '(prefers-reduced-motion: no-preference)' },
        (c) => {
          this.reducido = !!c.conditions?.['reducir'];
          if (this.reducido) {
            // movimiento reducido: no hay cambio automático
            this.auto.detener();
            return;
          }
          if (this.conAuto) this.auto.iniciar();
          // flotación lenta de los adornos (se revierte sola si cambia la preferencia)
          el.querySelectorAll<HTMLElement>('.flota').forEach((f, i) => {
            gsap.to(f, {
              y: i % 2 ? 9 : -9,
              rotation: i % 2 ? 2.5 : -2.5,
              duration: 3.2 + (i % 3) * 0.7,
              ease: 'sine.inOut',
              yoyo: true,
              repeat: -1,
            });
          });
        },
      );

      const idle = (cb: () => void) =>
        'requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 1200);
      idle(() => this.precargar.set(true));

      // Pausas del automático que no dependen de la plantilla: pestaña oculta y portada fuera de pantalla
      const señal = this.cancelar.signal;
      const visibilidad = () => (document.hidden ? this.auto.pausar('oculta') : this.auto.reanudar('oculta'));
      visibilidad();
      document.addEventListener('visibilitychange', visibilidad, { signal: señal });
      const io = new IntersectionObserver(([e]) =>
        e.isIntersecting ? this.auto.reanudar('fuera') : this.auto.pausar('fuera'),
      );
      io.observe(el);
      señal.addEventListener('abort', () => io.disconnect());
    });

    // Cualquier cambio de instrumento (selector u otra ruta) dispara la coreografía.
    effect(() => {
      const id = this.tema.instrumento();
      untracked(() => {
        if (id === this.mostrado || !this.ctx) return;
        this.mostrado = id;
        this.precargar.set(true);
        this.animar(temaDe(id));
      });
    });

    const consulta = matchMedia(COLUMNA);
    const alCambiar = (e: MediaQueryListEvent) => this.movil.set(e.matches);
    consulta.addEventListener('change', alCambiar);

    inject(DestroyRef).onDestroy(() => {
      consulta.removeEventListener('change', alCambiar);
      // sin temporizadores ni escuchas vivos al salir, y la app vuelve al tema guardado
      this.auto.destruir();
      this.cancelar.abort();
      this.tema.restaurar();
      this.tl?.kill();
      this.ctx?.revert();
      this.mm?.revert();
    });
  }

  protected lugar(a: Adorno): { pos: Adorno['pos']; ancho: string } {
    return this.movil() && a.movil ? a.movil : a;
  }

  /** Elección con clic o teclado: guarda el tema, lo anuncia y detiene el automático. */
  protected elegir(id: InstrumentoId): void {
    this.auto.detener();
    if (id !== this.tema.instrumento()) this.anuncio.set(`Mostrando ${temaDe(id).nombre.toLowerCase()}${disponible(id) ? '' : ' (próximamente)'}`);
    this.tema.elegir(id);
  }

  /** Pausa por ratón (solo ratón: en táctil el toque ya es una elección) o por foco. */
  protected pausaRaton(ev: PointerEvent, c: Causa, dentro: boolean): void {
    if (ev.pointerType !== 'mouse') return;
    if (dentro) this.auto.pausar(c);
    else this.auto.reanudar(c);
  }

  protected focoEntra(): void {
    this.auto.pausar('foco');
  }

  protected focoSale(ev: FocusEvent): void {
    const actual = ev.currentTarget as HTMLElement;
    if (!actual.contains(ev.relatedTarget as Node | null)) this.auto.reanudar('foco');
  }

  private siguiente(): InstrumentoId {
    const i = this.rotacion.indexOf(this.tema.instrumento());
    return this.rotacion[(i + 1) % this.rotacion.length] ?? this.tema.instrumento();
  }

  /**
   * Se cumple cuando la foto del instrumento y las de sus adornos ya cargaron. Si alguna no
   * carga, no se cumple y el automático espera. Comprueba cada 400 ms; se cancela al salir.
   */
  private fotosListas(id: InstrumentoId): Promise<void> {
    this.precargar.set(true);
    const el = this.host.nativeElement;
    const esperadas = 1 + temaDe(id).adornos.length;
    const señal = this.cancelar.signal;
    return new Promise((cumplir) => {
      const comprobar = () => {
        if (señal.aborted) return;
        const imgs = Array.from(
          el.querySelectorAll<HTMLImageElement>(`.instrumento[data-id="${id}"] img, .adorno[data-tema="${id}"] img`),
        );
        if (imgs.length >= esperadas && imgs.every((i) => i.complete && i.naturalWidth > 0)) cumplir();
        else setTimeout(comprobar, 400);
      };
      comprobar();
    });
  }

  private animar(t: Tema): void {
    const el = this.host.nativeElement;
    const q = (s: string) => Array.from(el.querySelectorAll<HTMLElement>(s));
    const visible = (n: Element) => Number(gsap.getProperty(n, 'opacity')) > 0.01;

    const nuevo = el.querySelector<HTMLElement>(`.instrumento[data-id="${t.id}"]`)!;
    const sombraNueva = el.querySelector<HTMLElement>(`.sombra[data-id="${t.id}"]`)!;
    const salen = q('.instrumento').filter((n) => n !== nuevo && visible(n));
    const sombrasSalen = q('.sombra').filter((n) => n !== sombraNueva && visible(n));
    const adornosNuevos = q(`.adorno[data-tema="${t.id}"]`);
    const adornosSalen = q('.adorno').filter((n) => n.dataset['tema'] !== t.id && visible(n));
    const peana = el.querySelector('.peana');
    const letras = q('.letra');

    // Sin cola: la animación en curso se corta donde esté y se parte de ese estado.
    this.tl?.kill();

    this.ctx!.add(() => {
      const tl = gsap.timeline();
      this.tl = tl;
      // sin el recorte con el que se pintan los instrumentos ocultos al cargar (ver .instrumento.oculto)
      tl.set(nuevo, { clipPath: 'none', pointerEvents: 'auto' }, 0);

      if (this.reducido) {
        // Movimiento reducido: solo un fundido de color.
        const d = { duration: 0.15, ease: 'none' };
        tl.to([...salen, ...sombrasSalen, ...adornosSalen], { autoAlpha: 0, ...d }, 0)
          .to([nuevo, sombraNueva, ...adornosNuevos], { autoAlpha: 1, y: 0, rotation: 0, scale: 1, ...d }, 0)
          .set(peana, { scaleX: t.peana, scaleY: t.peanaAlto, yPercent: t.peanaBajar }, 0);
        return;
      }

      // 1. Los colores los anima TemaService; aquí, la peana
      tl.to(peana, { scaleX: t.peana, scaleY: t.peanaAlto, yPercent: t.peanaBajar, duration: 0.6, ease: 'power3.inOut' }, 0);

      // 2. Sale lo anterior
      tl.to(salen, { y: 40, rotation: -6, scale: 0.92, autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, 0);
      tl.to(sombrasSalen, { scaleX: 0.3, autoAlpha: 0, duration: 0.25, ease: 'power2.in' }, 0);
      tl.to(adornosSalen, { y: 24, scale: 0.8, autoAlpha: 0, duration: 0.25, stagger: 0.04, ease: 'power2.in' }, 0);

      // 3. Entra el nuevo desde arriba y aterriza
      if (!visible(nuevo)) tl.set(nuevo, { y: -140, rotation: t.giroEntrada, scale: 1.03 }, 0);
      tl.to(nuevo, { autoAlpha: 1, duration: 0.25, ease: 'power1.out' }, 0.2);
      tl.to(nuevo, { y: 0, rotation: 0, scale: 1, duration: 0.7, ease: 'back.out(1.4)' }, 0.2);
      tl.fromTo(
        sombraNueva,
        { scaleX: 0.3, autoAlpha: 0 },
        { scaleX: 1, autoAlpha: 1, duration: 0.4, ease: 'power2.out' },
        0.42,
      );

      // 4. Ola corta en las letras: volver al principio
      tl.to(
        letras,
        {
          keyframes: [
            { y: -8, duration: 0.14, ease: 'power1.out' },
            { y: 0, duration: 0.22, ease: 'power1.in' },
          ],
          stagger: 0.03,
        },
        0.3,
      );

      // 5. Adornos nuevos
      tl.fromTo(
        adornosNuevos,
        { y: -30, scale: 0.8, autoAlpha: 0 },
        { y: 0, scale: 1, autoAlpha: 1, duration: 0.45, stagger: 0.05, ease: 'back.out(1.7)' },
        0.4,
      );
    });
  }
}
