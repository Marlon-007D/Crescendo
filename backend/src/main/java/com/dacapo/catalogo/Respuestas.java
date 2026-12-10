package com.dacapo.catalogo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Lo que devuelve la API, con la misma forma que frontend/src/app/datos/modelos.ts
 * y que el JSON de prueba (frontend/public/datos/catalogo.json).
 */
public final class Respuestas {

    private Respuestas() {}

    /** GET /api/catalogo. "_aviso" desaparece si la propiedad dacapo.aviso queda vacía. */
    public record Catalogo(
            @JsonProperty("_aviso") @JsonInclude(JsonInclude.Include.NON_EMPTY) String aviso,
            List<InstrumentoConCursos> instrumentos) {}

    /** GET /api/instrumentos/{slug} y cada elemento de /api/catalogo. */
    public record InstrumentoConCursos(String slug, String nombre, String resumen, List<CursoDto> cursos) {}

    /** El instrumento sin sus cursos (dentro de una clase en contexto). */
    public record InstrumentoDto(String slug, String nombre, String resumen) {}

    public record CursoDto(String id, String titulo, String nivel, String descripcion, List<ClaseDto> clases) {}

    public record ClaseDto(String id, String titulo, int duracionMin, String nivel, Video video, List<MaterialDto> material) {}

    public record Video(String proveedor, String id) {}

    public record MaterialDto(String titulo, String tipo, String descripcion) {}

    public record ClaseVecina(String id, String titulo) {}

    /** GET /api/clases/{id}: la clase con todo lo necesario para pintarla y pasar a la siguiente. */
    public record ClaseEnContexto(
            ClaseDto clase,
            int numero,
            CursoDto curso,
            InstrumentoDto instrumento,
            ClaseVecina anterior,
            ClaseVecina siguiente,
            boolean siguienteEsOtroCurso) {}
}
