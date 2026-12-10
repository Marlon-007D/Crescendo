package com.dacapo.cuentas;

import com.dacapo.seguridad.GooglePropiedades;
import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sin credenciales de Google, el botón "Continuar con Google" llega aquí y vuelve a /ingresar con un aviso.
 * Con credenciales, la cadena de Google atiende esta ruta antes y este controlador no se usa.
 */
@RestController
class GoogleNoDisponible {

    private final GooglePropiedades google;

    GoogleNoDisponible(GooglePropiedades google) {
        this.google = google;
    }

    @GetMapping("/oauth2/authorization/google")
    ResponseEntity<Void> volver() {
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(google.enFrontend("/ingresar?error=google-no-disponible")))
                .build();
    }
}
