import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Esqueleto } from '../esqueleto';

@Component({
  selector: 'app-ingresar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Esqueleto, RouterLink],
  template: `
    <app-esqueleto etiqueta="Cuenta" titulo="Ingresar" pendiente="[Formulario de ingreso pendiente]">
      <p class="cambio">¿Aún no tienes cuenta? <a routerLink="/registro">Regístrate</a></p>
    </app-esqueleto>
  `,
  styles: `.cambio { margin: 16px 0 0; } .cambio a { color: inherit; font-weight: 700; text-underline-offset: 4px; }`,
})
export class Ingresar {}
