package com.dacapo.catalogo;

import com.dacapo.catalogo.Contenido.FilaClase;
import com.dacapo.catalogo.Contenido.FilaCurso;
import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.suscripciones.Suscripciones;
import com.dacapo.web.ErrorApi;
import com.dacapo.web.NoEncontrado;
import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * El único sitio que decide quién ve qué contenido. Los controladores y el resto de servicios solo le
 * preguntan.
 *
 * <ul>
 *   <li>Un borrador solo lo ven su profesor y los ADMIN; para los demás no existe (404, como si no estuviera).</li>
 *   <li>La primera clase de un curso publicado es pública.</li>
 *   <li>Las demás exigen sesión (401 sin ella).</li>
 *   <li>Si el acceso de la clase (el suyo o, si no tiene, el del curso) es SUSCRIPTORES, además hace falta una
 *       suscripción vigente a un plan de su instrumento (estado ACTIVA y la fecha actual entre su inicio y su
 *       fin): 403 sin ella. Lo marcado GRATIS sigue bastando con la sesión.</li>
 *   <li>La reunión semanal (lo que es del curso entero y no de una clase) exige siempre suscripción vigente,
 *       aunque el curso sea GRATIS.</li>
 *   <li>Su profesor y los ADMIN conservan el acceso a todo su curso sin suscripción.</li>
 * </ul>
 * Sin permiso, quien llama no recibe el texto, los objetivos, el video, los archivos ni el enlace de la reunión.
 * Los títulos (del curso, de sus unidades y de sus clases) son públicos en cuanto el curso se ve: el catálogo
 * ya los enseña.
 */
@Service
public class PermisoDeContenido {

    private static final String SUSCRIPTORES = "SUSCRIPTORES";

    /**
     * Lo que sabe quien pide sobre un curso, consultado una sola vez (el plan lo usa para todas sus clases):
     * si tiene sesión, si es su profesor o un ADMIN y si tiene una suscripción vigente de su instrumento.
     */
    record Llaves(boolean sesion, boolean duenoOAdmin, boolean suscrito) {}

    private final Suscripciones suscripciones;
    private final Clock reloj;

    PermisoDeContenido(Suscripciones suscripciones, Clock reloj) {
        this.suscripciones = suscripciones;
        this.reloj = reloj;
    }

    /** ¿Puede ver este curso, aunque sea un borrador? */
    boolean puedeVerCurso(FilaCurso curso, Optional<Actor> actor) {
        return curso.publicado() || actor.map(a -> esSuyoOAdmin(curso, a)).orElse(false);
    }

    /** ¿Puede editarlo? Su profesor o un ADMIN (los cursos sin dueño, solo un ADMIN). */
    boolean esSuyoOAdmin(FilaCurso curso, Actor actor) {
        return actor.esAdmin() || (actor.ensena() && actor.id().equals(curso.profesorId()));
    }

    Llaves llaves(FilaCurso curso, Optional<Actor> actor) {
        if (actor.isEmpty()) return new Llaves(false, false, false);
        Actor a = actor.get();
        boolean dueno = esSuyoOAdmin(curso, a);
        return new Llaves(true, dueno, !dueno && tieneSuscripcion(a, curso));
    }

    /**
     * Lanza 404 si el curso no es visible para quien pide, 401 si la clase exige sesión y no la hay, y
     * 403 si exige suscripción y no la tiene. El 401 lleva lo justo para ofrecer ingresar (títulos, que
     * ya son públicos en el catálogo) y la primera clase, que sí es libre; el 403, el instrumento y la
     * primera clase, para ofrecer los planes.
     */
    void exigirVerClase(FilaCurso curso, FilaClase clase, FilaClase primera, Optional<Actor> actor) {
        if (!puedeVerCurso(curso, actor)) throw new NoEncontrado("No existe la clase «%s».".formatted(clase.id()));
        if (!curso.publicado()) return; // vista previa de su profesor o de un ADMIN
        if (clase.id().equals(primera.id())) return;
        if (actor.isEmpty()) {
            throw new ErrorApi(HttpStatus.UNAUTHORIZED, "Necesitas ingresar", "Inicia sesión para ver esta clase.")
                    .con("clase", Map.of("id", clase.id(), "titulo", clase.titulo()))
                    .con("curso", Map.of("id", curso.id(), "titulo", curso.titulo()))
                    .con("instrumento", Map.of("slug", curso.instrumento(), "nombre", curso.instrumentoNombre()))
                    .con("primeraClase", Map.of("id", primera.id(), "titulo", primera.titulo()));
        }
        if (!abre(llaves(curso, actor), curso, clase, primera.id())) {
            throw new ErrorApi(HttpStatus.FORBIDDEN, "Solo suscriptores", "Esta clase es solo para suscriptores.")
                    .con("clase", Map.of("id", clase.id(), "titulo", clase.titulo()))
                    .con("curso", Map.of("id", curso.id(), "titulo", curso.titulo()))
                    .con("instrumento", Map.of("slug", curso.instrumento(), "nombre", curso.instrumentoNombre()))
                    .con("primeraClase", Map.of("id", primera.id(), "titulo", primera.titulo()));
        }
    }

    /**
     * ¿Se abre esta clase con estas llaves? Sin lanzar nada: para los candados del plan. Es la misma regla que
     * {@link #exigirVerClase} (que la usa), sobre un curso que quien pide ya puede ver.
     */
    boolean abre(Llaves l, FilaCurso curso, FilaClase clase, String primeraId) {
        if (!curso.publicado() || clase.id().equals(primeraId)) return true;
        if (!l.sesion()) return false;
        if (l.duenoOAdmin()) return true;
        return !SUSCRIPTORES.equals(accesoEfectivo(curso, clase)) || l.suscrito();
    }

    /** ¿Ve la reunión semanal? Con sesión, y siendo su profesor, un ADMIN o con suscripción vigente. */
    boolean veReunion(Llaves l) {
        return l.sesion() && (l.duenoOAdmin() || l.suscrito());
    }

    /** El acceso de la clase si lo tiene; si no, el del curso. */
    static String accesoEfectivo(FilaCurso curso, FilaClase clase) {
        return clase.acceso() != null ? clase.acceso() : curso.acceso();
    }

    /** Suscripción vigente a un plan del instrumento del curso (la fecha la da el reloj del servidor). */
    boolean tieneSuscripcion(Actor actor, FilaCurso curso) {
        return suscripciones.vigente(actor.id(), curso.instrumento(), reloj.instant());
    }
}
