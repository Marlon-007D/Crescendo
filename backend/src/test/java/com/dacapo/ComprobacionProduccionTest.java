package com.dacapo;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.ComprobacionProduccion.ConfiguracionIncompleta;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.diagnostics.FailureAnalysis;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mock.env.MockEnvironment;

/** Perfil prod: qué falta o no vale, sin enseñar valores, y lo que fija application-prod.yml. */
class ComprobacionProduccionTest {

    private static final String SECRETO = "valor-que-no-debe-salir";

    private static MockEnvironment completo() {
        return new MockEnvironment()
                .withProperty("DACAPO_DB_URL", "jdbc:postgresql://db.example:5432/dacapo")
                .withProperty("DACAPO_DB_USUARIO", "dacapo")
                .withProperty("DACAPO_DB_CLAVE", SECRETO)
                .withProperty("DACAPO_JWT_SECRETO", SECRETO)
                .withProperty("DACAPO_CORS_ORIGENES", "https://www.example.org")
                .withProperty("DACAPO_FRONTEND_URL", "https://www.example.org")
                .withProperty("DACAPO_ALMACEN", "local")
                .withProperty("DACAPO_ARCHIVOS_DIR", "/datos/almacen");
    }

    @Test
    void conTodoNoHayProblemas() {
        assertThat(ComprobacionProduccion.problemas(completo())).isEmpty();
    }

    @Test
    void diceQueFaltaYParaQueSinValores() {
        MockEnvironment env = new MockEnvironment();
        env.withProperty("DACAPO_DB_CLAVE", SECRETO).withProperty("DACAPO_ALMACEN", "s3")
                .withProperty("DACAPO_S3_BUCKET", "privado");
        List<String> p = ComprobacionProduccion.problemas(env);
        assertThat(p).contains("Falta DACAPO_DB_URL (dirección JDBC de PostgreSQL).",
                "Falta DACAPO_JWT_SECRETO (secreto con que se firman las sesiones).",
                "Falta DACAPO_S3_CLAVE_SECRETA (clave secreta de acceso a S3).");
        assertThat(p).noneMatch(x -> x.contains("DACAPO_DB_CLAVE") || x.contains("DACAPO_S3_BUCKET"));
        assertThat(String.join(" ", p)).doesNotContain(SECRETO).doesNotContain("privado");
    }

    @Test
    void rechazaValoresInseguros() {
        MockEnvironment env = completo().withProperty("DACAPO_CORS_ORIGENES", "http://www.example.org")
                .withProperty("DACAPO_FRONTEND_URL", "ftp://x").withProperty("DACAPO_DB_URL", "jdbc:mysql://x/y")
                .withProperty("dacapo.seguridad.cookie.same-site", "None");
        assertThat(ComprobacionProduccion.problemas(env)).hasSize(4);
        assertThat(ComprobacionProduccion.problemas(completo().withProperty("DACAPO_CORS_ORIGENES",
                "https://www.example.org/"))).hasSize(1);
        assertThat(ComprobacionProduccion.problemas(completo().withProperty("DACAPO_ALMACEN", "ftp")))
                .containsExactly("DACAPO_ALMACEN tiene que ser \"local\" o \"s3\".");
        // para probar el perfil en el propio equipo
        assertThat(ComprobacionProduccion.problemas(completo().withProperty("DACAPO_CORS_ORIGENES",
                "http://localhost:4300").withProperty("DACAPO_FRONTEND_URL", "http://localhost:4300"))).isEmpty();
    }

    @Test
    void elAvisoAlNoArrancarEsClaro() {
        FailureAnalysis a = new FallaConfiguracion().analyze(new ConfiguracionIncompleta(
                List.of("Falta DACAPO_DB_URL (dirección JDBC de PostgreSQL).")));
        assertThat(a.getDescription()).isEqualTo(
                "El perfil prod no puede arrancar:\n  - Falta DACAPO_DB_URL (dirección JDBC de PostgreSQL).");
        assertThat(a.getAction()).contains("docs/despliegue.md");
    }

    @Test
    void elPerfilProdFijaProxyCookieYSalud() throws Exception {
        List<PropertySource<?>> yml = new YamlPropertySourceLoader().load("prod",
                new ClassPathResource("application-prod.yml"));
        PropertySource<?> prod = yml.getFirst();
        assertThat(prod.getProperty("server.forward-headers-strategy")).hasToString("native");
        assertThat(prod.getProperty("dacapo.seguridad.cookie.secure")).hasToString("true");
        assertThat(prod.getProperty("dacapo.seguridad.cookie.same-site")).hasToString("Strict");
        assertThat(prod.getProperty("management.endpoint.health.show-details")).hasToString("never");
    }
}
