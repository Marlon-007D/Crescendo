package com.dacapo.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dacapo.archivos.Archivos;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.AclEntry;
import java.nio.file.attribute.AclFileAttributeView;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.PlatformTransactionManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Los datos de demostración contra el PostgreSQL local, en su propio esquema: qué crean y qué se borra. */
@SpringBootTest(properties = {"spring.flyway.schemas=pruebas_demo", "spring.datasource.hikari.schema=pruebas_demo",
        "dacapo.demo=true"})
@AutoConfigureMockMvc
@ActiveProfiles({"dev", "test"})
@ExtendWith(OutputCaptureExtension.class)
class DatosDemoTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final List<String> TABLAS = List.of("usuario", "curso", "unidad", "clase", "material", "plan",
            "suscripcion", "progreso");
    private static final String PROFESOR = "demo-profesor@dacapo.test";
    private static final String ESTUDIANTE = "demo-estudiante@dacapo.test";
    private static final String SIN_PLAN = "demo-estudiante-sin-plan@dacapo.test";
    private static final String ADMIN = "demo-admin@dacapo.test";
    private static final String CURSO = "demo-piano-desde-cero";

    @TempDir static Path carpeta;

    @DynamicPropertySource
    static void carpetaDeClaves(DynamicPropertyRegistry r) {
        r.add("dacapo.demo-directorio", () -> carpeta.resolve("claves").toString());
    }

    @Autowired DatosDemo demo;
    @Autowired @Qualifier("adminInicial") ApplicationRunner adminInicial;
    @Autowired JdbcClient db;
    @Autowired MockMvcTester mvc;
    @Autowired PasswordEncoder claves;
    @Autowired Clock reloj;
    @Autowired PlatformTransactionManager tm;
    @Autowired Archivos archivos;

    private static int ip = 1;

    @BeforeEach
    void desdeCero() {
        db.sql("DELETE FROM usuario WHERE correo LIKE '%@dacapo.test' AND NOT demo").update();
        demo.borrar();
        demo.crear();
    }

    @Test
    void creaLasCuatroCuentasMarcadasConClavesAlAzarQueSoloEstanEnElArchivo(CapturedOutput salida) throws Exception {
        assertThat(db.sql("SELECT correo || ' ' || rol FROM usuario WHERE demo ORDER BY correo").query(String.class).list())
                .containsExactlyInAnyOrder(PROFESOR + " PROFESOR", ESTUDIANTE + " ESTUDIANTE", SIN_PLAN + " ESTUDIANTE",
                        ADMIN + " ADMIN");
        Map<String, String> c = clavesDelArchivo();
        assertThat(c).containsOnlyKeys(PROFESOR, ESTUDIANTE, SIN_PLAN, ADMIN);
        assertThat(c.values()).doesNotHaveDuplicates().allSatisfy(k -> assertThat(k.length()).isGreaterThanOrEqualTo(12));
        c.forEach((correo, clave) -> {
            String hash = db.sql("SELECT clave_hash FROM usuario WHERE correo = ?").param(correo).query(String.class).single();
            assertThat(claves.matches(clave, hash)).as(correo).isTrue();
            assertThat(salida.getAll().contains(clave)).as("la clave de " + correo + " sale por la consola").isFalse();
        });
        assertThat(salida.getAll()).contains(demo.archivo().toString());
        soloLoAbreSuDueno(demo.archivo());
    }

    @Test
    void elCursoTieneTresUnidadesOchoClasesUnVideoYReunion() throws Exception {
        JsonNode plan = json(get("/api/cursos/" + CURSO + "/plan", null), HttpStatus.OK);
        assertThat(plan.get("curso").get("titulo").asString()).isEqualTo("Piano desde cero");
        assertThat(plan.get("curso").get("descripcion").asString()).startsWith("[Datos de prueba]");
        assertThat(plan.get("unidades").size()).isEqualTo(3);
        assertThat(plan.get("totalClases").asInt()).isEqualTo(8);
        assertThat(db.sql("SELECT count(*) FROM curso WHERE id = ? AND demo AND estado = 'PUBLICADO' AND acceso = 'SUSCRIPTORES' "
                + "AND reunion_horario IS NOT NULL AND reunion_zona = 'America/Guayaquil'").param(CURSO).query(Long.class).single())
                .isEqualTo(1);
        assertThat(contar("clase WHERE curso_id = '" + CURSO + "' AND descripcion <> '' AND objetivos <> ''")).isEqualTo(8);
        assertThat(contar("clase WHERE curso_id = '" + CURSO + "' AND video_id IS NOT NULL")).isEqualTo(1);
        // la primera, sin sesión; la segunda la pide
        assertThat(get("/api/clases/demo-piano-1-1", null)).hasStatusOk();
        assertThat(get("/api/clases/demo-piano-1-2", null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void unEstudianteLoVeTodoConSuAvanceYElOtroVeCandados() throws Exception {
        String conPlan = ingresar(ESTUDIANTE);
        JsonNode plan = json(get("/api/cursos/" + CURSO + "/plan", conPlan), HttpStatus.OK);
        assertThat(plan.toString()).doesNotContain("bloqueada");
        assertThat(plan.has("reunion")).isTrue();
        assertThat(contar("progreso p JOIN usuario u ON u.id = p.usuario_id WHERE u.demo")).isEqualTo(3);
        assertThat(plan.get("unidades").get(0).get("vistas").asInt()).isEqualTo(3);
        assertThat(json(get("/api/suscripcion", conPlan), HttpStatus.OK).get("estado").asString()).isEqualTo("vigente");
        assertThat(contar("suscripcion WHERE origen = 'MANUAL'")).isEqualTo(1);

        String sinPlan = ingresar(SIN_PLAN);
        assertThat(get("/api/clases/demo-piano-1-1", sinPlan)).hasStatusOk();
        assertThat(get("/api/clases/demo-piano-1-2", sinPlan)).hasStatus(HttpStatus.FORBIDDEN);
        JsonNode candados = json(get("/api/cursos/" + CURSO + "/plan", sinPlan), HttpStatus.OK);
        assertThat(candados.get("unidades").get(0).get("clases").get(1).get("bloqueada").asBoolean()).isTrue();
        assertThat(candados.has("reunion")).isFalse();
    }

    @Test
    void ejecutarloDosVecesNoDuplicaNiCambiaNada() throws Exception {
        Map<String, List<String>> antes = foto();
        String archivo = Files.readString(demo.archivo());
        demo.crear();
        assertThat(foto()).isEqualTo(antes);
        assertThat(Files.readString(demo.archivo())).isEqualTo(archivo);
    }

    @Test
    void siSePierdeElArchivoSoloRenuevaLasClavesDeDemostracion() throws Exception {
        List<String> ajenas = db.sql("SELECT clave_hash FROM usuario WHERE NOT demo ORDER BY id").query(String.class).list();
        Files.delete(demo.archivo());
        demo.crear();
        assertThat(clavesDelArchivo()).hasSize(4);
        ingresar(PROFESOR); // la del archivo nuevo vale
        assertThat(db.sql("SELECT clave_hash FROM usuario WHERE NOT demo ORDER BY id").query(String.class).list()).isEqualTo(ajenas);
        assertThat(contar("usuario WHERE demo")).isEqualTo(4);
    }

    @Test
    void borrarQuitaSoloLoDeDemostracion() throws Exception {
        demo.borrar();
        // datos ajenos parecidos: mismo prefijo de correo y curso de otro profesor
        db.sql("INSERT INTO usuario (correo, nombre, rol) VALUES ('demo-ajena@dacapo.test', 'Ajena', 'PROFESOR')").update();
        db.sql("INSERT INTO curso (id, instrumento_slug, titulo, nivel, descripcion, orden, profesor_id) "
                + "SELECT 'demo-ajeno', 'piano', 'Ajeno', 'Inicial', 'x', 900, id FROM usuario WHERE correo = 'demo-ajena@dacapo.test'").update();
        try {
            Map<String, List<String>> antes = foto();
            demo.crear();
            assertThat(foto()).isNotEqualTo(antes);
            demo.borrar();
            assertThat(foto()).isEqualTo(antes);
            assertThat(demo.archivo()).doesNotExist();
            demo.borrar(); // sin nada que borrar tampoco falla
            assertThat(foto()).isEqualTo(antes);
        } finally {
            db.sql("DELETE FROM curso WHERE id = 'demo-ajeno'").update();
        }
    }

    @Test
    void siElCorreoYaEsDeOtraCuentaNoLaTocaNiCreaNada() {
        demo.borrar();
        db.sql("INSERT INTO usuario (correo, nombre, clave_hash, rol) VALUES (?, 'De antes', 'x', 'ESTUDIANTE')").param(ADMIN).update();
        Map<String, List<String>> antes = foto();
        assertThatThrownBy(demo::crear).isInstanceOf(IllegalStateException.class).hasMessageContaining(ADMIN);
        assertThat(foto()).isEqualTo(antes);
        assertThat(demo.archivo()).doesNotExist();
        demo.borrar();
        assertThat(foto()).isEqualTo(antes);
    }

    @Test
    void noEscribeClavesDentroDeUnRepositorioNiDeOneDrive() throws IOException {
        demo.borrar();
        Map<String, List<String>> antes = foto();
        Path repo = Files.createDirectories(carpeta.resolve("repo"));
        Files.createDirectories(repo.resolve(".git"));
        for (Path mala : List.of(repo.resolve("claves"), carpeta.resolve("OneDrive - Escuela").resolve("claves"))) {
            assertThatThrownBy(() -> otro("jdbc:postgresql://127.0.0.1:5432/dacapo", mala).crear())
                    .isInstanceOf(IllegalStateException.class).hasMessageContaining("DACAPO_DEMO_DIR");
            assertThat(mala).doesNotExist();
        }
        assertThat(foto()).isEqualTo(antes);
    }

    @Test
    void soloTrabajaConUnaBaseDelPropioEquipo() {
        Map<String, List<String>> antes = foto();
        for (String url : List.of("jdbc:postgresql://db.example.org:5432/dacapo",
                "jdbc:postgresql://localhost,db.example.org/dacapo", "jdbc:postgresql://localhost.example.org/dacapo")) {
            DatosDemo remoto = otro(url, carpeta.resolve("remoto"));
            assertThatThrownBy(remoto::crear).as(url).isInstanceOf(IllegalStateException.class);
            assertThatThrownBy(remoto::borrar).as(url).isInstanceOf(IllegalStateException.class);
        }
        assertThat(foto()).isEqualTo(antes);
        assertThat(carpeta.resolve("remoto")).doesNotExist();
    }

    @Test
    void elAdminDeDemostracionNoImpideCrearElPrimeroDeVerdad() throws Exception {
        db.sql("DELETE FROM usuario WHERE rol = 'ADMIN' AND NOT demo").update();
        adminInicial.run(new DefaultApplicationArguments());
        assertThat(contar("usuario WHERE rol = 'ADMIN' AND NOT demo")).isEqualTo(1);
    }

    // --- ayudas ---------------------------------------------------------------------------------------

    private static void soloLoAbreSuDueno(Path archivo) throws IOException {
        if (archivo.getFileSystem().supportedFileAttributeViews().contains("posix")) {
            assertThat(PosixFilePermissions.toString(Files.getPosixFilePermissions(archivo))).isEqualTo("rw-------");
        } else {
            var acl = Files.getFileAttributeView(archivo, AclFileAttributeView.class);
            assertThat(acl.getAcl()).extracting(AclEntry::principal).containsOnly(Files.getOwner(archivo));
        }
    }

    private DatosDemo otro(String url, Path dir) {
        return new DatosDemo(db, claves, reloj, tm, archivos, url, dir.toString());
    }

    private long contar(String desde) {
        return db.sql("SELECT count(*) FROM " + desde).query(Long.class).single();
    }

    /** Todas las filas de todas las tablas, como texto. */
    private Map<String, List<String>> foto() {
        var f = new HashMap<String, List<String>>();
        for (String t : TABLAS) f.put(t, db.sql("SELECT x::text FROM " + t + " x ORDER BY 1").query(String.class).list());
        return f;
    }

    private Map<String, String> clavesDelArchivo() throws IOException {
        var c = new HashMap<String, String>();
        for (String l : Files.readAllLines(demo.archivo())) {
            if (l.startsWith("#") || l.isBlank()) continue;
            String[] partes = l.split(" = ", 2);
            c.put(partes[0], partes[1]);
        }
        return c;
    }

    private String ingresar(String correo) throws Exception {
        String ipPropia = "10.77.0." + ip++;
        MvcTestResult r = mvc.post().uri("/api/auth/ingresar").contentType(MediaType.APPLICATION_JSON)
                .with(q -> { q.setRemoteAddr(ipPropia); return q; })
                .content(JSON.writeValueAsString(Map.of("correo", correo, "clave", clavesDelArchivo().get(correo)))).exchange();
        return json(r, HttpStatus.OK).get("token").asString();
    }

    private MvcTestResult get(String uri, String token) {
        var q = mvc.get().uri(uri);
        if (token != null) q = q.header("Authorization", "Bearer " + token);
        return q.exchange();
    }

    private static JsonNode json(MvcTestResult r, HttpStatus esperado) throws Exception {
        assertThat(r).hasStatus(esperado);
        return JSON.readTree(r.getResponse().getContentAsByteArray());
    }
}
