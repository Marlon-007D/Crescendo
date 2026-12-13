package com.dacapo.cuentas;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.seguridad.SeguridadPropiedades;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Panel de administración y cambio de contraseña, contra el PostgreSQL local (esquema "pruebas").
 * Las cuentas son de prueba (@dacapo.test) con contraseñas aleatorias; cada prueba usa sus propias IP.
 * La prueba del último ADMIN desactiva un momento al ADMIN inicial y lo reactiva al terminar.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String COOKIE = "dacapo_renovacion";

    @Autowired MockMvcTester mvc;
    @Autowired SeguridadPropiedades propiedades;
    @Autowired JdbcClient db;
    @Autowired JwtEncoder codificador;

    // --- acceso ---------------------------------------------------------------------------------

    @Test
    void soloElAdminEntraEnElPanel() throws Exception {
        String estudiante = token(json(registrar(correo(), clave()), HttpStatus.CREATED));
        Cuenta profesor = crearYEntrar("PROFESOR");
        String id = profesor.id;
        for (String t : List.of(estudiante, profesor.token)) {
            assertThat(get("/api/admin/usuarios", t)).hasStatus(HttpStatus.FORBIDDEN);
            assertThat(patch("/api/admin/usuarios/" + id + "/rol", Map.of("rol", "ADMIN"), t)).hasStatus(HttpStatus.FORBIDDEN);
            assertThat(patch("/api/admin/usuarios/" + id + "/estado", Map.of("activo", false), t)).hasStatus(HttpStatus.FORBIDDEN);
        }
        assertThat(get("/api/admin/usuarios", null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(patch("/api/admin/usuarios/" + id + "/rol", Map.of("rol", "ADMIN"), null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void unAdminDegradadoPierdeElPanelAunqueSuTokenDigaAdmin() throws Exception {
        Cuenta otroAdmin = crearYEntrar("ADMIN");
        assertThat(get("/api/admin/usuarios", otroAdmin.token)).hasStatusOk();
        assertThat(patch("/api/admin/usuarios/" + otroAdmin.id + "/rol", Map.of("rol", "PROFESOR"), admin())).hasStatusOk();
        // su token aún no ha caducado y dice ADMIN, pero la base ya no
        assertThat(get("/api/admin/usuarios", otroAdmin.token)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(post("/api/admin/usuarios", nuevo("PROFESOR"), otroAdmin.token)).hasStatus(HttpStatus.FORBIDDEN);
    }

    // --- listado ----------------------------------------------------------------------------------

    @Test
    void elListadoPaginaBuscaYFiltraSinDevolverClaves() throws Exception {
        String marca = "Busca" + uno();
        for (int i = 0; i < 3; i++) {
            var p = nuevo(i == 2 ? "ADMIN" : "PROFESOR");
            p.put("nombre", "Profe " + marca + " " + i);
            assertThat(post("/api/admin/usuarios", p, admin())).hasStatus(HttpStatus.CREATED);
        }
        String t = admin();
        JsonNode todo = json(get("/api/admin/usuarios?q=" + marca.toLowerCase(), t), HttpStatus.OK);
        assertThat(todo.get("total").asLong()).isEqualTo(3);
        assertThat(todo.get("pagina").asInt()).isZero();
        JsonNode fila = todo.get("usuarios").get(0);
        assertThat(fila.has("clave")).isFalse();
        assertThat(fila.has("claveHash")).isFalse();
        assertThat(fila.toString()).doesNotContain("$2a$").doesNotContain("$2b$");
        assertThat(fila.get("tieneClave").asBoolean()).isTrue();
        assertThat(fila.get("conGoogle").asBoolean()).isFalse();
        assertThat(fila.get("activo").asBoolean()).isTrue();
        assertThat(fila.get("nombre").asString()).as("los más recientes primero").endsWith(" 2");

        JsonNode pag = json(get("/api/admin/usuarios?q=" + marca + "&tamano=2&pagina=1", t), HttpStatus.OK);
        assertThat(pag.get("paginas").asInt()).isEqualTo(2);
        assertThat(pag.get("usuarios")).hasSize(1);
        assertThat(json(get("/api/admin/usuarios?q=" + marca + "&rol=ADMIN", t), HttpStatus.OK).get("total").asLong()).isEqualTo(1);
        assertThat(json(get("/api/admin/usuarios?q=" + marca + "&pagina=9", t), HttpStatus.OK).get("usuarios")).isEmpty();
        assertThat(json(get("/api/admin/usuarios?tamano=1000", t), HttpStatus.OK).get("tamano").asInt()).isEqualTo(100);
        assertThat(json(get("/api/admin/usuarios?q=%25", t), HttpStatus.OK).get("total").asLong())
                .as("%% se busca tal cual, no como comodín").isZero();
        // también por correo
        String correo = todo.get("usuarios").get(1).get("correo").asString();
        assertThat(json(get("/api/admin/usuarios?q=" + correo.toUpperCase(), t), HttpStatus.OK).get("total").asLong()).isEqualTo(1);

        assertThat(get("/api/admin/usuarios?rol=JEFE", t)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/admin/usuarios?pagina=dos", t)).hasStatus(HttpStatus.BAD_REQUEST)
                .hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
    }

    @Test
    void crearUsuarioAplicaLasReglasDeLaClave() throws Exception {
        String t = admin();
        var p = nuevo("PROFESOR");
        p.put("clave", "corta123");
        assertThat(errores(post("/api/admin/usuarios", p, t)).get("clave").asString()).contains("al menos 12 caracteres");
        p.put("clave", "Contraseña1234");
        assertThat(errores(post("/api/admin/usuarios", p, t)).get("clave").asString()).contains("demasiado común");
        p.put("clave", "ñ".repeat(37)); // 74 bytes
        assertThat(errores(post("/api/admin/usuarios", p, t)).get("clave").asString()).contains("72");
        String local = p.get("correo").substring(0, p.get("correo").indexOf('@'));
        p.put("clave", local + "-2026!");
        assertThat(errores(post("/api/admin/usuarios", p, t)).get("clave").asString()).contains("no puede contener tu correo");
        var estudiante = nuevo("ESTUDIANTE");
        assertThat(errores(post("/api/admin/usuarios", estudiante, t)).get("rol").asString()).isEqualTo("El rol debe ser PROFESOR o ADMIN.");
    }

    // --- rol y estado ------------------------------------------------------------------------------

    @Test
    void cambiarElRolCierraSusSesiones() throws Exception {
        Cuenta profe = crearYEntrar("PROFESOR");
        String otraCookie = cookie(ingresar(profe.correo, profe.clave));

        JsonNode r = json(patch("/api/admin/usuarios/" + profe.id + "/rol", Map.of("rol", "ADMIN"), admin()), HttpStatus.OK);
        assertThat(r.get("rol").asString()).isEqualTo("ADMIN");
        assertThat(renovar(profe.cookie)).as("sesión 1 cerrada").hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(renovar(otraCookie)).as("sesión 2 cerrada").hasStatus(HttpStatus.UNAUTHORIZED);

        // al volver a ingresar ya tiene el rol nuevo
        MvcTestResult otra = ingresar(profe.correo, profe.clave);
        assertThat(json(otra, HttpStatus.OK).get("usuario").get("rol").asString()).isEqualTo("ADMIN");
        // mismo rol: no cambia nada ni cierra sesiones
        assertThat(patch("/api/admin/usuarios/" + profe.id + "/rol", Map.of("rol", "ADMIN"), admin())).hasStatusOk();
        assertThat(renovar(cookie(otra))).hasStatusOk();

        assertThat(errores(patch("/api/admin/usuarios/" + profe.id + "/rol", Map.of("rol", "JEFE"), admin())).get("rol").asString())
                .isEqualTo("El rol debe ser ESTUDIANTE, PROFESOR o ADMIN.");
        assertThat(patch("/api/admin/usuarios/" + UUID.randomUUID() + "/rol", Map.of("rol", "ADMIN"), admin())).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(patch("/api/admin/usuarios/no-es-un-id/rol", Map.of("rol", "ADMIN"), admin())).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void desactivarCierraSesionesYNoDejaIngresarNiRenovar() throws Exception {
        Cuenta profe = crearYEntrar("PROFESOR");
        JsonNode r = json(patch("/api/admin/usuarios/" + profe.id + "/estado", Map.of("activo", false), admin()), HttpStatus.OK);
        assertThat(r.get("activo").asBoolean()).isFalse();

        assertThat(renovar(profe.cookie)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get("/api/auth/yo", profe.token)).as("su token de acceso ya no sirve para /yo").hasStatus(HttpStatus.UNAUTHORIZED);
        MvcTestResult inactivo = ingresar(profe.correo, profe.clave);
        MvcTestResult noExiste = ingresar(correo(), clave());
        assertThat(inactivo).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(cuerpo(inactivo)).as("mismo error que un correo inexistente").isEqualTo(cuerpo(noExiste));
        assertThat(inactivo.getResponse().getHeader("Set-Cookie")).isNull();

        // mismo tiempo: la contraseña se compara igual (con BCrypt) aunque la cuenta esté inactiva
        List<Long> a = new ArrayList<>(), b = new ArrayList<>();
        for (int i = 0; i < 3; i++) { // 1 + 3 fallos con este correo: por debajo del límite de 5
            a.add(tiempo(() -> ingresar(profe.correo, profe.clave)));
            b.add(tiempo(() -> ingresar(correo(), clave())));
        }
        long ma = mediana(a), mb = mediana(b);
        System.out.printf("Ingreso, mediana: cuenta inactiva %d ms, correo inexistente %d ms%n", ma, mb);
        assertThat((double) Math.max(ma, mb) / Math.max(1, Math.min(ma, mb))).as("inactiva %d / no existe %d", ma, mb).isLessThan(1.6);

        // reactivada vuelve a entrar
        assertThat(patch("/api/admin/usuarios/" + profe.id + "/estado", Map.of("activo", true), admin())).hasStatusOk();
        assertThat(ingresar(profe.correo, profe.clave)).hasStatusOk();
    }

    @Test
    void unAdminNoSeQuitaElRolNiSeDesactiva() throws Exception {
        Cuenta a = crearYEntrar("ADMIN");
        MvcTestResult rol = patch("/api/admin/usuarios/" + a.id + "/rol", Map.of("rol", "PROFESOR"), a.token);
        assertThat(rol).hasStatus(HttpStatus.CONFLICT);
        assertThat(cuerpoJson(rol).get("detail").asString()).contains("tu propio rol");
        MvcTestResult estado = patch("/api/admin/usuarios/" + a.id + "/estado", Map.of("activo", false), a.token);
        assertThat(estado).hasStatus(HttpStatus.CONFLICT);
        assertThat(cuerpoJson(estado).get("detail").asString()).contains("tu propia cuenta");
        assertThat(renovar(a.cookie)).as("sus sesiones siguen abiertas").hasStatusOk();
        assertThat(fila(a.id)).containsEntry("rol", "ADMIN").containsEntry("activo", true);
    }

    /**
     * Solo quedan dos ADMIN activos y cada uno intenta degradar al otro a la vez: uno gana y el otro recibe
     * 409 (o 403 si llegó cuando ya no era ADMIN). Nunca se quedan los dos sin rol.
     */
    @Test
    void nuncaQuedaElSistemaSinUnAdminActivo() throws Exception {
        Cuenta a = crearYEntrar("ADMIN"), b = crearYEntrar("ADMIN");
        List<String> apartados = db.sql("SELECT id::text FROM usuario WHERE rol = 'ADMIN' AND activo AND id NOT IN (?::uuid, ?::uuid)")
                .params(a.id, b.id).query(String.class).list();
        try {
            for (String otro : apartados) {
                assertThat(patch("/api/admin/usuarios/" + otro + "/estado", Map.of("activo", false), a.token)).hasStatusOk();
            }
            assertThat(db.sql("SELECT count(*) FROM usuario WHERE rol = 'ADMIN' AND activo").query(Integer.class).single()).isEqualTo(2);

            for (int ronda = 0; ronda < 3; ronda++) {
                ExecutorService hilos = Executors.newFixedThreadPool(2);
                CountDownLatch salida = new CountDownLatch(1);
                Future<Integer> ab = hilos.submit(() -> { salida.await(); return estado(patch("/api/admin/usuarios/" + b.id + "/rol", Map.of("rol", "PROFESOR"), a.token)); });
                Future<Integer> ba = hilos.submit(() -> { salida.await(); return estado(patch("/api/admin/usuarios/" + a.id + "/rol", Map.of("rol", "PROFESOR"), b.token)); });
                salida.countDown();
                List<Integer> codigos = List.of(ab.get(), ba.get());
                hilos.shutdown();
                assertThat(codigos).as("ronda %d", ronda).containsOnlyOnce(200);
                assertThat(codigos).as("ronda %d", ronda).containsAnyOf(409, 403);
                assertThat(db.sql("SELECT count(*) FROM usuario WHERE rol = 'ADMIN' AND activo").query(Integer.class).single())
                        .as("ronda %d", ronda).isEqualTo(1);
                // el ganador vuelve a hacer ADMIN al otro para la ronda siguiente
                Cuenta ganador = codigos.get(0) == 200 ? a : b, perdedor = ganador == a ? b : a;
                assertThat(patch("/api/admin/usuarios/" + perdedor.id + "/rol", Map.of("rol", "ADMIN"), ganador.token)).hasStatusOk();
                perdedor.token = token(json(ingresar(perdedor.correo, perdedor.clave), HttpStatus.OK));
            }
        } finally {
            for (String otro : apartados) {
                assertThat(patch("/api/admin/usuarios/" + otro + "/estado", Map.of("activo", true), a.token)).hasStatusOk();
            }
        }
    }

    // --- cambiar la contraseña ---------------------------------------------------------------------

    @Test
    void cambiarLaClaveCierraLasDemasSesionesYAbreUnaNueva() throws Exception {
        String correo = correo(), vieja = clave(), nueva = clave();
        JsonNode s1 = json(registrar(correo, vieja), HttpStatus.CREATED);
        String cookie1 = cookie(registrarUltima), cookie2 = cookie(ingresar(correo, vieja));

        MvcTestResult r = cambiar(token(s1), cookie1, vieja, nueva, ip());
        JsonNode s = json(r, HttpStatus.OK);
        assertThat(r.getResponse().getHeader("Cache-Control")).isEqualTo("no-store");
        String cookieNueva = cookie(r);
        assertThat(cookieNueva).isNotEqualTo(cookie1);
        assertThat(s.get("usuario").get("tieneClave").asBoolean()).isTrue();

        assertThat(renovar(cookie1)).as("la sesión desde la que se cambió también se renueva").hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(renovar(cookie2)).as("otro dispositivo").hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(renovar(cookieNueva)).hasStatusOk();
        assertThat(ingresar(correo, vieja)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(ingresar(correo, nueva)).hasStatusOk();
    }

    @Test
    void cambiarLaClaveValidaLaActualYLaNueva() throws Exception {
        String correo = correo(), vieja = clave();
        String t = token(json(registrar(correo, vieja), HttpStatus.CREATED));
        String ip = ip();
        assertThat(errores(cambiar(t, null, clave(), clave(), ip)).get("claveActual").asString())
                .isEqualTo("La contraseña actual no es correcta.");
        assertThat(errores(cambiar(t, null, vieja, "corta123", ip)).get("claveNueva").asString()).contains("al menos 12");
        assertThat(errores(cambiar(t, null, vieja, "Contraseña1234", ip)).get("claveNueva").asString()).contains("demasiado común");
        assertThat(errores(cambiar(t, null, vieja, vieja, ip)).get("claveNueva").asString()).contains("distinta de la actual");
        assertThat(errores(cambiar(t, null, vieja, "ñ".repeat(37), ip)).get("claveNueva").asString()).contains("72");
        assertThat(cambiar(null, null, vieja, clave(), ip)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(ingresar(correo, vieja)).as("nada ha cambiado").hasStatusOk();

        // los fallos con la actual cuentan para el límite de ingresos de ese correo (5 en 15 min)
        for (int i = 0; i < 5; i++) cambiar(t, null, clave(), clave(), ip()); // el ingreso correcto de arriba reinició la cuenta
        MvcTestResult bloqueado = cambiar(t, null, vieja, clave(), ip());
        assertThat(bloqueado).hasStatus(HttpStatus.TOO_MANY_REQUESTS).containsHeader("Retry-After");
    }

    @Test
    void unaCuentaSoloGoogleNoTieneClaveQueCambiar() throws Exception {
        String correo = correo();
        UUID id = db.sql("INSERT INTO usuario (correo, clave_hash, nombre, rol, creado_en) VALUES (?, NULL, 'Gala de prueba', 'ESTUDIANTE', now()) RETURNING id")
                .param(correo).query(UUID.class).single();
        String t = firmar(id);
        assertThat(json(get("/api/auth/yo", t), HttpStatus.OK).get("tieneClave").asBoolean()).isFalse();
        MvcTestResult r = cambiar(t, null, "", clave(), ip());
        assertThat(r).hasStatus(HttpStatus.CONFLICT);
        assertThat(cuerpoJson(r).get("detail").asString()).contains("Google");
        assertThat(db.sql("SELECT clave_hash FROM usuario WHERE id = ?").param(id).query(String.class).optional()).isEmpty();
    }

    @Test
    void unaCuentaDesactivadaNoCambiaLaClave() throws Exception {
        Cuenta profe = crearYEntrar("PROFESOR");
        assertThat(patch("/api/admin/usuarios/" + profe.id + "/estado", Map.of("activo", false), admin())).hasStatusOk();
        assertThat(cambiar(profe.token, profe.cookie, profe.clave, clave(), ip())).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    // --- ayudas ------------------------------------------------------------------------------------

    private static final class Cuenta {
        String id, correo, clave, token, cookie;
    }

    private MvcTestResult registrarUltima;

    /** Un ADMIN crea la cuenta y la persona ingresa: su id, su token y su cookie. */
    private Cuenta crearYEntrar(String rol) throws Exception {
        var p = nuevo(rol);
        JsonNode creado = json(post("/api/admin/usuarios", p, admin()), HttpStatus.CREATED);
        MvcTestResult r = ingresar(p.get("correo"), p.get("clave"));
        var c = new Cuenta();
        c.id = creado.get("id").asString();
        c.correo = p.get("correo");
        c.clave = p.get("clave");
        c.token = token(json(r, HttpStatus.OK));
        c.cookie = cookie(r);
        return c;
    }

    private String admin() throws Exception {
        var a = propiedades.admin();
        return token(json(ingresar(a.correo(), a.clave()), HttpStatus.OK));
    }

    private Map<String, Object> fila(String id) {
        return db.sql("SELECT rol, activo FROM usuario WHERE id = ?::uuid").param(id).query().singleRow();
    }

    private MvcTestResult registrar(String correo, String clave) throws Exception {
        registrarUltima = post("/api/auth/registro", Map.of("correo", correo, "clave", clave, "nombre", "Persona de prueba"), null);
        return registrarUltima;
    }

    private MvcTestResult ingresar(String correo, String clave) throws Exception {
        return post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), null);
    }

    private MvcTestResult renovar(String cookie) {
        return mvc.post().uri("/api/auth/renovar").cookie(new Cookie(COOKIE, cookie))
                .with(req -> { req.setRemoteAddr(ip()); return req; }).exchange();
    }

    private MvcTestResult cambiar(String token, String cookie, String actual, String nueva, String ip) throws Exception {
        var b = mvc.post().uri("/api/auth/cambiar-clave").contentType(MediaType.APPLICATION_JSON)
                .content(JSON.writeValueAsString(Map.of("claveActual", actual, "claveNueva", nueva)))
                .with(req -> { req.setRemoteAddr(ip); return req; });
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        if (cookie != null) b = b.cookie(new Cookie(COOKIE, cookie));
        return b.exchange();
    }

    private MvcTestResult post(String uri, Map<String, ?> cuerpo, String token) throws Exception {
        var b = mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo))
                .with(req -> { req.setRemoteAddr(ip()); return req; });
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult patch(String uri, Map<String, ?> cuerpo, String token) throws Exception {
        var b = mvc.patch().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo))
                .with(req -> { req.setRemoteAddr(ip()); return req; });
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private MvcTestResult get(String uri, String token) {
        var b = mvc.get().uri(uri);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private static int estado(MvcTestResult r) {
        return r.getResponse().getStatus();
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

    private static String token(JsonNode sesion) {
        return sesion.get("token").asString();
    }

    private static String cookie(MvcTestResult r) {
        String h = r.getResponse().getHeader("Set-Cookie");
        assertThat(h).startsWith(COOKIE + "=");
        return h.substring(COOKIE.length() + 1, h.indexOf(';'));
    }

    /** Token de acceso válido para una cuenta creada directamente en la base (como haría el ingreso). */
    private String firmar(UUID id) {
        Instant ahora = Instant.now();
        var claims = JwtClaimsSet.builder().issuer("dacapo").subject(id.toString()).issuedAt(ahora)
                .expiresAt(ahora.plusSeconds(600)).claim("roles", List.of("ESTUDIANTE")).build();
        return codificador.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).type("JWT").build(), claims))
                .getTokenValue();
    }

    private static Map<String, String> nuevo(String rol) {
        var m = new java.util.HashMap<String, String>();
        m.put("correo", correo());
        m.put("clave", clave());
        m.put("nombre", "Persona de prueba");
        m.put("rol", rol);
        return m;
    }

    private static String ip() {
        int n = IPS.getAndIncrement();
        return "10.7." + (n / 250) + "." + (n % 250 + 1);
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private static String correo() {
        return "admin-" + uno() + "@dacapo.test";
    }

    private static String clave() {
        return "Prueba-" + UUID.randomUUID();
    }

    private interface Llamada { Object hacer() throws Exception; }

    private static long tiempo(Llamada l) throws Exception {
        long t = System.nanoTime();
        l.hacer();
        return (System.nanoTime() - t) / 1_000_000;
    }

    private static long mediana(List<Long> v) {
        var o = new ArrayList<>(v);
        o.sort(null);
        return o.get(o.size() / 2);
    }
}
