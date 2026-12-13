package com.dacapo.catalogo;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.archivos.ClienteS3;
import com.dacapo.archivos.ClienteS3EnMemoria;
import com.dacapo.seguridad.SeguridadPropiedades;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Archivos con el almacén S3 (un doble en memoria del cliente: sin red ni Docker) y límites de subida:
 * 3 por hora y 200 bytes por profesor, pequeños a propósito para probarlos.
 */
@SpringBootTest(properties = {
        "spring.flyway.schemas=pruebas_subidas", "spring.datasource.hikari.schema=pruebas_subidas",
        "dacapo.archivos.almacen=s3",
        "dacapo.archivos.s3.endpoint=https://s3.pruebas.invalid", "dacapo.archivos.s3.bucket=pruebas",
        "dacapo.archivos.s3.region=auto", "dacapo.archivos.s3.clave-acceso=no-es-una-clave",
        "dacapo.archivos.s3.clave-secreta=no-es-una-clave",
        "dacapo.archivos.limite.max-subidas=3", "dacapo.archivos.limite.ventana=1h",
        "dacapo.archivos.limite.cuota-profesor=200B"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SubidasApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String VIDEO = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";

    @TestConfiguration
    static class Doble {
        @Bean
        ClienteS3EnMemoria clienteS3() {
            return new ClienteS3EnMemoria();
        }
    }

    @Autowired MockMvcTester mvc;
    @Autowired SeguridadPropiedades propiedades;
    @Autowired ClienteS3 cliente;

    private ClienteS3EnMemoria bucket() {
        return (ClienteS3EnMemoria) cliente;
    }

    @Test
    void conS3LaDescargaPasaPorElBackendConLosPermisosDeLaClase() throws Exception {
        String profe = profesor();
        String curso = crearCurso(profe);
        String clase = crearClase(profe, curso);
        byte[] pdf = pdf(40);

        JsonNode edicion = json(subir(clase, pdf, profe), HttpStatus.CREATED);
        JsonNode archivo = edicion.get("clases").get(0).get("materiales").get(0).get("archivo");
        String url = archivo.get("url").asString();
        String ruta = url.replace("/api/materiales/", "").replace("/archivo", "");
        // en el bucket, con prefijo y el tipo comprobado; la URL es del backend, no del bucket
        assertThat(bucket().objetos.keySet()).anyMatch(k -> k.startsWith("materiales/") && k.endsWith(".pdf"));
        assertThat(url).doesNotContain("s3.pruebas.invalid");

        // borrador: el alumno no lo ve; su profesor sí, con las mismas cabeceras que en disco
        assertThat(get(url, estudiante())).hasStatus(HttpStatus.NOT_FOUND);
        MvcTestResult bajada = get(url, profe);
        assertThat(bajada).hasStatusOk();
        assertThat(bajada.getResponse().getContentAsByteArray()).isEqualTo(pdf);
        assertThat(bajada.getResponse().getContentType()).isEqualTo("application/pdf");
        assertThat(bajada.getResponse().getHeader("Content-Disposition")).startsWith("attachment");
        assertThat(bajada.getResponse().getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(bajada.getResponse().getHeader("Content-Security-Policy")).isEqualTo("default-src 'none'; sandbox");
        assertThat(bajada.getResponse().getHeader("Cache-Control")).contains("no-store");

        // al quitar el material se borra del bucket
        int antes = bucket().objetos.size();
        String material = edicion.get("clases").get(0).get("materiales").get(0).get("id").asString();
        assertThat(delete("/api/profesor/materiales/" + material, profe)).hasStatusOk();
        assertThat(bucket().objetos).hasSize(antes - 1);
        assertThat(ruta).isNotBlank();
    }

    @Test
    void masDeTresSubidasEnUnaHoraDan429ConRetryAfter() throws Exception {
        String profe = profesor();
        String clase = crearClase(profe, crearCurso(profe));
        for (int i = 0; i < 3; i++) assertThat(subir(clase, pdf(20), profe)).hasStatus(HttpStatus.CREATED);
        int enBucket = bucket().objetos.size();

        MvcTestResult cuarta = subir(clase, pdf(20), profe);
        assertThat(cuarta).hasStatus(HttpStatus.TOO_MANY_REQUESTS);
        long espera = Long.parseLong(cuarta.getResponse().getHeader("Retry-After"));
        assertThat(espera).isBetween(1L, 3601L);
        JsonNode p = JSON.readTree(cuarta.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(p.get("title").asString()).isEqualTo("Demasiadas subidas");
        assertThat(p.get("detail").asString()).contains("como máximo 3 cada hora").contains("Espera");
        assertThat(bucket().objetos).hasSize(enBucket); // no llegó al almacén

        // es por cuenta: otro profesor sigue pudiendo
        String otro = profesor();
        assertThat(subir(crearClase(otro, crearCurso(otro)), pdf(20), otro)).hasStatus(HttpStatus.CREATED);
    }

    @Test
    void pasarseDeLaCuotaDelProfesorDa413EnCastellano() throws Exception {
        String profe = profesor();
        String curso = crearCurso(profe);
        String clase = crearClase(profe, curso);
        assertThat(subir(clase, pdf(150), profe)).hasStatus(HttpStatus.CREATED);
        int enBucket = bucket().objetos.size();

        // la cuota es del profesor, sume en el curso o en otro suyo
        MvcTestResult otra = subir(crearClase(profe, crearCurso(profe)), pdf(60), profe);
        assertThat(otra).hasStatus(HttpStatus.PAYLOAD_TOO_LARGE);
        JsonNode p = JSON.readTree(otra.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(p.get("title").asString()).isEqualTo("Sin espacio para archivos");
        assertThat(p.get("errores").get("archivo").asString()).contains("ya ocupan").contains("Quita materiales");
        assertThat(p.get("cuota").asLong()).isEqualTo(200);
        assertThat(bucket().objetos).hasSize(enBucket);

        // lo que cabe, cabe
        assertThat(subir(clase, pdf(40), profe)).hasStatus(HttpStatus.CREATED);
    }

    // --- ayudas -------------------------------------------------------------------------------------

    private static byte[] pdf(int tamano) {
        byte[] b = new byte[tamano];
        Arrays.fill(b, (byte) ' ');
        System.arraycopy("%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII), 0, b, 0, 9);
        return b;
    }

    private String profesor() throws Exception {
        String correo = "subidas-" + UUID.randomUUID().toString().substring(0, 8) + "@dacapo.test";
        String clave = "Prueba-" + UUID.randomUUID();
        json(post("/api/admin/usuarios", Map.of("correo", correo, "clave", clave, "nombre", "Docente de prueba",
                "rol", "PROFESOR"), admin()), HttpStatus.CREATED);
        return json(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), null), HttpStatus.OK)
                .get("token").asString();
    }

    private String estudiante() throws Exception {
        return json(post("/api/auth/registro", Map.of("correo", "alumno-" + UUID.randomUUID().toString().substring(0, 8)
                + "@dacapo.test", "clave", "Prueba-" + UUID.randomUUID(), "nombre", "Estudiante de prueba"), null),
                HttpStatus.CREATED).get("token").asString();
    }

    private String admin() throws Exception {
        var a = propiedades.admin();
        return json(post("/api/auth/ingresar", Map.of("correo", a.correo(), "clave", a.clave()), null), HttpStatus.OK)
                .get("token").asString();
    }

    private String crearCurso(String token) throws Exception {
        var m = new HashMap<String, Object>();
        m.put("instrumento", "guitarra");
        m.put("nivel", "Inicial");
        m.put("titulo", "Curso de subidas");
        m.put("descripcion", "Descripción de prueba del curso.");
        m.put("acceso", "GRATIS");
        return json(post("/api/profesor/cursos", m, token), HttpStatus.CREATED).get("id").asString();
    }

    private String crearClase(String token, String curso) throws Exception {
        JsonNode clases = json(post("/api/profesor/cursos/" + curso + "/clases",
                Map.of("titulo", "Clase de subidas", "videoUrl", VIDEO), token), HttpStatus.CREATED).get("clases");
        return clases.get(clases.size() - 1).get("id").asString();
    }

    private MvcTestResult subir(String clase, byte[] datos, String token) {
        return mvc.post().uri("/api/profesor/clases/" + clase + "/materiales/archivo").multipart()
                .file(new MockMultipartFile("archivo", "tema.pdf", "application/octet-stream", datos))
                .param("titulo", "Material de prueba").header("Authorization", "Bearer " + token).exchange();
    }

    private MvcTestResult post(String uri, Map<String, ?> cuerpo, String token) throws Exception {
        String ip = "10.9." + (IPS.get() / 250) + "." + (IPS.getAndIncrement() % 250 + 1);
        var b = mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo))
                .with(req -> { req.setRemoteAddr(ip); return req; });
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult get(String uri, String token) {
        var b = mvc.get().uri(uri);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult delete(String uri, String token) {
        return mvc.delete().uri(uri).header("Authorization", "Bearer " + token).exchange();
    }

    private static JsonNode json(MvcTestResult r, HttpStatus esperado) throws Exception {
        assertThat(r).hasStatus(esperado);
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
