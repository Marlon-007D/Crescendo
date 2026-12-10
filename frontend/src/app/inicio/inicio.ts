import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Portada } from '../portada/portada';
import { Cinta } from './cinta';
import { ComoFunciona } from './como-funciona';
import { ParaQuien } from './para-quien';
import { QuienesSomos } from './quienes-somos';

/** Ruta de inicio: portada y, debajo, las secciones de la página (6.4 cinta; 6.5 y 6.6 después). */
@Component({
  selector: 'app-inicio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Portada, Cinta, ComoFunciona, ParaQuien, QuienesSomos],
  template: `
    <app-portada />
    <app-cinta />
    <app-como-funciona />
    <app-para-quien />
    <app-quienes-somos />
  `,
})
export class Inicio {}
