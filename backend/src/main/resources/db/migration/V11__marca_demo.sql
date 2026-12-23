-- Marca de los datos de demostración (com.dacapo.demo, solo en desarrollo): qué cuentas y cursos creó el seeder,
-- para poder borrar esos y ningún otro. Lo que cuelga de ellos (unidades, clases, progreso, suscripciones y
-- sesiones) se borra en cascada, así que no necesita marca. En producción la columna existe, siempre en FALSE.
--
-- Bloqueo: ADD COLUMN con un valor por defecto constante no reescribe la tabla (PostgreSQL 11+); dura milisegundos.
--
-- Vuelta atrás (manual), después de borrar los datos de demostración:
--   BEGIN;
--   ALTER TABLE usuario DROP COLUMN demo;
--   ALTER TABLE curso DROP COLUMN demo;
--   DELETE FROM flyway_schema_history WHERE version = '11';
--   COMMIT;

ALTER TABLE usuario ADD COLUMN demo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE curso ADD COLUMN demo BOOLEAN NOT NULL DEFAULT FALSE;
