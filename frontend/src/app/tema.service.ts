import { Injectable, computed, signal } from '@angular/core';
import { gsap } from 'gsap';
import { InstrumentoId, TEMA_INICIAL, Tema, esInstrumento, temaDe } from './temas';

const CLAVE = 'dacapo.instrumento';

/**
 * Instrumento elegido = tema de toda la app.
 * - Signal con el instrumento; se guarda en localStorage (sobrevive a rutas y recargas).
 * - Los colores son variables CSS en <html>; GSAP las anima (0.6 s, o fundido de 0.15 s
 *   con movimiento reducido). Un cambio a mitad corta el anterior: nunca hay cola.
 * - La portada escucha el signal y añade su coreografía (instrumentos, letras, adornos).
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  readonly instrumento = signal<InstrumentoId>(instrumentoGuardado());
  readonly tema = computed<Tema>(() => temaDe(this.instrumento()));

  private tween?: gsap.core.Tween;

  constructor() {
    // Primer pintado ya con el tema guardado, sin animación.
    gsap.set(document.documentElement, { ...this.tema().colores });
  }

  elegir(id: InstrumentoId): void {
    if (id === this.instrumento()) return;
    this.instrumento.set(id);
    guardar(id);
    this.tween?.kill();
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.tween = gsap.to(document.documentElement, {
      ...temaDe(id).colores,
      duration: reducido ? 0.15 : 0.6,
      ease: reducido ? 'none' : 'power2.inOut',
    });
  }

  movimientoReducido(): boolean {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}

/** Instrumento guardado en este navegador, o guitarra si no hay ninguno. */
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
