package com.dacapo.archivos;

import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Elige el almacén por DACAPO_ALMACEN: local (por defecto) o s3. */
@Configuration
class AlmacenConfig {

    private static final Logger log = LoggerFactory.getLogger(AlmacenConfig.class);

    @Bean
    Almacen almacen(ArchivosPropiedades p, Clock reloj, ObjectProvider<ClienteS3> otroCliente) {
        if (p.almacen().equals(ArchivosPropiedades.ALMACEN_S3)) {
            log.info("Archivos de material en un almacén S3 (bucket {})", p.s3().bucket());
            // las pruebas ponen un doble en memoria; en marcha, el cliente HTTP firmado
            return new AlmacenS3(otroCliente.getIfAvailable(() -> new ClienteS3Http(p.s3(), reloj)));
        }
        log.info("Archivos de material en disco");
        return new AlmacenLocal(p.directorio());
    }
}
