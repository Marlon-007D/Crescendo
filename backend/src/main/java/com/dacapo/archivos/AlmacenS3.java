package com.dacapo.archivos;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;

/**
 * Almacén en un servicio compatible con S3 (DACAPO_ALMACEN=s3): Cloudflare R2, Supabase Storage u otro.
 * El bucket es privado: los archivos se leen desde el backend, que comprueba permisos en cada descarga.
 * Las claves de los objetos llevan el prefijo "materiales/".
 */
public class AlmacenS3 implements Almacen {

    static final String PREFIJO = "materiales/";

    private final ClienteS3 cliente;

    public AlmacenS3(ClienteS3 cliente) {
        this.cliente = cliente;
    }

    @Override
    public void guardar(String ruta, Path contenido, long tamano, String tipo) throws IOException {
        // como mucho 20 MB (dacapo.archivos.maximo): cabe en memoria y así se firma con el hash del contenido
        cliente.subir(PREFIJO + ruta, Files.readAllBytes(contenido), tipo);
    }

    @Override
    public Optional<Resource> leer(String ruta) throws IOException {
        return cliente.bajar(PREFIJO + ruta).map(InputStreamResource::new);
    }

    @Override
    public void borrar(String ruta) throws IOException {
        cliente.borrar(PREFIJO + ruta);
    }
}
