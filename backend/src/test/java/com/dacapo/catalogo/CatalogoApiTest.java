package com.dacapo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Pruebas de integración contra el PostgreSQL local (esquema "pruebas", ver application-test.yml).
 * Lo esperado es el JSON de prueba que usaba el frontend (copiado en catalogo-esperado.json). Desde la V5
 * los listados no llevan el video ni el material de cada clase (solo salen en GET /api/clases/{id}, que es
 * donde se decide el acceso) y las clases que no son la primera de su curso exigen sesión: lo demás tiene
 * que coincidir exactamente.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CatalogoApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static JsonNode esperado;
    private static final AtomicInteger IPS = new AtomicInteger(1);

    @Autowired
    MockMvcTester mvc;

    @BeforeAll
    static void cargarEsperado() throws Exception {
        try (InputStream in = CatalogoApiTest.class.getResourceAsStream("/catalogo-esperado.json")) {
            esperado = JSON.readTree(in);
        }
    }

    // --- GET /api/catalogo ------------------------------------------------------------------

    @Test
    void catalogoIgualAlJsonDelFrontend() throws Exception {
        JsonNode cuerpo = cuerpoOk("/api/catalogo");
        assertThat(cuerpo).isEqualTo(sinContenido(esperado));
        assertThat(cuerpo.toString()).doesNotContain("\"video\"").doesNotContain("\"material\"");
        assertThat(nombres(cuerpo)).containsExactly("_aviso", "instrumentos");
        assertThat(cuerpo.get("_aviso").asString()).startsWith("DATOS DE PRUEBA");
    }

    @Test
    void catalogoTieneTresInstrumentosSeisCursosYVeinticuatroClases() throws Exception {
        JsonNode inst = cuerpoOk("/api/catalogo").get("instrumentos");
        assertThat(inst.size()).isEqualTo(3);
        int cursos = 0, clases = 0;
        for (JsonNode i : inst) {
            cursos += i.get("cursos").size();
            for (JsonNode c : i.get("cursos")) clases += c.get("clases").size();
        }
        assertThat(cursos).isEqualTo(6);
        assertThat(clases).isEqualTo(24);
    }

    // --- GET /api/instrumentos/{slug} -------------------------------------------------------

    @Test
    void instrumentoConSusCursos() throws Exception {
        for (JsonNode i : esperado.get("instrumentos")) {
            String slug = i.get("slug").asString();
            assertThat(cuerpoOk("/api/instrumentos/" + slug)).as(slug).isEqualTo(sinContenido(i));
        }
    }

    @Test
    void instrumentoQueNoExisteDa404Claro() throws Exception {
        JsonNode p = problema("/api/instrumentos/ukelele", HttpStatus.NOT_FOUND);
        assertThat(p.get("title").asString()).isEqualTo("No encontrado");
        assertThat(p.get("detail").asString()).isEqualTo("No existe el instrumento «ukelele».");
        assertThat(p.get("instance").asString()).isEqualTo("/api/instrumentos/ukelele");
    }

    @Test
    void slugMalFormadoDa400() throws Exception {
        JsonNode p = problema("/api/instrumentos/Guitarra", HttpStatus.BAD_REQUEST);
        assertThat(p.get("detail").asString()).startsWith("«Guitarra» solo admite minúsculas");
    }

    // --- GET /api/clases/{id} ---------------------------------------------------------------

    /**
     * Para las 24 clases, lo mismo que calculaba el frontend (catalogo-json.repositorio.ts), con sesión;
     * con sesión llega además "vistas" (vacío: esta cuenta no ha marcado ninguna).
     */
    @Test
    void cadaClaseEnContextoComoLaCalculabaElFrontend() throws Exception {
        String token = estudiante();
        List<JsonNode> esperadas = clasesEnContexto();
        assertThat(esperadas).hasSize(24);
        for (JsonNode e : esperadas) {
            String id = e.get("clase").get("id").asString();
            ObjectNode cuerpo = (ObjectNode) cuerpoOk("/api/clases/" + id, token);
            assertThat(nombres(cuerpo)).as(id).containsExactly(
                    "clase", "numero", "curso", "instrumento", "anterior", "siguiente", "siguienteEsOtroCurso", "vistas");
            assertThat(cuerpo.remove("vistas").size()).as(id).isZero();
            assertThat(cuerpo).as(id).isEqualTo(e);
        }
    }

    @Test
    void casosLimiteDeClase() throws Exception {
        String token = estudiante();
        JsonNode primera = cuerpoOk("/api/clases/g1-1");
        assertThat(primera.get("numero").asInt()).isEqualTo(1);
        assertThat(primera.get("anterior").isNull()).isTrue();
        assertThat(primera.get("siguiente").get("id").asString()).isEqualTo("g1-2");
        assertThat(primera.get("siguienteEsOtroCurso").asBoolean()).isFalse();
        assertThat(primera.get("instrumento").has("cursos")).isFalse();

        // última del primer curso: la siguiente ya es del segundo curso
        String ultimaCurso1 = ultimaId(esperado.get("instrumentos").get(0).get("cursos").get(0));
        assertThat(cuerpoOk("/api/clases/" + ultimaCurso1, token).get("siguienteEsOtroCurso").asBoolean()).isTrue();

        // última del instrumento: no hay siguiente ni cambio de curso
        JsonNode cursos = esperado.get("instrumentos").get(0).get("cursos");
        JsonNode ultima = cuerpoOk("/api/clases/" + ultimaId(cursos.get(cursos.size() - 1)), token);
        assertThat(ultima.get("siguiente").isNull()).isTrue();
        assertThat(ultima.get("siguienteEsOtroCurso").asBoolean()).isFalse();
    }

    @Test
    void claseQueNoExisteDa404Claro() throws Exception {
        JsonNode p = problema("/api/clases/x9-9", HttpStatus.NOT_FOUND);
        assertThat(p.get("detail").asString()).isEqualTo("No existe la clase «x9-9».");
    }

    // --- Rutas, métodos y CORS --------------------------------------------------------------

    /** Lo no previsto exige sesión (se deniega por defecto); con sesión, 404 (ver CuentasApiTest). */
    @Test
    void rutaDesconocidaSinSesionDa401() throws Exception {
        JsonNode p = problema("/api/nada", HttpStatus.UNAUTHORIZED);
        assertThat(p.get("detail").asString()).isEqualTo("Necesitas ingresar para acceder.");
    }

    /** El catálogo sigue siendo de solo lectura (las escrituras van por /api/profesor). */
    @Test
    void soloLectura() throws Exception {
        MvcTestResult r = mvc.post().uri("/api/catalogo").exchange();
        assertThat(r).hasStatus(HttpStatus.METHOD_NOT_ALLOWED).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
    }

    @Test
    void corsPermiteSoloElFrontendLocal() {
        assertThat(mvc.options().uri("/api/catalogo")
                .header("Origin", "http://localhost:4200")
                .header("Access-Control-Request-Method", "GET").exchange())
                .hasStatusOk()
                .headers().hasValue("Access-Control-Allow-Origin", "http://localhost:4200");

        assertThat(mvc.get().uri("/api/catalogo").header("Origin", "http://localhost:4200").exchange())
                .hasStatusOk()
                .headers().hasValue("Access-Control-Allow-Origin", "http://localhost:4200")
                .hasValue("Access-Control-Allow-Credentials", "true");

        assertThat(mvc.options().uri("/api/catalogo")
                .header("Origin", "http://localhost:3000")
                .header("Access-Control-Request-Method", "GET").exchange())
                .hasStatus(HttpStatus.FORBIDDEN)
                .headers().doesNotContainHeader("Access-Control-Allow-Origin");

        // DELETE y PUT ya se usan (área de profesor y progreso); un método que nadie usa sigue rechazado
        assertThat(mvc.options().uri("/api/catalogo")
                .header("Origin", "http://localhost:4200")
                .header("Access-Control-Request-Method", "TRACE").exchange())
                .hasStatus(HttpStatus.FORBIDDEN);
    }

    // --- ayudas -----------------------------------------------------------------------------

    private JsonNode cuerpoOk(String uri) throws Exception {
        return cuerpoOk(uri, null);
    }

    private JsonNode cuerpoOk(String uri, String token) throws Exception {
        var b = mvc.get().uri(uri);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        MvcTestResult r = b.exchange();
        assertThat(r).as(uri).hasStatusOk().hasContentTypeCompatibleWith(MediaType.APPLICATION_JSON);
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode problema(String uri, HttpStatus estado) throws Exception {
        MvcTestResult r = mvc.get().uri(uri).exchange();
        assertThat(r).as(uri).hasStatus(estado).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        JsonNode p = JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(p.get("status").asInt()).isEqualTo(estado.value());
        return p;
    }

    /** Una cuenta de estudiante nueva (registro abierto): su token de acceso. */
    private String estudiante() throws Exception {
        String correo = "catalogo-" + UUID.randomUUID().toString().substring(0, 8) + "@dacapo.test";
        String cuerpo = JSON.writeValueAsString(Map.of("correo", correo, "clave", "Prueba-" + UUID.randomUUID(),
                "nombre", "Persona de prueba"));
        MvcTestResult r = mvc.post().uri("/api/auth/registro").contentType(MediaType.APPLICATION_JSON).content(cuerpo)
                .with(req -> { req.setRemoteAddr("10.12.0." + IPS.getAndIncrement()); return req; }).exchange();
        assertThat(r).hasStatus(HttpStatus.CREATED);
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8)).get("token").asString();
    }

    /** Lo esperado sin el video ni el material de cada clase de los listados. */
    private static JsonNode sinContenido(JsonNode n) {
        JsonNode copia = n.deepCopy();
        quitarContenido(copia);
        return copia;
    }

    private static void quitarContenido(JsonNode n) {
        if (n.isArray()) {
            n.forEach(CatalogoApiTest::quitarContenido);
        } else if (n.isObject()) {
            ObjectNode o = (ObjectNode) n;
            if (o.has("clases")) {
                o.get("clases").forEach(k -> ((ObjectNode) k).remove(List.of("video", "material")));
            }
            o.forEach(CatalogoApiTest::quitarContenido);
        }
    }

    private static List<String> nombres(JsonNode n) {
        return new ArrayList<>(n.propertyNames());
    }

    private static String ultimaId(JsonNode curso) {
        JsonNode clases = curso.get("clases");
        return clases.get(clases.size() - 1).get("id").asString();
    }

    private record Fila(JsonNode clase, JsonNode curso, int numero) {}

    /** Copia de la lógica del frontend sobre el JSON de prueba. */
    private static List<JsonNode> clasesEnContexto() {
        List<JsonNode> salida = new ArrayList<>();
        for (JsonNode inst : esperado.get("instrumentos")) {
            List<Fila> lista = new ArrayList<>();
            for (JsonNode curso : inst.get("cursos")) {
                int n = 1;
                for (JsonNode clase : curso.get("clases")) lista.add(new Fila(clase, curso, n++));
            }
            ObjectNode instrumento = ((ObjectNode) inst).deepCopy();
            instrumento.remove("cursos");
            for (int pos = 0; pos < lista.size(); pos++) {
                Fila f = lista.get(pos);
                Fila ant = pos > 0 ? lista.get(pos - 1) : null;
                Fila sig = pos < lista.size() - 1 ? lista.get(pos + 1) : null;
                ObjectNode o = JSON.createObjectNode();
                o.set("clase", f.clase());
                o.put("numero", f.numero());
                o.set("curso", sinContenido(f.curso()));
                o.set("instrumento", instrumento);
                o.set("anterior", vecina(ant));
                o.set("siguiente", vecina(sig));
                o.put("siguienteEsOtroCurso", sig != null && !sig.curso().get("id").equals(f.curso().get("id")));
                salida.add(o);
            }
        }
        return salida;
    }

    private static JsonNode vecina(Fila fila) {
        if (fila == null) return JSON.nullNode();
        ObjectNode v = JSON.createObjectNode();
        v.set("id", fila.clase().get("id"));
        v.set("titulo", fila.clase().get("titulo"));
        return v;
    }
}
