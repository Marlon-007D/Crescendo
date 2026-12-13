package com.dacapo.cuentas;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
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

    /** tieneClave: false en las cuentas creadas con Google (no pueden ingresar ni cambiar con contraseña). */
    public record UsuarioDto(UUID id, String correo, String nombre, Rol rol, boolean tieneClave) {
        static UsuarioDto de(Usuario u) {
            return new UsuarioDto(u.id(), u.correo(), u.nombre(), u.rol(), u.claveHash() != null);
        }
    }

    /** Una fila del panel de administración: nunca la clave ni su hash, solo si la cuenta tiene una. */
    public record UsuarioAdminDto(UUID id, String correo, String nombre, Rol rol, boolean activo, boolean tieneClave,
            boolean conGoogle, @JsonFormat(shape = JsonFormat.Shape.STRING) Instant creadoEn) {}

    /** Una página del listado del admin: pagina desde 0; totalPaginas es al menos 1 (aunque no haya cuentas). */
    public record PaginaUsuarios(List<UsuarioAdminDto> usuarios, int pagina, int tamano, long totalElementos, int totalPaginas) {}

    // --- resumen del negocio (GET /api/admin/resumen): solo totales, ningún dato personal ---------

    /** Por estado y por rol (las dos sumas dan el total), y altas recientes. */
    public record ResumenCuentas(long total, long activas, long desactivadas, long estudiantes, long profesores,
            long admins, long altas7Dias, long altas30Dias) {}

    /** Cómo entran: solo con contraseña, solo con Google o con las dos (suman el total). */
    public record ResumenAccesos(long soloContrasena, long soloGoogle, long ambos) {}

    /** Semana de lunes a domingo (UTC) que empieza en "desde". */
    public record Semana(LocalDate desde, long cantidad) {}

    /**
     * Uso real: cuentas distintas que han abierto o renovado una sesión en 7 y 30 días, y sesiones iniciadas por
     * semana (cada ingreso con contraseña o con Google, cada registro y cada cambio de contraseña abre una).
     */
    public record ResumenActividad(long cuentasConUso7Dias, long cuentasConUso30Dias, List<Semana> sesionesPorSemana) {}

    /** Suscripciones vigentes ahora (estado ACTIVA y dentro de sus fechas), en total y por origen. */
    public record ResumenSuscripciones(long vigentes, long manuales, long pasarela) {}

    /** Las semanas van de la más antigua a la actual (12). */
    public record ResumenAdmin(ResumenCuentas cuentas, ResumenAccesos accesos, List<Semana> altasPorSemana,
            ResumenActividad actividad, ResumenSuscripciones suscripciones) {}

    public record CambioRolPeticion(
            @NotNull(message = "Indica el rol.")
            @Pattern(regexp = "ESTUDIANTE|PROFESOR|ADMIN", message = "El rol debe ser ESTUDIANTE, PROFESOR o ADMIN.")
            String rol) {}

    public record CambioEstadoPeticion(@NotNull(message = "Indica si la cuenta queda activa.") Boolean activo) {}

    public record CambioClavePeticion(
            @NotNull(message = "Escribe tu contraseña actual.") String claveActual,
            @NotNull(message = "Escribe la contraseña nueva.") String claveNueva) {

        @Override
        public String toString() {
            return "CambioClavePeticion[claveActual=***, claveNueva=***]";
        }
    }

    /** Lo que recibe el frontend al ingresar o renovar; el token de renovación va aparte, en la cookie. */
    public record SesionRespuesta(
            String token,
            String tipo,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant expiraEn,
            UsuarioDto usuario) {}
}
