import { Injectable, computed, signal } from '@angular/core';
import { InstrumentoId, TEMAS, TEMA_INICIAL } from './temas';

/** Instrumento elegido en la portada. Lo leen la portada y la barra. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  readonly instrumento = signal<InstrumentoId>(TEMA_INICIAL);
  readonly tema = computed(() => TEMAS.find((t) => t.id === this.instrumento())!);
}
