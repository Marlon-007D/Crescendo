import { ChangeDetectionStrategy, Component, Injector, OnInit, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ENLACES } from '../../datos/enlaces';
import { PlanApi, PlanCurso, PlanUnidad } from '../../datos/plan-api';
import { ciudadDeZona, desfaseDeZona, esEnlaceReunion, zonaLocal } from '../../datos/reunion';
import { TemaService } from '../../tema.service';
import { esInstrumento } from '../../temas';
import { leerProblema } from '../cuenta/formulario';

/**
 * Plan de estudio de un curso: /estudiante/cursos/:id y, como vista previa, /profesor/cursos/:id/plan.
 * Unidades desplegables con sus clases y su estado (vista o pendiente, en texto y no solo con color), avance
 * por unidad y total, «Continuar donde lo dejaste» y la tarjeta de la reunión semanal. El servidor solo manda
 * el avance a quien tiene sesión y la reunión a quien tiene acceso al curso: aquí no se oculta nada que haya
 * llegado, solo se pinta lo que llega.
 */
@Component({
  selector: 'app-plan-curso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet],
  template: `
    <section class="pagina plan">
      @if (cargando() && !plan()) {
        <div class="esqueleto" aria-hidden="true"><div class="bloque-gris alto"></div><div class="bloque-gris"></div></div>
        <p class="sr-only" role="status">Cargando el plan del curso…</p>
      } @else if (noExiste()) {
        <h1 class="titulo-seccion">No encontramos ese curso</h1>
        <p><a class="boton-principal" [routerLink]="enlaces.catalogo">{{ esPrevia ? 'Ir a mis cursos' : 'Explorar cursos' }}</a></p>
      } @else if (error(); as e) {
        <p class="aviso" role="alert">{{ e }}</p>
        <button type="button" class="boton-borde" (click)="cargar()">Reintentar</button>
      }

      @if (plan(); as p) {
        <nav class="migas" aria-label="Ruta">
          <ol>
            @if (esPrevia) {
              <li><a routerLink="/profesor/cursos">Mis cursos</a></li>
              @if (p.borrador) {
                <li><a [routerLink]="['/profesor/cursos', p.curso.id]">{{ p.curso.titulo }}</a></li>
              } @else {
                <li><span>{{ p.curso.titulo }}</span></li>
              }
              <li><span aria-current="page">Vista previa del plan</span></li>
            } @else {
              <li><a [routerLink]="enlaces.catalogo">Explorar</a></li>
              <li><a [routerLink]="enlaces.instrumento(p.instrumento.slug)">{{ p.instrumento.nombre }}</a></li>
              <li><span aria-current="page">{{ p.curso.titulo }}</span></li>
            }
          </ol>
        </nav>

        @if (p.borrador) {
          <p class="aviso-previa" role="note">
            <strong>Vista previa.</strong> Este curso es un borrador: solo lo ves tú (y administración).
            <a [routerLink]="['/profesor/cursos', p.curso.id]">Volver al editor</a>
          </p>
        } @else if (esPrevia) {
          <p class="aviso-previa" role="note">
            <strong>Vista previa.</strong> Así ve el plan un estudiante; su avance lo ve cada uno en su cuenta.
          </p>
        }

        <header class="cabecera">
          <p class="etiqueta">Plan de estudio · {{ p.instrumento.nombre }}</p>
          <h1 class="titulo">{{ p.curso.titulo }}</h1>
          <p class="meta">
            <span class="insignia">{{ p.curso.nivel }}</span>
            <span>{{ p.unidades.length }} {{ p.unidades.length === 1 ? 'unidad' : 'unidades' }} · {{ p.totalClases }}
              {{ p.totalClases === 1 ? 'clase' : 'clases' }}</span>
          </p>
          <p class="descripcion">{{ p.curso.descripcion }}</p>
        </header>

        <div class="rejilla">
          <div class="apoyo">
            @if (avance(); as a) {
              <section class="avance superficie" aria-labelledby="titulo-avance">
                <h2 id="titulo-avance" class="avance-titulo">Tu avance</h2>
                <p class="avance-cifra"><strong>{{ a.porcentaje }} %</strong> del curso</p>
                <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="a.porcentaje"
                     aria-labelledby="titulo-avance" [attr.aria-valuetext]="a.vistas + ' de ' + p.totalClases + ' clases vistas (' + a.porcentaje + ' %)'">
                  <span class="relleno" [style.width.%]="a.porcentaje"></span>
                </div>
                <p class="texto-suave">{{ a.vistas }} de {{ p.totalClases }} clases vistas</p>
              </section>
              @if (a.continuar && bloqueadas().has(a.continuar.id)) {
                <ng-container *ngTemplateOutlet="conSuscripcion" />
              } @else if (a.continuar; as c) {
                <a class="continuar" [routerLink]="enlaces.clase(c.id)">
                  <span class="continuar-texto">
                    <span class="continuar-etiqueta">{{ a.vistas === 0 ? 'Empieza por aquí' : 'Continuar donde lo dejaste' }}</span>
                    <span class="continuar-clase">{{ c.titulo }}</span>
                  </span>
                  <span class="flecha" aria-hidden="true">→</span>
                </a>
              } @else if (a.completado) {
                <p class="completo superficie"><span class="check" aria-hidden="true">✓</span> Has visto todas las clases del curso.</p>
              }
            } @else if (primera(); as k) {
              <a class="continuar" [routerLink]="enlaces.clase(k.id)">
                <span class="continuar-texto">
                  <span class="continuar-etiqueta">Primera clase</span>
                  <span class="continuar-clase">{{ k.titulo }}</span>
                </span>
                <span class="flecha" aria-hidden="true">→</span>
              </a>
            }

            @if (p.reunion; as r) {
              <section class="reunion superficie" aria-labelledby="titulo-reunion">
                <h2 id="titulo-reunion" class="reunion-titulo">Reunión de seguimiento</h2>
                <p class="reunion-texto">Una videollamada cada semana con tu docente para resolver dudas y revisar el avance.</p>
                <!-- día, hora y zona juntos: la hora no se entiende sin su zona -->
                <dl class="reunion-datos">
                  <div>
                    <dt>Cuándo</dt>
                    <dd>
                      <span class="horario">{{ r.horario }}</span>
                      <span class="zona">hora de {{ ciudadDeZona(r.zona) }}{{ desfase(r.zona) ? ' (' + desfase(r.zona) + ')' : '' }}</span>
                      <span class="zona-id texto-suave">{{ r.zona }}</span>
                    </dd>
                  </div>
                </dl>
                <!-- solo si la hora cambia de verdad: Lima y Guayaquil son zonas distintas con la misma hora -->
                @if (miZona && r.zona !== miZona && desfase(r.zona) !== desfase(miZona)) {
                  <p class="nota-zona texto-suave">Tu dispositivo usa otra zona ({{ ciudadDeZona(miZona) }}{{ desfase(miZona) ? ', ' + desfase(miZona) : '' }}): calcula la diferencia de hora.</p>
                }
                @if (enlaceValido(r.url)) {
                  <a class="boton-principal reunion-boton" [href]="r.url" target="_blank" rel="noopener noreferrer">
                    Entrar a la reunión<span class="sr-only"> (se abre en otra pestaña, en {{ servicio(r.url) }})</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                  <p class="texto-suave servicio">En {{ servicio(r.url) }}</p>
                }
              </section>
            } @else if (p.reunionSoloSuscriptores) {
              <section class="reunion superficie cerrada" aria-labelledby="titulo-reunion">
                <h2 id="titulo-reunion" class="reunion-titulo">Reunión de seguimiento</h2>
                <p class="reunion-texto">Una videollamada cada semana con tu docente para resolver dudas y revisar el avance.</p>
                <p class="con-suscripcion"><svg class="candado" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2.5" y="7" width="11" height="8" rx="2" fill="currentColor"/></svg>Con la suscripción al plan de {{ p.instrumento.nombre.toLowerCase() }}</p>
                <!-- si también hay clases con candado, el enlace a los planes va una sola vez, en su aviso -->
                @if (!bloqueadas().size) {
                  <a class="boton-secundario" routerLink="/planes" [state]="{ publico: true }">Ver los planes</a>
                }
              </section>
            }
            @if (bloqueadas().size && !(avance()?.continuar && bloqueadas().has(avance()!.continuar!.id))) {
              <ng-container *ngTemplateOutlet="conSuscripcion" />
            }
            <ng-template #conSuscripcion>
              <section class="suscripcion superficie" aria-labelledby="titulo-suscripcion">
                <h2 id="titulo-suscripcion" class="reunion-titulo"><svg class="candado" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2.5" y="7" width="11" height="8" rx="2" fill="currentColor"/></svg>Clases con suscripción</h2>
                <p class="reunion-texto">
                  Las clases con candado son para quienes tienen la suscripción al plan de {{ p.instrumento.nombre.toLowerCase() }}.
                  Puedes abrir las demás. La suscripción todavía no está disponible en la web.
                </p>
                <a class="boton-secundario" routerLink="/planes" [state]="{ publico: true }">Ver los planes</a>
              </section>
            </ng-template>
          </div>

          <section class="unidades" aria-labelledby="titulo-unidades">
            <div class="unidades-cabeza">
              <h2 id="titulo-unidades" class="titulo-seccion">Unidades</h2>
              @if (p.unidades.length > 1) {
                <div class="todas">
                  <button type="button" class="accion-texto" (click)="abrirTodas(p, true)">Abrir todas</button>
                  <button type="button" class="accion-texto" (click)="abrirTodas(p, false)">Cerrar todas</button>
                </div>
              }
            </div>
            @for (u of p.unidades; track u.id) {
              <details class="unidad superficie" [open]="abiertas().has(u.id)" (toggle)="alternada(u.id, $event)">
                <summary>
                  <!-- las unidades migradas se llaman «Unidad 1»: sin repetir la etiqueta -->
                  @if (u.titulo !== 'Unidad ' + u.numero) {
                    <span class="unidad-num">Unidad {{ u.numero }}</span>
                  }
                  <span class="unidad-titulo">{{ u.titulo }}</span>
                  <span class="unidad-estado texto-suave">
                    @if (u.porcentaje !== undefined) {
                      {{ u.vistas }} de {{ u.clases.length }} vistas · {{ u.porcentaje }} %
                    } @else {
                      {{ u.clases.length }} {{ u.clases.length === 1 ? 'clase' : 'clases' }}
                    }
                  </span>
                  @if (u.porcentaje !== undefined) {
                    <span class="mini-barra" aria-hidden="true"><span class="relleno" [style.width.%]="u.porcentaje"></span></span>
                  }
                  <span class="chevron" aria-hidden="true"></span>
                </summary>
                <div class="unidad-cuerpo">
                  @if (u.descripcion) {
                    <p class="unidad-descripcion">{{ u.descripcion }}</p>
                  }
                  @if (u.clases.length === 0) {
                    <p class="texto-suave">Esta unidad todavía no tiene clases.</p>
                  } @else {
                    <ol class="clases">
                      @for (k of u.clases; track k.id; let i = $index) {
                        <li>
                          @if (k.bloqueada) {
                            <div class="clase bloqueada">
                              <span class="marca" aria-hidden="true"><svg class="candado" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2.5" y="7" width="11" height="8" rx="2" fill="currentColor"/></svg></span>
                              <span class="clase-titulo">{{ k.titulo }}</span>
                              <span class="clase-meta">
                                <span class="estado">Con suscripción</span>
                                @if (k.duracionMin) {
                                  <span class="texto-suave">{{ k.duracionMin }} min</span>
                                }
                              </span>
                            </div>
                          } @else {
                          <a class="clase" [routerLink]="enlaces.clase(k.id)" [class.vista]="k.vista"
                             [attr.aria-current]="k.id === siguienteId() ? 'step' : null">
                            <span class="marca" aria-hidden="true">{{ k.vista ? '✓' : i + 1 }}</span>
                            <span class="clase-titulo">{{ k.titulo }}</span>
                            <span class="clase-meta">
                              @if (k.vista !== undefined) {
                                <span class="estado">{{ k.vista ? 'Vista' : (k.id === siguienteId() ? 'Siguiente' : 'Pendiente') }}</span>
                              } @else if (k.libre) {
                                <span class="estado">Abierta</span>
                              }
                              @if (k.duracionMin) {
                                <span class="texto-suave">{{ k.duracionMin }} min</span>
                              }
                            </span>
                          </a>
                          }
                        </li>
                      }
                    </ol>
                  }
                </div>
              </details>
            }
          </section>
        </div>
      }
    </section>
  `,
  styles: `
    .plan {
      display: grid;
      gap: 32px;
      align-content: start;
      min-height: 70vh;
    }
    .esqueleto {
      display: grid;
      gap: 16px;
    }
    .bloque-gris {
      height: 120px;
      border-radius: 28px;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    .bloque-gris.alto {
      height: 240px;
    }
    .aviso {
      max-width: 640px;
      margin: 0;
      padding: 16px 18px;
      border: 2px solid currentColor;
      border-radius: 16px;
      font-weight: 600;
    }
    .boton-borde,
    .accion-texto {
      justify-self: start;
      min-height: 48px;
      padding: 0 22px;
      border: 2px solid currentColor;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .accion-texto {
      min-height: 44px;
      padding: 0 16px;
      font-size: 15px;
      border-color: color-mix(in srgb, currentColor 55%, transparent);
    }
    .boton-borde:focus-visible,
    .accion-texto:focus-visible,
    .continuar:focus-visible,
    .clase:focus-visible,
    summary:focus-visible,
    .reunion-boton:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 3px;
    }
    .aviso-previa {
      margin: 0;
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
    .cabecera {
      display: grid;
      gap: 14px;
    }
    .cabecera p {
      margin: 0;
    }
    .titulo {
      margin: 0;
      max-width: 20ch;
      font-weight: 900;
      font-size: clamp(40px, 6.5vw, 88px);
      line-height: 0.95;
      letter-spacing: -0.04em;
      color: var(--tema-letras);
      overflow-wrap: anywhere;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 14px;
      font-weight: 600;
    }
    .descripcion {
      max-width: 62ch;
      font-size: 19px;
      line-height: 1.55;
    }
    /* escritorio: unidades a la izquierda (lo principal), avance y reunión fijos a la derecha */
    .rejilla {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(300px, 380px);
      grid-template-areas: 'unidades apoyo';
      gap: 40px;
      align-items: start;
    }
    .apoyo {
      grid-area: apoyo;
      position: sticky;
      top: 112px;
      display: grid;
      gap: 16px;
    }
    .unidades {
      grid-area: unidades;
      display: grid;
      gap: 16px;
    }
    .avance,
    .reunion {
      display: grid;
      gap: 12px;
      padding: 28px;
    }
    .avance p,
    .reunion p {
      margin: 0;
    }
    .avance-titulo,
    .reunion-titulo {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
      line-height: 1.15;
    }
    .avance-cifra {
      font-size: 18px;
    }
    .avance-cifra strong {
      font-size: 48px;
      font-weight: 900;
      letter-spacing: -0.03em;
      line-height: 1;
    }
    .barra,
    .mini-barra {
      display: block;
      overflow: hidden;
      height: 12px;
      border-radius: 999px;
      background: color-mix(in srgb, currentColor 18%, transparent);
    }
    .mini-barra {
      height: 6px;
    }
    .relleno {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: var(--dc-ambar);
    }
    .continuar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      min-height: 96px;
      padding: 20px 26px;
      border-radius: 28px;
      background: var(--dc-ambar);
      color: var(--dc-tinta);
      text-decoration: none;
      transition: transform 0.2s;
    }
    @media (hover: hover) {
      .continuar:hover {
        transform: translateY(-2px);
      }
    }
    .continuar-texto {
      display: grid;
      gap: 4px;
      min-width: 0;
    }
    .continuar-etiqueta {
      font-size: 15px;
      font-weight: 700;
    }
    .continuar-clase {
      font-size: 22px;
      font-weight: 800;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .flecha {
      flex: none;
      font-size: 30px;
    }
    .completo {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0;
      padding: 20px 24px;
      font-weight: 700;
    }
    .check {
      display: grid;
      flex: none;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--dc-ambar);
      color: var(--dc-tinta);
    }
    .reunion-texto {
      line-height: 1.5;
    }
    .reunion-datos {
      display: grid;
      gap: 10px;
      margin: 4px 0;
    }
    .reunion-datos div {
      display: grid;
      gap: 2px;
    }
    .reunion-datos dd {
      display: grid;
      margin: 0;
    }
    .horario {
      font-size: 20px;
      font-weight: 700;
    }
    .zona {
      font-weight: 600;
    }
    .zona-id {
      font-size: 14px;
    }
    .reunion-datos dt {
      font-size: 14px;
      font-weight: 700;
    }
    .reunion-datos dd {
      margin: 0;
      font-size: 18px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .nota-zona,
    .servicio {
      font-size: 15px;
      line-height: 1.45;
    }
    .reunion-boton {
      justify-content: center;
    }
    .unidades-cabeza {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 24px;
      margin-bottom: 8px;
    }
    .todas {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .unidad {
      border-radius: 28px;
    }
    summary {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas:
        'num chevron'
        'titulo chevron'
        'estado chevron'
        'barra chevron';
      gap: 6px 20px;
      align-items: center;
      min-height: 44px;
      padding: 24px 28px;
      border-radius: 28px;
      cursor: pointer;
      list-style: none;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    .unidad-num {
      grid-area: num;
      font-size: 14px;
      font-weight: 700;
    }
    .unidad-titulo {
      grid-area: titulo;
      font-size: 26px;
      font-weight: 800;
      line-height: 1.15;
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
    }
    .unidad-estado {
      grid-area: estado;
      font-size: 15px;
      font-weight: 600;
    }
    .mini-barra {
      grid-area: barra;
      max-width: 320px;
      margin-top: 4px;
    }
    .chevron {
      grid-area: chevron;
      width: 14px;
      height: 14px;
      border-right: 3px solid currentColor;
      border-bottom: 3px solid currentColor;
      transform: rotate(45deg);
      transition: transform 0.2s;
    }
    details[open] .chevron {
      transform: rotate(-135deg);
    }
    @media (prefers-reduced-motion: reduce) {
      .chevron,
      .continuar {
        transition: none;
      }
    }
    .unidad-cuerpo {
      display: grid;
      gap: 16px;
      padding: 0 28px 28px;
    }
    .unidad-cuerpo p {
      margin: 0;
    }
    .unidad-descripcion {
      max-width: 62ch;
      line-height: 1.55;
      white-space: pre-line;
    }
    .clases {
      display: grid;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .clase {
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr) auto;
      align-items: center;
      gap: 14px;
      min-height: 56px;
      padding: 8px 12px;
      border-radius: 18px;
      color: inherit;
      text-decoration: none;
    }
    @media (hover: hover) {
      .clase:hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
      .clase:hover .clase-titulo {
        text-decoration: underline;
        text-underline-offset: 4px;
      }
    }
    .clase[aria-current] {
      background: color-mix(in srgb, var(--dc-ambar) 22%, transparent);
    }
    .marca {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border: 2px solid currentColor;
      border-radius: 50%;
      font-size: 15px;
      font-weight: 800;
    }
    .clase.vista .marca {
      border-color: var(--dc-ambar);
      background: var(--dc-ambar);
      color: var(--dc-tinta);
    }
    .clase-titulo {
      font-size: 18px;
      font-weight: 600;
      line-height: 1.3;
      overflow-wrap: anywhere;
    }
    .clase-meta {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      align-items: center;
      gap: 4px 12px;
      font-size: 15px;
      white-space: nowrap;
    }
    .estado {
      font-weight: 700;
    }
    /* sin acceso: no es un enlace; el candado y «Con suscripción» lo dicen en texto, no solo con color */
    .clase.bloqueada {
      color: var(--tema-superficie-suave);
    }
    .clase.bloqueada .marca {
      border-style: dashed;
    }
    .clase.bloqueada .marca .candado {
      margin: 0;
    }
    .candado {
      display: inline-block;
      width: 14px;
      height: 14px;
      flex: none;
      margin-right: 8px;
      vertical-align: -1px;
    }
    .con-suscripcion {
      font-weight: 700;
    }
    /* enlace de segundo nivel (Ver los planes): borde, 56 px de alto */
    .boton-secundario {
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
    .boton-secundario:focus-visible {
      outline: 3px solid var(--dc-ambar);
      outline-offset: 2px;
    }
    .suscripcion {
      display: grid;
      justify-items: start;
      gap: 12px;
      padding: 28px;
    }
    .suscripcion p,
    .cerrada p {
      margin: 0;
    }
    .cerrada {
      justify-items: start;
    }

    /* tableta y celular: avance, «Continuar» y reunión antes de las unidades */
    @media (max-width: 1023px) {
      .rejilla {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas: 'apoyo' 'unidades';
        gap: 32px;
      }
      .apoyo {
        position: static;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
        align-items: start;
      }
    }
    @media (max-width: 767px) {
      .avance,
      .reunion {
        padding: 22px 20px;
      }
      .continuar {
        padding: 18px 20px;
        border-radius: 22px;
      }
      summary {
        padding: 20px;
        border-radius: 22px;
      }
      .unidad {
        border-radius: 22px;
      }
      .unidad-titulo {
        font-size: 22px;
      }
      .unidad-cuerpo {
        padding: 0 12px 16px;
      }
      .clase {
        grid-template-columns: 36px minmax(0, 1fr);
        gap: 4px 12px;
        padding: 10px 8px;
      }
      .clase-meta {
        grid-column: 2;
        justify-content: flex-start;
      }
      .descripcion {
        font-size: 17px;
      }
    }
  `,
})
export class PlanCursoPagina implements OnInit {
  readonly id = input.required<string>();

