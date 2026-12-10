-- DATOS DE PRUEBA. No es contenido real.
-- Copia exacta de frontend/public/datos/catalogo.json (3 instrumentos, 6 cursos, 24 clases).
-- Se sustituirá por el contenido real con otra migración.

INSERT INTO instrumento (slug, nombre, resumen, orden) VALUES
    ('guitarra', 'Guitarra', '[Descripción pendiente]', 1),
    ('violin', 'Violín', '[Descripción pendiente]', 2),
    ('piano', 'Piano', '[Descripción pendiente]', 3);

INSERT INTO curso (id, instrumento_slug, titulo, nivel, descripcion, orden) VALUES
    ('guitarra-primeros-pasos', 'guitarra', 'Primeros pasos con la guitarra', 'Inicial', 'Curso de prueba para empezar desde cero.', 1),
    ('guitarra-acordes-abiertos', 'guitarra', 'Acordes abiertos y canciones', 'Básico', 'Curso de prueba para encadenar acordes.', 2),
    ('violin-primeros-pasos', 'violin', 'Primeros pasos con el violín', 'Inicial', 'Curso de prueba para empezar desde cero.', 1),
    ('violin-primeras-notas', 'violin', 'Primeras notas y escalas', 'Básico', 'Curso de prueba para empezar a usar los dedos.', 2),
    ('piano-primeros-pasos', 'piano', 'Primeros pasos con el piano', 'Inicial', 'Curso de prueba para empezar desde cero.', 1),
    ('piano-dos-manos', 'piano', 'Las dos manos juntas', 'Básico', 'Curso de prueba para coordinar las manos.', 2);

INSERT INTO clase (id, curso_id, titulo, duracion_min, nivel, video_proveedor, video_id, orden) VALUES
    ('g1-1', 'guitarra-primeros-pasos', 'Postura y cómo sujetar la guitarra', 8, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 1),
    ('g1-2', 'guitarra-primeros-pasos', 'Afinar la guitarra', 10, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 2),
    ('g1-3', 'guitarra-primeros-pasos', 'Tus primeros acordes: Mi menor y La menor', 12, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 3),
    ('g1-4', 'guitarra-primeros-pasos', 'Ritmo simple con púa', 11, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 4),
    ('g2-1', 'guitarra-acordes-abiertos', 'Do, Sol y Re', 13, 'Básico', 'youtube', 'aqz-KE-bpKQ', 1),
    ('g2-2', 'guitarra-acordes-abiertos', 'Cambios limpios entre acordes', 12, 'Básico', 'youtube', 'aqz-KE-bpKQ', 2),
    ('g2-3', 'guitarra-acordes-abiertos', 'Rasgueo con subidas y bajadas', 10, 'Básico', 'youtube', 'aqz-KE-bpKQ', 3),
    ('g2-4', 'guitarra-acordes-abiertos', 'Usar la cejilla', 9, 'Básico', 'youtube', 'aqz-KE-bpKQ', 4),
    ('v1-1', 'violin-primeros-pasos', 'Cómo sujetar el violín', 9, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 1),
    ('v1-2', 'violin-primeros-pasos', 'Cómo sujetar el arco', 10, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 2),
    ('v1-3', 'violin-primeros-pasos', 'Colofonia y cuidado del arco', 7, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 3),
    ('v1-4', 'violin-primeros-pasos', 'Cuerdas al aire', 12, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 4),
    ('v2-1', 'violin-primeras-notas', 'Primer dedo en la cuerda La', 11, 'Básico', 'youtube', 'aqz-KE-bpKQ', 1),
    ('v2-2', 'violin-primeras-notas', 'Escala de Re mayor', 13, 'Básico', 'youtube', 'aqz-KE-bpKQ', 2),
    ('v2-3', 'violin-primeras-notas', 'Afinación con el diapasón', 8, 'Básico', 'youtube', 'aqz-KE-bpKQ', 3),
    ('v2-4', 'violin-primeras-notas', 'Una melodía corta', 12, 'Básico', 'youtube', 'aqz-KE-bpKQ', 4),
    ('p1-1', 'piano-primeros-pasos', 'Postura frente al teclado', 8, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 1),
    ('p1-2', 'piano-primeros-pasos', 'Encontrar las notas en el teclado', 10, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 2),
    ('p1-3', 'piano-primeros-pasos', 'Cinco dedos, cinco notas', 11, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 3),
    ('p1-4', 'piano-primeros-pasos', 'Pulso con metrónomo', 9, 'Inicial', 'youtube', 'aqz-KE-bpKQ', 4),
    ('p2-1', 'piano-dos-manos', 'Mano izquierda: notas graves', 10, 'Básico', 'youtube', 'aqz-KE-bpKQ', 1),
    ('p2-2', 'piano-dos-manos', 'Primeros acordes de tres notas', 12, 'Básico', 'youtube', 'aqz-KE-bpKQ', 2),
    ('p2-3', 'piano-dos-manos', 'Melodía y acompañamiento', 14, 'Básico', 'youtube', 'aqz-KE-bpKQ', 3),
    ('p2-4', 'piano-dos-manos', 'El pedal derecho', 9, 'Intermedio', 'youtube', 'aqz-KE-bpKQ', 4);

