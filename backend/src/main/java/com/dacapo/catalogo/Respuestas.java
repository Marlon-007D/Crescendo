package com.dacapo.catalogo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Lo que devuelve la API pública del catálogo, con la forma de frontend/src/app/datos/modelos.ts.
 * Los listados (catálogo, instrumento y temario de una clase) llevan solo título, duración y nivel de cada
 * clase: el video y el material salen únicamente en GET /api/clases/{id}, que es donde se decide el acceso.
 * Los campos opcionales se omiten cuando no hay valor (los cursos de V2 salen igual que antes).
 */
public final class Respuestas {

    private Respuestas() {}

    /** GET /api/catalogo. "_aviso" desaparece si la propiedad dacapo.aviso queda vacía. */
    public record Catalogo(
            @JsonProperty("_aviso") @JsonInclude(JsonInclude.Include.NON_EMPTY) String aviso,
            List<InstrumentoConCursos> instrumentos) {}

    /** GET /api/instrumentos/{slug} y cada elemento de /api/catalogo (solo cursos publicados). */
    public record InstrumentoConCursos(String slug, String nombre, String resumen, List<CursoDto> cursos) {}

    /** El instrumento sin sus cursos (dentro de una clase en contexto). */
    public record InstrumentoDto(String slug, String nombre, String resumen) {}

    public record CursoDto(String id, String titulo, String nivel, String descripcion, List<ClaseResumen> clases) {}

    /** Una clase dentro de un listado: sin video ni material. */
    public record ClaseResumen(
            String id,
            String titulo,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer duracionMin,
            String nivel) {}

    /** La clase completa (solo en GET /api/clases/{id}). Sin video, "video" no sale. */
    public record ClaseDto(
            String id,
            String titulo,
            @JsonInclude(JsonInclude.Include.NON_NULL) String descripcion,
            @JsonInclude(JsonInclude.Include.NON_NULL) String objetivos,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer duracionMin,
            String nivel,
            @JsonInclude(JsonInclude.Include.NON_NULL) Video video,
            List<MaterialDto> material) {}

    public record Video(String proveedor, String id) {}

    /** Los de V2 tienen tipo y descripción; los nuevos, título y enlace https, o título y archivo. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record MaterialDto(String titulo, String tipo, String descripcion, String url, ArchivoDto archivo) {}

    /** Un archivo subido: la ruta de la API que lo descarga (con la sesión), su nombre, tipo y bytes. */
    public record ArchivoDto(String url, String nombre, String tipo, long tamano) {}

    public record ClaseVecina(String id, String titulo) {}

    /**
     * GET /api/clases/{id}: la clase con todo lo necesario para pintarla y pasar a la siguiente.
     * "borrador" solo aparece (true) en la vista previa de un curso sin publicar; "vistas" (las clases
     * de este curso que la cuenta ya marcó) solo con sesión.
     */
    public record ClaseEnContexto(
            ClaseDto clase,
            int numero,
            CursoDto curso,
            InstrumentoDto instrumento,
            ClaseVecina anterior,
            ClaseVecina siguiente,
            boolean siguienteEsOtroCurso,
            @JsonInclude(JsonInclude.Include.NON_NULL) Boolean borrador,
            @JsonInclude(JsonInclude.Include.NON_NULL) List<String> vistas) {}

    // --- plan de estudio (GET /api/cursos/{id}/plan) ---------------------------------------------

    /**
     * El plan de un curso: unidades y títulos de sus clases (públicos, como en el catálogo). Solo con sesión
     * llegan "progreso" y "vista" de cada clase; solo con acceso al curso, "reunion". "borrador" solo en la
     * vista previa de su profesor o de un ADMIN.
     */
    public record PlanCurso(
            PlanCursoDatos curso,
            InstrumentoDto instrumento,
            @JsonInclude(JsonInclude.Include.NON_NULL) Boolean borrador,
            int totalClases,
            List<PlanUnidad> unidades,
            @JsonInclude(JsonInclude.Include.NON_NULL) Progreso progreso,
            @JsonInclude(JsonInclude.Include.NON_NULL) ReunionPlan reunion,
            /** true si el curso tiene reunión semanal y quien pide (con sesión) no la ve por no estar suscrito. */
            @JsonInclude(JsonInclude.Include.NON_NULL) Boolean reunionSoloSuscriptores) {}

    public record PlanCursoDatos(String id, String titulo, String nivel, String descripcion) {}

    public record PlanUnidad(
            String id,
            int numero,
            String titulo,
            @JsonInclude(JsonInclude.Include.NON_NULL) String descripcion,
            List<PlanClase> clases,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer vistas,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer porcentaje) {}

    /** "libre": la primera clase del curso, que se ve sin cuenta. */
    public record PlanClase(
            String id,
            String titulo,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer duracionMin,
            boolean libre,
            @JsonInclude(JsonInclude.Include.NON_NULL) Boolean vista,
            /** Con sesión: true si esta cuenta no puede abrirla (hace falta suscripción). Sin sesión no sale: "libre" ya lo dice. */
            @JsonInclude(JsonInclude.Include.NON_NULL) Boolean bloqueada) {}

    /** "continuar": la primera clase que aún no ha visto (null si las vio todas). */
    public record Progreso(int vistas, int porcentaje, boolean completado, ClaseVecina continuar) {}

    /** zona: identificador IANA, para que el navegador pueda mostrar la hora también en la del estudiante. */
    public record ReunionPlan(String url, String horario, String zona) {}
}
