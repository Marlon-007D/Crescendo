package com.dacapo;

import com.dacapo.ComprobacionProduccion.ConfiguracionIncompleta;
import org.springframework.boot.diagnostics.AbstractFailureAnalyzer;
import org.springframework.boot.diagnostics.FailureAnalysis;

/** El aviso al no arrancar por falta de variables: claro, sin traza y sin ningún valor. */
public class FallaConfiguracion extends AbstractFailureAnalyzer<ConfiguracionIncompleta> {

    @Override
    protected FailureAnalysis analyze(Throwable raiz, ConfiguracionIncompleta e) {
        var sb = new StringBuilder("El perfil prod no puede arrancar:");
        e.problemas().forEach(p -> sb.append("\n  - ").append(p));
        return new FailureAnalysis(sb.toString(),
                "Corrige esas variables de entorno en el servicio (docs/despliegue.md) y vuelve a arrancar.", null);
    }
}
