package com.dacapo.seguridad;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

/**
 * Un cliente que llega directo, sin pasar por un proxy de confianza (aquí ninguna IP lo es): X-Forwarded-For
 * y X-Forwarded-Proto no cuentan, así que inventarlos no sirve para saltarse el límite por IP ni para
 * hacerse pasar por https.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.flyway.schemas=pruebas_sin_proxy", "spring.datasource.hikari.schema=pruebas_sin_proxy",
        "server.forward-headers-strategy=native",
        "server.tomcat.remoteip.internal-proxies=192\\.0\\.2\\.254", // nadie de los que conectan en la prueba
        "dacapo.seguridad.ingreso.max-por-ip=3"})
@ActiveProfiles("test")
class SinProxyTest {

    @LocalServerPort int puerto;

    @Test
    void inventarXForwardedForDesdeFueraNoCambiaLaIp() throws Exception {
        for (int i = 0; i < 3; i++) {
            assertThat(HttpReal.ingresoFallido(puerto, "X-Forwarded-For", "203.0.113." + (10 + i))).isEqualTo(401);
        }
        // otra IP inventada: sigue siendo la misma conexión, y ya se pasó
        assertThat(HttpReal.ingresoFallido(puerto, "X-Forwarded-For", "203.0.113.77")).isEqualTo(429);
    }

    @Test
    void inventarXForwardedProtoNoDaHsts() throws Exception {
        assertThat(HttpReal.get(puerto, "/api/catalogo", "X-Forwarded-Proto", "https").headers()
                .firstValue("Strict-Transport-Security")).isEmpty();
    }
}
