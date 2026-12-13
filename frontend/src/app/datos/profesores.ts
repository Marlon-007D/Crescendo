import { InstrumentoId } from '../temas';

/**
 * Profesores de la página /profesores. DATOS PROVISIONALES: se muestran con la marca "Datos de prueba"
 * hasta sustituirlos por los reales. Para hacerlo, cambia esta lista (sin tocar la página):
 * - nombre y descripcion: texto real (la descripción se corta a 2 líneas).
 * - foto: opcional, ruta dentro de public/ (p. ej. 'fotos/profesores/ana.webp'); sin foto se muestra la inicial.
 * Cuando la API tenga profesores, esta lista se cambia por la llamada sin tocar la tarjeta.
 */
export interface Profesor {
  id: string;
  nombre: string;
  instrumento: InstrumentoId;
  descripcion: string;
  foto?: string;
}

export const PROFESORES_PROVISIONALES: boolean = true;

export const PROFESORES: readonly Profesor[] = [
  {
    id: 'profesor-guitarra',
    nombre: '[Nombre y apellido]',
    instrumento: 'guitarra',
    descripcion: '[Dos líneas sobre su formación y su forma de enseñar guitarra a quien empieza desde cero.]',
  },
  {
    id: 'profesor-violin',
    nombre: '[Nombre y apellido]',
    instrumento: 'violin',
    descripcion: '[Dos líneas sobre su formación y su forma de enseñar violín a quien empieza desde cero.]',
  },
  {
    id: 'profesor-piano',
    nombre: '[Nombre y apellido]',
    instrumento: 'piano',
    descripcion: '[Dos líneas sobre su formación y su forma de enseñar piano a quien empieza desde cero.]',
  },
];

/** Nombre visible de cada instrumento. */
export const NOMBRE_INSTRUMENTO: Record<InstrumentoId, string> = {
  guitarra: 'Guitarra',
  violin: 'Violín',
  piano: 'Piano',
};

/** Inicial para la tarjeta sin foto (sin corchetes ni espacios). */
export function inicial(nombre: string): string {
  const letra = nombre.replace(/[[\]\s]/g, '').charAt(0);
  return letra ? letra.toLocaleUpperCase('es') : '?';
}
