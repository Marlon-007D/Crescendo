import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, signal, untracked, viewChild,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { NEVER } from 'rxjs';
import { AprendizajeApi } from '../../datos/aprendizaje-api';
import { ArchivoMaterial, DescargaArchivos, mensajeDescarga, nombreTipo, tamanoLegible } from '../../datos/archivos';
import { cargaPorParametro, pendiente } from '../../datos/carga';
import { CatalogoRepositorio } from '../../datos/catalogo.repositorio';
import { ENLACES } from '../../datos/enlaces';
import { PlanApi } from '../../datos/plan-api';
import { ClaseEnContexto, Video } from '../../datos/modelos';
import { Sesion } from '../../sesion/sesion';
import { leerProblema } from '../cuenta/formulario';
import { TemaService } from '../../tema.service';
import { esInstrumento } from '../../temas';
import { EstadoCarga } from '../estado-carga';

/** Solo se incrusta YouTube (sin cookies) y solo con un identificador válido. */
const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;

/**
 * /clases/:id — video, material y paso a la clase siguiente. Sin sesión solo se ve la primera clase de cada
 * curso: las demás muestran el aviso para ingresar (y volver aquí). El video (youtube-nocookie) solo se
 * carga al abrir la clase; ningún listado pide nada a terceros. Un ESTUDIANTE puede marcarla como vista.
 */
