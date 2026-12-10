package com.dacapo.web;

import com.dacapo.DacapoPropiedades;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** CORS solo para /api/** y solo de lectura; los orígenes salen de dacapo.cors.origenes. */
@Configuration
class Cors implements WebMvcConfigurer {

    private final DacapoPropiedades propiedades;

    Cors(DacapoPropiedades propiedades) {
        this.propiedades = propiedades;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        var origenes = propiedades.cors().origenes();
        if (origenes.isEmpty()) return; // sin orígenes: ninguna web de otro origen puede leer la API
        registry.addMapping("/api/**")
                .allowedOrigins(origenes.toArray(String[]::new))
                .allowedMethods("GET", "HEAD", "OPTIONS")
                .maxAge(3600);
    }
}
