package com.dacapo.catalogo;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Instrumentos, cursos, unidades, clases y materiales (SQL directo con JdbcClient, igual que en cuentas).
 * Lee y escribe; quién puede hacer qué lo deciden los servicios.
 */
@Repository
class Contenido {

    record FilaInstrumento(String slug, String nombre, String resumen) {}

    record FilaCurso(String id, String instrumento, String instrumentoNombre, String titulo, String nivel,
            String descripcion, int orden, String estado, UUID profesorId, String profesorNombre, String acceso,
            Instant creadoEn, Instant actualizadoEn, Reunion reunion) {

        boolean publicado() {
            return "PUBLICADO".equals(estado);
        }
    }

    /** Reunión semanal de seguimiento del curso: enlace (Meet o Zoom), día y hora en texto y zona IANA. */
    record Reunion(String url, String horario, String zona) {}

    record FilaUnidad(UUID id, String cursoId, String titulo, String descripcion, int orden) {}

    /** orden: la posición dentro de su unidad. El video (proveedor e id) es opcional: los dos o ninguno. */
    record FilaClase(String id, String cursoId, UUID unidadId, String titulo, String descripcion, String objetivos,
            Integer duracionMin, String videoProveedor, String videoId, int orden, String acceso, String nivelPropio) {

        /** El suyo si lo tiene (clases de V2); si no, el del curso. */
        String nivel(FilaCurso curso) {
            return nivelPropio != null ? nivelPropio : curso.nivel();
        }
    }

    record FilaMaterial(UUID id, String claseId, int orden, String titulo, String tipo, String descripcion, String url,
            Archivo archivo) {}

    /** Archivo subido de un material: nombre en disco, tipo MIME, tamaño en bytes y nombre original. */
    record Archivo(String ruta, String tipo, long tamano, String nombre) {}

    /** Un alumno de un curso según lo que ha marcado como visto. */
    record FilaAlumno(UUID id, String nombre, int vistas, Instant ultimaVista) {}

    private final JdbcClient db;

    Contenido(JdbcClient db) {
        this.db = db;
    }

    // --- instrumentos -----------------------------------------------------------------------------

    List<FilaInstrumento> instrumentos() {
        return db.sql("SELECT slug, nombre, resumen FROM instrumento ORDER BY orden")
                .query((rs, n) -> new FilaInstrumento(rs.getString(1), rs.getString(2), rs.getString(3))).list();
    }

    Optional<FilaInstrumento> instrumento(String slug) {
        return db.sql("SELECT slug, nombre, resumen FROM instrumento WHERE slug = ?").param(slug)
                .query((rs, n) -> new FilaInstrumento(rs.getString(1), rs.getString(2), rs.getString(3))).optional();
    }

    /** Bloquea el instrumento: dos altas a la vez no calculan el mismo orden. */
    boolean bloquearInstrumento(String slug) {
        return db.sql("SELECT slug FROM instrumento WHERE slug = ? FOR UPDATE").param(slug).query(String.class).optional()
                .isPresent();
    }

    boolean existeClase(String id) {
        return db.sql("SELECT EXISTS (SELECT 1 FROM clase WHERE id = ?)").param(id).query(Boolean.class).single();
    }

    // --- cursos -----------------------------------------------------------------------------------

    private static final String SELECT_CURSO = """
            SELECT c.id, c.instrumento_slug, i.nombre AS instrumento_nombre, c.titulo, c.nivel, c.descripcion, c.orden,
                   c.estado, c.profesor_id, u.nombre AS profesor_nombre, c.acceso, c.creado_en, c.actualizado_en,
                   c.reunion_url, c.reunion_horario, c.reunion_zona
            FROM curso c
            JOIN instrumento i ON i.slug = c.instrumento_slug
            LEFT JOIN usuario u ON u.id = c.profesor_id
            """;

