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

    /** La clase completa (solo en GET /api/clases/{id}). */
    public record ClaseDto(
            String id,
            String titulo,
            @JsonInclude(JsonInclude.Include.NON_NULL) String descripcion,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer duracionMin,
            String nivel,
            Video video,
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
}
