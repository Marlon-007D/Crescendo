package com.dacapo.pagos;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.pagos.FirmaWebhook.Resultado;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Firma HMAC-SHA256 de los eventos: formato, hora, varias firmas y comparación. */
class FirmaWebhookTest {

    private static final byte[] SECRETO = UUID.randomUUID().toString().repeat(2).getBytes(StandardCharsets.UTF_8);
    private static final byte[] CUERPO = "{\"id\":\"evt_1\",\"tipo\":\"x\"}".getBytes(StandardCharsets.UTF_8);
    private static final Duration CINCO = Duration.ofMinutes(5);

    @Test
    void aceptaLaSuyaYRechazaOtroSecretoOtroCuerpoUOtraHora() {
        Instant ahora = Instant.parse("2026-12-13T12:00:00Z");
        String buena = FirmaWebhook.firmar(CUERPO, SECRETO, ahora);
        assertThat(FirmaWebhook.comprobar(buena, CUERPO, SECRETO, ahora, CINCO)).isEqualTo(Resultado.VALIDA);
        assertThat(FirmaWebhook.comprobar(buena, CUERPO, SECRETO, ahora.plus(Duration.ofMinutes(4)), CINCO)).isEqualTo(Resultado.VALIDA);
        assertThat(FirmaWebhook.comprobar(buena, CUERPO, SECRETO, ahora.plus(Duration.ofMinutes(6)), CINCO))
                .isEqualTo(Resultado.FUERA_DE_HORA);
        assertThat(FirmaWebhook.comprobar(buena, "{}".getBytes(StandardCharsets.UTF_8), SECRETO, ahora, CINCO))
                .isEqualTo(Resultado.NO_COINCIDE);
        assertThat(FirmaWebhook.comprobar(buena, CUERPO, "otro".repeat(10).getBytes(StandardCharsets.UTF_8), ahora, CINCO))
                .isEqualTo(Resultado.NO_COINCIDE);
    }

    @Test
    void admiteVariasFirmasParaCambiarDeSecreto() {
        Instant ahora = Instant.now();
        String buena = FirmaWebhook.firmar(CUERPO, SECRETO, ahora);
        String conOtra = buena.replace(",v1=", ",v1=" + "0".repeat(64) + ",v1=");
        assertThat(FirmaWebhook.comprobar(conOtra, CUERPO, SECRETO, ahora, CINCO)).isEqualTo(Resultado.VALIDA);
        assertThat(FirmaWebhook.comprobar(buena + ",v0=antigua", CUERPO, SECRETO, ahora, CINCO)).isEqualTo(Resultado.VALIDA);
    }

    @Test
    void unaCabeceraMalFormadaNoSeAcepta() {
        Instant ahora = Instant.now();
        String t = "t=" + ahora.getEpochSecond();
        String v1 = ",v1=" + "a".repeat(64);
        for (String mala : new String[] {null, "", "t=", t, "v1=" + "a".repeat(64), t + ",v1=abc", t + ",v1=" + "z".repeat(64),
                "t=-5" + v1, "t=12a" + v1, t + "," + t + v1, "=x," + t + v1, t + ",sinigual" + v1, "x".repeat(2000)}) {
            assertThat(FirmaWebhook.comprobar(mala, CUERPO, SECRETO, ahora, CINCO)).as(String.valueOf(mala))
                    .isEqualTo(Resultado.MAL_FORMADA);
        }
    }
}
