import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Esqueleto } from '../esqueleto';

@Component({
  selector: 'app-mi-aprendizaje',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Esqueleto, RouterLink],
  template: `
    <app-esqueleto etiqueta="Tu espacio" titulo="Mi aprendizaje" pendiente="[Progreso del alumno pendiente]">
      <p class="cambio">Mientras tanto, <a routerLink="/instrumentos">explora los instrumentos</a>.</p>
    </app-esqueleto>
  `,
  styles: `.cambio { margin: 16px 0 0; } .cambio a { color: inherit; font-weight: 700; text-underline-offset: 4px; }`,
})
export class MiAprendizaje {}
