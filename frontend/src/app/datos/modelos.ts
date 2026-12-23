import { InstrumentoId } from '../temas';
import type { ArchivoMaterial } from './archivos';

/** Forma de los datos que verán las pantallas. La API de Spring Boot devolverá lo mismo. */

export type Nivel = 'Inicial' | 'Básico' | 'Intermedio';

export interface Video {
  proveedor: 'youtube';
  /** identificador del video (11 caracteres en YouTube) */
  id: string;
}

/** Los nuevos tienen título y enlace https, o título y archivo; los de prueba (V2), tipo y descripción. */
export interface Material {
  titulo: string;
  url?: string;
  archivo?: ArchivoMaterial;
  tipo?: 'Ejercicio' | 'Partitura' | 'Lectura';
  descripcion?: string;
}

/** Una clase dentro de un listado (catálogo, instrumento, temario): sin video ni material. */
export interface ClaseResumen {
  id: string;
  titulo: string;
  /** opcional en las clases nuevas */
  duracionMin?: number;
  nivel: Nivel;
}

/** La clase completa: solo llega en GET /api/clases/{id}. */
export interface Clase extends ClaseResumen {
  /** el texto de la clase (texto plano; los saltos de línea separan párrafos) */
  descripcion?: string;
  /** uno por línea */
  objetivos?: string;
  /** opcional: una clase puede ser solo texto y material */
  video?: Video;
  material: Material[];
}

export interface Curso {
  id: string;
  titulo: string;
  nivel: Nivel;
  descripcion: string;
  clases: ClaseResumen[];
}

export interface Instrumento {
  slug: InstrumentoId;
  nombre: string;
  resumen: string;
}

export interface InstrumentoResumen extends Instrumento {
  cursos: number;
  clases: number;
  minutos: number;
}

export interface InstrumentoConCursos extends Instrumento {
  cursos: Curso[];
}

export interface ClaseVecina {
  id: string;
  titulo: string;
}

/** Una clase con todo lo que hace falta para pintarla y moverse a la siguiente. */
export interface ClaseEnContexto {
  clase: Clase;
  numero: number;
  curso: Curso;
  instrumento: Instrumento;
  anterior: ClaseVecina | null;
  siguiente: ClaseVecina | null;
  /** true si la siguiente clase ya es de otro curso del mismo instrumento */
  siguienteEsOtroCurso: boolean;
  /** solo en la vista previa de un curso sin publicar (su profesor o un ADMIN) */
  borrador?: true;
  /** con sesión: las clases de este curso que la cuenta ya marcó como vistas */
  vistas?: string[];
}

/** Lo que llega con el 401 de una clase que exige sesión (títulos públicos y la primera clase, que es libre). */
export interface ClaseRestringida {
  /** sesion: sin cuenta (401); suscripcion: con cuenta pero sin suscripción vigente (403) */
  motivo: 'sesion' | 'suscripcion';
  clase: { id: string; titulo: string };
  curso: { id: string; titulo: string };
  instrumento: { slug: string; nombre: string };
  primeraClase: { id: string; titulo: string };
}

/** Estado de carga común para las pantallas. */
export type Carga<T> =
  | { estado: 'cargando' }
  | { estado: 'listo'; datos: T }
  | { estado: 'no-existe' }
  | { estado: 'error' }
  /** la clase exige sesión (401 de GET /api/clases/{id}) */
  | { estado: 'restringida'; info: ClaseRestringida };
