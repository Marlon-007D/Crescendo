package com.dacapo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.seguridad.SeguridadPropiedades;
import java.nio.charset.StandardCharsets;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cursos y clases editables, acceso al contenido, progreso y panel del admin (V5), contra el esquema
 * "pruebas". Cada prueba crea sus propias cuentas (@dacapo.test) y cursos.
 */
// Esquema propio: estas pruebas publican cursos, y CatalogoApiTest comprueba que el catálogo es solo el de V2.
// Mismas propiedades que MaterialesYAlumnosApiTest para que compartan contexto.
@SpringBootTest(properties = {"spring.flyway.schemas=pruebas_cursos", "spring.datasource.hikari.schema=pruebas_cursos"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CursosApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String VIDEO = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";

    @Autowired MockMvcTester mvc;
    @Autowired SeguridadPropiedades propiedades;
    @Autowired JdbcClient db;

    // --- permisos por rol ---------------------------------------------------------------------------

    @Test
    void elAreaDeProfesorEsSoloParaProfesoresYAdmins() throws Exception {
        assertThat(get("/api/profesor/cursos", null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get("/api/profesor/cursos", estudiante())).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(post("/api/profesor/cursos", curso("Curso de un estudiante"), estudiante())).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(get("/api/profesor/cursos", cuenta("PROFESOR").token)).hasStatusOk();
        assertThat(get("/api/profesor/cursos", admin())).hasStatusOk();
    }

    @Test
    void elResumenYLosCursosDelAdminSonSoloParaAdmins() throws Exception {
        for (String uri : List.of("/api/admin/resumen", "/api/admin/cursos")) {
            assertThat(get(uri, null)).as(uri).hasStatus(HttpStatus.UNAUTHORIZED);
            assertThat(get(uri, estudiante())).as(uri).hasStatus(HttpStatus.FORBIDDEN);
            assertThat(get(uri, cuenta("PROFESOR").token)).as(uri).hasStatus(HttpStatus.FORBIDDEN);
            assertThat(get(uri, admin())).as(uri).hasStatusOk();
        }
    }

    /** El rol se mira en la base: un profesor desactivado o degradado pierde el área aunque su token diga PROFESOR. */
    @Test
    void unProfesorDegradadoODesactivadoPierdeElArea() throws Exception {
        Cuenta p = cuenta("PROFESOR");
        assertThat(get("/api/profesor/cursos", p.token)).hasStatusOk();
        assertThat(patch("/api/admin/usuarios/" + p.id + "/rol", Map.of("rol", "ESTUDIANTE"), admin())).hasStatusOk();
        assertThat(get("/api/profesor/cursos", p.token)).hasStatus(HttpStatus.FORBIDDEN);

        Cuenta q = cuenta("PROFESOR");
        assertThat(patch("/api/admin/usuarios/" + q.id + "/estado", Map.of("activo", false), admin())).hasStatusOk();
        assertThat(get("/api/profesor/cursos", q.token)).hasStatus(HttpStatus.FORBIDDEN);
    }

    // --- por dueño ----------------------------------------------------------------------------------

    @Test
    void unProfesorSoloTocaSusCursosYUnAdminTodos() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        Cuenta b = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso de la profesora A");
        String clase = crearClase(a.token, id, "Primera clase de A");

        // un borrador ajeno no existe para él
        assertThat(get("/api/profesor/cursos/" + id, b.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(patch("/api/profesor/cursos/" + id, curso("Robado"), b.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(patch("/api/profesor/clases/" + clase, clase("Robada", VIDEO), b.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(delete("/api/profesor/cursos/" + id, b.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(json(get("/api/profesor/cursos", b.token), HttpStatus.OK).size()).isZero();

        // publicado sigue sin ser suyo: 403
        publicar(a.token, id);
        assertThat(patch("/api/profesor/cursos/" + id, curso("Robado"), b.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(patch("/api/profesor/cursos/" + id + "/estado", Map.of("estado", "BORRADOR"), b.token))
                .hasStatus(HttpStatus.FORBIDDEN);
        assertThat(post("/api/profesor/cursos/" + id + "/clases", clase("Intrusa", VIDEO), b.token))
                .hasStatus(HttpStatus.FORBIDDEN);

        // un ADMIN puede con cualquiera
        JsonNode editado = json(patch("/api/profesor/cursos/" + id, curso("Título que pone un admin"), admin()), HttpStatus.OK);
        assertThat(editado.get("titulo").asString()).isEqualTo("Título que pone un admin");
        assertThat(editado.get("profesor").asString()).isEqualTo("Persona de prueba");

        // los cursos de V2 no tienen dueño: solo un ADMIN los edita
        assertThat(patch("/api/profesor/cursos/guitarra-primeros-pasos/estado", Map.of("estado", "BORRADOR"), a.token))
                .hasStatus(HttpStatus.FORBIDDEN);
    }

    // --- borradores ocultos -------------------------------------------------------------------------

    @Test
    void unBorradorSoloLoVenSuProfesorYLosAdmins() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Borrador secreto de violín", "violin");
        String clase = crearClase(a.token, id, "Clase del borrador");

        assertThat(cuerpo(get("/api/catalogo", null))).doesNotContain(id).doesNotContain("Borrador secreto");
        assertThat(cuerpo(get("/api/instrumentos/violin", a.token))).doesNotContain(id);
        for (String token : new String[] {null, estudiante(), cuenta("PROFESOR").token}) {
            assertThat(get("/api/clases/" + clase, token)).hasStatus(HttpStatus.NOT_FOUND);
        }
        // vista previa: su profesor y un ADMIN la ven, marcada como borrador y sin vecinas de otros cursos
        for (String token : new String[] {a.token, admin()}) {
            JsonNode previa = json(get("/api/clases/" + clase, token), HttpStatus.OK);
            assertThat(previa.get("borrador").asBoolean()).isTrue();
            assertThat(previa.get("anterior").isNull()).isTrue();
            assertThat(previa.get("siguiente").isNull()).isTrue();
        }
        // ni el progreso cuenta en un borrador
        assertThat(put("/api/progreso/" + clase, a.token)).hasStatus(HttpStatus.CONFLICT);

        publicar(a.token, id);
        assertThat(cuerpo(get("/api/instrumentos/violin", null))).contains(id);
        assertThat(json(get("/api/clases/" + clase, null), HttpStatus.OK).has("borrador")).isFalse();

        // al despublicar desaparece otra vez
        assertThat(patch("/api/profesor/cursos/" + id + "/estado", Map.of("estado", "BORRADOR"), a.token)).hasStatusOk();
        assertThat(cuerpo(get("/api/catalogo", null))).doesNotContain(id);
        assertThat(get("/api/clases/" + clase, null)).hasStatus(HttpStatus.NOT_FOUND);
    }

    // --- primera clase pública, las demás con sesión ------------------------------------------------

    @Test
    void soloLaPrimeraClaseEsPublica() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso con tres clases");
        String k1 = crearClase(a.token, id, "Uno");
        String k2 = crearClase(a.token, id, "Dos");
        String k3 = crearClase(a.token, id, "Tres");
        publicar(a.token, id);

        JsonNode primera = json(get("/api/clases/" + k1, null), HttpStatus.OK);
        assertThat(primera.get("clase").get("video").get("id").asString()).isEqualTo("aqz-KE-bpKQ");
        assertThat(primera.has("vistas")).isFalse();

        for (String k : List.of(k2, k3)) {
            MvcTestResult r = get("/api/clases/" + k, null);
            assertThat(r).hasStatus(HttpStatus.UNAUTHORIZED).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
            JsonNode p = cuerpoJson(r);
            assertThat(p.get("detail").asString()).isEqualTo("Inicia sesión para ver esta clase.");
            assertThat(p.get("primeraClase").get("id").asString()).isEqualTo(k1);
            assertThat(p.get("curso").get("id").asString()).isEqualTo(id);
            assertThat(cuerpo(r)).doesNotContain("aqz-KE-bpKQ");
        }
        // con cualquier sesión, todas (todavía no hay suscripciones)
        String t = estudiante();
        for (String k : List.of(k1, k2, k3)) assertThat(get("/api/clases/" + k, t)).as(k).hasStatusOk();
        // aunque el curso sea "solo suscriptores"
        assertThat(patch("/api/profesor/cursos/" + id, curso("Curso con tres clases", "guitarra", "SUSCRIPTORES"), a.token))
                .hasStatusOk();
        assertThat(get("/api/clases/" + k3, t)).hasStatusOk();
        assertThat(get("/api/clases/" + k3, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        // el catálogo y el temario nunca llevan el video de las demás
        assertThat(cuerpo(get("/api/instrumentos/guitarra", null))).doesNotContain("\"video\"");
    }

    /** Tras reordenar, la "primera" es la nueva primera. */
    @Test
    void reordenarCambiaCualEsLaPrimeraYValidaLaLista() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso para reordenar");
        String k1 = crearClase(a.token, id, "Uno");
        String k2 = crearClase(a.token, id, "Dos");
        String k3 = crearClase(a.token, id, "Tres");
        publicar(a.token, id);

        JsonNode r = json(patch("/api/profesor/cursos/" + id + "/orden", Map.of("clases", List.of(k3, k1, k2)), a.token),
                HttpStatus.OK);
        assertThat(ids(r.get("clases"))).containsExactly(k3, k1, k2);
        assertThat(get("/api/clases/" + k3, null)).hasStatusOk();
        assertThat(get("/api/clases/" + k1, null)).hasStatus(HttpStatus.UNAUTHORIZED);

        for (List<String> mala : List.of(List.of(k1, k2), List.of(k1, k2, k2), List.of(k1, k2, "otra-clase"))) {
            assertThat(patch("/api/profesor/cursos/" + id + "/orden", Map.of("clases", mala), a.token))
                    .as(mala.toString()).hasStatus(HttpStatus.BAD_REQUEST);
        }
        // borrar una clase deja el orden sin huecos
        JsonNode tras = json(delete("/api/profesor/clases/" + k1, a.token), HttpStatus.OK);
        assertThat(tras.get("clases").get(1).get("orden").asInt()).isEqualTo(2);
        assertThat(ids(tras.get("clases"))).containsExactly(k3, k2);
    }

    // --- reglas del ciclo de vida -------------------------------------------------------------------

    @Test
    void publicarExigeClasesYBorrarExigeDespublicar() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso vacío");
        assertThat(patch("/api/profesor/cursos/" + id + "/estado", Map.of("estado", "PUBLICADO"), a.token))
                .hasStatus(HttpStatus.CONFLICT);
        String k = crearClase(a.token, id, "La única");
        publicar(a.token, id);
        assertThat(delete("/api/profesor/clases/" + k, a.token)).hasStatus(HttpStatus.CONFLICT);
        assertThat(delete("/api/profesor/cursos/" + id, a.token)).hasStatus(HttpStatus.CONFLICT);
        assertThat(patch("/api/profesor/cursos/" + id + "/estado", Map.of("estado", "OCULTO"), a.token))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(patch("/api/profesor/cursos/" + id + "/estado", Map.of("estado", "BORRADOR"), a.token)).hasStatusOk();
        assertThat(delete("/api/profesor/cursos/" + id, a.token)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(get("/api/profesor/cursos/" + id, a.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(get("/api/clases/" + k, admin())).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void altaYEdicionDevuelvenElCursoEntero() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        JsonNode c = json(post("/api/profesor/cursos", curso("  Mi curso de piano  ", "piano", null), a.token), HttpStatus.CREATED);
        assertThat(c.get("titulo").asString()).isEqualTo("Mi curso de piano");
        assertThat(c.get("estado").asString()).isEqualTo("BORRADOR");
        assertThat(c.get("acceso").asString()).isEqualTo("GRATIS");
        assertThat(c.get("instrumento").get("slug").asString()).isEqualTo("piano");
        String id = c.get("id").asString();
        assertThat(id).matches("^c[a-z0-9]{10}$");

        var k = clase("Escalas", "https://youtu.be/aqz-KE-bpKQ");
        k.put("duracionMin", 12);
        k.put("acceso", "SUSCRIPTORES");
        k.put("descripcion", "Una clase\ncon dos líneas.");
        JsonNode conClase = json(post("/api/profesor/cursos/" + id + "/clases", k, a.token), HttpStatus.CREATED);
        JsonNode clase = conClase.get("clases").get(0);
        assertThat(clase.get("videoId").asString()).isEqualTo("aqz-KE-bpKQ");
        assertThat(clase.get("videoUrl").asString()).isEqualTo(VIDEO);
        assertThat(clase.get("duracionMin").asInt()).isEqualTo(12);
        assertThat(clase.get("acceso").asString()).isEqualTo("SUSCRIPTORES");
        assertThat(clase.get("accesoEfectivo").asString()).isEqualTo("SUSCRIPTORES");
        assertThat(clase.get("descripcion").asString()).isEqualTo("Una clase\ncon dos líneas.");

        // sin acceso propio hereda el del curso
        JsonNode sin = json(patch("/api/profesor/clases/" + clase.get("id").asString(), clase("Escalas", VIDEO), a.token),
                HttpStatus.OK).get("clases").get(0);
        assertThat(sin.get("acceso").isNull()).isTrue();
        assertThat(sin.get("accesoEfectivo").asString()).isEqualTo("GRATIS");
        assertThat(sin.get("duracionMin").isNull()).isTrue();

        assertThat(json(get("/api/profesor/cursos", a.token), HttpStatus.OK).get(0).get("clases").asInt()).isEqualTo(1);
    }

    // --- validación ---------------------------------------------------------------------------------

    @Test
    void elVideoTieneQueSerDeYoutube() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso de videos");
        for (String bueno : List.of(VIDEO, "https://youtu.be/aqz-KE-bpKQ", "https://m.youtube.com/watch?v=aqz-KE-bpKQ&t=30",
                "https://www.youtube.com/embed/aqz-KE-bpKQ", "https://www.youtube.com/shorts/aqz-KE-bpKQ",
                "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ", "https://youtube.com/watch?feature=x&v=aqz-KE-bpKQ")) {
            assertThat(post("/api/profesor/cursos/" + id + "/clases", clase("Buena", bueno), a.token)).as(bueno)
                    .hasStatus(HttpStatus.CREATED);
        }
        for (String malo : List.of("http://www.youtube.com/watch?v=aqz-KE-bpKQ", "https://vimeo.com/123456",
                "https://youtube.com.evil.test/watch?v=aqz-KE-bpKQ", "https://evilyoutube.com/watch?v=aqz-KE-bpKQ",
                "javascript:alert(1)", "https://www.youtube.com/watch?v=corto", "https://www.youtube.com/watch?v=aqz-KE-bpKQX",
                "https://www.youtube.com/watch", "https://usuario@www.youtube.com/watch?v=aqz-KE-bpKQ",
                "https://www.youtube.com:8443/watch?v=aqz-KE-bpKQ", "aqz-KE-bpKQ", "")) {
            JsonNode e = errores(post("/api/profesor/cursos/" + id + "/clases", clase("Mala", malo), a.token));
            assertThat(e.has("videoUrl")).as(malo).isTrue();
        }
    }

    @Test
    void losEnlacesDelMaterialSonSoloHttps() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso de materiales");
        String k = crearClase(a.token, id, "Clase con material");
        JsonNode c = json(post("/api/profesor/clases/" + k + "/materiales",
                Map.of("titulo", "Partitura en PDF", "url", "https://ejemplo.test/partitura.pdf"), a.token), HttpStatus.CREATED);
        JsonNode m = c.get("clases").get(0).get("materiales").get(0);
        assertThat(m.get("url").asString()).isEqualTo("https://ejemplo.test/partitura.pdf");

        for (String malo : List.of("http://ejemplo.test/a.pdf", "javascript:alert(1)", "ftp://ejemplo.test/a",
                "https://", "https://usuario:clave@ejemplo.test/a", "https://ejemplo.test/a b", "//ejemplo.test/a", "")) {
            JsonNode e = errores(post("/api/profesor/clases/" + k + "/materiales", Map.of("titulo", "Malo", "url", malo), a.token));
            assertThat(e.has("url")).as(malo).isTrue();
        }
        // el material sale en la clase (pública, es la primera) como enlace
        publicar(a.token, id);
        JsonNode publica = json(get("/api/clases/" + k, null), HttpStatus.OK).get("clase").get("material").get(0);
        assertThat(publica.get("titulo").asString()).isEqualTo("Partitura en PDF");
        assertThat(publica.get("url").asString()).isEqualTo("https://ejemplo.test/partitura.pdf");
        assertThat(publica.has("tipo")).isFalse();

        String material = m.get("id").asString();
        assertThat(delete("/api/profesor/materiales/" + material, cuenta("PROFESOR").token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(json(delete("/api/profesor/materiales/" + material, a.token), HttpStatus.OK)
                .get("clases").get(0).get("materiales").size()).isZero();
        assertThat(delete("/api/profesor/materiales/no-es-un-uuid", a.token)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void losTextosSeValidanEnElServidor() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        JsonNode e = errores(post("/api/profesor/cursos", Map.of("instrumento", "ukelele", "nivel", "Experto",
                "titulo", "<b>Hola</b>", "descripcion", "corta", "acceso", "VIP"), a.token));
        assertThat(e.get("instrumento").asString()).isEqualTo("Ese instrumento no existe.");
        assertThat(e.get("nivel").asString()).contains("Inicial, Básico o Intermedio");
        assertThat(e.get("titulo").asString()).contains("No se admite HTML");
        assertThat(e.get("descripcion").asString()).contains("al menos 10");
        assertThat(e.get("acceso").asString()).contains("GRATIS o SUSCRIPTORES");

        assertThat(errores(post("/api/profesor/cursos", curso("x".repeat(121)), a.token)).get("titulo").asString())
                .contains("como máximo 120");
        assertThat(errores(post("/api/profesor/cursos", curso("Dos\nlíneas"), a.token)).has("titulo")).isTrue();
        assertThat(errores(post("/api/profesor/cursos", Map.of(), a.token)).size()).isGreaterThanOrEqualTo(4);

        String id = crearCurso(a.token, "Curso para validar clases");
        var k = clase("Buena", VIDEO);
        k.put("duracionMin", 0);
        k.put("descripcion", "<script>alert(1)</script>");
        JsonNode ek = errores(post("/api/profesor/cursos/" + id + "/clases", k, a.token));
        assertThat(ek.has("duracionMin")).isTrue();
        assertThat(ek.get("descripcion").asString()).contains("No se admite HTML");
    }

    // --- progreso -----------------------------------------------------------------------------------

    @Test
    void elProgresoSeMarcaYResumeEnMiAprendizaje() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso para aprender");
        String k1 = crearClase(a.token, id, "Uno");
        String k2 = crearClase(a.token, id, "Dos");
        String k3 = crearClase(a.token, id, "Tres");
        publicar(a.token, id);
        String t = estudiante();

        JsonNode vacio = json(get("/api/mi-aprendizaje", t), HttpStatus.OK);
        assertThat(vacio.get("continuar").isNull()).isTrue();
        assertThat(vacio.get("cursos").size()).isZero();
        assertThat(put("/api/progreso/" + k1, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get("/api/mi-aprendizaje", null)).hasStatus(HttpStatus.UNAUTHORIZED);

        JsonNode e = json(put("/api/progreso/" + k1, t), HttpStatus.OK);
        assertThat(e.get("vista").asBoolean()).isTrue();
        assertThat(e.get("porcentaje").asInt()).isEqualTo(33);
        assertThat(json(put("/api/progreso/" + k1, t), HttpStatus.OK).get("vistas").size()).isEqualTo(1); // idempotente
        json(put("/api/progreso/" + k3, t), HttpStatus.OK);

        JsonNode mi = json(get("/api/mi-aprendizaje", t), HttpStatus.OK);
        JsonNode c = mi.get("cursos").get(0);
        assertThat(c.get("id").asString()).isEqualTo(id);
        assertThat(c.get("vistas").asInt()).isEqualTo(2);
        assertThat(c.get("totalClases").asInt()).isEqualTo(3);
        assertThat(c.get("porcentaje").asInt()).isEqualTo(66);
        assertThat(c.get("ultimaVista").get("id").asString()).isEqualTo(k3);
        assertThat(c.get("proxima").get("id").asString()).isEqualTo(k2); // la primera que falta
        assertThat(mi.get("continuar").get("claseId").asString()).isEqualTo(k2);

        // la clase lo sabe
        assertThat(ids(json(get("/api/clases/" + k2, t), HttpStatus.OK).get("vistas"))).containsExactlyInAnyOrder(k1, k3);

        json(put("/api/progreso/" + k2, t), HttpStatus.OK);
        JsonNode completo = json(get("/api/mi-aprendizaje", t), HttpStatus.OK);
        assertThat(completo.get("cursos").get(0).get("porcentaje").asInt()).isEqualTo(100);
        assertThat(completo.get("cursos").get(0).get("completado").asBoolean()).isTrue();
        assertThat(completo.get("continuar").isNull()).isTrue();

        assertThat(json(delete("/api/progreso/" + k2, t), HttpStatus.OK).get("vista").asBoolean()).isFalse();
        assertThat(json(get("/api/mi-aprendizaje", t), HttpStatus.OK).get("continuar").get("claseId").asString()).isEqualTo(k2);

        // un curso despublicado sale de mi aprendizaje (y no se puede marcar)
        assertThat(patch("/api/profesor/cursos/" + id + "/estado", Map.of("estado", "BORRADOR"), a.token)).hasStatusOk();
        assertThat(json(get("/api/mi-aprendizaje", t), HttpStatus.OK).get("cursos").size()).isZero();
        assertThat(put("/api/progreso/" + k2, t)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(put("/api/progreso/no-existe", t)).hasStatus(HttpStatus.NOT_FOUND);
    }

    // --- resumen del admin --------------------------------------------------------------------------

    @Test
    void elResumenDelAdminCuentaSinDatosPersonales() throws Exception {
        String admin = admin();
        JsonNode antes = json(get("/api/admin/resumen", admin), HttpStatus.OK);

        Cuenta a = cuenta("PROFESOR");
        String id = crearCurso(a.token, "Curso del resumen");
        String k = crearClase(a.token, id, "Clase del resumen");
        crearCurso(a.token, "Otro borrador del resumen");
        publicar(a.token, id);
        String t = estudiante();
        json(put("/api/progreso/" + k, t), HttpStatus.OK);

        MvcTestResult r = get("/api/admin/resumen", admin);
        JsonNode d = json(r, HttpStatus.OK);
        assertThat(d.get("usuarios").get("profesores").asLong()).isEqualTo(antes.get("usuarios").get("profesores").asLong() + 1);
        assertThat(d.get("usuarios").get("estudiantes").asLong()).isEqualTo(antes.get("usuarios").get("estudiantes").asLong() + 1);
        assertThat(d.get("cursosPublicados").asLong()).isEqualTo(antes.get("cursosPublicados").asLong() + 1);
        assertThat(d.get("cursosBorrador").asLong()).isEqualTo(antes.get("cursosBorrador").asLong() + 1);
        assertThat(d.get("clasesVistas7Dias").asLong()).isEqualTo(antes.get("clasesVistas7Dias").asLong() + 1);
        assertThat(d.get("clasesVistas30Dias").asLong()).isEqualTo(antes.get("clasesVistas30Dias").asLong() + 1);
        JsonNode semanas = d.get("registrosPorSemana");
        assertThat(semanas.size()).isEqualTo(8);
        assertThat(semanas.get(7).get("registros").asLong())
                .isEqualTo(antes.get("registrosPorSemana").get(7).get("registros").asLong() + 2);
        assertThat(cuerpo(r)).doesNotContain("@").doesNotContain("Persona de prueba");

        // la lista de cursos: todos, con el nombre del profesor (sin correo) y el estado
        MvcTestResult lista = get("/api/admin/cursos", admin);
        JsonNode fila = null;
        for (JsonNode f : json(lista, HttpStatus.OK)) if (f.get("id").asString().equals(id)) fila = f;
        assertThat(fila).isNotNull();
        assertThat(fila.get("estado").asString()).isEqualTo("PUBLICADO");
        assertThat(fila.get("profesor").asString()).isEqualTo("Persona de prueba");
        assertThat(fila.get("clases").asInt()).isEqualTo(1);
        assertThat(cuerpo(lista)).doesNotContain("@dacapo.test");

        // y el admin despublica cualquiera
        assertThat(patch("/api/profesor/cursos/" + id + "/estado", Map.of("estado", "BORRADOR"), admin)).hasStatusOk();
        assertThat(cuerpo(get("/api/catalogo", null))).doesNotContain(id);
    }

    // --- ayudas -------------------------------------------------------------------------------------

    private static final class Cuenta {
        String id, token;
    }

    private Cuenta cuenta(String rol) throws Exception {
        String correo = "cursos-" + uno() + "@dacapo.test";
        String clave = "Prueba-" + UUID.randomUUID();
        JsonNode creado = json(post("/api/admin/usuarios",
                Map.of("correo", correo, "clave", clave, "nombre", "Persona de prueba", "rol", rol), admin()), HttpStatus.CREATED);
        var c = new Cuenta();
        c.id = creado.get("id").asString();
        c.token = json(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), null), HttpStatus.OK)
                .get("token").asString();
        return c;
    }

    private String estudiante() throws Exception {
        return json(post("/api/auth/registro", Map.of("correo", "estudiante-" + uno() + "@dacapo.test",
                "clave", "Prueba-" + UUID.randomUUID(), "nombre", "Estudiante de prueba"), null), HttpStatus.CREATED)
                .get("token").asString();
    }

    private String admin() throws Exception {
        var a = propiedades.admin();
        return json(post("/api/auth/ingresar", Map.of("correo", a.correo(), "clave", a.clave()), null), HttpStatus.OK)
                .get("token").asString();
    }

    private static Map<String, Object> curso(String titulo) {
        return curso(titulo, "guitarra", "GRATIS");
    }

    private static Map<String, Object> curso(String titulo, String instrumento, String acceso) {
        var m = new HashMap<String, Object>();
        m.put("instrumento", instrumento);
        m.put("nivel", "Inicial");
        m.put("titulo", titulo);
        m.put("descripcion", "Descripción de prueba del curso.");
        m.put("acceso", acceso);
        return m;
    }

    private static Map<String, Object> clase(String titulo, String video) {
        var m = new HashMap<String, Object>();
        m.put("titulo", titulo);
        m.put("videoUrl", video);
        return m;
    }

    private String crearCurso(String token, String titulo) throws Exception {
        return crearCurso(token, titulo, "guitarra");
    }

    private String crearCurso(String token, String titulo, String instrumento) throws Exception {
        return json(post("/api/profesor/cursos", curso(titulo, instrumento, "GRATIS"), token), HttpStatus.CREATED)
                .get("id").asString();
    }

    /** Crea la clase y devuelve su id (la última del curso). */
    private String crearClase(String token, String curso, String titulo) throws Exception {
        JsonNode clases = json(post("/api/profesor/cursos/" + curso + "/clases", clase(titulo, VIDEO), token), HttpStatus.CREATED)
                .get("clases");
        return clases.get(clases.size() - 1).get("id").asString();
    }

    private void publicar(String token, String curso) throws Exception {
        JsonNode c = json(patch("/api/profesor/cursos/" + curso + "/estado", Map.of("estado", "PUBLICADO"), token), HttpStatus.OK);
        assertThat(c.get("estado").asString()).isEqualTo("PUBLICADO");
    }

    private static List<String> ids(JsonNode lista) {
        var r = new ArrayList<String>();
        for (JsonNode n : lista) r.add(n.isString() ? n.asString() : n.get("id").asString());
        return r;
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

    private static JsonNode cuerpoJson(MvcTestResult r) throws Exception {
        return JSON.readTree(cuerpo(r));
    }

    private static JsonNode json(MvcTestResult r, HttpStatus esperado) throws Exception {
        assertThat(r).hasStatus(esperado);
        return cuerpoJson(r);
    }

    private static JsonNode errores(MvcTestResult r) throws Exception {
        assertThat(r).hasStatus(HttpStatus.BAD_REQUEST).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        return cuerpoJson(r).get("errores");
    }

    private static String ip() {
        int n = IPS.getAndIncrement();
        return "10.11." + (n / 250) + "." + (n % 250 + 1);
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
