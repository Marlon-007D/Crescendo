package com.dacapo.catalogo;

import com.dacapo.catalogo.Edicion.CursoFila;
import com.dacapo.catalogo.Edicion.ResumenAdmin;
import com.dacapo.catalogo.Edicion.Semana;
import com.dacapo.catalogo.Edicion.UsuariosPorRol;
import com.dacapo.cuentas.Actores;
import com.dacapo.cuentas.Actores.Actor;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Panel del admin, parte de contenido: el resumen (solo cifras, ningún dato de nadie) y la lista de
 * todos los cursos con su profesor (solo el nombre) y estado. Para despublicar se usa
 * PATCH /api/profesor/cursos/{id}/estado, donde un ADMIN puede con cualquier curso.
 */
@RestController
@RequestMapping("/api/admin")
class AdminContenidoControlador {

    private final Actores actores;
    private final Contenido contenido;
    private final Progresos progresos;
    private final ProfesorServicio profesor;
    private final JdbcClient db;
    private final Clock reloj;

    AdminContenidoControlador(Actores actores, Contenido contenido, Progresos progresos, ProfesorServicio profesor,
            JdbcClient db, Clock reloj) {
        this.actores = actores;
        this.contenido = contenido;
        this.progresos = progresos;
        this.profesor = profesor;
        this.db = db;
        this.reloj = reloj;
    }

    @GetMapping("/resumen")
    ResumenAdmin resumen(@AuthenticationPrincipal Jwt jwt) {
        admin(jwt);
        Instant ahora = reloj.instant();
        UsuariosPorRol usuarios = db.sql("""
                SELECT count(*) FILTER (WHERE rol = 'ESTUDIANTE' AND activo),
                       count(*) FILTER (WHERE rol = 'PROFESOR' AND activo),
                       count(*) FILTER (WHERE rol = 'ADMIN' AND activo),
                       count(*) FILTER (WHERE NOT activo)
                FROM usuario
                """).query((rs, n) -> new UsuariosPorRol(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4))).single();
        long[] cursos = db.sql("""
                SELECT count(*) FILTER (WHERE estado = 'PUBLICADO'), count(*) FILTER (WHERE estado = 'BORRADOR') FROM curso
                """).query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)}).single();
        long clases = db.sql("SELECT count(*) FROM clase").query(Long.class).single();
        // las 8 semanas (lunes a domingo, en UTC) que acaban en la actual, con cero las que no tuvieron registros
        List<Semana> semanas = db.sql("""
                SELECT s.desde::date AS desde, count(u.id) AS registros
                FROM generate_series(date_trunc('week', (:ahora AT TIME ZONE 'UTC')) - interval '7 weeks',
                                     date_trunc('week', (:ahora AT TIME ZONE 'UTC')), interval '1 week') AS s(desde)
                LEFT JOIN usuario u ON u.creado_en AT TIME ZONE 'UTC' >= s.desde
                                   AND u.creado_en AT TIME ZONE 'UTC' < s.desde + interval '1 week'
                GROUP BY s.desde ORDER BY s.desde
                """).param("ahora", Contenido.sql(ahora))
                .query((rs, n) -> new Semana(rs.getObject("desde", LocalDate.class), rs.getLong("registros"))).list();
        return new ResumenAdmin(usuarios, cursos[0], cursos[1], clases,
                progresos.vistasDesde(ahora.minus(Duration.ofDays(7))),
                progresos.vistasDesde(ahora.minus(Duration.ofDays(30))), semanas);
    }

    @GetMapping("/cursos")
    List<CursoFila> cursos(@AuthenticationPrincipal Jwt jwt) {
        admin(jwt);
        return profesor.filas(contenido.todosLosCursos());
    }

    /** ADMIN activo según la base, aunque el token ya lo diga (SeguridadConfig). */
    private Actor admin(Jwt jwt) {
        return actores.activo(jwt).filter(Actor::esAdmin).orElseThrow(ProfesorServicio::sinPermiso);
    }
}
