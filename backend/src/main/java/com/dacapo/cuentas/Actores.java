package com.dacapo.cuentas;

import java.util.Optional;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

/**
 * Quién hace la petición, leído de la base (no del token, que puede tener hasta 15 minutos): así un
 * cambio de rol o una desactivación cuentan desde el primer momento. Solo id, rol y nombre: nada más
 * de la cuenta sale de este paquete.
 */
@Service
public class Actores {

    /** Una cuenta activa. */
    public record Actor(UUID id, Rol rol, String nombre) {

        public boolean esAdmin() {
            return rol == Rol.ADMIN;
        }

        /** PROFESOR o ADMIN (la misma jerarquía que SeguridadConfig). */
        public boolean ensena() {
            return rol == Rol.PROFESOR || rol == Rol.ADMIN;
        }
    }

    private final Usuarios usuarios;

    Actores(Usuarios usuarios) {
        this.usuarios = usuarios;
    }

    /** La cuenta del token si sigue existiendo y está activa; vacío sin token o si no. */
    public Optional<Actor> activo(Jwt jwt) {
        if (jwt == null) return Optional.empty();
        UUID id;
        try {
            id = UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException | NullPointerException e) {
            return Optional.empty();
        }
        return usuarios.porId(id).filter(Usuario::activo).map(u -> new Actor(u.id(), u.rol(), u.nombre()));
    }
}
