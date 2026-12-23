import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { leerProblema } from './cuenta/formulario';

export interface Confirmacion {
  titulo: string;
  texto: string;
  boton: string;
  /** Acción que no se deshace o que quita algo de la vista de otros: botón oscuro y foco en Cancelar. */
  peligro?: boolean;
  /** Lo que se hace al confirmar; si falla, el error se muestra dentro del diálogo. */
  accion: () => Promise<void>;
}

/**
 * Diálogo modal de confirmación (<dialog> nativo: atrapa el foco, Escape cierra). Al cerrarse sin hacer nada,
 * el foco vuelve al botón que lo abrió; tras confirmar, quien lo usa decide adónde va el foco.
 */
@Component({
  selector: 'app-confirmar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './cuenta/cuenta.css',
  template: `
    <dialog #dialogo class="dialogo superficie" aria-labelledby="confirmar-titulo" aria-describedby="confirmar-texto"
            (close)="alCerrar()" (cancel)="alCancelar($event)">
      @if (actual(); as c) {
        <form class="dialogo-cuerpo" novalidate (submit)="confirmar($event)">
          <h2 id="confirmar-titulo">{{ c.titulo }}</h2>
          <p id="confirmar-texto">{{ c.texto }}</p>
          <p class="aviso" role="alert" [hidden]="!error()">
            <span class="marca" aria-hidden="true">!</span><span>{{ error() }}</span>
          </p>
          <div class="botones">
            <button type="submit" class="boton-principal" [class.peligro]="c.peligro" [attr.aria-disabled]="enviando()"
                    [attr.autofocus]="c.peligro ? null : ''">
              {{ enviando() ? 'Guardando…' : c.boton }}
            </button>
            <button type="button" class="boton-secundario" (click)="cerrar()" [disabled]="enviando()"
                    [attr.autofocus]="c.peligro ? '' : null">Cancelar</button>
          </div>
        </form>
      }
    </dialog>
  `,
  styles: `
    .dialogo {
      box-sizing: border-box;
      margin: auto;
      width: min(560px, calc(100vw - 32px));
      max-height: calc(100dvh - 32px);
      padding: 0;
      border: 0;
      border-radius: 28px;
      overflow: auto;
    }
    .dialogo::backdrop {
      background: rgb(10 20 15 / 0.6);
    }
    .dialogo-cuerpo {
      display: grid;
      gap: 18px;
      padding: 32px;
    }
    h2 {
      margin: 0;
      font-weight: 800;
      font-size: 26px;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
      line-height: 1.5;
    }
    .botones {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .botones .boton-principal {
      width: auto;
      flex: 1 1 200px;
    }
    button.boton-principal.peligro {
      background: var(--tema-superficie-texto);
      color: var(--tema-superficie);
    }
    .boton-secundario:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    @media (max-width: 767px) {
      .dialogo-cuerpo {
        padding: 24px 20px;
      }
      .botones > button {
        flex: 1 1 100%;
      }
    }
  `,
})
export class Confirmar {
  private readonly injector = inject(Injector);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly actual = signal<Confirmacion | null>(null);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  private origen: HTMLElement | null = null;

  abrir(c: Confirmacion, ev?: Event): void {
    this.origen = (ev?.currentTarget as HTMLElement | null) ?? (document.activeElement as HTMLElement | null);
    this.error.set(null);
    this.actual.set(c);
    afterNextRender(() => this.dialogo().nativeElement.showModal(), { injector: this.injector });
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  /** Escape cierra salvo mientras se guarda (sin devolver false: Angular lo tomaría como preventDefault) */
  protected alCancelar(ev: Event): void {
    if (this.enviando()) ev.preventDefault();
  }

  protected alCerrar(): void {
    this.actual.set(null);
    this.origen?.focus();
    this.origen = null;
  }

  protected async confirmar(ev: Event): Promise<void> {
    ev.preventDefault();
    const c = this.actual();
    if (!c || this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    try {
      await c.accion();
      // el foco lo coloca quien abrió el diálogo (el botón de origen puede haber cambiado o desaparecido)
      this.origen = null;
      this.cerrar();
    } catch (e) {
      this.error.set(leerProblema(e).mensaje);
    } finally {
      this.enviando.set(false);
    }
  }
}
