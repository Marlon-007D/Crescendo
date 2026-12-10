package com.dacapo.cuentas;

import com.dacapo.cuentas.Cuentas.IngresoPeticion;
import com.dacapo.cuentas.Cuentas.NuevoUsuarioPeticion;
import com.dacapo.cuentas.Cuentas.RegistroPeticion;
import com.dacapo.cuentas.Cuentas.SesionRespuesta;
import com.dacapo.cuentas.Cuentas.UsuarioDto;
import com.dacapo.seguridad.SeguridadPropiedades;
import com.dacapo.web.ErrorApi;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Registro, ingreso, renovación con rotación, salida y creación de cuentas por un ADMIN.
 * Las operaciones que anotan algo y además responden con error (ingreso fallido, token reutilizado)
 * confirman primero lo anotado y lanzan el error después: si no, la transacción lo desharía.
 */
@Service
public class CuentasServicio {

    private static final Logger log = LoggerFactory.getLogger(CuentasServicio.class);
    private static final String CREDENCIALES = "Correo o contraseña incorrectos.";

    /** Una sesión abierta: lo que va en el cuerpo y el token de renovación para la cookie. */
    record Sesion(SesionRespuesta respuesta, String renovacion) {}

    private final Usuarios usuarios;
    private final Sesiones sesiones;
    private final LimiteIntentos limite;
    private final ValidadorClave validador;
    private final Tokens tokens;
    private final PasswordEncoder claves;
    private final Clock reloj;
    private final Duration duracionRenovacion;
    private final TransactionTemplate tx;
    private final CookieRenovacion cookie;
    /** Para comparar aunque el correo no exista: el ingreso tarda lo mismo y no revela nada. */
    private final String hashFicticio;

    CuentasServicio(Usuarios usuarios, Sesiones sesiones, LimiteIntentos limite, ValidadorClave validador, Tokens tokens,
            PasswordEncoder claves, Clock reloj, SeguridadPropiedades p, PlatformTransactionManager tm,
            CookieRenovacion cookie) {
        this.usuarios = usuarios;
        this.sesiones = sesiones;
        this.limite = limite;
        this.validador = validador;
        this.tokens = tokens;
        this.claves = claves;
        this.reloj = reloj;
        this.duracionRenovacion = p.jwt().renovacion();
        this.tx = new TransactionTemplate(tm);
        this.cookie = cookie;
        this.hashFicticio = claves.encode(tokens.renovacion());
    }

    static String normalizar(String correo) {
        return correo == null ? null : correo.strip().toLowerCase(Locale.ROOT);
    }

    // --- registro ------------------------------------------------------------------------------

    /** El registro abierto solo crea ESTUDIANTES, y abre sesión directamente. */
    Sesion registrar(RegistroPeticion p, String ip) {
        String correo = normalizar(p.correo());
        exigirClaveValida(p.clave(), correo);
        return tx.execute(s -> {
            limite.comprobarRegistro(ip);
            Usuario u = crear(correo, p.clave(), p.nombre(), Rol.ESTUDIANTE);
            limite.registro(ip);
            return abrirSesion(u, UUID.randomUUID());
        });
    }

    UsuarioDto crearPorAdmin(NuevoUsuarioPeticion p) {
        String correo = normalizar(p.correo());
        exigirClaveValida(p.clave(), correo);
        return UsuarioDto.de(crear(correo, p.clave(), p.nombre(), Rol.valueOf(p.rol())));
    }

    /** También lo usa AdminInicial para el primer ADMIN. */
    Usuario crear(String correo, String clave, String nombre, Rol rol) {
        try {
            return usuarios.crear(correo, claves.encode(clave), nombre.strip(), rol, reloj.instant());
        } catch (DuplicateKeyException e) {
            throw new ErrorApi(HttpStatus.CONFLICT, "Correo en uso", "Ya existe una cuenta con ese correo.");
        }
    }

    private void exigirClaveValida(String clave, String correo) {
        validador.problema(clave, correo).ifPresent(motivo -> {
            throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos", "Revisa los datos: " + motivo)
                    .con("errores", Map.of("clave", motivo));
        });
    }

    // --- ingreso -------------------------------------------------------------------------------

