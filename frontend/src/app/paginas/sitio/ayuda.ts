import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { CONTACTO, PREGUNTAS } from './contenido-sitio';

/**
 * /ayuda — preguntas frecuentes en acordeón y datos de contacto (provisionales).
 * Acordeón según el patrón de WAI-ARIA: cada pregunta es un botón dentro de un encabezado, con
 * aria-expanded y aria-controls; la respuesta es una región etiquetada por su botón y queda oculta
 * (hidden) cuando está cerrada. Se pueden abrir varias a la vez. Enter y Espacio las abren (botón nativo).
 */
@Component({
  selector: 'app-ayuda',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pagina">
      <header class="cabecera">
        <div class="linea">
          <p class="etiqueta">Preguntas frecuentes</p>
          <span class="insignia-prueba">[texto provisional]</span>
        </div>
        <h1 class="titulo-gigante">Ayuda</h1>
      </header>

      <div class="cuerpo">
        <section class="preguntas" aria-labelledby="titulo-preguntas">
          <h2 id="titulo-preguntas" class="sr-only">Preguntas frecuentes</h2>
          @for (p of preguntas; track p.id) {
            <div class="item" [class.abierta]="abierta(p.id)">
              <h3 class="pregunta">
                <button type="button" [id]="'pregunta-' + p.id" [attr.aria-controls]="'respuesta-' + p.id"
                        [attr.aria-expanded]="abierta(p.id)" (click)="alternar(p.id)">
                  <span>{{ p.pregunta }}</span>
                  <span class="signo" aria-hidden="true"></span>
                </button>
              </h3>
              <div class="respuesta" role="region" [id]="'respuesta-' + p.id"
                   [attr.aria-labelledby]="'pregunta-' + p.id" [hidden]="!abierta(p.id)">
                <p>{{ p.respuesta }}</p>
              </div>
            </div>
          }
        </section>

        <section id="contacto" class="contacto superficie" aria-labelledby="titulo-contacto">
          <h2 id="titulo-contacto" class="titulo-seccion">Contacto</h2>
          <p class="texto-suave">{{ contacto.texto }}</p>
          <dl>
            @for (d of contacto.datos; track d.etiqueta) {
              <div>
                <dt>{{ d.etiqueta }}</dt>
                <dd>{{ d.valor }}</dd>
              </div>
            }
          </dl>
        </section>
      </div>
    </div>
  `,
  styles: `
    .cabecera {
      display: grid;
      gap: 16px;
    }
    .linea {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 16px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .cuerpo {
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
      align-items: start;
      gap: 48px;
      margin-top: 56px;
    }
    .preguntas {
      border-top: 2px solid currentColor;
    }
    .item {
      border-bottom: 1px solid color-mix(in srgb, currentColor 35%, transparent);
    }
    .pregunta {
      margin: 0;
    }
    .pregunta button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      width: 100%;
      min-height: 72px;
      padding: 16px 4px;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      font-size: 22px;
      font-weight: 600;
      line-height: 1.3;
      text-align: left;
      cursor: pointer;
    }
    @media (hover: hover) {
      .pregunta button:hover span:first-child {
        text-decoration: underline;
        text-underline-offset: 5px;
      }
    }
    /* + que gira a × al abrir (con movimiento reducido cambia sin girar) */
    .signo {
      position: relative;
      flex: none;
      width: 36px;
      height: 36px;
      border: 2px solid currentColor;
      border-radius: 50%;
      transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .signo::before,
    .signo::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      width: 14px;
      height: 2px;
      margin: -1px 0 0 -7px;
      border-radius: 2px;
      background: currentColor;
    }
    .signo::after {
      transform: rotate(90deg);
    }
    .abierta .signo {
      transform: rotate(45deg);
    }
    .respuesta p {
      margin: 0;
      max-width: 60ch;
      padding: 0 4px 24px;
      font-size: 18px;
    }
    .abierta .respuesta {
      animation: abrir 0.22s ease-out;
    }
    @keyframes abrir {
      from { opacity: 0; transform: translateY(-6px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .signo { transition: none; }
      .abierta .respuesta { animation: none; }
    }
    .contacto {
      display: grid;
      gap: 16px;
      padding: 32px;
      scroll-margin-top: 112px;
    }
    .contacto p {
      margin: 0;
    }
    /* .titulo-seccion usa el color de las letras del tema; sobre la superficie va su texto */
    .contacto .titulo-seccion {
      color: var(--tema-superficie-texto);
    }
    dl {
      display: grid;
      gap: 16px;
      margin: 8px 0 0;
    }
    dt {
      font-size: 15px;
      font-weight: 600;
    }
    dd {
      margin: 2px 0 0;
      font-size: 18px;
    }
    @media (max-width: 1023px) {
      .cuerpo {
        grid-template-columns: 1fr;
        gap: 40px;
      }
    }
    @media (max-width: 767px) {
      .cuerpo {
        margin-top: 40px;
      }
      .pregunta button {
        min-height: 64px;
        font-size: 19px;
      }
      .contacto {
        padding: 24px;
      }
    }
  `,
})
export class Ayuda {
  protected readonly preguntas = PREGUNTAS;
  protected readonly contacto = CONTACTO;
  private readonly abiertas = signal<ReadonlySet<string>>(new Set());

  protected abierta(id: string): boolean {
    return this.abiertas().has(id);
  }

  protected alternar(id: string): void {
    this.abiertas.update((s) => {
      const nuevo = new Set(s);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  }
}
