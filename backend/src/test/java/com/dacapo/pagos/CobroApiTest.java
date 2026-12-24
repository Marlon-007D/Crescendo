package com.dacapo.pagos;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Abrir el cobro con Paddle contra un servidor local que hace de API de Paddle (ninguna petición sale a
 * internet): qué se manda, qué recibe el navegador y los casos en que no se puede pagar.
 */
@SpringBootTest(properties = {"spring.flyway.schemas=pruebas_pagos", "spring.datasource.hikari.schema=pruebas_pagos",
        "dacapo.pagos.paddle.api-key=clave-de-prueba", "dacapo.pagos.paddle.token-cliente=test_token_cliente"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CobroApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicReference<String> RECIBIDO = new AtomicReference<>();
    private static final AtomicReference<String> AUTORIZACION = new AtomicReference<>();
    private static final AtomicReference<Integer> RESPUESTA = new AtomicReference<>(201);
    private static final HttpServer PADDLE = arrancar();

    @Autowired MockMvcTester mvc;
    @Autowired JdbcClient db;

    @DynamicPropertySource
    static void api(DynamicPropertyRegistry r) {
        r.add("dacapo.pagos.paddle.api-url", () -> "http://127.0.0.1:" + PADDLE.getAddress().getPort());
    }

    @AfterAll
    static void parar() {
        PADDLE.stop(0);
    }

    @Test
    void abreElCobroConElPrecioDeLaBaseYLaCuentaEnCustomData() throws Exception {
        String plan = planConPrecio(2999, true);
        String[] cuenta = registrar();
        RESPUESTA.set(201);
        MvcTestResult r = pedir(plan, cuenta[1]);
        assertThat(r).hasStatusOk();
        JsonNode cobro = JSON.readTree(r.getResponse().getContentAsString());
        assertThat(cobro.get("transaccion").asString()).isEqualTo("txn_01prueba");
        assertThat(cobro.get("tokenCliente").asString()).isEqualTo("test_token_cliente");
        assertThat(cobro.get("entorno").asString()).isEqualTo("sandbox");
        assertThat(r.getResponse().getContentAsString()).doesNotContain("clave-de-prueba");

        assertThat(AUTORIZACION.get()).isEqualTo("Bearer clave-de-prueba");
        JsonNode enviado = JSON.readTree(RECIBIDO.get());
        JsonNode precio = enviado.get("items").get(0).get("price");
        assertThat(precio.get("unit_price").get("amount").asString()).isEqualTo("2999");
        assertThat(precio.get("unit_price").get("currency_code").asString()).isEqualTo("USD");
        assertThat(precio.has("billing_cycle")).as("cobro único").isFalse();
        assertThat(enviado.get("custom_data").get("usuario").asString()).isEqualTo(cuenta[0]);
        assertThat(enviado.get("custom_data").get("plan").asString()).isEqualTo(plan);
    }

    @Test
    void noSeAbreSinSesionSinPrecioConPlanRetiradoOSiPaddleFalla() throws Exception {
        String[] cuenta = registrar();
        assertThat(pedir(planConPrecio(2999, true), null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(pedir(planConPrecio(0, true), cuenta[1])).hasStatus(HttpStatus.CONFLICT);
        assertThat(pedir(planConPrecio(2999, false), cuenta[1])).hasStatus(HttpStatus.CONFLICT);
        assertThat(pedir("no-existe", cuenta[1])).hasStatus(HttpStatus.CONFLICT);
        RESPUESTA.set(500);
        assertThat(pedir(planConPrecio(2999, true), cuenta[1])).hasStatus(HttpStatus.BAD_GATEWAY);
        RESPUESTA.set(201);
    }

    private MvcTestResult pedir(String plan, String token) {
        var b = mvc.post().uri("/api/pagos/cobro").contentType(MediaType.APPLICATION_JSON).content("{\"plan\":\"" + plan + "\"}");
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private String planConPrecio(long centavos, boolean activo) {
        String id = "piano-cobro-" + UUID.randomUUID().toString().substring(0, 8);
        db.sql("INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden, precio_centavos, activo) VALUES (?, 'piano', "
                + "'Mensual', 'MENSUAL', (SELECT coalesce(max(orden), 0) + 1 FROM plan WHERE instrumento_slug = 'piano'), ?, ?)")
                .params(id, centavos, activo).update();
        return id;
    }

    /** {id, token} de una cuenta ESTUDIANTE nueva. */
    private String[] registrar() throws Exception {
        String correo = "cobro-" + UUID.randomUUID().toString().substring(0, 8) + "@dacapo.test";
        MvcTestResult r = mvc.post().uri("/api/auth/registro").contentType(MediaType.APPLICATION_JSON)
                .with(req -> { req.setRemoteAddr("10.51." + (int) (Math.random() * 250) + "." + (int) (1 + Math.random() * 250)); return req; })
                .content("{\"correo\":\"" + correo + "\",\"clave\":\"Prueba-" + UUID.randomUUID() + "\",\"nombre\":\"Alumno de cobro\"}")
                .exchange();
        assertThat(r).hasStatus(HttpStatus.CREATED);
        JsonNode j = JSON.readTree(r.getResponse().getContentAsString());
        return new String[] {j.get("usuario").get("id").asString(), j.get("token").asString()};
    }

    private static HttpServer arrancar() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            s.createContext("/transactions", ex -> {
                RECIBIDO.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                AUTORIZACION.set(ex.getRequestHeaders().getFirst("Authorization"));
                byte[] cuerpo = "{\"data\":{\"id\":\"txn_01prueba\",\"status\":\"ready\"}}".getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(RESPUESTA.get(), cuerpo.length);
                ex.getResponseBody().write(cuerpo);
                ex.close();
            });
            s.start();
            return s;
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