    /** Publicados, en el orden del catálogo (instrumento y curso); de un instrumento o de todos. */
    List<FilaCurso> publicados(String instrumento) {
        if (instrumento == null) {
            return db.sql(SELECT_CURSO + " WHERE c.estado = 'PUBLICADO' ORDER BY i.orden, c.orden")
                    .query(Contenido::curso).list();
        }
        return db.sql(SELECT_CURSO + " WHERE c.estado = 'PUBLICADO' AND c.instrumento_slug = ? ORDER BY c.orden")
                .param(instrumento).query(Contenido::curso).list();
    }

    Optional<FilaCurso> curso(String id) {
        return db.sql(SELECT_CURSO + " WHERE c.id = ?").param(id).query(Contenido::curso).optional();
    }

    /** Bloquea el curso hasta el final de la transacción (ediciones de él y de sus clases). */
    Optional<FilaCurso> cursoParaActualizar(String id) {
        return db.sql(SELECT_CURSO + " WHERE c.id = ? FOR UPDATE OF c").param(id).query(Contenido::curso).optional();
    }

    List<FilaCurso> cursosDe(UUID profesor) {
        return db.sql(SELECT_CURSO + " WHERE c.profesor_id = ? ORDER BY c.actualizado_en DESC, c.id")
                .param(profesor).query(Contenido::curso).list();
    }

    void insertarCurso(String id, String instrumento, String titulo, String nivel, String descripcion, String acceso,
            UUID profesor, Instant ahora) {
        db.sql("""
                INSERT INTO curso (id, instrumento_slug, titulo, nivel, descripcion, orden, estado, profesor_id, acceso,
                                   creado_en, actualizado_en)
                VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(orden), 0) + 1 FROM curso WHERE instrumento_slug = ?),
                        'BORRADOR', ?, ?, ?, ?)
                """).params(id, instrumento, titulo, nivel, descripcion, instrumento, profesor, acceso, sql(ahora), sql(ahora))
                .update();
    }

    /** Si cambia de instrumento, pasa al final de los cursos del nuevo. */
    void actualizarCurso(String id, String instrumento, String titulo, String nivel, String descripcion, String acceso,
            Instant ahora) {
        db.sql("""
                UPDATE curso SET
                    orden = CASE WHEN instrumento_slug = :instrumento THEN orden
                                 ELSE (SELECT COALESCE(MAX(orden), 0) + 1 FROM curso WHERE instrumento_slug = :instrumento) END,
                    instrumento_slug = :instrumento, titulo = :titulo, nivel = :nivel, descripcion = :descripcion,
                    acceso = :acceso, actualizado_en = :ahora
                WHERE id = :id
                """).param("id", id).param("instrumento", instrumento).param("titulo", titulo).param("nivel", nivel)
                .param("descripcion", descripcion).param("acceso", acceso).param("ahora", sql(ahora)).update();
    }

    /** null quita la reunión. */
    void cambiarReunion(String id, Reunion r, Instant ahora) {
        db.sql("UPDATE curso SET reunion_url = ?, reunion_horario = ?, reunion_zona = ?, actualizado_en = ? WHERE id = ?")
                .params(r == null ? null : r.url(), r == null ? null : r.horario(), r == null ? null : r.zona(), sql(ahora), id)
                .update();
    }

    void cambiarEstado(String id, String estado, Instant ahora) {
        db.sql("UPDATE curso SET estado = ?, actualizado_en = ? WHERE id = ?").params(estado, sql(ahora), id).update();
    }

    void tocar(String cursoId, Instant ahora) {
        db.sql("UPDATE curso SET actualizado_en = ? WHERE id = ?").params(sql(ahora), cursoId).update();
    }

    void borrarCurso(String id) {
        db.sql("DELETE FROM curso WHERE id = ?").param(id).update();
    }

    boolean existeCurso(String id) {
        return db.sql("SELECT EXISTS (SELECT 1 FROM curso WHERE id = ?)").param(id).query(Boolean.class).single();
    }

