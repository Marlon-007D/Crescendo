-- Catálogo de Da Capo: instrumentos → cursos → clases → material.
-- Cada nivel lleva una columna "orden" para devolverlo siempre en el mismo orden.

CREATE TABLE instrumento (
    slug     VARCHAR(40)  PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]+$'),
    nombre   VARCHAR(80)  NOT NULL,
    resumen  TEXT         NOT NULL,
    orden    INTEGER      NOT NULL UNIQUE
);

CREATE TABLE curso (
    id                VARCHAR(60)  PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
    instrumento_slug  VARCHAR(40)  NOT NULL REFERENCES instrumento (slug),
    titulo            VARCHAR(160) NOT NULL,
    nivel             VARCHAR(20)  NOT NULL CHECK (nivel IN ('Inicial', 'Básico', 'Intermedio')),
    descripcion       TEXT         NOT NULL,
    orden             INTEGER      NOT NULL,
    UNIQUE (instrumento_slug, orden)
);

-- El video son dos columnas (proveedor e identificador), no una tabla aparte.
CREATE TABLE clase (
    id               VARCHAR(40)  PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
    curso_id         VARCHAR(60)  NOT NULL REFERENCES curso (id),
    titulo           VARCHAR(160) NOT NULL,
    duracion_min     INTEGER      NOT NULL CHECK (duracion_min > 0),
    nivel            VARCHAR(20)  NOT NULL CHECK (nivel IN ('Inicial', 'Básico', 'Intermedio')),
    video_proveedor  VARCHAR(20)  NOT NULL CHECK (video_proveedor IN ('youtube')),
    video_id         VARCHAR(40)  NOT NULL,
    orden            INTEGER      NOT NULL,
    UNIQUE (curso_id, orden)
);

-- El material es una lista dentro de cada clase: su posición forma parte de la clave.
CREATE TABLE material (
    clase_id     VARCHAR(40)  NOT NULL REFERENCES clase (id) ON DELETE CASCADE,
    orden        INTEGER      NOT NULL,
    titulo       VARCHAR(160) NOT NULL,
    tipo         VARCHAR(20)  NOT NULL CHECK (tipo IN ('Ejercicio', 'Partitura', 'Lectura')),
    descripcion  TEXT         NOT NULL,
    PRIMARY KEY (clase_id, orden)
);

CREATE INDEX curso_instrumento_idx ON curso (instrumento_slug);
