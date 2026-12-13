package com.dacapo.archivos;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/** Doble de pruebas del cliente S3: un bucket en memoria. Sin red, sin Docker y sin credenciales. */
public class ClienteS3EnMemoria implements ClienteS3 {

    public record Objeto(byte[] datos, String tipo) {}

    public final Map<String, Objeto> objetos = new ConcurrentHashMap<>();

    @Override
    public void subir(String clave, byte[] datos, String tipo) {
        objetos.put(clave, new Objeto(datos.clone(), tipo));
    }

    @Override
    public Optional<InputStream> bajar(String clave) {
        return Optional.ofNullable(objetos.get(clave)).map(o -> new ByteArrayInputStream(o.datos()));
    }

    @Override
    public void borrar(String clave) {
        objetos.remove(clave);
    }
}
