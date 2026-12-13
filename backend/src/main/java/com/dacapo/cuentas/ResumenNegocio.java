package com.dacapo.cuentas;

import com.dacapo.cuentas.Cuentas.ResumenAccesos;
import com.dacapo.cuentas.Cuentas.ResumenActividad;
import com.dacapo.cuentas.Cuentas.ResumenAdmin;
import com.dacapo.cuentas.Cuentas.ResumenCuentas;
import com.dacapo.cuentas.Cuentas.ResumenSuscripciones;
import com.dacapo.cuentas.Cuentas.Semana;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Totales del resumen de administración, todos calculados en la base y sin ningún dato personal.
 * Las suscripciones son las vigentes de verdad (tabla suscripcion). No hay ingresos porque todavía no hay pasarela
 * de pago: el resumen no se los inventa.
 */
@Component
class ResumenNegocio {

    static final int SEMANAS = 12;

    private final JdbcClient db;
    private final Clock reloj;

    ResumenNegocio(JdbcClient db, Clock reloj) {
        this.db = db;
        this.reloj = reloj;
    }

    ResumenAdmin calcular() {
        Instant ahora = reloj.instant();
        var hace7 = Fechas.sql(ahora.minus(Duration.ofDays(7)));
        var hace30 = Fechas.sql(ahora.minus(Duration.ofDays(30)));

        ResumenCuentas cuentas = db.sql("""
                SELECT count(*),
                       count(*) FILTER (WHERE activo),
                       count(*) FILTER (WHERE NOT activo),
                       count(*) FILTER (WHERE rol = 'ESTUDIANTE'),
                       count(*) FILTER (WHERE rol = 'PROFESOR'),
                       count(*) FILTER (WHERE rol = 'ADMIN'),
                       count(*) FILTER (WHERE creado_en >= :hace7),
                       count(*) FILTER (WHERE creado_en >= :hace30)
                FROM usuario
                """).param("hace7", hace7).param("hace30", hace30)
                .query((rs, n) -> new ResumenCuentas(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4),
                        rs.getLong(5), rs.getLong(6), rs.getLong(7), rs.getLong(8)))
                .single();

        ResumenAccesos accesos = db.sql("""
                SELECT count(*) FILTER (WHERE clave AND NOT google),
                       count(*) FILTER (WHERE google AND NOT clave),
                       count(*) FILTER (WHERE clave AND google)
                FROM (SELECT u.clave_hash IS NOT NULL AS clave,
                             EXISTS (SELECT 1 FROM identidad_externa i WHERE i.usuario_id = u.id) AS google
                      FROM usuario u) a
                """).query((rs, n) -> new ResumenAccesos(rs.getLong(1), rs.getLong(2), rs.getLong(3))).single();

        List<Semana> altas = porSemana("""
                SELECT s.desde::date AS desde, count(u.id) AS cantidad
                FROM semanas s
                LEFT JOIN usuario u ON u.creado_en >= s.desde_utc AND u.creado_en < s.desde_utc + interval '1 week'
                GROUP BY s.desde ORDER BY s.desde
                """, ahora);

        // una sesión iniciada es la primera fila de su familia (las renovaciones reutilizan la familia)
        List<Semana> sesiones = porSemana("""
                SELECT s.desde::date AS desde, count(r.id) AS cantidad
                FROM semanas s
                LEFT JOIN sesion_renovacion r
                       ON r.creado_en >= s.desde_utc AND r.creado_en < s.desde_utc + interval '1 week'
                      AND NOT EXISTS (SELECT 1 FROM sesion_renovacion o
                                      WHERE o.familia = r.familia AND o.creado_en < r.creado_en)
                GROUP BY s.desde ORDER BY s.desde
                """, ahora);

        ResumenActividad actividad = db.sql("""
                SELECT count(DISTINCT usuario_id) FILTER (WHERE creado_en >= :hace7),
                       count(DISTINCT usuario_id)
                FROM sesion_renovacion WHERE creado_en >= :hace30
                """).param("hace7", hace7).param("hace30", hace30)
                .query((rs, n) -> new ResumenActividad(rs.getLong(1), rs.getLong(2), sesiones)).single();

        var ahoraSql = Fechas.sql(ahora);
        ResumenSuscripciones suscripciones = db.sql("""
                SELECT count(*), count(*) FILTER (WHERE origen = 'MANUAL'), count(*) FILTER (WHERE origen = 'PASARELA')
                FROM suscripcion WHERE estado = 'ACTIVA' AND inicio <= :ahora AND fin > :ahora
                """).param("ahora", ahoraSql)
                .query((rs, n) -> new ResumenSuscripciones(rs.getLong(1), rs.getLong(2), rs.getLong(3))).single();

        return new ResumenAdmin(cuentas, accesos, altas, actividad, suscripciones);
    }

    /**
     * Las 12 semanas (lunes a domingo, en UTC) que acaban en la actual, con cero las que no tienen nada.
     * La consulta recibe una tabla "semanas" con desde (fecha) y desde_utc (el instante en que empieza).
     */
    private List<Semana> porSemana(String consulta, Instant ahora) {
        return db.sql("""
                WITH semanas AS (
                    SELECT g.desde, g.desde AT TIME ZONE 'UTC' AS desde_utc
                    FROM generate_series(date_trunc('week', (:ahora AT TIME ZONE 'UTC')) - (:atras * interval '1 week'),
                                         date_trunc('week', (:ahora AT TIME ZONE 'UTC')), interval '1 week') AS g(desde)
                )
                """ + consulta).param("ahora", Fechas.sql(ahora)).param("atras", SEMANAS - 1)
                .query((rs, n) -> new Semana(rs.getObject("desde", LocalDate.class), rs.getLong("cantidad"))).list();
    }
}
