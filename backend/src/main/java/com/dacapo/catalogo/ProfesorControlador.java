package com.dacapo.catalogo;

import static com.dacapo.catalogo.CatalogoControlador.ID;
import static com.dacapo.catalogo.CatalogoControlador.MENSAJE;

import com.dacapo.catalogo.Edicion.ClasePeticion;
import com.dacapo.catalogo.Edicion.CursoEdicion;
import com.dacapo.catalogo.Edicion.CursoFila;
import com.dacapo.catalogo.Edicion.CursoPeticion;
import com.dacapo.catalogo.Edicion.EstadoPeticion;
import com.dacapo.catalogo.Edicion.MaterialPeticion;
import com.dacapo.catalogo.Edicion.OrdenPeticion;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * /api/profesor/**: PROFESOR o ADMIN (SeguridadConfig, y ProfesorServicio lo vuelve a comprobar en la base).
 * Las operaciones sobre la estructura de un curso devuelven el curso entero, tal como queda.
 */
@RestController
@RequestMapping("/api/profesor")
class ProfesorControlador {

    private final ProfesorServicio servicio;

    ProfesorControlador(ProfesorServicio servicio) {
        this.servicio = servicio;
    }

    @GetMapping("/cursos")
    List<CursoFila> misCursos(@AuthenticationPrincipal Jwt jwt) {
        return servicio.misCursos(jwt);
    }

    @PostMapping("/cursos")
    @ResponseStatus(HttpStatus.CREATED)
    CursoEdicion crearCurso(@AuthenticationPrincipal Jwt jwt, @RequestBody CursoPeticion p) {
        return servicio.crearCurso(jwt, p);
    }

    @GetMapping("/cursos/{id}")
    CursoEdicion curso(@AuthenticationPrincipal Jwt jwt, @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id) {
        return servicio.verCurso(jwt, id);
    }

    @PatchMapping("/cursos/{id}")
    CursoEdicion editarCurso(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id, @RequestBody CursoPeticion p) {
        return servicio.editarCurso(jwt, id, p);
    }

    @PatchMapping("/cursos/{id}/estado")
    CursoEdicion cambiarEstado(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id, @RequestBody EstadoPeticion p) {
        return servicio.cambiarEstado(jwt, id, p == null ? null : p.estado());
    }

    @DeleteMapping("/cursos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void borrarCurso(@AuthenticationPrincipal Jwt jwt, @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id) {
        servicio.borrarCurso(jwt, id);
    }

    @PostMapping("/cursos/{id}/clases")
    @ResponseStatus(HttpStatus.CREATED)
    CursoEdicion crearClase(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id, @RequestBody ClasePeticion p) {
        return servicio.crearClase(jwt, id, p);
    }

    @PatchMapping("/cursos/{id}/orden")
    CursoEdicion ordenar(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id, @RequestBody OrdenPeticion p) {
        return servicio.ordenar(jwt, id, p == null ? null : p.clases());
    }

    @PatchMapping("/clases/{id}")
    CursoEdicion editarClase(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id, @RequestBody ClasePeticion p) {
        return servicio.editarClase(jwt, id, p);
    }

    @DeleteMapping("/clases/{id}")
    CursoEdicion borrarClase(@AuthenticationPrincipal Jwt jwt, @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id) {
        return servicio.borrarClase(jwt, id);
    }

    @PostMapping("/clases/{id}/materiales")
    @ResponseStatus(HttpStatus.CREATED)
    CursoEdicion anadirMaterial(@AuthenticationPrincipal Jwt jwt,
            @PathVariable @Pattern(regexp = ID, message = MENSAJE) String id, @RequestBody MaterialPeticion p) {
        return servicio.anadirMaterial(jwt, id, p);
    }

    /** El id es un UUID; si no lo es, 404 como uno que no existe. */
    @DeleteMapping("/materiales/{id}")
    CursoEdicion quitarMaterial(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return servicio.quitarMaterial(jwt, id);
    }
}
