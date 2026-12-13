package com.dacapo.archivos;

import com.dacapo.web.ErrorApi;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Límites de subida, contados en PostgreSQL:
 * <ul>
 * <li>por cuenta y ventana (tabla subida): al pasarse, 429 con Retry-After;</li>
 * <li>espacio total de los archivos de los cursos de un profesor: al pasarse, 413.</li>
 * </ul>
 * Cada comprobación toma un bloqueo consultivo de la transacción (por cuenta o por profesor), así que dos
 * subidas a la vez no pueden colarse las dos por el mismo hueco.
 */
@Component
public class LimiteSubidas {

    private static final long MB = 1024 * 1024;

    private final JdbcClient db;
    private final ArchivosPropiedades.Limite limite;
    private final Clock reloj;
    private final TransactionTemplate nueva;

    /** Espacio de los archivos de los cursos de un profesor: lo usado y la cuota, en bytes. */
    public record Espacio(long usado, long cuota) {}

    public LimiteSubidas(JdbcClient db, ArchivosPropiedades p, Clock reloj, PlatformTransactionManager tm) {
        this.db = db;
        this.limite = p.limite();
        this.reloj = reloj;
        this.nueva = new TransactionTemplate(tm);
        this.nueva.setPropagationBehavior(Propagation.REQUIRES_NEW.value());
    }

    /**
     * Anota una subida de esa cuenta, o da 429 si ya hizo el máximo en la ventana. Va en su propia
     * transacción: la subida cuenta aunque luego el archivo no valga (también gasta recursos).
     */
    public void anotar(UUID usuario) {
        nueva.executeWithoutResult(s -> {
            bloquear("subida:" + usuario);
            Instant ahora = reloj.instant();
            var cuenta = db.sql("SELECT count(*) AS total, min(creado_en) AS primero FROM subida "
                            + "WHERE usuario_id = ? AND creado_en > ?")
                    .params(usuario, sql(ahora.minus(limite.ventana())))
                    .query((rs, n) -> new Object[] {rs.getInt("total"), rs.getObject("primero", OffsetDateTime.class)})
                    .single();
            if ((int) cuenta[0] >= limite.maxSubidas()) {
                Instant primero = ((OffsetDateTime) cuenta[1]).toInstant();
                long segundos = Math.max(1, Duration.between(ahora, primero.plus(limite.ventana())).toSeconds() + 1);
                long minutos = (segundos + 59) / 60;
                throw new ErrorApi(HttpStatus.TOO_MANY_REQUESTS, "Demasiadas subidas",
                        "Has subido muchos archivos en poco tiempo (como máximo %d cada %s). Espera %d %s y vuelve a intentarlo."
                                .formatted(limite.maxSubidas(), ventana(), minutos, minutos == 1 ? "minuto" : "minutos"))
                        .cabecera(HttpHeaders.RETRY_AFTER, Long.toString(segundos));
            }
            db.sql("INSERT INTO subida (usuario_id, creado_en) VALUES (?, ?)").params(usuario, sql(ahora)).update();
            Duration conservar = limite.ventana().compareTo(Duration.ofDays(1)) > 0 ? limite.ventana() : Duration.ofDays(1);
            db.sql("DELETE FROM subida WHERE usuario_id = ? AND creado_en < ?")
                    .params(usuario, sql(ahora.minus(conservar))).update();
        });
    }

    /**
     * 413 si, con este archivo, los cursos de ese profesor pasan de la cuota. Dentro de una transacción,
     * bloquea al profesor hasta el final de esta: así la comprobación definitiva y el INSERT van juntos.
     */
    public void comprobarCuota(UUID profesor, long bytes) {
        bloquear("cuota:" + profesor);
        long usado = usado(profesor);
        long cuota = limite.cuotaProfesor().toBytes();
        if (usado + bytes <= cuota) return;
        String detalle = ("Los archivos de tus cursos ya ocupan %s de los %s disponibles y este no cabe. "
                + "Quita materiales que ya no uses para subir más.").formatted(tamano(usado), tamano(cuota));
        throw new ErrorApi(HttpStatus.PAYLOAD_TOO_LARGE, "Sin espacio para archivos", detalle)
                .con("errores", Map.of("archivo", detalle))
                .con("usado", usado).con("cuota", cuota);
    }

    /** Para mostrarlo en el editor (sin bloquear: es solo informativo). */
    public Espacio espacio(UUID profesor) {
        return new Espacio(usado(profesor), limite.cuotaProfesor().toBytes());
    }

    private long usado(UUID profesor) {
        return db.sql("SELECT coalesce(sum(m.archivo_tamano), 0) FROM material m "
                        + "JOIN clase k ON k.id = m.clase_id JOIN curso c ON c.id = k.curso_id WHERE c.profesor_id = ?")
                .param(profesor).query(Long.class).single();
    }

    private void bloquear(String clave) {
        db.sql("SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(?, 7))").param(clave).query(Integer.class).list();
    }

    private String ventana() {
        Duration v = limite.ventana();
        if (v.toHours() > 0 && v.equals(Duration.ofHours(v.toHours()))) return v.toHours() == 1 ? "hora" : v.toHours() + " horas";
        return v.toMinutes() + " minutos";
    }

    private static String tamano(long bytes) {
        return bytes >= MB ? Math.round(bytes / (double) MB) + " MB" : Math.max(1, Math.round(bytes / 1024.0)) + " KB";
    }

    private static OffsetDateTime sql(Instant t) {
        return OffsetDateTime.ofInstant(t, ZoneOffset.UTC);
    }
}
