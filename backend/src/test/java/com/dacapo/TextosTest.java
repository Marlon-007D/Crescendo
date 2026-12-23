package com.dacapo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import com.dacapo.seguridad.GooglePropiedades;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

class TextosTest {

    @Test
    void quitaSoloLasBarrasDelFinal() {
        assertThat(Textos.sinBarrasFinales("https://a.example/")).isEqualTo("https://a.example");
        assertThat(Textos.sinBarrasFinales("https://a.example///")).isEqualTo("https://a.example");
        assertThat(Textos.sinBarrasFinales("https://a.example/storage/v1/s3/")).isEqualTo("https://a.example/storage/v1/s3");
        assertThat(Textos.sinBarrasFinales("https://a.example")).isEqualTo("https://a.example");
        assertThat(Textos.sinBarrasFinales("/")).isEmpty();
        assertThat(Textos.sinBarrasFinales("")).isEmpty();
    }

    @Test
    void daLoMismoQueLaExpresionAnteriorEnTextosRecortados() {
        List<String> casos = List.of("", "/", "//", "a", "a/", "a//", "/a", "/a/", "a/b", "a/b/", "a//b//", "https://x.example:9000/",
                "http://localhost:9000", "ñ/", "a/ /", "a/\t/", "/ a /", "a\\/", "a/\\", "?/", "#/");
        for (String c : casos) {
            String recortado = c.strip();
            assertThat(Textos.sinBarrasFinales(recortado)).as(c).isEqualTo(quitandoDeUnaEnUna(recortado));
        }
    }

    /**
     * Referencia escrita a mano de lo que hacía {@code replaceAll("/+$", "")} sobre un texto ya recortado (sin salto de
     * línea final, que es lo único en lo que "$" se distingue del fin del texto): mientras acabe en barra, quita una.
     * Sin expresión regular y sin compartir código con {@link Textos}; es cuadrática, así que solo para textos cortos.
     */
    private static String quitandoDeUnaEnUna(String s) {
        String r = s;
        while (r.endsWith("/")) r = r.substring(0, r.length() - 1);
        return r;
    }

    @Test
    void tiempoLinealConMuchasBarrasQueNoAcabanElTexto() {
        // con "/+$", 100 000 barras seguidas de otro carácter cuestan del orden de n² pasos
        String largo = "/".repeat(100_000) + "x";
        String r = assertTimeoutPreemptively(Duration.ofSeconds(2), () -> Textos.sinBarrasFinales(largo));
        assertThat(r).isEqualTo(largo);
        String todoBarras = "/".repeat(100_000);
        assertThat(assertTimeoutPreemptively(Duration.ofSeconds(2), () -> Textos.sinBarrasFinales("a" + todoBarras))).isEqualTo("a");
    }

    @Test
    void elOrigenDeGoogleSeGuardaSinBarrasFinales() {
        assertThat(new GooglePropiedades(null, null, " http://localhost:4200// ").frontendUrl()).isEqualTo("http://localhost:4200");
        assertThat(new GooglePropiedades(null, null, null).frontendUrl()).isEmpty();
    }
}
