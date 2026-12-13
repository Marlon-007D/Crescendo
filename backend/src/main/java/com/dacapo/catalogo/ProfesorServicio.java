package com.dacapo.catalogo;

import com.dacapo.archivos.Archivos;
import com.dacapo.archivos.LimiteSubidas;
import com.dacapo.catalogo.Contenido.Archivo;
import com.dacapo.catalogo.Contenido.FilaAlumno;
import com.dacapo.catalogo.Contenido.FilaClase;
import com.dacapo.catalogo.Contenido.FilaCurso;
import com.dacapo.catalogo.Contenido.FilaMaterial;
import com.dacapo.catalogo.Edicion.AlumnoFila;
import com.dacapo.catalogo.Edicion.Alumnos;
import com.dacapo.catalogo.Edicion.ClaseEdicion;
import com.dacapo.catalogo.Edicion.ClasePeticion;
import com.dacapo.catalogo.Edicion.CursoEdicion;
import com.dacapo.catalogo.Edicion.CursoFila;
import com.dacapo.catalogo.Edicion.CursoPeticion;
import com.dacapo.catalogo.Edicion.InstrumentoRef;
import com.dacapo.catalogo.Edicion.MaterialEdicion;
import com.dacapo.catalogo.Edicion.MaterialPeticion;
import com.dacapo.cuentas.Actores;
import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.web.ErrorApi;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.ArrayList;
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

    /** Filas con su número de clases (para "Mis cursos" y la pestaña Cursos del admin). */
    List<CursoFila> filas(List<FilaCurso> cursos) {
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

    // --- clases -----------------------------------------------------------------------------------

    CursoEdicion crearClase(Jwt jwt, String cursoId, ClasePeticion p) {
        Actor a = docente(jwt);
        DatosClase d = validarClase(p);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            if (contenido.contarClases(c.id()) >= MAX_CLASES) {
                throw conflicto("Un curso puede tener como máximo %d clases.".formatted(MAX_CLASES));
            }
            contenido.insertarClase(nuevoId("k", contenido::existeClase), c.id(), d.titulo(), d.descripcion(), d.duracion(),
                    d.videoId(), d.acceso());
            contenido.tocar(c.id(), reloj.instant());
        });
        return edicion(cursoId);
    }

    CursoEdicion editarClase(Jwt jwt, String claseId, ClasePeticion p) {
        Actor a = docente(jwt);
        DatosClase d = validarClase(p);
        String cursoId = tx.execute(s -> {
            FilaCurso c = cursoDeClase(a, claseId);
            contenido.actualizarClase(claseId, d.titulo(), d.descripcion(), d.duracion(), d.videoId(), d.acceso());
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
            sueltos.addAll(contenido.archivosDeClase(claseId));
            contenido.borrarClase(claseId);
            List<String> resto = contenido.clasesDe(List.of(c.id())).stream().map(FilaClase::id).toList();
            contenido.ordenar(c.id(), resto); // sin huecos: 1, 2, 3…
            contenido.tocar(c.id(), reloj.instant());
            return c.id();
        });
        archivos.borrar(sueltos);
        return edicion(cursoId);
    }

    CursoEdicion ordenar(Jwt jwt, String cursoId, List<String> orden) {
        Actor a = docente(jwt);
        tx.executeWithoutResult(s -> {
            FilaCurso c = editable(a, contenido.cursoParaActualizar(cursoId), cursoId);
            List<String> actuales = contenido.clasesDe(List.of(c.id())).stream().map(FilaClase::id).toList();
            if (orden == null || orden.size() != actuales.size() || !new HashSet<>(orden).equals(new HashSet<>(actuales))) {
                throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos",
                        "El orden tiene que incluir todas las clases del curso, cada una una sola vez.");
            }
            contenido.ordenar(c.id(), orden);
            contenido.tocar(c.id(), reloj.instant());
        });
        return edicion(cursoId);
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
        List<ClaseEdicion> lista = clases.stream().map(k -> new ClaseEdicion(k.id(), k.orden(), k.titulo(), k.descripcion(),
                "https://www.youtube.com/watch?v=" + k.videoId(), k.videoId(), k.duracionMin(), k.acceso(),
                PermisoDeContenido.accesoEfectivo(c, k),
                materiales.getOrDefault(k.id(), List.of()).stream()
                        .map(m -> new MaterialEdicion(m.id(), m.titulo(), m.url(), m.tipo(), m.descripcion(),
                                CatalogoServicio.archivoDto(m))).toList()))
                .toList();
        return new CursoEdicion(c.id(), c.titulo(), c.descripcion(), new InstrumentoRef(c.instrumento(), c.instrumentoNombre()),
                c.nivel(), c.estado(), c.acceso(), c.profesorNombre(), c.creadoEn(), c.actualizadoEn(), lista);
    }

    private record DatosCurso(String instrumento, String nivel, String titulo, String descripcion, String acceso) {}

    private record DatosClase(String titulo, String descripcion, String videoId, Integer duracion, String acceso) {}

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
        ClasePeticion q = p == null ? new ClasePeticion(null, null, null, null, null) : p;
        String titulo = v.linea("titulo", q.titulo(), "el título", 3, 120);
        String descripcion = v.parrafo("descripcion", q.descripcion(), "la descripción", 0, 2000, false);
        String videoId = v.videoYoutube("videoUrl", q.videoUrl());
        Integer duracion = v.duracion("duracionMin", q.duracionMin());
        String acceso = q.acceso() == null || q.acceso().isBlank() ? null
                : v.opcion("acceso", q.acceso(), Validacion.ACCESOS, "El acceso debe ser GRATIS, SUSCRIPTORES o el del curso.");
        v.comprobar();
        return new DatosClase(titulo, descripcion, videoId, duracion, acceso);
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
        try {
            return UUID.fromString(s);
        } catch (IllegalArgumentException e) {
            throw noExiste("No existe ese material.");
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
