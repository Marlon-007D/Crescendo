package com.dacapo.cuentas;

import com.dacapo.seguridad.SeguridadPropiedades;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.web.util.WebUtils;

/** La cookie del token de renovación: httpOnly, Secure, SameSite por perfil y solo para /api/auth. */
@Component
class CookieRenovacion {

    private final SeguridadPropiedades.Cookie c;
    private final Duration duracion;

    CookieRenovacion(SeguridadPropiedades p) {
        this.c = p.cookie();
        this.duracion = p.jwt().renovacion();
    }

    String crear(String token) {
        return base(token).maxAge(duracion).build().toString();
    }

    String borrar() {
        return base("").maxAge(0).build().toString();
    }

    String leer(HttpServletRequest req) {
        Cookie cookie = WebUtils.getCookie(req, c.nombre());
        return cookie == null || cookie.getValue().isBlank() ? null : cookie.getValue();
    }

    private ResponseCookie.ResponseCookieBuilder base(String valor) {
        return ResponseCookie.from(c.nombre(), valor).httpOnly(true).secure(c.secure()).sameSite(c.sameSite()).path(c.ruta());
    }
}
