package com.dacapo.archivos;

import java.nio.file.Path;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;

/**
 * Dónde se guardan los archivos que sube el profesorado y cuánto pueden ocupar (prefijo "dacapo.archivos").
 *
 * @param directorio carpeta en disco; fuera de git (./almacen por defecto)
 * @param maximo     tamaño máximo de un archivo; spring.servlet.multipart tiene que admitir algo más
 */
@ConfigurationProperties("dacapo.archivos")
public record ArchivosPropiedades(Path directorio, DataSize maximo) {

    public ArchivosPropiedades {
        directorio = directorio == null ? Path.of("almacen") : directorio;
        maximo = maximo == null ? DataSize.ofMegabytes(20) : maximo;
    }
}
