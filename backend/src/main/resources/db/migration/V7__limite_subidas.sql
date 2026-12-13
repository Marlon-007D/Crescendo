-- Límite de subidas de archivos: cada subida que llega de un docente con permiso queda anotada aquí, para
-- contar cuántas lleva en la ventana (por defecto 30 por hora), igual que la tabla intento para los ingresos.
-- Las filas antiguas se purgan solas; al borrar una cuenta se van con ella.
-- La cuota de espacio por profesor no necesita tabla: suma material.archivo_tamano de sus cursos.
CREATE TABLE subida (
    id          BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  UUID         NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    creado_en   TIMESTAMPTZ  NOT NULL
);
CREATE INDEX subida_usuario_idx ON subida (usuario_id, creado_en);
