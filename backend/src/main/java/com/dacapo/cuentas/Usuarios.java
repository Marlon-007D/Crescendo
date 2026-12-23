package com.dacapo.cuentas;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import com.dacapo.cuentas.Cuentas.UsuarioAdminDto;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tabla usuario (SQL directo con JdbcClient: son pocas consultas y así se ven enteras). */
@Repository
class Usuarios {

    private static final String COLUMNAS = "id, correo, clave_hash, nombre, rol, activo, creado_en";
    private final JdbcClient db;

    Usuarios(JdbcClient db) {
        this.db = db;
    }

    Optional<Usuario> porCorreo(String correo) {
        return db.sql("SELECT " + COLUMNAS + " FROM usuario WHERE correo = ?").param(correo)
                .query(Usuarios::fila).optional();
    }

    Optional<Usuario> porId(UUID id) {
        return db.sql("SELECT " + COLUMNAS + " FROM usuario WHERE id = ?").param(id).query(Usuarios::fila).optional();
    }

    /** Bloquea la fila hasta el final de la transacción (cambios de rol y de estado). */
    Optional<Usuario> porIdParaActualizar(UUID id) {
        return db.sql("SELECT " + COLUMNAS + " FROM usuario WHERE id = ? FOR UPDATE").param(id)
                .query(Usuarios::fila).optional();
    }

    /**
     * Bloquea a los ADMIN activos: dos cambios a la vez no pueden dejar el sistema sin ninguno (el segundo
     * espera al primero y vuelve a contar).
     */
    int adminsActivosBloqueados() {
        return db.sql("SELECT id FROM usuario WHERE rol = 'ADMIN' AND activo ORDER BY id FOR UPDATE").query(UUID.class).list().size();
    }

    void cambiarRol(UUID id, Rol rol) {
        db.sql("UPDATE usuario SET rol = ? WHERE id = ?").params(rol.name(), id).update();
    }

    void cambiarActivo(UUID id, boolean activo) {
        db.sql("UPDATE usuario SET activo = ? WHERE id = ?").params(activo, id).update();
    }

    void cambiarClave(UUID id, String claveHash) {
        db.sql("UPDATE usuario SET clave_hash = ? WHERE id = ?").params(claveHash, id).update();
    }

    /**
     * Búsqueda del panel: texto en nombre o correo (sin distinguir mayúsculas), rol y estado opcionales.
     * Orden estable: altas más recientes antes y, a igual fecha, por id (índice usuario_creado_id_idx).
     */
    List<UsuarioAdminDto> buscar(String texto, Rol rol, Boolean activo, int limite, int desde) {
        var f = filtro(texto, rol, activo);
        f.params.add(limite);
        f.params.add(desde);
        return db.sql(SELECT_ADMIN + f.where + " ORDER BY u.creado_en DESC, u.id LIMIT ? OFFSET ?")
                .params(f.params).query(Usuarios::filaAdmin).list();
    }

    Optional<UsuarioAdminDto> paraAdmin(UUID id) {
        return db.sql(SELECT_ADMIN + " WHERE u.id = ?").param(id).query(Usuarios::filaAdmin).optional();
    }

    private static final String SELECT_ADMIN = "SELECT u.id, u.correo, u.nombre, u.rol, u.activo, "
            + "u.clave_hash IS NOT NULL AS tiene_clave, "
            + "EXISTS (SELECT 1 FROM identidad_externa i WHERE i.usuario_id = u.id) AS con_google, u.creado_en "
            + "FROM usuario u";

    private static UsuarioAdminDto filaAdmin(ResultSet rs, int n) throws SQLException {
        return new UsuarioAdminDto(rs.getObject("id", UUID.class), rs.getString("correo"), rs.getString("nombre"),
                Rol.valueOf(rs.getString("rol")), rs.getBoolean("activo"), rs.getBoolean("tiene_clave"),
                rs.getBoolean("con_google"), Fechas.leer(rs, "creado_en"));
    }

    long contar(String texto, Rol rol, Boolean activo) {
        var f = filtro(texto, rol, activo);
        return db.sql("SELECT count(*) FROM usuario u" + f.where).params(f.params).query(Long.class).single();
    }

    private record Filtro(String where, List<Object> params) {}

    private static Filtro filtro(String texto, Rol rol, Boolean activo) {
        var condiciones = new ArrayList<String>();
        var params = new ArrayList<Object>();
        if (texto != null && !texto.isBlank()) {
            // % y _ escritos por quien busca son literales
            String patron = "%" + texto.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            condiciones.add("(u.nombre ILIKE ? ESCAPE '\\' OR u.correo ILIKE ? ESCAPE '\\')");
            params.add(patron);
            params.add(patron);
        }
        if (rol != null) {
            condiciones.add("u.rol = ?");
            params.add(rol.name());
        }
        if (activo != null) {
            condiciones.add("u.activo = ?");
            params.add(activo);
        }
        return new Filtro(condiciones.isEmpty() ? "" : " WHERE " + String.join(" AND ", condiciones), params);
    }

    /** El de demostración no cuenta: si no, impediría crear el primero de verdad (AdminInicial). */
    boolean hayAdmin() {
        return db.sql("SELECT EXISTS (SELECT 1 FROM usuario WHERE rol = 'ADMIN' AND NOT demo)").query(Boolean.class).single();
    }

    /** Lanza DuplicateKeyException si el correo ya existe. */
    Usuario crear(String correo, String claveHash, String nombre, Rol rol, Instant ahora) {
        return db.sql("INSERT INTO usuario (correo, clave_hash, nombre, rol, creado_en) VALUES (?, ?, ?, ?, ?) RETURNING "
                        + COLUMNAS)
                .params(correo, claveHash, nombre, rol.name(), Fechas.sql(ahora))
                .query(Usuarios::fila).single();
    }

    private static Usuario fila(ResultSet rs, int n) throws SQLException {
        return new Usuario(rs.getObject("id", UUID.class), rs.getString("correo"), rs.getString("clave_hash"),
                rs.getString("nombre"), Rol.valueOf(rs.getString("rol")), rs.getBoolean("activo"),
                Fechas.leer(rs, "creado_en"));
    }
}
