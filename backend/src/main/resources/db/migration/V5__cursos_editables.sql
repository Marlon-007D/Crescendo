-- Cursos y clases editables por el profesorado, materiales con enlace y progreso del estudiante.
-- Los cursos de V2 (los mismos que catalogo.json) se conservan y quedan publicados, sin profesor dueño:
-- solo un ADMIN puede editarlos hasta que se le asignen.

-- Curso: estado, dueño y acceso. Un curso nuevo nace en borrador y gratis.
ALTER TABLE curso
    ADD COLUMN estado         VARCHAR(10) NOT NULL DEFAULT 'BORRADOR' CHECK (estado IN ('BORRADOR', 'PUBLICADO')),
    ADD COLUMN profesor_id    UUID        REFERENCES usuario (id) ON DELETE SET NULL,
    ADD COLUMN acceso         VARCHAR(12) NOT NULL DEFAULT 'GRATIS' CHECK (acceso IN ('GRATIS', 'SUSCRIPTORES')),
    ADD COLUMN creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE curso SET estado = 'PUBLICADO';

CREATE INDEX curso_profesor_idx ON curso (profesor_id);
CREATE INDEX curso_estado_idx ON curso (estado);

-- Reordenar intercambia posiciones: la unicidad del orden se comprueba al final de la transacción.
ALTER TABLE curso DROP CONSTRAINT curso_instrumento_slug_orden_key;
ALTER TABLE curso ADD CONSTRAINT curso_instrumento_orden_unico UNIQUE (instrumento_slug, orden) DEFERRABLE INITIALLY DEFERRED;

-- Clase: descripción, duración opcional y acceso propio (NULL = el del curso). El nivel también pasa a ser
-- opcional (NULL = el del curso): las clases de V2 conservan el suyo (p2-4 es Intermedio en un curso Básico).
-- Borrar un curso borra sus clases.
ALTER TABLE clase
    ADD COLUMN descripcion TEXT,
    ADD COLUMN acceso      VARCHAR(12) CHECK (acceso IN ('GRATIS', 'SUSCRIPTORES')),
    ALTER COLUMN duracion_min DROP NOT NULL,
    ALTER COLUMN nivel DROP NOT NULL;

ALTER TABLE clase DROP CONSTRAINT clase_curso_id_fkey;
ALTER TABLE clase ADD CONSTRAINT clase_curso_fk FOREIGN KEY (curso_id) REFERENCES curso (id) ON DELETE CASCADE;
ALTER TABLE clase DROP CONSTRAINT clase_curso_id_orden_key;
ALTER TABLE clase ADD CONSTRAINT clase_curso_orden_unico UNIQUE (curso_id, orden) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX clase_curso_idx ON clase (curso_id);

-- Material: ahora cada uno tiene identificador propio y un enlace https. Los de V2 no tienen enlace
-- (tipo y descripción); los nuevos llevan título y enlace.
ALTER TABLE material DROP CONSTRAINT material_pkey;
ALTER TABLE material
    ADD COLUMN id  UUID         NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN url VARCHAR(500) CHECK (url ~ '^https://[^\s]+$'),
    ALTER COLUMN tipo DROP NOT NULL,
    ALTER COLUMN descripcion DROP NOT NULL;
ALTER TABLE material ADD PRIMARY KEY (id);
ALTER TABLE material ADD CONSTRAINT material_orden_unico UNIQUE (clase_id, orden) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE material ADD CONSTRAINT material_con_contenido CHECK (url IS NOT NULL OR descripcion IS NOT NULL);

-- Progreso: qué clases ha completado cada cuenta y cuándo.
CREATE TABLE progreso (
    usuario_id     UUID        NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    clase_id       VARCHAR(40) NOT NULL REFERENCES clase (id) ON DELETE CASCADE,
    completado_en  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (usuario_id, clase_id)
);
CREATE INDEX progreso_clase_idx ON progreso (clase_id);
CREATE INDEX progreso_fecha_idx ON progreso (completado_en);
