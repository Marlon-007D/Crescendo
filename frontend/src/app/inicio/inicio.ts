import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Portada } from '../portada/portada';
import { Cinta } from './cinta';

/** Ruta de inicio: portada y, debajo, las secciones de la página (6.4 cinta; 6.5 y 6.6 después). */
@Component({
  selector: 'app-inicio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Portada, Cinta],
  template: `
    <app-portada />
    <app-cinta />
  `,
})
export class Inicio {}
