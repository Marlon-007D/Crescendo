import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Portada } from '../portada/portada';
import { Cinta } from './cinta';
import { ComoFunciona } from './como-funciona';
import { ParaQuien } from './para-quien';
import { QuienesSomos } from './quienes-somos';
import { ListaEspera } from './lista-espera';

/** Ruta de inicio: portada y, debajo, las secciones de la página (6.4 cinta; 6.5 cómo funciona, para quién es y quiénes somos; 6.6 lista de espera). El pie es global. */
@Component({
  selector: 'app-inicio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Portada, Cinta, ComoFunciona, ParaQuien, QuienesSomos, ListaEspera],
  template: `
    <app-portada />
    <app-cinta />
    <app-como-funciona />
    <app-para-quien />
    <app-quienes-somos />
    <app-lista-espera />
  `,
})
export class Inicio {}
