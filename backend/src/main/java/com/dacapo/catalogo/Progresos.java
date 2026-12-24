package com.dacapo.catalogo;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tabla progreso: qué clases completó cada cuenta y cuándo. */
@Repository
class Progresos {

    record Vista(String claseId, String cursoId, Instant cuando) {}

    private final JdbcClient db;

    Progresos(JdbcClient db) {
        this.db = db;
    }

    /** Marcar dos veces no cambia la fecha de la primera. */
    void marcar(UUID usuario, String clase, Instant ahora) {
        db.sql("INSERT INTO progreso (usuario_id, clase_id, completado_en) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
                .params(usuario, clase, Contenido.sql(ahora)).update();
    }

    void desmarcar(UUID usuario, String clase) {
        db.sql("DELETE FROM progreso WHERE usuario_id = ? AND clase_id = ?").params(usuario, clase).update();
    }

    /** Las clases vistas de esos cursos. */
    List<String> vistasEn(UUID usuario, Collection<String> cursos) {
        if (cursos.isEmpty()) return List.of();
        return db.sql("""
                SELECT p.clase_id FROM progreso p JOIN clase k ON k.id = p.clase_id
                WHERE p.usuario_id = :usuario AND k.curso_id IN (:cursos)
                """).param("usuario", usuario).param("cursos", cursos).query(String.class).list();
    }

    /** Todo lo que ha visto, lo más reciente primero (solo cursos publicados). */
    List<Vista> deUsuario(UUID usuario) {
        return db.sql("""
                SELECT p.clase_id, k.curso_id, p.completado_en
                FROM progreso p JOIN clase k ON k.id = p.clase_id JOIN curso c ON c.id = k.curso_id
                WHERE p.usuario_id = ? AND c.estado = 'PUBLICADO'
                ORDER BY p.completado_en DESC, p.clase_id
                """).param(usuario)
                .query((rs, n) -> new Vista(rs.getString(1), rs.getString(2), Contenido.leer(rs, "completado_en"))).list();
    }

    /** Lo visto con su clase y curso, lo más reciente primero (solo cursos publicados). */
    record Entrada(String claseId, String claseTitulo, String cursoId, String cursoTitulo, Instant cuando) {}

    List<Entrada> historial(UUID usuario, int limite) {
        return db.sql("""
                SELECT p.clase_id, k.titulo, c.id, c.titulo, p.completado_en
                FROM progreso p JOIN clase k ON k.id = p.clase_id JOIN curso c ON c.id = k.curso_id
                WHERE p.usuario_id = ? AND c.estado = 'PUBLICADO'
                ORDER BY p.completado_en DESC, p.clase_id
                LIMIT ?
                """).params(usuario, limite)
                .query((rs, n) -> new Entrada(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        Contenido.leer(rs, "completado_en"))).list();
    }

    /** Todas las fechas en que marcó algo, en cursos publicados (para la racha y los días activos). */
    List<Instant> fechas(UUID usuario) {
        return db.sql("""
                SELECT p.completado_en FROM progreso p JOIN clase k ON k.id = p.clase_id JOIN curso c ON c.id = k.curso_id
                WHERE p.usuario_id = ? AND c.estado = 'PUBLICADO'
                """).param(usuario).query((rs, n) -> Contenido.leer(rs, "completado_en")).list();
    }

    void guardarPosicion(UUID usuario, String clase, int segundos, Instant ahora) {
        db.sql("""
                INSERT INTO posicion_video (usuario_id, clase_id, segundos, actualizado_en) VALUES (?, ?, ?, ?)
                ON CONFLICT (usuario_id, clase_id) DO UPDATE SET segundos = EXCLUDED.segundos, actualizado_en = EXCLUDED.actualizado_en
                """).params(usuario, clase, segundos, Contenido.sql(ahora)).update();
    }

    int posicion(UUID usuario, String clase) {
        return db.sql("SELECT segundos FROM posicion_video WHERE usuario_id = ? AND clase_id = ?").params(usuario, clase)
                .query(Integer.class).optional().orElse(0);
    }
}