  private readonly api = inject(PlanApi);
  private readonly titulo = inject(Title);
  private readonly tema = inject(TemaService);
  private readonly injector = inject(Injector);
  protected readonly enlaces = inject(ENLACES);
  protected readonly esPrevia = this.enlaces.modo === 'vista-previa';
  protected readonly ciudadDeZona = ciudadDeZona;
  protected readonly desfase = (zona: string) => desfaseDeZona(zona);
  protected readonly miZona = zonaLocal();

  protected readonly plan = signal<PlanCurso | null>(null);
  protected readonly cargando = signal(true);
  protected readonly noExiste = signal(false);
  protected readonly error = signal<string | null>(null);
  /** unidades desplegadas (la de «Continuar», o la primera, al cargar) */
  protected readonly abiertas = signal<Set<string>>(new Set());

  /** El avance solo lo trae el servidor con sesión; en la vista previa del profesor no se enseña. */
  protected readonly avance = computed(() => (this.esPrevia ? null : this.plan()?.progreso ?? null));
  protected readonly siguienteId = computed(() => this.avance()?.continuar?.id ?? null);
  /** clases que esta cuenta no puede abrir (con sesión y sin suscripción vigente) */
  protected readonly bloqueadas = computed(() => {
    const s = new Set<string>();
    for (const u of this.plan()?.unidades ?? []) for (const k of u.clases) if (k.bloqueada) s.add(k.id);
    return s;
  });
  protected readonly primera = computed(() => {
    for (const u of this.plan()?.unidades ?? []) if (u.clases.length) return u.clases[0];
    return null;
  });

