package com.dacapo.pagos;

import com.dacapo.cuentas.Actores;
import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.suscripciones.PagosPasarela;
import com.dacapo.suscripciones.PagosPasarela.PlanCobrable;
import com.dacapo.web.ErrorApi;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * POST /api/pagos/cobro: abre el cobro de un plan en Paddle. El backend crea la transacción con el precio de la
 * tabla plan (precio no del catálogo de Paddle: se cambia en /admin/planes) y pone en custom_data la cuenta y el
 * plan, que vuelven en el evento transaction.completed. El navegador solo recibe el id de la transacción y el
 * token de cliente para abrir Paddle.js: nunca la clave de la API, y nunca marca nada como pagado.
 */
@RestController
class CobroControlador {

    private static final Logger log = LoggerFactory.getLogger(CobroControlador.class);
    private static final Duration ESPERA = Duration.ofSeconds(15);

    record PedirCobro(@NotBlank(message = "Elige un plan.") @Size(max = 40, message = "Ese plan no existe.") String plan) {}

    /** Lo justo para abrir el pago en el navegador. */
    record Cobro(String transaccion, String tokenCliente, String entorno) {}

    private final PagosPropiedades propiedades;
    private final PagosPasarela pagos;
    private final Actores actores;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(ESPERA).build();

    CobroControlador(PagosPropiedades propiedades, PagosPasarela pagos, Actores actores, JsonMapper json) {
        this.propiedades = propiedades;
        this.pagos = pagos;
        this.actores = actores;
        this.json = json;
    }

    @PostMapping("/api/pagos/cobro")
    Cobro cobro(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PedirCobro p) {
        Actor a = actores.activo(jwt).orElseThrow(
                () -> new ErrorApi(HttpStatus.UNAUTHORIZED, "Necesitas ingresar", "Inicia sesión otra vez."));
        PagosPropiedades.Paddle paddle = propiedades.paddle();
        if (!paddle.activo()) {
            throw new ErrorApi(HttpStatus.SERVICE_UNAVAILABLE, "Pagos no disponibles",
                    "El pago en línea todavía no está activo. Escríbenos y te activamos el plan a mano.");
        }
        PlanCobrable plan = pagos.cobrable(p.plan()).orElseThrow(() -> new ErrorApi(HttpStatus.CONFLICT, "No disponible",
                "Ese plan no se puede pagar todavía: no se ofrece o no tiene precio."));
        String transaccion = crearTransaccion(paddle, plan, a);
        log.info("Cobro abierto: transacción {} (plan {}) para la cuenta {}", transaccion, plan.id(), a.id());
        return new Cobro(transaccion, paddle.tokenCliente(), paddle.entorno());
    }

    /** Cuerpo de POST /transactions con un precio y un producto que no están en el catálogo de Paddle. */
    static Map<String, Object> cuerpoTransaccion(PlanCobrable plan, String usuario) {
        String nombre = "Da Capo · " + capital(plan.instrumento()) + " " + plan.nombre().toLowerCase();
        Map<String, Object> precio = Map.of(
                "description", nombre + " (" + plan.meses() + (plan.meses() == 1 ? " mes)" : " meses)"),
                "name", plan.nombre(),
                "unit_price", Map.of("amount", Long.toString(plan.precioCentavos()), "currency_code", plan.moneda()),
                "product", Map.of("name", nombre, "tax_category", "standard"));
        return Map.of(
                "items", List.of(Map.of("quantity", 1, "price", precio)),
                "currency_code", plan.moneda(),
                "custom_data", Map.of("usuario", usuario, "plan", plan.id()));
    }

    private String crearTransaccion(PagosPropiedades.Paddle paddle, PlanCobrable plan, Actor a) {
        try {
            HttpRequest peticion = HttpRequest.newBuilder(URI.create(paddle.apiUrl() + "/transactions"))
                    .timeout(ESPERA)
                    .header("Authorization", "Bearer " + paddle.apiKey())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(cuerpoTransaccion(plan, a.id().toString()))))
                    .build();
            HttpResponse<String> r = http.send(peticion, HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() / 100 == 2) {
                JsonNode id = json.readTree(r.body()).path("data").path("id");
                if (id.isString() && id.asString().matches("txn_[a-z0-9]{1,60}")) return id.asString();
            }
            log.warn("Paddle no creó la transacción (HTTP {})", r.statusCode());
        } catch (IOException | JacksonException e) {
            log.warn("Paddle no respondió al crear la transacción: {}", e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        throw new ErrorApi(HttpStatus.BAD_GATEWAY, "Pago no disponible",
                "No hemos podido abrir el pago. Inténtalo de nuevo en unos minutos.");
    }

    private static String capital(String s) {
        return s == null || s.isEmpty() ? "" : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
