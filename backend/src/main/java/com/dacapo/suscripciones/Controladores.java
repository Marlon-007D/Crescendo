package com.dacapo.suscripciones;

import com.dacapo.cuentas.Actores;
import com.dacapo.suscripciones.Modelos.EdicionPlan;
import com.dacapo.suscripciones.Modelos.ListaPlanes;
import com.dacapo.suscripciones.Modelos.MiSuscripcion;
import com.dacapo.suscripciones.Modelos.NuevaSuscripcion;
import com.dacapo.suscripciones.Modelos.PaginaSuscripciones;
import com.dacapo.suscripciones.Modelos.PlanDto;
import com.dacapo.suscripciones.Modelos.SuscripcionAdmin;
import com.dacapo.web.ErrorApi;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Planes y suscripciones:
 * <ul>
 *   <li>GET /api/planes: los planes que se ofrecen, con sus precios configurados (público).</li>
 *   <li>GET /api/suscripcion: la de la cuenta con sesión.</li>
 *   <li>/api/admin/suscripciones y /api/admin/planes: solo ADMIN (SeguridadConfig, y el servicio lo vuelve a
 *       comprobar en la base).</li>
 * </ul>
 */
@RestController
class Controladores {

    private final SuscripcionesServicio servicio;
    private final Actores actores;

    Controladores(SuscripcionesServicio servicio, Actores actores) {
        this.servicio = servicio;
        this.actores = actores;
    }

    @GetMapping("/api/planes")
    ListaPlanes planes() {
        return servicio.planesActivos();
    }

    @GetMapping("/api/suscripcion")
    MiSuscripcion mia(@AuthenticationPrincipal Jwt jwt) {
        return servicio.mia(actores.activo(jwt).orElseThrow(
                () -> new ErrorApi(HttpStatus.UNAUTHORIZED, "Necesitas ingresar", "Inicia sesión otra vez.")));
    }

    @GetMapping("/api/admin/planes")
    ListaPlanes todosLosPlanes(@AuthenticationPrincipal Jwt jwt) {
        return servicio.todosLosPlanes(actores.activo(jwt));
    }

    /** Editar precio, inscripción, descuento y si se ofrece un plan (solo ADMIN). */
    @PatchMapping("/api/admin/planes/{id}")
    PlanDto editarPlan(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody EdicionPlan p) {
        return servicio.editarPlan(actores.activo(jwt), id, p);
    }

    /** ?estado= vigente, programada, vencida, cancelada o pendiente; ?plan= id del plan; ?pagina= desde 0 (10 por página). */
    @GetMapping("/api/admin/suscripciones")
    PaginaSuscripciones listar(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String estado,
            @RequestParam(required = false) String plan, @RequestParam(defaultValue = "0") int pagina) {
        return servicio.listar(actores.activo(jwt), estado, plan, pagina);
    }

    @PostMapping("/api/admin/suscripciones")
    @ResponseStatus(HttpStatus.CREATED)
    SuscripcionAdmin activar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody NuevaSuscripcion p) {
        return servicio.activarManual(actores.activo(jwt), p);
    }

    @PostMapping("/api/admin/suscripciones/{id}/cancelar")
    SuscripcionAdmin cancelar(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return servicio.cancelar(actores.activo(jwt), uuid(id));
    }

    /** Un id mal formado es una suscripción que no existe: 404. */
    private static UUID uuid(String id) {
        try {
            return UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", "No existe esa suscripción.");
        }
    }
}
