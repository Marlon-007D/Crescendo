import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError, timeout } from 'rxjs';
import { API_URL } from './api';

/** Una clase dentro del plan: solo su título (público, como en el catálogo) y, con sesión, si está vista. */
export interface PlanClase {
  id: string;
  titulo: string;
  duracionMin?: number;
  /** la primera clase del curso, que se ve sin cuenta */
  libre: boolean;
  /** solo con sesión */
  vista?: boolean;
  /** con sesión y sin acceso: pide una suscripción vigente (el título se ve, la clase no se abre) */
  bloqueada?: true;
}

export interface PlanUnidad {
  id: string;
  numero: number;
  titulo: string;
  descripcion?: string;
  clases: PlanClase[];
  /** solo con sesión */
  vistas?: number;
  porcentaje?: number;
}

export interface PlanCurso {
  curso: { id: string; titulo: string; nivel: string; descripcion: string };
  instrumento: { slug: string; nombre: string; resumen: string };
  /** solo en la vista previa de un borrador (su profesor o un ADMIN) */
  borrador?: true;
  totalClases: number;
  unidades: PlanUnidad[];
  /** solo con sesión en un curso publicado; "continuar" es null si las vio todas */
  progreso?: { vistas: number; porcentaje: number; completado: boolean; continuar: { id: string; titulo: string } | null };
  /** solo para quien tiene una suscripción vigente (o es su docente o administración) */
  reunion?: { url: string; horario: string; zona: string };
  /** con sesión: el curso tiene reunión pero hace falta la suscripción para verla (sin enlace ni horario) */
  reunionSoloSuscriptores?: true;
}

/** GET /api/cursos/{id}/plan (con o sin sesión: el token lo pone el interceptor si lo hay). */
@Injectable({ providedIn: 'root' })
export class PlanApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  /** null si el curso no existe (o es un borrador ajeno): la pantalla lo muestra como "no existe". */
  plan(cursoId: string): Observable<PlanCurso | null> {
    return this.http.get<PlanCurso>(`${this.api}/api/cursos/${encodeURIComponent(cursoId)}/plan`).pipe(
      timeout(8_000),
      catchError((e: unknown) => (e instanceof HttpErrorResponse && (e.status === 404 || e.status === 400) ? of(null) : throwError(() => e))),
    );
  }
}
