import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, lastValueFrom, timeout } from 'rxjs';
import { API_URL } from '../../datos/api';
import type { ArchivoMaterial } from '../../datos/archivos';
export { esEnlaceReunion, zonaLocal, zonasHorarias } from '../../datos/reunion';

const ESPERA_MS = 8_000;
/** una subida de hasta 20 MB necesita más que una petición normal */
const ESPERA_SUBIDA_MS = 180_000;

export type EstadoCurso = 'BORRADOR' | 'PUBLICADO';
export type Acceso = 'GRATIS' | 'SUSCRIPTORES';
export const NIVELES = ['Inicial', 'Básico', 'Intermedio'] as const;

export const NOMBRES_ACCESO: Record<Acceso, string> = { GRATIS: 'Gratis', SUSCRIPTORES: 'Solo suscriptores' };
export const NOMBRES_ESTADO: Record<EstadoCurso, string> = { BORRADOR: 'Borrador', PUBLICADO: 'Publicado' };

export interface CursoFila {
  id: string;
  titulo: string;
  instrumento: { slug: string; nombre: string };
  nivel: string;
  estado: EstadoCurso;
  acceso: Acceso;
  clases: number;
  /** nombre del profesor dueño; null en los cursos de prueba sin dueño */
  profesor: string | null;
  actualizadoEn: string;
}

export interface MaterialEdicion {
  id: string;
  titulo: string;
  url: string | null;
  tipo: string | null;
  descripcion: string | null;
  /** solo en los materiales subidos como archivo */
  archivo?: ArchivoMaterial | null;
}

export interface AlumnoFila {
  nombre: string;
  vistas: number;
  porcentaje: number;
  ultimaVista: string;
}

export interface Alumnos {
  cursoId: string;
  cursoTitulo: string;
  totalClases: number;
  alumnos: AlumnoFila[];
}

export interface ClaseEdicion {
  id: string;
  /** posición dentro de su unidad */
  orden: number;
  unidadId: string;
  titulo: string;
  /** el texto de la clase */
  descripcion: string | null;
  objetivos: string | null;
  /** null si la clase no tiene video */
  videoUrl: string | null;
  videoId: string | null;
  duracionMin: number | null;
  /** el suyo; null si usa el del curso */
  acceso: Acceso | null;
  accesoEfectivo: Acceso;
  materiales: MaterialEdicion[];
}

export interface CursoEdicion {
  id: string;
  titulo: string;
  descripcion: string;
  instrumento: { slug: string; nombre: string };
  nivel: string;
  estado: EstadoCurso;
  acceso: Acceso;
  profesor: string | null;
  creadoEn: string;
  actualizadoEn: string;
  /** todas las clases, en el orden del plan (unidad tras unidad) */
  clases: ClaseEdicion[];
  unidades: UnidadEdicion[];
  reunion: Reunion | null;
  /** espacio de archivos del dueño del curso; null en los cursos de prueba sin dueño */
  espacio: { usado: number; cuota: number } | null;
}

export interface UnidadEdicion {
  id: string;
  orden: number;
  titulo: string;
  descripcion: string | null;
  /** ids de sus clases, en orden (los datos de cada una están en CursoEdicion.clases) */
  clases: string[];
}

/** Reunión semanal: enlace de Meet o Zoom, día y hora en texto libre y zona horaria IANA. */
export interface Reunion {
  url: string;
  horario: string;
  zona: string;
}

export interface DatosUnidad {
  titulo: string;
  descripcion: string;
}

export interface DatosCurso {
  instrumento: string;
  nivel: string;
  titulo: string;
  descripcion: string;
  acceso: Acceso;
}

export interface DatosClase {
  titulo: string;
  descripcion: string;
  objetivos: string;
  /** vacío: sin video */
  videoUrl: string;
  duracionMin: number | null;
  /** null: el del curso */
  acceso: Acceso | null;
}

/**
 * Área de profesor (/api/profesor/**). Las operaciones sobre un curso devuelven el curso entero tal como
 * queda, así el editor se pinta siempre con lo que dice el servidor.
 */
