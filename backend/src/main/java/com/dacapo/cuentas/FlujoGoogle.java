package com.dacapo.cuentas;

import com.dacapo.seguridad.GooglePropiedades;
import com.dacapo.web.ErrorApi;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

/**
 * Final del ingreso con Google. Si sale bien: crea o enlaza la cuenta, pone NUESTRA cookie de renovación
 * (las mismas reglas que /api/auth) y lleva a la web, a /auth/google/listo, sin ningún token en la URL.
 * Si sale mal (cancelado, correo sin verificar, error de Google): a /ingresar?error=google.
 * En ambos casos se cierra la sesión temporal. Los registros solo llevan un código, nunca el correo ni tokens.
 */
@Component
public class FlujoGoogle implements AuthenticationSuccessHandler, AuthenticationFailureHandler {

    private static final Logger log = LoggerFactory.getLogger(FlujoGoogle.class);

    private final CuentasServicio cuentas;
    private final CookieRenovacion cookie;
    private final GooglePropiedades google;
    private final String cookieSesion;
    private final String rutaCookieSesion;

    FlujoGoogle(CuentasServicio cuentas, CookieRenovacion cookie, GooglePropiedades google,
            @Value("${server.servlet.session.cookie.name:JSESSIONID}") String cookieSesion,
            @Value("${server.servlet.session.cookie.path:/}") String rutaCookieSesion) {
        this.cuentas = cuentas;
        this.cookie = cookie;
        this.google = google;
        this.cookieSesion = cookieSesion;
        this.rutaCookieSesion = rutaCookieSesion;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest req, HttpServletResponse res, Authentication a)
            throws IOException {
        if (!(a.getPrincipal() instanceof OidcUser u)) {
            volverConError(req, res, "sin_oidc");
            return;
        }
        CuentasServicio.Sesion sesion;
        try {
            var perfil = new PerfilGoogle(u.getSubject(), u.getEmail(), Boolean.TRUE.equals(u.getEmailVerified()),
                    u.getFullName());
            sesion = cuentas.entrarConGoogle(perfil, req.getRemoteAddr());
        } catch (RechazoGoogle e) {
            volverConError(req, res, e.codigo());
            return;
        } catch (ErrorApi e) {
            volverConError(req, res, e.estado().value() == 429 ? "demasiados_intentos" : "error");
            return;
        }
        cerrarSesionTemporal(req, res);
        res.addHeader(HttpHeaders.SET_COOKIE, cookie.crear(sesion.renovacion()));
        res.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        res.sendRedirect(google.enFrontend("/auth/google/listo"));
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest req, HttpServletResponse res, AuthenticationException e)
            throws IOException {
        String codigo = e instanceof OAuth2AuthenticationException o ? o.getError().getErrorCode() : "error";
        volverConError(req, res, codigo);
    }

    private void volverConError(HttpServletRequest req, HttpServletResponse res, String codigo) throws IOException {
        log.info("Ingreso con Google no completado: {}", limpio(codigo));
        cerrarSesionTemporal(req, res);
        res.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        res.sendRedirect(google.enFrontend("/ingresar?error=google"));
    }

    /** La sesión solo hacía falta entre la ida y la vuelta: se invalida y se borra su cookie. */
    private void cerrarSesionTemporal(HttpServletRequest req, HttpServletResponse res) {
        HttpSession s = req.getSession(false);
        if (s != null) s.invalidate();
        res.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(cookieSesion, "").path(rutaCookieSesion).maxAge(0)
                .httpOnly(true).secure(true).sameSite("Lax").build().toString());
    }

    /** El código de error puede venir en la URL de vuelta: solo letras y guiones bajos, y corto. */
    private static String limpio(String codigo) {
        String c = codigo == null ? "" : codigo.replaceAll("[^A-Za-z_]", "");
        return c.isEmpty() ? "error" : c.substring(0, Math.min(c.length(), 40));
    }
}
