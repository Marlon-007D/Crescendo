package com.dacapo.seguridad;

import java.time.Duration;
import java.util.Base64;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Propiedades de cuentas y sesiones (prefijo "dacapo.seguridad" en application.yml).
 * Si falta algo imprescindible, el backend no arranca y dice qué falta (nunca muestra el valor).
 */
@ConfigurationProperties("dacapo.seguridad")
public record SeguridadPropiedades(Jwt jwt, Cookie cookie, Ingreso ingreso, Registro registro, Admin admin) {

    /**
     * @param secreto    DACAPO_JWT_SECRETO: base64 de al menos 32 bytes aleatorios (HS256)
     * @param acceso     duración del token de acceso (DACAPO_JWT_ACCESO, 15 min por defecto)
     * @param renovacion duración del token de renovación (DACAPO_JWT_RENOVACION, 14 días por defecto)
     * @param emisor     valor de "iss" en los tokens
     */
    public record Jwt(String secreto, Duration acceso, Duration renovacion, String emisor) {

        public Jwt {
            if (secreto == null || secreto.isBlank()) {
                throw new IllegalStateException(
                        "Falta DACAPO_JWT_SECRETO (base64 de al menos 32 bytes aleatorios): el backend no arranca sin él.");
            }
            byte[] bytes;
            try {
                bytes = Base64.getDecoder().decode(secreto.trim());
            } catch (IllegalArgumentException e) {
                throw new IllegalStateException("DACAPO_JWT_SECRETO no es base64 válido.");
            }
            if (bytes.length < 32) {
                throw new IllegalStateException(
                        "DACAPO_JWT_SECRETO es demasiado corto: hacen falta al menos 32 bytes (tiene " + bytes.length + ").");
            }
        }

        public SecretKey clave() {
            return new SecretKeySpec(Base64.getDecoder().decode(secreto.trim()), "HmacSHA256");
        }

        @Override
        public String toString() {
            return "Jwt[secreto=***, acceso=" + acceso + ", renovacion=" + renovacion + ", emisor=" + emisor + "]";
        }
    }

    /**
     * Cookie del token de renovación: httpOnly siempre; Secure y SameSite por perfil.
     * SameSite=None no se admite: haría falta protección CSRF (ver README).
     */
    public record Cookie(String nombre, String ruta, String sameSite, boolean secure) {

        public Cookie {
            if (!"Strict".equalsIgnoreCase(sameSite) && !"Lax".equalsIgnoreCase(sameSite)) {
                throw new IllegalStateException("dacapo.seguridad.cookie.same-site debe ser Strict o Lax (es \"" + sameSite
                        + "\"). None no se admite: con dominios distintos haría falta protección CSRF.");
            }
        }
    }

    /** Límite de ingresos fallidos por correo y por IP dentro de la ventana. */
    public record Ingreso(int maxPorCorreo, int maxPorIp, Duration ventana) {}

    /** Límite de registros por IP dentro de la ventana. */
    public record Registro(int maxPorIp, Duration ventana) {}

    /** Primer ADMIN: solo se usa al arrancar si no existe ninguno (ver AdminInicial). */
    public record Admin(String correo, String clave) {

        @Override
        public String toString() {
            return "Admin[correo=" + (correo == null || correo.isBlank() ? "-" : "***") + ", clave=***]";
        }
    }
}
