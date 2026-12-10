-- Cuentas, sesiones de renovación y límite de intentos (fase 9, segundo paso).

-- Usuarios. El correo se guarda ya normalizado (sin espacios y en minúsculas): único tal cual.
CREATE TABLE usuario (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    correo      VARCHAR(254) NOT NULL UNIQUE CHECK (correo = lower(btrim(correo))),
    clave_hash  VARCHAR(100) NOT NULL,                -- BCrypt
    nombre      VARCHAR(80)  NOT NULL CHECK (length(btrim(nombre)) > 0),
    rol         VARCHAR(20)  NOT NULL CHECK (rol IN ('ESTUDIANTE', 'PROFESOR', 'ADMIN')),
    activo      BOOLEAN      NOT NULL DEFAULT TRUE,
    creado_en   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Tokens de renovación: solo su SHA-256, nunca el token. Cada renovación marca el usado y crea otro en
-- la misma familia; si llega uno ya usado (posible robo), se revoca toda la familia.
CREATE TABLE sesion_renovacion (
    id           UUID        PRIMARY KEY,
    familia      UUID        NOT NULL,
    usuario_id   UUID        NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    token_hash   CHAR(64)    NOT NULL UNIQUE,
    creado_en    TIMESTAMPTZ NOT NULL,
    expira_en    TIMESTAMPTZ NOT NULL,
    usado_en     TIMESTAMPTZ,
    revocado_en  TIMESTAMPTZ
);
CREATE INDEX sesion_renovacion_familia_idx ON sesion_renovacion (familia);
CREATE INDEX sesion_renovacion_usuario_idx ON sesion_renovacion (usuario_id);

-- Intentos para los límites: ingresos fallidos (por correo y por IP) y registros (por IP).
-- El correo se anota exista o no la cuenta, así el límite no revela nada.
CREATE TABLE intento (
    id         BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo       VARCHAR(20)  NOT NULL CHECK (tipo IN ('INGRESO_FALLIDO', 'REGISTRO')),
    correo     VARCHAR(254),
    ip         VARCHAR(45)  NOT NULL,
    creado_en  TIMESTAMPTZ  NOT NULL
);
CREATE INDEX intento_correo_idx ON intento (tipo, correo, creado_en);
CREATE INDEX intento_ip_idx ON intento (tipo, ip, creado_en);
