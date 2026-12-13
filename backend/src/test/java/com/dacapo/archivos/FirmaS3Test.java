package com.dacapo.archivos;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * La firma SigV4 contra la batería de pruebas oficial de AWS (aws-c-auth, tests/aws-signing-test-suite/v4).
 * Las claves son las de ejemplo de esa batería, públicas y sin valor.
 */
class FirmaS3Test {

    private static final String ACCESO = "AKIDEXAMPLE";
    private static final String SECRETA = "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY";
    private static final Instant MOMENTO = Instant.parse("2015-08-30T12:36:00Z");
    private final FirmaS3 firma = new FirmaS3(ACCESO, SECRETA, "us-east-1", "service");

    @Test
    void getVanilla() {
        var cabeceras = new LinkedHashMap<String, String>();
        cabeceras.put("Host", "example.amazonaws.com");
        cabeceras.put("X-Amz-Date", "20150830T123600Z");
        assertThat(firma.autorizacion("GET", "/", "", cabeceras, FirmaS3.SIN_CUERPO, MOMENTO)).isEqualTo(
                "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, "
                        + "SignedHeaders=host;x-amz-date, "
                        + "Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31");
    }

    @Test
    void postConCuerpoFirmado() {
        byte[] cuerpo = "Param1=value1".getBytes(StandardCharsets.US_ASCII);
        String hash = FirmaS3.sha256(cuerpo);
        assertThat(hash).isEqualTo("9095672bbd1f56dfc5b65f3e153adc8731a4a654192329106275f4c7b24d0b6e");
        Map<String, String> cabeceras = Map.of(
                "Content-Type", "application/x-www-form-urlencoded",
                "Host", "example.amazonaws.com",
                "Content-Length", "13",
                "X-Amz-Content-Sha256", hash,
                "X-Amz-Date", "20150830T123600Z");
        assertThat(firma.autorizacion("POST", "/", "", cabeceras, hash, MOMENTO)).endsWith(
                "SignedHeaders=content-length;content-type;host;x-amz-content-sha256;x-amz-date, "
                        + "Signature=d3875051da38690788ef43de4db0d8f280229d82040bfac253562e56c3f20e0b");
    }

    @Test
    void codificaLosSegmentosComoPideS3() {
        assertThat(FirmaS3.codificar("a b+c/ñ~._-")).isEqualTo("a%20b%2Bc%2F%C3%B1~._-");
        assertThat(FirmaS3.fechaHora(MOMENTO)).isEqualTo("20150830T123600Z");
    }
}
