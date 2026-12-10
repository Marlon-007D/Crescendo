import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Rol, Sesion } from '../../sesion/sesion';

const ROLES: Record<Rol, string> = { ESTUDIANTE: 'Estudiante', PROFESOR: 'Docente', ADMIN: 'Administración' };

/**
 * /mi-aprendizaje: solo con sesión (guarda conSesion). Los datos de la cuenta se piden a
 * GET /api/auth/yo; mientras llegan se usan los de la sesión, así no hay esqueleto ni salto.
 */
@Component({
  selector: 'app-mi-aprendizaje',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="pagina mi">
      <p class="etiqueta">Tu espacio</p>
      <h1 class="titulo-gigante">Mi aprendizaje</h1>
      @if (usuario(); as u) {
        <div class="bloque superficie">
          <p class="saludo">Hola, {{ u.nombre }}.</p>
          <dl class="datos">
            <div><dt>Correo</dt><dd>{{ u.correo }}</dd></div>
            <div><dt>Tipo de cuenta</dt><dd>{{ roles[u.rol] }}</dd></div>
          </dl>
          <p class="pendiente">[Progreso del alumno pendiente]</p>
          <p class="cambio">Mientras tanto, <a routerLink="/instrumentos">explora los instrumentos</a>.</p>
        </div>
      }
    </section>
  `,
  styles: `
    .mi {
      display: grid;
      gap: 24px;
      min-height: 70vh;
      align-content: start;
    }
    .bloque {
      display: grid;
      gap: 16px;
      max-width: 640px;
      padding: 36px;
    }
    .bloque p,
    .datos,
    .datos dd {
      margin: 0;
    }
    .saludo {
      font-size: 28px;
      font-weight: 800;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .datos {
      display: grid;
      gap: 8px;
    }
    .datos div {
      display: flex;
      flex-wrap: wrap;
      gap: 0 12px;
    }
    .datos dt {
      font-weight: 600;
    }
    .datos dd {
      overflow-wrap: anywhere;
      color: var(--tema-superficie-suave);
    }
    .pendiente {
      padding-top: 16px;
      border-top: 2px dashed var(--tema-linea);
      font-weight: 700;
    }
    .cambio a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    @media (max-width: 767px) {
      .bloque {
        padding: 24px 20px;
      }
      .saludo {
        font-size: 24px;
      }
    }
  `,
})
export class MiAprendizaje {
  private readonly sesion = inject(Sesion);
  protected readonly usuario = this.sesion.usuario;
  protected readonly roles = ROLES;

  constructor() {
    // si falla (sin conexión), se quedan los datos de la sesión; un 401 lo resuelve el interceptor
    this.sesion.refrescarUsuario().catch(() => undefined);
  }
}
