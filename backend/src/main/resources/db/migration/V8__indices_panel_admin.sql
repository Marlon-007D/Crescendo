-- Índices para el panel de administración: el listado paginado de cuentas y la actividad del resumen.
--
-- Solo índices: nada de datos ni columnas. Se crean dentro de la transacción de Flyway (sin CONCURRENTLY)
-- porque hoy las tablas son pequeñas y la creación tarda milisegundos. Con tablas grandes en producción, este
-- script iría sin transacción (V8__...sql.conf con executeInTransaction=false) y con CREATE INDEX CONCURRENTLY.
-- Para deshacerlo, una V9 con los DROP INDEX correspondientes (y recrear sesion_renovacion_familia_idx).

-- GET /api/admin/usuarios ordena por alta descendente y desempata por id: el índice da ese orden tal cual
-- (y también sirve a las altas de los últimos 7 y 30 días y a las altas por semana).
CREATE INDEX usuario_creado_id_idx ON usuario (creado_en DESC, id);

-- Resumen: cuentas que han usado la app en un periodo (sesiones creadas o renovadas desde una fecha).
CREATE INDEX sesion_renovacion_creado_idx ON sesion_renovacion (creado_en);

-- Resumen: una sesión iniciada es la primera fila de su familia; comprobar que no hay otra anterior en la
-- misma familia es una búsqueda en este índice. Cubre también las búsquedas por familia, así que sustituye
-- al índice de V3 solo por familia.
CREATE INDEX sesion_renovacion_familia_creado_idx ON sesion_renovacion (familia, creado_en);
DROP INDEX sesion_renovacion_familia_idx;
