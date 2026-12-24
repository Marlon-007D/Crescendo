package com.dacapo.pagos;

import com.dacapo.web.ErrorApi;
import com.dacapo.web.NoEncontrado;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.dacapo.suscripciones.PagosPasarela;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * POST /api/pagos/eventos: eventos (webhooks) de Paddle Billing. Desactivada (dacapo.pagos.webhook.activo=false, lo normal hoy) responde 404
 * como cualquier ruta que no existe. Activa:
 * <ol>
 *   <li>lee el cuerpo exacto (como mucho 64 KB; si no, 413);</li>
 *   <li>comprueba la firma de la cabecera {@value FirmaWebhook#CABECERA} antes de mirar nada más (401 si falta,
 *       está mal, no coincide o es de otra hora);</li>
 *   <li>lee del JSON "event_id" y "event_type" (400 si faltan o no valen);</li>
 *   <li>lo guarda una sola vez por id: si la pasarela lo reenvía, responde 200 con duplicado=true y no hace
 *       nada más (idempotencia).</li>
 * </ol>
 * Después, la primera vez: transaction.completed crea la suscripción del periodo pagado (PagosPasarela) con
 * la cuenta y el plan que el backend puso en custom_data al abrir el cobro; adjustment.created o .updated con un
 * reembolso aprobado la cancela. Los demás tipos se guardan sin procesar. No se guarda la carga, solo su huella
 * SHA-256: ningún dato de pago ni de tarjeta.
 */
@RestController
class EventosPagoControlador {

    private static final Logger log = LoggerFactory.getLogger(EventosPagoControlador.class);
    static final int MAXIMO = 64 * 1024;

    /** Respuesta: recibido, y si era un reenvío de uno que ya estaba. */
    record Recibido(boolean recibido, boolean duplicado) {}

    private final PagosPropiedades propiedades;
    private final EventosPago eventos;
    private final JsonMapper json;
    private final Clock reloj;
    private final PagosPasarela pagos;

    EventosPagoControlador(PagosPropiedades propiedades, EventosPago eventos, JsonMapper json, Clock reloj,
            PagosPasarela pagos) {
        this.propiedades = propiedades;
        this.eventos = eventos;
        this.json = json;
        this.reloj = reloj;
        this.pagos = pagos;
    }

    @PostMapping("/api/pagos/eventos")
    Recibido recibir(HttpServletRequest peticion) throws IOException {
        PagosPropiedades.Webhook w = propiedades.webhook();
        if (!w.activo()) throw new NoEncontrado("No existe /api/pagos/eventos.");
        if (peticion.getContentLengthLong() > MAXIMO) throw demasiadoGrande();
        byte[] cuerpo = peticion.getInputStream().readNBytes(MAXIMO + 1);
        if (cuerpo.length > MAXIMO) throw demasiadoGrande();

        FirmaWebhook.Resultado firma = FirmaWebhook.comprobar(peticion.getHeader(FirmaWebhook.CABECERA), cuerpo,
                w.clave(), reloj.instant(), w.tolerancia());
        if (firma != FirmaWebhook.Resultado.VALIDA) {
            log.warn("Evento de pago rechazado: firma {}", firma);
            throw new ErrorApi(HttpStatus.UNAUTHORIZED, "Firma no válida", "La firma del evento no es válida.");
        }

        JsonNode evento;
        try {
            evento = json.readTree(cuerpo);
        } catch (JacksonException e) {
            throw invalido("El cuerpo no es un JSON válido.");
        }
        String id = texto(evento, "event_id", 200);
        String tipo = texto(evento, "event_type", 100);
        if (id == null || tipo == null) {
            throw invalido("El evento necesita \"event_id\" (hasta 200) y \"event_type\" (hasta 100).");
        }

        boolean nuevo = eventos.registrar(id, tipo, sha256(cuerpo));
        log.info("Evento de pago {} ({}) {}", id, tipo, nuevo ? "recibido" : "repetido: sin efecto");
        if (nuevo && procesar(tipo, evento.get("data"))) eventos.marcarProcesado(id);
        return new Recibido(true, !nuevo);
    }

    /** true si el evento hizo algo (o ya estaba hecho); false si no es de los que se procesan. */
    private boolean procesar(String tipo, JsonNode data) {
        if (data == null || !data.isObject()) return false;
        switch (tipo) {
            case "transaction.completed" -> {
                String referencia = texto(data, "id", 200);
                JsonNode custom = data.get("custom_data");
                UUID usuario = uuid(custom == null ? null : texto(custom, "usuario", 36));
                String plan = custom == null ? null : texto(custom, "plan", 40);
                if (referencia == null) return false;
                return pagos.pagoCompletado(referencia, usuario, plan) != PagosPasarela.Resultado.DATOS_INVALIDOS;
            }
            case "adjustment.created", "adjustment.updated" -> {
                String referencia = texto(data, "transaction_id", 200);
                if (referencia == null || !"refund".equals(texto(data, "action", 40))
                        || !"approved".equals(texto(data, "status", 40))) {
                    return false;
                }
                pagos.reembolso(referencia);
                return true;
            }
            default -> {
                return false;
            }
        }
    }

    private static UUID uuid(String s) {
        if (s == null) return null;
        try {
            return UUID.fromString(s);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** Texto visible ASCII sin espacios (ids y tipos de evento), de 1 a max caracteres; null si no lo es. */
    private static String texto(JsonNode evento, String campo, int max) {
        JsonNode n = evento == null ? null : evento.get(campo);
        if (n == null || !n.isString()) return null;
        String s = n.asString();
        if (s.isEmpty() || s.length() > max) return null;
        for (int i = 0; i < s.length(); i++) if (s.charAt(i) <= ' ' || s.charAt(i) > '~') return null;
        return s;
    }

    private static String sha256(byte[] cuerpo) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cuerpo));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible", e);
        }
    }

    private static ErrorApi demasiadoGrande() {
        return new ErrorApi(HttpStatus.CONTENT_TOO_LARGE, "Evento demasiado grande", "El evento pasa de 64 KB.");
    }

    private static ErrorApi invalido(String detalle) {
        return new ErrorApi(HttpStatus.BAD_REQUEST, "Evento no válido", detalle);
    }
}
