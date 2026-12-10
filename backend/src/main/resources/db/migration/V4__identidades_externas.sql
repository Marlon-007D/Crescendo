-- Ingreso con Google: identidades externas enlazadas a una cuenta. Solo se guarda el identificador
-- del proveedor ("sub" de Google), nunca sus tokens. Una cuenta creada con Google no tiene contraseña.
ALTER TABLE usuario ALTER COLUMN clave_hash DROP NOT NULL;

CREATE TABLE identidad_externa (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id  UUID         NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    proveedor   VARCHAR(20)  NOT NULL CHECK (proveedor IN ('GOOGLE')),
    sujeto      VARCHAR(255) NOT NULL,
    creado_en   TIMESTAMPTZ  NOT NULL,
    CONSTRAINT identidad_externa_sujeto_unico UNIQUE (proveedor, sujeto),
    CONSTRAINT identidad_externa_una_por_proveedor UNIQUE (usuario_id, proveedor)
);
