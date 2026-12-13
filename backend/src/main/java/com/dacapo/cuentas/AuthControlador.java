package com.dacapo.cuentas;

import com.dacapo.cuentas.Cuentas.CambioClavePeticion;
import com.dacapo.cuentas.Cuentas.IngresoPeticion;
import com.dacapo.cuentas.Cuentas.RegistroPeticion;
import com.dacapo.cuentas.Cuentas.SesionRespuesta;
import com.dacapo.cuentas.Cuentas.UsuarioDto;
import com.dacapo.cuentas.CuentasServicio.Sesion;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** /api/auth: registro, ingreso, renovación, salida, "yo" y cambio de contraseña. */
@RestController
@RequestMapping("/api/auth")
class AuthControlador {

    private final CuentasServicio servicio;
    private final CookieRenovacion cookie;

    AuthControlador(CuentasServicio servicio, CookieRenovacion cookie) {
        this.servicio = servicio;
        this.cookie = cookie;
    }

    @PostMapping("/registro")
    ResponseEntity<SesionRespuesta> registro(@Valid @RequestBody RegistroPeticion p, HttpServletRequest req) {
        return conCookie(HttpStatus.CREATED, servicio.registrar(p, req.getRemoteAddr()));
    }

    @PostMapping("/ingresar")
    ResponseEntity<SesionRespuesta> ingresar(@Valid @RequestBody IngresoPeticion p, HttpServletRequest req) {
        return conCookie(HttpStatus.OK, servicio.ingresar(p, req.getRemoteAddr()));
    }

    @PostMapping("/renovar")
    ResponseEntity<SesionRespuesta> renovar(HttpServletRequest req) {
        return conCookie(HttpStatus.OK, servicio.renovar(cookie.leer(req)));
    }

    @PostMapping("/salir")
    ResponseEntity<Void> salir(HttpServletRequest req) {
        servicio.salir(cookie.leer(req));
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie.borrar()).build();
    }

    @GetMapping("/yo")
    UsuarioDto yo(@AuthenticationPrincipal Jwt jwt) {
        return servicio.yo(UUID.fromString(jwt.getSubject()));
    }

    /** Con sesión (token) y la cookie: responde con una sesión nueva; las demás quedan cerradas. */
    @PostMapping("/cambiar-clave")
    ResponseEntity<SesionRespuesta> cambiarClave(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CambioClavePeticion p,
            HttpServletRequest req) {
        return conCookie(HttpStatus.OK, servicio.cambiarClave(UUID.fromString(jwt.getSubject()), p, req.getRemoteAddr()));
    }

    private ResponseEntity<SesionRespuesta> conCookie(HttpStatus estado, Sesion s) {
        return ResponseEntity.status(estado)
                .header(HttpHeaders.SET_COOKIE, cookie.crear(s.renovacion()))
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(s.respuesta());
    }
}
