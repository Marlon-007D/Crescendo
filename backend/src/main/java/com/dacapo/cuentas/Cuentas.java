package com.dacapo.cuentas;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/** Peticiones y respuestas de /api/auth y /api/admin. */
public final class Cuentas {

    private Cuentas() {}

    private static final String CORREO = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$";
    private static final String MSG_CORREO = "Escribe un correo válido.";

    public record RegistroPeticion(
            @NotBlank(message = MSG_CORREO) @Size(max = 254, message = "El correo es demasiado largo.")
            @Email(message = MSG_CORREO) @Pattern(regexp = CORREO, message = MSG_CORREO) String correo,
            @NotNull(message = "Escribe una contraseña.") String clave,
            @NotBlank(message = "Escribe tu nombre.") @Size(max = 80, message = "El nombre puede tener hasta 80 caracteres.")
            String nombre) {

        /** Los espacios de alrededor no cuentan: se quitan antes de validar. */
        public RegistroPeticion {
            correo = recortar(correo);
            nombre = recortar(nombre);
        }

        @Override
        public String toString() {
            return "RegistroPeticion[clave=***]";
        }
    }

    public record IngresoPeticion(
            @NotBlank(message = MSG_CORREO) @Size(max = 254, message = MSG_CORREO) String correo,
            @NotNull(message = "Escribe tu contraseña.") String clave) {

        public IngresoPeticion {
            correo = recortar(correo);
        }

        @Override
        public String toString() {
            return "IngresoPeticion[clave=***]";
        }
    }

    /** Solo un ADMIN: crea cuentas de PROFESOR o ADMIN (los estudiantes se registran solos). */
    public record NuevoUsuarioPeticion(
            @NotBlank(message = MSG_CORREO) @Size(max = 254, message = "El correo es demasiado largo.")
            @Email(message = MSG_CORREO) @Pattern(regexp = CORREO, message = MSG_CORREO) String correo,
            @NotNull(message = "Escribe una contraseña.") String clave,
            @NotBlank(message = "Escribe el nombre.") @Size(max = 80, message = "El nombre puede tener hasta 80 caracteres.")
            String nombre,
            @NotNull(message = "Indica el rol: PROFESOR o ADMIN.")
            @Pattern(regexp = "PROFESOR|ADMIN", message = "El rol debe ser PROFESOR o ADMIN.") String rol) {

        public NuevoUsuarioPeticion {
            correo = recortar(correo);
            nombre = recortar(nombre);
        }

        @Override
        public String toString() {
            return "NuevoUsuarioPeticion[rol=" + rol + ", clave=***]";
        }
    }

    private static String recortar(String s) {
        return s == null ? null : s.strip();
    }

    public record UsuarioDto(UUID id, String correo, String nombre, Rol rol) {
        static UsuarioDto de(Usuario u) {
            return new UsuarioDto(u.id(), u.correo(), u.nombre(), u.rol());
        }
    }

    /** Lo que recibe el frontend al ingresar o renovar; el token de renovación va aparte, en la cookie. */
    public record SesionRespuesta(
            String token,
            String tipo,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant expiraEn,
            UsuarioDto usuario) {}
}
