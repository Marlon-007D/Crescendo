package com.dacapo.suscripciones;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Lo que hace un pago de la pasarela con las suscripciones. Cada compra paga un periodo del plan (cobro único, sin
 * renovación automática): si la cuenta ya tiene una vigente de ese instrumento, la nueva empieza cuando acaba
 * aquella, así que comprar otra vez es renovar. Un reembolso aprobado cancela la suscripción de ese pago.
 */
@Service
public class PagosPasarela {

    private static final Logger log = LoggerFactory.getLogger(PagosPasarela.class);

    /** Qué pasó con un pago. */
    public enum Resultado { CREADA, YA_EXISTIA, DATOS_INVALIDOS }

    private final Planes planes;
    private final Suscripciones suscripciones;
    private final Clock reloj;

    PagosPasarela(Planes planes, Suscripciones suscripciones, Clock reloj) {
        this.planes = planes;
        this.suscripciones = suscripciones;
        this.reloj = reloj;
    }

    /** Un plan que se puede cobrar: activo y con precio; vacío si no. */
    public Optional<PlanCobrable> cobrable(String planId) {
        return planes.paraAdmin(planId == null ? "" : planId.strip())
                .filter(p -> Boolean.TRUE.equals(p.activo()) && p.precioCentavos() > 0)
                .map(p -> new PlanCobrable(p.id(), p.nombre(), p.instrumento(), p.meses(), p.precioCentavos(), p.moneda()));
    }

    public record PlanCobrable(String id, String nombre, String instrumento, int meses, long precioCentavos, String moneda) {}

    /** Pago completado: la suscripción del periodo pagado, una sola vez por referencia. */
    @Transactional
    public Resultado pagoCompletado(String referencia, UUID usuario, String planId) {
        Optional<Planes.Plan> plan = planes.porId(planId == null ? "" : planId);
        if (plan.isEmpty() || usuario == null || !suscripciones.cuentaExiste(usuario)) {
            log.warn("Pago {} sin cuenta o plan válidos: revisarlo a mano", referencia);
            return Resultado.DATOS_INVALIDOS;
        }
        Instant ahora = reloj.instant();
        Instant inicio = suscripciones.finDeLaVigente(usuario, plan.get().instrumento(), ahora)
                .filter(f -> f.isAfter(ahora)).orElse(ahora);
        Instant fin = inicio.atZone(ZoneOffset.UTC).plusMonths(plan.get().periodicidad().meses).toInstant();
        Optional<UUID> id = suscripciones.crearPasarela(usuario, plan.get().id(), inicio, fin, referencia, ahora);
        if (id.isEmpty()) return Resultado.YA_EXISTIA;
        log.info("Pago {}: suscripción {} (plan {}) para la cuenta {}", referencia, id.get(), plan.get().id(), usuario);
        return Resultado.CREADA;
    }

    /** Reembolso aprobado: cancela la suscripción de ese pago; false si no había ninguna activa. */
    @Transactional
    public boolean reembolso(String referencia) {
        boolean cambio = suscripciones.cancelarPasarela(referencia, reloj.instant());
        log.info("Reembolso del pago {}: {}", referencia, cambio ? "suscripción cancelada" : "sin suscripción activa");
        return cambio;
    }
}
