package com.dacapo.pagos;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/** Con la configuración por defecto (desactivado) el receptor no existe, aunque la firma sea buena. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EventosPagoDesactivadoTest {

    @Autowired MockMvcTester mvc;
    @Autowired PagosPropiedades propiedades;
    @Autowired JdbcClient db;

    @Test
    void desactivadoResponde404YNoGuardaNada() {
        assertThat(propiedades.webhook().activo()).isFalse();
        byte[] cuerpo = "{\"id\":\"evt_desactivado\",\"tipo\":\"pago.completado\"}".getBytes(StandardCharsets.UTF_8);
        String firma = FirmaWebhook.firmar(cuerpo, propiedades.webhook().clave(), Instant.now());
        assertThat(mvc.post().uri("/api/pagos/eventos").contentType(MediaType.APPLICATION_JSON).content(cuerpo)
                .header(FirmaWebhook.CABECERA, firma).exchange()).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(db.sql("SELECT count(*) FROM evento_pago").query(Long.class).single()).isZero();
    }
}
