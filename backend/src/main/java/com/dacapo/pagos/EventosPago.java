package com.dacapo.pagos;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tabla evento_pago: un evento por id externo (la base lo garantiza con UNIQUE). */
@Repository
class EventosPago {

    private final JdbcClient db;

    EventosPago(JdbcClient db) {
        this.db = db;
    }

    /** Lo guarda si es la primera vez que llega; false si ya estaba (reenvío de la pasarela). */
    boolean registrar(String idExterno, String tipo, String huellaCarga) {
        return db.sql("""
                INSERT INTO evento_pago (id_externo, tipo, huella_carga) VALUES (?, ?, ?)
                ON CONFLICT (id_externo) DO NOTHING
                """).params(idExterno, tipo, huellaCarga).update() == 1;
    }

    void marcarProcesado(String idExterno) {
        db.sql("UPDATE evento_pago SET procesado = TRUE, procesado_en = now() WHERE id_externo = ? AND NOT procesado")
                .param(idExterno).update();
    }
}
