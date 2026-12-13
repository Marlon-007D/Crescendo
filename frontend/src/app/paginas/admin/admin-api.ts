import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { lastValueFrom, timeout } from 'rxjs';
import { API_URL } from '../../datos/api';
import { Rol } from '../../sesion/sesion';
import type { CursoFila } from '../profesor/profesor-api';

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

export interface PaginaCuentas {
  usuarios: CuentaAdmin[];
  pagina: number;
  tamano: number;
  total: number;
  paginas: number;
}

/** GET /api/admin/resumen: solo totales, ningún dato personal. */
export interface ResumenAdmin {
  usuarios: { estudiantes: number; profesores: number; admins: number; desactivadas: number };
  cursosPublicados: number;
  cursosBorrador: number;
  clases: number;
  clasesVistas7Dias: number;
  clasesVistas30Dias: number;
  /** las últimas 8 semanas (lunes a domingo, UTC), de la más antigua a la actual */
  registrosPorSemana: { desde: string; registros: number }[];
}

export const NOMBRES_ROL: Record<Rol, string> = { ESTUDIANTE: 'Estudiante', PROFESOR: 'Docente', ADMIN: 'Administración' };
export const TAMANO_PAGINA = 20;
const ESPERA_MS = 8_000;

/** /api/admin/* (el interceptor añade el token; la API comprueba en la base que la cuenta sigue siendo ADMIN). */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  listar(filtro: { q: string; rol: Rol | ''; pagina: number }): Promise<PaginaCuentas> {
    let params = new HttpParams().set('pagina', filtro.pagina).set('tamano', TAMANO_PAGINA);
    if (filtro.q.trim()) params = params.set('q', filtro.q.trim());
    if (filtro.rol) params = params.set('rol', filtro.rol);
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

  /** Todos los cursos, de cualquier profesor y estado. */
  cursos(): Promise<CursoFila[]> {
    return lastValueFrom(this.http.get<CursoFila[]>(`${this.api}/api/admin/cursos`).pipe(timeout(ESPERA_MS)));
  }

  /** Despublicar cualquier curso (el mismo endpoint del área de profesor; un ADMIN puede con todos). */
  despublicar(id: string): Promise<unknown> {
    return lastValueFrom(
      this.http.patch(`${this.api}/api/profesor/cursos/${encodeURIComponent(id)}/estado`, { estado: 'BORRADOR' }).pipe(timeout(ESPERA_MS)),
    );
  }
}
