import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import {
  ACEPTA_ARCHIVOS, ArchivoMaterial, DescargaArchivos, errorArchivo, mensajeDescarga, nombreTipo, tamanoLegible,
} from '../../datos/archivos';
import { Confirmar } from '../confirmar';
import { leerProblema, valor } from '../cuenta/formulario';
import { FormClase } from './form-clase';
import { FormCurso } from './form-curso';
import {
  ClaseEdicion, CursoEdicion, DatosClase, DatosCurso, NOMBRES_ACCESO, NOMBRES_ESTADO, ProfesorApi, enlaceValido, errorTexto,
} from './profesor-api';

type Panel = { id: string; modo: 'datos' | 'material' };

/**
 * /profesor/cursos/:id (módulo del profesor; un ADMIN también puede editar cualquiera). Las clases del curso (alta, edición, borrado, orden con los
 * botones Subir y Bajar o arrastrando, material), los datos del curso, la vista previa y publicar o
 * despublicar con confirmación. Cada cambio devuelve el curso entero y la pantalla se pinta con él.
 */
@Component({
  selector: 'app-editor-curso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormCurso, FormClase, Confirmar],
  styleUrls: ['../cuenta/cuenta.css', './profesor.css', './editor-curso.css'],
  template: `
    <section class="pagina editor">
      <nav class="migas" aria-label="Ruta">
        <ol>
          <li><a routerLink="/profesor/cursos">Mis cursos</a></li>
          <li><span aria-current="page">{{ curso()?.titulo ?? 'Curso' }}</span></li>
        </ol>
      </nav>

      <p #anuncioEl class="anuncio" role="status" tabindex="-1" [hidden]="!anuncio()">
        <span class="ok" aria-hidden="true">✓</span><span>{{ anuncio() }}</span>
      </p>

      @if (cargando() && !curso()) {
        <div class="esqueleto" aria-hidden="true"><div class="fila alta"></div><div class="fila"></div><div class="fila"></div></div>
        <p class="sr-only" role="status">Cargando el curso…</p>
      } @else if (error(); as e) {
        <p class="aviso" role="alert"><span class="marca" aria-hidden="true">!</span><span>{{ e }}</span></p>
        <div class="botones">
          <button type="button" class="boton-secundario" (click)="cargar()">Reintentar</button>
          <a class="boton-secundario enlace-boton" routerLink="/profesor/cursos">Volver a mis cursos</a>
        </div>
      }

      @if (curso(); as c) {
        <header class="cabecera">
          <div class="cabecera-texto">
            <p class="etiqueta">Editar curso</p>
            <h1 class="titulo">{{ c.titulo }}</h1>
            <p class="meta">
              <span class="insignia-estado" [class.publicado]="c.estado === 'PUBLICADO'" [class.borrador]="c.estado === 'BORRADOR'">
                {{ estados[c.estado] }}
              </span>
              <span>{{ c.instrumento.nombre }} · {{ c.nivel }} · {{ c.clases.length }} {{ c.clases.length === 1 ? 'clase' : 'clases' }} · {{ accesos[c.acceso] }}</span>
            </p>
            <p class="texto-estado">
              @if (c.estado === 'PUBLICADO') {
                Se ve en el catálogo: la primera clase sin cuenta y las demás con sesión.
              } @else if (c.clases.length === 0) {
                Borrador: nadie más lo ve. Añade al menos una clase para poder publicarlo.
              } @else {
                Borrador: nadie más lo ve hasta que lo publiques.
              }
            </p>
          </div>
          <div class="acciones-curso">
            <a class="boton-secundario enlace-boton" [routerLink]="['/profesor/cursos', c.id, 'alumnos']">Alumnos</a>
            @if (c.clases.length > 0) {
              <a class="boton-secundario enlace-boton" [routerLink]="['/profesor/clases', c.clases[0].id]">
                {{ c.estado === 'PUBLICADO' ? 'Ver como estudiante' : 'Vista previa' }}
              </a>
            }
            @if (c.estado === 'BORRADOR') {
              <button type="button" class="boton-principal" [attr.aria-disabled]="c.clases.length === 0 || ocupado()"
                      [attr.aria-describedby]="c.clases.length === 0 ? 'sin-clases' : null" (click)="pedirPublicar(c, $event)">
                Publicar
              </button>
              <button type="button" class="accion peligro" (click)="pedirBorrarCurso(c, $event)">Borrar curso</button>
            } @else {
              <button type="button" class="boton-secundario" (click)="pedirDespublicar(c, $event)">Despublicar</button>
            }
          </div>
          @if (c.estado === 'BORRADOR' && c.clases.length === 0) {
            <p id="sin-clases" class="sr-only">Para publicar, el curso necesita al menos una clase.</p>
          }
        </header>

        <!-- Clases -->
        <section class="bloque" aria-labelledby="titulo-clases">
          <div class="bloque-cabeza">
            <h2 id="titulo-clases" class="titulo-seccion">Clases</h2>
            @if (c.clases.length > 1) {
              <p class="ayuda">Cambia el orden con «Subir» y «Bajar» (con ratón también puedes arrastrar la fila). La primera clase es la que se puede ver sin cuenta.</p>
            }
          </div>

          @if (c.clases.length === 0 && !anadiendo()) {
            <p class="vacio">Este curso aún no tiene clases.</p>
          }

          <ol class="clases">
            @for (k of c.clases; track k.id; let i = $index, primera = $first, ultima = $last) {
              <li class="clase superficie" [class.arrastrando]="arrastrando() === k.id" [class.destino]="sobre() === k.id"
                  [attr.draggable]="panel() ? null : 'true'"
                  (dragstart)="empezarArrastre($event, k)" (dragover)="sobreArrastre($event, k)"
                  (dragleave)="sobre.set(null)" (drop)="soltar($event, k)" (dragend)="terminarArrastre()">
                <div class="fila">
                  <span class="asa" aria-hidden="true" title="Arrastra para cambiar el orden">⠿</span>
                  <span class="num" aria-hidden="true">{{ i + 1 }}</span>
                  <div class="info">
                    <h3 class="clase-titulo" [id]="'clase-' + k.id"><span class="sr-only">Clase {{ i + 1 }}: </span>{{ k.titulo }}</h3>
                    <p class="texto-suave clase-datos">
                      {{ k.duracionMin ? k.duracionMin + ' min · ' : '' }}{{ accesos[k.accesoEfectivo] }}{{ k.acceso ? ' (propio)' : '' }}
                      · {{ k.materiales.length }} {{ k.materiales.length === 1 ? 'material' : 'materiales' }}
                      @if (primera) { · <strong>abierta sin cuenta</strong> }
                    </p>
                  </div>
                  <div class="acciones">
                    <button type="button" class="accion" [id]="'subir-' + k.id" [attr.aria-disabled]="primera || ocupado()"
                            (click)="mover(c, i, -1, 'subir')">
                      <span aria-hidden="true">↑</span> Subir<span class="sr-only"> «{{ k.titulo }}»</span>
                    </button>
                    <button type="button" class="accion" [id]="'bajar-' + k.id" [attr.aria-disabled]="ultima || ocupado()"
                            (click)="mover(c, i, 1, 'bajar')">
                      <span aria-hidden="true">↓</span> Bajar<span class="sr-only"> «{{ k.titulo }}»</span>
                    </button>
                    <button type="button" class="accion" [id]="'datos-' + k.id"
                            [attr.aria-expanded]="esPanel(k, 'datos')" [attr.aria-controls]="esPanel(k, 'datos') ? 'panel-' + k.id : null"
                            (click)="alternarPanel(k, 'datos')">
                      Editar<span class="sr-only"> «{{ k.titulo }}»</span>
                    </button>
                    <button type="button" class="accion" [id]="'material-' + k.id"
                            [attr.aria-expanded]="esPanel(k, 'material')" [attr.aria-controls]="esPanel(k, 'material') ? 'panel-' + k.id : null"
                            (click)="alternarPanel(k, 'material')">
                      Material<span class="sr-only"> de «{{ k.titulo }}»</span>
                    </button>
                    <a class="accion" [routerLink]="['/profesor/clases', k.id]">Ver<span class="sr-only"> «{{ k.titulo }}»</span></a>
                    <button type="button" class="accion peligro" [id]="'borrar-' + k.id" (click)="pedirBorrarClase(c, k, $event)">
                      Borrar<span class="sr-only"> «{{ k.titulo }}»</span>
                    </button>
                  </div>
                </div>

                @if (esPanel(k, 'datos')) {
                  <div class="panel" [id]="'panel-' + k.id">
                    <app-form-clase #formEditar [prefijo]="'editar-' + k.id" [inicial]="inicialClase()" [accesoCurso]="c.acceso"
                                    textoBoton="Guardar clase" [idTitulo]="'titulo-editar-' + k.id" [accion]="guardarClase"
                                    (cancelado)="cerrarPanel()">
                      <h4 class="subtitulo-panel" [id]="'titulo-editar-' + k.id">Editar la clase {{ i + 1 }}</h4>
                    </app-form-clase>
                  </div>
                }
                @if (esPanel(k, 'material')) {
                  <div class="panel" [id]="'panel-' + k.id">
                    <h4 class="subtitulo-panel">Material de la clase {{ i + 1 }}</h4>
                    @if (k.materiales.length === 0) {
                      <p class="texto-suave">Sin material todavía.</p>
                    } @else {
                      <ul class="materiales">
                        @for (m of k.materiales; track m.id) {
                          <li class="material">
                            <div class="material-texto">
                              @if (m.archivo; as a) {
                                <button type="button" class="enlace-archivo" (click)="descargar(a)">
                                  {{ m.titulo }}<span class="sr-only"> (descargar)</span>
                                </button>
                                <span class="texto-suave url">{{ nombreTipo(a.tipo) }} · {{ tamanoLegible(a.tamano) }} · {{ a.nombre }}</span>
                              } @else if (m.url) {
                                <a [href]="m.url" target="_blank" rel="noopener noreferrer">{{ m.titulo }}<span class="sr-only"> (se abre en otra pestaña)</span></a>
                                <span class="texto-suave url">{{ m.url }}</span>
                              } @else {
                                <strong>{{ m.titulo }}</strong>
                                <span class="texto-suave">{{ m.tipo }}{{ m.descripcion ? ': ' + m.descripcion : '' }}</span>
                              }
                            </div>
                            <button type="button" class="accion peligro" [attr.aria-disabled]="ocupado()" (click)="quitarMaterial(m.id, m.titulo)">
                              Quitar<span class="sr-only"> «{{ m.titulo }}»</span>
                            </button>
                          </li>
                        }
                      </ul>
                    }
                    <form class="nuevo-material" novalidate (submit)="anadirMaterial($event, k)" [attr.aria-label]="'Añadir material a la clase ' + (i + 1)">
                      <fieldset class="modo-material">
                        <legend>¿Qué quieres añadir?</legend>
                        <label><input type="radio" [name]="'modo-' + k.id" value="enlace" [checked]="modoMaterial() === 'enlace'"
                                      (change)="cambiarModo('enlace')" /> Un enlace</label>
                        <label><input type="radio" [name]="'modo-' + k.id" value="archivo" [checked]="modoMaterial() === 'archivo'"
                                      (change)="cambiarModo('archivo')" /> Un archivo (PDF, imagen o MP3)</label>
                      </fieldset>
                      <div class="dos">
                        <div class="campo" [class.invalido]="errMaterial().titulo">
                          <label [for]="'mat-titulo-' + k.id">Título del material</label>
                          <input #matTitulo [id]="'mat-titulo-' + k.id" type="text" autocomplete="off" maxlength="200"
                                 [value]="material().titulo" (input)="cambiarMaterial('titulo', valor($event))"
                                 [attr.aria-invalid]="errMaterial().titulo ? true : null"
                                 [attr.aria-describedby]="errMaterial().titulo ? 'mat-titulo-error-' + k.id : null" />
                          @if (errMaterial().titulo; as e) {
                            <p class="error" [id]="'mat-titulo-error-' + k.id"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
                          }
                        </div>
                        @if (modoMaterial() === 'archivo') {
                          <div class="campo" [class.invalido]="errMaterial().archivo">
                            <label [for]="'mat-archivo-' + k.id">Archivo (hasta 20 MB)</label>
                            <input #matArchivo [id]="'mat-archivo-' + k.id" type="file" [accept]="acepta"
                                   (change)="elegirArchivo($event)"
                                   [attr.aria-invalid]="errMaterial().archivo ? true : null"
                                   [attr.aria-describedby]="errMaterial().archivo ? 'mat-archivo-error-' + k.id : null" />
                            @if (errMaterial().archivo; as e) {
                              <p class="error" [id]="'mat-archivo-error-' + k.id"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
                            }
                          </div>
                        } @else {
                        <div class="campo" [class.invalido]="errMaterial().url">
                          <label [for]="'mat-url-' + k.id">Enlace (https)</label>
                          <input #matUrl [id]="'mat-url-' + k.id" type="url" inputmode="url" autocomplete="off" autocapitalize="none"
                                 spellcheck="false" maxlength="500" placeholder="https://…"
                                 [value]="material().url" (input)="cambiarMaterial('url', valor($event))"
                                 [attr.aria-invalid]="errMaterial().url ? true : null"
                                 [attr.aria-describedby]="errMaterial().url ? 'mat-url-error-' + k.id : null" />
                          @if (errMaterial().url; as e) {
                            <p class="error" [id]="'mat-url-error-' + k.id"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
                          }
                        </div>
                        }
                      </div>
                      <p class="aviso" role="alert" [hidden]="!problemaMaterial()">
                        <span class="marca" aria-hidden="true">!</span><span>{{ problemaMaterial() }}</span>
                      </p>
                      <div class="botones">
                        <button type="submit" class="boton-principal" [attr.aria-disabled]="ocupado()">
                          {{ ocupado() ? (modoMaterial() === 'archivo' ? 'Subiendo…' : 'Añadiendo…') : (modoMaterial() === 'archivo' ? 'Subir archivo' : 'Añadir material') }}
                        </button>
                        <button type="button" class="boton-secundario" (click)="cerrarPanel()">Cerrar</button>
                      </div>
                    </form>
                  </div>
                }
              </li>
            }
          </ol>

          @if (anadiendo()) {
            <div class="panel nueva superficie">
              <app-form-clase #formNueva prefijo="nueva-clase" [accesoCurso]="c.acceso" textoBoton="Añadir clase"
                              idTitulo="titulo-nueva" [accion]="crearClase" (cancelado)="cerrarNueva()">
                <h3 id="titulo-nueva" class="subtitulo">Nueva clase {{ c.clases.length + 1 }}</h3>
              </app-form-clase>
            </div>
          } @else {
            <button #botonNueva type="button" class="boton-principal anadir" (click)="abrirNueva()">Añadir clase</button>
          }
        </section>

        <!-- Datos del curso -->
        <section class="bloque" aria-labelledby="titulo-datos">
          <app-form-curso prefijo="editar-curso" idTitulo="titulo-datos" [inicial]="datosCurso()" textoBoton="Guardar cambios"
                          textoEnviando="Guardando…" [cancelable]="false" [accion]="guardarCurso">
            <h2 id="titulo-datos" class="subtitulo">Datos del curso</h2>
          </app-form-curso>
        </section>
      }

      <app-confirmar #confirmar />
    </section>
  `,
})
export class EditorCurso {
  readonly id = input.required<string>();

