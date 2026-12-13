package com.dacapo.archivos;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Optional;
import org.springframework.core.io.Resource;

/**
 * Dónde se guardan los bytes de los archivos de material. Lo elige DACAPO_ALMACEN: "local" (disco, por
 * defecto) o "s3" (un servicio compatible con S3, como Cloudflare R2 o Supabase Storage).
 * <p>
 * Solo guarda y devuelve bytes por su nombre. La validación (tipo por contenido, tamaño, nombre aleatorio)
 * la hace {@link Archivos} antes de llamar aquí, y los permisos de descarga los decide el controlador: nunca
 * se dan URLs públicas ni firmadas, todo pasa por el backend.
 */
public interface Almacen {

    /**
     * Guarda el contenido de un archivo temporal ya validado con ese nombre (UUID.extensión).
     *
     * @param tipo tipo MIME comprobado por el contenido
     */
    void guardar(String ruta, Path contenido, long tamano, String tipo) throws IOException;

    /** El archivo para servirlo; vacío si no existe. */
    Optional<Resource> leer(String ruta) throws IOException;

    /** Borra el archivo; si no existe no hace nada. */
    void borrar(String ruta) throws IOException;
}
