package com.dacapo.catalogo;

import static com.dacapo.catalogo.CatalogoControlador.ID;
import static com.dacapo.catalogo.CatalogoControlador.MENSAJE;

import com.dacapo.catalogo.Edicion.EstadoProgreso;
import com.dacapo.catalogo.Edicion.MiAprendizaje;
import jakarta.validation.constraints.Pattern;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Con sesión: marcar una clase como vista (PUT, idempotente) o desmarcarla (DELETE), y el resumen de
 * /mi-aprendizaje.
 */
@RestController
@RequestMapping("/api")
class AprendizajeControlador {

    private final AprendizajeServicio servicio;

    AprendizajeControlador(AprendizajeServicio servicio) {
        this.servicio = servicio;
    }

    @GetMapping("/mi-aprendizaje")
    MiAprendizaje miAprendizaje(@AuthenticationPrincipal Jwt jwt) {
        return servicio.miAprendizaje(jwt);
    }

    @PutMapping("/progreso/{claseId}")
    EstadoProgreso marcar(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String claseId) {
        return servicio.marcar(jwt, claseId, true);
    }

    @DeleteMapping("/progreso/{claseId}")
    EstadoProgreso desmarcar(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String claseId) {
        return servicio.marcar(jwt, claseId, false);
    }
}
