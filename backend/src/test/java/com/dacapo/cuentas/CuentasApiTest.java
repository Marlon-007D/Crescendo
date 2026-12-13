package com.dacapo.cuentas;

import static org.assertj.core.api.Assertions.assertThat;

import com.dacapo.seguridad.SeguridadPropiedades;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Pruebas de integración de las cuentas contra el PostgreSQL local (esquema "pruebas", vaciado al empezar).
 * Cada prueba usa su propia IP de origen para que los límites por IP no se crucen entre pruebas.
 * Las contraseñas son de prueba y aleatorias; el secreto JWT y la clave del ADMIN se generan al arrancar.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CuentasApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String COOKIE = "dacapo_renovacion";
    private static final String CREDENCIALES = "Correo o contraseña incorrectos.";

    @Autowired MockMvcTester mvc;
    @Autowired SeguridadPropiedades propiedades;
    @Autowired JwtEncoder codificador;

    // --- registro -----------------------------------------------------------------------------

    @Test
    void registroCreaEstudianteNormalizaElCorreoYAbreSesion() throws Exception {
        String ip = ip(), clave = clave();
        MvcTestResult r = post("/api/auth/registro",
                Map.of("correo", "  Ana." + uno() + "@Ejemplo.TEST ", "clave", clave, "nombre", "Ana", "rol", "ADMIN"), ip, null);
        assertThat(r).hasStatus(HttpStatus.CREATED).hasHeader("Cache-Control", "no-store");
        JsonNode s = json(r);
        assertThat(s.get("tipo").asString()).isEqualTo("Bearer");
        assertThat(s.get("usuario").get("rol").asString()).as("el registro abierto solo crea ESTUDIANTES").isEqualTo("ESTUDIANTE");
        assertThat(s.get("usuario").get("correo").asString()).startsWith("ana.").endsWith("@ejemplo.test");
        assertThat(Instant.parse(s.get("expiraEn").asString())).isBetween(Instant.now().plusSeconds(14 * 60), Instant.now().plusSeconds(15 * 60 + 5));

        String setCookie = r.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).startsWith(COOKIE + "=").contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth",
                "Max-Age=1209600");

        JsonNode yo = json(get("/api/auth/yo", token(s)), HttpStatus.OK);
        assertThat(yo.get("id").asString()).isEqualTo(s.get("usuario").get("id").asString());
        assertThat(yo.has("claveHash")).isFalse();
    }

    @Test
    void registroValidaCorreoYContrasena() throws Exception {
        String ip = ip(), correo = correo();
        assertThat(errores(post("/api/auth/registro", Map.of("correo", "sin-arroba", "clave", clave(), "nombre", "A"), ip, null))
                .get("correo").asString()).isEqualTo("Escribe un correo válido.");
        assertThat(errores(post("/api/auth/registro", Map.of("correo", "a@b", "clave", clave(), "nombre", "A"), ip, null))
                .get("correo").asString()).isEqualTo("Escribe un correo válido.");
        assertThat(errores(post("/api/auth/registro", Map.of("correo", correo, "clave", "corta123", "nombre", "A"), ip, null))
                .get("clave").asString()).contains("al menos 12 caracteres");
        assertThat(errores(post("/api/auth/registro", Map.of("correo", correo, "clave", "Contraseña1234", "nombre", "A"), ip, null))
                .get("clave").asString()).contains("demasiado común");
        String local = correo.substring(0, correo.indexOf('@'));
        assertThat(errores(post("/api/auth/registro", Map.of("correo", correo, "clave", local + "-2026!", "nombre", "A"), ip, null))
                .get("clave").asString()).contains("no puede contener tu correo");

        assertThat(post("/api/auth/registro", Map.of("correo", correo, "clave", clave(), "nombre", "A"), ip, null)).hasStatus(HttpStatus.CREATED);
        MvcTestResult otra = post("/api/auth/registro", Map.of("correo", correo.toUpperCase(), "clave", clave(), "nombre", "B"), ip, null);
        assertThat(otra).hasStatus(HttpStatus.CONFLICT);
        assertThat(json(otra).get("detail").asString()).isEqualTo("Ya existe una cuenta con ese correo.");
    }

    @Test
    void contrasenaDeMasDe72BytesSeRechaza() throws Exception {
        String ip = ip(), correo = correo();
        String de72 = "ñ".repeat(36);              // 36 caracteres, 72 bytes en UTF-8
        String de74 = "ñ".repeat(37);              // 74 bytes
        assertThat(de72.getBytes(StandardCharsets.UTF_8)).hasSize(72);

        assertThat(errores(post("/api/auth/registro", Map.of("correo", correo, "clave", de74, "nombre", "A"), ip, null))
                .get("clave").asString()).contains("72 bytes");
        assertThat(post("/api/auth/registro", Map.of("correo", correo, "clave", de72, "nombre", "A"), ip, null)).hasStatus(HttpStatus.CREATED);

        // BCrypt daría por buena esta (ignora lo que pasa de 72 bytes): el backend la rechaza
        MvcTestResult larga = post("/api/auth/ingresar", Map.of("correo", correo, "clave", de72 + "x"), ip, null);
        assertThat(larga).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(json(larga).get("detail").asString()).isEqualTo(CREDENCIALES);
        assertThat(post("/api/auth/ingresar", Map.of("correo", correo, "clave", de72), ip, null)).hasStatus(HttpStatus.OK);
    }

    // --- ingreso ------------------------------------------------------------------------------

    @Test
    void ingresoCorrecto() throws Exception {
        String ip = ip(), correo = correo(), clave = clave();
        registrar(correo, clave, ip);
        MvcTestResult r = post("/api/auth/ingresar", Map.of("correo", " " + correo.toUpperCase() + " ", "clave", clave), ip, null);
        assertThat(r).hasStatusOk();
        assertThat(r.getResponse().getHeader("Set-Cookie")).startsWith(COOKIE + "=");
        assertThat(get("/api/auth/yo", token(json(r)))).hasStatusOk();
    }

    @Test
    void ingresoIncorrectoNoRevelaSiElCorreoExiste() throws Exception {
        String correo = correo();
        registrar(correo, clave(), ip());
        MvcTestResult existe = post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave()), ip(), null);
        MvcTestResult noExiste = post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip(), null);
        assertThat(existe).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(noExiste).hasStatus(HttpStatus.UNAUTHORIZED);
        JsonNode a = json(existe), b = json(noExiste);
        assertThat(a.get("detail").asString()).isEqualTo(CREDENCIALES);
        assertThat(List.of(a.get("title"), a.get("detail"), a.get("status")))
                .isEqualTo(List.of(b.get("title"), b.get("detail"), b.get("status")));
        assertThat(existe.getResponse().getHeader("Set-Cookie")).isNull();
    }

    /** Mismo trabajo (una comparación BCrypt) exista o no el correo: tiempos parecidos. */
    @Test
    void ingresoIncorrectoTardaLoMismoExistaONoElCorreo() throws Exception {
        String correo = correo();
        registrar(correo, clave(), ip());
        List<Long> existe = new ArrayList<>(), noExiste = new ArrayList<>();
        for (int i = 0; i < 5; i++) { // 5 fallos por correo: justo el límite, sin llegar al 429
            existe.add(tiempo(() -> post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave()), ip(), null)));
            noExiste.add(tiempo(() -> post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip(), null)));
        }
        long a = mediana(existe), b = mediana(noExiste);
        System.out.printf("Ingreso fallido, mediana: correo existente %d ms, inexistente %d ms%n", a, b);
        assertThat((double) Math.max(a, b) / Math.max(1, Math.min(a, b))).as("existe %d ms / no existe %d ms", a, b)
                .isLessThan(1.6);
    }

    // --- límite de intentos -------------------------------------------------------------------

    @Test
    void limitePorCorreoDa429ConRetryAfterYUnIngresoCorrectoLoReinicia() throws Exception {
        String correo = correo(), clave = clave();
        registrar(correo, clave, ip());

        for (int i = 0; i < 4; i++) assertThat(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave()), ip(), null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), ip(), null)).hasStatusOk(); // reinicia

        for (int i = 0; i < 5; i++) assertThat(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave()), ip(), null)).hasStatus(HttpStatus.UNAUTHORIZED);
        // sexto fallo seguido: bloqueado aunque cambie la IP y aunque la contraseña sea la buena
        MvcTestResult r = post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), ip(), null);
        assertThat(r).hasStatus(HttpStatus.TOO_MANY_REQUESTS);
        long espera = Long.parseLong(r.getResponse().getHeader("Retry-After"));
        assertThat(espera).isBetween(1L, 15 * 60L + 1);
        assertThat(json(r).get("detail").asString()).startsWith("Demasiados intentos. Espera 15 minutos");
    }

    @Test
    void limitePorIp() throws Exception {
        String ip = ip();
        for (int i = 0; i < 20; i++) assertThat(post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        MvcTestResult r = post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip, null);
        assertThat(r).hasStatus(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(r.getResponse().getHeader("Retry-After")).isNotBlank();
        assertThat(post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip(), null)).as("otra IP")
                .hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void limiteDeRegistrosPorIp() throws Exception {
        String ip = ip();
        for (int i = 0; i < 10; i++) registrar(correo(), clave(), ip);
        MvcTestResult r = post("/api/auth/registro", Map.of("correo", correo(), "clave", clave(), "nombre", "A"), ip, null);
        assertThat(r).hasStatus(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(Long.parseLong(r.getResponse().getHeader("Retry-After"))).isBetween(1L, 3601L);
    }

    // --- tokens -------------------------------------------------------------------------------

    @Test
    void tokenVencidoOFirmadoConOtraClaveDa401() throws Exception {
        JsonNode s = registrar(correo(), clave(), ip());
        String id = s.get("usuario").get("id").asString();
        Instant ahora = Instant.now();
        // vencido hace 5 minutos (más que la tolerancia de 60 s)
        String vencido = firmar(codificador, id, ahora.minus(20, ChronoUnit.MINUTES), ahora.minus(5, ChronoUnit.MINUTES));
        MvcTestResult r = get("/api/auth/yo", vencido);
        assertThat(r).hasStatus(HttpStatus.UNAUTHORIZED).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(r.getResponse().getHeader("WWW-Authenticate")).startsWith("Bearer").contains("invalid_token");
        assertThat(json(r).get("detail").asString()).contains("no es válida o ha caducado");

        byte[] otra = new byte[32];
        new java.security.SecureRandom().nextBytes(otra);
        var ajeno = NimbusJwtEncoder.withSecretKey(new SecretKeySpec(otra, "HmacSHA256")).algorithm(MacAlgorithm.HS256).build();
        assertThat(get("/api/auth/yo", firmar(ajeno, id, ahora, ahora.plusSeconds(600)))).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get("/api/auth/yo", firmar(codificador, id, ahora, ahora.plusSeconds(600)))).as("el mismo, bien firmado").hasStatusOk();
    }

    @Test
    void renovacionConRotacion() throws Exception {
        MvcTestResult ingreso = registrarResultado(correo(), clave(), ip());
        String a = cookie(ingreso);
        MvcTestResult r1 = post("/api/auth/renovar", Map.of(), ip(), a);
        assertThat(r1).hasStatusOk();
        String b = cookie(r1);
        assertThat(b).isNotEqualTo(a);
        assertThat(get("/api/auth/yo", token(json(r1)))).hasStatusOk();

        MvcTestResult r2 = post("/api/auth/renovar", Map.of(), ip(), b);
        assertThat(r2).hasStatusOk();
        assertThat(cookie(r2)).isNotEqualTo(a).isNotEqualTo(b);
    }

    @Test
    void reusoDeUnTokenRotadoRevocaLaFamilia() throws Exception {
        String a = cookie(registrarResultado(correo(), clave(), ip()));
        String b = cookie(post("/api/auth/renovar", Map.of(), ip(), a));

        MvcTestResult reuso = post("/api/auth/renovar", Map.of(), ip(), a);
        assertThat(reuso).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(json(reuso).get("detail").asString()).isEqualTo("La sesión se ha cerrado por seguridad. Vuelve a ingresar.");
        assertThat(reuso.getResponse().getHeader("Set-Cookie")).startsWith(COOKIE + "=;").contains("Max-Age=0");

        // el token legítimo más reciente también queda revocado
        assertThat(post("/api/auth/renovar", Map.of(), ip(), b)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void renovarSinCookieOConUnaInventadaDa401() throws Exception {
        assertThat(post("/api/auth/renovar", Map.of(), ip(), null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/auth/renovar", Map.of(), ip(), "inventado")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void salirRevocaLaSesionYBorraLaCookie() throws Exception {
        String a = cookie(registrarResultado(correo(), clave(), ip()));
        MvcTestResult r = post("/api/auth/salir", Map.of(), ip(), a);
        assertThat(r).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(r.getResponse().getHeader("Set-Cookie")).contains("Max-Age=0");
        assertThat(post("/api/auth/renovar", Map.of(), ip(), a)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/auth/salir", Map.of(), ip(), null)).as("sin cookie también").hasStatus(HttpStatus.NO_CONTENT);
    }

    // --- roles --------------------------------------------------------------------------------

    @Test
    void sinSesionDa401() throws Exception {
        MvcTestResult r = get("/api/auth/yo", null);
        assertThat(r).hasStatus(HttpStatus.UNAUTHORIZED).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(r.getResponse().getHeader("WWW-Authenticate")).startsWith("Bearer");
        assertThat(json(r).get("detail").asString()).isEqualTo("Necesitas ingresar para acceder.");
        assertThat(post("/api/admin/usuarios", nuevo("PROFESOR"), ip(), null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rolInsuficienteDa403() throws Exception {
        String estudiante = token(registrar(correo(), clave(), ip()));
        MvcTestResult r = postConToken("/api/admin/usuarios", nuevo("PROFESOR"), estudiante);
        assertThat(r).hasStatus(HttpStatus.FORBIDDEN).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(json(r).get("detail").asString()).isEqualTo("Tu cuenta no tiene permiso para esto.");
    }

    @Test
    void elAdminCreaProfesoresYLaJerarquiaFunciona() throws Exception {
        var admin = propiedades.admin();
        JsonNode sesionAdmin = json(post("/api/auth/ingresar", Map.of("correo", admin.correo(), "clave", admin.clave()), ip(), null),
                HttpStatus.OK);
        assertThat(sesionAdmin.get("usuario").get("rol").asString()).isEqualTo("ADMIN");
        String tokenAdmin = token(sesionAdmin);
        assertThat(get("/api/auth/yo", tokenAdmin)).as("ADMIN incluye ESTUDIANTE").hasStatusOk();

        Map<String, String> profesor = nuevo("PROFESOR");
        MvcTestResult creado = postConToken("/api/admin/usuarios", profesor, tokenAdmin);
        assertThat(creado).hasStatus(HttpStatus.CREATED);
        assertThat(json(creado).get("rol").asString()).isEqualTo("PROFESOR");

        String tokenProfesor = token(json(post("/api/auth/ingresar",
                Map.of("correo", profesor.get("correo"), "clave", profesor.get("clave")), ip(), null), HttpStatus.OK));
        assertThat(get("/api/auth/yo", tokenProfesor)).as("PROFESOR incluye ESTUDIANTE").hasStatusOk();
        assertThat(postConToken("/api/admin/usuarios", nuevo("ADMIN"), tokenProfesor)).hasStatus(HttpStatus.FORBIDDEN);

        assertThat(errores(postConToken("/api/admin/usuarios", nuevo("ESTUDIANTE"), tokenAdmin)).get("rol").asString())
                .isEqualTo("El rol debe ser PROFESOR o ADMIN.");
        assertThat(get("/api/nada", tokenAdmin)).as("ruta desconocida con sesión").hasStatus(HttpStatus.NOT_FOUND);
    }

    // --- Google sin credenciales -----------------------------------------------------------------

    /** Sin DACAPO_GOOGLE_*: el botón vuelve a /ingresar con un aviso y la vuelta de Google no existe. */
    @Test
    void sinCredencialesDeGoogleElBotonVuelveConAviso() {
        assertThat(mvc.get().uri("/oauth2/authorization/google").exchange()).hasStatus(HttpStatus.FOUND)
                .hasHeader("Location", "http://localhost:4200/ingresar?error=google-no-disponible");
        assertThat(mvc.get().uri("/login/oauth2/code/google?code=x&state=y").exchange()).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    // --- ayudas -------------------------------------------------------------------------------

    private static String ip() {
        int n = IPS.getAndIncrement();
        return "10.9." + (n / 250) + "." + (n % 250 + 1);
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private static String correo() {
        return "prueba-" + uno() + "@dacapo.test";
    }

    /** Contraseña de prueba aleatoria (nunca la misma, nunca escrita en ningún sitio). */
    private static String clave() {
        return "Prueba-" + UUID.randomUUID();
    }

    private static Map<String, String> nuevo(String rol) {
        return Map.of("correo", correo(), "clave", clave(), "nombre", "Persona de prueba", "rol", rol);
    }

    private MvcTestResult registrarResultado(String correo, String clave, String ip) throws Exception {
        MvcTestResult r = post("/api/auth/registro", Map.of("correo", correo, "clave", clave, "nombre", "Persona de prueba"), ip, null);
        assertThat(r).hasStatus(HttpStatus.CREATED);
        return r;
    }

    private JsonNode registrar(String correo, String clave, String ip) throws Exception {
        return json(registrarResultado(correo, clave, ip));
    }

    private MvcTestResult post(String uri, Map<String, ?> cuerpo, String ip, String cookie) throws Exception {
        var b = mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo))
                .with(req -> { req.setRemoteAddr(ip); return req; });
        if (cookie != null) b = b.cookie(new Cookie(COOKIE, cookie));
        return b.exchange();
    }

    private MvcTestResult postConToken(String uri, Map<String, ?> cuerpo, String token) throws Exception {
        return mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo))
                .header("Authorization", "Bearer " + token).with(req -> { req.setRemoteAddr(ip()); return req; }).exchange();
    }

    private MvcTestResult get(String uri, String token) {
        var b = mvc.get().uri(uri);
        if (token != null) b = b.header("Authorization", "Bearer " + token);
        return b.exchange();
    }

    private static JsonNode json(MvcTestResult r) throws Exception {
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private static JsonNode json(MvcTestResult r, HttpStatus esperado) throws Exception {
        assertThat(r).hasStatus(esperado);
        return json(r);
    }

    private static JsonNode errores(MvcTestResult r) throws Exception {
        assertThat(r).hasStatus(HttpStatus.BAD_REQUEST).hasContentType(MediaType.APPLICATION_PROBLEM_JSON);
        return json(r).get("errores");
    }

    private static String token(JsonNode sesion) {
        return sesion.get("token").asString();
    }

    private static String cookie(MvcTestResult r) {
        String h = r.getResponse().getHeader("Set-Cookie");
        assertThat(h).startsWith(COOKIE + "=");
        return h.substring(COOKIE.length() + 1, h.indexOf(';'));
    }

    private String firmar(JwtEncoder enc, String sub, Instant emitido, Instant expira) {
        var claims = JwtClaimsSet.builder().issuer("dacapo").subject(sub).issuedAt(emitido).expiresAt(expira)
                .claim("roles", List.of("ESTUDIANTE")).build();
        return enc.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).type("JWT").build(), claims)).getTokenValue();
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
