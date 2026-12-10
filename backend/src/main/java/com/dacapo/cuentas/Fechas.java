package com.dacapo.cuentas;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/** TIMESTAMPTZ ↔ Instant con el controlador de PostgreSQL (que trabaja con OffsetDateTime). */
final class Fechas {

    private Fechas() {}

    static OffsetDateTime sql(Instant t) {
        return t == null ? null : OffsetDateTime.ofInstant(t, ZoneOffset.UTC);
    }

    static Instant leer(ResultSet rs, String columna) throws SQLException {
        OffsetDateTime t = rs.getObject(columna, OffsetDateTime.class);
        return t == null ? null : t.toInstant();
    }
}
