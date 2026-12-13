import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { lastValueFrom, timeout } from 'rxjs';
import { API_URL } from '../datos/api';

export type Rol = 'ESTUDIANTE' | 'PROFESOR' | 'ADMIN';

export interface Usuario {
  id: string;
  correo: string;
  nombre: string;
  rol: Rol;
  /** false en las cuentas creadas con Google: no tienen contraseña */
  tieneClave: boolean;
}

/** Respuesta de /api/auth/registro, /ingresar y /renovar. El token de renovación va aparte, en la cookie. */
interface SesionApi {
  token: string;
  tipo: 'Bearer';
  expiraEn: string;
  usuario: Usuario;
}

/** comprobando: al cargar, mientras se intenta recuperar la sesión en silencio. */
export type EstadoSesion = 'comprobando' | 'con-sesion' | 'sin-sesion';

type Resultado = 'ok' | 'sin-sesion' | 'error';

/**
 * Pista de que este navegador abrió sesión: solo un "1", nunca un token. Sirve para no llamar a
 * /api/auth/renovar si nadie ha ingresado (la portada sigue sin pedir nada a la API) y para que las
 * otras pestañas se enteren de que se entró o se salió (evento "storage").
 */
const PISTA = 'dacapo.sesion';
/** Nombre del candado de Web Locks: una sola renovación a la vez entre todas las pestañas. */
const CANDADO = 'dacapo-renovacion';
/** Se renueva antes de usar un token al que le quede menos que esto. */
const MARGEN_MS = 30_000;
const ESPERA_MS = 8_000;

/**
 * La sesión: el token de acceso vive solo aquí, en memoria (ni localStorage ni sessionStorage).
 * El de renovación es una cookie HttpOnly que maneja el navegador.
 *
 * Renovación de una en una: el backend trata un token de renovación reutilizado como robado y cierra la
 * sesión. Por eso cada pestaña comparte una única promesa de renovación en curso y, entre pestañas, la
 * renovación va dentro de un candado de Web Locks: la segunda pestaña espera y renueva con la cookie
 * nueva que dejó la primera.
 */
