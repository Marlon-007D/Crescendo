package com.dacapo.seguridad;

import com.dacapo.cuentas.FlujoGoogle;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;

/**
 * Ingreso con Google (solo con credenciales: ver GoogleActivo). Una cadena aparte que atiende únicamente
 * /oauth2/authorization/google (salida hacia Google) y /login/oauth2/code/google (vuelta). Es la única
 * que puede crear sesión de servidor: la sesión guarda state, nonce y el verificador PKCE entre la ida y la
 * vuelta, su cookie solo viaja a /login/oauth2 (application.yml) y se invalida al terminar. La API sigue
 * sin estado.
 */
@Configuration
@Conditional(GoogleActivo.class)
class GoogleConfig {

    @Bean
    ClientRegistrationRepository clientRegistrationRepository(GooglePropiedades google) {
        ClientRegistration registro = CommonOAuth2Provider.GOOGLE.getBuilder("google")
                .clientId(google.clientId())
                .clientSecret(google.clientSecret())
                .scope("openid", "email", "profile")
                // PKCE (S256) también siendo un cliente con secreto
                .clientSettings(ClientRegistration.ClientSettings.builder().requireProofKey(true).build())
                .build();
        return new InMemoryClientRegistrationRepository(registro);
    }

    @Bean
    @Order(1)
    SecurityFilterChain cadenaGoogle(HttpSecurity http, FlujoGoogle flujo) throws Exception {
        http
            .securityMatcher("/oauth2/authorization/google", "/login/oauth2/code/google")
            // la vuelta se protege con state (ligado a la sesión temporal), nonce y PKCE
            .csrf(c -> c.disable())
            .sessionManagement(s -> s
                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                .sessionFixation(f -> f.none())) // la sesión se invalida al terminar
            // la autenticación de Google no se guarda en ningún sitio: solo sirve para crear nuestra sesión
            .securityContext(c -> c.securityContextRepository(new RequestAttributeSecurityContextRepository()))
            .requestCache(c -> c.disable())
            .authorizeHttpRequests(a -> a.anyRequest().permitAll())
            .oauth2Login(o -> o
                .userInfoEndpoint(u -> u.oidcUserService(soloIdToken()))
                .authorizedClientRepository(new SinGuardar())
                .successHandler(flujo)
                .failureHandler(flujo));
        return http.build();
    }

    /**
     * Los datos salen solo del id_token (firmado por Google y ya validado: sub, email, email_verified y name
     * con los alcances email y profile). No se llama a userinfo: el token de acceso de Google no se usa.
     */
    private static OidcUserService soloIdToken() {
        var servicio = new OidcUserService();
        servicio.setRetrieveUserInfo(peticion -> false);
        return servicio;
    }

    /** Los tokens de Google no se guardan: no se llama a ninguna API de Google después de ingresar. */
    private static final class SinGuardar implements OAuth2AuthorizedClientRepository {

        @Override
        public <T extends OAuth2AuthorizedClient> T loadAuthorizedClient(String id, Authentication a, HttpServletRequest r) {
            return null;
        }

        @Override
        public void saveAuthorizedClient(OAuth2AuthorizedClient c, Authentication a, HttpServletRequest r,
                HttpServletResponse s) {}

        @Override
        public void removeAuthorizedClient(String id, Authentication a, HttpServletRequest r, HttpServletResponse s) {}
    }
}
