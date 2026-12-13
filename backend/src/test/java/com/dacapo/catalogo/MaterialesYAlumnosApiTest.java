package com.dacapo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.archivos.ArchivosPropiedades;
import com.dacapo.seguridad.SeguridadPropiedades;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Fase 2: archivos de material (subida, descarga con permiso, borrado) y lista de alumnos de un curso. */
// Mismo esquema y propiedades que CursosApiTest (publican cursos que CatalogoApiTest no espera); comparten contexto.
@SpringBootTest(properties = {"spring.flyway.schemas=pruebas_cursos", "spring.datasource.hikari.schema=pruebas_cursos"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MaterialesYAlumnosApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String VIDEO = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
    private static final byte[] PDF = "%PDF-1.4\n% material de prueba\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    @Autowired MockMvcTester mvc;
    @Autowired SeguridadPropiedades propiedades;
    @Autowired ArchivosPropiedades almacen;

    // --- archivos -----------------------------------------------------------------------------------

    @Test
    void elProfesorSubeUnPdfYQuienVeLaClaseLoDescarga() throws Exception {
        Cuenta p = cuenta("PROFESOR");
        String curso = crearCurso(p.token, "Curso con partituras");
        String primera = crearClase(p.token, curso, "Primera clase");
        String segunda = crearClase(p.token, curso, "Segunda clase");

        JsonNode edicion = json(subir(segunda, "Partitura de la semana", "../../partitura\u0000\"semana\".PDF", PDF, p.token),
                HttpStatus.CREATED);
        JsonNode material = edicion.get("clases").get(1).get("materiales").get(0);
        assertThat(material.get("titulo").asString()).isEqualTo("Partitura de la semana");
        JsonNode archivo = material.get("archivo");
        assertThat(archivo.get("tipo").asString()).isEqualTo("application/pdf");
        assertThat(archivo.get("tamano").asLong()).isEqualTo(PDF.length);
        assertThat(archivo.get("nombre").asString()).isEqualTo("partiturasemana.pdf"); // sin carpetas ni caracteres raros
        String url = archivo.get("url").asString();
        assertThat(url).startsWith("/api/materiales/").endsWith("/archivo");
        assertThat(contarArchivos()).isPositive();

        // borrador: solo su profesor
        assertThat(get(url, null)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(get(url, estudiante())).hasStatus(HttpStatus.NOT_FOUND);
        MvcTestResult bajada = get(url, p.token);
        assertThat(bajada).hasStatusOk();
        assertThat(bajada.getResponse().getContentAsByteArray()).isEqualTo(PDF);
        assertThat(bajada.getResponse().getContentType()).isEqualTo("application/pdf");
        assertThat(bajada.getResponse().getHeader("Content-Disposition")).startsWith("attachment").contains("partiturasemana.pdf");
        assertThat(bajada.getResponse().getHeader("X-Content-Type-Options")).isEqualTo("nosniff");

        // publicado: la segunda clase necesita sesión, como la clase
        publicar(p.token, curso);
        assertThat(get(url, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get(url, estudiante())).hasStatusOk();
        // y la clase pública lo enseña a quien la ve
        JsonNode vista = json(get("/api/clases/" + segunda, estudiante()), HttpStatus.OK);
        assertThat(vista.get("clase").get("material").get(0).get("archivo").get("url").asString()).isEqualTo(url);

        // un archivo de la primera clase (pública) se baja sin sesión
        JsonNode e2 = json(subir(primera, "Ejercicio libre", "ejercicio.pdf", PDF, p.token), HttpStatus.CREATED);
        String libre = e2.get("clases").get(0).get("materiales").get(0).get("archivo").get("url").asString();
        assertThat(get(libre, null)).hasStatusOk();
    }

    @Test
    void soloSeAdmitenPdfImagenesYAudioDeVerdad() throws Exception {
        Cuenta p = cuenta("PROFESOR");
        String clase = crearClase(p.token, crearCurso(p.token, "Curso de tipos"), "Clase de tipos");

        // un HTML con extensión .pdf: lo que manda es el contenido
        JsonNode err = errores(subir(clase, "Falso PDF", "falso.pdf", "<html><script>alert(1)</script>".getBytes(), p.token));
        assertThat(err.get("archivo").asString()).contains("PDF, PNG, JPG o MP3");
        assertThat(errores(subir(clase, "Vacío", "vacio.pdf", new byte[0], p.token)).has("archivo")).isTrue();
        assertThat(errores(subir(clase, "", "sin-titulo.pdf", PDF, p.token)).has("titulo")).isTrue();
        assertThat(errores(sinArchivo(clase, "Sin archivo", p.token)).has("archivo")).isTrue();

        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};
        byte[] jpg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0};
        byte[] mp3 = {'I', 'D', '3', 4, 0, 0, 0, 0, 0, 0};
        JsonNode e = json(subir(clase, "Imagen", "foto.jpeg", png, p.token), HttpStatus.CREATED);
        JsonNode m = e.get("clases").get(0).get("materiales");
        assertThat(m.get(0).get("archivo").get("tipo").asString()).isEqualTo("image/png");
        assertThat(m.get(0).get("archivo").get("nombre").asString()).isEqualTo("foto.png"); // extensión del tipo real
        assertThat(json(subir(clase, "Foto", "foto.jpg", jpg, p.token), HttpStatus.CREATED).get("clases").get(0)
                .get("materiales").get(1).get("archivo").get("tipo").asString()).isEqualTo("image/jpeg");
        assertThat(json(subir(clase, "Pista", "pista.mp3", mp3, p.token), HttpStatus.CREATED).get("clases").get(0)
                .get("materiales").get(2).get("archivo").get("tipo").asString()).isEqualTo("audio/mpeg");
    }

    @Test
    void unArchivoDeMasDe20MbSeRechaza() throws Exception {
        Cuenta p = cuenta("PROFESOR");
        String clase = crearClase(p.token, crearCurso(p.token, "Curso pesado"), "Clase pesada");
        byte[] grande = new byte[20 * 1024 * 1024 + 1];
        System.arraycopy(PDF, 0, grande, 0, PDF.length);
        long antes = contarArchivos();
        MvcTestResult r = subir(clase, "Demasiado grande", "grande.pdf", grande, p.token);
        assertThat(r.getResponse().getStatus()).isIn(400, 413);
        assertThat(contarArchivos()).isEqualTo(antes);
    }

    @Test
    void soloElDuenoSubeYAlQuitarElMaterialSeBorraElArchivo() throws Exception {
        Cuenta a = cuenta("PROFESOR");
        Cuenta b = cuenta("PROFESOR");
        String curso = crearCurso(a.token, "Curso de A con archivos");
        String clase = crearClase(a.token, curso, "Clase de A");

        long antes = contarArchivos();
        assertThat(subir(clase, "Intruso", "x.pdf", PDF, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(subir(clase, "Intruso", "x.pdf", PDF, estudiante())).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(subir(clase, "Intruso", "x.pdf", PDF, b.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(subir("no-existe", "Intruso", "x.pdf", PDF, a.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(contarArchivos()).as("nada en disco si no se acepta").isEqualTo(antes);

        JsonNode e = json(subir(clase, "Mío", "mio.pdf", PDF, a.token), HttpStatus.CREATED);
        assertThat(contarArchivos()).isEqualTo(antes + 1);
        JsonNode m = e.get("clases").get(0).get("materiales").get(0);
        String url = m.get("archivo").get("url").asString();
        assertThat(delete("/api/profesor/materiales/" + m.get("id").asString(), b.token)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(delete("/api/profesor/materiales/" + m.get("id").asString(), a.token)).hasStatusOk();
        assertThat(contarArchivos()).isEqualTo(antes);
        assertThat(get(url, a.token)).hasStatus(HttpStatus.NOT_FOUND);

        // borrar el curso borra también sus archivos
        json(subir(clase, "Otro", "otro.pdf", PDF, a.token), HttpStatus.CREATED);
        assertThat(contarArchivos()).isEqualTo(antes + 1);
        assertThat(delete("/api/profesor/cursos/" + curso, a.token)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(contarArchivos()).isEqualTo(antes);
    }

    @Test
    void unIdRaroDeArchivoDa404() {
        assertThat(get("/api/materiales/no-es-un-uuid/archivo", null)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(get("/api/materiales/" + UUID.randomUUID() + "/archivo", null)).hasStatus(HttpStatus.NOT_FOUND);
    }

    // --- alumnos ------------------------------------------------------------------------------------

    @Test
    void elProfesorVeQuienSigueSuCursoYCuantoLleva() throws Exception {
        Cuenta p = cuenta("PROFESOR");
        Cuenta otro = cuenta("PROFESOR");
        String curso = crearCurso(p.token, "Curso con alumnos");
        String k1 = crearClase(p.token, curso, "Clase uno");
        String k2 = crearClase(p.token, curso, "Clase dos");
        crearClase(p.token, curso, "Clase tres");
        crearClase(p.token, curso, "Clase cuatro");
        publicar(p.token, curso);

        JsonNode vacio = json(get("/api/profesor/cursos/" + curso + "/alumnos", p.token), HttpStatus.OK);
        assertThat(vacio.get("totalClases").asInt()).isEqualTo(4);
        assertThat(vacio.get("alumnos").size()).isZero();

        String ana = estudiante("Ana Prueba");
        String luis = estudiante("Luis Prueba");
        assertThat(put("/api/progreso/" + k1, ana)).hasStatusOk();
        assertThat(put("/api/progreso/" + k2, ana)).hasStatusOk();
        assertThat(put("/api/progreso/" + k1, luis)).hasStatusOk();
        assertThat(put("/api/progreso/" + k1, p.token)).hasStatusOk(); // el dueño no cuenta

        JsonNode r = json(get("/api/profesor/cursos/" + curso + "/alumnos", p.token), HttpStatus.OK);
        assertThat(r.get("alumnos").size()).isEqualTo(2);
        Map<String, Integer> porcentajes = new HashMap<>();
        for (JsonNode a : r.get("alumnos")) {
            porcentajes.put(a.get("nombre").asString(), a.get("porcentaje").asInt());
            assertThat(a.has("correo")).isFalse();
            assertThat(a.has("ultimaVista")).isTrue();
        }
        assertThat(porcentajes).containsEntry("Ana Prueba", 50).containsEntry("Luis Prueba", 25);

        // permisos: como editar el curso
        String url = "/api/profesor/cursos/" + curso + "/alumnos";
        assertThat(get(url, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get(url, ana)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(get(url, otro.token)).hasStatus(HttpStatus.FORBIDDEN); // publicado y ajeno
        assertThat(get(url, admin())).hasStatusOk();
        assertThat(get("/api/profesor/cursos/no-existe/alumnos", p.token)).hasStatus(HttpStatus.NOT_FOUND);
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
        String correo = "materiales-" + uno() + "@dacapo.test";
        String clave = "Prueba-" + UUID.randomUUID();
        JsonNode creado = json(post("/api/admin/usuarios",
                Map.of("correo", correo, "clave", clave, "nombre", "Docente de prueba", "rol", rol), admin()), HttpStatus.CREATED);
        var c = new Cuenta();
        c.id = creado.get("id").asString();
        c.token = json(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), null), HttpStatus.OK)
                .get("token").asString();
        return c;
    }

    private String estudiante() throws Exception {
        return estudiante("Estudiante de prueba");
    }

    private String estudiante(String nombre) throws Exception {
        return json(post("/api/auth/registro", Map.of("correo", "alumno-" + uno() + "@dacapo.test",
                "clave", "Prueba-" + UUID.randomUUID(), "nombre", nombre), null), HttpStatus.CREATED)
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

    private String crearClase(String token, String curso, String titulo) throws Exception {
        JsonNode clases = json(post("/api/profesor/cursos/" + curso + "/clases", Map.of("titulo", titulo, "videoUrl", VIDEO),
                token), HttpStatus.CREATED).get("clases");
        return clases.get(clases.size() - 1).get("id").asString();
    }

    private void publicar(String token, String curso) throws Exception {
        json(patch("/api/profesor/cursos/" + curso + "/estado", Map.of("estado", "PUBLICADO"), token), HttpStatus.OK);
    }

    private MvcTestResult subir(String clase, String titulo, String nombre, byte[] datos, String token) {
        var b = mvc.post().uri("/api/profesor/clases/" + clase + "/materiales/archivo").multipart()
                .file(new MockMultipartFile("archivo", nombre, "application/octet-stream", datos))
                .param("titulo", titulo);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult sinArchivo(String clase, String titulo, String token) {
        var b = mvc.post().uri("/api/profesor/clases/" + clase + "/materiales/archivo").multipart().param("titulo", titulo);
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

    private MvcTestResult put(String uri, String token) {
        return mvc.put().uri(uri).header("Authorization", "Bearer " + token).exchange();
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

    private static JsonNode json(MvcTestResult r, HttpStatus esperado) throws Exception {
        assertThat(r).hasStatus(esperado);
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private static JsonNode errores(MvcTestResult r) throws Exception {
        assertThat(r).hasStatus(HttpStatus.BAD_REQUEST).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8)).get("errores");
    }

    private static String ip() {
        int n = IPS.getAndIncrement();
        return "10.21." + (n / 250) + "." + (n % 250 + 1);
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
