/** Textos confirmados (docs/plan.md, sección 3). Lo que falta se marca como pendiente. */

/** Texto del botón principal. Vive solo aquí: más adelante pasará a "Empezar". */
export const TEXTO_CTA = 'Únete a la lista de espera';
/** Provisional: con registro propio el botón lleva a /registro (plan, sección 7, pregunta 7). */
export const DESTINO_CTA = '/registro';

export interface EnlaceBarra {
  texto: string;
  ruta: string;
  fragmento?: string;
}

/** Los 5 enlaces confirmados. Los 4 últimos van a secciones de inicio aún sin construir. */
export const ENLACES_BARRA: readonly EnlaceBarra[] = [
  { texto: 'Instrumentos', ruta: '/instrumentos' },
  { texto: 'Cómo funciona', ruta: '/', fragmento: 'como-funciona' },
  { texto: 'Para quién es', ruta: '/', fragmento: 'para-quien-es' },
  { texto: 'Quiénes somos', ruta: '/', fragmento: 'quienes-somos' },
  { texto: 'Contacto', ruta: '/', fragmento: 'contacto' },
];

/** Frase de la portada (confirmada 2026-12-09). Una oración por línea en escritorio. */
export const FRASE_PORTADA: readonly string[] = [
  'Aprender música cambia a las personas.',
  'Y las personas cambian el mundo.',
];

/** Cinta de texto bajo la portada (aprobada 2026-12-09). Dos filas que se mueven en sentidos opuestos. */
export const CINTA: readonly (readonly string[])[] = [
  ['Guitarra', 'Violín', 'Piano', 'Desde cero', 'En español'],
  ['Da capo', 'Volver al principio', 'Practicar', 'Repetir'],
];

/*
 * Secciones de inicio (6.5). Textos provisionales dados el 2026-12-09: se muestran con la marca
 * "[texto provisional]" hasta que se reemplacen.
 */
export const COMO_FUNCIONA = {
  titular: ['Empezar de nuevo también es ', 'avanzar'] as const, // la segunda parte, en Newsreader cursiva
  pasos: [
    { titulo: 'Elige tu instrumento', texto: 'Guitarra, violín o piano.' },
    { titulo: 'Empieza por la primera clase', texto: 'Sin saber nada.' },
    { titulo: 'Practica a tu ritmo', texto: 'Repite cada clase las veces que quieras.' },
    { titulo: 'Vuelve al principio', texto: 'Da capo: cada vuelta te suena mejor.' },
  ],
} as const;

export const PARA_QUIEN: readonly { titulo: string; texto: string }[] = [
  { titulo: 'Desde cero', texto: 'No necesitas haber tocado antes.' },
  { titulo: 'Jóvenes y adultos', texto: 'Para quien empieza a cualquier edad.' },
  { titulo: 'En español', texto: 'Clases y materiales en tu idioma.' },
];

/** Quiénes somos: solo texto por ahora; sin nombres ni fotos hasta que los den. */
export const QUIENES_SOMOS = '[Somos un grupo de músicos que...]';

/** Lista de espera (6.6): la frase sigue pendiente. El botón usa TEXTO_CTA y DESTINO_CTA. */
export const FRASE_LISTA = '[Frase de la lista de espera pendiente]';
