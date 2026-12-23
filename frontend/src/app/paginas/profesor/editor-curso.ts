import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, afterNextRender, computed, effect, inject, input, signal, untracked,
  viewChild,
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
import { FormReunion } from './form-reunion';
import { FormUnidad } from './form-unidad';
import {
  ClaseEdicion, CursoEdicion, DatosClase, DatosCurso, DatosUnidad, NOMBRES_ACCESO, NOMBRES_ESTADO, ProfesorApi, Reunion,
  UnidadEdicion, enlaceValido, errorTexto,
} from './profesor-api';

type Panel = { id: string; modo: 'datos' | 'material' };
type Plan = { id: string; clases: string[] }[];

/** Título propuesto para un archivo: su nombre sin extensión ni signos < >, hasta 120 caracteres. */
function tituloDeArchivo(f: File, n: number): string {
  const punto = f.name.lastIndexOf('.');
  const base = (punto > 0 ? f.name.slice(0, punto) : f.name).replaceAll('<', '').replaceAll('>', '').slice(0, 120).trim();
  return base.length >= 2 ? base : `Archivo ${n}`;
}

/**
 * /profesor/cursos/:id (módulo del profesor; un ADMIN también puede editar cualquiera). El plan de estudio:
 * unidades (alta, edición, borrado y orden) y sus clases (alta, edición, borrado, orden con los botones Subir
 * y Bajar, que al llegar al borde de una unidad la pasan a la vecina, o arrastrando; material con enlaces o
 * archivos, varios a la vez). Además la reunión semanal, los datos del curso, la vista previa y publicar o
 * despublicar con confirmación. Cada cambio devuelve el curso entero y la pantalla se pinta con él.
 */
