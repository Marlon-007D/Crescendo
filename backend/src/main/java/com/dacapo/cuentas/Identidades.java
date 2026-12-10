package com.dacapo.cuentas;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tabla identidad_externa: qué cuenta corresponde a un "sub" de Google. */
@Repository
class Identidades {

    static final String GOOGLE = "GOOGLE";

    private final JdbcClient db;

    Identidades(JdbcClient db) {
        this.db = db;
    }

    Optional<UUID> usuarioDe(String proveedor, String sujeto) {
        return db.sql("SELECT usuario_id FROM identidad_externa WHERE proveedor = ? AND sujeto = ?")
                .params(proveedor, sujeto).query(UUID.class).optional();
    }

    boolean tieneProveedor(UUID usuarioId, String proveedor) {
        return db.sql("SELECT EXISTS (SELECT 1 FROM identidad_externa WHERE usuario_id = ? AND proveedor = ?)")
                .params(usuarioId, proveedor).query(Boolean.class).single();
    }

    void enlazar(UUID usuarioId, String proveedor, String sujeto, Instant ahora) {
        db.sql("INSERT INTO identidad_externa (usuario_id, proveedor, sujeto, creado_en) VALUES (?, ?, ?, ?)")
                .params(usuarioId, proveedor, sujeto, Fechas.sql(ahora)).update();
    }
}
