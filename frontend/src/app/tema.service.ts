import { Injectable, computed, signal } from '@angular/core';
import { gsap } from 'gsap';
import { InstrumentoId, TEMA_INICIAL, Tema, esInstrumento, temaDe } from './temas';

const CLAVE = 'dacapo.instrumento';

/**
 * Instrumento elegido = tema de toda la app.
 * - `guardado`: lo que eligió la persona (clic o teclado); se guarda en localStorage.
 * - `instrumento`: lo que se ve ahora. Suele ser el guardado; el cambio automático de la
 *   portada lo cambia con `mostrar()` sin guardarlo, y `restaurar()` vuelve al guardado.
 * - Los colores son variables CSS en <html>; GSAP las anima (0.6 s, o fundido de 0.15 s
 *   con movimiento reducido). Un cambio a mitad corta el anterior: nunca hay cola.
 * - La portada escucha el signal y añade su coreografía (instrumentos, letras, adornos).
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  readonly guardado = signal<InstrumentoId>(instrumentoGuardado());
  readonly instrumento = signal<InstrumentoId>(this.guardado());
  readonly tema = computed<Tema>(() => temaDe(this.instrumento()));

  private tween?: gsap.core.Tween;

  constructor() {
    // Primer pintado ya con el tema guardado, sin animación. Se escriben las variables a mano
    // (lo mismo que hacía gsap.set) porque un tween de GSAP tiene then() y el constructor de un
    // servicio no tiene ngOnInit al que llevarlo: así no queda nada asíncrono aquí.
    const estilo = document.documentElement.style;
    for (const [variable, valor] of Object.entries(this.tema().colores)) estilo.setProperty(variable, valor);
  }

  /** Elección de la persona: se muestra y se guarda. */
  elegir(id: InstrumentoId): void {
    if (id !== this.guardado()) {
      this.guardado.set(id);
      guardar(id);
    }
    this.mostrar(id);
  }

  /** Muestra un instrumento sin guardarlo (cambio automático de la portada). */
  mostrar(id: InstrumentoId): void {
    if (id === this.instrumento()) return;
    this.instrumento.set(id);
    this.tween?.kill();
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tween = gsap.to(document.documentElement, {
      ...temaDe(id).colores,
      duration: reducido ? 0.15 : 0.6,
      ease: reducido ? 'none' : 'power2.inOut',
    });
  }

  /** Vuelve al instrumento guardado (al salir de la portada). */
  restaurar(): void {
    this.mostrar(this.guardado());
  }

  movimientoReducido(): boolean {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}

/** Instrumento guardado en este navegador, o el tema inicial (piano) si no hay ninguno. */
export function instrumentoGuardado(): InstrumentoId {
  try {
    const v = localStorage.getItem(CLAVE);
    return esInstrumento(v) ? v : TEMA_INICIAL;
  } catch {
    return TEMA_INICIAL;
  }
}

function guardar(id: InstrumentoId): void {
  try {
    localStorage.setItem(CLAVE, id);
  } catch {
    /* sin almacenamiento (modo privado estricto): el tema vale solo para esta visita */
  }
}
