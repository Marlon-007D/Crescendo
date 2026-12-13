package com.dacapo.seguridad;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.Base64;
import org.junit.jupiter.api.Test;

/** El backend se niega a arrancar con una configuración insegura, y nunca muestra el secreto. */
class SeguridadPropiedadesTest {

    private static final Duration Q = Duration.ofMinutes(15);

    @Test
    void sinSecretoNoArranca() {
        assertThatThrownBy(() -> new SeguridadPropiedades.Jwt(null, Q, Q, "dacapo"))
                .hasMessageContaining("Falta DACAPO_JWT_SECRETO");
        assertThatThrownBy(() -> new SeguridadPropiedades.Jwt("  ", Q, Q, "dacapo"))
                .hasMessageContaining("Falta DACAPO_JWT_SECRETO");
    }

    @Test
    void secretoCortoONoBase64NoArranca() {
        String corto = Base64.getEncoder().encodeToString(new byte[31]);
        assertThatThrownBy(() -> new SeguridadPropiedades.Jwt(corto, Q, Q, "dacapo"))
                .hasMessageContaining("al menos 32 bytes").hasMessageNotContaining(corto);
        assertThatThrownBy(() -> new SeguridadPropiedades.Jwt("no es base64 ¡", Q, Q, "dacapo"))
                .hasMessageContaining("no es base64");
    }

    @Test
    void elSecretoNoApareceEnToString() {
        String s = Base64.getEncoder().encodeToString(new byte[32]);
        assertThat(new SeguridadPropiedades.Jwt(s, Q, Q, "dacapo").toString()).doesNotContain(s).contains("***");
        assertThat(new SeguridadPropiedades.Admin("a@b.es", "clave-secreta-larga").toString())
                .doesNotContain("clave-secreta-larga").doesNotContain("a@b.es");
    }

    @Test
    void sameSiteNoneNoArranca() {
        assertThatThrownBy(() -> new SeguridadPropiedades.Cookie("c", "/api/auth", "None", true))
                .hasMessageContaining("Strict o Lax");
        new SeguridadPropiedades.Cookie("c", "/api/auth", "Strict", true);
    }
}
