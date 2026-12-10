package com.dacapo.seguridad;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.oauth2.server.resource.web.access.BearerTokenAccessDeniedHandler;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * 401 y 403 con el mismo formato que el resto de errores (application/problem+json, en castellano).
 * Primero actúan los manejadores de Spring Security, que ponen el estado y la cabecera WWW-Authenticate.
 */
@Component
class RespuestasSeguridad implements AuthenticationEntryPoint, AccessDeniedHandler {

    private final BearerTokenAuthenticationEntryPoint entrada = new BearerTokenAuthenticationEntryPoint();
    private final BearerTokenAccessDeniedHandler denegado = new BearerTokenAccessDeniedHandler();
    private final JsonMapper json;

    RespuestasSeguridad(JsonMapper json) {
        this.json = json;
    }

    @Override
    public void commence(HttpServletRequest req, HttpServletResponse res, AuthenticationException e) throws IOException {
        entrada.commence(req, res, e);
        String detalle = e instanceof InvalidBearerTokenException
                ? "La sesión no es válida o ha caducado. Renueva la sesión o vuelve a ingresar."
                : "Necesitas ingresar para acceder.";
        escribir(req, res, 401, "Sin sesión", detalle);
    }

    @Override
    public void handle(HttpServletRequest req, HttpServletResponse res, AccessDeniedException e) throws IOException {
        denegado.handle(req, res, e);
        escribir(req, res, 403, "Sin permiso", "Tu cuenta no tiene permiso para esto.");
    }

    private void escribir(HttpServletRequest req, HttpServletResponse res, int estado, String titulo, String detalle)
            throws IOException {
        var cuerpo = new LinkedHashMap<String, Object>();
        cuerpo.put("type", "about:blank");
        cuerpo.put("title", titulo);
        cuerpo.put("status", estado);
        cuerpo.put("detail", detalle);
        cuerpo.put("instance", req.getRequestURI());
        res.setStatus(estado);
        res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        res.getOutputStream().write(json.writeValueAsBytes(cuerpo));
    }
}