  private readonly api = inject(ProfesorApi);
  private readonly router = inject(Router);
  private readonly titulo = inject(Title);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly estados = NOMBRES_ESTADO;
  protected readonly accesos = NOMBRES_ACCESO;
  protected readonly valor = valor;

  protected readonly curso = signal<CursoEdicion | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly anuncio = signal<string | null>(null);
  /** una operación de orden, material o estado en curso (evita dobles envíos) */
  protected readonly ocupado = signal(false);
  protected readonly anadiendo = signal(false);
  protected readonly panel = signal<Panel | null>(null);
  protected readonly inicialClase = signal<DatosClase | null>(null);

  protected readonly arrastrando = signal<string | null>(null);
  protected readonly sobre = signal<string | null>(null);

  protected readonly material = signal({ titulo: '', url: '' });
  protected readonly modoMaterial = signal<'enlace' | 'archivo'>('enlace');
  private readonly archivoElegido = signal<File | null>(null);
  protected readonly acepta = ACEPTA_ARCHIVOS;
  protected readonly nombreTipo = nombreTipo;
  protected readonly tamanoLegible = tamanoLegible;
  private readonly descargas = inject(DescargaArchivos);
  private readonly materialEnviado = signal(false);
  private readonly materialServidor = signal<{ titulo?: string; url?: string; archivo?: string }>({});
  protected readonly problemaMaterial = signal<string | null>(null);

