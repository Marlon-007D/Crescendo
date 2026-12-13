package com.dacapo.catalogo;

import com.dacapo.catalogo.Contenido.FilaClase;
import com.dacapo.catalogo.Contenido.FilaCurso;
import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.web.ErrorApi;
import com.dacapo.web.NoEncontrado;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * El único sitio que decide quién ve qué contenido. Los controladores y el resto de servicios solo le
 * preguntan; cuando lleguen las suscripciones, se cambia {@link #tieneSuscripcion} (y nada más).
 *
 * <ul>
 *   <li>Un borrador solo lo ven su profesor y los ADMIN; para los demás no existe (404, como si no estuviera).</li>
 *   <li>La primera clase de un curso publicado es pública.</li>
 *   <li>Las demás exigen sesión (401 sin ella).</li>
 *   <li>Si el acceso de la clase (el suyo o, si no tiene, el del curso) es SUSCRIPTORES, además hace falta
 *       suscripción. Hoy no hay suscripciones ni pagos: toda cuenta con sesión cuenta como suscrita.</li>
 *   <li>Lo que es del curso entero y no de una clase (la reunión semanal) exige acceso al curso: sesión y, si
 *       el curso es SUSCRIPTORES, suscripción; en un borrador, ser su profesor o ADMIN.</li>
 * </ul>
 * Los títulos (del curso, de sus unidades y de sus clases) son públicos en cuanto el curso se ve: el catálogo
 * ya los enseña.
 */
@Service
public class PermisoDeContenido {

    /** ¿Puede ver este curso, aunque sea un borrador? */
    boolean puedeVerCurso(FilaCurso curso, Optional<Actor> actor) {
        return curso.publicado() || actor.map(a -> esSuyoOAdmin(curso, a)).orElse(false);
    }

    /** ¿Puede editarlo? Su profesor o un ADMIN (los cursos sin dueño, solo un ADMIN). */
    boolean esSuyoOAdmin(FilaCurso curso, Actor actor) {
        return actor.esAdmin() || (actor.ensena() && actor.id().equals(curso.profesorId()));
    }

    /**
     * Lanza 404 si el curso no es visible para quien pide, 401 si la clase exige sesión y no la hay, y
     * 403 si exige suscripción y no la tiene. El 401 lleva lo justo para ofrecer ingresar (títulos, que
     * ya son públicos en el catálogo) y la primera clase, que sí es libre.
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
        if ("SUSCRIPTORES".equals(accesoEfectivo(curso, clase)) && !tieneSuscripcion(actor.get())) {
            throw new ErrorApi(HttpStatus.FORBIDDEN, "Solo suscriptores", "Esta clase es solo para suscriptores.");
        }
    }

    /**
     * ¿Tiene acceso al curso entero (lo que no es de una clase, como la reunión)? Sin sesión, nunca; en un
     * borrador, su profesor o un ADMIN; si el curso es SUSCRIPTORES, hace falta suscripción.
     */
    boolean tieneAccesoAlCurso(FilaCurso curso, Optional<Actor> actor) {
        if (actor.isEmpty() || !puedeVerCurso(curso, actor)) return false;
        if (!curso.publicado()) return true; // solo llega aquí su profesor o un ADMIN
        return !"SUSCRIPTORES".equals(curso.acceso()) || tieneSuscripcion(actor.get());
    }

    /** El acceso de la clase si lo tiene; si no, el del curso. */
    static String accesoEfectivo(FilaCurso curso, FilaClase clase) {
        return clase.acceso() != null ? clase.acceso() : curso.acceso();
    }

    /**
     * Punto de enchufe de las suscripciones. Todavía no existen: toda cuenta con sesión puede ver todo.
     */
    boolean tieneSuscripcion(Actor actor) {
        return true;
    }
}