@Component({
  selector: 'app-clase',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, EstadoCarga],
  template: `
    <section class="pagina">
      @if (pendiente(); as e) {
        <app-estado-carga [estado]="e" que="esta clase" forma="clase" [esTitulo]="true" (reintentar)="carga.reintentar()" />
      } @else if (carga().estado === 'no-existe') {
        <h1 class="titulo-seccion espacio">No encontramos esa clase</h1>
        <p><a class="boton-principal" [routerLink]="enlaces.catalogo">{{ enlaces.modo === 'vista-previa' ? 'Ir a mis cursos' : 'Ver instrumentos' }}</a></p>
      } @else if (restringida(); as r) {
        <nav class="migas" aria-label="Ruta">
          <ol>
            <li><a routerLink="/instrumentos">Instrumentos</a></li>
            <li><a [routerLink]="['/instrumentos', r.instrumento.slug]">{{ r.instrumento.nombre }}</a></li>
            <li><span>{{ r.curso.titulo }}</span></li>
          </ol>
        </nav>
        <div class="restringida superficie">
          @if (r.motivo === 'suscripcion') {
            <p class="etiqueta"><svg class="candado" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2.5" y="7" width="11" height="8" rx="2" fill="currentColor"/></svg>Clase con suscripción</p>
            <h1 class="restringida-titulo">{{ r.clase.titulo }}</h1>
            <p class="restringida-texto">
              Esta clase es para quienes tienen la suscripción al plan de {{ r.instrumento.nombre.toLowerCase() }}.
              Todavía no se puede suscribir desde la web: lo anunciaremos en Planes.
            </p>
            <div class="restringida-acciones">
              <a class="boton-principal" routerLink="/planes" [state]="{ publico: true }">Ver los planes</a>
            </div>
          } @else {
            <p class="etiqueta">Clase con cuenta</p>
            <h1 class="restringida-titulo">{{ r.clase.titulo }}</h1>
            <p class="restringida-texto">Inicia sesión para ver esta clase. Crear la cuenta es gratis y después volverás aquí.</p>
            <div class="restringida-acciones">
              <a class="boton-principal" routerLink="/ingresar" [queryParams]="{ volver: '/clases/' + r.clase.id }">Ingresar</a>
              <a class="boton-borde" routerLink="/registro" [queryParams]="{ volver: '/clases/' + r.clase.id }">Crear cuenta</a>
            </div>
          }
          <p class="restringida-libre">
            La primera clase del curso es abierta:
            <a [routerLink]="['/clases', r.primeraClase.id]">{{ r.primeraClase.titulo }}</a>
          </p>
        </div>
      }

      @if (datos(); as d) {
        <nav class="migas" aria-label="Ruta">
          <ol>
            @if (enlaces.modo === 'vista-previa') {
              <li><a routerLink="/profesor/cursos">Mis cursos</a></li>
              <!-- el editor solo con un borrador (que solo ven su docente y administración): un curso publicado
                   puede ser de otro docente -->
              @if (d.borrador) {
                <li><a [routerLink]="['/profesor/cursos', d.curso.id]">{{ d.curso.titulo }}</a></li>
              } @else if (enlaces.plan; as plan) {
                <li><a [routerLink]="plan(d.curso.id)">{{ d.curso.titulo }}</a></li>
              } @else {
                <li><span>{{ d.curso.titulo }}</span></li>
              }
              <li><span>Vista previa</span></li>
            } @else {
              <li><a [routerLink]="enlaces.catalogo">{{ enlaces.modo === 'estudiante' ? 'Explorar' : 'Instrumentos' }}</a></li>
              <li><a [routerLink]="enlaces.instrumento(d.instrumento.slug)">{{ d.instrumento.nombre }}</a></li>
              @if (enlaces.plan; as plan) {
                <li><a [routerLink]="plan(d.curso.id)">{{ d.curso.titulo }}</a></li>
              } @else {
                <li><span>{{ d.curso.titulo }}</span></li>
              }
            }
          </ol>
        </nav>

        @if (d.borrador) {
          <p class="aviso-previa" role="note">
            <strong>Vista previa.</strong> Este curso es un borrador: solo lo ves tú (y administración). Así lo verá
            el estudiante cuando lo publiques.
            <a [routerLink]="['/profesor/cursos', d.curso.id]">Volver al editor</a>
          </p>
        } @else if (enlaces.modo === 'vista-previa') {
          <p class="aviso-previa" role="note">
            <strong>Vista previa.</strong> Así ve esta clase un estudiante con sesión.
            <a routerLink="/profesor/cursos">Volver a mis cursos</a>
          </p>
        }
        <header class="cabecera">
          <p class="etiqueta">Clase {{ d.numero }} de {{ d.curso.clases.length }}</p>
          <h1 class="titulo">{{ d.clase.titulo }}</h1>
          <div class="meta">
            <span class="insignia">{{ d.clase.nivel }}</span>
            @if (d.clase.duracionMin) {
              <span class="insignia">{{ d.clase.duracionMin }} min</span>
            }
            <span class="insignia-prueba">Datos de prueba</span>
          </div>
          @if (retomaEn(); as t) {
            <p class="retoma" role="status">El video sigue donde lo dejaste, en el minuto {{ t }}.</p>
          }
          @if (puedeMarcar()) {
            <div class="marcar">
              <button type="button" class="boton-vista" [class.hecha]="vista()"
                      [attr.aria-disabled]="marcando()" (click)="alternarVista(d)">
                <span class="check" aria-hidden="true">{{ vista() ? '✓' : '' }}</span>
                @if (vista()) {
                  Clase vista<span class="sr-only">: quitar la marca</span>
                } @else {
                  Marcar como vista
                }
              </button>
              <p class="estado-vista" role="status">{{ mensajeVista() }}</p>
            </div>
          }
        </header>

        <!-- Orden: video (si lo hay), texto y objetivos, material y pasos. En escritorio el temario va a la
             derecha; en celular y tableta, al final. -->
        <div class="rejilla" [class.con-video]="!!d.clase.video">
          @if (d.clase.video) {
            <div class="video superficie">
              @if (urlVideo(); as url) {
                <iframe
                  #reproductor
                  (load)="escucharVideo()"
                  [src]="url"
                  [title]="'Video de la clase: ' + d.clase.titulo"
                  loading="lazy"
                  allow="encrypted-media; picture-in-picture; fullscreen"
                  referrerpolicy="strict-origin-when-cross-origin"
                  allowfullscreen
                ></iframe>
              } @else if (esperandoPosicion()) {
                <p class="sin-video" role="status">Cargando el video…</p>
              } @else {
                <p class="sin-video">Video no disponible.</p>
              }
            </div>

          }

          @if (d.clase.descripcion || objetivos().length) {
            <section class="texto" aria-labelledby="titulo-texto">
              <h2 id="titulo-texto" class="titulo-seccion">La clase</h2>
              @if (d.clase.descripcion) {
                <p class="texto-clase">{{ d.clase.descripcion }}</p>
              }
              @if (objetivos().length) {
                <div class="objetivos superficie">
                  <h3 class="objetivos-titulo">Al terminar podrás</h3>
                  <ul>
                    @for (o of objetivos(); track $index) {
                      <li>{{ o }}</li>
                    }
                  </ul>
                </div>
              }
            </section>
          }

          <aside class="temario superficie" aria-labelledby="titulo-temario">
            <p class="etiqueta texto-suave">Curso</p>
            <h2 id="titulo-temario" class="temario-titulo">{{ d.curso.titulo }}</h2>
            @if (enlaces.plan; as plan) {
              <a class="ver-plan" [routerLink]="plan(d.curso.id)">Ver el plan de estudio<span class="sr-only"> de {{ d.curso.titulo }}</span></a>
            }
            @for (g of temario(); track g.id) {
              @if (g.titulo) {
                <h3 class="temario-unidad">{{ g.titulo }}</h3>
              }
              <ol>
                @for (k of g.clases; track k.id) {
                  <li>
                    <a [routerLink]="enlaces.clase(k.id)" [attr.aria-current]="k.id === d.clase.id ? 'page' : null"
                       [class.actual]="k.id === d.clase.id">
                      <span class="num" [class.num-vista]="vistas().has(k.id)" aria-hidden="true">{{ vistas().has(k.id) ? '✓' : k.numero }}</span>
                      <span>{{ k.titulo }}@if (vistas().has(k.id)) {<span class="sr-only"> (vista)</span>}</span>
                      <span class="texto-suave dur">{{ k.duracionMin ? k.duracionMin + ' min' : '' }}</span>
                    </a>
                  </li>
                }
              </ol>
            }
          </aside>
          <section class="material" aria-labelledby="titulo-material">
            <h2 id="titulo-material" class="titulo-seccion">Material</h2>
            @if (d.clase.material.length === 0) {
              <p class="sin-material">Esta clase no tiene material.</p>
            } @else {
              <ul>
                @for (m of d.clase.material; track $index) {
                  <li class="pieza superficie">
                    @if (m.archivo; as a) {
                      <button type="button" class="enlace-material boton-archivo" [attr.aria-disabled]="descargando() === a.url"
                              (click)="descargar(a)">
                        <span class="pieza-titulo">{{ m.titulo }}</span>
                        <span class="texto-suave dominio">
                          {{ descargando() === a.url ? 'Descargando…' : 'Descargar' }} · {{ nombreTipo(a.tipo) }} · {{ tamanoLegible(a.tamano) }}
                          <span aria-hidden="true">↓</span>
                        </span>
                      </button>
                    } @else if (m.url) {
                      <a class="enlace-material" [href]="m.url" target="_blank" rel="noopener noreferrer">
                        <span class="pieza-titulo">{{ m.titulo }}</span>
                        <span class="texto-suave dominio">{{ dominio(m.url) }} <span aria-hidden="true">↗</span>
                          <span class="sr-only">(se abre en otra pestaña)</span></span>
                      </a>
                    } @else {
                      @if (m.tipo) {
                        <span class="insignia">{{ m.tipo }}</span>
                      }
                      <div>
                        <h3>{{ m.titulo }}</h3>
                        <p class="texto-suave">{{ m.descripcion }}</p>
                      </div>
                    }
                  </li>
                }
              </ul>
            }
            <p class="aviso-descarga" role="status" [hidden]="!errorDescarga()">{{ errorDescarga() }}</p>
          </section>

          <nav class="pasos" aria-label="Clases anterior y siguiente">
            @if (d.anterior; as a) {
              <a class="anterior" [routerLink]="enlaces.clase(a.id)">
                <span class="etiqueta">← Anterior</span>
                <span class="paso-titulo">{{ a.titulo }}</span>
              </a>
            } @else {
              <span></span>
            }
            @if (d.siguiente; as s) {
              <a class="boton-principal siguiente" [routerLink]="enlaces.clase(s.id)">
                <span>
                  <span class="etiqueta">{{ d.siguienteEsOtroCurso ? 'Siguiente curso' : 'Siguiente clase' }}</span>
                  <span class="paso-titulo">{{ s.titulo }}</span>
                </span>
                <span class="flecha" aria-hidden="true">→</span>
              </a>
            } @else {
              <a class="boton-principal siguiente" [routerLink]="enlaces.instrumento(d.instrumento.slug)">
                <span>
                  <span class="etiqueta">Has llegado al final</span>
                  <span class="paso-titulo">{{ enlaces.modo === 'vista-previa' ? 'Volver a mis cursos' : 'Volver a ' + d.instrumento.nombre }}</span>
                </span>
              </a>
            }
          </nav>
        </div>
      }
    </section>
  `,
  styles: `
    .espacio {
      margin: 48px 0 24px;
    }
    .restringida {
      display: grid;
      gap: 20px;
      max-width: 760px;
      margin-top: 32px;
      padding: 48px;
    }
    .restringida p {
      margin: 0;
    }
    .restringida-titulo {
      margin: 0;
      font-weight: 900;
      font-size: clamp(36px, 6vw, 64px);
      line-height: 0.95;
      letter-spacing: -0.03em;
      overflow-wrap: anywhere;
    }
    .restringida-texto {
      font-size: 20px;
      line-height: 1.5;
    }
    .restringida-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .boton-borde {
      display: inline-flex;
      align-items: center;
      min-height: 56px;
      padding: 0 26px;
      border: 2px solid currentColor;
      border-radius: 999px;
      color: inherit;
      font-weight: 600;
      text-decoration: none;
    }
    .candado {
      display: inline-block;
      width: 14px;
      height: 14px;
      margin-right: 8px;
      vertical-align: -1px;
    }
    .restringida-libre a,
    .sin-material {
      font-weight: 700;
    }
    .restringida-libre a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: inherit;
      text-underline-offset: 4px;
    }
    .aviso-previa {
      margin: 24px 0 0;
      padding: 16px 20px;
      border: 2px dashed currentColor;
      border-radius: 16px;
      font-size: 17px;
      line-height: 1.45;
    }
    .aviso-previa a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      margin-left: 4px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    .marcar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px 20px;
      margin-top: 8px;
    }
    .boton-vista {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      min-height: 56px;
      padding: 0 24px 0 14px;
      border: 2px solid currentColor;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }
    .boton-vista:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 3px;
    }
    .boton-vista[aria-disabled='true'] {
      cursor: progress;
      opacity: 0.75;
    }
    .check {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border: 2px solid currentColor;
      border-radius: 50%;
      font-weight: 800;
    }
    .boton-vista.hecha {
      border-color: var(--dc-ambar);
      background: var(--dc-ambar);
      color: var(--dc-tinta);
    }
    .estado-vista {
      margin: 0;
      font-weight: 600;
    }
    .estado-vista:empty {
      display: none;
    }
    /* vista: círculo relleno con ✓ (en la clase actual, que ya es ámbar, al revés) */
    .num-vista {
      border-color: var(--dc-ambar);
      background: var(--dc-ambar);
      color: var(--dc-tinta);
    }
    .temario a.actual .num-vista {
      border-color: var(--dc-tinta);
      background: var(--dc-tinta);
      color: var(--dc-ambar);
    }
    .enlace-material {
      display: grid;
      gap: 4px;
      width: 100%;
      min-height: 44px;
      color: inherit;
      text-decoration: none;
    }
    .boton-archivo {
      border: 0;
      padding: 0;
      background: none;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .boton-archivo[aria-disabled='true'] {
      cursor: progress;
    }
    .boton-archivo:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 4px;
    }
    .aviso-descarga {
      margin-top: 12px;
      font-weight: 600;
    }
    .pieza-titulo {
      font-size: 20px;
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 4px;
      overflow-wrap: anywhere;
    }
    .dominio {
      font-size: 15px;
    }
    .cabecera {
      display: grid;
      gap: 14px;
      margin: 32px 0 40px;
    }
    .titulo {
      margin: 0;
      max-width: 18ch;
      font-weight: 900;
      font-size: 72px;
      line-height: 0.95;
      letter-spacing: -0.04em;
      color: var(--tema-letras);
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .rejilla {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      grid-template-areas:
        'texto temario'
        'material temario'
        'pasos temario';
      grid-template-rows: auto auto 1fr;
      gap: 48px 32px;
      align-items: start;
    }
    .rejilla.con-video {
      grid-template-areas:
        'video temario'
        'texto temario'
        'material temario'
        'pasos temario';
      grid-template-rows: auto auto auto 1fr;
    }
    .texto {
      grid-area: texto;
      display: grid;
      gap: 24px;
    }
    .texto-clase {
      max-width: 68ch;
      margin: 0;
      font-size: 19px;
      line-height: 1.65;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
    .objetivos {
      display: grid;
      gap: 12px;
      padding: 28px 32px;
    }
    .objetivos-titulo {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
    }
    .objetivos ul {
      display: grid;
      gap: 10px;
      margin: 0;
      padding-left: 1.2em;
      font-size: 18px;
      line-height: 1.5;
    }
    .objetivos li::marker {
      color: var(--dc-ambar);
    }
    .ver-plan {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      margin: -8px 0 8px;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 4px;
    }
    .temario-unidad {
      margin: 16px 0 6px;
      font-size: 15px;
      font-weight: 700;
      line-height: 1.3;
    }
    .video {
      grid-area: video;
    }
    .temario {
      grid-area: temario;
    }
    .material {
      grid-area: material;
    }
    .pasos {
      grid-area: pasos;
    }
    .video {
      overflow: hidden;
      aspect-ratio: 16 / 9;
      border-radius: 28px;
    }
    .retoma {
      margin: 12px 0 0;
      font-size: 15px;
    }
    .video iframe {
      display: block;
      width: 100%;
      height: 100%;
      border: 0;
    }
    .sin-video {
      display: grid;
      place-items: center;
      height: 100%;
      margin: 0;
    }
    .material ul {
      display: grid;
      gap: 16px;
      margin: 20px 0 0;
      padding: 0;
      list-style: none;
    }
    .pieza {
      display: flex;
      align-items: flex-start;
      gap: 20px;
      padding: 24px 28px;
      border-radius: 24px;
    }
    .pieza h3 {
      margin: 0 0 4px;
      font-size: 20px;
      font-weight: 700;
    }
    .pieza p {
      margin: 0;
    }
    .pasos {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 24px;
    }
    .anterior {
      display: grid;
      gap: 4px;
      color: inherit;
      text-decoration: none;
    }
    @media (hover: hover) {
      .anterior:hover .paso-titulo {
        text-decoration: underline;
        text-underline-offset: 4px;
      }
      .temario ol a:hover:not(.actual) {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
    }
    .siguiente {
      min-height: 76px;
      padding: 12px 28px;
      gap: 20px;
    }
    .siguiente > span:first-child,
    .anterior {
      display: grid;
      gap: 2px;
    }
    .paso-titulo {
      font-weight: 700;
      font-size: 18px;
    }
    .flecha {
      font-size: 24px;
    }
    .temario {
      position: sticky;
      top: 112px;
      padding: 32px;
    }
    .temario-titulo {
      margin: 6px 0 16px;
      font-weight: 800;
      font-size: 26px;
      line-height: 1.1;
      letter-spacing: -0.02em;
    }
    .temario ol {
      display: grid;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .temario ol a {
      display: grid;
      grid-template-columns: 36px 1fr auto;
      align-items: center;
      gap: 12px;
      padding: 10px;
      border-radius: 16px;
      color: inherit;
      text-decoration: none;
      font-weight: 500;
      line-height: 1.3;
    }
    .temario a.actual {
      background: var(--dc-ambar);
      color: var(--dc-tinta);
      font-weight: 700;
    }
    .temario a.actual .dur {
      color: var(--dc-tinta);
    }
    .num {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 1.5px solid currentColor;
      font-size: 14px;
      font-weight: 700;
    }
    .dur {
      font-size: 14px;
      white-space: nowrap;
    }

    /* Tableta y celular: una columna; el temario justo debajo del video */
    @media (max-width: 1023px) {
      .titulo {
        font-size: clamp(36px, 8.5vw, 64px);
      }
      .rejilla,
      .rejilla.con-video {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas: 'video' 'texto' 'material' 'pasos' 'temario';
        grid-template-rows: none;
        gap: 32px;
      }
      .rejilla:not(.con-video) {
        grid-template-areas: 'texto' 'material' 'pasos' 'temario';
      }
      .texto-clase {
        font-size: 17px;
      }
      .temario {
        position: static;
        padding: 24px;
      }
      .temario ol a {
        min-height: 48px;
      }
    }
    /* Celular: video de borde a borde, pasos apilados y a todo el ancho */
    @media (max-width: 767px) {
      .restringida {
        padding: 28px 20px;
      }
      .restringida-acciones > a {
        justify-content: center;
        flex: 1 1 100%;
      }
      .cabecera {
        margin: 24px 0 28px;
      }
      .video {
        margin-inline: -20px;
        border-radius: 0;
      }
      .objetivos {
        padding: 22px 20px;
      }
      .objetivos ul {
        font-size: 17px;
      }
      .pieza {
        flex-direction: column;
        gap: 10px;
        padding: 20px;
      }
      .pasos {
        flex-direction: column-reverse;
        align-items: stretch;
      }
      .siguiente {
        justify-content: space-between;
      }
      .anterior {
        padding: 8px 4px;
      }
    }
  `,
})
export class ClasePagina {
  readonly id = input.required<string>();