  ngOnInit(): void {
    // carga al entrar y cada vez que cambia el curso de la ruta
    effect(
      () => {
        this.id();
        untracked(() => void this.cargar());
      },
      { injector: this.injector },
    );
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    this.noExiste.set(false);
    try {
      const p = await firstValueFrom(this.api.plan(this.id()));
      this.plan.set(p);
      if (!p) {
        this.noExiste.set(true);
        this.titulo.setTitle('Curso no encontrado · Da Capo');
        return;
      }
      this.titulo.setTitle(`${p.curso.titulo} · Plan de estudio · Da Capo`);
      if (esInstrumento(p.instrumento.slug)) this.tema.elegir(p.instrumento.slug);
      this.abiertas.set(new Set([this.unidadInicial(p)].filter((x): x is string => !!x)));
    } catch (e) {
      this.plan.set(null);
      this.error.set(`No se ha podido cargar el plan. ${leerProblema(e).mensaje}`);
    } finally {
      this.cargando.set(false);
    }
  }

  /** La unidad de la clase por la que seguir; si no hay (sin sesión o todo visto), la primera. */
  private unidadInicial(p: PlanCurso): string | undefined {
    const siguiente = this.esPrevia ? null : p.progreso?.continuar?.id;
    const conSiguiente = siguiente ? p.unidades.find((u) => u.clases.some((k) => k.id === siguiente)) : undefined;
    return (conSiguiente ?? p.unidades[0])?.id;
  }

  protected alternada(id: string, ev: Event): void {
    const abierta = (ev.target as HTMLDetailsElement).open;
    if (abierta === this.abiertas().has(id)) return;
    this.abiertas.update((s) => {
      const n = new Set(s);
      if (abierta) n.add(id);
      else n.delete(id);
      return n;
    });
  }

  protected abrirTodas(p: PlanCurso, abrir: boolean): void {
    this.abiertas.set(new Set(abrir ? p.unidades.map((u: PlanUnidad) => u.id) : []));
  }

  protected enlaceValido(url: string): boolean {
    return esEnlaceReunion(url);
  }

  protected servicio(url: string): string {
    return new URL(url).hostname.endsWith('zoom.us') ? 'Zoom' : 'Google Meet';
  }
}
