package com.dacapo.suscripciones;

import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.suscripciones.Modelos.EdicionPlan;
import com.dacapo.suscripciones.Modelos.ListaPlanes;
import com.dacapo.suscripciones.Modelos.MiSuscripcion;
import com.dacapo.suscripciones.Modelos.NuevaSuscripcion;
import com.dacapo.suscripciones.Modelos.PaginaSuscripciones;
import com.dacapo.suscripciones.Modelos.PlanDto;
import com.dacapo.suscripciones.Modelos.SuscripcionAdmin;
import com.dacapo.web.ErrorApi;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Planes y suscripciones, sin cobro: los planes se leen de la base y un ADMIN activa o cancela suscripciones
 * MANUAL (pruebas, regalos o pagos fuera de la plataforma). Cada operación del panel comprueba en la base que
 * quien la pide es un ADMIN activo (además del rol del token) y deja en la fila quién y cuándo, y en el registro
 * del servidor solo ids (ningún correo).
 */
@Service
class SuscripcionesServicio {

    private static final Logger log = LoggerFactory.getLogger(SuscripcionesServicio.class);
    static final int TAMANO = 10;
    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("d/M/uuuu", Locale.ROOT).withZone(ZoneOffset.UTC);

    private final Planes planes;
    private final Suscripciones suscripciones;
    private final Clock reloj;
    private final TransactionTemplate tx;

    SuscripcionesServicio(Planes planes, Suscripciones suscripciones, Clock reloj, PlatformTransactionManager tm) {
        this.planes = planes;
        this.suscripciones = suscripciones;
        this.reloj = reloj;
        this.tx = new TransactionTemplate(tm);
    }

    ListaPlanes planesActivos() {
        return new ListaPlanes(planes.activos());
    }

    ListaPlanes todosLosPlanes(Optional<Actor> actor) {
        exigirAdmin(actor);
        return new ListaPlanes(planes.todos());
    }

    /**
     * Cambia el precio, la inscripción, el descuento informativo y si se ofrece un plan. Las suscripciones que
     * ya existen no cambian (su fin ya está fijado). 404 si el plan no existe.
     */
    PlanDto editarPlan(Optional<Actor> actor, String id, EdicionPlan p) {
        UUID admin = exigirAdmin(actor).id();
        String plan = id == null ? "" : id.strip();
        if (!planes.actualizar(plan, p.precioCentavos(), p.inscripcionCentavos(), p.descuentoPorcentaje(), p.activo())) {
            throw new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", "Ese plan no existe.");
        }
        log.info("ADMIN {} editó el plan {} (precio {} centavos, activo {})", admin, plan, p.precioCentavos(), p.activo());
        return planes.paraAdmin(plan).orElseThrow();
    }

    MiSuscripcion mia(Actor actor) {
        return suscripciones.deCuenta(actor.id(), reloj.instant());
    }

    /** Una página de 10. estado: vigente, programada, vencida, cancelada o pendiente; plan: su id. */
    PaginaSuscripciones listar(Optional<Actor> actor, String estado, String plan, int pagina) {
        exigirAdmin(actor);
        String e = estado == null || estado.isBlank() ? null : estado.strip();
        if (e != null && !Suscripciones.ESTADOS.contains(e)) {
            throw invalido("El estado debe ser vigente, programada, vencida, cancelada o pendiente.");
        }
        String p = plan == null || plan.isBlank() ? null : plan.strip();
        if (p != null && planes.porId(p).isEmpty()) throw invalido("Ese plan no existe.");
        Instant ahora = reloj.instant();
        int pag = Math.max(0, pagina);
        long total = suscripciones.contar(e, p, ahora);
        int paginas = (int) Math.max(1, (total + TAMANO - 1) / TAMANO);
        long desde = (long) pag * TAMANO;
        List<SuscripcionAdmin> filas = desde >= total ? List.of() : suscripciones.buscar(e, p, ahora, TAMANO, (int) desde);
        return new PaginaSuscripciones(filas, pag, TAMANO, total, paginas);
    }

