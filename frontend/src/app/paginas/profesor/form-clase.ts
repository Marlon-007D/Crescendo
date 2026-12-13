import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { leerProblema, valor } from '../cuenta/formulario';
import { Acceso, DatosClase, NOMBRES_ACCESO, errorTexto, idYoutube } from './profesor-api';

type Campo = 'titulo' | 'descripcion' | 'videoUrl' | 'duracionMin' | 'acceso';
const ORDEN: readonly Campo[] = ['titulo', 'descripcion', 'videoUrl', 'duracionMin', 'acceso'];

interface Valores {
  titulo: string;
  descripcion: string;
  videoUrl: string;
  duracion: string;
  /** '' = el del curso */
  acceso: '' | Acceso;
}

/**
 * Datos de una clase (alta y edición): título, descripción opcional, URL de YouTube, duración opcional y
 * acceso (el del curso o uno propio). Comprueba lo mismo que el servidor antes de enviar; no carga nada de
 * YouTube (solo se reconoce el identificador del video en la URL).
 */
@Component({
  selector: 'app-form-clase',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../cuenta/cuenta.css', './profesor.css'],
  template: `
    <form class="form-clase" novalidate (submit)="enviar($event)" [attr.aria-labelledby]="idTitulo()">
      <ng-content />
      <p #aviso class="aviso" role="alert" tabindex="-1" [hidden]="!problema()">
        <span class="marca" aria-hidden="true">!</span><span>{{ problema() }}</span>
      </p>

      <div class="campo" [class.invalido]="err().titulo">
        <label [for]="id('titulo')">Título de la clase</label>
        <input [id]="id('titulo')" type="text" autocomplete="off" maxlength="200"
               [value]="v().titulo" (input)="cambiar('titulo', valor($event))" (blur)="tocar('titulo')"
               [attr.aria-invalid]="err().titulo ? true : null"
               [attr.aria-describedby]="err().titulo ? id('titulo-error') : null" />
        @if (err().titulo; as e) {
          <p class="error" [id]="id('titulo-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>

      <div class="campo" [class.invalido]="err().videoUrl">
        <label [for]="id('video')">Enlace del video de YouTube</label>
        <p class="ayuda" [id]="id('video-ayuda')">Pega el enlace de YouTube (youtube.com o youtu.be). El video se verá sin cookies de seguimiento.</p>
        <input [id]="id('video')" type="url" inputmode="url" autocomplete="off" autocapitalize="none"
               spellcheck="false" maxlength="300" placeholder="https://www.youtube.com/watch?v=…"
               [value]="v().videoUrl" (input)="cambiar('videoUrl', valor($event))" (blur)="tocar('videoUrl')"
               [attr.aria-invalid]="err().videoUrl ? true : null"
               [attr.aria-describedby]="id('video-ayuda') + (err().videoUrl ? ' ' + id('video-error') : '')" />
        @if (err().videoUrl; as e) {
          <p class="error" [id]="id('video-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>

      <div class="campo" [class.invalido]="err().descripcion">
        <label [for]="id('descripcion')">Descripción <span class="opcional">(opcional)</span></label>
        <textarea [id]="id('descripcion')" rows="3" [value]="v().descripcion"
                  (input)="cambiar('descripcion', valor($event))" (blur)="tocar('descripcion')"
                  [attr.aria-invalid]="err().descripcion ? true : null"
                  [attr.aria-describedby]="err().descripcion ? id('descripcion-error') : null"></textarea>
        @if (err().descripcion; as e) {
          <p class="error" [id]="id('descripcion-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
        }
      </div>

      <div class="dos">
        <div class="campo" [class.invalido]="err().duracionMin">
          <label [for]="id('duracion')">Duración en minutos <span class="opcional">(opcional)</span></label>
          <input [id]="id('duracion')" type="text" inputmode="numeric" autocomplete="off" maxlength="3"
                 [value]="v().duracion" (input)="cambiar('duracion', valor($event))" (blur)="tocar('duracionMin')"
                 [attr.aria-invalid]="err().duracionMin ? true : null"
                 [attr.aria-describedby]="err().duracionMin ? id('duracion-error') : null" />
          @if (err().duracionMin; as e) {
            <p class="error" [id]="id('duracion-error')"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
          }
        </div>
        <div class="campo">
          <label [for]="id('acceso')">Acceso</label>
          <select [id]="id('acceso')" (change)="cambiar('acceso', valor($event))"
                  [attr.aria-describedby]="id('acceso-nota')">
            <option value="" [selected]="v().acceso === ''">Igual que el curso ({{ accesos[accesoCurso()] }})</option>
            <option value="GRATIS" [selected]="v().acceso === 'GRATIS'">Gratis</option>
            <option value="SUSCRIPTORES" [selected]="v().acceso === 'SUSCRIPTORES'">Solo suscriptores</option>
          </select>
        </div>
      </div>
      <p class="nota" [id]="id('acceso-nota')">El acceso aún no tiene efecto: hasta que haya suscripciones, toda cuenta con sesión ve todas las clases.</p>

      <div class="botones">
        <button type="submit" class="boton-principal" [attr.aria-disabled]="enviando()">
          {{ enviando() ? 'Guardando…' : textoBoton() }}
        </button>
        <button type="button" class="boton-secundario" (click)="cancelado.emit()">Cancelar</button>
      </div>
    </form>
  `,
  styles: `
    .form-clase {
      display: grid;
      gap: 20px;
    }
    .opcional {
      font-weight: 500;
      color: var(--tema-superficie-suave);
    }
  `,
})
export class FormClase {
  readonly prefijo = input.required<string>();
  readonly inicial = input<DatosClase | null>(null);
  readonly accesoCurso = input<Acceso>('GRATIS');
  readonly textoBoton = input('Añadir clase');
  readonly idTitulo = input<string | null>(null);
  readonly accion = input.required<(d: DatosClase) => Promise<void>>();
  readonly cancelado = output<void>();

