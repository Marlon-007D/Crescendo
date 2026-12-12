import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { inicioDelMarco } from '../datos/enlaces';

@Component({
  selector: 'app-no-encontrada',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina">
      <p class="etiqueta">Error 404</p>
      <h1 class="titulo-gigante">Da capo</h1>
      <p class="texto">Esta página no existe. Volvamos al principio.</p>
      <a class="boton-principal" [routerLink]="inicio.ruta">Ir al inicio</a>
    </section>
  `,
  styles: `.texto { font-size: 22px; margin: 24px 0 32px; }`,
})
export class NoEncontrada {
  /** la portada en el sitio público; el inicio del módulo dentro de la aplicación */
  protected readonly inicio = inicioDelMarco();
}
