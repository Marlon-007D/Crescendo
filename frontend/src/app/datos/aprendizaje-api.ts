import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { lastValueFrom, timeout } from 'rxjs';
import { API_URL } from './api';

const ESPERA_MS = 8_000;

export interface InstrumentoRef {
  slug: string;
  nombre: string;
}

export interface CursoIniciado {
  id: string;
  titulo: string;
  nivel: string;
  instrumento: InstrumentoRef;
  totalClases: number;
  vistas: number;
  porcentaje: number;
  completado: boolean;
  ultimaVista: { id: string; titulo: string; vistaEn: string };
  /** la primera clase que aún no ha visto; null si las vio todas */
  proxima: { id: string; titulo: string } | null;
}

export interface MiAprendizajeDatos {
  continuar: { claseId: string; titulo: string; cursoId: string; cursoTitulo: string; instrumento: InstrumentoRef } | null;
  cursos: CursoIniciado[];
}

export interface EstadoProgreso {
  claseId: string;
  vista: boolean;
  vistas: string[];
  totalClases: number;
  porcentaje: number;
}

/** Progreso del estudiante (con sesión: el token lo pone el interceptor). */
@Injectable({ providedIn: 'root' })
export class AprendizajeApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  miAprendizaje(): Promise<MiAprendizajeDatos> {
    return lastValueFrom(this.http.get<MiAprendizajeDatos>(`${this.api}/api/mi-aprendizaje`).pipe(timeout(ESPERA_MS)));
  }

  marcar(claseId: string, vista: boolean): Promise<EstadoProgreso> {
    const url = `${this.api}/api/progreso/${encodeURIComponent(claseId)}`;
    const peticion = vista ? this.http.put<EstadoProgreso>(url, null) : this.http.delete<EstadoProgreso>(url);
    return lastValueFrom(peticion.pipe(timeout(ESPERA_MS)));
  }
}
