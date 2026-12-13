package com.dacapo.cuentas;

import com.dacapo.cuentas.Cuentas.CambioEstadoPeticion;
import com.dacapo.cuentas.Cuentas.CambioRolPeticion;
import com.dacapo.cuentas.Cuentas.NuevoUsuarioPeticion;
import com.dacapo.cuentas.Cuentas.PaginaUsuarios;
import com.dacapo.cuentas.Cuentas.ResumenAdmin;
import com.dacapo.cuentas.Cuentas.UsuarioAdminDto;
import com.dacapo.cuentas.Cuentas.UsuarioDto;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * /api/admin/**: solo ADMIN (SeguridadConfig, y AdminServicio lo vuelve a comprobar en la base).
 * Resumen del negocio; lista cuentas, crea PROFESORES y ADMINS, cambia roles y activa o desactiva cuentas.
 */
@RestController
@RequestMapping("/api/admin")
class AdminControlador {

    private final CuentasServicio servicio;
    private final AdminServicio admin;
    private final ResumenNegocio resumen;

    AdminControlador(CuentasServicio servicio, AdminServicio admin, ResumenNegocio resumen) {
        this.servicio = servicio;
        this.admin = admin;
        this.resumen = resumen;
    }

    /** Totales de cuentas, altas y actividad (sin datos personales). */
    @GetMapping("/resumen")
    ResumenAdmin resumen(@AuthenticationPrincipal Jwt jwt) {
        admin.exigirAdmin(actor(jwt));
        return resumen.calcular();
    }

    /**
     * ?q= busca en nombre o correo; ?rol= ESTUDIANTE, PROFESOR o ADMIN; ?estado= activa o desactivada;
     * ?pagina= desde 0; ?tamano= de 1 a 100 (10 por defecto). Altas más recientes primero, desempate por id.
     */
    @GetMapping("/usuarios")
    PaginaUsuarios listar(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String q,
            @RequestParam(required = false) String rol, @RequestParam(required = false) String estado,
            @RequestParam(defaultValue = "0") int pagina,
            @RequestParam(defaultValue = "" + AdminServicio.TAMANO_POR_DEFECTO) int tamano) {
        return admin.listar(actor(jwt), q, rol, estado, pagina, tamano);
    }

    @PostMapping("/usuarios")
    @ResponseStatus(HttpStatus.CREATED)
    UsuarioDto crear(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody NuevoUsuarioPeticion p) {
        admin.exigirAdmin(actor(jwt));
        return servicio.crearPorAdmin(p);
    }

    @PatchMapping("/usuarios/{id}/rol")
    UsuarioAdminDto rol(@AuthenticationPrincipal Jwt jwt, @PathVariable String id, @Valid @RequestBody CambioRolPeticion p) {
        return admin.cambiarRol(actor(jwt), uuid(id), Rol.valueOf(p.rol()));
    }

    @PatchMapping("/usuarios/{id}/estado")
    UsuarioAdminDto estado(@AuthenticationPrincipal Jwt jwt, @PathVariable String id,
            @Valid @RequestBody CambioEstadoPeticion p) {
        return admin.cambiarEstado(actor(jwt), uuid(id), p.activo());
    }

    private static UUID actor(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    /** Un id mal formado es una cuenta que no existe: 404. */
    private static UUID uuid(String id) {
        try {
            return UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", "No existe esa cuenta.");
        }
    }
}
