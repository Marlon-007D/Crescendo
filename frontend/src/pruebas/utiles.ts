import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, EnvironmentProviders, Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { API_URL } from '../app/datos/api';
import { CatalogoHttpRepositorio } from '../app/datos/catalogo-http.repositorio';
import { CatalogoRepositorio } from '../app/datos/catalogo.repositorio';
import { autenticacion } from '../app/sesion/autenticacion';
import { Rol, Sesion, Usuario } from '../app/sesion/sesion';
import { compartido } from './navegador';

/** Ningún servidor responde aquí: HttpTestingController contesta en su lugar. */
export const API = 'https://api.prueba';

@Component({ template: '' })
export class PaginaVacia {}

/** Lo mismo que app.config.ts, con el HTTP de pruebas y las rutas que pida la prueba. */
export function preparar(opciones: { rutas?: Routes; proveedores?: (Provider | EnvironmentProviders)[] } = {}): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(opciones.rutas ?? [{ path: '**', component: PaginaVacia }], withComponentInputBinding()),
      provideHttpClient(withInterceptors([autenticacion])),
      provideHttpClientTesting(),
      { provide: API_URL, useValue: API },
      { provide: CatalogoRepositorio, useClass: CatalogoHttpRepositorio },
      ...(opciones.proveedores ?? []),
    ],
  });
}

// el reloj de verdad, aunque la prueba use uno simulado
const relojReal = globalThis.setTimeout.bind(globalThis);
const vuelta = () => new Promise<void>((r) => relojReal(r, 0));

/** Deja que terminen las promesas pendientes y que Angular pinte (sin esperar a las peticiones abiertas). */
export async function asentar(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await vuelta();
    TestBed.tick();
  }
}

// --- peticiones ----------------------------------------------------------------------------------

/** Las que ya ha recogido la prueba: entorno.ts cierra al terminar las que se queden sin respuesta. */
const recogidas = compartido('recogidas', () => [] as TestRequest[]);

/** Espera a que salga esa petición (y solo una) y la devuelve para contestarla. `ruta` puede llevar ?parámetros. */
export async function peticion(metodo: string, ruta: string): Promise<TestRequest> {
  const http = TestBed.inject(HttpTestingController);
  const conParametros = ruta.includes('?');
  for (let i = 0; i < 30; i++) {
    const r = http.match((p) => p.method === metodo && (conParametros ? p.urlWithParams : p.url) === API + ruta);
    if (r.length > 1) throw new Error(`${metodo} ${ruta} se ha pedido ${r.length} veces a la vez`);
    if (r.length === 1) {
      recogidas.push(r[0]);
      return r[0];
    }
    await vuelta();
    TestBed.tick();
  }
  const otras = http.match(() => true).map((p) => `${p.request.method} ${p.request.urlWithParams}`);
  throw new Error(`No ha salido ${metodo} ${ruta}. Abiertas: ${otras.join(', ') || 'ninguna'}`);
}

/** Comprueba que no queda ninguna petición sin contestar (ni ha salido una que no tocaba). */
export async function sinPeticiones(): Promise<void> {
  await asentar();
  TestBed.inject(HttpTestingController).verify();
}

export async function responder(metodo: string, ruta: string, cuerpo: unknown): Promise<TestRequest> {
  const p = await peticion(metodo, ruta);
  p.flush(cuerpo as object | null);
  await asentar();
  return p;
}

/** Error con el formato de la API (problem+json). */
export async function fallar(
  metodo: string, ruta: string, estado: number, cuerpo: object = {}, cabeceras: Record<string, string> = {},
): Promise<TestRequest> {
  const p = await peticion(metodo, ruta);
  if (estado === 0) p.error(new ProgressEvent('error'));
  else p.flush(cuerpo, { status: estado, statusText: 'Error', headers: cabeceras });
  await asentar();
  return p;
}

// --- sesión --------------------------------------------------------------------------------------

export function usuario(rol: Rol, cambios: Partial<Usuario> = {}): Usuario {
  return { id: `id-${rol}`, correo: `${rol.toLowerCase()}@ejemplo.test`, nombre: 'Persona de prueba', rol, tieneClave: true, ...cambios };
}

export function respuestaSesion(rol: Rol, token = 'token-1', minutos = 15, cambios: Partial<Usuario> = {}): object {
  return { token, tipo: 'Bearer', expiraEn: new Date(Date.now() + minutos * 60_000).toISOString(), usuario: usuario(rol, cambios) };
}

/** Abre sesión como lo hace la aplicación: ingresando contra la API. */
export async function conSesionDe(rol: Rol, cambios: Partial<Usuario> = {}): Promise<Sesion> {
  const sesion = TestBed.inject(Sesion);
  const dentro = sesion.ingresar({ correo: `${rol.toLowerCase()}@ejemplo.test`, clave: 'x' });
  (await peticion('POST', '/api/auth/ingresar')).flush(respuestaSesion(rol, 'token-1', 15, cambios));
  await dentro;
  return sesion;
}

