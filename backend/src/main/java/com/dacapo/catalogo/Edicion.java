package com.dacapo.catalogo;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Peticiones y respuestas del área de profesor, del progreso del estudiante y del panel del admin. */
final class Edicion {

    private Edicion() {}

    // --- peticiones (se validan en el servicio, con Validacion) ------------------------------------

    /** Alta y edición de un curso (la edición reemplaza todos los campos: se envían todos). */
    record CursoPeticion(String instrumento, String nivel, String titulo, String descripcion, String acceso) {}

    record EstadoPeticion(String estado) {}

    /** Alta y edición de una clase. acceso vacío o null: el del curso. videoUrl vacío o null: sin video. */
    record ClasePeticion(String titulo, String descripcion, String objetivos, String videoUrl, Integer duracionMin,
            String acceso) {}

    /**
     * El orden nuevo de las clases, sin cambiarlas de unidad: todas las del curso, cada una una vez (dentro de
     * cada unidad quedan en el orden en que aparecen aquí).
     */
    record OrdenPeticion(List<String> clases) {}

    /** Alta y edición de una unidad. */
    record UnidadPeticion(String titulo, String descripcion) {}

    /** El plan entero en su orden nuevo: todas las unidades y, en cada una, sus clases (pueden cambiar de unidad). */
    record PlanPeticion(List<UnidadOrden> unidades) {}

    record UnidadOrden(String id, List<String> clases) {}

    /** Reunión semanal: enlace (Meet o Zoom), día y hora en texto libre y zona horaria IANA. */
    record ReunionPeticion(String url, String horario, String zona) {}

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
            /** posición dentro de su unidad */
            int orden,
            UUID unidadId,
            String titulo,
            String descripcion,
            String objetivos,
            /** null si la clase no tiene video */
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
            /** todas las clases, en el orden del plan (unidad tras unidad) */
            List<ClaseEdicion> clases,
            List<UnidadEdicion> unidades,
            /** null si no tiene */
            ReunionDto reunion,
            /** espacio de archivos del dueño del curso; null en los cursos sin dueño */
            Espacio espacio) {}

    /** Una unidad del editor, con los ids de sus clases en orden (los datos de cada una, en "clases"). */
    record UnidadEdicion(UUID id, int orden, String titulo, String descripcion, List<String> clases) {}

    record ReunionDto(String url, String horario, String zona) {}

    /** Bytes usados por los archivos de los cursos del dueño y su cuota. */
    record Espacio(long usado, long cuota) {}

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

    /** Dónde se quedó en el video de una clase (0 = desde el principio). */
    record PosicionVideo(int segundos) {}

    record GuardarPosicion(
            @jakarta.validation.constraints.NotNull(message = "Indica los segundos.")
            @jakarta.validation.constraints.Min(value = 0, message = "Los segundos no pueden ser negativos.")
            @jakarta.validation.constraints.Max(value = 86400, message = "Como máximo 24 horas.")
            Integer segundos) {}

    /** Una clase vista en el historial. */
    record EntradaHistorial(String claseId, String claseTitulo, String cursoId, String cursoTitulo,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant cuando) {}

    /**
     * /api/mi-progreso: racha de días seguidos con al menos una clase vista (hasta hoy o ayer, en la zona del
     * navegador), días con actividad en los últimos 30, total de clases vistas y las 30 más recientes.
     */
    record MiProgreso(int rachaDias, int mejorRacha, int diasActivos30, int totalVistas, List<EntradaHistorial> historial) {}
}
