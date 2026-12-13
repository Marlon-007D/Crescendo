package com.dacapo.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

/** El registro de errores no previstos no copia los mensajes de la base (pueden llevar correos). */
class ManejoErroresTest {

    @Test
    void lasExcepcionesDeLaBaseVanSinMensaje() {
        var e = new DataIntegrityViolationException("duplicate key: Key (correo)=(ana@example.org) already exists",
                new SQLException("Key (correo)=(ana@example.org) already exists"));
        Throwable limpia = ManejoErrores.paraElRegistro(e);
        assertThat(limpia.getMessage()).doesNotContain("ana@example.org").contains("DataIntegrityViolationException");
        assertThat(limpia.getCause().getMessage()).doesNotContain("ana@example.org").contains("SQLException");
        assertThat(limpia.getStackTrace()).isEqualTo(e.getStackTrace());
    }

    @Test
    void lasDemasQuedanIgual() {
        var e = new IllegalStateException("estado raro");
        assertThat(ManejoErrores.paraElRegistro(e)).isSameAs(e);
    }
}
