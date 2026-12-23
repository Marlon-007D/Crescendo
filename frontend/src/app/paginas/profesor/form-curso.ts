import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { CatalogoRepositorio } from '../../datos/catalogo.repositorio';
import { leerProblema, valor } from '../cuenta/formulario';
import { Acceso, DatosCurso, NIVELES, errorTexto } from './profesor-api';

type Campo = 'instrumento' | 'nivel' | 'titulo' | 'descripcion' | 'acceso';
const ORDEN: readonly Campo[] = ['instrumento', 'nivel', 'titulo', 'descripcion', 'acceso'];

/**
 * Datos de un curso (alta y edición): instrumento, nivel, título, descripción y acceso. Mismas reglas que el
 * servidor; errores al salir del campo o al enviar, con el foco en el primero que falle. Quien lo usa pasa
 * la acción (crear o guardar) y el formulario muestra los errores que devuelva el servidor.
 */
@Component({
  selector: 'app-form-curso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../cuenta/cuenta.css', './profesor.css'],
  template: `
    <form class="formulario superficie" novalidate (submit)="enviar($event)" [attr.aria-labelledby]="idTitulo()">
      <ng-content />
      <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
        <span class="marca" aria-hidden="true">!</span><span>{{ problema() }}</span>
      </p>

      <div class="dos">
        <div class="campo" [class.invalido]="err().instrumento">
          <label [for]="id('instrumento')">Instrumento</label>
          <select [id]="id('instrumento')" [value]="datos().instrumento"
                  (change)="cambiar('instrumento', valor($event))" (blur)="tocar('instrumento')"
                  [attr.aria-invalid]="err().instrumento ? true : null"
                  [attr.aria-describedby]="err().instrumento ? id('instrumento-error') : null">
            <option value="" [selected]="!datos().instrumento">Elige…</option>
            @for (i of instrumentos(); track i.slug) {
              <option [value]="i.slug" [selected]="datos().instrumento === i.slug">{{ i.nombre }}</option>
            }
          </select>
          @if (err().instrumento; as e) {
            <p class="error" [id]="id('instrumento-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
          }
        </div>
        <div class="campo" [class.invalido]="err().nivel">
          <label [for]="id('nivel')">Nivel</label>
          <select [id]="id('nivel')" (change)="cambiar('nivel', valor($event))" (blur)="tocar('nivel')"
                  [attr.aria-invalid]="err().nivel ? true : null"
                  [attr.aria-describedby]="err().nivel ? id('nivel-error') : null">
            <option value="" [selected]="!datos().nivel">Elige…</option>
            @for (n of niveles; track n) {
              <option [value]="n" [selected]="datos().nivel === n">{{ n }}</option>
            }
          </select>
          @if (err().nivel; as e) {
            <p class="error" [id]="id('nivel-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
          }
        </div>
      </div>

      <div class="campo" [class.invalido]="err().titulo">
        <label [for]="id('titulo')">Título</label>
        <input [id]="id('titulo')" type="text" autocomplete="off" maxlength="200"
               [value]="datos().titulo" (input)="cambiar('titulo', valor($event))" (blur)="tocar('titulo')"
               [attr.aria-invalid]="err().titulo ? true : null"
               [attr.aria-describedby]="err().titulo ? id('titulo-error') : null" />
        @if (err().titulo; as e) {
          <p class="error" [id]="id('titulo-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>

      <div class="campo" [class.invalido]="err().descripcion">
        <label [for]="id('descripcion')">Descripción</label>
        <p class="ayuda" [id]="id('descripcion-ayuda')">Qué aprenderá el estudiante. Entre 10 y 2000 caracteres, sin HTML.</p>
        <textarea [id]="id('descripcion')" rows="4" [value]="datos().descripcion"
                  (input)="cambiar('descripcion', valor($event))" (blur)="tocar('descripcion')"
                  [attr.aria-invalid]="err().descripcion ? true : null"
                  [attr.aria-describedby]="id('descripcion-ayuda') + (err().descripcion ? ' ' + id('descripcion-error') : '')"></textarea>
        @if (err().descripcion; as e) {
          <p class="error" [id]="id('descripcion-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>

      <fieldset class="grupo campo" [attr.aria-describedby]="id('acceso-nota')">
        <legend>Acceso</legend>
        <label class="opcion">
          <input type="radio" [id]="id('acceso-gratis')" [name]="id('acceso')" value="GRATIS" [checked]="datos().acceso === 'GRATIS'"
                 (change)="cambiar('acceso', 'GRATIS')" />
          <span>Gratis</span>
        </label>
        <label class="opcion">
          <input type="radio" [name]="id('acceso')" value="SUSCRIPTORES" [checked]="datos().acceso === 'SUSCRIPTORES'"
                 (change)="cambiar('acceso', 'SUSCRIPTORES')" />
          <span>Solo suscriptores</span>
        </label>
        <p class="nota" [id]="id('acceso-nota')">
          La primera clase se ve siempre, sin cuenta. Las demás: con «Gratis» basta con una cuenta; con «Solo
          suscriptores» hace falta una suscripción vigente. Cada clase puede tener su propio acceso.
        </p>
      </fieldset>

      <div class="botones">
        <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
          {{ enviando() ? textoEnviando() : textoBoton() }}
        </button>
        @if (cancelable()) {
          <button type="button" class="boton-secundario" (click)="cancelado.emit()">Cancelar</button>
        }
      </div>
    </form>
  `,
})
export class FormCurso {
  /** Prefijo de los id de los campos (dos formularios en la misma página no chocan). */
  readonly prefijo = input('curso');
  readonly inicial = input<DatosCurso | null>(null);
  readonly textoBoton = input('Crear curso');
  readonly textoEnviando = input('Creando…');
  readonly cancelable = input(true);
  readonly idTitulo = input<string | null>(null);
  /** Lo que hace al enviar (crear o guardar). Si falla con errores por campo, se muestran aquí. */
  readonly accion = input.required<(d: DatosCurso) => Promise<void>>();
  readonly cancelado = output<void>();