@Component({
  selector: 'app-editor-curso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormCurso, FormClase, FormUnidad, FormReunion, Confirmar],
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
              <span>{{ c.instrumento.nombre }} · {{ c.nivel }} · {{ c.unidades.length }} {{ c.unidades.length === 1 ? 'unidad' : 'unidades' }}
                · {{ c.clases.length }} {{ c.clases.length === 1 ? 'clase' : 'clases' }} · {{ accesos[c.acceso] }}</span>
            </p>
            <p class="texto-estado">
              @if (c.estado === 'PUBLICADO') {
                Se ve en el catálogo: la primera clase sin cuenta y las demás según su acceso.
              } @else if (c.clases.length === 0) {
                Borrador: nadie más lo ve. Añade al menos una clase para poder publicarlo.
              } @else {
                Borrador: nadie más lo ve hasta que lo publiques.
              }
            </p>
          </div>
          <div class="acciones-curso">
            <a class="boton-secundario enlace-boton" [routerLink]="['/profesor/cursos', c.id, 'alumnos']">Alumnos</a>
            <a class="boton-secundario enlace-boton" [routerLink]="['/profesor/cursos', c.id, 'plan']">
              {{ c.estado === 'PUBLICADO' ? 'Ver plan como estudiante' : 'Vista previa del plan' }}
            </a>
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

        <!-- Plan de estudio: unidades y sus clases -->
        <section class="bloque" aria-labelledby="titulo-plan">
          <div class="bloque-cabeza">
            <h2 id="titulo-plan" class="titulo-seccion">Plan de estudio</h2>
            <p class="ayuda">
              Organiza el curso en unidades. Cambia el orden con «Subir» y «Bajar»: en el borde de una unidad, la clase
              pasa a la vecina (con ratón también puedes arrastrarla). La primera clase del plan se puede ver sin cuenta.
            </p>
            @if (c.espacio; as e) {
              <div class="espacio">
                <p id="espacio-texto">
                  @if (e.usado > 0) {
                    Archivos de tus cursos: <strong>{{ tamanoLegible(e.usado) }}</strong> de {{ tamanoLegible(e.cuota) }}
                    ({{ porcentajeEspacio(e) }} %).
                  } @else {
                    Aún no has subido archivos: tienes {{ tamanoLegible(e.cuota) }} para todos tus cursos.
                  }
                  Cada archivo, hasta 20 MB.
                </p>
                <meter min="0" [max]="e.cuota" [value]="e.usado" [attr.low]="e.cuota * 0.8" [attr.high]="e.cuota * 0.95"
                       [attr.optimum]="0" aria-labelledby="espacio-texto"></meter>
              </div>
            }
          </div>

          @for (u of c.unidades; track u.id; let ui = $index, uPrimera = $first, uUltima = $last) {
            <section class="unidad" [attr.aria-labelledby]="'unidad-' + u.id">
              <header class="unidad-cabeza">
                <div class="unidad-texto">
                  <p class="unidad-num">Unidad {{ ui + 1 }} · {{ u.clases.length }} {{ u.clases.length === 1 ? 'clase' : 'clases' }}</p>
                  <h3 class="unidad-titulo" [id]="'unidad-' + u.id"><span class="sr-only">Unidad {{ ui + 1 }}: </span>{{ u.titulo }}</h3>
                  @if (u.descripcion) {
                    <p class="unidad-descripcion">{{ u.descripcion }}</p>
                  }
                </div>
                <div class="acciones">
                  <button type="button" class="accion" [id]="'subir-u-' + u.id" [attr.aria-disabled]="uPrimera || ocupado()"
                          (click)="moverUnidad(c, ui, -1)">
                    <span aria-hidden="true">↑</span> Subir<span class="sr-only"> la unidad «{{ u.titulo }}»</span>
                  </button>
                  <button type="button" class="accion" [id]="'bajar-u-' + u.id" [attr.aria-disabled]="uUltima || ocupado()"
                          (click)="moverUnidad(c, ui, 1)">
                    <span aria-hidden="true">↓</span> Bajar<span class="sr-only"> la unidad «{{ u.titulo }}»</span>
                  </button>
                  <button type="button" class="accion" [id]="'editar-u-' + u.id" [attr.aria-expanded]="editandoUnidad() === u.id"
                          (click)="alternarUnidad(u)">
                    Editar<span class="sr-only"> la unidad «{{ u.titulo }}»</span>
                  </button>
                  <button type="button" class="accion peligro" [id]="'borrar-u-' + u.id" (click)="pedirBorrarUnidad(c, u, $event)">
                    Borrar<span class="sr-only"> la unidad «{{ u.titulo }}»</span>
                  </button>
                </div>
              </header>

              @if (editandoUnidad() === u.id) {
                <div class="panel">
                  <app-form-unidad #formUnidad [prefijo]="'editar-u-' + u.id" [inicial]="{ titulo: u.titulo, descripcion: u.descripcion ?? '' }"
                                   textoBoton="Guardar unidad" [idTitulo]="'titulo-editar-u-' + u.id" [accion]="guardarUnidad"
                                   (cancelado)="cerrarUnidad()">
                    <h4 class="subtitulo-panel" [id]="'titulo-editar-u-' + u.id">Editar la unidad {{ ui + 1 }}</h4>
                  </app-form-unidad>
                </div>
              }

              @if (u.clases.length === 0) {
                <p class="vacio">Esta unidad aún no tiene clases.</p>
              }
              <ol class="clases">
                @for (kid of u.clases; track kid; let i = $index) {
                  @if (claseDe().get(kid); as k) {
                    <li class="clase superficie" [class.arrastrando]="arrastrando() === k.id" [class.destino]="sobre() === k.id"
                        [attr.draggable]="panel() ? null : 'true'"
                        (dragstart)="empezarArrastre($event, k)" (dragover)="sobreArrastre($event, k)"
                        (dragleave)="sobre.set(null)" (drop)="soltar($event, k)" (dragend)="terminarArrastre()">
                      <div class="fila">
                        <span class="asa" aria-hidden="true" title="Arrastra para cambiar el orden">⠿</span>
                        <span class="num" aria-hidden="true">{{ i + 1 }}</span>
                        <div class="info">
                          <h4 class="clase-titulo" [id]="'clase-' + k.id"><span class="sr-only">Clase {{ i + 1 }} de la unidad {{ ui + 1 }}: </span>{{ k.titulo }}</h4>
                          <p class="texto-suave clase-datos">
                            {{ k.videoId ? 'Con video' : 'Sin video' }} · {{ k.duracionMin ? k.duracionMin + ' min · ' : '' }}{{ accesos[k.accesoEfectivo] }}{{ k.acceso ? ' (propio)' : '' }}
                            · {{ k.materiales.length }} {{ k.materiales.length === 1 ? 'material' : 'materiales' }}
                            @if (k.id === c.clases[0].id) { · <strong>abierta sin cuenta</strong> }
                          </p>
                        </div>
                        <div class="acciones">
                          <button type="button" class="accion" [id]="'subir-' + k.id" [attr.aria-disabled]="(uPrimera && i === 0) || ocupado()"
                                  (click)="moverClase(c, k, -1)">
                            <span aria-hidden="true">↑</span> Subir<span class="sr-only"> «{{ k.titulo }}»</span>
                          </button>
                          <button type="button" class="accion" [id]="'bajar-' + k.id"
                                  [attr.aria-disabled]="(uUltima && i === u.clases.length - 1) || ocupado()" (click)="moverClase(c, k, 1)">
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
                            <h5 class="subtitulo-panel" [id]="'titulo-editar-' + k.id">Editar «{{ k.titulo }}»</h5>
                          </app-form-clase>
                        </div>
                      }
                      @if (esPanel(k, 'material')) {
                        <div class="panel" [id]="'panel-' + k.id">
                          <h5 class="subtitulo-panel">Material de «{{ k.titulo }}»</h5>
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
                          <form class="nuevo-material" novalidate (submit)="anadirMaterial($event, k)" [attr.aria-label]="'Añadir material a «' + k.titulo + '»'">
                            <fieldset class="modo-material">
                              <legend>¿Qué quieres añadir?</legend>
                              <label><input type="radio" [name]="'modo-' + k.id" value="archivo" [checked]="modoMaterial() === 'archivo'"
                                            (change)="cambiarModo('archivo')" /> Archivos (PDF, imágenes o MP3)</label>
                              <label><input type="radio" [name]="'modo-' + k.id" value="enlace" [checked]="modoMaterial() === 'enlace'"
                                            (change)="cambiarModo('enlace')" /> Un enlace</label>
                            </fieldset>
                            @if (modoMaterial() === 'archivo') {
                              <div class="campo" [class.invalido]="errMaterial().archivo">
                                <label [for]="'mat-archivo-' + k.id">Archivos (hasta 20 MB cada uno)</label>
                                <p class="ayuda" [id]="'mat-archivo-ayuda-' + k.id">Puedes elegir varios a la vez. Cada uno se guarda con su nombre como título.</p>
                                <input #matArchivo [id]="'mat-archivo-' + k.id" type="file" multiple [accept]="acepta"
                                       (change)="elegirArchivos($event)"
                                       [attr.aria-invalid]="errMaterial().archivo ? true : null"
                                       [attr.aria-describedby]="'mat-archivo-ayuda-' + k.id + (errMaterial().archivo ? ' mat-archivo-error-' + k.id : '')" />
                                @if (errMaterial().archivo; as e) {
                                  <p class="error" [id]="'mat-archivo-error-' + k.id"><span class="marca" aria-hidden="true">!</span>{{ e }}</p>
                                }
                              </div>
                              @if (elegidos().length > 0) {
                                <ul class="elegidos" aria-label="Archivos elegidos">
                                  @for (f of elegidos(); track $index) {
                                    <li>
                                      <span class="elegido-nombre">{{ f.name }}</span>
                                      <span class="texto-suave">{{ tamanoLegible(f.size) }}{{ errorArchivo(f) ? ' · ' + errorArchivo(f) : '' }}</span>
                                    </li>
                                  }
                                </ul>
                                <p class="texto-suave total-elegidos">{{ elegidos().length }} {{ elegidos().length === 1 ? 'archivo' : 'archivos' }} · {{ tamanoLegible(totalElegidos()) }} en total</p>
                              }
                            } @else {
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
                              </div>
                            }
                            <p class="estado-subida" role="status">{{ progresoSubida() }}</p>
                            <p class="aviso" role="alert" [hidden]="!problemaMaterial()">
                              <span class="marca" aria-hidden="true">!</span><span>{{ problemaMaterial() }}</span>
                            </p>
                            <div class="botones">
                              <button type="submit" class="boton-principal" [attr.aria-disabled]="ocupado()">
                                {{ ocupado() ? (modoMaterial() === 'archivo' ? 'Subiendo…' : 'Añadiendo…')
                                   : (modoMaterial() === 'archivo' ? (elegidos().length > 1 ? 'Subir ' + elegidos().length + ' archivos' : 'Subir archivo') : 'Añadir enlace') }}
                              </button>
                              <button type="button" class="boton-secundario" (click)="cerrarPanel()">Cerrar</button>
                            </div>
                          </form>
                        </div>
                      }
                    </li>
                  }
                }
              </ol>

              @if (anadiendoEn() === u.id) {
                <div class="panel nueva superficie">
                  <app-form-clase #formNueva [prefijo]="'nueva-' + u.id" [accesoCurso]="c.acceso" textoBoton="Añadir clase"
                                  [idTitulo]="'titulo-nueva-' + u.id" [accion]="crearClase" (cancelado)="cerrarNueva()">
                    <h4 [id]="'titulo-nueva-' + u.id" class="subtitulo">Nueva clase en «{{ u.titulo }}»</h4>
                  </app-form-clase>
                </div>
              } @else {
                <button type="button" class="accion anadir-clase" [id]="'nueva-en-' + u.id" (click)="abrirNueva(u)">
                  <span aria-hidden="true">+</span> Añadir clase<span class="sr-only"> a la unidad «{{ u.titulo }}»</span>
                </button>
              }
            </section>
          }

          @if (nuevaUnidad()) {
            <div class="panel nueva superficie">
              <app-form-unidad #formUnidadNueva prefijo="nueva-unidad" idTitulo="titulo-nueva-unidad" [accion]="crearUnidad"
                               (cancelado)="cerrarNuevaUnidad()">
                <h3 id="titulo-nueva-unidad" class="subtitulo">Unidad {{ c.unidades.length + 1 }}</h3>
              </app-form-unidad>
            </div>
          } @else {
            <button #botonUnidad type="button" class="boton-principal anadir" (click)="abrirNuevaUnidad()">Añadir unidad</button>
          }
        </section>

        <!-- Reunión semanal -->
        <section class="bloque superficie tarjeta-reunion" aria-labelledby="titulo-reunion">
          <app-form-reunion [actual]="reunion()" [accion]="guardarReunion" (quitar)="pedirQuitarReunion(c, $event)">
            <div class="bloque-cabeza">
              <h2 id="titulo-reunion" class="subtitulo">Reunión semanal de seguimiento</h2>
              <p class="texto-suave">Opcional. Una videollamada fija cada semana con quienes siguen el curso.</p>
            </div>
          </app-form-reunion>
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
export class EditorCurso implements OnInit {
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
  /** unidad en la que se está añadiendo una clase */
  protected readonly anadiendoEn = signal<string | null>(null);
  protected readonly nuevaUnidad = signal(false);
  protected readonly editandoUnidad = signal<string | null>(null);
  protected readonly panel = signal<Panel | null>(null);
  protected readonly inicialClase = signal<DatosClase | null>(null);

  protected readonly arrastrando = signal<string | null>(null);
  protected readonly sobre = signal<string | null>(null);

  protected readonly material = signal({ titulo: '', url: '' });
  protected readonly modoMaterial = signal<'enlace' | 'archivo'>('archivo');
  protected readonly elegidos = signal<File[]>([]);
  protected readonly totalElegidos = computed(() => this.elegidos().reduce((t, f) => t + f.size, 0));
  protected readonly progresoSubida = signal('');
  protected readonly acepta = ACEPTA_ARCHIVOS;
  protected readonly nombreTipo = nombreTipo;
  protected readonly tamanoLegible = tamanoLegible;
  protected readonly errorArchivo = errorArchivo;
  private readonly descargas = inject(DescargaArchivos);
  private readonly materialEnviado = signal(false);
  private readonly materialServidor = signal<{ titulo?: string; url?: string; archivo?: string }>({});
  protected readonly problemaMaterial = signal<string | null>(null);

  private readonly anuncioEl = viewChild.required<ElementRef<HTMLElement>>('anuncioEl');
  private readonly confirmar = viewChild.required<Confirmar>('confirmar');
  private readonly formNueva = viewChild<FormClase>('formNueva');
  private readonly formEditar = viewChild<FormClase>('formEditar');
  private readonly formUnidad = viewChild<FormUnidad>('formUnidad');
  private readonly formUnidadNueva = viewChild<FormUnidad>('formUnidadNueva');
  private readonly botonUnidad = viewChild<ElementRef<HTMLButtonElement>>('botonUnidad');
  private readonly matTitulo = viewChild<ElementRef<HTMLInputElement>>('matTitulo');
  private readonly matUrl = viewChild<ElementRef<HTMLInputElement>>('matUrl');
  private readonly matArchivo = viewChild<ElementRef<HTMLInputElement>>('matArchivo');

  /** Las clases por id (las unidades solo traen los ids, en orden). */
  protected readonly claseDe = computed(() => new Map((this.curso()?.clases ?? []).map((k) => [k.id, k])));

  /** Datos para el formulario del curso; solo cambia si cambian esos datos (no al tocar las clases). */
  protected readonly datosCurso = computed<DatosCurso | null>(
    () => {
      const c = this.curso();
      return c ? { instrumento: c.instrumento.slug, nivel: c.nivel, titulo: c.titulo, descripcion: c.descripcion, acceso: c.acceso } : null;
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  /** La reunión guardada; igual que los datos del curso, solo cambia si cambia ella (si no, se perdería lo que se está escribiendo). */
  protected readonly reunion = computed<Reunion | null>(() => this.curso()?.reunion ?? null, {
    equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });

  protected readonly errMaterial = computed(() => {
    const m = this.material();
    const s = this.materialServidor();
    const enviado = this.materialEnviado();
    if (this.modoMaterial() === 'archivo') {
      const elegidos = this.elegidos();
      const local = !elegidos.length ? 'Elige al menos un archivo.' : elegidos.map((f) => errorArchivo(f)).find(Boolean) ?? undefined;
      return { titulo: undefined, url: undefined, archivo: s.archivo ?? (enviado ? local : undefined) };
    }
    return {
      titulo: s.titulo ?? (enviado ? (errorTexto(m.titulo, 'el título del material', 2, 120) ?? undefined) : undefined),
      url: s.url ?? (enviado ? this.errorEnlace(m.url) : undefined),
      archivo: undefined,
    };
  });

  constructor() {
    // aviso que llega al venir de crear el curso
    const aviso = (history.state as { aviso?: unknown } | null)?.aviso;
    if (typeof aviso === 'string') {
      this.anuncio.set(aviso);
      history.replaceState({ ...history.state, aviso: undefined }, '');
    }
  }

  ngOnInit(): void {
    // carga al entrar y cada vez que cambia el curso de la ruta
    effect(
      () => {
        this.id();
        untracked(() => void this.cargar());
      },
      { injector: this.injector },
    );
    effect(
      () => {
        const c = this.curso();
        if (c) this.titulo.setTitle(`${c.titulo} · Mis cursos · Da Capo`);
      },
      { injector: this.injector },
    );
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

  protected porcentajeEspacio(e: { usado: number; cuota: number }): number {
    return e.cuota ? Math.min(100, Math.floor((e.usado * 100) / e.cuota)) : 0;
  }

  // --- unidades ---------------------------------------------------------------------------------

  protected readonly crearUnidad = async (d: DatosUnidad): Promise<void> => {
    const c = this.curso();
    if (!c) return;
    const nuevo = await this.api.crearUnidad(c.id, d);
    this.curso.set(nuevo);
    this.nuevaUnidad.set(false);
    this.anunciar(`Unidad «${d.titulo}» añadida como unidad ${nuevo.unidades.length}.`);
  };

  protected readonly guardarUnidad = async (d: DatosUnidad): Promise<void> => {
    const id = this.editandoUnidad();
    if (!id) return;
    this.curso.set(await this.api.editarUnidad(id, d));
    this.editandoUnidad.set(null);
    this.anunciar(`Unidad «${d.titulo}» guardada.`);
  };

  protected abrirNuevaUnidad(): void {
    this.cerrarTodo();
    this.nuevaUnidad.set(true);
    afterNextRender(() => this.formUnidadNueva()?.enfocarInicio(), { injector: this.injector });
  }

  protected cerrarNuevaUnidad(): void {
    this.nuevaUnidad.set(false);
    afterNextRender(() => this.botonUnidad()?.nativeElement.focus(), { injector: this.injector });
  }

  protected alternarUnidad(u: UnidadEdicion): void {
    if (this.editandoUnidad() === u.id) return this.cerrarUnidad();
    this.cerrarTodo();
    this.editandoUnidad.set(u.id);
    afterNextRender(() => this.formUnidad()?.enfocarInicio(), { injector: this.injector });
  }

  protected cerrarUnidad(): void {
    const id = this.editandoUnidad();
    this.editandoUnidad.set(null);
    if (id) this.enfocarId(`editar-u-${id}`);
  }

  protected pedirBorrarUnidad(c: CursoEdicion, u: UnidadEdicion, ev: Event): void {
    if (c.unidades.length <= 1) {
      this.anunciar('Es la única unidad del curso: un curso necesita al menos una.');
      return;
    }
    if (c.estado === 'PUBLICADO' && c.clases.length - u.clases.length < 1) {
      this.anunciar('El curso quedaría sin clases: despublícalo antes de borrar esta unidad.');
      return;
    }
    const n = u.clases.length;
    const archivos = u.clases.reduce((t, id) => t + (this.claseDe().get(id)?.materiales.filter((m) => m.archivo).length ?? 0), 0);
    const detalle = n === 0
      ? 'La unidad no tiene clases.'
      : `Se borrarán ${n === 1 ? 'su clase' : `sus ${n} clases`}${archivos ? `, ${archivos} ${archivos === 1 ? 'archivo' : 'archivos'}` : ''}, su material y el progreso de quien ${n === 1 ? 'la' : 'las'} haya visto.`;
    this.confirmar().abrir(
      {
        titulo: `Borrar la unidad «${u.titulo}»`,
        texto: `${detalle} No se puede deshacer.`,
        boton: 'Borrar la unidad',
        peligro: true,
        accion: async () => {
          this.curso.set(await this.api.borrarUnidad(u.id));
          if (this.editandoUnidad() === u.id) this.editandoUnidad.set(null);
          this.anunciar(`Unidad «${u.titulo}» borrada.`);
        },
      },
      ev,
    );
  }

  protected async moverUnidad(c: CursoEdicion, ui: number, delta: -1 | 1): Promise<void> {
    const j = ui + delta;
    if (this.ocupado() || j < 0 || j >= c.unidades.length) return;
    const plan = planDe(c);
    [plan[ui], plan[j]] = [plan[j], plan[ui]];
    const u = c.unidades[ui];
    await this.guardarPlan(c, plan, (nuevo) => {
      const pos = nuevo.unidades.findIndex((x) => x.id === u.id) + 1;
      return `La unidad «${u.titulo}» ahora es la ${pos} de ${nuevo.unidades.length}.`;
    }, `${delta < 0 ? 'subir' : 'bajar'}-u-${u.id}`);
  }

  // --- clases -----------------------------------------------------------------------------------

  protected readonly crearClase = async (d: DatosClase): Promise<void> => {
    const unidad = this.anadiendoEn();
    if (!unidad) return;
    const nuevo = await this.api.crearClaseEnUnidad(unidad, d);
    this.curso.set(nuevo);
    this.anadiendoEn.set(null);
    const u = nuevo.unidades.find((x) => x.id === unidad);
    this.anunciar(`Clase «${d.titulo}» añadida a «${u?.titulo ?? 'la unidad'}».`);
  };

  protected readonly guardarClase = async (d: DatosClase): Promise<void> => {
    const p = this.panel();
    if (!p) return;
    this.curso.set(await this.api.editarClase(p.id, d));
    this.panel.set(null);
    this.anunciar(`Clase «${d.titulo}» guardada.`);
  };

  protected abrirNueva(u: UnidadEdicion): void {
    this.cerrarTodo();
    this.anadiendoEn.set(u.id);
    afterNextRender(() => this.formNueva()?.enfocarInicio(), { injector: this.injector });
  }

  protected cerrarNueva(): void {
    const u = this.anadiendoEn();
    this.anadiendoEn.set(null);
    if (u) this.enfocarId(`nueva-en-${u}`);
  }

  protected esPanel(k: ClaseEdicion, modo: Panel['modo']): boolean {
    const p = this.panel();
    return !!p && p.id === k.id && p.modo === modo;
  }

  protected alternarPanel(k: ClaseEdicion, modo: Panel['modo']): void {
    if (this.esPanel(k, modo)) return this.cerrarPanel();
    this.cerrarTodo();
    this.inicialClase.set({
      titulo: k.titulo, descripcion: k.descripcion ?? '', objetivos: k.objetivos ?? '', videoUrl: k.videoUrl ?? '',
      duracionMin: k.duracionMin, acceso: k.acceso,
    });
    this.reiniciarMaterial();
    this.panel.set({ id: k.id, modo });
    afterNextRender(() => {
      if (modo === 'datos') this.formEditar()?.enfocarInicio();
      else (this.matArchivo() ?? this.matTitulo())?.nativeElement.focus();
    }, { injector: this.injector });
  }

  protected cerrarPanel(): void {
    const p = this.panel();
    this.panel.set(null);
    if (p) this.enfocarId(`${p.modo}-${p.id}`);
  }

  /** Solo un formulario abierto a la vez. */
  private cerrarTodo(): void {
    this.panel.set(null);
    this.anadiendoEn.set(null);
    this.nuevaUnidad.set(false);
    this.editandoUnidad.set(null);
  }

  protected pedirBorrarClase(c: CursoEdicion, k: ClaseEdicion, ev: Event): void {
    if (c.estado === 'PUBLICADO' && c.clases.length === 1) {
      this.anunciar('Es la única clase de un curso publicado: despublica el curso antes de borrarla.');
      return;
    }
    const archivos = k.materiales.filter((m) => m.archivo).length;
    this.confirmar().abrir(
      {
        titulo: `Borrar la clase «${k.titulo}»`,
        texto: `Se borrará con su material${archivos ? ` (${archivos} ${archivos === 1 ? 'archivo' : 'archivos'})` : ''} y con el progreso de quien la haya visto. No se puede deshacer.`,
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

  /**
   * Sube o baja la clase dentro de su unidad; en el borde, pasa al final de la unidad anterior o al principio
   * de la siguiente. El foco sigue en el botón pulsado (la fila se mueve con él).
   */
  protected async moverClase(c: CursoEdicion, k: ClaseEdicion, delta: -1 | 1): Promise<void> {
    if (this.ocupado()) return;
    const plan = planDe(c);
    const ui = plan.findIndex((u) => u.clases.includes(k.id));
    const lista = plan[ui].clases;
    const i = lista.indexOf(k.id);
    const j = i + delta;
    if (j >= 0 && j < lista.length) {
      [lista[i], lista[j]] = [lista[j], lista[i]];
    } else {
      const vecina = plan[ui + delta];
      if (!vecina) return;
      lista.splice(i, 1);
      if (delta < 0) vecina.clases.push(k.id);
      else vecina.clases.unshift(k.id);
    }
    await this.guardarPlan(c, plan, (nuevo) => this.dondeQueda(nuevo, k), `${delta < 0 ? 'subir' : 'bajar'}-${k.id}`);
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

  /** La clase arrastrada queda en el sitio de la fila sobre la que se suelta (también en otra unidad). */
  protected async soltar(ev: DragEvent, destino: ClaseEdicion): Promise<void> {
    ev.preventDefault();
    const c = this.curso();
    const origen = this.arrastrando();
    this.terminarArrastre();
    if (!c || !origen || origen === destino.id) return;
    const plan = planDe(c);
    for (const u of plan) u.clases = u.clases.filter((id) => id !== origen);
    const u = plan.find((x) => x.clases.includes(destino.id))!;
    const original = planDe(c).find((x) => x.clases.includes(destino.id))!.clases;
    // misma posición que tenía la fila de destino en su unidad
    u.clases.splice(original.indexOf(destino.id), 0, origen);
    const movida = this.claseDe().get(origen)!;
    await this.guardarPlan(c, plan, (nuevo) => this.dondeQueda(nuevo, movida), `datos-${origen}`);
  }

  protected terminarArrastre(): void {
    this.arrastrando.set(null);
    this.sobre.set(null);
  }

  private dondeQueda(nuevo: CursoEdicion, k: ClaseEdicion): string {
    const ui = nuevo.unidades.findIndex((u) => u.clases.includes(k.id));
    const u = nuevo.unidades[ui];
    return `«${k.titulo}» ahora es la clase ${u.clases.indexOf(k.id) + 1} de ${u.clases.length} de la unidad ${ui + 1} («${u.titulo}»).`;
  }

  private async guardarPlan(c: CursoEdicion, plan: Plan, mensaje: (nuevo: CursoEdicion) => string, foco: string): Promise<void> {
    this.ocupado.set(true);
    try {
      const nuevo = await this.api.ordenarPlan(c.id, plan);
      this.curso.set(nuevo);
      this.anuncio.set(mensaje(nuevo));
      this.enfocarId(foco);
    } catch (e) {
      this.anunciar(`No se ha podido cambiar el orden. ${leerProblema(e).mensaje}`);
      void this.cargar();
    } finally {
      this.ocupado.set(false);
    }
  }

  // --- material ---------------------------------------------------------------------------------

  private reiniciarMaterial(): void {
    this.material.set({ titulo: '', url: '' });
    this.elegidos.set([]);
    this.materialEnviado.set(false);
    this.materialServidor.set({});
    this.problemaMaterial.set(null);
    this.progresoSubida.set('');
  }

  protected cambiarMaterial(campo: 'titulo' | 'url', v: string): void {
    this.material.update((m) => ({ ...m, [campo]: v }));
    this.materialServidor.update((s) => ({ ...s, [campo]: undefined }));
    this.problemaMaterial.set(null);
  }

  protected cambiarModo(modo: 'enlace' | 'archivo'): void {
    this.modoMaterial.set(modo);
    // el campo de archivos se vuelve a crear vacío al cambiar de modo: lo elegido antes ya no vale
    this.elegidos.set([]);
    this.materialEnviado.set(false);
    this.materialServidor.set({});
    this.problemaMaterial.set(null);
  }

  protected elegirArchivos(ev: Event): void {
    this.elegidos.set([...((ev.target as HTMLInputElement).files ?? [])]);
    this.materialServidor.set({});
    this.problemaMaterial.set(null);
    this.progresoSubida.set('');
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
    if (this.modoMaterial() === 'archivo') return this.subirArchivos(k);
    this.ocupado.set(true);
    const m = this.material();
    try {
      this.curso.set(await this.api.anadirMaterial(k.id, { titulo: m.titulo.trim(), url: m.url.trim() }));
      this.material.set({ titulo: '', url: '' });
      this.materialEnviado.set(false);
      this.anuncio.set(`Enlace «${m.titulo.trim()}» añadido.`);
      afterNextRender(() => this.matTitulo()?.nativeElement.focus(), { injector: this.injector });
    } catch (err) {
      const p = leerProblema(err);
      const campos = { ...(p.campos as { titulo?: string; url?: string }) };
      this.materialServidor.set(campos);
      if (campos.titulo) this.matTitulo()?.nativeElement.focus();
      else if (campos.url) this.matUrl()?.nativeElement.focus();
      else this.problemaMaterial.set(p.mensaje);
    } finally {
      this.ocupado.set(false);
    }
  }

  /**
   * Sube los archivos elegidos uno detrás de otro (cada uno pasa por los mismos límites del servidor: tipo
   * real, 20 MB, cuota y subidas por hora). Si uno falla, se para y se dice cuáles quedaron subidos.
   */
  private async subirArchivos(k: ClaseEdicion): Promise<void> {
    const lista = this.elegidos();
    this.ocupado.set(true);
    let subidos = 0;
    try {
      for (const [n, f] of lista.entries()) {
        this.progresoSubida.set(`Subiendo ${n + 1} de ${lista.length}: ${f.name}…`);
        this.curso.set(await this.api.anadirArchivo(k.id, tituloDeArchivo(f, n + 1), f));
        subidos++;
      }
      this.elegidos.set([]);
      const input = this.matArchivo()?.nativeElement;
      if (input) input.value = '';
      this.materialEnviado.set(false);
      this.progresoSubida.set('');
      this.anuncio.set(subidos === 1 ? `Archivo «${tituloDeArchivo(lista[0], 1)}» subido.` : `${subidos} archivos subidos.`);
      afterNextRender(() => this.matArchivo()?.nativeElement.focus(), { injector: this.injector });
    } catch (err) {
      const p = leerProblema(err);
      const fallido = lista[subidos];
      const motivo = (p.campos as { archivo?: string; titulo?: string }).archivo ?? (p.estado === 429 && p.detalle ? p.detalle : p.mensaje);
      this.progresoSubida.set('');
      this.elegidos.set(lista.slice(subidos));
      this.problemaMaterial.set(
        `${subidos ? `Se subieron ${subidos} de ${lista.length}. ` : ''}No se pudo subir «${fallido?.name ?? 'el archivo'}»: ${motivo}`,
      );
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
      afterNextRender(() => (this.matArchivo() ?? this.matTitulo())?.nativeElement.focus(), { injector: this.injector });
    } catch (e) {
      this.problemaMaterial.set(`No se ha podido quitar. ${leerProblema(e).mensaje}`);
    } finally {
      this.ocupado.set(false);
    }
  }

  // --- reunión ----------------------------------------------------------------------------------

  protected readonly guardarReunion = async (r: Reunion): Promise<void> => {
    const c = this.curso();
    if (!c) return;
    const habia = !!c.reunion;
    this.curso.set(await this.api.cambiarReunion(c.id, r));
    this.anunciar(habia ? 'Reunión semanal guardada.' : 'Reunión semanal añadida. La verán quienes tengan una suscripción vigente.');
  };

  protected pedirQuitarReunion(c: CursoEdicion, ev: Event): void {
    this.confirmar().abrir(
      {
        titulo: 'Quitar la reunión semanal',
        texto: 'Los estudiantes dejarán de ver la tarjeta de la reunión en el plan del curso. Podrás añadirla otra vez.',
        boton: 'Quitar la reunión',
        peligro: true,
        accion: async () => {
          this.curso.set(await this.api.quitarReunion(c.id));
          this.anunciar('Reunión semanal quitada.');
        },
      },
      ev,
    );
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
        texto: `Aparecerá en el catálogo de ${c.instrumento.nombre}. Cualquiera podrá ver la primera clase; las demás, según su acceso (gratis con una cuenta o solo suscriptores).`,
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

/** Copia del plan actual (unidades y sus clases) para modificarla y enviarla. */
function planDe(c: CursoEdicion): Plan {
  return c.unidades.map((u) => ({ id: u.id, clases: [...u.clases] }));
}