  private readonly repo = inject(CatalogoRepositorio);
  /** sitio público, módulo del estudiante o vista previa del profesor */
  protected readonly enlaces = inject(ENLACES);
  private readonly aprendizaje = inject(AprendizajeApi);
  private readonly sesion = inject(Sesion);
  private readonly tema = inject(TemaService);
  private readonly titulo = inject(Title);
  private readonly sanitizer = inject(DomSanitizer);

  /**
   * Se pide cuando ya se sabe si hay sesión (así no sale el aviso de "ingresa" a quien sí la tiene) y se
   * vuelve a pedir si entra o sale (también desde otra pestaña).
   */
  private readonly pedido = computed(() =>
    this.sesion.estado() === 'comprobando' ? null : { id: this.id(), cuenta: this.sesion.usuario()?.id ?? null },
  );
  protected readonly carga = cargaPorParametro(this.pedido, (p) => (p ? this.repo.clase(p.id) : NEVER));
  protected readonly pendiente = computed(() => pendiente(this.carga()));
  protected readonly datos = computed(() => {
    const c = this.carga();
    return c.estado === 'listo' ? c.datos : null;
  });
  protected readonly restringida = computed(() => {
    const c = this.carga();
    return c.estado === 'restringida' ? c.info : null;
  });
  /** Objetivos de la clase: uno por línea, sin viñetas escritas a mano (se pintan como lista, en texto). */
  protected readonly objetivos = computed(() =>
    (this.datos()?.clase.objetivos ?? '')
      .split('\n')
      .map((l) => quitarVineta(l.trim()))
      .filter((l) => l.length > 0),
  );