  private readonly injector = inject(Injector);
  protected readonly niveles = NIVELES;
  protected readonly valor = valor;
  protected readonly instrumentos = toSignal(
    inject(CatalogoRepositorio).instrumentos().pipe(catchError(() => of([]))),
    { initialValue: [] },
  );

  protected readonly datos = signal<DatosCurso>({ instrumento: '', nivel: '', titulo: '', descripcion: '', acceso: 'GRATIS' });
  private readonly tocados = signal<Set<Campo>>(new Set());
  private readonly enviado = signal(false);
  private readonly delServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);

  private readonly aviso = viewChild.required<ElementRef<HTMLElement>>('aviso');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** id (sin prefijo) del control de cada campo, para llevar el foco al que falle */
  private readonly control: Record<Campo, string> = { instrumento: 'instrumento', nivel: 'nivel', titulo: 'titulo', descripcion: 'descripcion', acceso: 'acceso-gratis' };

  private readonly locales = computed<Partial<Record<Campo, string>>>(() => {
    const d = this.datos();
    return {
      instrumento: d.instrumento ? undefined : 'Elige el instrumento.',
      nivel: d.nivel ? undefined : 'Elige el nivel.',
      titulo: errorTexto(d.titulo, 'el título', 3, 120) ?? undefined,
      descripcion: errorTexto(d.descripcion, 'la descripción', 10, 2000) ?? undefined,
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
    effect(() => {
      const i = this.inicial();
      if (i) this.datos.set({ ...i });
    });
  }

  protected id(campo: string): string {
    return `${this.prefijo()}-${campo}`;
  }

  protected cambiar(campo: Campo, v: string): void {
    this.datos.update((d) => ({ ...d, [campo]: campo === 'acceso' ? (v as Acceso) : v }));
    this.delServidor.update((e) => ({ ...e, [campo]: undefined }));
  }

  protected tocar(campo: Campo): void {
    this.tocados.update((t) => new Set(t).add(campo));
  }

  /** Foco en el primer campo (quien abre el formulario lo llama cuando ya está pintado). */
  enfocarInicio(): void {
    this.enfocarYa('instrumento');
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
      const d = this.datos();
      await this.accion()({ ...d, titulo: d.titulo.trim(), descripcion: d.descripcion.trim() });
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

  private enfocarYa(c: Campo): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${CSS.escape(this.id(this.control[c]))}`)?.focus();
  }

  private enfocar(c: Campo): void {
    afterNextRender(() => this.enfocarYa(c), { injector: this.injector });
  }
}
