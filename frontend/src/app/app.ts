import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Barra } from './barra/barra';
import { Portada } from './portada/portada';

@Component({
  selector: 'app-root',
  imports: [Barra, Portada],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-barra />
    <main>
      <app-portada />
    </main>
  `,
})
export class App {}
