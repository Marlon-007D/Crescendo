/** Textos confirmados (docs/plan.md, sección 3). Lo que falta se marca como pendiente. */

/** Texto del botón de la lista de espera (portada y sección "Lista de espera"). */
export const TEXTO_CTA = 'Únete a la lista de espera';
/** Provisional: con registro propio el botón lleva a /registro (plan, sección 7, pregunta 7). */
export const DESTINO_CTA = '/registro';
/** Botón destacado de la barra pública: lleva a crear la cuenta. */
export const TEXTO_EMPEZAR = 'Empezar';

export interface EnlaceBarra {
  texto: string;
  ruta: string;
}

/** Barra del sitio público: cada enlace lleva a una página propia (las secciones de inicio, al pie). */
export const ENLACES_BARRA: readonly EnlaceBarra[] = [
  { texto: 'Instrumentos', ruta: '/instrumentos' },
  { texto: 'Planes', ruta: '/planes' },
  { texto: 'Profesores', ruta: '/profesores' },
  { texto: 'Recursos', ruta: '/recursos' },
  { texto: 'Ayuda', ruta: '/ayuda' },
];

/** Secciones de la portada enlazadas desde el pie (/#ancla). */
export const SECCIONES_INICIO: readonly { texto: string; ancla: string }[] = [
  { texto: 'Cómo funciona', ancla: 'como-funciona' },
  { texto: 'Para quién es', ancla: 'para-quien-es' },
  { texto: 'Quiénes somos', ancla: 'quienes-somos' },
  { texto: 'Lista de espera', ancla: 'lista-de-espera' },
];

/** Frase de la portada (confirmada 2026-12-09). Una oración por línea en escritorio. */
export const FRASE_PORTADA: readonly string[] = [
  'Aprender música cambia a las personas.',
  'Y las personas cambian el mundo.',
];

/**
 * Cinta de texto bajo la portada (aprobada 2026-12-09). Dos filas que se mueven en sentidos opuestos.
 * Lanzamiento solo con piano (lanzamiento.ts): la primera fila ya no nombra guitarra ni violín.
 */
export const CINTA: readonly (readonly string[])[] = [
  ['Piano', 'Desde cero', 'En español', 'A tu ritmo'],
  ['Da capo', 'Volver al principio', 'Practicar', 'Repetir'],
];

/*
 * Secciones de inicio (6.5). Textos provisionales dados el 2026-12-09: se muestran con la marca
 * "[texto provisional]" hasta que se reemplacen.
 */
export const COMO_FUNCIONA = {
  titular: ['Empezar de nuevo también es ', 'avanzar'] as const, // la segunda parte, en Newsreader cursiva
  pasos: [
    // lanzamiento solo con piano (lanzamiento.ts)
    { titulo: 'Empieza con el piano', texto: 'Guitarra y violín, más adelante.' },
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