    // --- unidades ---------------------------------------------------------------------------------

    private static final String SELECT_UNIDAD = "SELECT id, curso_id, titulo, descripcion, orden FROM unidad";

    List<FilaUnidad> unidadesDe(String curso) {
        return db.sql(SELECT_UNIDAD + " WHERE curso_id = ? ORDER BY orden").param(curso).query(Contenido::unidad).list();
    }

    Optional<FilaUnidad> unidad(UUID id) {
        return db.sql(SELECT_UNIDAD + " WHERE id = ?").param(id).query(Contenido::unidad).optional();
    }

    UUID insertarUnidad(String curso, String titulo, String descripcion) {
        UUID id = UUID.randomUUID();
        db.sql("""
                INSERT INTO unidad (id, curso_id, titulo, descripcion, orden)
                VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(orden), 0) + 1 FROM unidad WHERE curso_id = ?))
                """).params(id, curso, titulo, descripcion, curso).update();
        return id;
    }

    void actualizarUnidad(UUID id, String titulo, String descripcion) {
        db.sql("UPDATE unidad SET titulo = ?, descripcion = ? WHERE id = ?").params(titulo, descripcion, id).update();
    }

    /** Borra la unidad; sus clases (con su material y el progreso en ellas) se van con ella. */
    void borrarUnidad(UUID id) {
        db.sql("DELETE FROM unidad WHERE id = ?").param(id).update();
    }

    int contarUnidades(String curso) {
        return db.sql("SELECT count(*) FROM unidad WHERE curso_id = ?").param(curso).query(Integer.class).single();
    }

    void colocarUnidad(UUID id, int orden) {
        db.sql("UPDATE unidad SET orden = ? WHERE id = ?").params(orden, id).update();
    }

    // --- clases -----------------------------------------------------------------------------------

    /** En el orden del plan: unidad tras unidad y, dentro de cada una, por su posición. */
    private static final String SELECT_CLASE = """
            SELECT k.id, k.curso_id, k.unidad_id, k.titulo, k.descripcion, k.objetivos, k.duracion_min, k.video_proveedor,
                   k.video_id, k.orden, k.acceso, k.nivel
            FROM clase k JOIN unidad u ON u.id = k.unidad_id
            """;

    /** Las clases de esos cursos, en el orden del plan dentro de cada uno. */
    List<FilaClase> clasesDe(Collection<String> cursos) {
        if (cursos.isEmpty()) return List.of();
        return db.sql(SELECT_CLASE + " WHERE k.curso_id IN (:cursos) ORDER BY k.curso_id, u.orden, k.orden")
                .param("cursos", cursos).query(Contenido::clase).list();
    }

    Optional<FilaClase> clase(String id) {
        return db.sql(SELECT_CLASE + " WHERE k.id = ?").param(id).query(Contenido::clase).optional();
    }

    /** Al final de su unidad. videoId null: sin video. */
    void insertarClase(String id, String curso, UUID unidad, String titulo, String descripcion, String objetivos,
            Integer duracion, String videoId, String acceso) {
        db.sql("""
                INSERT INTO clase (id, curso_id, unidad_id, titulo, descripcion, objetivos, duracion_min, video_proveedor,
                                   video_id, orden, acceso)
                VALUES (:id, :curso, :unidad, :titulo, :descripcion, :objetivos, :duracion, :proveedor, :video,
                        (SELECT COALESCE(MAX(orden), 0) + 1 FROM clase WHERE unidad_id = :unidad), :acceso)
                """).param("id", id).param("curso", curso).param("unidad", unidad).param("titulo", titulo)
                .param("descripcion", descripcion).param("objetivos", objetivos).param("duracion", duracion)
                .param("proveedor", videoId == null ? null : "youtube").param("video", videoId).param("acceso", acceso)
                .update();
    }