@Injectable({ providedIn: 'root' })
export class ProfesorApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  misCursos(): Promise<CursoFila[]> {
    return this.pedir(this.http.get<CursoFila[]>(this.url('/cursos')));
  }

  curso(id: string): Promise<CursoEdicion> {
    return this.pedir(this.http.get<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(id)}`)));
  }

  crearCurso(d: DatosCurso): Promise<CursoEdicion> {
    return this.pedir(this.http.post<CursoEdicion>(this.url('/cursos'), d));
  }

  editarCurso(id: string, d: DatosCurso): Promise<CursoEdicion> {
    return this.pedir(this.http.patch<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(id)}`), d));
  }

  cambiarEstado(id: string, estado: EstadoCurso): Promise<CursoEdicion> {
    return this.pedir(this.http.patch<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(id)}/estado`), { estado }));
  }

  borrarCurso(id: string): Promise<void> {
    return this.pedir(this.http.delete<void>(this.url(`/cursos/${encodeURIComponent(id)}`)));
  }

  crearClase(cursoId: string, d: DatosClase): Promise<CursoEdicion> {
    return this.pedir(this.http.post<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(cursoId)}/clases`), d));
  }

  editarClase(id: string, d: DatosClase): Promise<CursoEdicion> {
    return this.pedir(this.http.patch<CursoEdicion>(this.url(`/clases/${encodeURIComponent(id)}`), d));
  }

  borrarClase(id: string): Promise<CursoEdicion> {
    return this.pedir(this.http.delete<CursoEdicion>(this.url(`/clases/${encodeURIComponent(id)}`)));
  }

  /** El plan entero en su orden nuevo: todas las unidades y, en cada una, sus clases (pueden cambiar de unidad). */
  ordenarPlan(cursoId: string, unidades: { id: string; clases: string[] }[]): Promise<CursoEdicion> {
    return this.pedir(this.http.patch<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(cursoId)}/plan`), { unidades }));
  }

  crearUnidad(cursoId: string, d: DatosUnidad): Promise<CursoEdicion> {
    return this.pedir(this.http.post<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(cursoId)}/unidades`), d));
  }

  editarUnidad(id: string, d: DatosUnidad): Promise<CursoEdicion> {
    return this.pedir(this.http.patch<CursoEdicion>(this.url(`/unidades/${encodeURIComponent(id)}`), d));
  }

  borrarUnidad(id: string): Promise<CursoEdicion> {
    return this.pedir(this.http.delete<CursoEdicion>(this.url(`/unidades/${encodeURIComponent(id)}`)));
  }

  crearClaseEnUnidad(unidadId: string, d: DatosClase): Promise<CursoEdicion> {
    return this.pedir(this.http.post<CursoEdicion>(this.url(`/unidades/${encodeURIComponent(unidadId)}/clases`), d));
  }

  cambiarReunion(cursoId: string, r: Reunion): Promise<CursoEdicion> {
    return this.pedir(this.http.put<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(cursoId)}/reunion`), r));
  }

  quitarReunion(cursoId: string): Promise<CursoEdicion> {
    return this.pedir(this.http.delete<CursoEdicion>(this.url(`/cursos/${encodeURIComponent(cursoId)}/reunion`)));
  }

  anadirMaterial(claseId: string, d: { titulo: string; url: string }): Promise<CursoEdicion> {
    return this.pedir(this.http.post<CursoEdicion>(this.url(`/clases/${encodeURIComponent(claseId)}/materiales`), d));
  }

  anadirArchivo(claseId: string, titulo: string, archivo: File): Promise<CursoEdicion> {
    const datos = new FormData();
    datos.append('titulo', titulo);
    datos.append('archivo', archivo, archivo.name);
    return this.pedir(this.http.post<CursoEdicion>(this.url(`/clases/${encodeURIComponent(claseId)}/materiales/archivo`), datos),
      ESPERA_SUBIDA_MS);
  }

  alumnos(cursoId: string): Promise<Alumnos> {
    return this.pedir(this.http.get<Alumnos>(this.url(`/cursos/${encodeURIComponent(cursoId)}/alumnos`)));
  }

  quitarMaterial(id: string): Promise<CursoEdicion> {
    return this.pedir(this.http.delete<CursoEdicion>(this.url(`/materiales/${encodeURIComponent(id)}`)));
  }

  private url(ruta: string): string {
    return `${this.api}/api/profesor${ruta}`;
  }

  private pedir<T>(o: Observable<T>, espera = ESPERA_MS): Promise<T> {
    return lastValueFrom(o.pipe(timeout(espera)), { defaultValue: undefined as T });
  }
}

// --- validación en el navegador (la misma que hace el servidor) ------------------------------------

const HOSTS_YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const ID = /^[A-Za-z0-9_-]{11}$/;

/** El identificador del video si la URL es de YouTube (https, hosts y rutas permitidos); si no, null. */
export function idYoutube(texto: string): string | null {
  let u: URL;
  try {
    u = new URL(texto.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  const host = u.hostname.toLowerCase();
  if (!HOSTS_YOUTUBE.has(host)) return null;
  if (host === 'youtu.be') {
    const id = u.pathname.replace(/^\/|\/$/g, '');
    return ID.test(id) ? id : null;
  }
  if (u.pathname === '/watch' || u.pathname === '/watch/') {
    const id = u.searchParams.get('v') ?? '';
    return ID.test(id) ? id : null;
  }
  const m = /^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})\/?$/.exec(u.pathname);
  return m ? m[1] : null;
}

/** Enlace https con host y sin usuario ni contraseña. */
export function enlaceValido(texto: string): boolean {
  const t = texto.trim();
  if (!t || t.length > 500 || /\s/.test(t)) return false;
  try {
    const u = new URL(t);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Mismas reglas de texto que el servidor: longitud y sin HTML. null si vale. */
export function errorTexto(valor: string, nombre: string, min: number, max: number, obligatorio = true): string | null {
  const v = valor.trim();
  if (!v) return obligatorio ? `Escribe ${nombre}.` : null;
  if (/[<>]/.test(v)) return 'No se admite HTML: quita los signos < y >.';
  const largo = [...v].length;
  const Nombre = nombre.charAt(0).toUpperCase() + nombre.slice(1);
  const n = nombre.startsWith('los ') ? 'n' : '';
  if (largo < min) return `${Nombre} debe${n} tener al menos ${min} caracteres.`;
  if (largo > max) return `${Nombre} puede${n} tener como máximo ${max} caracteres (tiene ${largo}).`;
  return null;
}
