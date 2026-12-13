package com.dacapo.cuentas;

import java.time.Instant;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tabla intento: ingresos fallidos y registros, para los límites por correo y por IP. */
@Repository
class Intentos {

    enum Tipo { INGRESO_FALLIDO, REGISTRO }

    /** Cuántos hay desde "desde" y cuándo fue el más antiguo de ellos (para Retry-After). */
    record Cuenta(int total, Instant primero) {}

    private final JdbcClient db;

    Intentos(JdbcClient db) {
        this.db = db;
    }

    void anotar(Tipo tipo, String correo, String ip, Instant ahora) {
        db.sql("INSERT INTO intento (tipo, correo, ip, creado_en) VALUES (?, ?, ?, ?)")
                .params(tipo.name(), correo, ip, Fechas.sql(ahora)).update();
    }

    Cuenta porCorreo(Tipo tipo, String correo, Instant desde) {
        return contar("correo", tipo, correo, desde);
    }

    Cuenta porIp(Tipo tipo, String ip, Instant desde) {
        return contar("ip", tipo, ip, desde);
    }

    void borrarDeCorreo(Tipo tipo, String correo) {
        db.sql("DELETE FROM intento WHERE tipo = ? AND correo = ?").params(tipo.name(), correo).update();
    }

    /** Limpieza: lo anterior a "antes" ya no cuenta para ningún límite. */
    void purgar(Instant antes) {
        db.sql("DELETE FROM intento WHERE creado_en < ?").param(Fechas.sql(antes)).update();
    }

    private Cuenta contar(String columna, Tipo tipo, String valor, Instant desde) {
        return db.sql("SELECT count(*) AS total, min(creado_en) AS primero FROM intento "
                        + "WHERE tipo = ? AND " + columna + " = ? AND creado_en > ?")
                .params(tipo.name(), valor, Fechas.sql(desde))
                .query((rs, n) -> new Cuenta(rs.getInt("total"), Fechas.leer(rs, "primero")))
                .optional().orElse(new Cuenta(0, null));
    }
}
