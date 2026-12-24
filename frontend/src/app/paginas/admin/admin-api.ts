import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { lastValueFrom, timeout } from 'rxjs';
import { API_URL } from '../../datos/api';
import { Rol } from '../../sesion/sesion';

/** Una fila de GET /api/admin/usuarios (nunca trae claves ni hashes). */
export interface CuentaAdmin {
  id: string;
  correo: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  tieneClave: boolean;
  conGoogle: boolean;
  creadoEn: string;
}

/** pagina empieza en 0; totalPaginas es al menos 1 */
export interface PaginaCuentas {
  usuarios: CuentaAdmin[];
  pagina: number;
  tamano: number;
  totalElementos: number;
  totalPaginas: number;
}

export type EstadoCuenta = 'activa' | 'desactivada';

export interface FiltroCuentas {
  q: string;
  rol: Rol | '';
  estado: EstadoCuenta | '';
  /** desde 0 */
  pagina: number;
}

/** Semana de lunes a domingo (UTC); desde = AAAA-MM-DD */
export interface Semana {
  desde: string;
  cantidad: number;
}

/** GET /api/admin/resumen: solo totales, ningún dato personal. Aún no hay pasarela ni ingresos: no vienen. */
export interface ResumenAdmin {
  cuentas: {
    total: number;
    activas: number;
    desactivadas: number;
    estudiantes: number;
    profesores: number;
    admins: number;
    altas7Dias: number;
    altas30Dias: number;
  };
  accesos: { soloContrasena: number; soloGoogle: number; ambos: number };
  /** las últimas 12 semanas, de la más antigua a la actual */
  altasPorSemana: Semana[];
  actividad: { cuentasConUso7Dias: number; cuentasConUso30Dias: number; sesionesPorSemana: Semana[] };
  /** vigentes ahora (activas y dentro de sus fechas), en total y por origen */
  suscripciones: { vigentes: number; manuales: number; pasarela: number };
}

export type EstadoSuscripcionAdmin = 'vigente' | 'programada' | 'vencida' | 'cancelada' | 'pendiente';

/** Un plan en el panel (con si está activo para nuevas suscripciones). */
export interface PlanAdmin {
  id: string;
  instrumento: string;
  nombre: string;
  meses: number;
  activo?: boolean;
  periodicidad?: string;
  /** en centavos; 0 = precio sin definir */
  precioCentavos?: number;
  moneda?: string;
  /** en centavos; 0 = sin inscripción */
  inscripcionCentavos?: number;
  /** solo informativo; falta si no está definido */
  descuentoPorcentaje?: number;
}

/** Lo que se cambia de un plan desde /admin/planes (montos en centavos). */
export interface EdicionPlan {
  precioCentavos: number;
  inscripcionCentavos: number;
  descuentoPorcentaje: number | null;
  activo: boolean;
}

/** Una fila de GET /api/admin/suscripciones (ningún dato de pago). */
export interface SuscripcionAdmin {
  id: string;
  cuenta: { id: string; nombre: string; correo: string };
  plan: { id: string; nombre: string; instrumento: string };
  estado: EstadoSuscripcionAdmin;
  inicio: string;
  fin: string;
  origen: 'MANUAL' | 'PASARELA';
  referenciaExterna?: string;
  creadaEn: string;
  creadaPor?: { id?: string; nombre: string };
  canceladaEn?: string;
  canceladaPor?: { id?: string; nombre: string };
  cancelable: boolean;
}

export interface PaginaSuscripciones {
  suscripciones: SuscripcionAdmin[];
  pagina: number;
  tamano: number;
  totalElementos: number;
  totalPaginas: number;
}

export interface FiltroSuscripciones {
  estado: EstadoSuscripcionAdmin | '';
  plan: string;
  /** desde 0 */
  pagina: number;
}

export const NOMBRES_ROL: Record<Rol, string> = { ESTUDIANTE: 'Estudiante', PROFESOR: 'Docente', ADMIN: 'Administración' };
/** Cuentas por página del listado (la API admite de 1 a 100). */
export const TAMANO_PAGINA = 10;
const ESPERA_MS = 8_000;

/** /api/admin/* (el interceptor añade el token; la API comprueba en la base que la cuenta sigue siendo ADMIN). */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  listar(filtro: FiltroCuentas): Promise<PaginaCuentas> {
    let params = new HttpParams().set('pagina', filtro.pagina).set('tamano', TAMANO_PAGINA);
    if (filtro.q.trim()) params = params.set('q', filtro.q.trim());
    if (filtro.rol) params = params.set('rol', filtro.rol);
    if (filtro.estado) params = params.set('estado', filtro.estado);
    return this.pedir(this.http.get<PaginaCuentas>(`${this.api}/api/admin/usuarios`, { params }));
  }

  crear(datos: { nombre: string; correo: string; rol: 'PROFESOR' | 'ADMIN'; clave: string }): Promise<unknown> {
    return this.pedir(this.http.post(`${this.api}/api/admin/usuarios`, datos));
  }

  cambiarRol(id: string, rol: Rol): Promise<CuentaAdmin> {
    return this.pedir(this.http.patch<CuentaAdmin>(`${this.api}/api/admin/usuarios/${encodeURIComponent(id)}/rol`, { rol }));
  }

  cambiarEstado(id: string, activo: boolean): Promise<CuentaAdmin> {
    return this.pedir(this.http.patch<CuentaAdmin>(`${this.api}/api/admin/usuarios/${encodeURIComponent(id)}/estado`, { activo }));
  }

  // --- suscripciones (10 por página, fijo en la API) ----------------------------------------------

  planes(): Promise<{ planes: PlanAdmin[] }> {
    return this.pedir(this.http.get<{ planes: PlanAdmin[] }>(`${this.api}/api/admin/planes`));
  }

  editarPlan(id: string, datos: EdicionPlan): Promise<PlanAdmin> {
    return this.pedir(this.http.patch<PlanAdmin>(`${this.api}/api/admin/planes/${encodeURIComponent(id)}`, datos));
  }

  suscripciones(filtro: FiltroSuscripciones): Promise<PaginaSuscripciones> {
    let params = new HttpParams().set('pagina', filtro.pagina);
    if (filtro.estado) params = params.set('estado', filtro.estado);
    if (filtro.plan) params = params.set('plan', filtro.plan);
    return this.pedir(this.http.get<PaginaSuscripciones>(`${this.api}/api/admin/suscripciones`, { params }));
  }

  activarSuscripcion(correo: string, plan: string): Promise<SuscripcionAdmin> {
    return this.pedir(this.http.post<SuscripcionAdmin>(`${this.api}/api/admin/suscripciones`, { correo, plan }));
  }

  cancelarSuscripcion(id: string): Promise<SuscripcionAdmin> {
    return this.pedir(this.http.post<SuscripcionAdmin>(`${this.api}/api/admin/suscripciones/${encodeURIComponent(id)}/cancelar`, {}));
  }

  private pedir<T>(o: import('rxjs').Observable<T>): Promise<T> {
    return lastValueFrom(o.pipe(timeout(ESPERA_MS)));
  }

  resumen(): Promise<ResumenAdmin> {
    return lastValueFrom(this.http.get<ResumenAdmin>(`${this.api}/api/admin/resumen`).pipe(timeout(ESPERA_MS)));
  }
}
