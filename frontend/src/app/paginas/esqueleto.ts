import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Pantalla en construcción: título y aviso. Sin formularios ni lógica hasta el backend (fase 9). */
@Component({
  selector: 'app-esqueleto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="pagina esqueleto">
      <p class="etiqueta">{{ etiqueta() }}</p>
      <h1 class="titulo-gigante">{{ titulo() }}</h1>
      <div class="hueco superficie">
        <p class="pendiente">{{ pendiente() }}</p>
        <p class="texto-suave">Se conecta cuando exista el backend con Spring Boot (fase 9).</p>
        <ng-content />
      </div>
    </section>
  `,
  styles: `
    .esqueleto {
      display: grid;
      gap: 24px;
      min-height: 70vh;
      align-content: start;
    }
    .hueco {
      display: grid;
      gap: 8px;
      max-width: 640px;
      padding: 36px;
      border: 2px dashed var(--tema-linea);
    }
    .hueco p {
      margin: 0;
    }
    .pendiente {
      font-weight: 700;
      font-size: 22px;
    }
  `,
})
export class Esqueleto {
  readonly etiqueta = input('');
  readonly titulo = input.required<string>();
  readonly pendiente = input.required<string>();
}
