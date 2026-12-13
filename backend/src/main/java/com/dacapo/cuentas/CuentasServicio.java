package com.dacapo.cuentas;

import com.dacapo.cuentas.Cuentas.CambioClavePeticion;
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
    private final Identidades identidades;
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

    CuentasServicio(Usuarios usuarios, Identidades identidades, Sesiones sesiones, LimiteIntentos limite, ValidadorClave validador, Tokens tokens,
            PasswordEncoder claves, Clock reloj, SeguridadPropiedades p, PlatformTransactionManager tm,
            CookieRenovacion cookie) {
        this.usuarios = usuarios;
        this.identidades = identidades;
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
        exigirClaveValida(clave, correo, "clave");
    }

    private void exigirClaveValida(String clave, String correo, String campo) {
        validador.problema(clave, correo).ifPresent(motivo -> {
            throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos", "Revisa los datos: " + motivo)
                    .con("errores", Map.of(campo, motivo));
        });
    }

    // --- cambiar la contraseña -----------------------------------------------------------------

    /**
     * Con sesión. Pide la actual (los fallos cuentan para el mismo límite que el ingreso) y aplica a la nueva
     * las reglas del registro. Cierra TODAS las sesiones de la cuenta y abre una nueva para quien la cambió:
     * las demás (otros dispositivos) tendrán que volver a ingresar.
     * Las cuentas solo-Google no tienen contraseña: 409 y no se crea ninguna desde aquí.
     */
    Sesion cambiarClave(UUID id, CambioClavePeticion p, String ip) {
        Usuario u = usuarios.porId(id).filter(Usuario::activo)
                .orElseThrow(() -> new ErrorApi(HttpStatus.UNAUTHORIZED, "Sin sesión", "La cuenta ya no existe o está desactivada."));
        if (u.claveHash() == null) {
            throw new ErrorApi(HttpStatus.CONFLICT, "Cuenta sin contraseña",
                    "Tu cuenta entra con Google y no tiene contraseña, así que no hay ninguna que cambiar.");
        }
        limite.comprobarIngreso(u.correo(), ip);
        boolean actualBien = !ValidadorClave.demasiadoLarga(p.claveActual()) && claves.matches(p.claveActual(), u.claveHash());
        if (!actualBien) {
            limite.ingresoFallido(u.correo(), ip);
            String motivo = "La contraseña actual no es correcta.";
            throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos", motivo).con("errores", Map.of("claveActual", motivo));
        }
        exigirClaveValida(p.claveNueva(), u.correo(), "claveNueva");
        if (p.claveNueva().equals(p.claveActual())) {
            String motivo = "La contraseña nueva tiene que ser distinta de la actual.";
            throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos", motivo).con("errores", Map.of("claveNueva", motivo));
        }
        limite.ingresoCorrecto(u.correo());
        return tx.execute(s -> {
            usuarios.cambiarClave(id, claves.encode(p.claveNueva()));
            int cerradas = sesiones.revocarDeUsuario(id, reloj.instant());
            log.info("Contraseña cambiada en la cuenta {} ({} sesiones cerradas)", id, cerradas);
            return abrirSesion(u, UUID.randomUUID());
        });
    }

    // --- ingreso -------------------------------------------------------------------------------

    /** El error es el mismo, y el tiempo parecido, exista o no el correo. */
    Sesion ingresar(IngresoPeticion p, String ip) {
        String correo = normalizar(p.correo());
        limite.comprobarIngreso(correo, ip);
        var usuario = usuarios.porCorreo(correo);
        boolean valida;
        if (usuario.isEmpty() || usuario.get().claveHash() == null || ValidadorClave.demasiadoLarga(p.clave())) {
            // Sin cuenta, cuenta solo con Google (sin contraseña) o más de 72 bytes (BCrypt ignoraría el
            // resto sin avisar): se rechaza con el mismo trabajo, el mismo error y el mismo tiempo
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

    // --- Google --------------------------------------------------------------------------------

    /**
     * Ingreso con Google ya validado por Spring Security. Por orden: la identidad ya enlazada (por "sub");
     * si no, el correo, que debe venir verificado: enlaza con la cuenta de ese correo o crea una de
     * ESTUDIANTE (siempre; sin contraseña, con el límite de registros por IP). Abre sesión con familia nueva.
     * Límite: el de ingresos fallidos por IP; cada rechazo cuenta como uno (sin correo).
     */
    Sesion entrarConGoogle(PerfilGoogle p, String ip) {
        limite.comprobarIngresoPorIp(ip);
        try {
            if (p.sujeto() == null || p.sujeto().isBlank()) throw new RechazoGoogle("sin_sujeto");
            return tx.execute(s -> {
                Instant ahora = reloj.instant();
                String evento;
                Usuario u = identidades.usuarioDe(Identidades.GOOGLE, p.sujeto()).flatMap(usuarios::porId).orElse(null);
                if (u != null) {
                    evento = "cuenta ya enlazada";
                } else {
                    if (!p.correoVerificado() || p.correo() == null || p.correo().isBlank()) {
                        throw new RechazoGoogle("correo_no_verificado");
                    }
                    String correo = normalizar(p.correo());
                    u = usuarios.porCorreo(correo).orElse(null);
                    if (u != null) {
                        if (identidades.tieneProveedor(u.id(), Identidades.GOOGLE)) throw new RechazoGoogle("otra_identidad");
                        evento = "enlazada a una cuenta existente";
                    } else {
                        limite.comprobarRegistro(ip);
                        u = usuarios.crear(correo, null, nombreDe(p, correo), Rol.ESTUDIANTE, ahora);
                        limite.registro(ip);
                        evento = "cuenta nueva";
                    }
                    identidades.enlazar(u.id(), Identidades.GOOGLE, p.sujeto(), ahora);
                }
                if (!u.activo()) throw new RechazoGoogle("cuenta_desactivada");
                log.info("Ingreso con Google ({}): cuenta {}", evento, u.id());
                return abrirSesion(u, UUID.randomUUID());
            });
        } catch (DuplicateKeyException e) {
            throw new RechazoGoogle("conflicto"); // dos vueltas a la vez con la misma cuenta
        } catch (RechazoGoogle e) {
            limite.ingresoFallido(null, ip); // fuera de la transacción, que ya se deshizo: queda anotado
            throw e;
        }
    }

    /** El nombre de Google (hasta 80 caracteres); si no hay, la parte del correo antes de la @. */
    private static String nombreDe(PerfilGoogle p, String correo) {
        String n = p.nombre() == null ? "" : p.nombre().strip();
        if (n.isEmpty()) n = correo.substring(0, correo.indexOf('@'));
        return n.codePointCount(0, n.length()) <= 80 ? n : n.substring(0, n.offsetByCodePoints(0, 80)).strip();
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
