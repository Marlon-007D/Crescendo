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

/** GET /api/admin/resumen: solo totales, ningún dato personal. Aún no hay ingresos: no vienen. */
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

  private pedir<T>(o: import('rxjs').Observable<T>): Promise<T> {
    return lastValueFrom(o.pipe(timeout(ESPERA_MS)));
  }

  resumen(): Promise<ResumenAdmin> {
    return lastValueFrom(this.http.get<ResumenAdmin>(`${this.api}/api/admin/resumen`).pipe(timeout(ESPERA_MS)));
  }
}