    void actualizarClase(String id, String titulo, String descripcion, String objetivos, Integer duracion, String videoId,
            String acceso) {
        db.sql("""
                UPDATE clase SET titulo = ?, descripcion = ?, objetivos = ?, duracion_min = ?, video_proveedor = ?,
                                 video_id = ?, acceso = ?
                WHERE id = ?
                """).params(titulo, descripcion, objetivos, duracion, videoId == null ? null : "youtube", videoId, acceso, id)
                .update();
    }

    void borrarClase(String id) {
        db.sql("DELETE FROM clase WHERE id = ?").param(id).update();
    }

    /**
     * Pone la clase en esa unidad y posición (la unicidad del orden se comprueba al confirmar). La clave ajena
     * (unidad_id, curso_id) impide llevarla a una unidad de otro curso.
     */
    void colocarClase(String id, UUID unidad, int orden) {
        db.sql("UPDATE clase SET unidad_id = ?, orden = ? WHERE id = ?").params(unidad, orden, id).update();
    }

    int contarClases(String curso) {
        return db.sql("SELECT count(*) FROM clase WHERE curso_id = ?").param(curso).query(Integer.class).single();
    }

    // --- materiales -------------------------------------------------------------------------------

    List<FilaMaterial> materialesDe(Collection<String> clases) {
        if (clases.isEmpty()) return List.of();
        return db.sql("""
                SELECT id, clase_id, orden, titulo, tipo, descripcion, url, archivo_ruta, archivo_tipo, archivo_tamano, archivo_nombre FROM material
                WHERE clase_id IN (:clases) ORDER BY clase_id, orden
                """).param("clases", clases).query(Contenido::material).list();
    }

    Optional<FilaMaterial> material(UUID id) {
        return db.sql("SELECT id, clase_id, orden, titulo, tipo, descripcion, url, archivo_ruta, archivo_tipo, archivo_tamano, archivo_nombre FROM material WHERE id = ?").param(id)
                .query(Contenido::material).optional();
    }

    int contarMateriales(String clase) {
        return db.sql("SELECT count(*) FROM material WHERE clase_id = ?").param(clase).query(Integer.class).single();
    }

    void insertarMaterial(UUID id, String clase, String titulo, String url) {
        db.sql("""
                INSERT INTO material (id, clase_id, orden, titulo, url)
                VALUES (?, ?, (SELECT COALESCE(MAX(orden), 0) + 1 FROM material WHERE clase_id = ?), ?, ?)
                """).params(id, clase, clase, titulo, url).update();
    }

    void insertarMaterialArchivo(UUID id, String clase, String titulo, Archivo a) {
        db.sql("""
                INSERT INTO material (id, clase_id, orden, titulo, archivo_ruta, archivo_tipo, archivo_tamano, archivo_nombre)
                VALUES (?, ?, (SELECT COALESCE(MAX(orden), 0) + 1 FROM material WHERE clase_id = ?), ?, ?, ?, ?, ?)
                """).params(id, clase, clase, titulo, a.ruta(), a.tipo(), a.tamano(), a.nombre()).update();
    }

    /** Los archivos de los materiales de un curso (para borrarlos del disco cuando se borra el curso o una clase). */
    List<String> archivosDeCurso(String curso) {
        return db.sql("""
                SELECT m.archivo_ruta FROM material m JOIN clase k ON k.id = m.clase_id
                WHERE k.curso_id = ? AND m.archivo_ruta IS NOT NULL
                """).param(curso).query(String.class).list();
    }

    List<String> archivosDeUnidad(UUID unidad) {
        return db.sql("""
                SELECT m.archivo_ruta FROM material m JOIN clase k ON k.id = m.clase_id
                WHERE k.unidad_id = ? AND m.archivo_ruta IS NOT NULL
                """).param(unidad).query(String.class).list();
    }

    List<String> archivosDeClase(String clase) {
        return db.sql("SELECT archivo_ruta FROM material WHERE clase_id = ? AND archivo_ruta IS NOT NULL").param(clase)
                .query(String.class).list();
    }

