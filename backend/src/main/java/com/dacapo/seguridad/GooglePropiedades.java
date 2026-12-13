package com.dacapo.seguridad;

import com.dacapo.Textos;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Ingreso con Google (prefijo "dacapo.google"). Sin DACAPO_GOOGLE_CLIENT_ID y DACAPO_GOOGLE_CLIENT_SECRET
 * queda desactivado y el resto del backend funciona igual.
 *
 * @param frontendUrl origen de la web a la que se vuelve tras Google (DACAPO_FRONTEND_URL); vacío =
 *                    mismo dominio que la API
 */
@ConfigurationProperties("dacapo.google")
public record GooglePropiedades(String clientId, String clientSecret, String frontendUrl) {

    public GooglePropiedades {
        frontendUrl = frontendUrl == null ? "" : Textos.sinBarrasFinales(frontendUrl.strip());
        if (!frontendUrl.isEmpty() && !frontendUrl.matches("https?://[^/\\s?#]+")) {
            throw new IllegalStateException("DACAPO_FRONTEND_URL debe ser un origen como http://localhost:4200 (sin ruta).");
        }
    }

    public boolean activo() {
        return clientId != null && !clientId.isBlank() && clientSecret != null && !clientSecret.isBlank();
    }

    /** URL de una ruta de la web, p. ej. enFrontend("/auth/google/listo"). */
    public String enFrontend(String ruta) {
        return frontendUrl + ruta;
    }

    @Override
    public String toString() {
        return "GooglePropiedades[activo=" + activo() + ", clientSecret=***, frontendUrl=" + frontendUrl + "]";
    }
}
