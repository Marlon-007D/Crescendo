package com.dacapo.catalogo;

import com.dacapo.DacapoPropiedades;
import com.dacapo.catalogo.Respuestas.Catalogo;
import com.dacapo.catalogo.Respuestas.ClaseDto;
import com.dacapo.catalogo.Respuestas.ClaseEnContexto;
import com.dacapo.catalogo.Respuestas.ClaseVecina;
import com.dacapo.catalogo.Respuestas.CursoDto;
import com.dacapo.catalogo.Respuestas.InstrumentoConCursos;
import com.dacapo.catalogo.Respuestas.InstrumentoDto;
import com.dacapo.catalogo.Respuestas.MaterialDto;
import com.dacapo.catalogo.Respuestas.Video;
import com.dacapo.web.NoEncontrado;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Lee el catálogo y lo convierte en las respuestas de la API (sin entidades fuera de aquí). */
@Service
@Transactional(readOnly = true)
public class CatalogoServicio {

    private final InstrumentoRepositorio instrumentos;
    private final ClaseRepositorio clases;
    private final DacapoPropiedades propiedades;

    CatalogoServicio(InstrumentoRepositorio instrumentos, ClaseRepositorio clases, DacapoPropiedades propiedades) {
        this.instrumentos = instrumentos;
        this.clases = clases;
        this.propiedades = propiedades;
    }

    public Catalogo catalogo() {
        var lista = instrumentos.findAllByOrderByOrdenAsc().stream().map(CatalogoServicio::conCursos).toList();
        return new Catalogo(propiedades.aviso(), lista);
    }

    public InstrumentoConCursos instrumento(String slug) {
        return instrumentos.findBySlug(slug)
                .map(CatalogoServicio::conCursos)
                .orElseThrow(() -> new NoEncontrado("No existe el instrumento «%s».".formatted(slug)));
    }

    /**
     * La misma cuenta que hacía el frontend con el JSON: todas las clases del instrumento en orden,
     * curso tras curso, para saber el número dentro del curso, la anterior y la siguiente.
     */
    public ClaseEnContexto clase(String id) {
        Clase clase = clases.findById(id)
                .orElseThrow(() -> new NoEncontrado("No existe la clase «%s».".formatted(id)));
        Curso curso = clase.getCurso();
        Instrumento instrumento = curso.getInstrumento();

        List<Clase> todas = instrumento.getCursos().stream().flatMap(c -> c.getClases().stream()).toList();
        int pos = indice(todas, id);
        Clase anterior = pos > 0 ? todas.get(pos - 1) : null;
        Clase siguiente = pos < todas.size() - 1 ? todas.get(pos + 1) : null;

        return new ClaseEnContexto(
                claseDto(clase),
                indice(curso.getClases(), id) + 1,
                cursoDto(curso),
                new InstrumentoDto(instrumento.getSlug(), instrumento.getNombre(), instrumento.getResumen()),
                vecina(anterior),
                vecina(siguiente),
                siguiente != null && !siguiente.getCurso().getId().equals(curso.getId()));
    }

    private static int indice(List<Clase> lista, String id) {
        for (int i = 0; i < lista.size(); i++) {
            if (lista.get(i).getId().equals(id)) return i;
        }
        throw new IllegalStateException("La clase " + id + " no está en su propio curso");
    }

    private static ClaseVecina vecina(Clase c) {
        return c == null ? null : new ClaseVecina(c.getId(), c.getTitulo());
    }

    private static InstrumentoConCursos conCursos(Instrumento i) {
        return new InstrumentoConCursos(i.getSlug(), i.getNombre(), i.getResumen(),
                i.getCursos().stream().map(CatalogoServicio::cursoDto).toList());
    }

    private static CursoDto cursoDto(Curso c) {
        return new CursoDto(c.getId(), c.getTitulo(), c.getNivel(), c.getDescripcion(),
                c.getClases().stream().map(CatalogoServicio::claseDto).toList());
    }

    private static ClaseDto claseDto(Clase c) {
        return new ClaseDto(c.getId(), c.getTitulo(), c.getDuracionMin(), c.getNivel(),
                new Video(c.getVideoProveedor(), c.getVideoId()),
                c.getMaterial().stream().map(m -> new MaterialDto(m.getTitulo(), m.getTipo(), m.getDescripcion())).toList());
    }
}
