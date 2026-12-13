package com.dacapo.catalogo;

import com.dacapo.archivos.Archivos;
import com.dacapo.archivos.LimiteSubidas;
import com.dacapo.catalogo.Contenido.Archivo;
import com.dacapo.catalogo.Contenido.FilaAlumno;
import com.dacapo.catalogo.Contenido.FilaClase;
import com.dacapo.catalogo.Contenido.FilaCurso;
import com.dacapo.catalogo.Contenido.FilaMaterial;
import com.dacapo.catalogo.Contenido.FilaUnidad;
import com.dacapo.catalogo.Contenido.Reunion;
import com.dacapo.catalogo.Edicion.AlumnoFila;
import com.dacapo.catalogo.Edicion.Alumnos;
import com.dacapo.catalogo.Edicion.ClaseEdicion;
import com.dacapo.catalogo.Edicion.ClasePeticion;
import com.dacapo.catalogo.Edicion.CursoEdicion;
import com.dacapo.catalogo.Edicion.CursoFila;
import com.dacapo.catalogo.Edicion.CursoPeticion;
import com.dacapo.catalogo.Edicion.Espacio;
import com.dacapo.catalogo.Edicion.InstrumentoRef;
import com.dacapo.catalogo.Edicion.MaterialEdicion;
import com.dacapo.catalogo.Edicion.MaterialPeticion;
import com.dacapo.catalogo.Edicion.PlanPeticion;
import com.dacapo.catalogo.Edicion.ReunionDto;
import com.dacapo.catalogo.Edicion.ReunionPeticion;
import com.dacapo.catalogo.Edicion.UnidadEdicion;
import com.dacapo.catalogo.Edicion.UnidadOrden;
import com.dacapo.catalogo.Edicion.UnidadPeticion;
import com.dacapo.cuentas.Actores;
import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.web.ErrorApi;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * Área de profesor. Cada operación comprueba en la base que quien la pide es un PROFESOR o ADMIN activo
 * y, para tocar un curso, que es suyo (un ADMIN puede con todos). Un curso ajeno no publicado no existe
 * para él (404); uno ajeno publicado, 403.
 */
@Service
class ProfesorServicio {

    private static final Logger log = LoggerFactory.getLogger(ProfesorServicio.class);
    static final int MAX_CLASES = 200;
    static final int MAX_UNIDADES = 50;
    /** El texto de una clase: ahora que el video es opcional, puede ser la explicación entera. */
    static final int MAX_TEXTO_CLASE = 8000;
    /** La unidad que recibe cada curso nuevo (y las clases que se añaden sin decir a qué unidad). */
    static final String PRIMERA_UNIDAD = "Unidad 1";
    static final int MAX_MATERIALES = 20;
    private static final String LETRAS = "abcdefghijklmnopqrstuvwxyz0123456789";

    private final Contenido contenido;
    private final PermisoDeContenido permiso;
    private final Actores actores;
    private final Clock reloj;
    private final TransactionTemplate tx;
    private final Archivos archivos;
    private final LimiteSubidas limiteSubidas;
    private final SecureRandom azar = new SecureRandom();

    ProfesorServicio(Contenido contenido, PermisoDeContenido permiso, Actores actores, Clock reloj,
            PlatformTransactionManager tm, Archivos archivos, LimiteSubidas limiteSubidas) {
        this.contenido = contenido;
        this.permiso = permiso;
        this.actores = actores;
        this.reloj = reloj;
        this.tx = new TransactionTemplate(tm);
        this.archivos = archivos;
        this.limiteSubidas = limiteSubidas;
    }

    /** PROFESOR o ADMIN activo según la base (si no, 403 aunque el token diga otra cosa). */
    Actor docente(Jwt jwt) {
        return actores.activo(jwt).filter(Actor::ensena).orElseThrow(ProfesorServicio::sinPermiso);
    }

    // --- cursos -----------------------------------------------------------------------------------