    /**
     * Activa una suscripción MANUAL desde ahora y por el periodo del plan. 404 si no hay cuenta con ese correo
     * o no existe el plan; 409 si la cuenta está desactivada, el plan retirado o ya tiene una vigente de ese
     * instrumento (no se acumulan: primero se cancela la otra).
     */
    SuscripcionAdmin activarManual(Optional<Actor> actor, NuevaSuscripcion p) {
        UUID admin = exigirAdmin(actor).id();
        String correo = p.correo().strip().toLowerCase(Locale.ROOT);
        return tx.execute(s -> {
            Planes.Plan plan = planes.porId(p.plan().strip())
                    .orElseThrow(() -> new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", "Ese plan no existe."));
            if (!plan.activo()) throw conflicto("Ese plan ya no se ofrece: elige otro.");
            Suscripciones.CuentaBloqueada cuenta = suscripciones.cuentaParaActualizar(correo)
                    .orElseThrow(() -> new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", "No hay ninguna cuenta con ese correo."));
            if (!cuenta.activa()) throw conflicto("Esa cuenta está desactivada: actívala antes en Cuentas.");
            Instant ahora = reloj.instant();
            Optional<Instant> fin = suscripciones.finDeLaVigente(cuenta.id(), plan.instrumento(), ahora);
            if (fin.isPresent()) {
                throw conflicto("Esa cuenta ya tiene una suscripción vigente hasta el %s (UTC). Cancélala antes si quieres cambiarla."
                        .formatted(DIA.format(fin.get())));
            }
            Instant hasta = ahora.atZone(ZoneOffset.UTC).plusMonths(plan.periodicidad().meses).toInstant();
            UUID id = suscripciones.crearManual(cuenta.id(), plan.id(), ahora, hasta, admin);
            log.info("ADMIN {} activó la suscripción MANUAL {} (plan {}) para la cuenta {}", admin, id, plan.id(), cuenta.id());
            return suscripciones.paraAdmin(id, ahora).orElseThrow();
        });
    }

    /**
     * Cancela una suscripción MANUAL vigente o programada. Cancelar una ya cancelada no cambia nada (doble
     * clic); una vencida o de la pasarela, 409.
     */
    SuscripcionAdmin cancelar(Optional<Actor> actor, UUID id) {
        UUID admin = exigirAdmin(actor).id();
        return tx.execute(s -> {
            Instant ahora = reloj.instant();
            Suscripciones.ParaCancelar f = suscripciones.paraCancelar(id)
                    .orElseThrow(() -> new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", "No existe esa suscripción."));
            if (!"MANUAL".equals(f.origen())) {
                throw conflicto("Las suscripciones de la pasarela de pago se cancelan desde la pasarela.");
            }
            if (!"CANCELADA".equals(f.estado())) {
                if (!f.fin().isAfter(ahora)) throw conflicto("Esa suscripción ya venció: no hace falta cancelarla.");
                suscripciones.cancelar(id, admin, ahora);
                log.info("ADMIN {} canceló la suscripción MANUAL {}", admin, id);
            }
            return suscripciones.paraAdmin(id, ahora).orElseThrow();
        });
    }

    /** Un ADMIN activo según la base (403 si no, aunque el token diga ADMIN). */
    private static Actor exigirAdmin(Optional<Actor> actor) {
        return actor.filter(Actor::esAdmin)
                .orElseThrow(() -> new ErrorApi(HttpStatus.FORBIDDEN, "Sin permiso", "Tu cuenta no tiene permiso para esto."));
    }

    private static ErrorApi conflicto(String detalle) {
        return new ErrorApi(HttpStatus.CONFLICT, "No permitido", detalle);
    }

    private static ErrorApi invalido(String detalle) {
        return new ErrorApi(HttpStatus.BAD_REQUEST, "Petición no válida", detalle);
    }
}
