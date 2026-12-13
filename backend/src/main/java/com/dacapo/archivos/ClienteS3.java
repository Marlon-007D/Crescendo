package com.dacapo.archivos;

import java.io.IOException;
import java.io.InputStream;
import java.util.Optional;

/**
 * Lo mínimo que el almacén necesita de un servicio S3: subir, bajar y borrar un objeto del bucket.
 * En producción, {@link ClienteS3Http}; en las pruebas, un doble en memoria (sin red ni Docker).
 */
public interface ClienteS3 {

    void subir(String clave, byte[] datos, String tipo) throws IOException;

    /** El contenido del objeto; vacío si no existe (404). Quien lo recibe lo cierra. */
    Optional<InputStream> bajar(String clave) throws IOException;

    /** Borra el objeto; si no existe no es un error. */
    void borrar(String clave) throws IOException;
}
