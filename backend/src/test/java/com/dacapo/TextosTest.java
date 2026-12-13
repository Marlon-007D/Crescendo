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
            assertThat(Textos.sinBarrasFinales(recortado)).as(c).isEqualTo(recortado.replaceAll("/+$", ""));
        }
    }

    @Test
    void tiempoLinealConMuchasBarrasQueNoAcabanElTexto() {
        // con "/+$", 100 000 barras seguidas de otro carácter cuestan del orden de n² pasos
        String largo = "/".repeat(100_000) + "x";
        String r = assertTimeoutPreemptively(Duration.ofSeconds(2), () -> Textos.sinBarrasFinales(largo));
        assertThat(r).isEqualTo(largo);
    }

    @Test
    void elOrigenDeGoogleSeGuardaSinBarrasFinales() {
        assertThat(new GooglePropiedades(null, null, " http://localhost:4200// ").frontendUrl()).isEqualTo("http://localhost:4200");
        assertThat(new GooglePropiedades(null, null, null).frontendUrl()).isEmpty();
    }
}