  private readonly injector = inject(Injector);
  protected readonly valor = valor;
  protected readonly accesos = NOMBRES_ACCESO;

  protected readonly v = signal<Valores>({ titulo: '', descripcion: '', videoUrl: '', duracion: '', acceso: '' });
  private readonly tocados = signal<Set<Campo>>(new Set());
  private readonly enviado = signal(false);
  private readonly delServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly enviando = signal(false);
  protected readonly problema = signal<string | null>(null);

  private readonly aviso = viewChild.required<ElementRef<HTMLElement>>('aviso');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** id (sin prefijo) del control de cada campo, para llevar el foco al que falle */
  private readonly control: Record<Campo, string> = { titulo: 'titulo', descripcion: 'descripcion', videoUrl: 'video', duracionMin: 'duracion', acceso: 'acceso' };

  private readonly locales = computed<Partial<Record<Campo, string>>>(() => {
    const d = this.v();
    const dur = d.duracion.trim();
    return {
      titulo: errorTexto(d.titulo, 'el título', 3, 120) ?? undefined,
      descripcion: errorTexto(d.descripcion, 'la descripción', 0, 2000, false) ?? undefined,
      videoUrl: !d.videoUrl.trim()
        ? 'Pega el enlace del video de YouTube.'
        : idYoutube(d.videoUrl)
          ? undefined
          : 'El enlace tiene que ser de un video de YouTube (https://www.youtube.com/watch?v=… o https://youtu.be/…).',
      duracionMin: !dur || (/^\d{1,3}$/.test(dur) && +dur >= 1 && +dur <= 600) ? undefined : 'La duración es un número de minutos entre 1 y 600.',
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
      if (i) {
        this.v.set({
          titulo: i.titulo,
          descripcion: i.descripcion ?? '',
          videoUrl: i.videoUrl,
          duracion: i.duracionMin == null ? '' : String(i.duracionMin),
          acceso: i.acceso ?? '',
        });
      }
    });
  }

  protected id(campo: string): string {
    return `${this.prefijo()}-${campo}`;
  }

  protected cambiar(campo: keyof Valores, valor: string): void {
    this.v.update((d) => ({ ...d, [campo]: valor }));
    const delServidor: Campo = campo === 'duracion' ? 'duracionMin' : campo;
    this.delServidor.update((e) => ({ ...e, [delServidor]: undefined }));
  }

  protected tocar(campo: Campo): void {
    this.tocados.update((t) => new Set(t).add(campo));
  }

  /** Foco en el primer campo (quien abre el formulario lo llama cuando ya está pintado). */
  enfocarInicio(): void {
    this.enfocarYa('titulo');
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
      await this.accion()({
        titulo: d.titulo.trim(),
        descripcion: d.descripcion.trim(),
        videoUrl: d.videoUrl.trim(),
        duracionMin: d.duracion.trim() ? Number(d.duracion.trim()) : null,
        acceso: d.acceso || null,
      });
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
