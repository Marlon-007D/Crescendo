package com.dacapo.seguridad;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.zip.GZIPInputStream;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

/**
 * Lo que hace application-prod.yml con un Tomcat de verdad: compresión, cabeceras de seguridad, actuator y el
 * proxy de confianza (aquí 127.0.0.1, que lo es por defecto). El límite de ingresos por IP baja a 3.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.flyway.schemas=pruebas_proxy", "spring.datasource.hikari.schema=pruebas_proxy",
        "server.forward-headers-strategy=native",
        "dacapo.seguridad.ingreso.max-por-ip=3", "management.endpoint.health.show-details=never"})
@ActiveProfiles("test")
class DetrasDelProxyTest {

    @LocalServerPort int puerto;

    @Test
    void elJsonSaleComprimidoSiElClienteLoAdmite() throws Exception {
        HttpResponse<byte[]> plano = HttpReal.get(puerto, "/api/catalogo");
        HttpResponse<byte[]> gzip = HttpReal.get(puerto, "/api/catalogo", "Accept-Encoding", "gzip");

        assertThat(plano.statusCode()).isEqualTo(200);
        assertThat(plano.headers().firstValue("Content-Encoding")).isEmpty();
        assertThat(gzip.headers().firstValue("Content-Encoding")).hasValue("gzip");
        assertThat(gzip.headers().firstValue("Content-Type").orElseThrow()).startsWith("application/json");
        byte[] descomprimido = new GZIPInputStream(new ByteArrayInputStream(gzip.body())).readAllBytes();
        assertThat(descomprimido).isEqualTo(plano.body());
        assertThat(gzip.body().length).isLessThan(plano.body().length / 2);
    }

    @Test
    void cabecerasDeSeguridadYHstsSoloPorHttps() throws Exception {
        HttpResponse<byte[]> http = HttpReal.get(puerto, "/api/catalogo");
        assertThat(http.headers().firstValue("X-Content-Type-Options")).hasValue("nosniff");
        assertThat(http.headers().firstValue("Referrer-Policy")).hasValue("no-referrer");
        assertThat(http.headers().firstValue("Permissions-Policy").orElseThrow()).contains("camera=()").contains("microphone=()");
        assertThat(http.headers().firstValue("Content-Security-Policy")).hasValue("default-src 'none'; frame-ancestors 'none'");
        assertThat(http.headers().firstValue("Strict-Transport-Security")).isEmpty();

        // el proxy dice que el cliente llegó por https: entonces sí HSTS
        HttpResponse<byte[]> https = HttpReal.get(puerto, "/api/catalogo", "X-Forwarded-Proto", "https");
        assertThat(https.headers().firstValue("Strict-Transport-Security"))
                .hasValue("max-age=31536000 ; includeSubDomains");
    }

    @Test
    void laIpEsLaQueAnadeElProxyAunqueElClienteInventeOtras() throws Exception {
        String cliente = "198.51.100." + (1 + (int) (Math.random() * 200));
        // el cliente escribe lo que quiere delante; el proxy añade al final la IP real
        for (int i = 0; i < 3; i++) {
            String inventada = "203.0.113." + i + ", 192.0.2." + i;
            assertThat(HttpReal.ingresoFallido(puerto, "X-Forwarded-For", inventada + ", " + cliente)).isEqualTo(401);
        }
        assertThat(HttpReal.ingresoFallido(puerto, "X-Forwarded-For", "203.0.113.99, " + cliente)).isEqualTo(429);
        // otro cliente real (otra IP añadida por el proxy) no paga por el anterior
        assertThat(HttpReal.ingresoFallido(puerto, "X-Forwarded-For", cliente + ", 198.51.100.250")).isEqualTo(401);
    }

    @Test
    void actuatorSoloEnsenaHealthSinDetalles() throws Exception {
        HttpResponse<byte[]> health = HttpReal.get(puerto, "/actuator/health");
        assertThat(health.statusCode()).isEqualTo(200);
        // estado y grupos de sondas (liveness, readiness); nada de la base, el disco ni las versiones
        assertThat(new String(health.body(), StandardCharsets.UTF_8)).contains("\"status\":\"UP\"")
                .doesNotContain("components").doesNotContain("details").doesNotContain("db");
        for (String ruta : new String[] {"/actuator", "/actuator/env", "/actuator/beans", "/actuator/heapdump"}) {
            assertThat(HttpReal.get(puerto, ruta).statusCode()).as(ruta).isIn(401, 404);
        }
    }

    @Test
    void losErroresNoLlevanTrazas() throws Exception {
        HttpResponse<byte[]> r = HttpReal.get(puerto, "/api/materiales/" + UUID.randomUUID() + "/archivo");
        String cuerpo = new String(r.body(), StandardCharsets.UTF_8);
        assertThat(r.statusCode()).isEqualTo(404);
        assertThat(cuerpo).contains("\"status\":404").doesNotContain("trace").doesNotContain("Exception")
                .doesNotContain("at com.");
    }
}
