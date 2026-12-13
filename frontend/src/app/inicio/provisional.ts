import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Marca visible de que el texto de la sección es provisional y se reemplazará. */
@Component({
  selector: 'app-provisional',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="insignia-prueba">[texto provisional]</span>`,
  styles: `
    .insignia-prueba {
      text-transform: none;
      letter-spacing: 0.01em;
      font-size: 14px;
    }
  `,
})
export class Provisional {}
