package com.dacapo.seguridad;

import com.dacapo.DacapoPropiedades;
import jakarta.servlet.DispatcherType;
import java.time.Clock;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Spring Security 7: API sin estado. El acceso va con "Authorization: Bearer <JWT HS256>" emitido por
 * /api/auth; la renovación, con una cookie httpOnly (ver cuentas.CookieRenovacion).
 * El catálogo es público; lo demás exige sesión (lo no previsto también: se deniega por defecto).
 */
@Configuration
class SeguridadConfig {

    @Bean
    SecurityFilterChain cadena(HttpSecurity http, RespuestasSeguridad respuestas, JwtAuthenticationConverter roles)
            throws Exception {
        http
            // Sin sesión de servidor ni formularios: el CSRF clásico no aplica. La cookie de renovación
            // se protege con SameSite=Strict y CORS (README, "Sesiones").
            .csrf(csrf -> csrf.disable())
            .cors(cors -> {})
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers("/api/catalogo", "/api/instrumentos/**", "/api/clases/**").permitAll()
                // el servicio decide con PermisoDeContenido, igual que para la clase del material
                .requestMatchers(HttpMethod.GET, "/api/materiales/*/archivo").permitAll()
                // el plan de un curso: títulos públicos; el progreso y la reunión, según PermisoDeContenido
                .requestMatchers(HttpMethod.GET, "/api/cursos/*/plan").permitAll()
                // planes con sus precios configurados: públicos, como /planes en la web
                .requestMatchers(HttpMethod.GET, "/api/planes").permitAll()
                // eventos de la pasarela: sin sesión; los protege la firma (y responden 404 si están desactivados)
                .requestMatchers(HttpMethod.POST, "/api/pagos/eventos").permitAll()
                .requestMatchers(HttpMethod.POST,
                        "/api/auth/registro", "/api/auth/ingresar", "/api/auth/renovar", "/api/auth/salir").permitAll()
                .requestMatchers("/actuator/health").permitAll()
                // sin credenciales de Google: GoogleNoDisponible devuelve a /ingresar con un aviso
                .requestMatchers(HttpMethod.GET, "/oauth2/authorization/google").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/profesor/**").hasRole("PROFESOR") // ADMIN incluido (jerarquía)
                .requestMatchers("/api/auth/yo").hasRole("ESTUDIANTE") // todos los roles lo incluyen (jerarquía)
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o
                .jwt(jwt -> jwt.jwtAuthenticationConverter(roles))
                .authenticationEntryPoint(respuestas)
                .accessDeniedHandler(respuestas))
            .exceptionHandling(e -> e.authenticationEntryPoint(respuestas).accessDeniedHandler(respuestas))
            // Cabeceras de la API (Spring añade además X-Frame-Options y Cache-Control: no-store).
            // HSTS solo sale en peticiones https: en producción, detrás del proxy (X-Forwarded-Proto).
            .headers(h -> h
                .contentTypeOptions(c -> {})
                .httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31_536_000))
                .referrerPolicy(r -> r.policy(ReferrerPolicy.NO_REFERRER))
                .permissionsPolicyHeader(pp -> pp.policy(
                        "camera=(), microphone=(), geolocation=(), payment=(), usb=()"))
                // la API solo devuelve JSON y descargas; la descarga pone la suya (sandbox) y esta no la pisa
                .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'none'; frame-ancestors 'none'")));
        return http.build();
    }

    /** ADMIN incluye PROFESOR, y PROFESOR incluye ESTUDIANTE. */
    @Bean
    static RoleHierarchy jerarquia() {
        return RoleHierarchyImpl.withDefaultRolePrefix()
                .role("ADMIN").implies("PROFESOR")
                .role("PROFESOR").implies("ESTUDIANTE")
                .build();
    }

    /** El claim "roles" del token pasa a autoridades ROLE_… */
    @Bean
    JwtAuthenticationConverter roles() {
        var autoridades = new JwtGrantedAuthoritiesConverter();
        autoridades.setAuthoritiesClaimName("roles");
        autoridades.setAuthorityPrefix("ROLE_");
        var conversor = new JwtAuthenticationConverter();
        conversor.setJwtGrantedAuthoritiesConverter(autoridades);
        return conversor;
    }

    @Bean
    JwtEncoder codificadorJwt(SeguridadPropiedades p) {
        return NimbusJwtEncoder.withSecretKey(p.jwt().clave()).algorithm(MacAlgorithm.HS256).build();
    }

    /** Solo HS256, con nuestro emisor; caducidad con la tolerancia por defecto (60 s). */
    @Bean
    JwtDecoder decodificadorJwt(SeguridadPropiedades p) {
        NimbusJwtDecoder d = NimbusJwtDecoder.withSecretKey(p.jwt().clave()).macAlgorithm(MacAlgorithm.HS256).build();
        d.setJwtValidator(JwtValidators.createDefaultWithIssuer(p.jwt().emisor()));
        return d;
    }

    @Bean
    PasswordEncoder codificadorClaves() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    Clock reloj() {
        return Clock.systemUTC();
    }

    /** CORS solo para /api/**, con credenciales (la cookie de renovación) y solo los orígenes configurados. */
    @Bean
    CorsConfigurationSource corsConfigurationSource(DacapoPropiedades propiedades) { // nombre que busca .cors()
        var fuente = new UrlBasedCorsConfigurationSource();
        List<String> origenes = propiedades.cors().origenes();
        if (origenes.isEmpty()) return fuente; // sin orígenes: ninguna web de otro origen puede usar la API
        var c = new CorsConfiguration();
        c.setAllowedOrigins(origenes);
        c.setAllowedMethods(List.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        c.setExposedHeaders(List.of("Retry-After"));
        c.setAllowCredentials(true);
        c.setMaxAge(3600L);
        fuente.registerCorsConfiguration("/api/**", c);
        return fuente;
    }
}
