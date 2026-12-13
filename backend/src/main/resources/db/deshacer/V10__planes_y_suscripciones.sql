-- Vuelta atrás de V10 (planes y suscripciones). Manual: Flyway no la ejecuta (está fuera de db/migration).
-- Borra los planes, las suscripciones (también las MANUAL que haya activado un ADMIN) y los eventos de pago
-- recibidos, y deja la base en V9. No toca cuentas, cursos, clases, materiales ni progreso.
-- Antes, en producción: copia de seguridad, y parar el backend o desplegar la versión anterior (la nueva
-- falla sin estas tablas). Probada en SuscripcionesMigracionTest y sobre una copia de la base local.
BEGIN;
DROP TABLE evento_pago;
DROP TABLE suscripcion;
DROP TABLE plan;
DELETE FROM flyway_schema_history WHERE version = '10';
COMMIT;