  private readonly anuncioEl = viewChild.required<ElementRef<HTMLElement>>('anuncioEl');
  private readonly confirmar = viewChild.required<Confirmar>('confirmar');
  private readonly formNueva = viewChild<FormClase>('formNueva');
  private readonly formEditar = viewChild<FormClase>('formEditar');
  private readonly botonNueva = viewChild<ElementRef<HTMLButtonElement>>('botonNueva');
  private readonly matTitulo = viewChild<ElementRef<HTMLInputElement>>('matTitulo');
  private readonly matUrl = viewChild<ElementRef<HTMLInputElement>>('matUrl');
  private readonly matArchivo = viewChild<ElementRef<HTMLInputElement>>('matArchivo');

  /** Datos para el formulario del curso; solo cambia si cambian esos datos (no al tocar las clases). */
  protected readonly datosCurso = computed<DatosCurso | null>(
    () => {
      const c = this.curso();
      return c ? { instrumento: c.instrumento.slug, nivel: c.nivel, titulo: c.titulo, descripcion: c.descripcion, acceso: c.acceso } : null;
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  protected readonly errMaterial = computed(() => {
    const m = this.material();
    const s = this.materialServidor();
    const enviado = this.materialEnviado();
    const archivo = this.modoMaterial() === 'archivo';
    return {
      titulo: s.titulo ?? (enviado ? (errorTexto(m.titulo, 'el título del material', 2, 120) ?? undefined) : undefined),
      url: archivo ? undefined : (s.url ?? (enviado ? this.errorEnlace(m.url) : undefined)),
      archivo: !archivo ? undefined : (s.archivo ?? (enviado ? (errorArchivo(this.archivoElegido()) ?? undefined) : undefined)),
    };
  });

  constructor() {
    // aviso que llega al venir de crear el curso
    const aviso = (history.state as { aviso?: unknown } | null)?.aviso;
    if (typeof aviso === 'string') {
      this.anuncio.set(aviso);
      history.replaceState({ ...history.state, aviso: undefined }, '');
    }
    effect(() => {
      this.id();
      untracked(() => void this.cargar());
    });
    effect(() => {
      const c = this.curso();
      if (c) this.titulo.setTitle(`${c.titulo} · Mis cursos · Da Capo`);
    });
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.curso.set(await this.api.curso(this.id()));
    } catch (e) {
      const p = leerProblema(e);
      this.curso.set(null);
      this.error.set(p.estado === 404 ? 'No existe ese curso o no es tuyo.' : `No se ha podido cargar el curso. ${p.mensaje}`);
    } finally {
      this.cargando.set(false);
    }
  }

  // --- clases -----------------------------------------------------------------------------------

  protected readonly crearClase = async (d: DatosClase): Promise<void> => {
    const c = this.curso();
    if (!c) return;
    const nuevo = await this.api.crearClase(c.id, d);
    this.curso.set(nuevo);
    this.anadiendo.set(false);
    this.anunciar(`Clase «${d.titulo}» añadida como clase ${nuevo.clases.length}.`);
  };

  protected readonly guardarClase = async (d: DatosClase): Promise<void> => {
    const p = this.panel();
    if (!p) return;
    this.curso.set(await this.api.editarClase(p.id, d));
    this.panel.set(null);
    this.anunciar(`Clase «${d.titulo}» guardada.`);
  };

  protected abrirNueva(): void {
    this.panel.set(null);
    this.anadiendo.set(true);
    afterNextRender(() => this.formNueva()?.enfocarInicio(), { injector: this.injector });
  }

  protected cerrarNueva(): void {
    this.anadiendo.set(false);
    afterNextRender(() => this.botonNueva()?.nativeElement.focus(), { injector: this.injector });
  }

  protected esPanel(k: ClaseEdicion, modo: Panel['modo']): boolean {
    const p = this.panel();
    return !!p && p.id === k.id && p.modo === modo;
  }

  protected alternarPanel(k: ClaseEdicion, modo: Panel['modo']): void {
    if (this.esPanel(k, modo)) return this.cerrarPanel();
    this.anadiendo.set(false);
    this.inicialClase.set({ titulo: k.titulo, descripcion: k.descripcion ?? '', videoUrl: k.videoUrl, duracionMin: k.duracionMin, acceso: k.acceso });
    this.material.set({ titulo: '', url: '' });
    this.archivoElegido.set(null);
    this.materialEnviado.set(false);
    this.materialServidor.set({});
    this.problemaMaterial.set(null);
    this.panel.set({ id: k.id, modo });
    afterNextRender(() => (modo === 'datos' ? this.formEditar()?.enfocarInicio() : this.matTitulo()?.nativeElement.focus()), {
      injector: this.injector,
    });
  }

  protected cerrarPanel(): void {
    const p = this.panel();
    this.panel.set(null);
    if (p) this.enfocarId(`${p.modo}-${p.id}`);
  }

  protected pedirBorrarClase(c: CursoEdicion, k: ClaseEdicion, ev: Event): void {
    const ultimaPublicada = c.estado === 'PUBLICADO' && c.clases.length === 1;
    if (ultimaPublicada) {
      this.anunciar('Es la única clase de un curso publicado: despublica el curso antes de borrarla.');
      return;
    }
    this.confirmar().abrir(
      {
        titulo: `Borrar la clase «${k.titulo}»`,
        texto: 'Se borrará con su material y con el progreso de quien la haya visto. No se puede deshacer.',
        boton: 'Borrar la clase',
        peligro: true,
        accion: async () => {
          this.curso.set(await this.api.borrarClase(k.id));
          if (this.panel()?.id === k.id) this.panel.set(null);
          this.anunciar(`Clase «${k.titulo}» borrada.`);
        },
      },
      ev,
    );
  }

  // --- orden (botones y arrastre) ---------------------------------------------------------------

  protected async mover(c: CursoEdicion, i: number, delta: -1 | 1, boton: 'subir' | 'bajar'): Promise<void> {
    const j = i + delta;
    if (this.ocupado() || j < 0 || j >= c.clases.length) return;
    const ids = c.clases.map((k) => k.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const movida = c.clases[i];
    await this.ordenar(c, ids, movida, `${boton}-${movida.id}`);
  }

  protected empezarArrastre(ev: DragEvent, k: ClaseEdicion): void {
    if (this.ocupado()) return ev.preventDefault();
    this.arrastrando.set(k.id);
    ev.dataTransfer?.setData('text/plain', k.titulo);
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
  }

  protected sobreArrastre(ev: DragEvent, k: ClaseEdicion): void {
    if (!this.arrastrando() || this.arrastrando() === k.id) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
    this.sobre.set(k.id);
  }

  protected async soltar(ev: DragEvent, destino: ClaseEdicion): Promise<void> {
    ev.preventDefault();
    const c = this.curso();
    const origen = this.arrastrando();
    this.terminarArrastre();
    if (!c || !origen || origen === destino.id) return;
    const ids = c.clases.map((k) => k.id).filter((id) => id !== origen);
    // queda en el sitio de la fila sobre la que se suelta
    ids.splice(c.clases.findIndex((k) => k.id === destino.id), 0, origen);
    await this.ordenar(c, ids, c.clases.find((k) => k.id === origen)!, `datos-${origen}`);
  }

  protected terminarArrastre(): void {
    this.arrastrando.set(null);
    this.sobre.set(null);
  }

  private async ordenar(c: CursoEdicion, ids: string[], movida: ClaseEdicion, foco: string): Promise<void> {
    this.ocupado.set(true);
    try {
      const nuevo = await this.api.ordenar(c.id, ids);
      this.curso.set(nuevo);
      const pos = nuevo.clases.findIndex((k) => k.id === movida.id) + 1;
      this.anuncio.set(`«${movida.titulo}» ahora es la clase ${pos} de ${nuevo.clases.length}.`);
      // el foco sigue en el botón pulsado (la fila se mueve con él)
      this.enfocarId(foco);
    } catch (e) {
      this.anunciar(`No se ha podido cambiar el orden. ${leerProblema(e).mensaje}`);
      void this.cargar();
    } finally {
      this.ocupado.set(false);
    }
  }

  // --- material ---------------------------------------------------------------------------------

  protected cambiarMaterial(campo: 'titulo' | 'url', v: string): void {
    this.material.update((m) => ({ ...m, [campo]: v }));
    this.materialServidor.update((s) => ({ ...s, [campo]: undefined }));
    this.problemaMaterial.set(null);
  }

  protected cambiarModo(modo: 'enlace' | 'archivo'): void {
    this.modoMaterial.set(modo);
    // el campo de archivo se vuelve a crear vacío al cambiar de modo: lo elegido antes ya no vale
    this.archivoElegido.set(null);
    this.materialServidor.set({});
    this.problemaMaterial.set(null);
  }

  protected elegirArchivo(ev: Event): void {
    const f = (ev.target as HTMLInputElement).files?.[0] ?? null;
    this.archivoElegido.set(f);
    this.materialServidor.update((s) => ({ ...s, archivo: undefined }));
    this.problemaMaterial.set(null);
    // con un archivo y sin título, se propone su nombre sin extensión
    if (f && !this.material().titulo.trim()) {
      const base = f.name.replace(/\.[^.]+$/, '').replace(/[<>]/g, '').slice(0, 120).trim();
      if (base.length >= 2) this.material.update((m) => ({ ...m, titulo: base }));
    }
  }

  protected async descargar(a: ArchivoMaterial): Promise<void> {
    try {
      await this.descargas.descargar(a);
    } catch (e) {
      this.problemaMaterial.set(mensajeDescarga(e));
    }
  }

  private errorEnlace(url: string): string | undefined {
    if (!url.trim()) return 'Pega el enlace del material.';
    return enlaceValido(url) ? undefined : 'El enlace tiene que empezar por https:// y no llevar espacios.';
  }

  protected async anadirMaterial(ev: Event, k: ClaseEdicion): Promise<void> {
    ev.preventDefault();
    if (this.ocupado()) return;
    this.materialEnviado.set(true);
    this.materialServidor.set({});
    this.problemaMaterial.set(null);
    const e = this.errMaterial();
    if (e.titulo) return this.matTitulo()?.nativeElement.focus();
    if (e.url) return this.matUrl()?.nativeElement.focus();
    if (e.archivo) return this.matArchivo()?.nativeElement.focus();
    this.ocupado.set(true);
    const m = this.material();
    const archivo = this.modoMaterial() === 'archivo' ? this.archivoElegido() : null;
    try {
      this.curso.set(archivo
        ? await this.api.anadirArchivo(k.id, m.titulo.trim(), archivo)
        : await this.api.anadirMaterial(k.id, { titulo: m.titulo.trim(), url: m.url.trim() }));
      this.material.set({ titulo: '', url: '' });
      this.archivoElegido.set(null);
      const input = this.matArchivo()?.nativeElement;
      if (input) input.value = '';
      this.materialEnviado.set(false);
      this.anuncio.set(archivo ? `Archivo «${m.titulo.trim()}» subido.` : `Material «${m.titulo.trim()}» añadido.`);
      // listo para añadir otro
      afterNextRender(() => this.matTitulo()?.nativeElement.focus(), { injector: this.injector });
    } catch (err) {
      const p = leerProblema(err);
      const campos = { ...(p.campos as { titulo?: string; url?: string; archivo?: string }) };
      if (p.estado === 413 && !campos.archivo) campos.archivo = p.mensaje;
      if (p.estado === 429 && archivo && p.detalle) p.mensaje = p.detalle;
      this.materialServidor.set(campos);
      if (campos.titulo) this.matTitulo()?.nativeElement.focus();
      else if (campos.url) this.matUrl()?.nativeElement.focus();
      else if (campos.archivo) this.matArchivo()?.nativeElement.focus();
      else this.problemaMaterial.set(p.mensaje);
    } finally {
      this.ocupado.set(false);
    }
  }

  protected async quitarMaterial(id: string, titulo: string): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      this.curso.set(await this.api.quitarMaterial(id));
      this.anuncio.set(`Material «${titulo}» quitado.`);
      afterNextRender(() => this.matTitulo()?.nativeElement.focus(), { injector: this.injector });
    } catch (e) {
      this.problemaMaterial.set(`No se ha podido quitar. ${leerProblema(e).mensaje}`);
    } finally {
      this.ocupado.set(false);
    }
  }

