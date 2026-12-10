package com.dacapo.catalogo;

import com.dacapo.catalogo.Respuestas.Catalogo;
import com.dacapo.catalogo.Respuestas.ClaseEnContexto;
import com.dacapo.catalogo.Respuestas.InstrumentoConCursos;
import jakarta.validation.constraints.Pattern;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints de solo lectura del catálogo. */
@RestController
@RequestMapping("/api")
class CatalogoControlador {

    /** Slugs e identificadores: minúsculas, cifras y guiones (lo mismo que exige la base de datos). */
    private static final String ID = "^[a-z0-9-]{1,60}$";
    private static final String MENSAJE = "solo admite minúsculas sin tilde, cifras y guiones (hasta 60)";

    private final CatalogoServicio servicio;

    CatalogoControlador(CatalogoServicio servicio) {
        this.servicio = servicio;
    }

    @GetMapping("/catalogo")
    Catalogo catalogo() {
        return servicio.catalogo();
    }

    @GetMapping("/instrumentos/{slug}")
    InstrumentoConCursos instrumento(@PathVariable @Pattern(regexp = ID, message = MENSAJE) String slug) {
        return servicio.instrumento(slug);
    }

    @GetMapping("/clases/{id}")
    ClaseEnContexto clase(@PathVariable @Pattern(regexp = ID, message = MENSAJE) String id) {
        return servicio.clase(id);
    }
}