INSERT INTO material (clase_id, orden, titulo, tipo, descripcion) VALUES
    ('g1-1', 1, 'Guía de postura', 'Lectura', 'Puntos que revisar antes de tocar.'),
    ('g1-2', 1, 'Afinación cuerda a cuerda', 'Ejercicio', 'Repite el proceso tres veces seguidas.'),
    ('g1-3', 1, 'Diagramas de Mi menor y La menor', 'Partitura', 'Posición de los dedos en cada acorde.'),
    ('g1-3', 2, 'Cambio entre los dos acordes', 'Ejercicio', 'Un cambio cada cuatro pulsos.'),
    ('g1-4', 1, 'Rasgueo hacia abajo', 'Ejercicio', 'Cuatro pulsos por compás, despacio.'),
    ('g2-1', 1, 'Diagramas de Do, Sol y Re', 'Partitura', 'Tres acordes que se usan juntos a menudo.'),
    ('g2-2', 1, 'Cambios con metrónomo', 'Ejercicio', 'Empieza lento y sube poco a poco.'),
    ('g2-3', 1, 'Patrón abajo-arriba', 'Ejercicio', 'Mantén la mano en movimiento constante.'),
    ('g2-4', 1, 'Qué hace la cejilla', 'Lectura', 'Cambia el tono sin cambiar las posiciones.'),
    ('v1-1', 1, 'Guía de postura', 'Lectura', 'Hombro, mentón y brazo izquierdo.'),
    ('v1-2', 1, 'Agarre del arco', 'Ejercicio', 'Practica el agarre sin tocar las cuerdas.'),
    ('v1-3', 1, 'Cuándo poner colofonia', 'Lectura', 'Señales de que el arco la necesita.'),
    ('v1-4', 1, 'Arcos largos en cada cuerda', 'Ejercicio', 'Cuatro pulsos por arco.'),
    ('v2-1', 1, 'Notas con el primer dedo', 'Ejercicio', 'Comprueba la afinación con la cuerda al aire.'),
    ('v2-2', 1, 'Escala de Re mayor', 'Partitura', 'Una octava, subiendo y bajando.'),
    ('v2-3', 1, 'El La de referencia', 'Lectura', 'Cómo usar el diapasón para afinar.'),
    ('v2-4', 1, 'Melodía de práctica', 'Partitura', 'Ocho compases con lo aprendido.'),
    ('p1-1', 1, 'Guía de postura', 'Lectura', 'Altura del banco y posición de las manos.'),
    ('p1-2', 1, 'Grupos de dos y tres teclas negras', 'Ejercicio', 'Localiza cada Do del teclado.'),
    ('p1-3', 1, 'Do-Re-Mi-Fa-Sol', 'Ejercicio', 'Mano derecha y luego mano izquierda.'),
    ('p1-4', 1, 'Notas largas y cortas', 'Ejercicio', 'Toca siguiendo el clic del metrónomo.'),
    ('p2-1', 1, 'Do y Sol en la izquierda', 'Ejercicio', 'Notas largas mientras cuentas en voz alta.'),
    ('p2-2', 1, 'Acordes de Do, Fa y Sol', 'Partitura', 'Posición cerrada en la mano izquierda.'),
    ('p2-3', 1, 'Pieza de práctica', 'Partitura', 'Melodía en la derecha, acordes en la izquierda.'),
    ('p2-4', 1, 'Cuándo levantar el pedal', 'Lectura', 'Cambia el pedal con cada acorde.');
