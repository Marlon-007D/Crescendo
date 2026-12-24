package com.dacapo.pagos;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/**
 * Receptor de eventos de la pasarela, activado solo en este contexto (el mismo que SuscripcionesApiTest) con un
 * secreto aleatorio de application-test.yml: firma válida e inválida, hora, idempotencia y límites.
 */
@SpringBootTest(properties = {"spring.flyway.schemas=pruebas_suscripciones",
        "spring.datasource.hikari.schema=pruebas_suscripciones", "dacapo.pagos.webhook.activo=true"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EventosPagoApiTest {

    private static final String RUTA = "/api/pagos/eventos";

    @Autowired MockMvcTester mvc;
    @Autowired PagosPropiedades propiedades;
    @Autowired JdbcClient db;

    @Test
    void unEventoConFirmaValidaSeGuardaUnaSolaVezSinLaCarga() throws Exception {
        String id = "evt_" + UUID.randomUUID();
        byte[] cuerpo = evento(id, "suscripcion.creada", "\"cliente\":\"tarjeta-4242\"");
        MvcTestResult r = enviar(cuerpo, firma(cuerpo, Instant.now()));
        assertThat(r).hasStatusOk();
        assertThat(cuerpo(r)).contains("\"recibido\":true").contains("\"duplicado\":false");

        var fila = db.sql("SELECT tipo, huella_carga, procesado, procesado_en IS NULL FROM evento_pago WHERE id_externo = ?")
                .param(id).query((rs, n) -> new Object[] {rs.getString(1), rs.getString(2), rs.getBoolean(3), rs.getBoolean(4)})
                .single();
        assertThat(fila[0]).isEqualTo("suscripcion.creada");
        assertThat(fila[1]).isEqualTo(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cuerpo)));
        assertThat(fila[2]).isEqualTo(false);
        assertThat(fila[3]).isEqualTo(true);
        // de la carga no queda nada más que la huella
        assertThat(db.sql("SELECT count(*) FROM evento_pago WHERE id_externo = ? AND (tipo LIKE '%tarjeta%' OR huella_carga LIKE '%tarjeta%')")
                .param(id).query(Long.class).single()).isZero();

        // la pasarela lo reenvía (incluso con otra firma y otra hora): sin efecto
        MvcTestResult otra = enviar(cuerpo, firma(cuerpo, Instant.now().minusSeconds(30)));
        assertThat(otra).hasStatusOk();
        assertThat(cuerpo(otra)).contains("\"duplicado\":true");
        assertThat(contar(id)).isOne();
    }

    @Test
    void unaFirmaInvalidaNoGuardaNada() throws Exception {
        String id = "evt_" + UUID.randomUUID();
        byte[] cuerpo = evento(id, "pago.completado", null);
        Instant ahora = Instant.now();
        String otroSecreto = FirmaWebhook.firmar(cuerpo, UUID.randomUUID().toString().repeat(2).getBytes(StandardCharsets.UTF_8), ahora);
        byte[] alterado = evento(id, "pago.reembolsado", null);
        for (String f : new String[] {
                null, "", otroSecreto, firma(alterado, ahora), firma(cuerpo, ahora.minus(Duration.ofMinutes(10))),
                firma(cuerpo, ahora.plus(Duration.ofMinutes(10))), "ts=abc;h1=00", "h1=" + "a".repeat(64), "basura"}) {
            MvcTestResult r = enviar(cuerpo, f);
            assertThat(r).as(String.valueOf(f)).hasStatus(HttpStatus.UNAUTHORIZED).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        }
        assertThat(contar(id)).isZero();
    }

    @Test
    void conFirmaValidaElEventoTieneQueTraerIdYTipo() throws Exception {
        Instant ahora = Instant.now();
        for (String malo : new String[] {"{}", "no es json", "{\"event_id\":\"evt_1\"}", "{\"event_id\":42,\"event_type\":\"x\"}",
                "{\"event_id\":\"con espacio\",\"event_type\":\"x\"}",
                "{\"event_id\":\"" + "a".repeat(201) + "\",\"event_type\":\"x\"}", "[]"}) {
            byte[] cuerpo = malo.getBytes(StandardCharsets.UTF_8);
            assertThat(enviar(cuerpo, firma(cuerpo, ahora))).as(malo).hasStatus(HttpStatus.BAD_REQUEST);
        }
        byte[] enorme = ("{\"event_id\":\"evt_grande\",\"event_type\":\"x\",\"relleno\":\"" + "x".repeat(70_000) + "\"}")
                .getBytes(StandardCharsets.UTF_8);
        assertThat(enviar(enorme, firma(enorme, ahora))).hasStatus(HttpStatus.CONTENT_TOO_LARGE);
        assertThat(contar("evt_grande")).isZero();
    }

    @Test
    void unPagoCompletadoCreaLaSuscripcionUnaVezYElReembolsoLaCancela() throws Exception {
        String plan = "piano-paddle-" + UUID.randomUUID().toString().substring(0, 8);
        db.sql("INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden, precio_centavos) VALUES (?, 'guitarra', 'Mensual', 'MENSUAL', "
                + "(SELECT coalesce(max(orden), 0) + 1 FROM plan WHERE instrumento_slug = 'guitarra'), 2999)").param(plan).update();
        String usuario = registrar();
        String txn = "txn_" + UUID.randomUUID().toString().replace("-", "");
        String datos = "\"data\":{\"id\":\"" + txn + "\",\"status\":\"completed\",\"custom_data\":{\"usuario\":\"" + usuario
                + "\",\"plan\":\"" + plan + "\"}}";
        byte[] pago = evento("evt_" + UUID.randomUUID(), "transaction.completed", datos);
        assertThat(enviar(pago, firma(pago, Instant.now()))).hasStatusOk();
        assertThat(db.sql("SELECT count(*) FROM suscripcion WHERE referencia_externa = ? AND origen = 'PASARELA' AND estado = 'ACTIVA' "
                + "AND usuario_id = ?::uuid AND fin > now() + interval '27 days'").params(txn, usuario).query(Long.class).single()).isOne();
        // el mismo pago en otro evento (Paddle puede mandar más de uno): no crea otra
        byte[] otraVez = evento("evt_" + UUID.randomUUID(), "transaction.completed", datos);
        assertThat(enviar(otraVez, firma(otraVez, Instant.now()))).hasStatusOk();
        assertThat(db.sql("SELECT count(*) FROM suscripcion WHERE referencia_externa = ?").param(txn).query(Long.class).single()).isOne();

        // un segundo pago del mismo instrumento empieza cuando acaba el primero (renovar)
        String txn2 = "txn_" + UUID.randomUUID().toString().replace("-", "");
        byte[] segundo = evento("evt_" + UUID.randomUUID(), "transaction.completed", datos.replace(txn, txn2));
        assertThat(enviar(segundo, firma(segundo, Instant.now()))).hasStatusOk();
        assertThat(db.sql("SELECT (b.inicio = a.fin) FROM suscripcion a, suscripcion b WHERE a.referencia_externa = ? AND b.referencia_externa = ?")
                .params(txn, txn2).query(Boolean.class).single()).isTrue();

        // reembolso aprobado: cancela solo esa
        String ajuste = "\"data\":{\"id\":\"adj_1\",\"action\":\"refund\",\"status\":\"approved\",\"transaction_id\":\"" + txn2 + "\"}";
        byte[] reembolso = evento("evt_" + UUID.randomUUID(), "adjustment.updated", ajuste);
        assertThat(enviar(reembolso, firma(reembolso, Instant.now()))).hasStatusOk();
        assertThat(db.sql("SELECT estado FROM suscripcion WHERE referencia_externa = ?").param(txn2).query(String.class).single())
                .isEqualTo("CANCELADA");
        assertThat(db.sql("SELECT estado FROM suscripcion WHERE referencia_externa = ?").param(txn).query(String.class).single())
                .isEqualTo("ACTIVA");
        // un reembolso pendiente no hace nada
        byte[] pendiente = evento("evt_" + UUID.randomUUID(), "adjustment.created", ajuste.replace("approved", "pending_approval").replace(txn2, txn));
        assertThat(enviar(pendiente, firma(pendiente, Instant.now()))).hasStatusOk();
        assertThat(db.sql("SELECT estado FROM suscripcion WHERE referencia_externa = ?").param(txn).query(String.class).single())
                .isEqualTo("ACTIVA");

        // un pago sin cuenta válida se guarda sin procesar, para revisarlo a mano
        String evt = "evt_" + UUID.randomUUID();
        byte[] raro = evento(evt, "transaction.completed", datos.replace(usuario, UUID.randomUUID().toString()).replace(txn, "txn_raro" + uno()));
        assertThat(enviar(raro, firma(raro, Instant.now()))).hasStatusOk();
        assertThat(db.sql("SELECT procesado FROM evento_pago WHERE id_externo = ?").param(evt).query(Boolean.class).single()).isFalse();
    }

    private String registrar() throws Exception {
        String correo = "pago-" + UUID.randomUUID().toString().substring(0, 8) + "@dacapo.test";
        MvcTestResult r = mvc.post().uri("/api/auth/registro").contentType(MediaType.APPLICATION_JSON)
                .with(req -> { req.setRemoteAddr("10.41." + (int) (Math.random() * 250) + "." + (int) (1 + Math.random() * 250)); return req; })
                .content("{\"correo\":\"" + correo + "\",\"clave\":\"Prueba-" + UUID.randomUUID() + "\",\"nombre\":\"Alumno de pago\"}")
                .exchange();
        assertThat(r).hasStatus(HttpStatus.CREATED);
        return tools.jackson.databind.json.JsonMapper.builder().build().readTree(r.getResponse().getContentAsString())
                .get("usuario").get("id").asString();
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private String firma(byte[] cuerpo, Instant hora) {
        return FirmaWebhook.firmar(cuerpo, propiedades.webhook().clave(), hora);
    }

    private long contar(String id) {
        return db.sql("SELECT count(*) FROM evento_pago WHERE id_externo = ?").param(id).query(Long.class).single();
    }

    private static byte[] evento(String id, String tipo, String extra) {
        return ("{\"event_id\":\"" + id + "\",\"event_type\":\"" + tipo + "\"" + (extra == null ? "" : "," + extra) + "}")
                .getBytes(StandardCharsets.UTF_8);
    }

    private MvcTestResult enviar(byte[] cuerpo, String firma) {
        var b = mvc.post().uri(RUTA).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        if (firma != null) b = b.header(FirmaWebhook.CABECERA, firma);
        return b.exchange();
    }

    private static String cuerpo(MvcTestResult r) throws Exception {
        return r.getResponse().getContentAsString(StandardCharsets.UTF_8);
    }
}
