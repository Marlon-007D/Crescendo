package com.dacapo.catalogo;

import com.dacapo.catalogo.Respuestas.Catalogo;
import com.dacapo.catalogo.Respuestas.ClaseEnContexto;
import com.dacapo.catalogo.Respuestas.InstrumentoConCursos;
import com.dacapo.catalogo.Respuestas.PlanCurso;
import com.dacapo.cuentas.Actores;
import jakarta.validation.constraints.Pattern;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Catálogo público. /api/catalogo e /api/instrumentos/{slug} no necesitan sesión; /api/clases/{id}
 * tampoco a nivel de seguridad, pero el servicio la exige para todas menos la primera clase de cada curso.
 */
@RestController
@RequestMapping("/api")
class CatalogoControlador {

    /** Slugs e identificadores: minúsculas, cifras y guiones (lo mismo que exige la base de datos). */
    static final String ID = "^[a-z0-9-]{1,60}$";
    static final String MENSAJE = "solo admite minúsculas sin tilde, cifras y guiones (hasta 60)";

    private final CatalogoServicio servicio;
    private final Actores actores;

    CatalogoControlador(CatalogoServicio servicio, Actores actores) {
        this.servicio = servicio;
        this.actores = actores;
    }

    @GetMapping("/catalogo")
    Catalogo catalogo() {
        return servicio.catalogo();
    }

    @GetMapping("/instrumentos/{slug}")
    InstrumentoConCursos instrumento(@PathVariable @Pattern(regexp = ID, message = MENSAJE) String slug) {
        return servicio.instrumento(slug);
    }

    /** El plan del curso por unidades; con sesión, también el progreso, y con acceso al curso, la reunión. */
    @GetMapping("/cursos/{id}/plan")
    PlanCurso plan(@PathVariable @Pattern(regexp = ID, message = MENSAJE) String id, @AuthenticationPrincipal Jwt jwt) {
        return servicio.plan(id, actores.activo(jwt));
    }

    /** Con o sin sesión: sin ella, el token es null y solo se puede ver la primera clase de cada curso. */
    @GetMapping("/clases/{id}")
    ClaseEnContexto clase(@PathVariable @Pattern(regexp = ID, message = MENSAJE) String id,
            @AuthenticationPrincipal Jwt jwt) {
        return servicio.clase(id, actores.activo(jwt));
    }
}
