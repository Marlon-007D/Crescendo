package com.dacapo.archivos;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpRequest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Cómo arma las peticiones el cliente S3, sin red: dirección de ruta y cabeceras firmadas. */
class ClienteS3HttpTest {

    private static final Clock RELOJ = Clock.fixed(Instant.parse("2026-01-02T03:04:05Z"), ZoneOffset.UTC);

    @Test
    void conservaLaRutaDelEndpointYFirmaElCuerpo() {
        // estilo Supabase: el endpoint ya trae una ruta
        var c = new ClienteS3Http(new ArchivosPropiedades.S3("https://proyecto.example/storage/v1/s3/", "materiales-dacapo",
                "eu-west-1", "ACCESO-DE-PRUEBA", "SECRETA-DE-PRUEBA"), RELOJ);
        byte[] cuerpo = {1, 2, 3};
        HttpRequest r = c.peticion("PUT", "materiales/0f8fad5b-d9cb-469f-a165-70867728950e.pdf", cuerpo,
                Map.of("content-type", "application/pdf"));

        assertThat(r.uri().toString()).isEqualTo(
                "https://proyecto.example/storage/v1/s3/materiales-dacapo/materiales/0f8fad5b-d9cb-469f-a165-70867728950e.pdf");
        assertThat(r.method()).isEqualTo("PUT");
        assertThat(r.headers().firstValue("x-amz-date")).hasValue("20260102T030405Z");
        assertThat(r.headers().firstValue("x-amz-content-sha256")).hasValue(FirmaS3.sha256(cuerpo));
        String auth = r.headers().firstValue("Authorization").orElseThrow();
        assertThat(auth).startsWith("AWS4-HMAC-SHA256 Credential=ACCESO-DE-PRUEBA/20260102/eu-west-1/s3/aws4_request, ")
                .contains("SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=")
                .doesNotContain("SECRETA-DE-PRUEBA");
    }

    @Test
    void quitaEspaciosYVariasBarrasFinalesDelEndpoint() {
        var c = new ClienteS3Http(new ArchivosPropiedades.S3("  http://localhost:9000/ruta/// ", "b", "auto", "a", "s"), RELOJ);
        HttpRequest r = c.peticion("GET", "materiales/x.png", null, Map.of());
        assertThat(r.uri().toString()).isEqualTo("http://localhost:9000/ruta/b/materiales/x.png");
    }

    @Test
    void sinCuerpoFirmaElHashVacioYConservaElPuerto() {
        var c = new ClienteS3Http(new ArchivosPropiedades.S3("http://localhost:9000", "b", "auto", "a", "s"), RELOJ);
        HttpRequest r = c.peticion("GET", "materiales/x.png", null, Map.of());
        assertThat(r.uri().toString()).isEqualTo("http://localhost:9000/b/materiales/x.png");
        assertThat(r.headers().firstValue("x-amz-content-sha256")).hasValue(FirmaS3.SIN_CUERPO);
    }

    @Test
    void lasClavesNoSalenEnElTexto() {
        var s3 = new ArchivosPropiedades.S3("https://r2.example", "b", "auto", "ACCESO", "SECRETA");
        assertThat(s3.toString()).doesNotContain("ACCESO").doesNotContain("SECRETA");
    }
}
