package com.dacapo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.archivos.ArchivosPropiedades;
import com.dacapo.seguridad.SeguridadPropiedades;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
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
 * Plan de estudio (V9): unidades, clases sin video y con objetivos, reunión semanal y el plan del estudiante.
 * Mismo esquema y propiedades que CursosApiTest (publican cursos que CatalogoApiTest no espera); comparten contexto.
 */
@SpringBootTest(properties = {"spring.flyway.schemas=pruebas_cursos", "spring.datasource.hikari.schema=pruebas_cursos"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PlanDeEstudioApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String VIDEO = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
    private static final String MEET = "https://meet.google.com/abc-defg-hij";
    private static final byte[] PDF = "%PDF-1.4\n% material de prueba\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    @Autowired MockMvcTester mvc;
    @Autowired SeguridadPropiedades propiedades;
    @Autowired ArchivosPropiedades almacen;
    @Autowired DataSource fuente;

    // --- migración de datos ---------------------------------------------------------------------------

    /**
     * V9 sobre datos que ya existían con V8: cada curso recibe una "Unidad 1" con todas sus clases en el mismo
     * orden, y el material y el progreso siguen apuntando a las mismas clases. En un esquema propio, que se
     * lleva primero hasta V8 y se borra al terminar.
     */
    @Test
    void laV9PasaLasClasesAUnaUnidadInicialSinPerderOrdenMaterialNiProgreso() {
        String esquema = "pruebas_migracion_v9";
        Flyway hastaV8 = Flyway.configure().dataSource(fuente).schemas(esquema).cleanDisabled(false).target("8").load();
        JdbcClient db = JdbcClient.create(fuente);
        try {
            hastaV8.clean();
            hastaV8.migrate();
            String s = esquema + ".";
            UUID alumno = UUID.randomUUID();
            db.sql("INSERT INTO " + s + "usuario (id, correo, nombre, clave_hash, rol) VALUES (?, 'migra@dacapo.test', 'Migra', 'x', 'ESTUDIANTE')")
                    .param(alumno).update();
            db.sql("INSERT INTO " + s + "curso (id, instrumento_slug, titulo, nivel, descripcion, orden, estado) "
                    + "VALUES ('vacio', 'piano', 'Curso sin clases', 'Inicial', 'Sin clases todavía.', 99, 'BORRADOR')").update();
            // las clases de V2 de guitarra-primeros-pasos, desordenadas a propósito antes de migrar
            db.sql("UPDATE " + s + "clase SET orden = orden + 10 WHERE curso_id = 'guitarra-primeros-pasos'").update();
            db.sql("UPDATE " + s + "clase SET orden = CASE id WHEN 'g1-3' THEN 1 WHEN 'g1-1' THEN 2 WHEN 'g1-4' THEN 3 ELSE 4 END "
                    + "WHERE curso_id = 'guitarra-primeros-pasos'").update();
            db.sql("INSERT INTO " + s + "progreso (usuario_id, clase_id, completado_en) VALUES (?, 'g1-1', now()), (?, 'p1-2', now())")
                    .params(alumno, alumno).update();
            long materiales = db.sql("SELECT count(*) FROM " + s + "material").query(Long.class).single();
            List<String> antes = db.sql("SELECT id FROM " + s + "clase ORDER BY curso_id, orden").query(String.class).list();

            Flyway.configure().dataSource(fuente).schemas(esquema).load().migrate();

            assertThat(db.sql("SELECT count(*) FROM " + s + "unidad").query(Long.class).single())
                    .isEqualTo(db.sql("SELECT count(*) FROM " + s + "curso").query(Long.class).single());
            assertThat(db.sql("SELECT count(*) FROM " + s + "unidad WHERE titulo <> 'Unidad 1' OR orden <> 1").query(Long.class)
                    .single()).isZero();
            assertThat(db.sql("SELECT count(*) FROM " + s + "unidad WHERE curso_id = 'vacio'").query(Long.class).single()).isOne();
            List<String> despues = db.sql("SELECT k.id FROM " + s + "clase k JOIN " + s + "unidad u ON u.id = k.unidad_id "
                    + "WHERE u.curso_id = k.curso_id ORDER BY k.curso_id, u.orden, k.orden").query(String.class).list();
            assertThat(despues).isEqualTo(antes);
            assertThat(despues.subList(despues.indexOf("g1-3"), despues.indexOf("g1-3") + 4))
                    .containsExactly("g1-3", "g1-1", "g1-4", "g1-2");
            assertThat(db.sql("SELECT count(*) FROM " + s + "material").query(Long.class).single()).isEqualTo(materiales);
            assertThat(db.sql("SELECT clase_id FROM " + s + "progreso WHERE usuario_id = ? ORDER BY 1").param(alumno)
                    .query(String.class).list()).containsExactly("g1-1", "p1-2");
            // las clases de antes conservan su video
            assertThat(db.sql("SELECT count(*) FROM " + s + "clase WHERE video_id IS NULL").query(Long.class).single()).isZero();
        } finally {
            db.sql("DROP SCHEMA IF EXISTS " + esquema + " CASCADE").update();
        }
    }

    /** Los cursos de V2, ya migrados en el esquema de pruebas: una unidad con sus cuatro clases, en orden. */
    @Test
    void losCursosDeAntesTienenUnaUnidadConSusClases() throws Exception {
        JsonNode plan = json(get("/api/cursos/piano-primeros-pasos/plan", admin()), HttpStatus.OK);
        assertThat(plan.get("unidades").size()).isOne();
        JsonNode u = plan.get("unidades").get(0);
        assertThat(u.get("titulo").asString()).isEqualTo("Unidad 1");
        assertThat(u.get("numero").asInt()).isOne();
        assertThat(ids(u.get("clases"))).containsExactly("p1-1", "p1-2", "p1-3", "p1-4");
        assertThat(u.get("clases").get(0).get("libre").asBoolean()).isTrue();
        assertThat(u.get("clases").get(1).get("libre").asBoolean()).isFalse();
    }

    // --- permisos -------------------------------------------------------------------------------------

    @Test
    void lasUnidadesSoloLasTocaElDuenoOUnAdmin() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        Cuenta b = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Plan de la profesora A");
        JsonNode e = json(get("/api/profesor/cursos/" + curso, a.token), HttpStatus.OK);
        assertThat(e.get("unidades").size()).as("un curso nuevo nace con su primera unidad").isOne();
        assertThat(e.get("unidades").get(0).get("titulo").asString()).isEqualTo("Unidad 1");
        String u1 = e.get("unidades").get(0).get("id").asString();
        Map<String, Object> unidad = unidad("Técnica de mano derecha");

        // sin sesión 401, estudiante 403, otro profesor 404 (borrador ajeno), id raro 404
        for (String token : new String[] {null, estudiante(), b.token}) {
            HttpStatus esperado = token == null ? HttpStatus.UNAUTHORIZED : token.equals(b.token) ? HttpStatus.NOT_FOUND : HttpStatus.FORBIDDEN;
            assertThat(post("/api/profesor/cursos/" + curso + "/unidades", unidad, token)).hasStatus(esperado);
            assertThat(patch("/api/profesor/unidades/" + u1, unidad, token)).hasStatus(esperado);
            assertThat(delete("/api/profesor/unidades/" + u1, token)).hasStatus(esperado);
            assertThat(post("/api/profesor/unidades/" + u1 + "/clases", clase("Intrusa", null), token)).hasStatus(esperado);
            assertThat(patch("/api/profesor/cursos/" + curso + "/plan", Map.of("unidades", List.of()), token)).hasStatus(esperado);
            assertThat(put("/api/profesor/cursos/" + curso + "/reunion", reunion(MEET), token)).hasStatus(esperado);
        }
        assertThat(patch("/api/profesor/unidades/no-es-uuid", unidad, a.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(patch("/api/profesor/unidades/" + UUID.randomUUID(), unidad, a.token)).hasStatus(HttpStatus.NOT_FOUND);

        // el dueño crea y edita; publicado, el otro profesor recibe 403
        JsonNode creada = json(post("/api/profesor/cursos/" + curso + "/unidades", unidad, a.token), HttpStatus.CREATED);
        JsonNode u2 = creada.get("unidades").get(1);
        assertThat(u2.get("titulo").asString()).isEqualTo("Técnica de mano derecha");
        assertThat(u2.get("orden").asInt()).isEqualTo(2);
        crearClaseEn(a.token, u1, "Primera");
        publicar(a.token, curso);
        assertThat(patch("/api/profesor/unidades/" + u1, unidad, b.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(post("/api/profesor/cursos/" + curso + "/unidades", unidad, b.token)).hasStatus(HttpStatus.FORBIDDEN);

        // un ADMIN puede con cualquiera
        JsonNode editada = json(patch("/api/profesor/unidades/" + u2.get("id").asString(),
                Map.of("titulo", "Mano derecha", "descripcion", "Arpegios y rasgueos."), admin()), HttpStatus.OK);
        assertThat(editada.get("unidades").get(1).get("titulo").asString()).isEqualTo("Mano derecha");
        assertThat(editada.get("unidades").get(1).get("descripcion").asString()).isEqualTo("Arpegios y rasgueos.");
    }

    // --- reordenar ------------------------------------------------------------------------------------

    @Test
    void reordenarElPlanMueveUnidadesYClasesYCambiaLaPrimeraPublica() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso para ordenar el plan");
        String u1 = unidades(a.token, curso).get(0);
        String u2 = json(post("/api/profesor/cursos/" + curso + "/unidades", unidad("Segunda unidad"), a.token), HttpStatus.CREATED)
                .get("unidades").get(1).get("id").asString();
        String k1 = crearClaseEn(a.token, u1, "Uno");
        String k2 = crearClaseEn(a.token, u1, "Dos");
        String k3 = crearClaseEn(a.token, u2, "Tres");
        publicar(a.token, curso);
        assertThat(get("/api/clases/" + k1, null)).hasStatusOk();

        // la unidad 2 pasa delante, con "Dos" movida a ella y en primer lugar
        var plan = List.of(Map.of("id", u2, "clases", List.of(k2, k3)), Map.of("id", u1, "clases", List.of(k1)));
        JsonNode r = json(patch("/api/profesor/cursos/" + curso + "/plan", Map.of("unidades", plan), a.token), HttpStatus.OK);
        assertThat(ids(r.get("unidades"))).containsExactly(u2, u1);
        assertThat(ids(r.get("clases"))).containsExactly(k2, k3, k1);
        assertThat(r.get("clases").get(0).get("unidadId").asString()).isEqualTo(u2);
        assertThat(r.get("clases").get(0).get("orden").asInt()).isOne();
        assertThat(r.get("clases").get(2).get("orden").asInt()).isOne();
        // la primera del plan es ahora la pública
        assertThat(get("/api/clases/" + k2, null)).hasStatusOk();
        assertThat(get("/api/clases/" + k1, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        JsonNode publico = json(get("/api/cursos/" + curso + "/plan", null), HttpStatus.OK);
        assertThat(publico.get("unidades").get(0).get("titulo").asString()).isEqualTo("Segunda unidad");
        assertThat(publico.get("unidades").get(0).get("clases").get(0).get("libre").asBoolean()).isTrue();

        // la forma de antes (lista plana) reordena sin cambiar de unidad
        JsonNode plano = json(patch("/api/profesor/cursos/" + curso + "/orden", Map.of("clases", List.of(k1, k3, k2)), a.token),
                HttpStatus.OK);
        assertThat(ids(plano.get("clases"))).containsExactly(k3, k2, k1);

        // planes incompletos o con trampas: 400 y nada cambia
        String ajena = crearClase(a.token, crearCurso(a.token, "Otro curso de la misma profesora"), "Ajena");
        for (Object malo : List.of(
                List.of(Map.of("id", u2, "clases", List.of(k2, k3, k1))), // falta una unidad
                List.of(Map.of("id", u2, "clases", List.of(k2, k3)), Map.of("id", u1, "clases", List.of())), // falta una clase
                List.of(Map.of("id", u2, "clases", List.of(k2, k3, k1)), Map.of("id", u1, "clases", List.of(k1))), // repetida
                List.of(Map.of("id", u2, "clases", List.of(k2, k3)), Map.of("id", u1, "clases", List.of(k1, ajena))), // de otro curso
                List.of(Map.of("id", UUID.randomUUID().toString(), "clases", List.of(k2, k3)), Map.of("id", u1, "clases", List.of(k1))),
                List.of(Map.of("id", u2), Map.of("id", u1, "clases", List.of(k1, k2, k3))))) { // sin lista de clases
            assertThat(patch("/api/profesor/cursos/" + curso + "/plan", Map.of("unidades", malo), a.token))
                    .as(malo.toString()).hasStatus(HttpStatus.BAD_REQUEST);
        }
        assertThat(patch("/api/profesor/cursos/" + curso + "/plan", Map.of(), a.token)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(ids(json(get("/api/profesor/cursos/" + curso, a.token), HttpStatus.OK).get("clases"))).containsExactly(k3, k2, k1);
    }

    // --- borrar sin dejar archivos huérfanos ----------------------------------------------------------

    @Test
    void borrarUnaUnidadBorraSusClasesSuProgresoYSusArchivos() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso con unidades y archivos");
        String u1 = unidades(a.token, curso).get(0);
        String u2 = json(post("/api/profesor/cursos/" + curso + "/unidades", unidad("Unidad con archivos"), a.token),
                HttpStatus.CREATED).get("unidades").get(1).get("id").asString();
        String libre = crearClaseEn(a.token, u1, "Clase que se queda");
        String k1 = crearClaseEn(a.token, u2, "Clase con PDF");
        String k2 = crearClaseEn(a.token, u2, "Clase con dos PDF");
        long antes = contarArchivos();
        json(subir(k1, "Partitura", PDF, a.token), HttpStatus.CREATED);
        json(subir(k2, "Ejercicio A", PDF, a.token), HttpStatus.CREATED);
        JsonNode e = json(subir(k2, "Ejercicio B", PDF, a.token), HttpStatus.CREATED);
        assertThat(contarArchivos()).isEqualTo(antes + 3);
        // el editor enseña el espacio usado y la cuota del dueño
        assertThat(e.get("espacio").get("usado").asLong()).isEqualTo(3L * PDF.length);
        assertThat(e.get("espacio").get("cuota").asLong()).isPositive();
        String url = e.get("clases").get(2).get("materiales").get(0).get("archivo").get("url").asString();
        publicar(a.token, curso);
        String alumno = estudiante();
        assertThat(put("/api/progreso/" + k1, alumno)).hasStatusOk();

        JsonNode tras = json(delete("/api/profesor/unidades/" + u2, a.token), HttpStatus.OK);
        assertThat(ids(tras.get("unidades"))).containsExactly(u1);
        assertThat(ids(tras.get("clases"))).containsExactly(libre);
        assertThat(tras.get("espacio").get("usado").asLong()).isZero();
        assertThat(contarArchivos()).as("sin archivos huérfanos en el almacén").isEqualTo(antes);
        assertThat(get(url, a.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(get("/api/clases/" + k1, alumno)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(json(get("/api/cursos/" + curso + "/plan", alumno), HttpStatus.OK).get("progreso").get("vistas").asInt()).isZero();

        // la única unidad no se borra; y una unidad que dejaría vacío un curso publicado, tampoco
        assertThat(delete("/api/profesor/unidades/" + u1, a.token)).hasStatus(HttpStatus.CONFLICT);
        String u3 = json(post("/api/profesor/cursos/" + curso + "/unidades", unidad("Vacía"), a.token), HttpStatus.CREATED)
                .get("unidades").get(1).get("id").asString();
        var plan = List.of(Map.of("id", u3, "clases", List.of(libre)), Map.of("id", u1, "clases", List.of()));
        json(patch("/api/profesor/cursos/" + curso + "/plan", Map.of("unidades", plan), a.token), HttpStatus.OK);
        assertThat(delete("/api/profesor/unidades/" + u3, a.token)).hasStatus(HttpStatus.CONFLICT);
        // la vacía sí: y las que quedan se numeran sin huecos
        JsonNode sinVacia = json(delete("/api/profesor/unidades/" + u1, a.token), HttpStatus.OK);
        assertThat(sinVacia.get("unidades").get(0).get("orden").asInt()).isOne();
    }

    @Test
    void borrarUnaClaseBorraSusArchivosYNumeraSuUnidadSinHuecos() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso para borrar clases");
        String u1 = unidades(a.token, curso).get(0);
        String k1 = crearClaseEn(a.token, u1, "Uno");
        String k2 = crearClaseEn(a.token, u1, "Dos");
        String k3 = crearClaseEn(a.token, u1, "Tres");
        long antes = contarArchivos();
        json(subir(k2, "Audio", PDF, a.token), HttpStatus.CREATED);
        JsonNode tras = json(delete("/api/profesor/clases/" + k2, a.token), HttpStatus.OK);
        assertThat(contarArchivos()).isEqualTo(antes);
        assertThat(ids(tras.get("clases"))).containsExactly(k1, k3);
        assertThat(tras.get("clases").get(1).get("orden").asInt()).isEqualTo(2);
    }

    // --- clases sin video, con objetivos ----------------------------------------------------------------

    @Test
    void unaClasePuedeNoTenerVideoYLlevarTextoYObjetivos() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso de lectura");
        String u1 = unidades(a.token, curso).get(0);
        var datos = clase("Leer en clave de sol", null);
        datos.put("descripcion", "Hoy leemos notas en el pentagrama.\nPrimero las líneas, luego los espacios.");
        datos.put("objetivos", "Reconocer las notas de las líneas.\nLeer una melodía sencilla.");
        JsonNode e = json(post("/api/profesor/unidades/" + u1 + "/clases", datos, a.token), HttpStatus.CREATED);
        JsonNode k = e.get("clases").get(0);
        assertThat(k.get("videoUrl").isNull()).isTrue();
        assertThat(k.get("videoId").isNull()).isTrue();
        assertThat(k.get("objetivos").asString()).startsWith("Reconocer");
        String id = k.get("id").asString();

        JsonNode vista = json(get("/api/clases/" + id, a.token), HttpStatus.OK).get("clase");
        assertThat(vista.has("video")).isFalse();
        assertThat(vista.get("objetivos").asString()).contains("melodía sencilla");
        assertThat(vista.get("descripcion").asString()).contains("pentagrama");

        // se le puede poner (y quitar) un video; un enlace que no es de YouTube sigue sin valer
        datos.put("videoUrl", VIDEO);
        assertThat(json(patch("/api/profesor/clases/" + id, datos, a.token), HttpStatus.OK).get("clases").get(0).get("videoId")
                .asString()).isEqualTo("aqz-KE-bpKQ");
        datos.put("videoUrl", "https://vimeo.com/123");
        assertThat(errores(patch("/api/profesor/clases/" + id, datos, a.token)).has("videoUrl")).isTrue();
        datos.put("videoUrl", "");
        assertThat(json(patch("/api/profesor/clases/" + id, datos, a.token), HttpStatus.OK).get("clases").get(0).get("videoId")
                .isNull()).isTrue();
        // textos: sin HTML y con límites
        datos.put("objetivos", "<script>alert(1)</script>");
        assertThat(errores(patch("/api/profesor/clases/" + id, datos, a.token)).get("objetivos").asString()).contains("HTML");
        datos.put("objetivos", "o".repeat(1001));
        assertThat(errores(patch("/api/profesor/clases/" + id, datos, a.token)).has("objetivos")).isTrue();
        datos.put("objetivos", null);
        datos.put("descripcion", "t".repeat(8001));
        assertThat(errores(patch("/api/profesor/clases/" + id, datos, a.token)).has("descripcion")).isTrue();
        datos.put("descripcion", "t".repeat(8000));
        assertThat(patch("/api/profesor/clases/" + id, datos, a.token)).hasStatusOk();
    }

    @Test
    void lasUnidadesSeValidanYTienenLimite() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso con muchas unidades");
        assertThat(errores(post("/api/profesor/cursos/" + curso + "/unidades", Map.of("titulo", "ab"), a.token)).has("titulo")).isTrue();
        assertThat(errores(post("/api/profesor/cursos/" + curso + "/unidades", Map.of("titulo", "Unidad <b>2</b>"), a.token))
                .has("titulo")).isTrue();
        assertThat(errores(post("/api/profesor/cursos/" + curso + "/unidades",
                Map.of("titulo", "Unidad larga", "descripcion", "d".repeat(1001)), a.token)).has("descripcion")).isTrue();
        for (int i = 2; i <= ProfesorServicio.MAX_UNIDADES; i++) {
            assertThat(post("/api/profesor/cursos/" + curso + "/unidades", unidad("Unidad " + i), a.token)).hasStatus(HttpStatus.CREATED);
        }
        assertThat(post("/api/profesor/cursos/" + curso + "/unidades", unidad("Una de más"), a.token)).hasStatus(HttpStatus.CONFLICT);
    }

    // --- reunión semanal ----------------------------------------------------------------------------

    @Test
    void laReunionSoloAceptaMeetOZoomPorHttps() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso con reunión");
        for (String bueno : List.of(MEET, "https://zoom.us/j/1234567890?pwd=abc", "https://us02web.zoom.us/j/1234567890",
                "https://empresa.zoom.us/my/sala.profe", "https://www.zoom.us/w/987654321")) {
            JsonNode r = json(put("/api/profesor/cursos/" + curso + "/reunion", reunion(bueno), a.token), HttpStatus.OK);
            assertThat(r.get("reunion").get("url").asString()).as(bueno).isEqualTo(bueno);
        }
        for (String malo : List.of("http://meet.google.com/abc-defg-hij", "https://meet.google.com/", "https://meet.google.com/abcdefghij",
                "https://meet.google.com.evil.example/abc-defg-hij", "https://evil.example/meet.google.com/abc-defg-hij",
                "https://usuario@meet.google.com/abc-defg-hij", "https://meet.google.com:8443/abc-defg-hij",
                "https://zoom.us/", "https://zoom.us/download", "https://evilzoom.us/j/123", "https://a.b.zoom.us/j/123",
                "https://www.youtube.com/watch?v=aqz-KE-bpKQ", "javascript:alert(1)", "https://zoom.us/j/12 34", "")) {
            assertThat(errores(put("/api/profesor/cursos/" + curso + "/reunion", reunion(malo), a.token)).has("url"))
                    .as(malo).isTrue();
        }
        var sinZona = reunion(MEET);
        sinZona.put("zona", "Marte/Olympus");
        assertThat(errores(put("/api/profesor/cursos/" + curso + "/reunion", sinZona, a.token)).has("zona")).isTrue();
        sinZona.put("zona", "UTC");
        assertThat(errores(put("/api/profesor/cursos/" + curso + "/reunion", sinZona, a.token)).has("zona")).isTrue();
        var sinHorario = reunion(MEET);
        sinHorario.put("horario", " ");
        assertThat(errores(put("/api/profesor/cursos/" + curso + "/reunion", sinHorario, a.token)).has("horario")).isTrue();

        JsonNode quitada = json(delete("/api/profesor/cursos/" + curso + "/reunion", a.token), HttpStatus.OK);
        assertThat(quitada.get("reunion").isNull()).isTrue();
    }

    /**
     * Sin sesión ni el progreso ni la reunión salen en la respuesta; tampoco nada del contenido de las clases.
     * Con sesión, el estudiante ve su avance, y la reunión si tiene suscripción. Un borrador no existe para él.
     */
    @Test
    void elPlanSoloEnsenaLaReunionYElAvanceAQuienTieneAcceso() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso con seguimiento semanal");
        String u1 = unidades(a.token, curso).get(0);
        var datos = clase("Clase con texto privado", null);
        datos.put("descripcion", "Texto-solo-para-alumnos");
        datos.put("objetivos", "Objetivo-solo-para-alumnos");
        json(post("/api/profesor/unidades/" + u1 + "/clases", datos, a.token), HttpStatus.CREATED);
        String k2 = crearClaseEn(a.token, u1, "Segunda clase");
        json(subir(k2, "Partitura privada", PDF, a.token), HttpStatus.CREATED);
        json(put("/api/profesor/cursos/" + curso + "/reunion", reunion(MEET), a.token), HttpStatus.OK);

        // borrador: 404 para todos menos su profesor y un ADMIN, que lo ven con la reunión
        String alumno = estudiante();
        assertThat(get("/api/cursos/" + curso + "/plan", null)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(get("/api/cursos/" + curso + "/plan", alumno)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(get("/api/cursos/" + curso + "/plan", cuenta("PROFESOR").token)).hasStatus(HttpStatus.NOT_FOUND);
        JsonNode previa = json(get("/api/cursos/" + curso + "/plan", a.token), HttpStatus.OK);
        assertThat(previa.get("borrador").asBoolean()).isTrue();
        assertThat(previa.get("reunion").get("url").asString()).isEqualTo(MEET);
        assertThat(previa.has("progreso")).isFalse();

        publicar(a.token, curso);
        MvcTestResult sinSesion = get("/api/cursos/" + curso + "/plan", null);
        String cuerpo = cuerpo(sinSesion);
        assertThat(sinSesion).hasStatusOk();
        assertThat(cuerpo).contains("Clase con texto privado").contains("Segunda clase")
                .doesNotContain("meet.google.com").doesNotContain("reunion").doesNotContain("progreso").doesNotContain("vista")
                .doesNotContain("solo-para-alumnos").doesNotContain("/api/materiales/").doesNotContain("Partitura privada");

        // con sesión ve su avance; la reunión, solo con suscripción vigente (el curso es gratis, la reunión no)
        JsonNode sinSuscripcion = json(get("/api/cursos/" + curso + "/plan", alumno), HttpStatus.OK);
        assertThat(sinSuscripcion.has("reunion")).isFalse();
        assertThat(sinSuscripcion.get("reunionSoloSuscriptores").asBoolean()).isTrue();
        assertThat(sinSuscripcion.get("progreso").get("vistas").asInt()).isZero();
        assertThat(cuerpo(get("/api/cursos/" + curso + "/plan", alumno))).doesNotContain("meet.google.com");
        suscribir(alumno, "guitarra");
        JsonNode conSesion = json(get("/api/cursos/" + curso + "/plan", alumno), HttpStatus.OK);
        assertThat(conSesion.has("reunionSoloSuscriptores")).isFalse();
        assertThat(conSesion.get("reunion").get("url").asString()).isEqualTo(MEET);
        assertThat(conSesion.get("reunion").get("zona").asString()).isEqualTo("America/Lima");
        assertThat(conSesion.get("reunion").get("horario").asString()).isEqualTo("Jueves 19:00");
        assertThat(conSesion.get("progreso").get("vistas").asInt()).isZero();
        assertThat(cuerpo(get("/api/cursos/" + curso + "/plan", alumno))).doesNotContain("solo-para-alumnos");

        // un id que no existe o mal formado
        assertThat(get("/api/cursos/no-existe/plan", alumno)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(get("/api/cursos/No_Vale/plan", alumno)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void elPlanCalculaElAvancePorUnidadYDondeContinuar() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso para medir el avance");
        String u1 = unidades(a.token, curso).get(0);
        String u2 = json(post("/api/profesor/cursos/" + curso + "/unidades", unidad("Unidad dos"), a.token), HttpStatus.CREATED)
                .get("unidades").get(1).get("id").asString();
        String k1 = crearClaseEn(a.token, u1, "Uno");
        String k2 = crearClaseEn(a.token, u1, "Dos");
        String k3 = crearClaseEn(a.token, u2, "Tres");
        String k4 = crearClaseEn(a.token, u2, "Cuatro");
        String k5 = crearClaseEn(a.token, u2, "Cinco");
        publicar(a.token, curso);
        String alumno = estudiante();

        JsonNode inicio = json(get("/api/cursos/" + curso + "/plan", alumno), HttpStatus.OK);
        assertThat(inicio.get("totalClases").asInt()).isEqualTo(5);
        assertThat(inicio.get("progreso").get("continuar").get("id").asString()).isEqualTo(k1);
        assertThat(inicio.get("progreso").get("completado").asBoolean()).isFalse();

        for (String k : List.of(k1, k2, k4)) assertThat(put("/api/progreso/" + k, alumno)).hasStatusOk();
        JsonNode plan = json(get("/api/cursos/" + curso + "/plan", alumno), HttpStatus.OK);
        assertThat(plan.get("progreso").get("vistas").asInt()).isEqualTo(3);
        assertThat(plan.get("progreso").get("porcentaje").asInt()).isEqualTo(60);
        assertThat(plan.get("progreso").get("continuar").get("id").asString()).isEqualTo(k3);
        JsonNode primera = plan.get("unidades").get(0);
        JsonNode segunda = plan.get("unidades").get(1);
        assertThat(primera.get("porcentaje").asInt()).isEqualTo(100);
        assertThat(segunda.get("vistas").asInt()).isOne();
        assertThat(segunda.get("porcentaje").asInt()).isEqualTo(33); // hacia abajo
        assertThat(segunda.get("clases").get(1).get("vista").asBoolean()).isTrue();
        assertThat(segunda.get("clases").get(0).get("vista").asBoolean()).isFalse();

        for (String k : List.of(k3, k5)) assertThat(put("/api/progreso/" + k, alumno)).hasStatusOk();
        JsonNode fin = json(get("/api/cursos/" + curso + "/plan", alumno), HttpStatus.OK).get("progreso");
        assertThat(fin.get("porcentaje").asInt()).isEqualTo(100);
        assertThat(fin.get("completado").asBoolean()).isTrue();
        assertThat(fin.get("continuar").isNull()).isTrue();
    }

    // --- ayudas -------------------------------------------------------------------------------------

    private static final class Cuenta {
        String id, token;
    }

    private long contarArchivos() throws Exception {
        Path dir = almacen.directorio().toAbsolutePath();
        if (!Files.isDirectory(dir)) return 0;
        try (var s = Files.list(dir)) {
            return s.filter(f -> !f.getFileName().toString().endsWith(".tmp")).count();
        }
    }

    private Cuenta cuenta(String rol) throws Exception {
        String correo = "plan-" + uno() + "@dacapo.test";
        String clave = "Prueba-" + UUID.randomUUID();
        JsonNode creado = json(post("/api/admin/usuarios",
                Map.of("correo", correo, "clave", clave, "nombre", "Docente de prueba", "rol", rol), admin()), HttpStatus.CREATED);
        var c = new Cuenta();
        c.id = creado.get("id").asString();
        c.token = json(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), null), HttpStatus.OK)
                .get("token").asString();
        return c;
    }

    /** Le da a esa cuenta una suscripción vigente a un plan del instrumento (creado aquí si no existe). */
    private void suscribir(String token, String instrumento) throws Exception {
        String id = json(get("/api/auth/yo", token), HttpStatus.OK).get("id").asString();
        JdbcClient db = JdbcClient.create(fuente);
        db.sql("INSERT INTO plan (id, instrumento_slug, nombre, periodicidad, orden) VALUES (?, ?, 'Plan de pruebas', 'MENSUAL', 99) "
                + "ON CONFLICT (id) DO NOTHING").params(instrumento + "-pruebas", instrumento).update();
        db.sql("INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen) "
                + "VALUES (?::uuid, ?, 'ACTIVA', now() - interval '1 day', now() + interval '30 days', 'MANUAL')")
                .params(id, instrumento + "-pruebas").update();
    }

    private String estudiante() throws Exception {
        return json(post("/api/auth/registro", Map.of("correo", "plan-alumno-" + uno() + "@dacapo.test",
                "clave", "Prueba-" + UUID.randomUUID(), "nombre", "Estudiante de prueba"), null), HttpStatus.CREATED)
                .get("token").asString();
    }

    private String admin() throws Exception {
        var a = propiedades.admin();
        return json(post("/api/auth/ingresar", Map.of("correo", a.correo(), "clave", a.clave()), null), HttpStatus.OK)
                .get("token").asString();
    }

    private String crearCurso(String token, String titulo) throws Exception {
        var m = new HashMap<String, Object>();
        m.put("instrumento", "guitarra");
        m.put("nivel", "Inicial");
        m.put("titulo", titulo);
        m.put("descripcion", "Descripción de prueba del curso.");
        m.put("acceso", "GRATIS");
        return json(post("/api/profesor/cursos", m, token), HttpStatus.CREATED).get("id").asString();
    }

    private List<String> unidades(String token, String curso) throws Exception {
        return ids(json(get("/api/profesor/cursos/" + curso, token), HttpStatus.OK).get("unidades"));
    }

    private static Map<String, Object> unidad(String titulo) {
        var m = new HashMap<String, Object>();
        m.put("titulo", titulo);
        return m;
    }

    private static Map<String, Object> clase(String titulo, String video) {
        var m = new HashMap<String, Object>();
        m.put("titulo", titulo);
        m.put("videoUrl", video);
        return m;
    }

    private static Map<String, Object> reunion(String url) {
        var m = new HashMap<String, Object>();
        m.put("url", url);
        m.put("horario", "Jueves 19:00");
        m.put("zona", "America/Lima");
        return m;
    }

    /** Crea la clase (sin video) al final de la unidad y devuelve su id. */
    private String crearClaseEn(String token, String unidad, String titulo) throws Exception {
        JsonNode e = json(post("/api/profesor/unidades/" + unidad + "/clases", clase(titulo, null), token), HttpStatus.CREATED);
        for (JsonNode u : e.get("unidades")) {
            if (u.get("id").asString().equals(unidad)) {
                JsonNode suyas = u.get("clases");
                return suyas.get(suyas.size() - 1).asString();
            }
        }
        throw new AssertionError("La unidad no está en la respuesta");
    }

    private String crearClase(String token, String curso, String titulo) throws Exception {
        JsonNode clases = json(post("/api/profesor/cursos/" + curso + "/clases", clase(titulo, VIDEO), token), HttpStatus.CREATED)
                .get("clases");
        return clases.get(clases.size() - 1).get("id").asString();
    }

    private void publicar(String token, String curso) throws Exception {
        json(patch("/api/profesor/cursos/" + curso + "/estado", Map.of("estado", "PUBLICADO"), token), HttpStatus.OK);
    }

    private static List<String> ids(JsonNode lista) {
        var r = new ArrayList<String>();
        for (JsonNode n : lista) r.add(n.isString() ? n.asString() : n.get("id").asString());
        return r;
    }

    private MvcTestResult subir(String clase, String titulo, byte[] datos, String token) {
        var b = mvc.post().uri("/api/profesor/clases/" + clase + "/materiales/archivo").multipart()
                .file(new MockMultipartFile("archivo", "material.pdf", "application/octet-stream", datos))
                .param("titulo", titulo);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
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

    private MvcTestResult delete(String uri, String token) {
        var b = mvc.delete().uri(uri);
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

    private static JsonNode errores(MvcTestResult r) throws Exception {
        assertThat(r).hasStatus(HttpStatus.BAD_REQUEST).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        return JSON.readTree(cuerpo(r)).get("errores");
    }

    private static String ip() {
        int n = IPS.getAndIncrement();
        return "10.12." + (n / 250) + "." + (n % 250 + 1);
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
