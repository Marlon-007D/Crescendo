-- Dónde se quedó cada cuenta en el video de cada clase, para retomarlo. Una fila por cuenta y clase; se
-- sobrescribe cada pocos segundos mientras mira. Solo segundos enteros (0 a 24 h): ningún otro dato.
-- Tabla nueva y vacía: crearla no bloquea nada.
--
-- Vuelta atrás (manual): DROP TABLE posicion_video; y borrar la fila 12 de flyway_schema_history.
CREATE TABLE posicion_video (
    usuario_id      UUID        NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    clase_id        VARCHAR(40) NOT NULL REFERENCES clase (id) ON DELETE CASCADE,
    segundos        INTEGER     NOT NULL CHECK (segundos BETWEEN 0 AND 86400),
    actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, clase_id)
);
CREATE INDEX posicion_video_clase_idx ON posicion_video (clase_id);
