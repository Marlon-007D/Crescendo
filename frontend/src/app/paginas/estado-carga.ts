import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { inicioDelMarco } from '../datos/enlaces';

/** Forma del esqueleto: se parece a lo que va a aparecer, para que la página no salte. */
export type FormaEsqueleto = 'tarjetas' | 'instrumento' | 'clase';

/**
 * Mientras llegan los datos de la API: un esqueleto con la forma de la pantalla.
 * Si la API no responde: un mensaje claro con "Reintentar" y salida a la portada (que no depende de la API).
 * El mismo elemento sirve para los dos estados, así el foco no se pierde al pulsar "Reintentar".
 */
@Component({
  selector: 'app-estado-carga',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  host: { tabindex: '-1', '[attr.aria-busy]': "estado() === 'cargando'" },
  template: `
    <p class="sr-only" role="status">{{ estado() === 'cargando' ? 'Cargando ' + que() + '…' : '' }}</p>
    @if (estado() === 'cargando') {
      <div [class]="'esqueleto forma-' + forma()" aria-hidden="true">
        @switch (forma()) {
          @case ('tarjetas') {
            @for (n of [1, 2, 3]; track n) {
              <div class="bloque tarjeta"><span class="raya ancha"></span><span class="raya"></span><span class="raya corta"></span></div>
            }
          }
          @case ('instrumento') {
            <div class="cabeza">
              <div class="textos"><span class="raya titulo"></span><span class="raya"></span><span class="raya corta"></span></div>
              <div class="bloque foto"></div>
            </div>
            <span class="raya seccion"></span>
            <div class="cursos"><div class="bloque curso"></div><div class="bloque curso"></div></div>
          }
          @case ('clase') {
            <span class="raya corta"></span>
            <span class="raya titulo"></span>
            <div class="cuerpo"><div class="bloque video"></div><div class="bloque lista"></div></div>
          }
        }
      </div>
    } @else {
      <div class="error superficie" role="alert">
        @if (esTitulo()) {
          <h1 class="error-titulo">No hemos podido cargar {{ que() }}.</h1>
        } @else {
          <h2 class="error-titulo">No hemos podido cargar {{ que() }}.</h2>
        }
        <p class="texto-suave">El servidor no responde. Comprueba tu conexión y vuelve a intentarlo.</p>
        <div class="acciones">
          <button type="button" class="boton-principal" (click)="alReintentar()">Reintentar</button>
          <a class="secundario" [routerLink]="inicio.ruta">{{ inicio.texto }}</a>
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      outline: none;
    }

    /* Esqueleto: aparece con retraso para no parpadear si la API contesta enseguida */
    .esqueleto {
      --gris: color-mix(in srgb, currentColor 13%, transparent);
      display: grid;
      gap: 20px;
      margin-top: 48px;
      animation:
        aparecer 0.3s 0.25s both,
        latir 1.6s 0.55s ease-in-out infinite;
    }
    .bloque,
    .raya {
      display: block;
      background: var(--gris);
      border-radius: 24px;
    }
    .raya {
      height: 18px;
      width: 70%;
      border-radius: 999px;
    }
    .raya.ancha {
      width: 55%;
      height: 44px;
    }
    .raya.corta {
      width: 35%;
    }
    .raya.titulo {
      width: min(560px, 80%);
      height: clamp(44px, 9vw, 120px);
      border-radius: 20px;
    }
    .raya.seccion {
      width: 180px;
      height: 36px;
      margin-top: 24px;
    }

    .forma-tarjetas {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 32px;
      padding-top: 200px;
    }
    .tarjeta {
      display: grid;
      align-content: end;
      gap: 14px;
      min-height: 300px;
      padding: 36px;
      border-radius: 32px;
    }
    .tarjeta .raya {
      background: var(--gris);
    }

    .cabeza {
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
      gap: 32px;
      align-items: end;
    }
    .textos {
      display: grid;
      gap: 18px;
    }
    .foto {
      aspect-ratio: 4 / 5;
      max-height: 460px;
    }
    .cursos {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 24px;
    }
    .curso {
      height: 320px;
    }
    .cuerpo {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 360px);
      gap: 32px;
      align-items: start;
    }
    .video {
      aspect-ratio: 16 / 9;
    }
    .lista {
      height: 380px;
    }

    /* Error */
    .error {
      display: grid;
      gap: 12px;
      max-width: 640px;
      margin-top: 48px;
      padding: 36px;
    }
    .error p,
    .error-titulo {
      margin: 0;
    }
    .error-titulo {
      font-weight: 800;
      font-size: 26px;
      line-height: 1.15;
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 24px;
      margin-top: 12px;
    }
    button.boton-principal {
      border: 0;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .secundario {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      font-weight: 600;
      text-underline-offset: 4px;
    }

    @keyframes aparecer {
      from {
        opacity: 0;
      }
    }
    @keyframes latir {
      50% {
        opacity: 0.55;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .esqueleto {
        animation: aparecer 0.01s 0.25s both;
      }
    }

    @media (max-width: 1023px) {
      .forma-tarjetas {
        grid-template-columns: minmax(0, 560px);
        justify-content: center;
        gap: 150px;
        padding-top: 170px;
      }
      .cabeza,
      .cursos,
      .cuerpo {
        grid-template-columns: minmax(0, 1fr);
      }
      .foto {
        max-height: 320px;
        width: 70%;
        justify-self: center;
      }
    }
    @media (max-width: 767px) {
      .error {
        padding: 24px;
      }
      .error-titulo {
        font-size: 22px;
      }
      .tarjeta {
        min-height: 240px;
        padding: 24px;
      }
      .curso {
        height: 240px;
      }
      .lista {
        height: 300px;
      }
    }
  `,
})
export class EstadoCarga {
  readonly estado = input.required<'cargando' | 'error'>();
  /** Lo que se carga, para los mensajes: "el catálogo", "este instrumento"… */
  readonly que = input.required<string>();
  readonly forma = input<FormaEsqueleto>('tarjetas');
  /** true si la pantalla no tiene otro h1 mientras no hay datos (instrumento, clase): el aviso lo es. */
  readonly esTitulo = input(false);
  readonly reintentar = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** la portada en el sitio público; el inicio del módulo dentro de la aplicación */
  protected readonly inicio = inicioDelMarco();

  protected alReintentar(): void {
    // el botón desaparece al volver a cargar: el foco se queda en este bloque, no en <body>
    this.host.nativeElement.focus({ preventScroll: true });
    this.reintentar.emit();
  }
}
