import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { leerProblema, valor } from '../cuenta/formulario';
import { Reunion, errorTexto, esEnlaceReunion, zonaLocal, zonasHorarias } from './profesor-api';

type Campo = 'url' | 'horario' | 'zona';
const ORDEN: readonly Campo[] = ['url', 'horario', 'zona'];

/**
 * Reunión semanal de seguimiento del curso: enlace de Google Meet o de Zoom (https), día y hora en texto libre
 * y zona horaria. Comprueba lo mismo que el servidor; «Quitar» lo confirma quien lo usa.
 */
@Component({
  selector: 'app-form-reunion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../cuenta/cuenta.css', './profesor.css'],
  template: `
    <form class="form-reunion" novalidate (submit)="enviar($event)" aria-labelledby="titulo-reunion">
      <ng-content />
      <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
        <span class="marca" aria-hidden="true">!</span><span>{{ problema() }}</span>
      </p>
      <div class="campo" [class.invalido]="err().url">
        <label for="reunion-url">Enlace de la reunión</label>
        <p class="ayuda" id="reunion-url-ayuda">De Google Meet (meet.google.com/…) o de Zoom (zoom.us/j/…). Solo lo verán quienes tengan una suscripción vigente.</p>
        <input id="reunion-url" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false"
               maxlength="500" placeholder="https://meet.google.com/abc-defg-hij" [value]="v().url"
               (input)="cambiar('url', valor($event))" (blur)="tocar('url')"
               [attr.aria-invalid]="err().url ? true : null"
               [attr.aria-describedby]="'reunion-url-ayuda' + (err().url ? ' reunion-url-error' : '')" />
        @if (err().url; as e) {
          <p class="error" id="reunion-url-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>
      <div class="dos">
        <div class="campo" [class.invalido]="err().horario">
          <label for="reunion-horario">Día y hora</label>
          <input id="reunion-horario" type="text" autocomplete="off" maxlength="200" placeholder="Jueves a las 19:00"
                 [value]="v().horario" (input)="cambiar('horario', valor($event))" (blur)="tocar('horario')"
                 [attr.aria-invalid]="err().horario ? true : null"
                 [attr.aria-describedby]="err().horario ? 'reunion-horario-error' : null" />
          @if (err().horario; as e) {
            <p class="error" id="reunion-horario-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
          }
        </div>
        <div class="campo" [class.invalido]="err().zona">
          <label for="reunion-zona">Zona horaria</label>
          <select id="reunion-zona" (change)="cambiar('zona', valor($event))"
                  [attr.aria-invalid]="err().zona ? true : null"
                  [attr.aria-describedby]="err().zona ? 'reunion-zona-error' : null">
            @if (!v().zona) {
              <option value="" selected>Elige la zona</option>
            }
            @for (z of zonas; track z) {
              <option [value]="z" [selected]="z === v().zona">{{ z }}</option>
            }
          </select>
          @if (err().zona; as e) {
            <p class="error" id="reunion-zona-error"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
          }
        </div>
      </div>
      <div class="botones">
        <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
          {{ enviando() ? 'Guardando…' : actual() ? 'Guardar reunión' : 'Añadir reunión' }}
        </button>
        @if (actual()) {
          <button type="button" class="accion peligro" (click)="quitar.emit($event)">Quitar la reunión</button>
        }
      </div>
    </form>
  `,
  styles: `
    .form-reunion {
      display: grid;
      gap: 20px;
    }
  `,
})
export class FormReunion {
  /** la reunión guardada (null si el curso no tiene) */
  readonly actual = input<Reunion | null>(null);
  readonly accion = input.required<(r: Reunion) => Promise<void>>();
  readonly quitar = output<Event>();

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly aviso = viewChild.required<ElementRef<HTMLElement>>('aviso');
  protected readonly valor = valor;
  protected readonly zonas = zonasHorarias();

  protected readonly v = signal<Reunion>({ url: '', horario: '', zona: '' });
  private readonly tocados = signal<Set<Campo>>(new Set());
  private readonly enviado = signal(false);
  private readonly delServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);

  private readonly locales = computed<Partial<Record<Campo, string>>>(() => {
    const d = this.v();
    return {
      url: !d.url.trim()
        ? 'Pega el enlace de la reunión de Google Meet o de Zoom.'
        : esEnlaceReunion(d.url) ? undefined : 'El enlace tiene que ser https de Google Meet (meet.google.com/…) o de Zoom (zoom.us/j/…).',
      horario: errorTexto(d.horario, 'el día y la hora', 3, 120) ?? undefined,
      zona: d.zona ? undefined : 'Elige la zona horaria de la reunión.',
    };
  });

  protected readonly err = computed(() => {
    const visibles: Partial<Record<Campo, string>> = {};
    for (const c of ORDEN) {
      const e = this.delServidor()[c] ?? this.locales()[c];
      if (e && (this.enviado() || this.tocados().has(c) || this.delServidor()[c])) visibles[c] = e;
    }
    return visibles;
  });

  constructor() {
    // copia la reunión guardada (o la zona del navegador para una nueva); no carga nada
    effect(() => {
      const r = this.actual();
      const local = zonaLocal();
      this.v.set(r ? { ...r } : { url: '', horario: '', zona: this.zonas.includes(local) ? local : '' });
      this.enviado.set(false);
      this.tocados.set(new Set());
    });
  }

  protected cambiar(campo: Campo, valor: string): void {
    this.v.update((d) => ({ ...d, [campo]: valor }));
    this.delServidor.update((e) => ({ ...e, [campo]: undefined }));
  }

  protected tocar(campo: Campo): void {
    this.tocados.update((t) => new Set(t).add(campo));
  }

  protected async enviar(ev: Event): Promise<void> {
    ev.preventDefault();
    if (this.enviando()) return;
    this.enviado.set(true);
    this.problema.set(null);
    const primero = ORDEN.find((c) => this.locales()[c]);
    if (primero) return this.enfocar(primero);
    this.enviando.set(true);
    try {
      const d = this.v();
      await this.accion()({ url: d.url.trim(), horario: d.horario.trim(), zona: d.zona });
    } catch (e) {
      const p = leerProblema(e);
      const campos = p.campos as Partial<Record<Campo, string>>;
      this.delServidor.set(campos);
      const conCampo = ORDEN.find((c) => campos[c]);
      if (conCampo) this.enfocar(conCampo);
      else {
        this.problema.set(p.mensaje);
        afterNextRender(() => this.aviso().nativeElement.focus(), { injector: this.injector });
      }
    } finally {
      this.enviando.set(false);
    }
  }

  private enfocar(c: Campo): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#reunion-${c}`)?.focus(), { injector: this.injector });
  }
}
