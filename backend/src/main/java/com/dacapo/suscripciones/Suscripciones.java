package com.dacapo.suscripciones;

import com.dacapo.suscripciones.Modelos.Autor;
import com.dacapo.suscripciones.Modelos.CuentaResumen;
import com.dacapo.suscripciones.Modelos.MiSuscripcion;
import com.dacapo.suscripciones.Modelos.PlanResumen;
import com.dacapo.suscripciones.Modelos.SuscripcionAdmin;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Acceso a la tabla suscripcion. Vigente = estado ACTIVA con inicio ≤ ahora < fin: es lo único que mira
 * {@link #vigente}, que es lo que consulta PermisoDeContenido.
 */
@Repository
public class Suscripciones {

    /** Estados que ve la web, calculados con la fecha actual. */
    static final List<String> ESTADOS = List.of("vigente", "programada", "vencida", "cancelada", "pendiente");

    /** Lo que hace falta para decidir si se puede cancelar. */
    record ParaCancelar(UUID id, String estado, String origen, Instant fin) {}

    /** Cuenta bloqueada mientras se le activa una suscripción (dos activaciones a la vez esperan en fila). */
    record CuentaBloqueada(UUID id, boolean activa) {}

    private static final String ESTADO = """
            CASE WHEN s.estado = 'CANCELADA' THEN 'cancelada'
                 WHEN s.estado = 'PENDIENTE' THEN 'pendiente'
                 WHEN s.fin <= ? THEN 'vencida'
                 WHEN s.inicio > ? THEN 'programada'
                 ELSE 'vigente' END""";

    /** Fila del panel; parámetros: ahora ×3 (estado calculado y cancelable). */
    private static final String PARA_ADMIN = "SELECT s.id, s.usuario_id, u.nombre AS cuenta_nombre, u.correo, "
            + "p.id AS plan_id, p.nombre AS plan_nombre, p.instrumento_slug, " + ESTADO + " AS calculado, s.inicio, "
            + "s.fin, s.origen, s.referencia_externa, s.creada_en, s.creada_por, cp.nombre AS creada_nombre, "
            + "s.cancelada_en, s.cancelada_por, xp.nombre AS cancelada_nombre, "
            + "(s.origen = 'MANUAL' AND s.estado = 'ACTIVA' AND s.fin > ?) AS cancelable "
            + "FROM suscripcion s JOIN usuario u ON u.id = s.usuario_id JOIN plan p ON p.id = s.plan_id "
            + "LEFT JOIN usuario cp ON cp.id = s.creada_por LEFT JOIN usuario xp ON xp.id = s.cancelada_por";

    private final JdbcClient db;

    Suscripciones(JdbcClient db) {
        this.db = db;
    }

    /** ¿Tiene esta cuenta una suscripción vigente a un plan de este instrumento? */
    public boolean vigente(UUID usuario, String instrumento, Instant ahora) {
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM suscripcion s JOIN plan p ON p.id = s.plan_id
                               WHERE s.usuario_id = ? AND p.instrumento_slug = ? AND s.estado = 'ACTIVA'
                                 AND s.inicio <= ? AND s.fin > ?)
                """).params(usuario, instrumento, sql(ahora), sql(ahora)).query(Boolean.class).single();
    }

    /** La de la cuenta: la vigente que acaba más tarde; si no hay, la última que tuvo. */
    MiSuscripcion deCuenta(UUID usuario, Instant ahora) {
        return db.sql("SELECT " + ESTADO + " AS calculado, p.id, p.nombre, p.instrumento_slug, s.inicio, s.fin "
                        + "FROM suscripcion s JOIN plan p ON p.id = s.plan_id WHERE s.usuario_id = ? "
                        + "ORDER BY (s.estado = 'ACTIVA' AND s.inicio <= ? AND s.fin > ?) DESC, s.fin DESC, s.creada_en DESC "
                        + "LIMIT 1")
                .params(sql(ahora), sql(ahora), usuario, sql(ahora), sql(ahora))
                .query((rs, n) -> new MiSuscripcion(rs.getString("calculado"),
                        new PlanResumen(rs.getString(2), rs.getString(3), rs.getString(4)),
                        leer(rs, "inicio"), leer(rs, "fin")))
                .optional().orElseGet(MiSuscripcion::ninguna);
    }

    List<SuscripcionAdmin> buscar(String estado, String plan, Instant ahora, int limite, int desde) {
        // en el orden del SQL: estado calculado (2), cancelable, filtros, límite y desplazamiento
        List<Object> params = new ArrayList<>(List.of(sql(ahora), sql(ahora), sql(ahora)));
        String donde = filtros(estado, plan, ahora, params);
        params.add(limite);
        params.add(desde);
        return db.sql(PARA_ADMIN + donde + " ORDER BY s.creada_en DESC, s.id DESC LIMIT ? OFFSET ?")
                .params(params).query((rs, n) -> fila(rs)).list();
    }

    long contar(String estado, String plan, Instant ahora) {
        List<Object> params = new ArrayList<>();
        String donde = filtros(estado, plan, ahora, params);
        return db.sql("SELECT count(*) FROM suscripcion s" + donde).params(params).query(Long.class).single();
    }

    Optional<SuscripcionAdmin> paraAdmin(UUID id, Instant ahora) {
        return db.sql(PARA_ADMIN + " WHERE s.id = ?").params(sql(ahora), sql(ahora), sql(ahora), id)
                .query((rs, n) -> fila(rs)).optional();
    }

    /** La cuenta con ese correo, bloqueada hasta el final de la transacción. */
    Optional<CuentaBloqueada> cuentaParaActualizar(String correo) {
        return db.sql("SELECT id, activo FROM usuario WHERE correo = ? FOR UPDATE").param(correo)
                .query((rs, n) -> new CuentaBloqueada(rs.getObject(1, UUID.class), rs.getBoolean(2))).optional();
    }

    /** La vigente o programada que acaba más tarde de esa cuenta y ese instrumento, si la hay. */
    Optional<Instant> finDeLaVigente(UUID usuario, String instrumento, Instant ahora) {
        return db.sql("""
                SELECT max(s.fin) FROM suscripcion s JOIN plan p ON p.id = s.plan_id
                WHERE s.usuario_id = ? AND p.instrumento_slug = ? AND s.estado = 'ACTIVA' AND s.fin > ?
                """).params(usuario, instrumento, sql(ahora))
                .query((rs, n) -> Optional.ofNullable(leer(rs, "max"))).single();
    }

    UUID crearManual(UUID usuario, String plan, Instant inicio, Instant fin, UUID admin) {
        return db.sql("""
                INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen, creada_en, creada_por)
                VALUES (?, ?, 'ACTIVA', ?, ?, 'MANUAL', ?, ?) RETURNING id
                """).params(usuario, plan, sql(inicio), sql(fin), sql(inicio), admin).query(UUID.class).single();
    }

    /** Una suscripción de la pasarela; vacío si esa referencia ya existía (el mismo pago otra vez). */
    Optional<UUID> crearPasarela(UUID usuario, String plan, Instant inicio, Instant fin, String referencia, Instant ahora) {
        return db.sql("""
                INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen, referencia_externa, creada_en)
                VALUES (?, ?, 'ACTIVA', ?, ?, 'PASARELA', ?, ?)
                ON CONFLICT (origen, referencia_externa) WHERE referencia_externa IS NOT NULL DO NOTHING
                RETURNING id
                """).params(usuario, plan, sql(inicio), sql(fin), referencia, sql(ahora)).query(UUID.class).optional();
    }

    /** Cancela la suscripción de la pasarela con esa referencia (reembolso); true si cambió algo. */
    boolean cancelarPasarela(String referencia, Instant ahora) {
        return db.sql("""
                UPDATE suscripcion SET estado = 'CANCELADA', cancelada_en = ?
                WHERE origen = 'PASARELA' AND referencia_externa = ? AND estado <> 'CANCELADA'
                """).params(sql(ahora), referencia).update() > 0;
    }

    boolean cuentaExiste(UUID usuario) {
        return db.sql("SELECT count(*) FROM usuario WHERE id = ?").param(usuario).query(Long.class).single() > 0;
    }

    Optional<ParaCancelar> paraCancelar(UUID id) {
        return db.sql("SELECT id, estado, origen, fin FROM suscripcion WHERE id = ? FOR UPDATE").param(id)
                .query((rs, n) -> new ParaCancelar(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        leer(rs, "fin")))
                .optional();
    }

    void cancelar(UUID id, UUID admin, Instant ahora) {
        db.sql("UPDATE suscripcion SET estado = 'CANCELADA', cancelada_en = ?, cancelada_por = ? WHERE id = ?")
                .params(sql(ahora), admin, id).update();
    }

    // --- ayudas -----------------------------------------------------------------------------------

    /** WHERE de los filtros (estado ya validado contra ESTADOS); añade sus parámetros en orden. */
    private static String filtros(String estado, String plan, Instant ahora, List<Object> params) {
        List<String> c = new ArrayList<>();
        if (estado != null) {
            switch (estado) {
                case "vigente" -> {
                    c.add("s.estado = 'ACTIVA' AND s.inicio <= ? AND s.fin > ?");
                    params.add(sql(ahora));
                    params.add(sql(ahora));
                }
                case "programada" -> {
                    c.add("s.estado = 'ACTIVA' AND s.inicio > ?");
                    params.add(sql(ahora));
                }
                case "vencida" -> {
                    c.add("s.estado = 'ACTIVA' AND s.fin <= ?");
                    params.add(sql(ahora));
                }
                case "cancelada" -> c.add("s.estado = 'CANCELADA'");
                default -> c.add("s.estado = 'PENDIENTE'");
            }
        }
        if (plan != null) {
            c.add("s.plan_id = ?");
            params.add(plan);
        }
        return c.isEmpty() ? "" : " WHERE " + String.join(" AND ", c);
    }

    private static SuscripcionAdmin fila(ResultSet rs) throws SQLException {
        String origen = rs.getString("origen");
        Instant canceladaEn = leer(rs, "cancelada_en");
        return new SuscripcionAdmin(
                rs.getObject("id", UUID.class),
                new CuentaResumen(rs.getObject("usuario_id", UUID.class), rs.getString("cuenta_nombre"), rs.getString("correo")),
                new PlanResumen(rs.getString("plan_id"), rs.getString("plan_nombre"), rs.getString("instrumento_slug")),
                rs.getString("calculado"), leer(rs, "inicio"), leer(rs, "fin"), origen, rs.getString("referencia_externa"),
                leer(rs, "creada_en"),
                autor(rs.getObject("creada_por", UUID.class), rs.getString("creada_nombre"), true, origen),
                canceladaEn,
                autor(rs.getObject("cancelada_por", UUID.class), rs.getString("cancelada_nombre"), canceladaEn != null, origen),
                rs.getBoolean("cancelable"));
    }

    /** La cuenta que lo hizo; si ya no existe, "[cuenta eliminada]"; lo hecho por la pasarela, "Pasarela de pago". */
    private static Autor autor(UUID id, String nombre, boolean ocurrio, String origen) {
        if (!ocurrio) return null;
        if (id != null) return new Autor(id, nombre);
        return new Autor(null, "PASARELA".equals(origen) ? "Pasarela de pago" : "[cuenta eliminada]");
    }

    static OffsetDateTime sql(Instant t) {
        return OffsetDateTime.ofInstant(t, ZoneOffset.UTC);
    }

    private static Instant leer(ResultSet rs, String columna) throws SQLException {
        OffsetDateTime t = rs.getObject(columna, OffsetDateTime.class);
        return t == null ? null : t.toInstant();
    }
}
