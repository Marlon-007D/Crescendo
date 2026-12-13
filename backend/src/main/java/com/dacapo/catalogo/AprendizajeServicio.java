package com.dacapo.catalogo;

import com.dacapo.catalogo.Contenido.FilaClase;
import com.dacapo.catalogo.Contenido.FilaCurso;
import com.dacapo.catalogo.Edicion.ClaseRef;
import com.dacapo.catalogo.Edicion.Continuar;
import com.dacapo.catalogo.Edicion.CursoIniciado;
import com.dacapo.catalogo.Edicion.EstadoProgreso;
import com.dacapo.catalogo.Edicion.InstrumentoRef;
import com.dacapo.catalogo.Edicion.MiAprendizaje;
import com.dacapo.catalogo.Edicion.UltimaVista;
import com.dacapo.catalogo.Progresos.Vista;
import com.dacapo.cuentas.Actores;
import com.dacapo.cuentas.Actores.Actor;
import com.dacapo.web.ErrorApi;
import com.dacapo.web.NoEncontrado;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

/** Progreso del estudiante: marcar clases como vistas y el resumen de /mi-aprendizaje. */
@Service
class AprendizajeServicio {

    private final Contenido contenido;
    private final Progresos progresos;
    private final PermisoDeContenido permiso;
    private final Actores actores;
    private final Clock reloj;

    AprendizajeServicio(Contenido contenido, Progresos progresos, PermisoDeContenido permiso, Actores actores, Clock reloj) {
        this.contenido = contenido;
        this.progresos = progresos;
        this.permiso = permiso;
        this.actores = actores;
        this.reloj = reloj;
    }

    /** Solo clases que la cuenta puede ver, de cursos publicados (la vista previa de un borrador no cuenta). */
    EstadoProgreso marcar(Jwt jwt, String claseId, boolean vista) {
        Actor a = cuenta(jwt);
        FilaClase clase = contenido.clase(claseId).orElseThrow(() -> new NoEncontrado("No existe la clase «%s».".formatted(claseId)));
        FilaCurso curso = contenido.curso(clase.cursoId()).orElseThrow();
        List<FilaClase> delCurso = contenido.clasesDe(List.of(curso.id()));
        permiso.exigirVerClase(curso, clase, delCurso.getFirst(), Optional.of(a));
        if (!curso.publicado()) {
            throw new ErrorApi(HttpStatus.CONFLICT, "No permitido", "Las clases de un curso sin publicar no cuentan como vistas.");
        }
        if (vista) progresos.marcar(a.id(), claseId, reloj.instant());
        else progresos.desmarcar(a.id(), claseId);
        List<String> vistas = progresos.vistasEn(a.id(), List.of(curso.id()));
        return new EstadoProgreso(claseId, vista, vistas, delCurso.size(), porcentaje(vistas.size(), delCurso.size()));
    }

    MiAprendizaje miAprendizaje(Jwt jwt) {
        Actor a = cuenta(jwt);
        // lo visto, lo más reciente primero: el orden de los cursos es el de su última actividad
        Map<String, List<Vista>> porCurso = new LinkedHashMap<>();
        for (Vista v : progresos.deUsuario(a.id())) porCurso.computeIfAbsent(v.cursoId(), k -> new ArrayList<>()).add(v);
        if (porCurso.isEmpty()) return new MiAprendizaje(null, List.of());

        Map<String, List<FilaClase>> clases = new LinkedHashMap<>();
        for (FilaClase k : contenido.clasesDe(List.copyOf(porCurso.keySet()))) {
            clases.computeIfAbsent(k.cursoId(), x -> new ArrayList<>()).add(k);
        }
        List<CursoIniciado> cursos = new ArrayList<>();
        Continuar continuar = null;
        for (var e : porCurso.entrySet()) {
            FilaCurso c = contenido.curso(e.getKey()).orElse(null);
            List<FilaClase> suyas = clases.getOrDefault(e.getKey(), List.of());
            if (c == null || !c.publicado() || suyas.isEmpty()) continue;
            Set<String> vistas = new HashSet<>();
            e.getValue().forEach(v -> vistas.add(v.claseId()));
            Vista ultima = e.getValue().getFirst();
            FilaClase ultimaClase = suyas.stream().filter(k -> k.id().equals(ultima.claseId())).findFirst().orElseThrow();
            FilaClase proxima = suyas.stream().filter(k -> !vistas.contains(k.id())).findFirst().orElse(null);
            InstrumentoRef instrumento = new InstrumentoRef(c.instrumento(), c.instrumentoNombre());
            cursos.add(new CursoIniciado(c.id(), c.titulo(), c.nivel(), instrumento, suyas.size(), vistas.size(),
                    porcentaje(vistas.size(), suyas.size()), proxima == null,
                    new UltimaVista(ultimaClase.id(), ultimaClase.titulo(), ultima.cuando()),
                    proxima == null ? null : new ClaseRef(proxima.id(), proxima.titulo())));
            if (continuar == null && proxima != null) {
                continuar = new Continuar(proxima.id(), proxima.titulo(), c.id(), c.titulo(), instrumento);
            }
        }
        return new MiAprendizaje(continuar, cursos);
    }

    private Actor cuenta(Jwt jwt) {
        return actores.activo(jwt).orElseThrow(
                () -> new ErrorApi(HttpStatus.UNAUTHORIZED, "Necesitas ingresar", "La cuenta ya no existe o está desactivada."));
    }

    /** Hacia abajo: el 100 % solo cuando están todas. */
    static int porcentaje(int vistas, int total) {
        return total == 0 ? 0 : (int) ((long) vistas * 100 / total);
    }
}
