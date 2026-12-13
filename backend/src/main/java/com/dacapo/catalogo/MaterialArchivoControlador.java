package com.dacapo.catalogo;

import com.dacapo.archivos.Archivos;
import com.dacapo.catalogo.Contenido.Archivo;
import com.dacapo.catalogo.Contenido.FilaClase;
import com.dacapo.catalogo.Contenido.FilaCurso;
import com.dacapo.catalogo.Contenido.FilaMaterial;
import com.dacapo.cuentas.Actores;
import com.dacapo.web.NoEncontrado;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Descarga del archivo de un material. Sin sesión a nivel de seguridad (como /api/clases/{id}), pero solo
 * lo baja quien puede ver su clase: PermisoDeContenido decide, igual que para la clase. Siempre como
 * descarga (attachment), con el tipo que se comprobó al subirlo y sin que el navegador lo reinterprete.
 */
@RestController
class MaterialArchivoControlador {

    private final Contenido contenido;
    private final PermisoDeContenido permiso;
    private final Actores actores;
    private final Archivos archivos;

    MaterialArchivoControlador(Contenido contenido, PermisoDeContenido permiso, Actores actores, Archivos archivos) {
        this.contenido = contenido;
        this.permiso = permiso;
        this.actores = actores;
        this.archivos = archivos;
    }

    /** El id es un UUID; si no lo es, o el material no tiene archivo, 404 como uno que no existe. */
    @GetMapping("/api/materiales/{id}/archivo")
    ResponseEntity<Resource> archivo(@PathVariable String id, @AuthenticationPrincipal Jwt jwt) {
        FilaMaterial m = uuid(id).flatMap(contenido::material).filter(x -> x.archivo() != null)
                .orElseThrow(() -> new NoEncontrado("No existe ese archivo."));
        FilaClase clase = contenido.clase(m.claseId()).orElseThrow(() -> new NoEncontrado("No existe ese archivo."));
        FilaCurso curso = contenido.curso(clase.cursoId()).orElseThrow(() -> new NoEncontrado("No existe ese archivo."));
        List<FilaClase> delCurso = contenido.clasesDe(List.of(curso.id()));
        permiso.exigirVerClase(curso, clase, delCurso.getFirst(), actores.activo(jwt));

        Archivo a = m.archivo();
        Resource r = archivos.leer(a.ruta()).orElseThrow(() -> new NoEncontrado("No existe ese archivo."));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(a.tipo()))
                .contentLength(a.tamano())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(a.nombre(), StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .cacheControl(CacheControl.noStore())
                .body(r);
    }

    private static Optional<UUID> uuid(String s) {
        try {
            return Optional.of(UUID.fromString(s));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
