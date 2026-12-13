package com.dacapo.cuentas;

import com.dacapo.cuentas.Cuentas.PaginaUsuarios;
import com.dacapo.cuentas.Cuentas.UsuarioAdminDto;
import com.dacapo.web.ErrorApi;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Panel de administración. Además del rol del token (que puede tener hasta 15 minutos), cada operación
 * comprueba en la base que quien la pide sigue siendo un ADMIN activo.
 * Reglas: un ADMIN no se quita su propio rol ni se desactiva, y siempre queda al menos un ADMIN activo.
 * Cambiar el rol o desactivar cierra todas las sesiones de esa cuenta.
 */
@Service
class AdminServicio {

    private static final Logger log = LoggerFactory.getLogger(AdminServicio.class);
    static final int TAMANO_POR_DEFECTO = 10;
    static final int TAMANO_MAXIMO = 100;

    private final Usuarios usuarios;
    private final Sesiones sesiones;
    private final Clock reloj;
    private final TransactionTemplate tx;

    AdminServicio(Usuarios usuarios, Sesiones sesiones, Clock reloj, PlatformTransactionManager tm) {
        this.usuarios = usuarios;
        this.sesiones = sesiones;
        this.reloj = reloj;
        this.tx = new TransactionTemplate(tm);
    }

    /**
     * Una página del listado. La página empieza en 0 (una negativa se lee como 0) y el tamaño se lleva a 1–100;
     * una página más allá de la última devuelve la lista vacía con los totales, para que la web vaya a la última.
     */
    PaginaUsuarios listar(UUID actor, String texto, String rol, String estado, int pagina, int tamano) {
        exigirAdmin(actor);
        if (texto != null && texto.length() > 254) throw invalido("La búsqueda es demasiado larga.");
        Rol filtroRol = leerRol(rol);
        Boolean activo = leerEstado(estado);
        int t = Math.clamp(tamano, 1, TAMANO_MAXIMO);
        int p = Math.max(0, pagina);
        long total = usuarios.contar(texto, filtroRol, activo);
        int paginas = (int) Math.max(1, (total + t - 1) / t);
        long desde = (long) p * t;
        List<UsuarioAdminDto> filas = desde >= total ? List.of() : usuarios.buscar(texto, filtroRol, activo, t, (int) desde);
        return new PaginaUsuarios(filas, p, t, total, paginas);
    }

    UsuarioAdminDto cambiarRol(UUID actor, UUID id, Rol rol) {
        return tx.execute(s -> {
            exigirAdmin(actor);
            int adminsActivos = usuarios.adminsActivosBloqueados();
            Usuario u = usuarios.porIdParaActualizar(id).orElseThrow(AdminServicio::noExiste);
            if (u.rol() == rol) return fila(u.id());
            if (u.rol() == Rol.ADMIN) {
                if (u.id().equals(actor)) {
                    throw conflicto("No puedes quitarte tu propio rol de administración: pídeselo a otro ADMIN.");
                }
                if (u.activo() && adminsActivos <= 1) throw conflicto("Tiene que quedar al menos un ADMIN activo.");
            }
            usuarios.cambiarRol(id, rol);
            int cerradas = sesiones.revocarDeUsuario(id, reloj.instant());
            log.info("ADMIN {} cambió el rol de la cuenta {} a {} ({} sesiones cerradas)", actor, id, rol, cerradas);
            return fila(id);
        });
    }

    UsuarioAdminDto cambiarEstado(UUID actor, UUID id, boolean activo) {
        return tx.execute(s -> {
            exigirAdmin(actor);
            int adminsActivos = usuarios.adminsActivosBloqueados();
            Usuario u = usuarios.porIdParaActualizar(id).orElseThrow(AdminServicio::noExiste);
            if (u.activo() == activo) return fila(u.id());
            if (!activo) {
                if (u.id().equals(actor)) throw conflicto("No puedes desactivar tu propia cuenta.");
                if (u.rol() == Rol.ADMIN && adminsActivos <= 1) throw conflicto("Tiene que quedar al menos un ADMIN activo.");
            }
            usuarios.cambiarActivo(id, activo);
            int cerradas = activo ? 0 : sesiones.revocarDeUsuario(id, reloj.instant());
            log.info("ADMIN {} {} la cuenta {} ({} sesiones cerradas)", actor, activo ? "activó" : "desactivó", id, cerradas);
            return fila(id);
        });
    }

    /** Quien llama sigue siendo ADMIN y está activo (si no, 403 aunque su token diga ADMIN). */
    void exigirAdmin(UUID actor) {
        boolean ok = usuarios.porId(actor).map(u -> u.activo() && u.rol() == Rol.ADMIN).orElse(false);
        if (!ok) throw new ErrorApi(HttpStatus.FORBIDDEN, "Sin permiso", "Tu cuenta no tiene permiso para esto.");
    }

    private UsuarioAdminDto fila(UUID id) {
        return usuarios.paraAdmin(id).orElseThrow(AdminServicio::noExiste);
    }

    private static Rol leerRol(String rol) {
        if (rol == null || rol.isBlank()) return null;
        try {
            return Rol.valueOf(rol.strip());
        } catch (IllegalArgumentException e) {
            throw invalido("El rol debe ser ESTUDIANTE, PROFESOR o ADMIN.");
        }
    }

    /** "activa" o "desactivada"; vacío, sin filtro. */
    private static Boolean leerEstado(String estado) {
        if (estado == null || estado.isBlank()) return null;
        return switch (estado.strip()) {
            case "activa" -> Boolean.TRUE;
            case "desactivada" -> Boolean.FALSE;
            default -> throw invalido("El estado debe ser activa o desactivada.");
        };
    }

    private static ErrorApi noExiste() {
        return new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", "No existe esa cuenta.");
    }

    private static ErrorApi conflicto(String detalle) {
        return new ErrorApi(HttpStatus.CONFLICT, "No permitido", detalle);
    }

    private static ErrorApi invalido(String detalle) {
        return new ErrorApi(HttpStatus.BAD_REQUEST, "Petición no válida", detalle);
    }
}
