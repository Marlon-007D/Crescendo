package com.dacapo.suscripciones;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.context.ActiveProfiles;

/**
 * V10 sobre una base con datos de V9, y su vuelta atrás (db/deshacer/V10__planes_y_suscripciones.sql), en un
 * esquema propio que se borra al terminar.
 */
@SpringBootTest
@ActiveProfiles("test")
class SuscripcionesMigracionTest {

    private static final String ESQUEMA = "pruebas_migracion_v10";
    private static final String S = ESQUEMA + ".";

    @Autowired DataSource fuente;

    @Test
    void laV10NoTocaLoAnteriorYSuVueltaAtrasDejaLaBaseEnV9() throws Exception {
        JdbcClient db = JdbcClient.create(fuente);
        try {
            Flyway hastaV9 = Flyway.configure().dataSource(fuente).schemas(ESQUEMA).cleanDisabled(false).target("9").load();
            hastaV9.clean();
            hastaV9.migrate();
            UUID alumno = UUID.randomUUID();
            db.sql("INSERT INTO " + S + "usuario (id, correo, nombre, clave_hash, rol) VALUES (?, 'migra10@dacapo.test', 'Migra', 'x', 'ESTUDIANTE')")
                    .param(alumno).update();
            db.sql("INSERT INTO " + S + "progreso (usuario_id, clase_id, completado_en) VALUES (?, 'p1-1', now()), (?, 'p1-2', now())")
                    .params(alumno, alumno).update();
            db.sql("UPDATE " + S + "curso SET acceso = 'SUSCRIPTORES' WHERE id = 'piano-dos-manos'").update();
            List<Long> antes = totales(db);

            Flyway.configure().dataSource(fuente).schemas(ESQUEMA).target("10").load().migrate();

            assertThat(version(db)).isEqualTo("10");
            assertThat(totales(db)).as("cuentas, cursos, unidades, clases, materiales y progreso intactos").isEqualTo(antes);
            assertThat(db.sql("SELECT acceso FROM " + S + "curso WHERE id = 'piano-dos-manos'").query(String.class).single())
                    .isEqualTo("SUSCRIPTORES");
            assertThat(db.sql("SELECT id FROM " + S + "plan ORDER BY orden").query(String.class).list())
                    .containsExactly("piano-mensual", "piano-trimestral", "piano-anual");
            assertThat(db.sql("SELECT count(*) FROM " + S + "plan WHERE precio_centavos <> 0 OR moneda <> 'USD' OR descuento_porcentaje IS NOT NULL")
                    .query(Long.class).single()).as("ningún precio inventado").isZero();
            // ya se puede suscribir; las restricciones de la tabla funcionan
            db.sql("INSERT INTO " + S + "suscripcion (usuario_id, plan_id, estado, inicio, fin, origen) "
                    + "VALUES (?, 'piano-mensual', 'ACTIVA', now(), now() + interval '1 month', 'MANUAL')").param(alumno).update();
            assertThat(falla(db, "INSERT INTO " + S + "suscripcion (usuario_id, plan_id, estado, inicio, fin, origen) "
                    + "VALUES ('" + alumno + "', 'piano-mensual', 'ACTIVA', now(), now() - interval '1 day', 'MANUAL')"))
                    .as("fin antes que inicio").isTrue();
            assertThat(falla(db, "INSERT INTO " + S + "suscripcion (usuario_id, plan_id, estado, inicio, fin, origen) "
                    + "VALUES ('" + alumno + "', 'piano-mensual', 'CANCELADA', now(), now() + interval '1 day', 'MANUAL')"))
                    .as("cancelada sin fecha de cancelación").isTrue();
            db.sql("INSERT INTO " + S + "evento_pago (id_externo, tipo, huella_carga) VALUES ('evt_1', 'x', ?)")
                    .param("0".repeat(64)).update();
            assertThat(falla(db, "INSERT INTO " + S + "evento_pago (id_externo, tipo, huella_carga) VALUES ('evt_1', 'x', '"
                    + "0".repeat(64) + "')")).as("id externo repetido").isTrue();

            // vuelta atrás
            try (Connection c = fuente.getConnection()) {
                c.setSchema(ESQUEMA);
                ScriptUtils.executeSqlScript(c, new ClassPathResource("db/deshacer/V10__planes_y_suscripciones.sql"));
            }
            assertThat(version(db)).isEqualTo("9");
            for (String tabla : List.of("plan", "suscripcion", "evento_pago")) {
                assertThat(db.sql("SELECT to_regclass(?)::text").param(S + tabla).query(String.class).optional().orElse(null))
                        .as(tabla).isNull();
            }
            assertThat(totales(db)).isEqualTo(antes);

            // y se puede volver a aplicar
            Flyway.configure().dataSource(fuente).schemas(ESQUEMA).target("10").load().migrate();
            assertThat(version(db)).isEqualTo("10");
            assertThat(db.sql("SELECT count(*) FROM " + S + "plan").query(Long.class).single()).isEqualTo(3);
        } finally {
            db.sql("DROP SCHEMA IF EXISTS " + ESQUEMA + " CASCADE").update();
        }
    }

    private static List<Long> totales(JdbcClient db) {
        return List.of("usuario", "curso", "unidad", "clase", "material", "progreso").stream()
                .map(t -> db.sql("SELECT count(*) FROM " + S + t).query(Long.class).single()).toList();
    }

    private static String version(JdbcClient db) {
        return db.sql("SELECT version FROM " + S + "flyway_schema_history WHERE success AND version IS NOT NULL "
                + "ORDER BY installed_rank DESC LIMIT 1").query(String.class).single();
    }

    private static boolean falla(JdbcClient db, String sql) {
        try {
            db.sql(sql).update();
            return false;
        } catch (org.springframework.dao.DataAccessException e) {
            return true;
        }
    }
}
