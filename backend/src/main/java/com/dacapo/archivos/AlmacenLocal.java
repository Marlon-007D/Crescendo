package com.dacapo.archivos;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Optional;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;

/**
 * Almacén en disco (DACAPO_ALMACEN=local, el de siempre): una carpeta (DACAPO_ARCHIVOS_DIR, por defecto
 * ./almacen, fuera de git). Cada archivo se escribe primero en un temporal de la misma carpeta y se mueve de
 * una vez: nunca queda a medias con su nombre definitivo.
 */
public class AlmacenLocal implements Almacen {

    private final Path directorio;

    public AlmacenLocal(Path directorio) {
        this.directorio = directorio.toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.directorio);
        } catch (IOException e) {
            throw new UncheckedIOException("No se puede crear la carpeta de archivos " + this.directorio, e);
        }
    }

    @Override
    public void guardar(String ruta, Path contenido, long tamano, String tipo) throws IOException {
        Path destino = resolver(ruta);
        Path temporal = Files.createTempFile(directorio, "subida-", ".tmp");
        try {
            Files.copy(contenido, temporal, StandardCopyOption.REPLACE_EXISTING);
            Files.move(temporal, destino, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(temporal);
        }
    }

    @Override
    public Optional<Resource> leer(String ruta) {
        Path p = resolver(ruta);
        return Files.isRegularFile(p) ? Optional.of(new FileSystemResource(p)) : Optional.empty();
    }

    @Override
    public void borrar(String ruta) throws IOException {
        Files.deleteIfExists(resolver(ruta));
    }

    /** Siempre dentro de la carpeta: Archivos ya comprobó el formato del nombre, y aquí se vuelve a mirar. */
    private Path resolver(String ruta) {
        Path p = directorio.resolve(ruta).normalize();
        if (!directorio.equals(p.getParent())) throw new IllegalArgumentException("Ruta de archivo no válida");
        return p;
    }
}