@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);
  private readonly router = inject(Router);

  private readonly _estado = signal<EstadoSesion>(hayPista() ? 'comprobando' : 'sin-sesion');
  private readonly _usuario = signal<Usuario | null>(null);
  readonly estado = this._estado.asReadonly();
  readonly usuario = this._usuario.asReadonly();

  private token: string | null = null;
  private expira = 0;
  private renovando: Promise<Resultado> | null = null;
  private comprobacion: Promise<unknown> = Promise.resolve();
  /** Sube al cerrar la sesión: una respuesta que llegue después de salir se descarta. */
  private generacion = 0;

  constructor() {
    addEventListener('storage', (e) => this.alCambiarEnOtraPestana(e));
  }

  /** Al cargar la página: si hay pista, renueva en silencio. No bloquea el arranque. */
  recuperar(): void {
    if (this._estado() !== 'comprobando') return;
    this.comprobacion = this.renovar();
  }

  /** Se resuelve cuando ya se sabe si hay sesión (para las guardas de ruta). */
  async comprobada(): Promise<void> {
    await this.comprobacion;
  }

  async registrar(datos: { nombre: string; correo: string; clave: string }): Promise<void> {
    this.abrir(await this.enviar<SesionApi>('/api/auth/registro', datos));
  }

  async ingresar(datos: { correo: string; clave: string }): Promise<void> {
    this.abrir(await this.enviar<SesionApi>('/api/auth/ingresar', datos));
  }

  /**
   * Tras volver de Google, el backend ya puso la cookie de renovación: se renueva para abrir la sesión.
   * Mientras, el estado es "comprobando" (la barra no parpadea). true si hay sesión.
   */
  async entrarTrasGoogle(): Promise<boolean> {
    await this.comprobacion; // si al cargar ya se renovó con esa cookie, no hace falta otra vez
    if (this._estado() !== 'con-sesion') {
      this._estado.set('comprobando');
      this.comprobacion = this.renovar();
      if ((await this.comprobacion) !== 'ok' && this._estado() === 'comprobando') this._estado.set('sin-sesion');
    }
    return this._estado() === 'con-sesion';
  }

  /**
   * Cambia la contraseña. El backend cierra todas las sesiones de la cuenta y devuelve una nueva (con su
   * cookie): va dentro del candado, para que ninguna pestaña renueve a la vez con la cookie anterior.
   * El token se pide antes de entrar en el candado (renovar también lo usa) y viaja aquí mismo: el
   * interceptor no toca esta petición.
   */
  async cambiarClave(datos: { claveActual: string; claveNueva: string }): Promise<void> {
    const token = await this.tokenParaPeticion();
    if (!token) throw new HttpErrorResponse({ status: 401 });
    const r = await this.conCandado(() =>
      lastValueFrom(
        this.http
          .post<SesionApi>(`${this.api}/api/auth/cambiar-clave`, datos, {
            withCredentials: true,
            headers: { Authorization: `Bearer ${token}` },
          })
          .pipe(timeout(ESPERA_MS)),
      ),
    );
    this.abrir(r);
  }

  /** Avisa al backend (revoca la sesión y borra la cookie) y limpia el estado aunque el aviso falle. */
  async salir(): Promise<void> {
    try {
      await this.conCandado(() => this.enviar('/api/auth/salir', null));
    } catch {
      // sin conexión: la cookie no se puede borrar desde aquí, pero la sesión se cierra en este navegador
    } finally {
      this.limpiar();
    }
  }

  /** Los datos de la cuenta desde el backend (GET /api/auth/yo, con el token del interceptor). */
  async refrescarUsuario(): Promise<void> {
    const u = await lastValueFrom(this.http.get<Usuario>(`${this.api}/api/auth/yo`).pipe(timeout(ESPERA_MS)));
    if (this._estado() === 'con-sesion') this._usuario.set(u);
  }

  /** Para el interceptor: el token, renovado antes si está a punto de caducar; null sin sesión. */
  async tokenParaPeticion(): Promise<string | null> {
    await this.comprobacion;
    if (!this.token) return null;
    if (this.expira - Date.now() > MARGEN_MS) return this.token;
    await this.renovar();
    return this.token;
  }

  /**
   * La API rechazó `rechazado` con 401: una renovación (compartida con las demás peticiones) y el token
   * nuevo. Si el backend dice que ya no hay sesión, se cierra y se lleva a /ingresar.
   */
  async tokenTrasRechazo(rechazado: string): Promise<string | null> {
    if (this.token && this.token !== rechazado) return this.token; // otra petición ya lo renovó
    const r = await this.renovar();
    if (r === 'ok') return this.token;
    if (r === 'sin-sesion') this.cerrarYPedirIngreso();
    return null;
  }

  /** La sesión ya no vale: se limpia y se lleva a /ingresar, que devuelve aquí tras ingresar. */
  cerrarYPedirIngreso(): void {
    const volver = this.router.url;
    this.limpiar();
    if (!volver.startsWith('/ingresar')) {
      void this.router.navigate(['/ingresar'], { queryParams: { volver, motivo: 'caducada' } });
    }
  }

  /** ¿La pantalla actual exige sesión? (data.protegida en app.routes.ts) */
  enRutaProtegida(): boolean {
    let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (r) {
      if (r.data['protegida']) return true;
      r = r.firstChild;
    }
    return false;
  }

  // --- interno ------------------------------------------------------------------------------

  private renovar(): Promise<Resultado> {
    this.renovando ??= this.conCandado(() => this.pedirRenovacion()).finally(() => (this.renovando = null));
    return this.renovando;
  }

  private async pedirRenovacion(): Promise<Resultado> {
    const generacion = this.generacion;
    try {
      const r = await this.enviar<SesionApi>('/api/auth/renovar', null);
      if (generacion !== this.generacion) return 'sin-sesion';
      this.abrir(r);
      return 'ok';
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) {
        if (generacion === this.generacion) this.limpiar();
        return 'sin-sesion';
      }
      // sin conexión o fallo del servidor: la pista se queda para intentarlo en la próxima carga
      if (this._estado() === 'comprobando') this._estado.set('sin-sesion');
      return 'error';
    }
  }

  /** Dentro del candado de Web Locks si el navegador lo tiene; si no, tal cual (solo la promesa compartida). */
  private conCandado<T>(tarea: () => Promise<T>): Promise<T> {
    const candados = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    // request() devuelve lo que devuelva la tarea (aquí, una promesa: la espera)
    return candados ? (candados.request(CANDADO, tarea) as Promise<T>) : tarea();
  }

  private enviar<T>(ruta: string, cuerpo: unknown): Promise<T> {
    return lastValueFrom(
      this.http.post<T>(`${this.api}${ruta}`, cuerpo, { withCredentials: true }).pipe(timeout(ESPERA_MS)),
    );
  }

  private abrir(r: SesionApi): void {
    this.token = r.token;
    this.expira = Date.parse(r.expiraEn);
    this._usuario.set(r.usuario);
    this._estado.set('con-sesion');
    ponerPista(true);
  }

  private limpiar(): void {
    this.generacion++;
    this.token = null;
    this.expira = 0;
    this._usuario.set(null);
    this._estado.set('sin-sesion');
    ponerPista(false);
  }

  /** Otra pestaña entró o salió. */
  private alCambiarEnOtraPestana(e: StorageEvent): void {
    if (e.key !== PISTA && e.key !== null) return;
    if (!hayPista() && this._estado() === 'con-sesion') {
      if (this.enRutaProtegida()) this.cerrarYPedirIngreso();
      else this.limpiar();
    } else if (hayPista() && this._estado() === 'sin-sesion') {
      this._estado.set('comprobando');
      this.recuperar();
    }
  }
}