    List<CursoFila> misCursos(Jwt jwt) {
        Actor a = docente(jwt);
        List<FilaCurso> cursos = contenido.cursosDe(a.id());
        return filas(cursos);
    }

    /** Filas de "Mis cursos" con su número de clases. */
    private List<CursoFila> filas(List<FilaCurso> cursos) {
        Map<String, Long> clases = contenido.clasesDe(cursos.stream().map(FilaCurso::id).toList()).stream()
                .collect(Collectors.groupingBy(FilaClase::cursoId, Collectors.counting()));
        return cursos.stream().map(c -> new CursoFila(c.id(), c.titulo(), new InstrumentoRef(c.instrumento(), c.instrumentoNombre()),
                c.nivel(), c.estado(), c.acceso(), clases.getOrDefault(c.id(), 0L).intValue(), c.profesorNombre(),
                c.actualizadoEn())).toList();
    }

    CursoEdicion verCurso(Jwt jwt, String id) {
        Actor a = docente(jwt);
        return edicion(editable(a, contenido.curso(id), id).id());
    }

    CursoEdicion crearCurso(Jwt jwt, CursoPeticion p) {
        Actor a = docente(jwt);
        DatosCurso d = validarCurso(p, true);
        String id = tx.execute(s -> {
            contenido.bloquearInstrumento(d.instrumento());
            String nuevo = nuevoId("c", contenido::existeCurso);
            contenido.insertarCurso(nuevo, d.instrumento(), d.titulo(), d.nivel(), d.descripcion(), d.acceso(), a.id(),
                    reloj.instant());
            contenido.insertarUnidad(nuevo, PRIMERA_UNIDAD, null);
            return nuevo;
        });
        log.info("Cuenta {} creó el curso {}", a.id(), id);
        return edicion(id);
    }

