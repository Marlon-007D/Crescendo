package com.dacapo.catalogo;

import com.dacapo.DacapoPropiedades;
import com.dacapo.catalogo.Contenido.FilaClase;
import com.dacapo.catalogo.Contenido.FilaCurso;
import com.dacapo.catalogo.Contenido.FilaInstrumento;
import com.dacapo.catalogo.Contenido.FilaMaterial;
import com.dacapo.catalogo.Contenido.FilaUnidad;
import com.dacapo.catalogo.Contenido.Reunion;
import com.dacapo.catalogo.Respuestas.ArchivoDto;
import com.dacapo.catalogo.Respuestas.Catalogo;
import com.dacapo.catalogo.Respuestas.ClaseDto;
import com.dacapo.catalogo.Respuestas.ClaseEnContexto;
import com.dacapo.catalogo.Respuestas.ClaseResumen;
import com.dacapo.catalogo.Respuestas.ClaseVecina;
import com.dacapo.catalogo.Respuestas.CursoDto;
import com.dacapo.catalogo.Respuestas.InstrumentoConCursos;
import com.dacapo.catalogo.Respuestas.InstrumentoDto;
import com.dacapo.catalogo.Respuestas.MaterialDto;
import com.dacapo.catalogo.Respuestas.PlanClase;
import com.dacapo.catalogo.Respuestas.PlanCurso;
import com.dacapo.catalogo.Respuestas.PlanCursoDatos;
import com.dacapo.catalogo.Respuestas.PlanUnidad;
import com.dacapo.catalogo.Respuestas.Progreso;
import com.dacapo.catalogo.Respuestas.ReunionPlan;
import com.dacapo.catalogo.Respuestas.Video;
import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.web.NoEncontrado;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * El catálogo público, leído de la base: solo cursos publicados. El contenido de cada clase (video y
 * material) sale solo en {@link #clase}, después de preguntar a {@link PermisoDeContenido}.
 */
@Service
@Transactional(readOnly = true)
public class CatalogoServicio {

    private final Contenido contenido;
    private final Progresos progresos;
    private final PermisoDeContenido permiso;
    private final DacapoPropiedades propiedades;

    CatalogoServicio(Contenido contenido, Progresos progresos, PermisoDeContenido permiso, DacapoPropiedades propiedades) {
        this.contenido = contenido;
        this.progresos = progresos;
        this.permiso = permiso;
        this.propiedades = propiedades;
    }

    public Catalogo catalogo() {
        Map<String, List<FilaCurso>> porInstrumento = contenido.publicados(null).stream()
                .collect(Collectors.groupingBy(FilaCurso::instrumento, LinkedHashMap::new, Collectors.toList()));
        Map<String, List<FilaClase>> clases = clasesPorCurso(porInstrumento.values().stream().flatMap(List::stream).toList());
        var lista = contenido.instrumentos().stream()
                .map(i -> conCursos(i, porInstrumento.getOrDefault(i.slug(), List.of()), clases))
                .toList();
        return new Catalogo(propiedades.aviso(), lista);
    }

    public InstrumentoConCursos instrumento(String slug) {
        FilaInstrumento i = contenido.instrumento(slug)
                .orElseThrow(() -> new NoEncontrado("No existe el instrumento «%s».".formatted(slug)));
        List<FilaCurso> cursos = contenido.publicados(slug);
        return conCursos(i, cursos, clasesPorCurso(cursos));
    }

    /**
     * La clase con su contexto: número dentro del curso, temario, y anterior y siguiente recorriendo los
     * cursos publicados del instrumento uno tras otro. En la vista previa de un borrador, solo su curso.
     */
    public ClaseEnContexto clase(String id, Optional<Actor> actor) {
        FilaClase clase = contenido.clase(id).orElseThrow(() -> new NoEncontrado("No existe la clase «%s».".formatted(id)));
        FilaCurso curso = contenido.curso(clase.cursoId()).orElseThrow();
        List<FilaClase> delCurso = contenido.clasesDe(List.of(curso.id()));
        permiso.exigirVerClase(curso, clase, delCurso.getFirst(), actor);

        List<FilaCurso> recorrido = curso.publicado() ? contenido.publicados(curso.instrumento()) : List.of(curso);
        Map<String, List<FilaClase>> clases = clasesPorCurso(recorrido);
        List<FilaClase> todas = recorrido.stream().flatMap(c -> clases.getOrDefault(c.id(), List.of()).stream()).toList();
        int pos = indice(todas, id);
        FilaClase anterior = pos > 0 ? todas.get(pos - 1) : null;
        FilaClase siguiente = pos < todas.size() - 1 ? todas.get(pos + 1) : null;

        FilaInstrumento instrumento = contenido.instrumento(curso.instrumento()).orElseThrow();
        List<MaterialDto> material = contenido.materialesDe(List.of(id)).stream().map(CatalogoServicio::materialDto).toList();
        List<String> vistas = actor.map(a -> progresos.vistasEn(a.id(), List.of(curso.id()))).orElse(null);

        return new ClaseEnContexto(
                new ClaseDto(clase.id(), clase.titulo(), clase.descripcion(), clase.objetivos(), clase.duracionMin(),
                        clase.nivel(curso), clase.videoId() == null ? null : new Video(clase.videoProveedor(), clase.videoId()),
                        material),
                indice(delCurso, id) + 1,
                cursoDto(curso, delCurso),
                new InstrumentoDto(instrumento.slug(), instrumento.nombre(), instrumento.resumen()),
                vecina(anterior),
                vecina(siguiente),
                siguiente != null && !siguiente.cursoId().equals(curso.id()),
                curso.publicado() ? null : Boolean.TRUE,
                vistas);
    }

    /**
     * El plan del curso por unidades. Los títulos salen para quien puede ver el curso (como en el catálogo);
     * el progreso, solo con sesión y en un curso publicado; la reunión, solo a quien la ve según
     * PermisoDeContenido (con sesión, "bloqueada" marca las clases que no puede abrir). Nada del
     * contenido de las clases (texto, objetivos, video, material) sale aquí.
     */
    public PlanCurso plan(String id, Optional<Actor> actor) {
        FilaCurso curso = contenido.curso(id).filter(c -> permiso.puedeVerCurso(c, actor))
                .orElseThrow(() -> new NoEncontrado("No existe el curso «%s».".formatted(id)));
        List<FilaUnidad> unidades = contenido.unidadesDe(curso.id());
        List<FilaClase> clases = contenido.clasesDe(List.of(curso.id()));
        String primera = clases.isEmpty() ? null : clases.getFirst().id();
        boolean conProgreso = actor.isPresent() && curso.publicado();
        PermisoDeContenido.Llaves llaves = permiso.llaves(curso, actor);
        Set<String> vistas = conProgreso ? new HashSet<>(progresos.vistasEn(actor.get().id(), List.of(curso.id()))) : Set.of();

        Map<UUID, List<FilaClase>> porUnidad = clases.stream()
                .collect(Collectors.groupingBy(FilaClase::unidadId, LinkedHashMap::new, Collectors.toList()));
        List<PlanUnidad> lista = new ArrayList<>();
        for (int i = 0; i < unidades.size(); i++) {
            FilaUnidad u = unidades.get(i);
            List<FilaClase> suyas = porUnidad.getOrDefault(u.id(), List.of());
            List<PlanClase> filas = suyas.stream().map(k -> new PlanClase(k.id(), k.titulo(), k.duracionMin(),
                    k.id().equals(primera), conProgreso ? vistas.contains(k.id()) : null,
                    actor.isPresent() && !permiso.abre(llaves, curso, k, primera) ? Boolean.TRUE : null)).toList();
            int vistasUnidad = (int) suyas.stream().filter(k -> vistas.contains(k.id())).count();
            lista.add(new PlanUnidad(u.id().toString(), i + 1, u.titulo(), u.descripcion(), filas,
                    conProgreso ? vistasUnidad : null,
                    conProgreso ? AprendizajeServicio.porcentaje(vistasUnidad, suyas.size()) : null));
        }

        Progreso progreso = null;
        if (conProgreso) {
            int total = (int) clases.stream().filter(k -> vistas.contains(k.id())).count();
            FilaClase siguiente = clases.stream().filter(k -> !vistas.contains(k.id())).findFirst().orElse(null);
            progreso = new Progreso(total, AprendizajeServicio.porcentaje(total, clases.size()),
                    !clases.isEmpty() && siguiente == null, vecina(siguiente));
        }
        Reunion r = curso.reunion();
        boolean veReunion = r != null && permiso.veReunion(llaves);
        ReunionPlan reunion = veReunion ? new ReunionPlan(r.url(), r.horario(), r.zona()) : null;
        Boolean reunionSoloSuscriptores = r != null && actor.isPresent() && !veReunion ? Boolean.TRUE : null;
        FilaInstrumento instrumento = contenido.instrumento(curso.instrumento()).orElseThrow();
        return new PlanCurso(new PlanCursoDatos(curso.id(), curso.titulo(), curso.nivel(), curso.descripcion()),
                new InstrumentoDto(instrumento.slug(), instrumento.nombre(), instrumento.resumen()),
                curso.publicado() ? null : Boolean.TRUE, clases.size(), lista, progreso, reunion, reunionSoloSuscriptores);
    }

    // --- ayudas -----------------------------------------------------------------------------------

    /** Las clases de esos cursos agrupadas por curso, en su orden. */
    Map<String, List<FilaClase>> clasesPorCurso(List<FilaCurso> cursos) {
        return contenido.clasesDe(cursos.stream().map(FilaCurso::id).toList()).stream()
                .collect(Collectors.groupingBy(FilaClase::cursoId, LinkedHashMap::new, Collectors.toList()));
    }

    /** Un curso publicado sin clases no se lista (no habría nada que ver). */
    private static InstrumentoConCursos conCursos(FilaInstrumento i, List<FilaCurso> cursos, Map<String, List<FilaClase>> clases) {
        List<CursoDto> lista = new ArrayList<>();
        for (FilaCurso c : cursos) {
            List<FilaClase> suyas = clases.getOrDefault(c.id(), List.of());
            if (!suyas.isEmpty()) lista.add(cursoDto(c, suyas));
        }
        return new InstrumentoConCursos(i.slug(), i.nombre(), i.resumen(), lista);
    }

    static CursoDto cursoDto(FilaCurso c, List<FilaClase> clases) {
        Function<FilaClase, ClaseResumen> resumen = k -> new ClaseResumen(k.id(), k.titulo(), k.duracionMin(), k.nivel(c));
        return new CursoDto(c.id(), c.titulo(), c.nivel(), c.descripcion(), clases.stream().map(resumen).toList());
    }

    static ArchivoDto archivoDto(FilaMaterial m) {
        if (m.archivo() == null) return null;
        return new ArchivoDto("/api/materiales/%s/archivo".formatted(m.id()), m.archivo().nombre(), m.archivo().tipo(),
                m.archivo().tamano());
    }

    static MaterialDto materialDto(FilaMaterial m) {
        return new MaterialDto(m.titulo(), m.tipo(), m.descripcion(), m.url(), archivoDto(m));
    }

    private static int indice(List<FilaClase> lista, String id) {
        for (int i = 0; i < lista.size(); i++) {
            if (lista.get(i).id().equals(id)) return i;
        }
        throw new IllegalStateException("La clase " + id + " no está en su propio recorrido");
    }

    private static ClaseVecina vecina(FilaClase c) {
        return c == null ? null : new ClaseVecina(c.id(), c.titulo());
    }
}
