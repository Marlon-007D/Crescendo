import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Con sesión pero sin el rol necesario (p. ej. /admin sin ser ADMIN). No llama a la API. */
@Component({
  selector: 'app-acceso-denegado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina">
      <p class="etiqueta">Sin acceso</p>
      <h1 class="titulo-gigante">Esta sección no es para tu cuenta</h1>
      <p class="texto">Solo pueden entrar las cuentas de administración. Si crees que deberías tener acceso, pídeselo a quien administra Da Capo.</p>
      <a class="boton-principal" routerLink="/mi-aprendizaje">Ir a mi aprendizaje</a>
    </section>
  `,
  styles: `
    .titulo-gigante { font-size: clamp(40px, 7vw, 96px); line-height: 0.95; overflow-wrap: anywhere; }
    .texto { max-width: 640px; font-size: 20px; line-height: 1.5; margin: 24px 0 32px; }
  `,
})
export class AccesoDenegado {}
