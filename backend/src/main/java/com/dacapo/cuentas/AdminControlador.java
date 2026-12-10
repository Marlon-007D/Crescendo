package com.dacapo.cuentas;

import com.dacapo.cuentas.Cuentas.NuevoUsuarioPeticion;
import com.dacapo.cuentas.Cuentas.UsuarioDto;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** /api/admin/**: solo ADMIN (SeguridadConfig). Crea cuentas de PROFESOR o ADMIN. */
@RestController
@RequestMapping("/api/admin")
class AdminControlador {

    private final CuentasServicio servicio;

    AdminControlador(CuentasServicio servicio) {
        this.servicio = servicio;
    }

    @PostMapping("/usuarios")
    @ResponseStatus(HttpStatus.CREATED)
    UsuarioDto crear(@Valid @RequestBody NuevoUsuarioPeticion p) {
        return servicio.crearPorAdmin(p);
    }
}
