package com.dacapo.cuentas;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tabla sesion_renovacion: un token de renovación por fila, guardado como SHA-256. */
@Repository
class Sesiones {

    record Sesion(UUID id, UUID familia, UUID usuarioId, Instant expiraEn, Instant usadoEn, Instant revocadoEn) {}

    private final JdbcClient db;

    Sesiones(JdbcClient db) {
        this.db = db;
    }

    void crear(UUID id, UUID familia, UUID usuarioId, String tokenHash, Instant creado, Instant expira) {
        db.sql("INSERT INTO sesion_renovacion (id, familia, usuario_id, token_hash, creado_en, expira_en) "
                        + "VALUES (?, ?, ?, ?, ?, ?)")
                .params(id, familia, usuarioId, tokenHash, Fechas.sql(creado), Fechas.sql(expira))
                .update();
    }

    /** Bloquea la fila hasta el final de la transacción: dos renovaciones a la vez no crean dos hijos. */
    Optional<Sesion> porHashParaActualizar(String tokenHash) {
        return db.sql("SELECT id, familia, usuario_id, expira_en, usado_en, revocado_en FROM sesion_renovacion "
                        + "WHERE token_hash = ? FOR UPDATE")
                .param(tokenHash).query(Sesiones::fila).optional();
    }

    void marcarUsada(UUID id, Instant ahora) {
        db.sql("UPDATE sesion_renovacion SET usado_en = ? WHERE id = ?").params(Fechas.sql(ahora), id).update();
    }

    int revocarFamilia(UUID familia, Instant ahora) {
        return db.sql("UPDATE sesion_renovacion SET revocado_en = ? WHERE familia = ? AND revocado_en IS NULL")
                .params(Fechas.sql(ahora), familia).update();
    }

    /** Cierra todas las sesiones de una cuenta (todas sus familias). */
    int revocarDeUsuario(UUID usuarioId, Instant ahora) {
        return db.sql("UPDATE sesion_renovacion SET revocado_en = ? WHERE usuario_id = ? AND revocado_en IS NULL")
                .params(Fechas.sql(ahora), usuarioId).update();
    }

    private static Sesion fila(ResultSet rs, int n) throws SQLException {
        return new Sesion(rs.getObject("id", UUID.class), rs.getObject("familia", UUID.class),
                rs.getObject("usuario_id", UUID.class), Fechas.leer(rs, "expira_en"), Fechas.leer(rs, "usado_en"),
                Fechas.leer(rs, "revocado_en"));
    }
}
