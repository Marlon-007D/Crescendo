package com.dacapo.suscripciones;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.seguridad.SeguridadPropiedades;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Planes y suscripciones contra el PostgreSQL local, en su propio esquema (con el receptor de eventos de pago
 * activo, que prueba EventosPagoApiTest en el mismo contexto). Cuentas de prueba @dacapo.test con contraseñas
 * aleatorias; cursos de piano "solo suscriptores" creados por cada prueba.
 */
@SpringBootTest(properties = {"spring.flyway.schemas=pruebas_suscripciones",
        "spring.datasource.hikari.schema=pruebas_suscripciones", "dacapo.pagos.webhook.activo=true"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SuscripcionesApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String VIDEO_ID = "aqz-KE-bpKQ";
    private static final String VIDEO = "https://www.youtube.com/watch?v=" + VIDEO_ID;
    private static final String MEET = "https://meet.google.com/abc-defg-hij";
    private static final byte[] PDF = "%PDF-1.4\n% material de prueba\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    @Autowired MockMvcTester mvc;
    @Autowired SeguridadPropiedades propiedades;
    @Autowired JdbcClient db;

    // --- planes ---------------------------------------------------------------------------------------

    @Test
    void losPlanesSalenDeLaBaseConElPrecioSinDefinirEnUsd() throws Exception {
        JsonNode planes = json(get("/api/planes", null), HttpStatus.OK).get("planes");
        List<JsonNode> piano = new ArrayList<>();
        // los de V10 (otras pruebas de este esquema añaden planes auxiliares)
        var deV10 = List.of("piano-mensual", "piano-trimestral", "piano-anual");
        for (JsonNode p : planes) if (deV10.contains(p.get("id").asString())) piano.add(p);
        assertThat(piano).extracting(p -> p.get("id").asString())
                .containsExactly("piano-mensual", "piano-trimestral", "piano-anual");
        assertThat(piano).extracting(p -> p.get("meses").asInt()).containsExactly(1, 3, 12);
        for (JsonNode p : piano) {
            assertThat(p.get("precioCentavos").asLong()).isZero();
            assertThat(p.get("inscripcionCentavos").asLong()).isZero();
            assertThat(p.get("moneda").asString()).isEqualTo("USD");
            assertThat(p.has("descuentoPorcentaje")).as("sin definir: no sale").isFalse();
            assertThat(p.has("activo")).as("solo en el panel").isFalse();
        }
    }

    // --- acceso al contenido ------------------------------------------------------------------------

    @Test
    void sinSuscripcionSoloSeAbreLaPrimeraClaseYNoLlegaNadaRestringido() throws Exception {
        Curso c = cursoDePiano("SUSCRIPTORES");
        Cuenta alumno = estudiante();

        assertThat(get("/api/clases/" + c.k1, null)).hasStatusOk();
        assertThat(get("/api/clases/" + c.k1, alumno.token)).hasStatusOk();
        assertThat(get("/api/clases/" + c.k2, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        MvcTestResult prohibida = get("/api/clases/" + c.k2, alumno.token);
        assertThat(prohibida).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(cuerpo(prohibida)).doesNotContain(VIDEO_ID).doesNotContain("Texto-solo-para-suscriptores")
                .doesNotContain("/api/materiales/");
        assertThat(JSON.readTree(cuerpo(prohibida)).get("primeraClase").get("id").asString()).isEqualTo(c.k1);
        assertThat(get(c.material, alumno.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(get(c.material, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        // marcarla como vista tampoco
        assertThat(put("/api/progreso/" + c.k2, alumno.token)).hasStatus(HttpStatus.FORBIDDEN);

        JsonNode plan = json(get("/api/cursos/" + c.id + "/plan", alumno.token), HttpStatus.OK);
        JsonNode clases = plan.get("unidades").get(0).get("clases");
        assertThat(clases.get(0).has("bloqueada")).isFalse();
        assertThat(clases.get(1).get("bloqueada").asBoolean()).isTrue();
        assertThat(clases.get(2).get("bloqueada").asBoolean()).isTrue();
        assertThat(plan.has("reunion")).isFalse();
        assertThat(plan.get("reunionSoloSuscriptores").asBoolean()).isTrue();
        assertThat(cuerpo(get("/api/cursos/" + c.id + "/plan", alumno.token))).doesNotContain("meet.google.com");
        // sin sesión no salen candados ni aviso: "libre" ya dice cuál se abre
        assertThat(cuerpo(get("/api/cursos/" + c.id + "/plan", null))).doesNotContain("bloqueada").doesNotContain("reunion");

        assertThat(json(get("/api/suscripcion", alumno.token), HttpStatus.OK).get("estado").asString()).isEqualTo("ninguna");
        assertThat(get("/api/suscripcion", null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void conUnaSuscripcionManualVigenteSeAbreTodoConLaReunion() throws Exception {
        Curso c = cursoDePiano("SUSCRIPTORES");
        Cuenta alumno = estudiante();
        long antes = json(get("/api/admin/resumen", admin()), HttpStatus.OK).get("suscripciones").get("vigentes").asLong();

        Instant desde = Instant.now();
        JsonNode s = json(post("/api/admin/suscripciones", Map.of("correo", alumno.correo.toUpperCase(), "plan", "piano-mensual"),
                admin()), HttpStatus.CREATED);
        assertThat(s.get("estado").asString()).isEqualTo("vigente");
        assertThat(s.get("origen").asString()).isEqualTo("MANUAL");
        assertThat(s.get("cuenta").get("id").asString()).isEqualTo(alumno.id);
        assertThat(s.get("creadaPor").get("nombre").asString()).isNotBlank();
        assertThat(s.get("cancelable").asBoolean()).isTrue();
        Instant fin = Instant.parse(s.get("fin").asString());
        assertThat(fin).isBetween(desde.plus(Duration.ofDays(27)), desde.plus(Duration.ofDays(32)));

        MvcTestResult clase = get("/api/clases/" + c.k2, alumno.token);
        assertThat(clase).hasStatusOk();
        assertThat(cuerpo(clase)).contains(VIDEO_ID).contains("Texto-solo-para-suscriptores");
        assertThat(get(c.material, alumno.token)).hasStatusOk();
        assertThat(put("/api/progreso/" + c.k2, alumno.token)).hasStatusOk();
        JsonNode plan = json(get("/api/cursos/" + c.id + "/plan", alumno.token), HttpStatus.OK);
        assertThat(cuerpo(get("/api/cursos/" + c.id + "/plan", alumno.token))).doesNotContain("bloqueada");
        assertThat(plan.get("reunion").get("url").asString()).isEqualTo(MEET);
        assertThat(plan.has("reunionSoloSuscriptores")).isFalse();

        JsonNode mia = json(get("/api/suscripcion", alumno.token), HttpStatus.OK);
        assertThat(mia.get("estado").asString()).isEqualTo("vigente");
        assertThat(mia.get("plan").get("nombre").asString()).isEqualTo("Mensual");
        assertThat(Instant.parse(mia.get("fin").asString())).isEqualTo(fin);
        JsonNode resumen = json(get("/api/admin/resumen", admin()), HttpStatus.OK).get("suscripciones");
        assertThat(resumen.get("vigentes").asLong()).isEqualTo(antes + 1);
        assertThat(resumen.get("manuales").asLong()).isPositive();
    }

    @Test
    void unaSuscripcionVencidaOCanceladaYaNoDaAcceso() throws Exception {
        Curso c = cursoDePiano("SUSCRIPTORES");
        // vencida ayer
        Cuenta vencida = estudiante();
        db.sql("INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen) "
                + "VALUES (?::uuid, 'piano-mensual', 'ACTIVA', now() - interval '31 days', now() - interval '1 day', 'MANUAL')")
                .param(vencida.id).update();
        assertThat(get("/api/clases/" + c.k2, vencida.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(json(get("/api/cursos/" + c.id + "/plan", vencida.token), HttpStatus.OK).has("reunion")).isFalse();
        assertThat(json(get("/api/suscripcion", vencida.token), HttpStatus.OK).get("estado").asString()).isEqualTo("vencida");

        // cancelada por un ADMIN: deja de valer al momento, y queda quién y cuándo
        Cuenta alumno = estudiante();
        String admin = admin();
        String id = json(post("/api/admin/suscripciones", Map.of("correo", alumno.correo, "plan", "piano-anual"), admin),
                HttpStatus.CREATED).get("id").asString();
        assertThat(get("/api/clases/" + c.k2, alumno.token)).hasStatusOk();
        JsonNode cancelada = json(post("/api/admin/suscripciones/" + id + "/cancelar", Map.of(), admin), HttpStatus.OK);
        assertThat(cancelada.get("estado").asString()).isEqualTo("cancelada");
        assertThat(cancelada.get("canceladaEn").asString()).isNotBlank();
        assertThat(cancelada.get("canceladaPor").get("nombre").asString()).isNotBlank();
        assertThat(cancelada.get("cancelable").asBoolean()).isFalse();
        assertThat(get("/api/clases/" + c.k2, alumno.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(get(c.material, alumno.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(json(get("/api/suscripcion", alumno.token), HttpStatus.OK).get("estado").asString()).isEqualTo("cancelada");
        // cancelar otra vez no cambia nada (doble clic); después se puede volver a activar
        assertThat(json(post("/api/admin/suscripciones/" + id + "/cancelar", Map.of(), admin), HttpStatus.OK)
                .get("canceladaEn").asString()).isEqualTo(cancelada.get("canceladaEn").asString());
        assertThat(post("/api/admin/suscripciones", Map.of("correo", alumno.correo, "plan", "piano-mensual"), admin))
                .hasStatus(HttpStatus.CREATED);
        assertThat(get("/api/clases/" + c.k2, alumno.token)).hasStatusOk();
    }

    @Test
    void elProfesorDuenoYElAdminConservanSuAccesoPeroUnTerceroNo() throws Exception {
        Curso c = cursoDePiano("SUSCRIPTORES");
        for (String quien : List.of(c.profesor, admin())) {
            assertThat(get("/api/clases/" + c.k2, quien)).hasStatusOk();
            assertThat(get(c.material, quien)).hasStatusOk();
            JsonNode plan = json(get("/api/cursos/" + c.id + "/plan", quien), HttpStatus.OK);
            assertThat(plan.get("reunion").get("url").asString()).isEqualTo(MEET);
            assertThat(cuerpo(get("/api/cursos/" + c.id + "/plan", quien))).doesNotContain("bloqueada");
        }
        // otro profesor sin suscripción: como cualquier estudiante
        String tercero = cuenta("PROFESOR").token;
        assertThat(get("/api/clases/" + c.k2, tercero)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(get(c.material, tercero)).hasStatus(HttpStatus.FORBIDDEN);
        JsonNode plan = json(get("/api/cursos/" + c.id + "/plan", tercero), HttpStatus.OK);
        assertThat(plan.has("reunion")).isFalse();
        assertThat(plan.get("unidades").get(0).get("clases").get(1).get("bloqueada").asBoolean()).isTrue();

        // una suscripción a otro instrumento no abre el piano
        Cuenta guitarrista = estudiante();
        db.sql("INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden) "
                + "VALUES ('guitarra-pruebas', 'guitarra', 'Guitarra de prueba', 'MENSUAL', 99) ON CONFLICT (id) DO NOTHING").update();
        db.sql("INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen) "
                + "VALUES (?::uuid, 'guitarra-pruebas', 'ACTIVA', now() - interval '1 day', now() + interval '30 days', 'MANUAL')")
                .param(guitarrista.id).update();
        assertThat(get("/api/clases/" + c.k2, guitarrista.token)).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void loGratisSigueAbiertoConSesionPeroLaReunionPideSuscripcion() throws Exception {
        Curso c = cursoDePiano("GRATIS");
        Cuenta alumno = estudiante();
        assertThat(get("/api/clases/" + c.k2, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get("/api/clases/" + c.k2, alumno.token)).hasStatusOk();
        assertThat(get(c.material, alumno.token)).hasStatusOk();
        JsonNode plan = json(get("/api/cursos/" + c.id + "/plan", alumno.token), HttpStatus.OK);
        assertThat(cuerpo(get("/api/cursos/" + c.id + "/plan", alumno.token))).doesNotContain("bloqueada");
        assertThat(plan.has("reunion")).isFalse();
        assertThat(plan.get("reunionSoloSuscriptores").asBoolean()).isTrue();
        // una clase marcada "solo suscriptores" dentro de un curso gratis sí la pide
        db.sql("UPDATE clase SET acceso = 'SUSCRIPTORES' WHERE id = ?").param(c.k3).update();
        assertThat(get("/api/clases/" + c.k3, alumno.token)).hasStatus(HttpStatus.FORBIDDEN);
    }

    // --- panel de administración --------------------------------------------------------------------

    @Test
    void unAdminEditaElPrecioDeUnPlanYSeVeEnLaPaginaPublica() throws Exception {
        String id = "prueba-" + UUID.randomUUID().toString().substring(0, 8);
        int orden = 1000 + java.util.concurrent.ThreadLocalRandom.current().nextInt(1_000_000);
        db.sql("INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden) VALUES (?, 'piano', 'Prueba', 'MENSUAL', ?)")
                .params(id, orden).update();
        String uri = "/api/admin/planes/" + id;
        Map<String, Object> edicion = new HashMap<>(Map.of("precioCentavos", 2999, "inscripcionCentavos", 1500,
                "descuentoPorcentaje", 15, "activo", true));

        // solo un ADMIN activo
        for (String t : new String[] {null, estudiante().token, cuenta("PROFESOR").token}) {
            assertThat(patch(uri, edicion, t)).hasStatus(t == null ? HttpStatus.UNAUTHORIZED : HttpStatus.FORBIDDEN);
        }
        assertThat(db.sql("SELECT precio_centavos FROM plan WHERE id = ?").param(id).query(Long.class).single()).isZero();

        JsonNode plan = json(patch(uri, edicion, admin()), HttpStatus.OK);
        assertThat(plan.get("precioCentavos").asLong()).isEqualTo(2999);
        assertThat(plan.get("inscripcionCentavos").asLong()).isEqualTo(1500);
        assertThat(plan.get("descuentoPorcentaje").asInt()).isEqualTo(15);
        assertThat(plan.get("activo").asBoolean()).isTrue();
        JsonNode publico = null;
        for (JsonNode p : json(get("/api/planes", null), HttpStatus.OK).get("planes")) {
            if (id.equals(p.get("id").asString())) publico = p;
        }
        assertThat(publico).isNotNull();
        assertThat(publico.get("precioCentavos").asLong()).isEqualTo(2999);

        // quitar el descuento y retirarlo: deja de ofrecerse
        edicion.put("descuentoPorcentaje", null);
        edicion.put("activo", false);
        JsonNode retirado = json(patch(uri, edicion, admin()), HttpStatus.OK);
        assertThat(retirado.has("descuentoPorcentaje")).isFalse();
        assertThat(cuerpo(get("/api/planes", null))).doesNotContain(id);

        // datos no válidos y plan inexistente
        for (Map<String, Object> malo : List.<Map<String, Object>>of(
                Map.of("precioCentavos", -1, "inscripcionCentavos", 0, "activo", true),
                Map.of("precioCentavos", 10_000_001, "inscripcionCentavos", 0, "activo", true),
                Map.of("precioCentavos", 100, "inscripcionCentavos", 0, "descuentoPorcentaje", 100, "activo", true),
                Map.of("inscripcionCentavos", 0, "activo", true))) {
            assertThat(patch(uri, malo, admin())).hasStatus(HttpStatus.BAD_REQUEST);
        }
        assertThat(patch("/api/admin/planes/no-existe", edicion, admin())).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(db.sql("SELECT precio_centavos FROM plan WHERE id = ?").param(id).query(Long.class).single()).isEqualTo(2999);
    }

    // --- progreso del estudiante -----------------------------------------------------------------

    @Test
    void elVideoSeRetomaDondeQuedoYSoloEnClasesQuePuedeVer() throws Exception {
        Curso c = cursoDePiano("SUSCRIPTORES");
        Cuenta alumno = estudiante();
        String pos = "/api/progreso/" + c.k1 + "/posicion";

        assertThat(json(get(pos, alumno.token), HttpStatus.OK).get("segundos").asInt()).isZero();
        assertThat(put(pos, Map.of("segundos", 95), alumno.token)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(put(pos, Map.of("segundos", 130), alumno.token)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(json(get(pos, alumno.token), HttpStatus.OK).get("segundos").asInt()).isEqualTo(130);
        // cada cuenta tiene la suya
        assertThat(json(get(pos, estudiante().token), HttpStatus.OK).get("segundos").asInt()).isZero();

        assertThat(get(pos, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(put(pos, Map.of("segundos", 5), null)).hasStatus(HttpStatus.UNAUTHORIZED);
        // una clase de pago sin suscripción: ni leer ni guardar
        String ajena = "/api/progreso/" + c.k2 + "/posicion";
        assertThat(get(ajena, alumno.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(put(ajena, Map.of("segundos", 5), alumno.token)).hasStatus(HttpStatus.FORBIDDEN);
        for (int malo : new int[] {-1, 86401}) {
            assertThat(put(pos, Map.of("segundos", malo), alumno.token)).hasStatus(HttpStatus.BAD_REQUEST);
        }
        assertThat(put(pos, Map.of(), alumno.token)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/progreso/no-existe/posicion", alumno.token)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void miProgresoCuentaLaRachaLosDiasActivosYElHistorial() throws Exception {
        Curso c = cursoDePiano("GRATIS");
        Cuenta alumno = estudiante();
        JsonNode vacio = json(get("/api/mi-progreso?zona=America/Guayaquil", alumno.token), HttpStatus.OK);
        assertThat(vacio.get("rachaDias").asInt()).isZero();
        assertThat(vacio.get("totalVistas").asInt()).isZero();
        assertThat(vacio.get("historial").size()).isZero();

        assertThat(put("/api/progreso/" + c.k1, alumno.token)).hasStatusOk();
        assertThat(put("/api/progreso/" + c.k2, alumno.token)).hasStatusOk();
        assertThat(put("/api/progreso/" + c.k3, alumno.token)).hasStatusOk();
        // hoy, ayer (seguidos) y hace 5 días (suelto): racha 2 hasta hoy, mejor 2, 3 días activos
        db.sql("UPDATE progreso SET completado_en = now() - interval '1 day' WHERE usuario_id = ?::uuid AND clase_id = ?")
                .params(alumno.id, c.k2).update();
        db.sql("UPDATE progreso SET completado_en = now() - interval '5 days' WHERE usuario_id = ?::uuid AND clase_id = ?")
                .params(alumno.id, c.k3).update();

        JsonNode p = json(get("/api/mi-progreso?zona=UTC", alumno.token), HttpStatus.OK);
        assertThat(p.get("rachaDias").asInt()).isEqualTo(2);
        assertThat(p.get("mejorRacha").asInt()).isEqualTo(2);
        assertThat(p.get("diasActivos30").asInt()).isEqualTo(3);
        assertThat(p.get("totalVistas").asInt()).isEqualTo(3);
        JsonNode h = p.get("historial");
        assertThat(h.size()).isEqualTo(3);
        assertThat(h.get(0).get("claseId").asString()).isEqualTo(c.k1);
        assertThat(h.get(0).get("cursoTitulo").asString()).isNotBlank();
        assertThat(h.get(2).get("claseId").asString()).isEqualTo(c.k3);
        // una zona inválida no rompe nada
        assertThat(get("/api/mi-progreso?zona=No/Existe", alumno.token)).hasStatusOk();
        assertThat(get("/api/mi-progreso", null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void elPanelDeSuscripcionesEsSoloDeUnAdminActivo() throws Exception {
        String sid = UUID.randomUUID().toString();
        Map<String, String> nueva = Map.of("correo", "nadie@dacapo.test", "plan", "piano-mensual");
        for (String t : new String[] {null, estudiante().token, cuenta("PROFESOR").token}) {
            HttpStatus esperado = t == null ? HttpStatus.UNAUTHORIZED : HttpStatus.FORBIDDEN;
            assertThat(get("/api/admin/suscripciones", t)).hasStatus(esperado);
            assertThat(get("/api/admin/planes", t)).hasStatus(esperado);
            assertThat(post("/api/admin/suscripciones", nueva, t)).hasStatus(esperado);
            assertThat(post("/api/admin/suscripciones/" + sid + "/cancelar", Map.of(), t)).hasStatus(esperado);
        }
        // un ADMIN degradado: su token aún dice ADMIN, la base ya no
        Cuenta otro = cuenta("ADMIN");
        assertThat(get("/api/admin/suscripciones", otro.token)).hasStatusOk();
        assertThat(patch("/api/admin/usuarios/" + otro.id + "/rol", Map.of("rol", "PROFESOR"), admin())).hasStatusOk();
        assertThat(get("/api/admin/suscripciones", otro.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(post("/api/admin/suscripciones", nueva, otro.token)).hasStatus(HttpStatus.FORBIDDEN);

        JsonNode planes = json(get("/api/admin/planes", admin()), HttpStatus.OK).get("planes");
        assertThat(planes.get(0).has("activo")).isTrue();
    }

    @Test
    void activarYCancelarCompruebanCuentaPlanYEstado() throws Exception {
        String admin = admin();
        Cuenta alumno = estudiante();
        assertThat(post("/api/admin/suscripciones", Map.of("correo", "no-existe-" + uno() + "@dacapo.test", "plan", "piano-mensual"), admin))
                .hasStatus(HttpStatus.NOT_FOUND);
        assertThat(post("/api/admin/suscripciones", Map.of("correo", alumno.correo, "plan", "piano-semanal"), admin))
                .hasStatus(HttpStatus.NOT_FOUND);
        assertThat(post("/api/admin/suscripciones", Map.of("correo", "", "plan", "piano-mensual"), admin))
                .hasStatus(HttpStatus.BAD_REQUEST).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(post("/api/admin/suscripciones", Map.of("correo", alumno.correo), admin)).hasStatus(HttpStatus.BAD_REQUEST);

        assertThat(post("/api/admin/suscripciones", Map.of("correo", alumno.correo, "plan", "piano-mensual"), admin))
                .hasStatus(HttpStatus.CREATED);
        MvcTestResult doble = post("/api/admin/suscripciones", Map.of("correo", alumno.correo, "plan", "piano-anual"), admin);
        assertThat(doble).hasStatus(HttpStatus.CONFLICT);
        assertThat(cuerpo(doble)).contains("ya tiene una suscripción vigente");

        // cuenta desactivada
        Cuenta desactivada = estudiante();
        assertThat(patch("/api/admin/usuarios/" + desactivada.id + "/estado", Map.of("activo", false), admin)).hasStatusOk();
        assertThat(post("/api/admin/suscripciones", Map.of("correo", desactivada.correo, "plan", "piano-mensual"), admin))
                .hasStatus(HttpStatus.CONFLICT);

        // plan retirado
        db.sql("INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden, activo) "
                + "VALUES ('piano-retirado', 'piano', 'Retirado', 'MENSUAL', 98, false) ON CONFLICT (id) DO NOTHING").update();
        assertThat(post("/api/admin/suscripciones", Map.of("correo", estudiante().correo, "plan", "piano-retirado"), admin))
                .hasStatus(HttpStatus.CONFLICT);
        assertThat(cuerpo(get("/api/planes", null))).doesNotContain("piano-retirado");

        // de la pasarela: no se cancela desde el panel
        Cuenta pagada = estudiante();
        String pasarela = db.sql("INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen, referencia_externa) "
                        + "VALUES (?::uuid, 'piano-mensual', 'ACTIVA', now(), now() + interval '30 days', 'PASARELA', ?) RETURNING id::text")
                .params(pagada.id, "sub_" + uno()).query(String.class).single();
        assertThat(get("/api/clases/" + cursoDePiano("SUSCRIPTORES").k2, pagada.token)).hasStatusOk();
        assertThat(post("/api/admin/suscripciones/" + pasarela + "/cancelar", Map.of(), admin)).hasStatus(HttpStatus.CONFLICT);
        // vencida: tampoco
        Cuenta vieja = estudiante();
        String vencida = db.sql("INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen) "
                        + "VALUES (?::uuid, 'piano-mensual', 'ACTIVA', now() - interval '40 days', now() - interval '10 days', 'MANUAL') "
                        + "RETURNING id::text").param(vieja.id).query(String.class).single();
        assertThat(post("/api/admin/suscripciones/" + vencida + "/cancelar", Map.of(), admin)).hasStatus(HttpStatus.CONFLICT);
        assertThat(post("/api/admin/suscripciones/no-es-uuid/cancelar", Map.of(), admin)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(post("/api/admin/suscripciones/" + UUID.randomUUID() + "/cancelar", Map.of(), admin)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void elListadoPaginaDeDiezEnDiezYFiltraPorEstadoYPlan() throws Exception {
        String plan = "piano-listado-" + uno();
        db.sql("INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden) VALUES (?, 'piano', 'Listado', 'MENSUAL', "
                + "(SELECT max(orden) + 1 FROM plan WHERE instrumento_slug = 'piano'))").param(plan).update();
        for (int i = 0; i < 12; i++) {
            Cuenta e = estudiante();
            String estado = i < 3 ? "CANCELADA" : "ACTIVA";
            db.sql("INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen, creada_en, cancelada_en) "
                    + "VALUES (?::uuid, ?, ?, now() - interval '1 day', now() + interval '30 days', 'MANUAL', "
                    + "now() - (? * interval '1 minute'), CASE WHEN ? = 'CANCELADA' THEN now() END)")
                    .params(e.id, plan, estado, i, estado).update();
        }
        String admin = admin();
        JsonNode p0 = json(get("/api/admin/suscripciones?plan=" + plan, admin), HttpStatus.OK);
        assertThat(p0.get("tamano").asInt()).isEqualTo(10);
        assertThat(p0.get("totalElementos").asLong()).isEqualTo(12);
        assertThat(p0.get("totalPaginas").asInt()).isEqualTo(2);
        assertThat(p0.get("suscripciones")).hasSize(10);
        JsonNode p1 = json(get("/api/admin/suscripciones?plan=" + plan + "&pagina=1", admin), HttpStatus.OK);
        assertThat(p1.get("suscripciones")).hasSize(2);
        // las más recientes primero: la última de la página 1 es la más antigua (i = 11)
        assertThat(p1.get("suscripciones").get(1).get("estado").asString()).isEqualTo("vigente");
        assertThat(p0.get("suscripciones").get(0).get("estado").asString()).isEqualTo("cancelada");
        assertThat(json(get("/api/admin/suscripciones?plan=" + plan + "&estado=cancelada", admin), HttpStatus.OK)
                .get("totalElementos").asLong()).isEqualTo(3);
        assertThat(json(get("/api/admin/suscripciones?plan=" + plan + "&estado=vigente", admin), HttpStatus.OK)
                .get("totalElementos").asLong()).isEqualTo(9);
        assertThat(json(get("/api/admin/suscripciones?plan=" + plan + "&pagina=7", admin), HttpStatus.OK).get("suscripciones")).isEmpty();
        assertThat(get("/api/admin/suscripciones?estado=rara", admin)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/admin/suscripciones?plan=no-existe", admin)).hasStatus(HttpStatus.BAD_REQUEST);
        // ningún dato de pago en el listado
        assertThat(cuerpo(get("/api/admin/suscripciones?plan=" + plan, admin))).doesNotContainIgnoringCase("tarjeta")
                .doesNotContainIgnoringCase("card");
    }

    // --- ayudas -------------------------------------------------------------------------------------

    private static final class Cuenta {
        String id, token, correo;
    }

    /** Curso de piano publicado: tres clases con video, PDF en la segunda y reunión semanal. */
    private static final class Curso {
        String id, k1, k2, k3, material, profesor;
    }

    private Curso cursoDePiano(String acceso) throws Exception {
        Curso c = new Curso();
        c.profesor = cuenta("PROFESOR").token;
        var m = new HashMap<String, Object>();
        m.put("instrumento", "piano");
        m.put("nivel", "Inicial");
        m.put("titulo", "Curso de prueba " + uno());
        m.put("descripcion", "Descripción de prueba del curso.");
        m.put("acceso", acceso);
        c.id = json(post("/api/profesor/cursos", m, c.profesor), HttpStatus.CREATED).get("id").asString();
        c.k1 = crearClase(c.profesor, c.id, "Primera", null);
        c.k2 = crearClase(c.profesor, c.id, "Segunda", "Texto-solo-para-suscriptores");
        c.k3 = crearClase(c.profesor, c.id, "Tercera", null);
        JsonNode edicion = json(subir(c.k2, "Partitura", c.profesor), HttpStatus.CREATED);
        c.material = edicion.get("clases").get(1).get("materiales").get(0).get("archivo").get("url").asString();
        var r = new HashMap<String, Object>();
        r.put("url", MEET);
        r.put("horario", "Jueves 19:00");
        r.put("zona", "America/Lima");
        json(put("/api/profesor/cursos/" + c.id + "/reunion", r, c.profesor), HttpStatus.OK);
        json(patch("/api/profesor/cursos/" + c.id + "/estado", Map.of("estado", "PUBLICADO"), c.profesor), HttpStatus.OK);
        return c;
    }

    private String crearClase(String token, String curso, String titulo, String texto) throws Exception {
        var m = new HashMap<String, Object>();
        m.put("titulo", titulo);
        m.put("videoUrl", VIDEO);
        if (texto != null) m.put("descripcion", texto);
        JsonNode clases = json(post("/api/profesor/cursos/" + curso + "/clases", m, token), HttpStatus.CREATED).get("clases");
        return clases.get(clases.size() - 1).get("id").asString();
    }

    private Cuenta cuenta(String rol) throws Exception {
        Cuenta c = new Cuenta();
        c.correo = "suscripcion-" + uno() + "@dacapo.test";
        String clave = "Prueba-" + UUID.randomUUID();
        c.id = json(post("/api/admin/usuarios", Map.of("correo", c.correo, "clave", clave, "nombre", "Cuenta de prueba", "rol", rol),
                admin()), HttpStatus.CREATED).get("id").asString();
        c.token = json(post("/api/auth/ingresar", Map.of("correo", c.correo, "clave", clave), null), HttpStatus.OK)
                .get("token").asString();
        return c;
    }

    private Cuenta estudiante() throws Exception {
        Cuenta c = new Cuenta();
        c.correo = "suscripcion-alumno-" + uno() + "@dacapo.test";
        JsonNode r = json(post("/api/auth/registro", Map.of("correo", c.correo, "clave", "Prueba-" + UUID.randomUUID(),
                "nombre", "Estudiante de prueba"), null), HttpStatus.CREATED);
        c.token = r.get("token").asString();
        c.id = r.get("usuario").get("id").asString();
        return c;
    }

    private String admin() throws Exception {
        var a = propiedades.admin();
        return json(post("/api/auth/ingresar", Map.of("correo", a.correo(), "clave", a.clave()), null), HttpStatus.OK)
                .get("token").asString();
    }

    private MvcTestResult subir(String clase, String titulo, String token) {
        return mvc.post().uri("/api/profesor/clases/" + clase + "/materiales/archivo").multipart()
                .file(new MockMultipartFile("archivo", "material.pdf", "application/octet-stream", PDF))
                .param("titulo", titulo).header("Authorization", "Bearer " + token).exchange();
    }

    private MvcTestResult post(String uri, Map<String, ?> cuerpo, String token) throws Exception {
        var b = mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo))
                .with(req -> { req.setRemoteAddr(ip()); return req; });
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult patch(String uri, Map<String, ?> cuerpo, String token) throws Exception {
        var b = mvc.patch().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo));
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult put(String uri, Map<String, ?> cuerpo, String token) throws Exception {
        var b = mvc.put().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo));
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult put(String uri, String token) {
        var b = mvc.put().uri(uri);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult get(String uri, String token) {
        var b = mvc.get().uri(uri);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private static String cuerpo(MvcTestResult r) throws Exception {
        return r.getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private static JsonNode json(MvcTestResult r, HttpStatus esperado) throws Exception {
        assertThat(r).hasStatus(esperado);
        return JSON.readTree(cuerpo(r));
    }

    private static String ip() {
        int n = IPS.getAndIncrement();
        return "10.31." + (n / 250) + "." + (n % 250 + 1);
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
