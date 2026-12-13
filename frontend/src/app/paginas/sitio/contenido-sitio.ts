/*
 * Textos de las páginas informativas del sitio público (/planes, /recursos, /ayuda). Todo lo que no está
 * confirmado va entre corchetes y la página lo marca con "[texto provisional]", como en contenido.ts.
 * Vive aparte de contenido.ts para que estas páginas no pesen en la portada ni en la barra.
 */

/** Planes: una suscripción al plan de piano (lanzamiento solo con piano, lanzamiento.ts), en tres periodos. */
export const PLANES = {
  resumen: 'Una suscripción al plan de piano: todas sus clases, sus materiales y la reunión semanal.',
  aviso: 'Los precios todavía no están definidos. La suscripción se podrá contratar aquí cuando abramos el pago en línea.',
  /** texto de cada periodo, por la periodicidad del plan (los planes y sus precios vienen de la base) */
  periodos: {
    MENSUAL: { cada: 'al mes', detalle: '[Pagas mes a mes]' },
    TRIMESTRAL: { cada: 'cada 3 meses', detalle: '[Ahorro frente al pago mensual]' },
    ANUAL: { cada: 'al año', detalle: '[Mayor ahorro frente al pago mensual]' },
  },
  incluye: [
    '[Todo el plan de piano, unidad por unidad]',
    '[Clases nuevas a medida que se publican]',
    '[Materiales de cada clase para descargar]',
    '[Tu progreso guardado en todos tus dispositivos]',
  ],
  textoBoton: 'Empezar gratis',
} as const;

/** Recursos: herramientas que llegarán más adelante (todavía no existen). */
export const RECURSOS = {
  resumen: '[Herramientas para practicar entre clase y clase.]',
  tarjetas: [
    { id: 'afinador', titulo: 'Afinador', texto: '[Afina tu instrumento con el micrófono del dispositivo.]' },
    { id: 'canciones', titulo: 'Canciones', texto: '[Canciones para tocar con lo que aprendes en cada curso.]' },
    { id: 'tutoriales', titulo: 'Tutoriales', texto: '[Videos cortos sobre técnicas y dudas concretas.]' },
  ],
  avisoLista: '¿Quieres saber cuándo estén listos? Apúntate a la lista de espera.',
} as const;

/** Ayuda: preguntas frecuentes (acordeón) y contacto. */
export const PREGUNTAS: readonly { id: string; pregunta: string; respuesta: string }[] = [
  {
    id: 'que-incluye',
    pregunta: '¿Qué incluye la suscripción?',
    respuesta: '[Acceso al plan de piano: todas sus clases con sus materiales y la reunión semanal de seguimiento.]',
  },
  {
    id: 'principiantes',
    pregunta: '¿Sirve si nunca he tocado un instrumento?',
    respuesta: '[Sí. Cada curso empieza desde cero y puedes repetir cada clase las veces que quieras.]',
  },
  {
    id: 'dispositivos',
    pregunta: '¿En qué dispositivos puedo usar Da Capo?',
    respuesta: '[En el navegador del celular, la tableta o la computadora.]',
  },
  {
    id: 'cancelar',
    pregunta: '¿Cómo cancelo la suscripción?',
    respuesta: '[Pendiente de definir junto con la forma de pago.]',
  },
];

export const CONTACTO = {
  texto: '[¿No encuentras tu respuesta? Escríbenos.]',
  datos: [
    { etiqueta: 'Correo', valor: '[correo de contacto]' },
    { etiqueta: 'Horario de atención', valor: '[días y horas]' },
  ],
} as const;
