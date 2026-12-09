import { InstrumentoId } from '../temas';

/** Forma de los datos que verán las pantallas. La API de Spring Boot devolverá lo mismo. */

export type Nivel = 'Inicial' | 'Básico' | 'Intermedio';

export interface Video {
  proveedor: 'youtube';
  /** identificador del video (11 caracteres en YouTube) */
  id: string;
}

export interface Material {
  titulo: string;
  tipo: 'Ejercicio' | 'Partitura' | 'Lectura';
  descripcion: string;
}

export interface Clase {
  id: string;
  titulo: string;
  duracionMin: number;
  nivel: Nivel;
  video: Video;
  material: Material[];
}

export interface Curso {
  id: string;
  titulo: string;
  nivel: Nivel;
  descripcion: string;
  clases: Clase[];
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
}

/** Estado de carga común para las pantallas. */
export type Carga<T> = { estado: 'cargando' } | { estado: 'listo'; datos: T } | { estado: 'no-existe' } | { estado: 'error' };
