package com.dacapo.cuentas;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Fortaleza mínima: al menos 12 caracteres y como mucho 72 bytes (límite de BCrypt: por encima, al
 * comparar, los bytes de más se ignoran sin avisar). Sin reglas de mayúsculas ni símbolos; no puede
 * contener el correo ni estar en la lista de contraseñas comunes (claves-comunes.txt).
 */
@Component
class ValidadorClave {

    static final int MIN_CARACTERES = 12;
    static final int MAX_BYTES = 72;

    private final Set<String> comunes;

    ValidadorClave() throws IOException {
        try (InputStream in = getClass().getResourceAsStream("/claves-comunes.txt")) {
            comunes = new String(in.readAllBytes(), StandardCharsets.UTF_8).lines()
                    .map(String::strip)
                    .filter(l -> !l.isEmpty() && !l.startsWith("#"))
                    .map(l -> l.toLowerCase(Locale.ROOT))
                    .collect(Collectors.toUnmodifiableSet());
        }
    }

    static boolean demasiadoLarga(String clave) {
        return clave.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES;
    }

    /** El motivo por el que no vale, o vacío si vale. */
    Optional<String> problema(String clave, String correo) {
        if (clave == null || clave.isEmpty()) return Optional.of("Escribe una contraseña.");
        if (clave.codePointCount(0, clave.length()) < MIN_CARACTERES) {
            return Optional.of("La contraseña debe tener al menos " + MIN_CARACTERES + " caracteres.");
        }
        if (demasiadoLarga(clave)) {
            return Optional.of("La contraseña no puede pasar de " + MAX_BYTES
                    + " bytes (unos 72 caracteres; las letras con tilde y la ñ cuentan doble).");
        }
        String minusculas = clave.toLowerCase(Locale.ROOT);
        if (correo != null) {
            String usuario = correo.contains("@") ? correo.substring(0, correo.indexOf('@')) : correo;
            if (usuario.length() >= 3 && minusculas.contains(usuario.toLowerCase(Locale.ROOT))) {
                return Optional.of("La contraseña no puede contener tu correo.");
            }
        }
        if (comunes.contains(minusculas)) return Optional.of("Esa contraseña es demasiado común: elige otra.");
        return Optional.empty();
    }
}
