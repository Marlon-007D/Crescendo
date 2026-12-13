package com.dacapo.catalogo;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Peticiones y respuestas del área de profesor, del progreso del estudiante y del panel del admin. */
final class Edicion {

    private Edicion() {}

    // --- peticiones (se validan en el servicio, con Validacion) ------------------------------------

    /** Alta y edición de un curso (la edición reemplaza todos los campos: se envían todos). */
    record CursoPeticion(String instrumento, String nivel, String titulo, String descripcion, String acceso) {}

    record EstadoPeticion(String estado) {}

    /** Alta y edición de una clase. acceso vacío o null: el del curso. */
    record ClasePeticion(String titulo, String descripcion, String videoUrl, Integer duracionMin, String acceso) {}

    /** El orden nuevo: todas las clases del curso, cada una una vez. */
    record OrdenPeticion(List<String> clases) {}

    record MaterialPeticion(String titulo, String url) {}

    // --- respuestas del área de profesor ----------------------------------------------------------

    record InstrumentoRef(String slug, String nombre) {}

    /** Una fila de "Mis cursos" (y de la pestaña Cursos del admin, con el nombre del profesor). */
    record CursoFila(
            String id,
            String titulo,
            InstrumentoRef instrumento,
            String nivel,
            String estado,
            String acceso,
            int clases,
            String profesor,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant actualizadoEn) {}

    record MaterialEdicion(UUID id, String titulo, String url, String tipo, String descripcion,
            Respuestas.ArchivoDto archivo) {}

    /** Lista de alumnos de un curso para su profesor: solo nombre y avance. */
    record Alumnos(String cursoId, String cursoTitulo, int totalClases, List<AlumnoFila> alumnos) {}

    record AlumnoFila(String nombre, int vistas, int porcentaje,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant ultimaVista) {}

    record ClaseEdicion(
            String id,
            int orden,
            String titulo,
            String descripcion,
            String videoUrl,
            String videoId,
            Integer duracionMin,
            /** el suyo; null si usa el del curso */
            String acceso,
            String accesoEfectivo,
            List<MaterialEdicion> materiales) {}

    /** El curso entero para el editor. */
    record CursoEdicion(
            String id,
            String titulo,
            String descripcion,
            InstrumentoRef instrumento,
            String nivel,
            String estado,
            String acceso,
            String profesor,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant creadoEn,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant actualizadoEn,
            List<ClaseEdicion> clases) {}

    // --- progreso del estudiante ------------------------------------------------------------------

    record ClaseRef(String id, String titulo) {}

    record UltimaVista(String id, String titulo, @JsonFormat(shape = JsonFormat.Shape.STRING) Instant vistaEn) {}

    record CursoIniciado(
            String id,
            String titulo,
            String nivel,
            InstrumentoRef instrumento,
            int totalClases,
            int vistas,
            int porcentaje,
            boolean completado,
            UltimaVista ultimaVista,
            /** la primera clase del curso que aún no ha visto; null si las vio todas */
            ClaseRef proxima) {}

    /** El botón "Continuar donde lo dejaste": la próxima clase del curso más reciente que no terminó. */
    record Continuar(String claseId, String titulo, String cursoId, String cursoTitulo, InstrumentoRef instrumento) {}

    record MiAprendizaje(Continuar continuar, List<CursoIniciado> cursos) {}

    /** Respuesta al marcar o desmarcar: cómo queda el curso. */
    record EstadoProgreso(String claseId, boolean vista, List<String> vistas, int totalClases, int porcentaje) {}

    // --- panel del admin --------------------------------------------------------------------------

    record UsuariosPorRol(long estudiantes, long profesores, long admins, long desactivadas) {}

    record Semana(LocalDate desde, long registros) {}

    record ResumenAdmin(
            UsuariosPorRol usuarios,
            long cursosPublicados,
            long cursosBorrador,
            long clases,
            long clasesVistas7Dias,
            long clasesVistas30Dias,
            /** las últimas 8 semanas (de lunes a domingo, UTC), de la más antigua a la actual */
            List<Semana> registrosPorSemana) {}
}
