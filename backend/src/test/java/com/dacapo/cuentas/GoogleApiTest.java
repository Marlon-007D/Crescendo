package com.dacapo.cuentas;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.http.Cookie;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.oauth2.client.endpoint.OAuth2AccessTokenResponseClient;
import org.springframework.security.oauth2.client.endpoint.OAuth2AuthorizationCodeGrantRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2AccessTokenResponse;
import org.springframework.security.oauth2.core.endpoint.PkceParameterNames;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoderFactory;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Ingreso con Google de punta a punta, con Google simulado: la ida real a /oauth2/authorization/google
 * (state, nonce y PKCE en la sesión temporal) y la vuelta real a /login/oauth2/code/google. Solo se
 * sustituyen las dos piezas que hablarían con Google: el intercambio del código por tokens y la lectura
 * del id_token (sus datos los pone cada prueba). Las credenciales de Google son aleatorias en cada ejecución.
 */
@SpringBootTest(properties = {
        "dacapo.google.client-id=cliente-${random.uuid}",
        "dacapo.google.client-secret=${random.uuid}",
        // Con estas propiedades Spring arranca un segundo contexto, que al empezar vacía su esquema y crea su
        // propio ADMIN con otra contraseña aleatoria. En el esquema compartido "pruebas" eso dejaba a las
        // demás clases con una contraseña de ADMIN que ya no valía (401 y, al quinto fallo, 429).
        "spring.flyway.schemas=pruebas_google",
        "spring.datasource.hikari.schema=pruebas_google"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@ExtendWith(OutputCaptureExtension.class)
class GoogleApiTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final AtomicInteger IPS = new AtomicInteger(1);
    private static final String COOKIE = "dacapo_renovacion";
    private static final String LISTO = "http://localhost:4200/auth/google/listo";
    private static final String ERROR = "http://localhost:4200/ingresar?error=google";

    /** Datos del id_token que "devolverá Google" para cada código, y el verificador PKCE que recibió. */
    static final Map<String, Map<String, Object>> ID_TOKENS = new ConcurrentHashMap<>();
    static final Map<String, String> VERIFICADORES = new ConcurrentHashMap<>();

    @TestConfiguration
    static class GoogleSimulado {

        /** El intercambio del código: el id_token es el propio código (sus datos están en ID_TOKENS). */
        @Bean
        OAuth2AccessTokenResponseClient<OAuth2AuthorizationCodeGrantRequest> intercambioSimulado() {
            return peticion -> {
                var ex = peticion.getAuthorizationExchange();
                String codigo = ex.getAuthorizationResponse().getCode();
                String verificador = ex.getAuthorizationRequest().getAttribute(PkceParameterNames.CODE_VERIFIER);
                if (verificador != null) VERIFICADORES.put(codigo, verificador);
                return OAuth2AccessTokenResponse.withToken("acceso-" + UUID.randomUUID())
                        .tokenType(OAuth2AccessToken.TokenType.BEARER).expiresIn(300).scopes(Set.of("openid"))
                        .additionalParameters(Map.of("id_token", codigo)).build();
            };
        }

        @Bean
        JwtDecoderFactory<ClientRegistration> idTokenSimulado() {
            return registro -> token -> Jwt.withTokenValue(token).header("alg", "RS256")
                    .claims(c -> c.putAll(ID_TOKENS.get(token))).build();
        }
    }

    @Autowired MockMvcTester mvc;
    @Autowired JdbcClient db;

    // --- ida ----------------------------------------------------------------------------------

    @Test
    void laIdaVaAGoogleConPkceYLosAlcancesPedidos() throws Exception {
        Ida ida = ir(ip());
        assertThat(ida.url).startsWith("https://accounts.google.com/o/oauth2/v2/auth?");
        assertThat(ida.param("response_type")).isEqualTo("code");
        assertThat(ida.param("scope")).isEqualTo("openid email profile");
        assertThat(ida.param("code_challenge_method")).isEqualTo("S256");
        assertThat(ida.param("code_challenge")).hasSize(43);
        assertThat(ida.param("nonce")).isNotBlank();
        assertThat(ida.param("redirect_uri")).isEqualTo("http://localhost/login/oauth2/code/google");
        assertThat(ida.sesion.isInvalid()).as("la sesión temporal sigue viva hasta la vuelta").isFalse();

        // la vuelta manda el verificador cuyo SHA-256 es el code_challenge
        String codigo = nuevoCodigo(perfil("ida-" + uno(), correo(), true));
        volver(ida, codigo, ida.ip);
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(VERIFICADORES.get(codigo).getBytes(StandardCharsets.US_ASCII));
        assertThat(Base64.getUrlEncoder().withoutPadding().encodeToString(hash)).isEqualTo(ida.param("code_challenge"));
    }

    @Test
    void laApiSigueSinSesion() {
        MvcTestResult r = mvc.post().uri("/api/auth/ingresar").contentType(MediaType.APPLICATION_JSON)
                .content("{\"correo\":\"" + correo() + "\",\"clave\":\"" + clave() + "\"}")
                .with(req -> { req.setRemoteAddr(ip()); return req; }).exchange();
        assertThat(r).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(r.getRequest().getSession(false)).isNull();
        assertThat(mvc.get().uri("/api/catalogo").exchange().getRequest().getSession(false)).isNull();
    }

    // --- vuelta con éxito -----------------------------------------------------------------------

    @Test
    void usuarioNuevoQuedaComoEstudianteSinContrasenaYConNuestraCookie(CapturedOutput salida) throws Exception {
        String correo = correo(), sub = "nuevo-" + uno();
        Ida ida = ir(ip());
        String codigo = nuevoCodigo(perfil(sub, "  " + correo.toUpperCase() + " ", true));
        MvcTestResult r = volver(ida, codigo, ida.ip);

        assertThat(r).hasStatus(HttpStatus.FOUND).hasHeader("Location", LISTO).hasHeader("Cache-Control", "no-store");
        assertThat(ida.sesion.isInvalid()).as("la sesión temporal se cierra al terminar").isTrue();
        List<String> cookies = r.getResponse().getHeaders("Set-Cookie");
        String renovacion = cookies.stream().filter(c -> c.startsWith(COOKIE + "=")).findFirst().orElseThrow();
        assertThat(renovacion).contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth", "Max-Age=1209600");
        assertThat(cookies).anyMatch(c -> c.startsWith("DACAPO_OAUTH=;") && c.contains("Max-Age=0") && c.contains("Path=/login/oauth2"));
        String token = renovacion.substring(COOKIE.length() + 1, renovacion.indexOf(';'));
        assertThat(r.getResponse().getHeader("Location")).doesNotContain(token).doesNotContain("?").doesNotContain("#");

        JsonNode sesion = renovar(token);
        assertThat(sesion.get("usuario").get("rol").asString()).isEqualTo("ESTUDIANTE");
        assertThat(sesion.get("usuario").get("correo").asString()).as("correo normalizado").isEqualTo(correo);
        assertThat(sesion.get("usuario").get("nombre").asString()).isEqualTo("Persona de prueba");
        assertThat(db.sql("SELECT clave_hash FROM usuario WHERE correo = ?").param(correo).query(String.class).optional())
                .as("una cuenta solo-Google no tiene contraseña").isEmpty();
        assertThat(identidades(correo)).containsExactly(sub);

        // la segunda vez entra por el sub, a la misma cuenta
        Ida otra = ir(ip());
        String id = sesion.get("usuario").get("id").asString();
        assertThat(renovar(cookie(volver(otra, nuevoCodigo(perfil(sub, correo, true)), otra.ip))).get("usuario").get("id").asString())
                .isEqualTo(id);
        assertThat(identidades(correo)).hasSize(1);

        assertThat(salida.getAll()).as("los registros no llevan el correo ni tokens")
                .doesNotContainIgnoringCase(correo).doesNotContain(codigo).doesNotContain(token).contains("Ingreso con Google (cuenta nueva)");
    }

    @Test
    void elRolSiempreEsEstudianteAunqueElTokenDigaOtraCosa() throws Exception {
        Map<String, Object> datos = perfil("rol-" + uno(), correo(), true);
        datos.put("roles", List.of("ADMIN"));
        datos.put("rol", "ADMIN");
        datos.put("hd", "dacapo.test");
        Ida ida = ir(ip());
        JsonNode sesion = renovar(cookie(volver(ida, nuevoCodigo(datos), ida.ip)));
        assertThat(sesion.get("usuario").get("rol").asString()).isEqualTo("ESTUDIANTE");
    }

    @Test
    void correoVerificadoSeEnlazaALaCuentaExistente() throws Exception {
        String correo = correo(), clave = clave(), ip = ip();
        JsonNode registro = registrar(correo, clave, ip);
        Ida ida = ir(ip);
        JsonNode sesion = renovar(cookie(volver(ida, nuevoCodigo(perfil("enlace-" + uno(), correo.toUpperCase(), true)), ip)));

        assertThat(sesion.get("usuario").get("id").asString()).isEqualTo(registro.get("usuario").get("id").asString());
        assertThat(sesion.get("usuario").get("nombre").asString()).as("no cambia el nombre de la cuenta").isEqualTo("Ana de prueba");
        assertThat(identidades(correo)).hasSize(1);
        assertThat(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), ip()))
                .as("la contraseña sigue sirviendo").hasStatus(HttpStatus.OK);
    }

    // --- rechazos -------------------------------------------------------------------------------

    @Test
    void correoSinVerificarSeRechazaYNoEnlazaNiCrea() throws Exception {
        String correo = correo(), clave = clave(), ip = ip();
        registrar(correo, clave, ip);

        Ida ida = ir(ip);
        MvcTestResult r = volver(ida, nuevoCodigo(perfil("sin-verificar-" + uno(), correo, false)), ip);
        rechazado(r, ida);
        assertThat(identidades(correo)).isEmpty();

        String nuevo = correo();
        Map<String, Object> sinDato = perfil("sin-dato-" + uno(), nuevo, true);
        sinDato.remove("email_verified");
        Ida otra = ir(ip);
        rechazado(volver(otra, nuevoCodigo(sinDato), ip), otra);
        assertThat(db.sql("SELECT count(*) FROM usuario WHERE correo = ?").param(nuevo).query(Integer.class).single()).isZero();
        assertThat(post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave), ip())).hasStatus(HttpStatus.OK);
    }

    @Test
    void cancelarEnGoogleOVolverSinIdaDaElErrorGenerico() throws Exception {
        Ida ida = ir(ip());
        MvcTestResult cancelado = mvc.get().uri("/login/oauth2/code/google?error=access_denied&state={s}", ida.param("state"))
                .session(ida.sesion).with(req -> { req.setRemoteAddr(ida.ip); return req; }).exchange();
        rechazado(cancelado, ida);

        MvcTestResult sinIda = mvc.get().uri("/login/oauth2/code/google?code=x&state=y")
                .with(req -> { req.setRemoteAddr(ip()); return req; }).exchange();
        assertThat(sinIda).hasStatus(HttpStatus.FOUND).hasHeader("Location", ERROR);
        assertThat(sinIda.getResponse().getHeaders("Set-Cookie")).noneMatch(c -> c.startsWith(COOKIE));

        // state cambiado: no se acepta aunque la sesión sea buena
        Ida otra = ir(ip());
        MvcTestResult cambiado = mvc.get().uri("/login/oauth2/code/google?code={c}&state=otro",
                        nuevoCodigo(perfil("state-" + uno(), correo(), true)))
                .session(otra.sesion).with(req -> { req.setRemoteAddr(otra.ip); return req; }).exchange();
        rechazado(cambiado, otra);
    }

    @Test
    void cuentaSoloGoogleNoPuedeIngresarConContrasenaYDaElMismoError() throws Exception {
        String correo = correo();
        Ida ida = ir(ip());
        cookie(volver(ida, nuevoCodigo(perfil("solo-" + uno(), correo, true)), ida.ip));

        MvcTestResult soloGoogle = post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave()), ip());
        MvcTestResult noExiste = post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip());
        assertThat(soloGoogle).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(soloGoogle.getResponse().getContentAsString(StandardCharsets.UTF_8))
                .isEqualTo(noExiste.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(soloGoogle.getResponse().getHeader("Set-Cookie")).isNull();

        // mismo tiempo: también hay una comparación BCrypt (con el hash ficticio)
        List<Long> a = new ArrayList<>(), b = new ArrayList<>();
        for (int i = 0; i < 4; i++) { // 1 + 4 fallos con este correo: sin llegar al límite de 5
            a.add(tiempo(() -> post("/api/auth/ingresar", Map.of("correo", correo, "clave", clave()), ip())));
            b.add(tiempo(() -> post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip())));
        }
        long ma = mediana(a), mb = mediana(b);
        System.out.printf("Ingreso con contraseña, mediana: cuenta solo-Google %d ms, correo inexistente %d ms%n", ma, mb);
        assertThat((double) Math.max(ma, mb) / Math.max(1, Math.min(ma, mb))).as("solo-Google %d ms / no existe %d ms", ma, mb)
                .isLessThan(1.6);
    }

    @Test
    void losRechazosCuentanParaElLimitePorIp() throws Exception {
        String ip = ip();
        for (int i = 0; i < 20; i++) { // máximo por IP: 20 en 15 min
            Ida ida = ir(ip);
            rechazado(volver(ida, nuevoCodigo(perfil("limite-" + uno(), correo(), false)), ip), ida);
        }
        String correo = correo();
        Ida ida = ir(ip);
        rechazado(volver(ida, nuevoCodigo(perfil("limite-ok-" + uno(), correo, true)), ip), ida);
        assertThat(db.sql("SELECT count(*) FROM usuario WHERE correo = ?").param(correo).query(Integer.class).single()).isZero();
        assertThat(post("/api/auth/ingresar", Map.of("correo", correo(), "clave", clave()), ip))
                .as("es el mismo límite que el del ingreso con contraseña").hasStatus(HttpStatus.TOO_MANY_REQUESTS);
    }

    // --- ayudas ----------------------------------------------------------------------------------

    private record Ida(MockHttpSession sesion, String url, String ip, Map<String, String> params) {
        String param(String nombre) {
            return params.get(nombre);
        }
    }

    private Ida ir(String ip) {
        MvcTestResult r = mvc.get().uri("/oauth2/authorization/google").with(req -> { req.setRemoteAddr(ip); return req; })
                .exchange();
        assertThat(r).hasStatus(HttpStatus.FOUND);
        String url = r.getResponse().getHeader("Location");
        Map<String, String> params = new HashMap<>();
        UriComponentsBuilder.fromUriString(url).build().getQueryParams()
                .forEach((k, v) -> params.put(k, URLDecoder.decode(v.getFirst(), StandardCharsets.UTF_8)));
        return new Ida((MockHttpSession) r.getRequest().getSession(false), url, ip, params);
    }

    private MvcTestResult volver(Ida ida, String codigo, String ip) {
        // el nonce del id_token es el que viajó a Google en la ida
        ID_TOKENS.get(codigo).put("nonce", ida.param("nonce"));
        return mvc.get().uri("/login/oauth2/code/google?code={c}&state={s}", codigo, ida.param("state"))
                .session(ida.sesion).with(req -> { req.setRemoteAddr(ip); return req; }).exchange();
    }

    private String nuevoCodigo(Map<String, Object> datos) {
        String codigo = "codigo-" + UUID.randomUUID();
        ID_TOKENS.put(codigo, datos);
        return codigo;
    }

    /** Lo que traería un id_token de Google ya validado (emisor, audiencia y fechas correctos). */
    private Map<String, Object> perfil(String sub, String correo, boolean verificado) {
        Instant ahora = Instant.now();
        Map<String, Object> d = new HashMap<>();
        d.put("iss", "https://accounts.google.com");
        d.put("sub", sub);
        d.put("aud", List.of("cliente"));
        d.put("iat", ahora);
        d.put("exp", ahora.plusSeconds(300));
        d.put("email", correo);
        d.put("email_verified", verificado);
        d.put("name", "Persona de prueba");
        return d;
    }

    private void rechazado(MvcTestResult r, Ida ida) {
        assertThat(r).hasStatus(HttpStatus.FOUND).hasHeader("Location", ERROR);
        assertThat(r.getResponse().getHeaders("Set-Cookie")).noneMatch(c -> c.startsWith(COOKIE));
        assertThat(ida.sesion.isInvalid()).isTrue();
    }

    private List<String> identidades(String correo) {
        return db.sql("SELECT i.sujeto FROM identidad_externa i JOIN usuario u ON u.id = i.usuario_id WHERE u.correo = ?")
                .param(correo).query(String.class).list();
    }

    private JsonNode renovar(String token) throws Exception {
        MvcTestResult r = mvc.post().uri("/api/auth/renovar").cookie(new Cookie(COOKIE, token))
                .with(req -> { req.setRemoteAddr(ip()); return req; }).exchange();
        assertThat(r).hasStatus(HttpStatus.OK);
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private static String cookie(MvcTestResult r) {
        assertThat(r).hasStatus(HttpStatus.FOUND).hasHeader("Location", LISTO);
        String h = r.getResponse().getHeaders("Set-Cookie").stream().filter(c -> c.startsWith(COOKIE + "=")).findFirst()
                .orElseThrow();
        return h.substring(COOKIE.length() + 1, h.indexOf(';'));
    }

    private JsonNode registrar(String correo, String clave, String ip) throws Exception {
        MvcTestResult r = post("/api/auth/registro", Map.of("correo", correo, "clave", clave, "nombre", "Ana de prueba"), ip);
        assertThat(r).hasStatus(HttpStatus.CREATED);
        return JSON.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private MvcTestResult post(String uri, Map<String, ?> cuerpo, String ip) throws Exception {
        return mvc.post().uri(uri).contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(cuerpo))
                .with(req -> { req.setRemoteAddr(ip); return req; }).exchange();
    }

    private static String ip() {
        int n = IPS.getAndIncrement();
        return "10.8." + (n / 250) + "." + (n % 250 + 1);
    }

    private static String uno() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private static String correo() {
        return "google-" + uno() + "@dacapo.test";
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
