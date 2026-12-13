import { computed, signal } from '@angular/core';
import { gsap } from 'gsap';

/** Motivos por los que el cambio automático espera. Mientras haya alguno, el reloj está parado. */
export type Causa = 'raton-selector' | 'raton-instrumento' | 'foco' | 'oculta' | 'fuera' | 'boton';

export interface OpcionesCambio {
  /** segundos entre cambios */
  intervalo: number;
  /** segundos antes de empezar a contar la primera vez */
  inicio: number;
  /** elemento donde se anima la variable CSS --progreso (0 → 1) de la barra fina */
  barra: () => HTMLElement | null;
  /** promesa que se cumple cuando las fotos del siguiente instrumento ya están cargadas */
  fotosListas: () => Promise<void>;
  /** muestra el siguiente instrumento (sin guardarlo) */
  avanzar: () => void;
}

/**
 * Cambio automático de instrumento en la portada.
 * Un solo tween de GSAP hace de reloj y de barra de progreso a la vez: pausar o reanudar es
 * pausar o reanudar ese tween, y cada ciclo nuevo mata el anterior, así que nunca se acumulan
 * temporizadores. `detener()` lo para del todo (la persona eligió un instrumento) y `destruir()`
 * lo limpia al salir de la portada.
 */
export class CambioAutomatico {
  /** inactivo: aún no empezó o no se usa (movimiento reducido); detenido: parado para esta visita */
  readonly estado = signal<'inactivo' | 'contando' | 'detenido'>('inactivo');
  /** pausado con el botón (lo único que la persona ve como "pausado") */
  readonly pausadoBoton = signal(false);
  readonly disponible = computed(() => this.estado() === 'contando');

  private readonly causas = new Set<Causa>();
  private reloj?: gsap.core.Tween;
  /** el ciclo terminó mientras estaba en pausa o esperando fotos: avanza al reanudar */
  private pendiente = false;
  private esperandoFotos = false;

  constructor(private readonly o: OpcionesCambio) {}

  iniciar(): void {
    if (this.estado() !== 'inactivo') return;
    this.estado.set('contando');
    this.ciclo(this.o.inicio);
  }

  pausar(c: Causa): void {
    this.causas.add(c);
    if (c === 'boton') this.pausadoBoton.set(true);
    this.reloj?.pause();
  }

  reanudar(c: Causa): void {
    if (!this.causas.delete(c)) return;
    if (c === 'boton') this.pausadoBoton.set(false);
    if (this.parado()) return;
    if (this.pendiente) this.cumplido();
    else this.reloj?.resume();
  }

  alternarBoton(): void {
    if (this.pausadoBoton()) this.reanudar('boton');
    else this.pausar('boton');
  }

  /** La persona eligió un instrumento: el automático se acaba para esta visita. */
  detener(): void {
    if (this.estado() === 'detenido') return;
    this.estado.set('detenido');
    this.limpiar();
  }

  destruir(): void {
    this.estado.set('detenido');
    this.limpiar();
  }

  private parado(): boolean {
    return this.estado() !== 'contando' || this.causas.size > 0;
  }

  private limpiar(): void {
    this.reloj?.kill();
    this.reloj = undefined;
    this.pendiente = false;
    const b = this.o.barra();
    if (b) gsap.set(b, { '--progreso': 0 });
  }

  private ciclo(retraso: number): void {
    this.reloj?.kill();
    const b = this.o.barra();
    if (!b) return;
    gsap.set(b, { '--progreso': 0 });
    this.reloj = gsap.to(b, {
      '--progreso': 1,
      duration: this.o.intervalo,
      delay: retraso,
      ease: 'none',
      paused: this.causas.size > 0,
      onComplete: () => this.cumplido(),
    });
  }

  /** Terminó un ciclo: si nada lo impide y las fotos están, avanza y empieza el siguiente. */
  private cumplido(): void {
    if (this.estado() !== 'contando') return;
    if (this.causas.size > 0) {
      this.pendiente = true;
      return;
    }
    if (this.esperandoFotos) return;
    this.pendiente = true;
    this.esperandoFotos = true;
    const seguir = () => {
      this.esperandoFotos = false;
      if (this.estado() !== 'contando' || this.causas.size > 0) return; // sigue pendiente
      this.pendiente = false;
      this.o.avanzar();
      this.ciclo(0);
    };
    // si la espera de las fotos falla, se sigue como si estuvieran listas: la portada no se queda parada
    this.o.fotosListas().then(seguir, seguir);
  }
}