    /** El error es el mismo, y el tiempo parecido, exista o no el correo. */
    Sesion ingresar(IngresoPeticion p, String ip) {
        String correo = normalizar(p.correo());
        limite.comprobarIngreso(correo, ip);
        var usuario = usuarios.porCorreo(correo);
        boolean valida;
        if (usuario.isEmpty() || ValidadorClave.demasiadoLarga(p.clave())) {
            // BCrypt ignora sin avisar lo que pasa de 72 bytes al comparar: se rechaza siempre
            claves.matches("x", hashFicticio);
            valida = false;
        } else {
            valida = claves.matches(p.clave(), usuario.get().claveHash()) && usuario.get().activo();
        }
        if (!valida) {
            limite.ingresoFallido(correo, ip);
            throw new ErrorApi(HttpStatus.UNAUTHORIZED, "No se pudo ingresar", CREDENCIALES);
        }
        limite.ingresoCorrecto(correo);
        return tx.execute(s -> abrirSesion(usuario.get(), UUID.randomUUID()));
    }

    // --- renovación y salida -------------------------------------------------------------------

    private enum Fallo { NINGUNO, INVALIDA, REUTILIZADA }

    private record Resultado(Sesion sesion, Fallo fallo) {}

    /**
     * Rotación: el token usado queda marcado y se entrega otro de la misma familia. Si llega uno ya
     * usado, se revoca toda la familia (sin margen de gracia: el frontend debe renovar de una en una).
     */
    Sesion renovar(String token) {
        if (token == null) throw sesionNoValida("No hay sesión que renovar. Vuelve a ingresar.");
        Resultado r = tx.execute(s -> {
            Instant ahora = reloj.instant();
            var fila = sesiones.porHashParaActualizar(Tokens.huella(token)).orElse(null);
            if (fila == null || fila.revocadoEn() != null || !fila.expiraEn().isAfter(ahora)) {
                return new Resultado(null, Fallo.INVALIDA);
            }
            if (fila.usadoEn() != null) {
                sesiones.revocarFamilia(fila.familia(), ahora);
                return new Resultado(null, Fallo.REUTILIZADA);
            }
            var usuario = usuarios.porId(fila.usuarioId()).filter(Usuario::activo).orElse(null);
            if (usuario == null) {
                sesiones.revocarFamilia(fila.familia(), ahora);
                return new Resultado(null, Fallo.INVALIDA);
            }
            sesiones.marcarUsada(fila.id(), ahora);
            return new Resultado(abrirSesion(usuario, fila.familia()), Fallo.NINGUNO);
        });
        return switch (r.fallo()) {
            case NINGUNO -> r.sesion();
            case INVALIDA -> throw sesionNoValida("La sesión ha caducado o no es válida. Vuelve a ingresar.");
            case REUTILIZADA -> {
                log.warn("Token de renovación reutilizado: se revoca su familia de sesiones");
                throw sesionNoValida("La sesión se ha cerrado por seguridad. Vuelve a ingresar.");
            }
        };
    }

    /** Revoca la familia del token (si lo hay); la cookie se borra siempre. */
    void salir(String token) {
        if (token == null) return;
        tx.executeWithoutResult(s -> sesiones.porHashParaActualizar(Tokens.huella(token))
                .ifPresent(f -> sesiones.revocarFamilia(f.familia(), reloj.instant())));
    }

    UsuarioDto yo(UUID id) {
        return usuarios.porId(id).filter(Usuario::activo).map(UsuarioDto::de)
                .orElseThrow(() -> new ErrorApi(HttpStatus.UNAUTHORIZED, "Sin sesión", "La cuenta ya no existe o está desactivada."));
    }

    // --- común ---------------------------------------------------------------------------------

    private Sesion abrirSesion(Usuario u, UUID familia) {
        Instant ahora = reloj.instant();
        var acceso = tokens.acceso(u, ahora);
        String renovacion = tokens.renovacion();
        sesiones.crear(UUID.randomUUID(), familia, u.id(), Tokens.huella(renovacion), ahora, ahora.plus(duracionRenovacion));
        return new Sesion(new SesionRespuesta(acceso.token(), "Bearer", acceso.expira(), UsuarioDto.de(u)), renovacion);
    }

    private ErrorApi sesionNoValida(String detalle) {
        return new ErrorApi(HttpStatus.UNAUTHORIZED, "Sin sesión", detalle).cabecera(HttpHeaders.SET_COOKIE, cookie.borrar());
    }
}