  /**
   * Temario agrupado por unidades: se pide el plan (títulos públicos) una vez por curso. El último curso se
   * recuerda mientras carga la clase siguiente para no volver a pedirlo al pasar de clase.
   */
  private readonly planApi = inject(PlanApi);
  private readonly cursoId = linkedSignal<string | null, string | null>({
    source: () => this.datos()?.curso.id ?? null,
    computation: (id, previo) => id ?? previo?.value ?? null,
  });
  private readonly cargaPlan = cargaPorParametro(this.cursoId, (id) => (id ? this.planApi.plan(id) : NEVER));
  protected readonly temario = computed(() => {
    const d = this.datos();
    if (!d) return [];
    const numero = new Map(d.curso.clases.map((k, i) => [k.id, i + 1]));
    const resumen = new Map(d.curso.clases.map((k) => [k.id, k]));
    const plan = this.cargaPlan();
    if (plan.estado === 'listo' && plan.datos.curso.id === d.curso.id) {
      return plan.datos.unidades
        .filter((u) => u.clases.length > 0)
        .map((u) => ({
          id: u.id,
          titulo: u.titulo === `Unidad ${u.numero}` ? u.titulo : `Unidad ${u.numero}: ${u.titulo}`,
          clases: u.clases
            .filter((k) => numero.has(k.id))
            .map((k) => ({ id: k.id, titulo: k.titulo, duracionMin: resumen.get(k.id)?.duracionMin, numero: numero.get(k.id)! })),
        }));
    }
    return [{ id: 'todas', titulo: '', clases: d.curso.clases.map((k, i) => ({ ...k, numero: i + 1 })) }];
  });

