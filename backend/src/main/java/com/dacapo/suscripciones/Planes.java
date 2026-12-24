package com.dacapo.suscripciones;

import com.dacapo.suscripciones.Modelos.Periodicidad;
import com.dacapo.suscripciones.Modelos.PlanDto;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Los planes, tal como están configurados en la base (precios en centavos; 0 = sin definir). */
@Repository
class Planes {

    /** Un plan con lo que hace falta para activar una suscripción. */
    record Plan(String id, String nombre, String instrumento, Periodicidad periodicidad, boolean activo) {}

    private static final String COLUMNAS = """
            SELECT id, instrumento_slug, nombre, periodicidad, precio_centavos, moneda, inscripcion_centavos,
                   descuento_porcentaje, activo
            FROM plan
            """;

    private final JdbcClient db;

    Planes(JdbcClient db) {
        this.db = db;
    }

    /** Los que se ofrecen, en su orden (por instrumento y orden). */
    List<PlanDto> activos() {
        return db.sql(COLUMNAS + " WHERE activo ORDER BY instrumento_slug, orden")
                .query((rs, n) -> dto(rs, false)).list();
    }

    /** Todos, también los retirados (para filtrar el listado del panel). */
    List<PlanDto> todos() {
        return db.sql(COLUMNAS + " ORDER BY instrumento_slug, orden").query((rs, n) -> dto(rs, true)).list();
    }

    Optional<Plan> porId(String id) {
        return db.sql("SELECT id, nombre, instrumento_slug, periodicidad, activo FROM plan WHERE id = ?").param(id)
                .query((rs, n) -> new Plan(rs.getString(1), rs.getString(2), rs.getString(3),
                        Periodicidad.valueOf(rs.getString(4)), rs.getBoolean(5)))
                .optional();
    }

    /** El plan como lo ve el panel, o vacío si no existe. */
    Optional<PlanDto> paraAdmin(String id) {
        return db.sql(COLUMNAS + " WHERE id = ?").param(id).query((rs, n) -> dto(rs, true)).optional();
    }

    /** Cambia precio, inscripción, descuento y si se ofrece; true si existía. */
    boolean actualizar(String id, long precio, long inscripcion, Integer descuento, boolean activo) {
        return db.sql("""
                UPDATE plan SET precio_centavos = ?, inscripcion_centavos = ?, descuento_porcentaje = ?, activo = ?,
                       actualizado_en = now()
                WHERE id = ?
                """).params(precio, inscripcion, descuento, activo, id).update() == 1;
    }

    private static PlanDto dto(ResultSet rs, boolean conActivo) throws SQLException {
        Periodicidad p = Periodicidad.valueOf(rs.getString("periodicidad"));
        Integer descuento = rs.getObject("descuento_porcentaje", Integer.class);
        return new PlanDto(rs.getString("id"), rs.getString("instrumento_slug"), rs.getString("nombre"), p.name(),
                p.meses, rs.getLong("precio_centavos"), rs.getString("moneda"), rs.getLong("inscripcion_centavos"),
                descuento, conActivo ? rs.getBoolean("activo") : null);
    }
}
