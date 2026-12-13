-- Materiales con archivo: el profesor puede subir un PDF, una imagen o un audio en vez de pegar un enlace.
-- El archivo se guarda en disco con un nombre aleatorio (archivo_ruta); aquí van sus datos para servirlo.
ALTER TABLE material
    ADD COLUMN archivo_ruta    VARCHAR(80)  CHECK (archivo_ruta ~ '^[0-9a-f-]{36}\.(pdf|png|jpg|mp3)$'),
    ADD COLUMN archivo_tipo    VARCHAR(40)  CHECK (archivo_tipo IN ('application/pdf', 'image/png', 'image/jpeg', 'audio/mpeg')),
    ADD COLUMN archivo_tamano  BIGINT       CHECK (archivo_tamano > 0),
    ADD COLUMN archivo_nombre  VARCHAR(160);

-- Un archivo lleva todos sus datos o ninguno.
ALTER TABLE material ADD CONSTRAINT material_archivo_completo CHECK (
    (archivo_ruta IS NULL AND archivo_tipo IS NULL AND archivo_tamano IS NULL AND archivo_nombre IS NULL)
    OR (archivo_ruta IS NOT NULL AND archivo_tipo IS NOT NULL AND archivo_tamano IS NOT NULL AND archivo_nombre IS NOT NULL));

-- Un material tiene enlace, descripción (los de prueba) o archivo.
ALTER TABLE material DROP CONSTRAINT material_con_contenido;
ALTER TABLE material ADD CONSTRAINT material_con_contenido
    CHECK (url IS NOT NULL OR descripcion IS NOT NULL OR archivo_ruta IS NOT NULL);
