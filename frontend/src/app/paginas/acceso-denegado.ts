import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { INICIO_DE, Sesion } from '../sesion/sesion';

/** Con sesión pero sin el rol de la pantalla pedida (las guardas de rol). No llama a la API. */
@Component({
  selector: 'app-acceso-denegado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina">
      <p class="etiqueta">Sin acceso</p>
      <h1 class="titulo-gigante">Esta sección no es para tu cuenta</h1>
      <p class="texto">Cada tipo de cuenta tiene su propia zona. Si crees que deberías tener acceso, pídeselo a quien administra Da Capo.</p>
      @if (inicio(); as i) {
        <a class="boton-principal" [routerLink]="i.ruta">Ir a {{ i.texto.toLowerCase() }}</a>
      } @else {
        <a class="boton-principal" routerLink="/instrumentos">Ver instrumentos</a>
      }
    </section>
  `,
  styles: `
    .titulo-gigante { font-size: clamp(40px, 7vw, 96px); line-height: 0.95; overflow-wrap: anywhere; }
    .texto { max-width: 640px; font-size: 20px; line-height: 1.5; margin: 24px 0 32px; }
  `,
})
export class AccesoDenegado {
  private readonly sesion = inject(Sesion);
  protected readonly inicio = computed(() => {
    const rol = this.sesion.usuario()?.rol;
    return rol ? INICIO_DE[rol] : null;
  });
}
