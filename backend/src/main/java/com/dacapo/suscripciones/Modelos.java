package com.dacapo.suscripciones;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Peticiones y respuestas de planes y suscripciones. Ningún dato de pago: solo el plan, fechas y estado. */
public final class Modelos {

    private Modelos() {}

    /** Periodos de un plan y los meses que dura cada uno. */
    enum Periodicidad {
        MENSUAL(1), TRIMESTRAL(3), ANUAL(12);

        final int meses;

        Periodicidad(int meses) {
            this.meses = meses;
        }
    }

    /**
     * Un plan con su precio en centavos (0 = sin definir todavía). descuentoPorcentaje es solo informativo y
     * falta si no está definido; activo solo sale en el panel de administración.
     */
    public record PlanDto(String id, String instrumento, String nombre, String periodicidad, int meses,
            long precioCentavos, String moneda, long inscripcionCentavos,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer descuentoPorcentaje,
            @JsonInclude(JsonInclude.Include.NON_NULL) Boolean activo) {}

    public record ListaPlanes(List<PlanDto> planes) {}

    /** Lo justo de un plan dentro de una suscripción. */
    public record PlanResumen(String id, String nombre, String instrumento) {}

    /**
     * La suscripción del estudiante: estado vigente, programada, vencida, cancelada, pendiente o ninguna (sin
     * plan ni fechas).
     */
    public record MiSuscripcion(String estado,
            @JsonInclude(JsonInclude.Include.NON_NULL) PlanResumen plan,
            @JsonInclude(JsonInclude.Include.NON_NULL) @JsonFormat(shape = JsonFormat.Shape.STRING) Instant inicio,
            @JsonInclude(JsonInclude.Include.NON_NULL) @JsonFormat(shape = JsonFormat.Shape.STRING) Instant fin) {

        static MiSuscripcion ninguna() {
            return new MiSuscripcion("ninguna", null, null, null);
        }
    }

    /** Cuenta dentro del panel (nombre y correo: solo para el ADMIN). */
    public record CuentaResumen(UUID id, String nombre, String correo) {}

    /** Quién hizo algo; nombre "[cuenta eliminada]" si esa cuenta ya no existe. */
    public record Autor(@JsonInclude(JsonInclude.Include.NON_NULL) UUID id, String nombre) {}

    /** Una fila del listado de suscripciones del panel. */
    public record SuscripcionAdmin(UUID id, CuentaResumen cuenta, PlanResumen plan, String estado,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant inicio,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant fin,
            String origen,
            @JsonInclude(JsonInclude.Include.NON_NULL) String referenciaExterna,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant creadaEn,
            @JsonInclude(JsonInclude.Include.NON_NULL) Autor creadaPor,
            @JsonInclude(JsonInclude.Include.NON_NULL) @JsonFormat(shape = JsonFormat.Shape.STRING) Instant canceladaEn,
            @JsonInclude(JsonInclude.Include.NON_NULL) Autor canceladaPor,
            boolean cancelable) {}

    /** pagina desde 0; totalPaginas al menos 1. */
    public record PaginaSuscripciones(List<SuscripcionAdmin> suscripciones, int pagina, int tamano, long totalElementos,
            int totalPaginas) {}

    /** Activar una suscripción MANUAL: la cuenta (por su correo) y el plan. Dura lo que el periodo del plan. */
    public record NuevaSuscripcion(
            @NotBlank(message = "Indica el correo de la cuenta.") @Size(max = 254, message = "El correo es demasiado largo.")
            String correo,
            @NotBlank(message = "Elige un plan.") @Size(max = 40, message = "Ese plan no existe.")
            String plan) {}

    /** Máximo que se acepta para un precio o una inscripción: 100 000 USD, en centavos (evita errores de dedo). */
    static final long MAXIMO_CENTAVOS = 10_000_000L;

    /**
     * Editar un plan desde el panel: precio e inscripción en centavos (0 = sin definir / sin inscripción),
     * descuento informativo de 1 a 99 o null para quitarlo, y si se ofrece. Cambiarlo no toca las suscripciones
     * que ya existen.
     */
    public record EdicionPlan(
            @NotNull(message = "Indica el precio (0 si aún no está definido).")
            @Min(value = 0, message = "El precio no puede ser negativo.")
            @Max(value = MAXIMO_CENTAVOS, message = "El precio puede ser como máximo de 100000 USD.")
            Long precioCentavos,
            @NotNull(message = "Indica la inscripción (0 si no se cobra).")
            @Min(value = 0, message = "La inscripción no puede ser negativa.")
            @Max(value = MAXIMO_CENTAVOS, message = "La inscripción puede ser como máximo de 100000 USD.")
            Long inscripcionCentavos,
            @Min(value = 1, message = "El descuento va de 1 a 99 %.")
            @Max(value = 99, message = "El descuento va de 1 a 99 %.")
            Integer descuentoPorcentaje,
            @NotNull(message = "Indica si el plan se ofrece.")
            Boolean activo) {}
}