    CursoEdicion editarCurso(Jwt jwt, String id, CursoPeticion p) {
        Actor a = docente(jwt);
        DatosCurso d = validarCurso(p, false);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(id), id);
            if (!c.instrumento().equals(d.instrumento())) contenido.bloquearInstrumento(d.instrumento());
            contenido.actualizarCurso(c.id(), d.instrumento(), d.titulo(), d.nivel(), d.descripcion(), d.acceso(),
                    reloj.instant());
        });
        return edicion(id);
    }

    CursoEdicion cambiarEstado(Jwt jwt, String id, String estado) {
        Actor a = docente(jwt);
        String e = estado == null ? "" : estado.strip();
        if (!e.equals("PUBLICADO") && !e.equals("BORRADOR")) {
            throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos", "El estado debe ser BORRADOR o PUBLICADO.")
                    .con("errores", Map.of("estado", "El estado debe ser BORRADOR o PUBLICADO."));
        }
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(id), id);
            if (c.estado().equals(e)) return;
            if (e.equals("PUBLICADO") && contenido.contarClases(c.id()) == 0) {
                throw conflicto("Añade al menos una clase antes de publicar el curso.");
            }
            contenido.cambiarEstado(c.id(), e, reloj.instant());
            log.info("Cuenta {} pasó el curso {} a {}", a.id(), c.id(), e);
        });
        return edicion(id);
    }

    void borrarCurso(Jwt jwt, String id) {
        Actor a = docente(jwt);
        List<String> sueltos = tx.execute(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(id), id);
            if (c.publicado()) throw conflicto("Despublica el curso antes de borrarlo.");
            List<String> rutas = contenido.archivosDeCurso(c.id());
            contenido.borrarCurso(c.id());
            return rutas;
        });
        archivos.borrar(sueltos); // después de confirmar: si la base falla, los archivos siguen ahí
        log.info("Cuenta {} borró el curso {}", a.id(), id);
    }

    // --- reunión semanal ---------------------------------------------------------------------------

    CursoEdicion cambiarReunion(Jwt jwt, String cursoId, ReunionPeticion p) {
        Actor a = docente(jwt);
        Validacion v = new Validacion();
        ReunionPeticion q = p == null ? new ReunionPeticion(null, null, null) : p;
        String url = v.enlaceReunion("url", q.url());
        String horario = v.linea("horario", q.horario(), "el día y la hora", 3, 120);
        String zona = v.zona("zona", q.zona());
        v.comprobar();
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            contenido.cambiarReunion(c.id(), new Reunion(url, horario, zona), reloj.instant());
        });
        return edicion(cursoId);
    }

    CursoEdicion quitarReunion(Jwt jwt, String cursoId) {
        Actor a = docente(jwt);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            contenido.cambiarReunion(c.id(), null, reloj.instant());
        });
        return edicion(cursoId);
    }

    // --- unidades ---------------------------------------------------------------------------------

    CursoEdicion crearUnidad(Jwt jwt, String cursoId, UnidadPeticion p) {
        Actor a = docente(jwt);
        DatosUnidad d = validarUnidad(p);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            if (contenido.contarUnidades(c.id()) >= MAX_UNIDADES) {
                throw conflicto("Un curso puede tener como máximo %d unidades.".formatted(MAX_UNIDADES));
            }
            contenido.insertarUnidad(c.id(), d.titulo(), d.descripcion());
            contenido.tocar(c.id(), reloj.instant());
        });
        return edicion(cursoId);
    }

    CursoEdicion editarUnidad(Jwt jwt, String unidadId, UnidadPeticion p) {
        Actor a = docente(jwt);
        DatosUnidad d = validarUnidad(p);
        String cursoId = tx.execute(s -> {
            FilaUnidad u = unidadEditable(a, unidadId);
            contenido.actualizarUnidad(u.id(), d.titulo(), d.descripcion());
            contenido.tocar(u.cursoId(), reloj.instant());
            return u.cursoId();
        });
        return edicion(cursoId);
    }

    /**
     * Borra la unidad con sus clases, su material y el progreso en ellas. Los archivos se borran del almacén
     * después de confirmar: si la base falla, siguen ahí y siguen apuntados.
     */
    CursoEdicion borrarUnidad(Jwt jwt, String unidadId) {
        Actor a = docente(jwt);
        List<String> sueltos = new ArrayList<>();
        String cursoId = tx.execute(s -> {
            FilaUnidad u = unidadEditable(a, unidadId);
            FilaCurso c = contenido.cursoParaActualizar(u.cursoId()).orElseThrow();
            List<FilaUnidad> unidades = contenido.unidadesDe(c.id());
            if (unidades.size() <= 1) throw conflicto("Un curso necesita al menos una unidad.");
            long suyas = contenido.clasesDe(List.of(c.id())).stream().filter(k -> k.unidadId().equals(u.id())).count();
            if (c.publicado() && contenido.contarClases(c.id()) - suyas < 1) {
                throw conflicto("Un curso publicado necesita al menos una clase: despublícalo antes de borrar esta unidad.");
            }
            sueltos.addAll(contenido.archivosDeUnidad(u.id()));
            contenido.borrarUnidad(u.id());
            int n = 1;
            for (FilaUnidad otra : unidades) {
                if (!otra.id().equals(u.id())) contenido.colocarUnidad(otra.id(), n++); // sin huecos
            }
            contenido.tocar(c.id(), reloj.instant());
            return c.id();
        });
        archivos.borrar(sueltos);
        log.info("Cuenta {} borró la unidad {} del curso {} ({} archivos)", a.id(), unidadId, cursoId, sueltos.size());
        return edicion(cursoId);
    }

    /**
     * El plan entero en su orden nuevo: todas las unidades del curso y todas sus clases, cada una una sola vez.
     * Una clase puede pasar a otra unidad del mismo curso.
     */
    CursoEdicion ordenarPlan(Jwt jwt, String cursoId, PlanPeticion p) {
        Actor a = docente(jwt);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            List<String> unidades = contenido.unidadesDe(c.id()).stream().map(u -> u.id().toString()).toList();
            List<String> clases = contenido.clasesDe(List.of(c.id())).stream().map(FilaClase::id).toList();
            List<UnidadOrden> pedidas = p == null || p.unidades() == null ? List.of() : p.unidades();
            List<String> idsUnidades = pedidas.stream().map(u -> u == null ? null : u.id()).toList();
            List<String> idsClases = pedidas.stream().filter(u -> u != null && u.clases() != null)
                    .flatMap(u -> u.clases().stream()).toList();
            if (pedidas.stream().anyMatch(u -> u == null || u.clases() == null)
                    || !mismos(idsUnidades, unidades) || !mismos(idsClases, clases)) {
                throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos",
                        "El plan tiene que incluir todas las unidades y todas las clases del curso, cada una una sola vez.");
            }
            for (int i = 0; i < pedidas.size(); i++) {
                UUID unidad = UUID.fromString(pedidas.get(i).id());
                contenido.colocarUnidad(unidad, i + 1);
                List<String> suyas = pedidas.get(i).clases();
                for (int j = 0; j < suyas.size(); j++) contenido.colocarClase(suyas.get(j), unidad, j + 1);
            }
            contenido.tocar(c.id(), reloj.instant());
        });
        return edicion(cursoId);
    }

    // --- clases -----------------------------------------------------------------------------------

    /** Al final de la última unidad del curso (la crea si no tiene ninguna). */
    CursoEdicion crearClase(Jwt jwt, String cursoId, ClasePeticion p) {
        Actor a = docente(jwt);
        DatosClase d = validarClase(p);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            List<FilaUnidad> unidades = contenido.unidadesDe(c.id());
            UUID unidad = unidades.isEmpty() ? contenido.insertarUnidad(c.id(), PRIMERA_UNIDAD, null) : unidades.getLast().id();
            insertarClase(c, unidad, d);
        });
        return edicion(cursoId);
    }

    /** Al final de esa unidad. */
    CursoEdicion crearClaseEnUnidad(Jwt jwt, String unidadId, ClasePeticion p) {
        Actor a = docente(jwt);
        DatosClase d = validarClase(p);
        String cursoId = tx.execute(s -> {
            FilaUnidad u = unidadEditable(a, unidadId);
            FilaCurso c = contenido.cursoParaActualizar(u.cursoId()).orElseThrow();
            insertarClase(c, u.id(), d);
            return c.id();
        });
        return edicion(cursoId);
    }

    private void insertarClase(FilaCurso c, UUID unidad, DatosClase d) {
        if (contenido.contarClases(c.id()) >= MAX_CLASES) {
            throw conflicto("Un curso puede tener como máximo %d clases.".formatted(MAX_CLASES));
        }
        contenido.insertarClase(nuevoId("k", contenido::existeClase), c.id(), unidad, d.titulo(), d.descripcion(),
                d.objetivos(), d.duracion(), d.videoId(), d.acceso());
        contenido.tocar(c.id(), reloj.instant());
    }

    CursoEdicion editarClase(Jwt jwt, String claseId, ClasePeticion p) {
        Actor a = docente(jwt);
        DatosClase d = validarClase(p);
        String cursoId = tx.execute(s -> {
            FilaCurso c = cursoDeClase(a, claseId);
            contenido.actualizarClase(claseId, d.titulo(), d.descripcion(), d.objetivos(), d.duracion(), d.videoId(),
                    d.acceso());
            contenido.tocar(c.id(), reloj.instant());
            return c.id();
        });
        return edicion(cursoId);
    }

    CursoEdicion borrarClase(Jwt jwt, String claseId) {
        Actor a = docente(jwt);
        List<String> sueltos = new ArrayList<>();
        String cursoId = tx.execute(s -> {
            FilaCurso c = cursoDeClase(a, claseId);
            if (c.publicado() && contenido.contarClases(c.id()) <= 1) {
                throw conflicto("Un curso publicado necesita al menos una clase: despublícalo antes de borrar la última.");
            }
            FilaClase k = contenido.clase(claseId).orElseThrow();
            sueltos.addAll(contenido.archivosDeClase(claseId));
            contenido.borrarClase(claseId);
            renumerar(c.id(), k.unidadId()); // sin huecos: 1, 2, 3…
            contenido.tocar(c.id(), reloj.instant());
            return c.id();
        });
        archivos.borrar(sueltos);
        return edicion(cursoId);
    }

    /**
     * Orden nuevo sin cambiar de unidad (la forma de antes de las unidades): dentro de cada unidad, las clases
     * quedan en el orden relativo en que vienen en la lista.
     */
    CursoEdicion ordenar(Jwt jwt, String cursoId, List<String> orden) {
        Actor a = docente(jwt);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            List<FilaClase> actuales = contenido.clasesDe(List.of(c.id()));
            if (orden == null || !mismos(orden, actuales.stream().map(FilaClase::id).toList())) {
                throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos",
                        "El orden tiene que incluir todas las clases del curso, cada una una sola vez.");
            }
            Map<String, UUID> unidadDe = actuales.stream().collect(Collectors.toMap(FilaClase::id, FilaClase::unidadId));
            Map<UUID, Integer> siguiente = new HashMap<>();
            for (String id : orden) {
                UUID u = unidadDe.get(id);
                int pos = siguiente.merge(u, 1, Integer::sum);
                contenido.colocarClase(id, u, pos);
            }
            contenido.tocar(c.id(), reloj.instant());
        });
        return edicion(cursoId);
    }

    /** Posiciones 1, 2, 3… en esa unidad, en su orden actual. */
    private void renumerar(String cursoId, UUID unidad) {
        List<FilaClase> suyas = contenido.clasesDe(List.of(cursoId)).stream().filter(k -> k.unidadId().equals(unidad)).toList();
        for (int i = 0; i < suyas.size(); i++) contenido.colocarClase(suyas.get(i).id(), unidad, i + 1);
    }

    /** ¿Las dos listas tienen los mismos elementos, cada uno una sola vez? */
    private static boolean mismos(List<String> pedidos, List<String> actuales) {
        return pedidos.size() == actuales.size() && !pedidos.contains(null)
                && new HashSet<>(pedidos).size() == pedidos.size() && new HashSet<>(pedidos).equals(new HashSet<>(actuales));
    }

    // --- materiales -------------------------------------------------------------------------------

    CursoEdicion anadirMaterial(Jwt jwt, String claseId, MaterialPeticion p) {
        Actor a = docente(jwt);
        Validacion v = new Validacion();
        String titulo = v.linea("titulo", p == null ? null : p.titulo(), "el título del material", 2, 120);
        String url = v.enlace("url", p == null ? null : p.url());
        v.comprobar();
        String cursoId = tx.execute(s -> {
            FilaCurso c = cursoDeClase(a, claseId);
            if (contenido.contarMateriales(claseId) >= MAX_MATERIALES) {
                throw conflicto("Una clase puede tener como máximo %d materiales.".formatted(MAX_MATERIALES));
            }
            contenido.insertarMaterial(UUID.randomUUID(), claseId, titulo, url);
            contenido.tocar(c.id(), reloj.instant());
            return c.id();
        });
        return edicion(cursoId);
    }

    /**
     * Sube un archivo como material. Primero se guarda en el almacén (fuera de la transacción, que no debe
     * esperar a la subida); si después la base lo rechaza (sin permiso, límite de materiales…), se borra.
     * Límites: subidas por cuenta y ventana (429) y espacio total de los cursos del profesor (413).
     */
    CursoEdicion anadirArchivo(Jwt jwt, String claseId, String tituloPedido, MultipartFile archivo) {
        Actor a = docente(jwt);
        // Antes de tocar el almacén: que la clase exista y sea suya, y que el título valga.
        FilaClase k = contenido.clase(claseId).orElseThrow(() -> noExiste("No existe esa clase."));
        FilaCurso del = editable(a, contenido.curso(k.cursoId()), k.cursoId());
        Validacion v = new Validacion();
        String titulo = v.linea("titulo", tituloPedido, "el título del material", 2, 120);
        v.comprobar();
        if (contenido.contarMateriales(claseId) >= MAX_MATERIALES) throw demasiadosMateriales(); // antes de escribir
        limiteSubidas.anotar(a.id());
        UUID dueno = del.profesorId() != null ? del.profesorId() : a.id(); // el espacio cuenta para el dueño del curso
        if (archivo != null) limiteSubidas.comprobarCuota(dueno, archivo.getSize()); // aviso pronto, sin escribir nada
        Archivos.Guardado g = archivos.guardar(archivo);
        String cursoId;
        try {
            cursoId = tx.execute(s -> {
                FilaCurso c = cursoDeClase(a, claseId);
                if (contenido.contarMateriales(claseId) >= MAX_MATERIALES) throw demasiadosMateriales(); // el que vale
                limiteSubidas.comprobarCuota(c.profesorId() != null ? c.profesorId() : a.id(), g.tamano()); // el que vale
                contenido.insertarMaterialArchivo(UUID.randomUUID(), claseId, titulo,
                        new Archivo(g.ruta(), g.tipo().mime, g.tamano(), g.nombre()));
                contenido.tocar(c.id(), reloj.instant());
                return c.id();
            });
        } catch (RuntimeException e) {
            archivos.borrar(List.of(g.ruta())); // solo si la base no lo guardó
            throw e;
        }
        log.info("Cuenta {} subió un archivo {} de {} bytes a la clase {}", a.id(), g.tipo(), g.tamano(), claseId);
        return edicion(cursoId);
    }

    private static ErrorApi demasiadosMateriales() {
        return conflicto("Una clase puede tener como máximo %d materiales.".formatted(MAX_MATERIALES));
    }

    CursoEdicion quitarMaterial(Jwt jwt, String materialId) {
        Actor a = docente(jwt);
        UUID id = uuid(materialId);
        FilaMaterial[] quitado = new FilaMaterial[1];
        String cursoId = tx.execute(s -> {
            FilaMaterial m = contenido.material(id).orElseThrow(() -> noExiste("No existe ese material."));
            FilaCurso c = cursoDeClase(a, m.claseId());
            contenido.borrarMaterial(id);
            contenido.tocar(c.id(), reloj.instant());
            quitado[0] = m;
            return c.id();
        });
        if (quitado[0].archivo() != null) archivos.borrar(List.of(quitado[0].archivo().ruta()));
        return edicion(cursoId);
    }

    // --- alumnos ----------------------------------------------------------------------------------

    /**
     * Quién sigue el curso y cuánto lleva. Solo nombre y avance: el correo no hace falta para esto.
     * Mismo permiso que editarlo (su profesor o un ADMIN).
     */
    Alumnos alumnos(Jwt jwt, String cursoId) {
        Actor a = docente(jwt);
        FilaCurso c = editable(a, contenido.curso(cursoId), cursoId);
        int total = contenido.contarClases(c.id());
        List<FilaAlumno> filas = contenido.alumnosDe(c.id(), c.profesorId());
        List<AlumnoFila> lista = filas.stream().map(f -> new AlumnoFila(f.nombre(), f.vistas(),
                total == 0 ? 0 : Math.min(100, Math.round(f.vistas() * 100f / total)), f.ultimaVista())).toList();
        return new Alumnos(c.id(), c.titulo(), total, lista);
    }

    // --- ayudas -----------------------------------------------------------------------------------

    /** El curso si existe y quien pide puede editarlo; si no, 404 (o 403 si es ajeno y está publicado). */
    private FilaCurso editable(Actor a, Optional<FilaCurso> curso, String id) {
        FilaCurso c = curso.orElseThrow(() -> noExiste("No existe ese curso."));
        if (permiso.esSuyoOAdmin(c, a)) return c;
        if (c.publicado()) throw new ErrorApi(HttpStatus.FORBIDDEN, "Sin permiso", "Este curso es de otro docente.");
        throw noExiste("No existe ese curso.");
    }

    /** La unidad si existe y quien pide puede editar su curso (que queda bloqueado); si no, 404 o 403. */
    private FilaUnidad unidadEditable(Actor a, String unidadId) {
        FilaUnidad u = uuidDe(unidadId).flatMap(contenido::unidad)
                .orElseThrow(() -> noExiste("No existe esa unidad."));
        editable(a, contenido.cursoParaActualizar(u.cursoId()), u.cursoId());
        return u;
    }

    /** El curso (bloqueado) de una clase que quien pide puede editar. */
    private FilaCurso cursoDeClase(Actor a, String claseId) {
        FilaClase k = contenido.clase(claseId).orElseThrow(() -> noExiste("No existe esa clase."));
        return editable(a, contenido.cursoParaActualizar(k.cursoId()), k.cursoId());
    }

    CursoEdicion edicion(String id) {
        FilaCurso c = contenido.curso(id).orElseThrow(() -> noExiste("No existe ese curso."));
        List<FilaClase> clases = contenido.clasesDe(List.of(id));
        Map<String, List<FilaMaterial>> materiales = contenido.materialesDe(clases.stream().map(FilaClase::id).toList())
                .stream().collect(Collectors.groupingBy(FilaMaterial::claseId));
        List<UnidadEdicion> unidades = contenido.unidadesDe(id).stream().map(u -> new UnidadEdicion(u.id(), u.orden(),
                u.titulo(), u.descripcion(),
                clases.stream().filter(k -> k.unidadId().equals(u.id())).map(FilaClase::id).toList())).toList();
        List<ClaseEdicion> lista = clases.stream().map(k -> new ClaseEdicion(k.id(), k.orden(), k.unidadId(), k.titulo(),
                k.descripcion(), k.objetivos(),
                k.videoId() == null ? null : "https://www.youtube.com/watch?v=" + k.videoId(), k.videoId(), k.duracionMin(),
                k.acceso(),
                PermisoDeContenido.accesoEfectivo(c, k),
                materiales.getOrDefault(k.id(), List.of()).stream()
                        .map(m -> new MaterialEdicion(m.id(), m.titulo(), m.url(), m.tipo(), m.descripcion(),
                                CatalogoServicio.archivoDto(m))).toList()))
                .toList();
        Reunion r = c.reunion();
        Espacio espacio = c.profesorId() == null ? null : espacio(c.profesorId());
        return new CursoEdicion(c.id(), c.titulo(), c.descripcion(), new InstrumentoRef(c.instrumento(), c.instrumentoNombre()),
                c.nivel(), c.estado(), c.acceso(), c.profesorNombre(), c.creadoEn(), c.actualizadoEn(), lista, unidades,
                r == null ? null : new ReunionDto(r.url(), r.horario(), r.zona()), espacio);
    }

    private Espacio espacio(UUID profesor) {
        LimiteSubidas.Espacio e = limiteSubidas.espacio(profesor);
        return new Espacio(e.usado(), e.cuota());
    }

    private record DatosCurso(String instrumento, String nivel, String titulo, String descripcion, String acceso) {}

    private record DatosClase(String titulo, String descripcion, String objetivos, String videoId, Integer duracion,
            String acceso) {}

    private record DatosUnidad(String titulo, String descripcion) {}

    private static DatosUnidad validarUnidad(UnidadPeticion p) {
        Validacion v = new Validacion();
        UnidadPeticion q = p == null ? new UnidadPeticion(null, null) : p;
        String titulo = v.linea("titulo", q.titulo(), "el título de la unidad", 3, 120);
        String descripcion = v.parrafo("descripcion", q.descripcion(), "la descripción", 0, 1000, false);
        v.comprobar();
        return new DatosUnidad(titulo, descripcion);
    }

    private DatosCurso validarCurso(CursoPeticion p, boolean alta) {
        Validacion v = new Validacion();
        CursoPeticion q = p == null ? new CursoPeticion(null, null, null, null, null) : p;
        String instrumento = q.instrumento() == null ? "" : q.instrumento().strip();
        if (instrumento.isEmpty()) v.marcar("instrumento", "Elige el instrumento.");
        else if (contenido.instrumento(instrumento).isEmpty()) v.marcar("instrumento", "Ese instrumento no existe.");
        String nivel = v.opcion("nivel", q.nivel(), Validacion.NIVELES, "Elige el nivel: Inicial, Básico o Intermedio.");
        String titulo = v.linea("titulo", q.titulo(), "el título", 3, 120);
        String descripcion = v.parrafo("descripcion", q.descripcion(), "la descripción", 10, 2000, true);
        String acceso = alta && (q.acceso() == null || q.acceso().isBlank()) ? "GRATIS"
                : v.opcion("acceso", q.acceso(), Validacion.ACCESOS, "El acceso debe ser GRATIS o SUSCRIPTORES.");
        v.comprobar();
        return new DatosCurso(instrumento, nivel, titulo, descripcion, acceso);
    }

    private DatosClase validarClase(ClasePeticion p) {
        Validacion v = new Validacion();
        ClasePeticion q = p == null ? new ClasePeticion(null, null, null, null, null, null) : p;
        String titulo = v.linea("titulo", q.titulo(), "el título", 3, 120);
        String descripcion = v.parrafo("descripcion", q.descripcion(), "el texto de la clase", 0, MAX_TEXTO_CLASE, false);
        String objetivos = v.parrafo("objetivos", q.objetivos(), "los objetivos", 0, 1000, false);
        String videoId = v.videoOpcional("videoUrl", q.videoUrl());
        Integer duracion = v.duracion("duracionMin", q.duracionMin());
        String acceso = q.acceso() == null || q.acceso().isBlank() ? null
                : v.opcion("acceso", q.acceso(), Validacion.ACCESOS, "El acceso debe ser GRATIS, SUSCRIPTORES o el del curso.");
        v.comprobar();
        return new DatosClase(titulo, descripcion, objetivos, videoId, duracion, acceso);
    }

    /** Identificadores cortos que cumplen el formato de las rutas: prefijo y 10 letras o cifras. */
    private String nuevoId(String prefijo, Predicate<String> existe) {
        while (true) {
            StringBuilder sb = new StringBuilder(prefijo);
            for (int i = 0; i < 10; i++) sb.append(LETRAS.charAt(azar.nextInt(LETRAS.length())));
            String id = sb.toString();
            if (!existe.test(id)) return id;
        }
    }

    private static UUID uuid(String s) {
        return uuidDe(s).orElseThrow(() -> noExiste("No existe ese material."));
    }

    /** Un id con forma de UUID; si no la tiene, vacío (y quien llama responde 404, como si no existiera). */
    private static Optional<UUID> uuidDe(String s) {
        try {
            return Optional.of(UUID.fromString(s));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    static ErrorApi sinPermiso() {
        return new ErrorApi(HttpStatus.FORBIDDEN, "Sin permiso", "Tu cuenta no tiene permiso para esto.");
    }

    private static ErrorApi noExiste(String detalle) {
        return new ErrorApi(HttpStatus.NOT_FOUND, "No encontrado", detalle);
    }

    private static ErrorApi conflicto(String detalle) {
        return new ErrorApi(HttpStatus.CONFLICT, "No permitido", detalle);
    }
}
