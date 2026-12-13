-- Plan de estudio: curso → unidades → clases. Cada clase pertenece a una unidad de su mismo curso y se ordena
-- dentro de ella; el recorrido del curso es unidad tras unidad. La clase gana "objetivos" y el video pasa a ser
-- opcional (el material subido basta). El curso gana una reunión semanal opcional (Meet o Zoom).
--
-- Lo que ya había no se pierde: cada curso recibe una "Unidad 1" con todas sus clases, en el mismo orden. Las
-- clases conservan su id, así que el progreso de los estudiantes (progreso.clase_id) y los materiales
-- (material.clase_id) siguen apuntando a ellas sin tocarlos.
--
-- Esquema y datos van en la misma migración a propósito: Flyway la ejecuta en una sola transacción de
-- PostgreSQL, y las tablas son pequeñas (decenas de filas), así que los bloqueos duran milisegundos. Si
-- crecieran a muchos miles de cursos, el INSERT/UPDATE de abajo convendría separarlo en una V aparte.
--
-- Vuelta atrás (manual; probada sobre una copia de la base local). Pierde las unidades, los objetivos y la
-- reunión, y exige que todas las clases tengan video (si alguna no lo tiene, quitarla o ponérselo antes):
--
--   BEGIN;
--   ALTER TABLE curso DROP CONSTRAINT curso_reunion_completa,
--       DROP COLUMN reunion_url, DROP COLUMN reunion_horario, DROP COLUMN reunion_zona;
--   ALTER TABLE clase DROP CONSTRAINT clase_unidad_fk, DROP CONSTRAINT clase_unidad_orden_unico;
--   -- el orden vuelve a ser uno por curso: unidad tras unidad
--   UPDATE clase k SET orden = n.pos
--   FROM (SELECT k2.id, row_number() OVER (PARTITION BY k2.curso_id ORDER BY u.orden, k2.orden) AS pos
--         FROM clase k2 JOIN unidad u ON u.id = k2.unidad_id) n
--   WHERE n.id = k.id;
--   ALTER TABLE clase ADD CONSTRAINT clase_curso_orden_unico UNIQUE (curso_id, orden) DEFERRABLE INITIALLY DEFERRED;
--   ALTER TABLE clase DROP CONSTRAINT clase_video_completo, DROP COLUMN unidad_id, DROP COLUMN objetivos;
--   ALTER TABLE clase ALTER COLUMN video_proveedor SET NOT NULL, ALTER COLUMN video_id SET NOT NULL;
--   DROP TABLE unidad;
--   DELETE FROM flyway_schema_history WHERE version = '9';
--   COMMIT;

CREATE TABLE unidad (
    id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    curso_id     VARCHAR(60)  NOT NULL REFERENCES curso (id) ON DELETE CASCADE,
    titulo       VARCHAR(160) NOT NULL,
    descripcion  TEXT,
    orden        INTEGER      NOT NULL CHECK (orden > 0),
    -- reordenar intercambia posiciones: la unicidad se comprueba al final de la transacción
    CONSTRAINT unidad_curso_orden_unico UNIQUE (curso_id, orden) DEFERRABLE INITIALLY DEFERRED,
    -- para que la clave ajena de clase pueda exigir que la unidad sea de su mismo curso
    CONSTRAINT unidad_id_curso_unico UNIQUE (id, curso_id)
);
-- (curso_id, orden) ya sirve de índice para buscar las unidades de un curso.

ALTER TABLE clase
    ADD COLUMN unidad_id UUID,
    ADD COLUMN objetivos TEXT,
    ALTER COLUMN video_proveedor DROP NOT NULL,
    ALTER COLUMN video_id DROP NOT NULL,
    ADD CONSTRAINT clase_video_completo CHECK ((video_proveedor IS NULL) = (video_id IS NULL));

-- Datos: una "Unidad 1" por curso (también los que aún no tienen clases) con todas sus clases.
INSERT INTO unidad (curso_id, titulo, orden)
SELECT id, 'Unidad 1', 1 FROM curso;

UPDATE clase k SET unidad_id = u.id
FROM unidad u
WHERE u.curso_id = k.curso_id;

ALTER TABLE clase ALTER COLUMN unidad_id SET NOT NULL;
-- Borrar una unidad borra sus clases (y, por las claves de V5 y V6, su material y el progreso en ellas).
ALTER TABLE clase ADD CONSTRAINT clase_unidad_fk
    FOREIGN KEY (unidad_id, curso_id) REFERENCES unidad (id, curso_id) ON DELETE CASCADE;

-- El orden pasa a ser dentro de la unidad. Las posiciones de antes (1, 2, 3… por curso) ya son únicas en la
-- única unidad de cada curso, así que se conservan tal cual.
ALTER TABLE clase DROP CONSTRAINT clase_curso_orden_unico;
ALTER TABLE clase ADD CONSTRAINT clase_unidad_orden_unico UNIQUE (unidad_id, orden) DEFERRABLE INITIALLY DEFERRED;

-- Reunión semanal de seguimiento: enlace https (Meet o Zoom, lo comprueba la aplicación), día y hora en texto
-- libre y zona horaria IANA (p. ej. America/Lima). Las tres o ninguna.
ALTER TABLE curso
    ADD COLUMN reunion_url     VARCHAR(500) CHECK (reunion_url LIKE 'https://%'),
    ADD COLUMN reunion_horario VARCHAR(120),
    ADD COLUMN reunion_zona    VARCHAR(60),
    ADD CONSTRAINT curso_reunion_completa CHECK (
        (reunion_url IS NULL AND reunion_horario IS NULL AND reunion_zona IS NULL)
        OR (reunion_url IS NOT NULL AND reunion_horario IS NOT NULL AND reunion_zona IS NOT NULL));
