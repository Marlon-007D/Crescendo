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
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * POST /api/pagos/eventos: recepción de eventos (webhooks) de la pasarela de pago, preparada pero sin activar
 * ni conectar a ninguna plataforma. Desactivada (dacapo.pagos.webhook.activo=false, lo normal hoy) responde 404
 * como cualquier ruta que no existe. Activa:
 * <ol>
 *   <li>lee el cuerpo exacto (como mucho 64 KB; si no, 413);</li>
 *   <li>comprueba la firma de la cabecera {@value FirmaWebhook#CABECERA} antes de mirar nada más (401 si falta,
 *       está mal, no coincide o es de otra hora);</li>
 *   <li>lee del JSON solo "id" (id del evento en la pasarela) y "tipo" (400 si faltan o no valen);</li>
 *   <li>lo guarda una sola vez por id: si la pasarela lo reenvía, responde 200 con duplicado=true y no hace
 *       nada más (idempotencia).</li>
 * </ol>
 * No se guarda la carga, solo su huella SHA-256: ningún dato de pago ni de tarjeta. Todavía no se procesa
 * (procesado=false): al elegir la plataforma, aquí se creará o actualizará la suscripción (origen PASARELA).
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

    EventosPagoControlador(PagosPropiedades propiedades, EventosPago eventos, JsonMapper json, Clock reloj) {
        this.propiedades = propiedades;
        this.eventos = eventos;
        this.json = json;
        this.reloj = reloj;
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
        String id = texto(evento, "id", 200);
        String tipo = texto(evento, "tipo", 100);
        if (id == null || tipo == null) throw invalido("El evento necesita \"id\" (hasta 200) y \"tipo\" (hasta 100).");

        boolean nuevo = eventos.registrar(id, tipo, sha256(cuerpo));
        log.info("Evento de pago {} ({}) {}", id, tipo, nuevo ? "recibido" : "repetido: sin efecto");
        return new Recibido(true, !nuevo);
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
