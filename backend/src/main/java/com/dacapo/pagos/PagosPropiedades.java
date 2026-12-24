package com.dacapo.pagos;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Pasarela de pago (prefijo dacapo.pagos). Todavía no hay ninguna conectada: el receptor de eventos está
 * desactivado salvo que DACAPO_PAGOS_WEBHOOK_ACTIVO=true, y entonces exige un secreto de al menos 32 bytes
 * (DACAPO_PAGOS_WEBHOOK_SECRETO, solo por variable de entorno o backend/.env; ver docs/despliegue.md).
 */
@ConfigurationProperties("dacapo.pagos")
public record PagosPropiedades(Webhook webhook, Paddle paddle) {

    /**
     * Paddle Billing (Merchant of Record): cobra con tarjeta de crédito o débito, PayPal, Apple Pay y Google Pay.
     *
     * @param apiKey      clave de la API (solo en el servidor; vacía = pagos en línea desactivados)
     * @param tokenCliente token de cliente para Paddle.js (público por diseño)
     * @param entorno     sandbox (pruebas, por defecto) o live
     * @param apiUrl      base de la API; vacía = la de ese entorno (las pruebas ponen un servidor local)
     */
    public record Paddle(String apiKey, String tokenCliente, String entorno, String apiUrl) {

        public Paddle {
            apiKey = apiKey == null ? "" : apiKey.strip();
            tokenCliente = tokenCliente == null ? "" : tokenCliente.strip();
            entorno = entorno == null || entorno.isBlank() ? "sandbox" : entorno.strip();
            if (!entorno.equals("sandbox") && !entorno.equals("live")) {
                throw new IllegalStateException("DACAPO_PADDLE_ENTORNO tiene que ser sandbox o live.");
            }
            apiUrl = apiUrl == null || apiUrl.isBlank()
                    ? (entorno.equals("live") ? "https://api.paddle.com" : "https://sandbox-api.paddle.com")
                    : apiUrl.strip();
        }

        /** Hay clave y token: se puede abrir el cobro. */
        public boolean activo() {
            return !apiKey.isEmpty() && !tokenCliente.isEmpty();
        }
    }

    /**
     * @param activo     si se aceptan eventos en POST /api/pagos/eventos (si no, 404)
     * @param secreto    secreto compartido con la pasarela para la firma HMAC-SHA256
     * @param tolerancia diferencia máxima entre la hora de la firma y la del servidor (contra reenvíos)
     */
    public record Webhook(boolean activo, String secreto, Duration tolerancia) {

        static final int SECRETO_MINIMO = 32;

        public Webhook {
            secreto = secreto == null ? "" : secreto;
            tolerancia = tolerancia == null ? Duration.ofMinutes(5) : tolerancia;
            if (activo && secreto.getBytes(StandardCharsets.UTF_8).length < SECRETO_MINIMO) {
                // sin el valor: solo qué falta
                throw new IllegalStateException("Con DACAPO_PAGOS_WEBHOOK_ACTIVO=true hace falta "
                        + "DACAPO_PAGOS_WEBHOOK_SECRETO de al menos " + SECRETO_MINIMO + " caracteres.");
            }
            if (tolerancia.isNegative() || tolerancia.isZero() || tolerancia.compareTo(Duration.ofMinutes(30)) > 0) {
                throw new IllegalStateException("DACAPO_PAGOS_WEBHOOK_TOLERANCIA tiene que estar entre 1 s y 30 min.");
            }
        }

        byte[] clave() {
            return secreto.getBytes(StandardCharsets.UTF_8);
        }
    }

    public PagosPropiedades {
        webhook = webhook == null ? new Webhook(false, "", null) : webhook;
        paddle = paddle == null ? new Paddle("", "", null, null) : paddle;
    }
}
