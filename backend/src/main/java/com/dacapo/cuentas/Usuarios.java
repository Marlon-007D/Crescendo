package com.dacapo.cuentas;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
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

    boolean hayAdmin() {
        return db.sql("SELECT EXISTS (SELECT 1 FROM usuario WHERE rol = 'ADMIN')").query(Boolean.class).single();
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
