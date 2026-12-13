package com.dacapo;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Propiedades propias (prefijo "dacapo" en application.yml).
 *
 * @param aviso aviso que acompaña al catálogo mientras sean datos de prueba; vacío para quitarlo
 * @param cors  orígenes a los que se permite leer la API desde el navegador
 */
@ConfigurationProperties("dacapo")
public record DacapoPropiedades(String aviso, Cors cors) {

    public record Cors(List<String> origenes) {
        public Cors {
            origenes = origenes == null ? List.of() : origenes.stream().filter(o -> !o.isBlank()).toList();
        }
    }

    public DacapoPropiedades {
        cors = cors == null ? new Cors(List.of()) : cors;
    }
}
