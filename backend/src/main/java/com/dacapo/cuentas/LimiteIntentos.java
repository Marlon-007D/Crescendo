package com.dacapo.cuentas;

import com.dacapo.cuentas.Intentos.Cuenta;
import com.dacapo.cuentas.Intentos.Tipo;
import com.dacapo.seguridad.SeguridadPropiedades;
import com.dacapo.web.ErrorApi;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Límite de ingresos fallidos por correo y por IP, y de registros por IP (tabla intento).
 * Al pasarse: 429 con Retry-After (segundos hasta que el intento más antiguo sale de la ventana).
 */
@Component
class LimiteIntentos {

    private final Intentos intentos;
    private final SeguridadPropiedades.Ingreso ingreso;
    private final SeguridadPropiedades.Registro registro;
    private final Clock reloj;

    LimiteIntentos(Intentos intentos, SeguridadPropiedades p, Clock reloj) {
        this.intentos = intentos;
        this.ingreso = p.ingreso();
        this.registro = p.registro();
        this.reloj = reloj;
    }

    void comprobarIngreso(String correo, String ip) {
        Instant ahora = reloj.instant();
        Instant desde = ahora.minus(ingreso.ventana());
        comprobar(intentos.porCorreo(Tipo.INGRESO_FALLIDO, correo, desde), ingreso.maxPorCorreo(), ingreso.ventana(), ahora);
        comprobar(intentos.porIp(Tipo.INGRESO_FALLIDO, ip, desde), ingreso.maxPorIp(), ingreso.ventana(), ahora);
    }

    /** Solo el límite por IP: el ingreso con Google no tiene correo que comprobar hasta que Google responde. */
    void comprobarIngresoPorIp(String ip) {
        Instant ahora = reloj.instant();
        comprobar(intentos.porIp(Tipo.INGRESO_FALLIDO, ip, ahora.minus(ingreso.ventana())), ingreso.maxPorIp(),
                ingreso.ventana(), ahora);
    }

    /** correo puede ser null (ingreso con Google rechazado): entonces solo cuenta para la IP. */
    void ingresoFallido(String correo, String ip) {
        Instant ahora = reloj.instant();
        intentos.anotar(Tipo.INGRESO_FALLIDO, correo, ip, ahora);
        intentos.purgar(ahora.minus(Duration.ofDays(1)));
    }

    /** Un ingreso correcto reinicia el contador del correo (el de la IP no). */
    void ingresoCorrecto(String correo) {
        intentos.borrarDeCorreo(Tipo.INGRESO_FALLIDO, correo);
    }

    void comprobarRegistro(String ip) {
        Instant ahora = reloj.instant();
        comprobar(intentos.porIp(Tipo.REGISTRO, ip, ahora.minus(registro.ventana())), registro.maxPorIp(),
                registro.ventana(), ahora);
    }

    void registro(String ip) {
        intentos.anotar(Tipo.REGISTRO, null, ip, reloj.instant());
    }

    private static void comprobar(Cuenta c, int maximo, Duration ventana, Instant ahora) {
        if (c.total() < maximo) return;
        long segundos = Math.max(1, Duration.between(ahora, c.primero().plus(ventana)).toSeconds() + 1);
        long minutos = (segundos + 59) / 60;
        throw new ErrorApi(HttpStatus.TOO_MANY_REQUESTS, "Demasiados intentos",
                "Demasiados intentos. Espera " + minutos + (minutos == 1 ? " minuto" : " minutos")
                        + " y vuelve a intentarlo.")
                .cabecera(HttpHeaders.RETRY_AFTER, Long.toString(segundos));
    }
}