// --- pantalla ------------------------------------------------------------------------------------

export async function montar<T>(componente: Type<T>, entradas: Record<string, unknown> = {}): Promise<ComponentFixture<T>> {
  const f = TestBed.createComponent(componente);
  for (const [k, v] of Object.entries(entradas)) f.componentRef.setInput(k, v);
  await asentar();
  return f;
}

/** Abre una dirección con las rutas de preparar(), como si se escribiera en el navegador. */
export async function abrir(direccion: string): Promise<ComponentFixture<unknown>> {
  const h = await RouterTestingHarness.create();
  TestBed.inject(Router).setUpLocationChangeListener(); // Atrás y Adelante
  await h.navigateByUrl(direccion);
  await asentar();
  return h.fixture;
}

type Raiz = ComponentFixture<unknown> | ParentNode;
const nodo = (r: Raiz): ParentNode => (r instanceof ComponentFixture ? (r.nativeElement as HTMLElement) : r);

/** El texto como se lee: sin saltos ni espacios repetidos. */
export function texto(el: Element | ComponentFixture<unknown> | null | undefined): string {
  const e = el instanceof ComponentFixture ? (el.nativeElement as Element) : el;
  return (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** El elemento, o un error claro si no está. */
export function uno<E extends HTMLElement = HTMLElement>(r: Raiz, selector: string): E {
  const e = nodo(r).querySelector<E>(selector);
  if (!e) throw new Error(`No está ${selector}`);
  return e;
}

export function todos<E extends HTMLElement = HTMLElement>(r: Raiz, selector: string): E[] {
  return [...nodo(r).querySelectorAll<E>(selector)];
}

/** Botón o enlace por el principio de su texto o de su aria-label. */
export function boton<E extends HTMLElement = HTMLElement>(r: Raiz, nombre: string): E {
  const lista = todos<E>(r, 'button, a, summary');
  const nombreDe = (b: Element) => b.getAttribute('aria-label') ?? texto(b);
  const b = lista.find((x) => nombreDe(x) === nombre) ?? lista.find((x) => nombreDe(x).startsWith(nombre));
  if (!b) throw new Error(`No está el botón «${nombre}». Hay: ${lista.map(nombreDe).join(' | ')}`);
  return b;
}

export const hayBoton = (r: Raiz, nombre: string): boolean =>
  todos(r, 'button, a, summary').some((b) => (b.getAttribute('aria-label') ?? texto(b)).startsWith(nombre));

export async function pulsar(el: HTMLElement): Promise<void> {
  el.click();
  await asentar();
}

export async function escribir(campo: HTMLElement, valor: string): Promise<void> {
  (campo as HTMLInputElement).value = valor;
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  await asentar();
}

export async function elegir(campo: HTMLElement, valor: string): Promise<void> {
  const s = campo as HTMLSelectElement;
  s.value = valor;
  if (s.value !== valor) throw new Error(`La lista no tiene la opción «${valor}»`);
  s.dispatchEvent(new Event('input', { bubbles: true }));
  s.dispatchEvent(new Event('change', { bubbles: true }));
  await asentar();
}

export async function salirDe(campo: HTMLElement): Promise<void> {
  campo.dispatchEvent(new FocusEvent('blur'));
  await asentar();
}

export async function tecla(el: EventTarget, key: string, extra: KeyboardEventInit = {}): Promise<KeyboardEvent> {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
  el.dispatchEvent(ev);
  await asentar();
  return ev;
}

/** El error que un lector de pantalla leería con el campo: null si no está marcado como inválido. */
export function errorDe(campo: HTMLElement): string | null {
  if (campo.getAttribute('aria-invalid') !== 'true') return null;
  const ids = (campo.getAttribute('aria-describedby') ?? '').split(' ');
  const el = ids.map((i) => document.getElementById(i)).find((e) => e?.matches('.error, .error-campo'));
  if (!el) throw new Error('El campo está marcado como inválido, pero su aria-describedby no lleva a ningún error');
  return texto(el).replace(/^!\s*/, '');
}

/** El aviso (role="alert") visible, sin su signo; null si no hay. */
export function aviso(r: Raiz): string | null {
  const a = todos(r, '[role="alert"]').find((e) => !e.hidden);
  return a ? texto(a).replace(/^!\s*/, '') : null;
}

/** Los textos de todos los que cumplen el selector. */
export const textos = (r: Raiz, selector: string): string[] => todos(r, selector).map((e) => texto(e));

/** El diálogo modal abierto, o null. */
export const dialogo = (r: Raiz): HTMLDialogElement | null => nodo(r).querySelector<HTMLDialogElement>('dialog[open]');

export const url = (): string => TestBed.inject(Router).url;