    // --- alumnos ----------------------------------------------------------------------------------

    /**
     * Quien ha marcado alguna clase del curso como vista, con cuántas y la última vez. No hay matrícula:
     * un alumno del curso es quien ha empezado a seguirlo. No cuentan el dueño del curso ni las cuentas desactivadas.
     */
    List<FilaAlumno> alumnosDe(String curso, UUID dueno) {
        return db.sql("""
                SELECT u.id, u.nombre, count(*) AS vistas, max(p.completado_en) AS ultima
                FROM progreso p JOIN clase k ON k.id = p.clase_id JOIN usuario u ON u.id = p.usuario_id
                WHERE k.curso_id = :curso AND u.activo AND (CAST(:dueno AS UUID) IS NULL OR u.id <> CAST(:dueno AS UUID))
                GROUP BY u.id, u.nombre
                ORDER BY ultima DESC, u.nombre
                """).param("curso", curso).param("dueno", dueno)
                .query((rs, n) -> new FilaAlumno(rs.getObject("id", UUID.class), rs.getString("nombre"), rs.getInt("vistas"),
                        leer(rs, "ultima"))).list();
    }

    void borrarMaterial(UUID id) {
        db.sql("DELETE FROM material WHERE id = ?").param(id).update();
    }

    // --- filas ------------------------------------------------------------------------------------

    private static FilaCurso curso(ResultSet rs, int n) throws SQLException {
        String reunion = rs.getString("reunion_url");
        return new FilaCurso(rs.getString("id"), rs.getString("instrumento_slug"), rs.getString("instrumento_nombre"),
                rs.getString("titulo"), rs.getString("nivel"), rs.getString("descripcion"), rs.getInt("orden"),
                rs.getString("estado"), rs.getObject("profesor_id", UUID.class), rs.getString("profesor_nombre"),
                rs.getString("acceso"), leer(rs, "creado_en"), leer(rs, "actualizado_en"),
                reunion == null ? null : new Reunion(reunion, rs.getString("reunion_horario"), rs.getString("reunion_zona")));
    }

    private static FilaUnidad unidad(ResultSet rs, int n) throws SQLException {
        return new FilaUnidad(rs.getObject("id", UUID.class), rs.getString("curso_id"), rs.getString("titulo"),
                rs.getString("descripcion"), rs.getInt("orden"));
    }

    private static FilaClase clase(ResultSet rs, int n) throws SQLException {
        int leida = rs.getInt("duracion_min");
        Integer duracion = rs.wasNull() ? null : leida; // wasNull habla de la última columna leída
        return new FilaClase(rs.getString("id"), rs.getString("curso_id"), rs.getObject("unidad_id", UUID.class),
                rs.getString("titulo"), rs.getString("descripcion"), rs.getString("objetivos"), duracion,
                rs.getString("video_proveedor"), rs.getString("video_id"), rs.getInt("orden"), rs.getString("acceso"),
                rs.getString("nivel"));
    }

    private static FilaMaterial material(ResultSet rs, int n) throws SQLException {
        String ruta = rs.getString("archivo_ruta");
        Archivo archivo = ruta == null ? null
                : new Archivo(ruta, rs.getString("archivo_tipo"), rs.getLong("archivo_tamano"), rs.getString("archivo_nombre"));
        return new FilaMaterial(rs.getObject("id", UUID.class), rs.getString("clase_id"), rs.getInt("orden"),
                rs.getString("titulo"), rs.getString("tipo"), rs.getString("descripcion"), rs.getString("url"), archivo);
    }

    static OffsetDateTime sql(Instant t) {
        return t == null ? null : OffsetDateTime.ofInstant(t, ZoneOffset.UTC);
    }

    static Instant leer(ResultSet rs, String columna) throws SQLException {
        OffsetDateTime t = rs.getObject(columna, OffsetDateTime.class);
        return t == null ? null : t.toInstant();
    }
}
