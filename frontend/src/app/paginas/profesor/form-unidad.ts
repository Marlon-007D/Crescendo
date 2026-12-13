import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { leerProblema, valor } from '../cuenta/formulario';
import { DatosUnidad, errorTexto } from './profesor-api';

type Campo = 'titulo' | 'descripcion';
const ORDEN: readonly Campo[] = ['titulo', 'descripcion'];

/** Título y descripción de una unidad del plan (alta y edición). Las mismas reglas que el servidor. */
@Component({
  selector: 'app-form-unidad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../cuenta/cuenta.css', './profesor.css'],
  template: `
    <form class="form-unidad" novalidate (submit)="enviar($event)" [attr.aria-labelledby]="idTitulo()">
      <ng-content />
      <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
        <span class="marca" aria-hidden="true">!</span><span>{{ problema() }}</span>
      </p>
      <div class="campo" [class.invalido]="err().titulo">
        <label [for]="id('titulo')">Título de la unidad</label>
        <input [id]="id('titulo')" type="text" autocomplete="off" maxlength="200" [value]="v().titulo"
               (input)="cambiar('titulo', valor($event))" (blur)="tocar('titulo')"
               [attr.aria-invalid]="err().titulo ? true : null"
               [attr.aria-describedby]="err().titulo ? id('titulo-error') : null" />
        @if (err().titulo; as e) {
          <p class="error" [id]="id('titulo-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>
      <div class="campo" [class.invalido]="err().descripcion">
        <label [for]="id('descripcion')">De qué trata <span class="opcional">(opcional)</span></label>
        <textarea [id]="id('descripcion')" rows="2" [value]="v().descripcion"
                  (input)="cambiar('descripcion', valor($event))" (blur)="tocar('descripcion')"
                  [attr.aria-invalid]="err().descripcion ? true : null"
                  [attr.aria-describedby]="err().descripcion ? id('descripcion-error') : null"></textarea>
        @if (err().descripcion; as e) {
          <p class="error" [id]="id('descripcion-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>
      <div class="botones">
        <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
          {{ enviando() ? 'Guardando…' : textoBoton() }}
        </button>
        <button type="button" class="boton-secundario" (click)="cancelado.emit()">Cancelar</button>
      </div>
    </form>
  `,
  styles: `
    .form-unidad {
      display: grid;
      gap: 20px;
    }
    .opcional {
      font-weight: 500;
      color: var(--tema-superficie-suave);
    }
  `,
})
export class FormUnidad {
  readonly prefijo = input.required<string>();
  readonly inicial = input<DatosUnidad | null>(null);
  readonly textoBoton = input('Añadir unidad');
  readonly idTitulo = input<string | null>(null);
  readonly accion = input.required<(d: DatosUnidad) => Promise<void>>();
  readonly cancelado = output<void>();

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly aviso = viewChild.required<ElementRef<HTMLElement>>('aviso');
  protected readonly valor = valor;

  protected readonly v = signal<DatosUnidad>({ titulo: '', descripcion: '' });
  private readonly tocados = signal<Set<Campo>>(new Set());
  private readonly enviado = signal(false);
  private readonly delServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);

  private readonly locales = computed<Partial<Record<Campo, string>>>(() => ({
    titulo: errorTexto(this.v().titulo, 'el título de la unidad', 3, 120) ?? undefined,
    descripcion: errorTexto(this.v().descripcion, 'la descripción', 0, 1000, false) ?? undefined,
  }));

  protected readonly err = computed(() => {
    const visibles: Partial<Record<Campo, string>> = {};
    for (const c of ORDEN) {
      const e = this.delServidor()[c] ?? this.locales()[c];
      if (e && (this.enviado() || this.tocados().has(c) || this.delServidor()[c])) visibles[c] = e;
    }
    return visibles;
  });

  constructor() {
    // copia los datos de la unidad que se edita (no carga nada)
    effect(() => {
      const i = this.inicial();
      if (i) this.v.set({ titulo: i.titulo, descripcion: i.descripcion ?? '' });
    });
  }

  protected id(campo: string): string {
    return `${this.prefijo()}-${campo}`;
  }

  protected cambiar(campo: Campo, valor: string): void {
    this.v.update((d) => ({ ...d, [campo]: valor }));
    this.delServidor.update((e) => ({ ...e, [campo]: undefined }));
  }

  protected tocar(campo: Campo): void {
    this.tocados.update((t) => new Set(t).add(campo));
  }

  enfocarInicio(): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${CSS.escape(this.id('titulo'))}`)?.focus();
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
      await this.accion()({ titulo: this.v().titulo.trim(), descripcion: this.v().descripcion.trim() });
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
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${CSS.escape(this.id(c))}`)?.focus(), {
      injector: this.injector,
    });
  }
}
