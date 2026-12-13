-- Planes y suscripciones, todavía sin cobro. Se vende un plan por instrumento (hoy, el de piano) en tres
-- periodos. Los precios no están definidos: se guardan en centavos, empiezan en 0 y la web los muestra como
-- "[precio por definir]" mientras valgan 0. La moneda base es USD.
--
-- suscripcion: quién tiene acceso a qué plan y hasta cuándo. Es vigente si su estado es ACTIVA y la fecha
-- actual está entre inicio y fin (PermisoDeContenido). Origen MANUAL: la activa un ADMIN desde /admin (pruebas,
-- regalos o pagos fuera de la plataforma) y queda quién y cuándo; PASARELA: la creará la pasarela de pago
-- (Merchant of Record) cuando se conecte, con su referencia externa.
--
-- evento_pago: cada aviso (webhook) de la pasarela, una sola vez por su id externo, para que repetirlo no
-- tenga efecto. De la carga solo se guarda su huella SHA-256: ningún dato de pago ni de tarjeta.
--
-- Tablas nuevas y vacías (salvo los tres planes): crear los índices aquí no bloquea nada que ya exista.
--
-- Vuelta atrás (manual): db/deshacer/V10__planes_y_suscripciones.sql. Borra las tres tablas con todo lo que
-- tengan (suscripciones y eventos incluidos) y deja la base en V9; no toca nada de lo anterior. Probada en
-- SuscripcionesMigracionTest y sobre una copia de la base local.

CREATE TABLE plan (
    id                    VARCHAR(40)  PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
    instrumento_slug      VARCHAR(40)  NOT NULL REFERENCES instrumento (slug),
    nombre                VARCHAR(80)  NOT NULL CHECK (length(btrim(nombre)) > 0),
    periodicidad          VARCHAR(12)  NOT NULL CHECK (periodicidad IN ('MENSUAL', 'TRIMESTRAL', 'ANUAL')),
    precio_centavos       BIGINT       NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),
    moneda                CHAR(3)      NOT NULL DEFAULT 'USD' CHECK (moneda ~ '^[A-Z]{3}$'),
    -- inscripción única, si se decide cobrarla (0 = sin inscripción)
    inscripcion_centavos  BIGINT       NOT NULL DEFAULT 0 CHECK (inscripcion_centavos >= 0),
    -- descuento frente al pago mensual, solo informativo (no calcula el precio); NULL = sin definir
    descuento_porcentaje  SMALLINT     CHECK (descuento_porcentaje BETWEEN 1 AND 99),
    activo                BOOLEAN      NOT NULL DEFAULT TRUE,
    orden                 INTEGER      NOT NULL CHECK (orden > 0),
    actualizado_en        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT plan_instrumento_orden_unico UNIQUE (instrumento_slug, orden)
);

INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden) VALUES
    ('piano-mensual', 'piano', 'Mensual', 'MENSUAL', 1),
    ('piano-trimestral', 'piano', 'Trimestral', 'TRIMESTRAL', 2),
    ('piano-anual', 'piano', 'Anual', 'ANUAL', 3);

CREATE TABLE suscripcion (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id          UUID         NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    plan_id             VARCHAR(40)  NOT NULL REFERENCES plan (id),
    estado              VARCHAR(12)  NOT NULL CHECK (estado IN ('ACTIVA', 'PENDIENTE', 'CANCELADA')),
    inicio              TIMESTAMPTZ  NOT NULL,
    fin                 TIMESTAMPTZ  NOT NULL,
    origen              VARCHAR(10)  NOT NULL CHECK (origen IN ('MANUAL', 'PASARELA')),
    referencia_externa  VARCHAR(200) CHECK (length(btrim(referencia_externa)) > 0),
    -- registro: quién la creó (un ADMIN, en las MANUAL) y quién la canceló; si se borra esa cuenta, queda NULL
    creada_en           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    creada_por          UUID         REFERENCES usuario (id) ON DELETE SET NULL,
    cancelada_en        TIMESTAMPTZ,
    cancelada_por       UUID         REFERENCES usuario (id) ON DELETE SET NULL,
    CONSTRAINT suscripcion_fechas CHECK (fin > inicio),
    CONSTRAINT suscripcion_cancelacion CHECK ((estado = 'CANCELADA') = (cancelada_en IS NOT NULL))
);

-- una referencia de la pasarela no se repite (idempotencia al crear desde un evento)
CREATE UNIQUE INDEX suscripcion_referencia_unica ON suscripcion (origen, referencia_externa)
    WHERE referencia_externa IS NOT NULL;
-- ¿tiene una vigente? (en cada clase restringida y en la reunión)
CREATE INDEX suscripcion_usuario_fin ON suscripcion (usuario_id, fin DESC);
-- listado del panel: las más recientes primero, desempate por id
CREATE INDEX suscripcion_listado ON suscripcion (creada_en DESC, id DESC);
CREATE INDEX suscripcion_plan ON suscripcion (plan_id);

CREATE TABLE evento_pago (
    id            BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_externo    VARCHAR(200) NOT NULL UNIQUE CHECK (length(btrim(id_externo)) > 0),
    tipo          VARCHAR(100) NOT NULL CHECK (length(btrim(tipo)) > 0),
    huella_carga  CHAR(64)     NOT NULL CHECK (huella_carga ~ '^[0-9a-f]{64}$'),
    procesado     BOOLEAN      NOT NULL DEFAULT FALSE,
    recibido_en   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    procesado_en  TIMESTAMPTZ,
    CONSTRAINT evento_pago_procesado CHECK (procesado = (procesado_en IS NOT NULL))
);