  /**
   * Retomar el video: para el ESTUDIANTE se pide primero en qué segundo se quedó (el iframe se pinta ya con
   * start=), y mientras mira se guarda la posición cada 15 s, al cambiar de clase y al salir. La posición se lee
   * de los mensajes que el reproductor de YouTube manda por postMessage (enablejsapi=1), sin cargar scripts de
   * YouTube en la página: solo se aceptan los que vienen de youtube-nocookie.com y de este iframe.
   */
  private readonly reproductor = viewChild<ElementRef<HTMLIFrameElement>>('reproductor');
  private readonly posicion = signal<{ clase: string; segundos: number } | null>(null);
  protected readonly esperandoPosicion = computed(() => {
    const d = this.datos();
    return !!d?.clase.video && this.puedeMarcar() && this.posicion()?.clase !== d.clase.id;
  });
  private actual: { clase: string; segundos: number; guardado: number } | null = null;
  protected readonly urlVideo = computed(() => {
    const d = this.datos();
    const v = d?.clase.video;
    if (!d || !v) return null;
    if (!this.puedeMarcar()) return urlSegura(v, this.sanitizer, 0);
    const p = this.posicion();
    return p?.clase === d.clase.id ? urlSegura(v, this.sanitizer, p.segundos) : null;
  });
  /** "2:10" si retoma más allá del principio. */
  protected readonly retomaEn = computed(() => {
    const p = this.posicion();
    const d = this.datos();
    if (!p || !d || p.clase !== d.clase.id || inicioVideo(p.segundos) === 0) return null;
    const s = inicioVideo(p.segundos);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  /** Clases vistas de este curso: llegan con la clase y se actualizan al marcar. */
  private readonly vistasMarcadas = signal<string[] | null>(null);
  protected readonly vistas = computed(() => new Set(this.vistasMarcadas() ?? this.datos()?.vistas ?? []));
  protected readonly vista = computed(() => {
    const d = this.datos();
    return !!d && this.vistas().has(d.clase.id);
  });
  /** Solo el ESTUDIANTE marca, y no en la vista previa de un borrador. */
  protected readonly puedeMarcar = computed(() => {
    const d = this.datos();
    return !!d && !d.borrador && d.vistas !== undefined && this.sesion.usuario()?.rol === 'ESTUDIANTE';
  });
  protected readonly marcando = signal(false);
  private readonly descargas = inject(DescargaArchivos);
  protected readonly nombreTipo = nombreTipo;
  protected readonly tamanoLegible = tamanoLegible;
  /** url del archivo que se está bajando (evita pedirlo dos veces) */
  protected readonly descargando = signal<string | null>(null);
  protected readonly errorDescarga = signal('');
  protected readonly mensajeVista = signal('');

  /** Pide al reproductor que avise de su estado (currentTime) por postMessage. */
  protected escucharVideo(): void {
    this.reproductor()?.nativeElement.contentWindow?.postMessage(
      JSON.stringify({ event: 'listening', id: 'dacapo', channel: 'widget' }),
      ORIGEN_YOUTUBE,
    );
  }

  private alMensaje(e: MessageEvent): void {
    if (e.origin !== ORIGEN_YOUTUBE || e.source !== this.reproductor()?.nativeElement.contentWindow) return;
    if (typeof e.data !== 'string' || e.data.length > 20_000) return;
    let datos: unknown;
    try {
      datos = JSON.parse(e.data);
    } catch {
      return;
    }
    const t = (datos as { info?: { currentTime?: unknown } } | null)?.info?.currentTime;
    const clase = this.posicion()?.clase;
    if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || !clase) return;
    const segundos = Math.min(86_400, Math.floor(t));
    if (this.actual?.clase !== clase) this.actual = { clase, segundos, guardado: this.posicion()?.segundos ?? 0 };
    else this.actual.segundos = segundos;
  }

  /** Guarda la posición si cambió al menos 5 s desde la última vez (y no espera la respuesta). */
  private guardarPosicion(): void {
    const a = this.actual;
    if (!a || Math.abs(a.segundos - a.guardado) < 5) return;
    a.guardado = a.segundos;
    this.aprendizaje.guardarPosicion(a.clase, a.segundos).catch(() => {
      // sin conexión: se intentará en la próxima vuelta
      a.guardado = -1;
    });
  }

  constructor() {
    const alMensaje = (e: MessageEvent) => this.alMensaje(e);
    window.addEventListener('message', alMensaje);
    const vuelta = window.setInterval(() => this.guardarPosicion(), 15_000);
    inject(DestroyRef).onDestroy(() => {
      this.guardarPosicion();
      window.removeEventListener('message', alMensaje);
      window.clearInterval(vuelta);
    });
    // al llegar otra clase: guardar la anterior y pedir dónde se quedó en esta
    effect(() => {
      const d = this.datos();
      const pedir = !!d?.clase.video && this.puedeMarcar();
      untracked(() => {
        this.guardarPosicion();
        this.actual = null;
        if (!d || !pedir || this.posicion()?.clase === d.clase.id) return;
        const clase = d.clase.id;
        this.aprendizaje
          .posicion(clase)
          .catch(() => 0)
          .then((segundos) => {
            if (this.datos()?.clase.id === clase) this.posicion.set({ clase, segundos });
          });
      });
    });
    effect(() => {
      const c = this.carga();
      if (c.estado === 'listo') {
        this.titulo.setTitle(`${c.datos.clase.titulo} · ${c.datos.instrumento.nombre} · Da Capo`);
        if (esInstrumento(c.datos.instrumento.slug)) this.tema.elegir(c.datos.instrumento.slug);
      } else if (c.estado === 'restringida') {
        this.titulo.setTitle(`${c.info.clase.titulo} · ${c.info.motivo === 'suscripcion' ? 'Con suscripción' : 'Ingresa para verla'} · Da Capo`);
        if (esInstrumento(c.info.instrumento.slug)) this.tema.elegir(c.info.instrumento.slug);
      } else if (c.estado === 'no-existe') {
        this.titulo.setTitle('Clase no encontrada · Da Capo');
      }
    });
    // otra clase: las vistas vuelven a ser las que traiga
    effect(() => {
      this.id();
      this.vistasMarcadas.set(null);
      this.mensajeVista.set('');
      this.errorDescarga.set('');
    });
  }

  protected async alternarVista(d: ClaseEnContexto): Promise<void> {
    if (this.marcando()) return;
    const marcar = !this.vista();
    this.marcando.set(true);
    this.mensajeVista.set('');
    try {
      const r = await this.aprendizaje.marcar(d.clase.id, marcar);
      this.vistasMarcadas.set(r.vistas);
      this.mensajeVista.set(
        marcar
          ? `Clase marcada como vista. Llevas el ${r.porcentaje} % del curso.`
          : `Ya no cuenta como vista. Llevas el ${r.porcentaje} % del curso.`,
      );
    } catch (e) {
      this.mensajeVista.set(`No se ha podido guardar. ${leerProblema(e).mensaje}`);
    } finally {
      this.marcando.set(false);
    }
  }

  protected async descargar(a: ArchivoMaterial): Promise<void> {
    if (this.descargando()) return;
    this.descargando.set(a.url);
    this.errorDescarga.set('');
    try {
      await this.descargas.descargar(a);
    } catch (e) {
      this.errorDescarga.set(mensajeDescarga(e));
    } finally {
      this.descargando.set(null);
    }
  }

  /** "ejemplo.org" para que se sepa adónde lleva cada enlace. */
  protected dominio(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }
}

/** "- Leer en clave de fa" o "• Leer…" → "Leer…" (el profesor puede escribir la viñeta él mismo). */
function quitarVineta(l: string): string {
  return l.startsWith('- ') || l.startsWith('• ') || l.startsWith('* ') ? l.slice(2).trim() : l;
}

const ORIGEN_YOUTUBE = 'https://www.youtube-nocookie.com';

/** Desde dónde arrancar: 3 s antes de donde se quedó, y desde el principio si no pasó de los 10 s. */
export function inicioVideo(segundos: number): number {
  return Number.isInteger(segundos) && segundos > 10 ? Math.min(86_400, segundos - 3) : 0;
}

function urlSegura(v: Video, s: DomSanitizer, segundos: number): SafeResourceUrl | null {
  if (v.proveedor !== 'youtube' || !ID_YOUTUBE.test(v.id)) return null;
  // Confianza solo tras validar el identificador: el dominio y la ruta son fijos.
  // Es seguro porque el id son exactamente 11 caracteres de [A-Za-z0-9_-] (expresión anclada y de longitud
  // fija, sin vuelta atrás): no puede llevar «/», «?», «#», «%», «:» ni «.», así que no cambia el
  // dominio, no sale de /embed/ ni añade parámetros. Además, la CSP solo deja abrir youtube-nocookie.com.
  // start es un entero (inicioVideo) y origin, el origen de esta misma web, codificado: tampoco cambian el
  // dominio ni la ruta.
  const inicio = inicioVideo(segundos);
  const origen = encodeURIComponent(window.location.origin);
  return s.bypassSecurityTrustResourceUrl(
    `${ORIGEN_YOUTUBE}/embed/${v.id}?rel=0&enablejsapi=1&origin=${origen}${inicio ? `&start=${inicio}` : ''}`,
  );
}