  // --- curso ------------------------------------------------------------------------------------

  protected readonly guardarCurso = async (d: DatosCurso): Promise<void> => {
    const c = this.curso();
    if (!c) return;
    this.curso.set(await this.api.editarCurso(c.id, d));
    this.anunciar('Datos del curso guardados.');
  };

  protected pedirPublicar(c: CursoEdicion, ev: Event): void {
    if (this.ocupado()) return;
    if (c.clases.length === 0) {
      this.anunciar('Añade al menos una clase antes de publicar el curso.');
      return;
    }
    this.confirmar().abrir(
      {
        titulo: `Publicar «${c.titulo}»`,
        texto: `Aparecerá en el catálogo de ${c.instrumento.nombre}. Cualquiera podrá ver la primera clase; las demás, con una cuenta.`,
        boton: 'Publicar el curso',
        accion: async () => {
          this.curso.set(await this.api.cambiarEstado(c.id, 'PUBLICADO'));
          this.anunciar('Curso publicado. Ya aparece en el catálogo.');
        },
      },
      ev,
    );
  }

  protected pedirDespublicar(c: CursoEdicion, ev: Event): void {
    this.confirmar().abrir(
      {
        titulo: `Despublicar «${c.titulo}»`,
        texto: 'Dejará de aparecer en el catálogo y sus clases no se podrán abrir. El progreso de los estudiantes se conserva y podrás volver a publicarlo.',
        boton: 'Despublicar',
        peligro: true,
        accion: async () => {
          this.curso.set(await this.api.cambiarEstado(c.id, 'BORRADOR'));
          this.anunciar('Curso despublicado: vuelve a ser un borrador.');
        },
      },
      ev,
    );
  }

  protected pedirBorrarCurso(c: CursoEdicion, ev: Event): void {
    const clases = c.clases.length === 1 ? 'su clase' : `sus ${c.clases.length} clases`;
    this.confirmar().abrir(
      {
        titulo: `Borrar «${c.titulo}»`,
        texto: `Se borrará el curso con ${c.clases.length ? clases + ' y su material' : 'todo lo que tenga'}. No se puede deshacer.`,
        boton: 'Borrar el curso',
        peligro: true,
        accion: async () => {
          await this.api.borrarCurso(c.id);
          await this.router.navigate(['/profesor/cursos'], { state: { aviso: `Curso «${c.titulo}» borrado.` } });
        },
      },
      ev,
    );
  }

  // --- avisos y foco ----------------------------------------------------------------------------

  private anunciar(mensaje: string): void {
    this.anuncio.set(mensaje);
    afterNextRender(() => this.anuncioEl().nativeElement.focus(), { injector: this.injector });
  }

  private enfocarId(id: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${CSS.escape(id)}`)?.focus(), { injector: this.injector });
  }
}
