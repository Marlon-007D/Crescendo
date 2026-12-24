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
/** Una clase vista en el historial de /estudiante/progreso. */
export interface EntradaHistorial {
  claseId: string;
  claseTitulo: string;
  cursoId: string;
  cursoTitulo: string;
  cuando: string;
}

export interface MiProgresoDatos {
  rachaDias: number;
  mejorRacha: number;
  diasActivos30: number;
  totalVistas: number;
  historial: EntradaHistorial[];
}

@Injectable({ providedIn: 'root' })
export class AprendizajeApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  miAprendizaje(): Promise<MiAprendizajeDatos> {
    return lastValueFrom(this.http.get<MiAprendizajeDatos>(`${this.api}/api/mi-aprendizaje`).pipe(timeout(ESPERA_MS)));
  }

  /** Racha, días activos y últimas clases vistas, contados en la zona horaria del navegador. */
  miProgreso(): Promise<MiProgresoDatos> {
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
    return lastValueFrom(
      this.http.get<MiProgresoDatos>(`${this.api}/api/mi-progreso`, { params: { zona } }).pipe(timeout(ESPERA_MS)),
    );
  }

  /** En qué segundo del video de una clase se quedó (0 = desde el principio). */
  async posicion(claseId: string): Promise<number> {
    const url = `${this.api}/api/progreso/${encodeURIComponent(claseId)}/posicion`;
    const r = await lastValueFrom(this.http.get<{ segundos: number }>(url).pipe(timeout(ESPERA_MS)));
    return Number.isInteger(r.segundos) && r.segundos >= 0 ? r.segundos : 0;
  }

  guardarPosicion(claseId: string, segundos: number): Promise<unknown> {
    const url = `${this.api}/api/progreso/${encodeURIComponent(claseId)}/posicion`;
    return lastValueFrom(this.http.put(url, { segundos }).pipe(timeout(ESPERA_MS)));
  }

  marcar(claseId: string, vista: boolean): Promise<EstadoProgreso> {
    const url = `${this.api}/api/progreso/${encodeURIComponent(claseId)}`;
    const peticion = vista ? this.http.put<EstadoProgreso>(url, null) : this.http.delete<EstadoProgreso>(url);
    return lastValueFrom(peticion.pipe(timeout(ESPERA_MS)));
  }
}