function hayPista(): boolean {
  try {
    return localStorage.getItem(PISTA) === '1';
  } catch {
    return false;
  }
}

function ponerPista(si: boolean): void {
  try {
    if (si) localStorage.setItem(PISTA, '1');
    else localStorage.removeItem(PISTA);
  } catch {
    // almacenamiento bloqueado: la sesión dura lo que la pestaña
  }
}

/** Los módulos de la aplicación: uno por rol, cada uno con su propio marco (menú lateral). */
export type Modulo = 'estudiante' | 'profesor' | 'admin';

export const MODULO_DE: Record<Rol, Modulo> = { ESTUDIANTE: 'estudiante', PROFESOR: 'profesor', ADMIN: 'admin' };

/** Qué roles entran en cada módulo (un ADMIN también puede ver el de profesor). */
export const ROLES_DE: Record<Modulo, readonly Rol[]> = {
  estudiante: ['ESTUDIANTE'],
  profesor: ['PROFESOR', 'ADMIN'],
  admin: ['ADMIN'],
};

/** La pantalla de inicio de cada rol (y el texto de su enlace desde el sitio público). */
export const INICIO_DE: Record<Rol, { ruta: string; texto: string }> = {
  ESTUDIANTE: { ruta: '/estudiante', texto: 'Mi aprendizaje' },
  PROFESOR: { ruta: '/profesor', texto: 'Área de profesor' },
  ADMIN: { ruta: '/admin', texto: 'Administración' },
};

/** El módulo al que pertenece una ruta (también las antiguas que redirigen a él); null si es pública. */
function moduloDeRuta(ruta: string): Modulo | null {
  if (/^\/(estudiante|mi-aprendizaje)(?:[/?#]|$)/.test(ruta)) return 'estudiante';
  if (/^\/profesor(?:[/?#]|$)/.test(ruta)) return 'profesor';
  if (/^\/admin(?:[/?#]|$)/.test(ruta)) return 'admin';
  return null;
}

/**
 * Destino tras ingresar: la ruta de ?volver si es interna ("/algo", nunca "//otro-sitio" ni las de cuenta) y
 * no es del módulo de otro rol (p. ej. un volver que dejó otra cuenta); si no, la pantalla de inicio del rol.
 */
export function destinoSeguro(volver: unknown, rol: Rol | null | undefined): string {
  const inicio = INICIO_DE[rol ?? 'ESTUDIANTE'].ruta;
  if (typeof volver !== 'string' || !/^\/(?![/\\])/.test(volver)) return inicio;
  if (/^\/(ingresar|registro)(?:[/?#]|$)/.test(volver)) return inicio;
  const modulo = moduloDeRuta(volver);
  if (rol && modulo && !ROLES_DE[modulo].includes(rol)) return inicio;
  return volver;
}
