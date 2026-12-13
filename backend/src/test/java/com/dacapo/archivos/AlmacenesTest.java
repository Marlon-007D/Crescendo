package com.dacapo.archivos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dacapo.web.ErrorApi;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.mock.web.MockMultipartFile;

/** Archivos con cada almacén: la misma validación y el mismo resultado en disco y en S3 (con el doble). */
class AlmacenesTest {

    private static final byte[] PDF = "%PDF-1.4\n% prueba\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    @TempDir Path carpeta;

    private static ArchivosPropiedades propiedades() {
        return new ArchivosPropiedades(null, null, null, null, null);
    }

    @Test
    void enDiscoGuardaLeeYBorra() throws Exception {
        var archivos = new Archivos(propiedades(), new AlmacenLocal(carpeta));
        Archivos.Guardado g = archivos.guardar(new MockMultipartFile("archivo", "tema.pdf", "text/plain", PDF));

        assertThat(g.ruta()).matches("[0-9a-f-]{36}\\.pdf");
        assertThat(g.tipo()).isEqualTo(Archivos.Tipo.PDF);
        assertThat(Files.readAllBytes(carpeta.resolve(g.ruta()))).isEqualTo(PDF);
        try (var s = Files.list(carpeta)) {
            assertThat(s.count()).isEqualTo(1); // sin temporales sueltos
        }
        assertThat(contenido(archivos.leer(g.ruta()).orElseThrow())).isEqualTo(PDF);

        archivos.borrar(java.util.List.of(g.ruta()));
        assertThat(carpeta.resolve(g.ruta())).doesNotExist();
        assertThat(archivos.leer(g.ruta())).isEmpty();
    }

    @Test
    void enS3GuardaConPrefijoYTipoLeeYBorra() throws Exception {
        var cliente = new ClienteS3EnMemoria();
        var archivos = new Archivos(propiedades(), new AlmacenS3(cliente));
        Archivos.Guardado g = archivos.guardar(new MockMultipartFile("archivo", "tema.pdf", "image/png", PDF));

        var objeto = cliente.objetos.get("materiales/" + g.ruta());
        assertThat(objeto).isNotNull();
        assertThat(objeto.datos()).isEqualTo(PDF);
        assertThat(objeto.tipo()).isEqualTo("application/pdf"); // el comprobado, no el que dijo el navegador
        assertThat(contenido(archivos.leer(g.ruta()).orElseThrow())).isEqualTo(PDF);

        archivos.borrar(java.util.List.of(g.ruta()));
        assertThat(cliente.objetos).isEmpty();
        assertThat(archivos.leer(g.ruta())).isEmpty();
    }

    @Test
    void laValidacionEsLaMismaConCualquierAlmacen() {
        var cliente = new ClienteS3EnMemoria();
        var archivos = new Archivos(propiedades(), new AlmacenS3(cliente));
        byte[] html = "<html><script>alert(1)</script>".getBytes(StandardCharsets.UTF_8);
        assertThatThrownBy(() -> archivos.guardar(new MockMultipartFile("archivo", "falso.pdf", "application/pdf", html)))
                .isInstanceOf(ErrorApi.class).hasMessageContaining("PDF, PNG, JPG o MP3");
        assertThat(cliente.objetos).isEmpty();
        // nombres que no son los generados: ni se leen ni se borran
        assertThatThrownBy(() -> archivos.leer("../secreto.pdf")).isInstanceOf(IllegalArgumentException.class);
        archivos.borrar(java.util.List.of("../secreto.pdf"));
    }

    @Test
    void elAlmacenLocalNoSaleDeSuCarpeta() {
        var local = new AlmacenLocal(carpeta);
        assertThatThrownBy(() -> local.leer("../fuera.pdf")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> local.borrar("sub/dentro.pdf")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void s3SinVariablesNoArrancaYNoEnsenaValores() {
        assertThatThrownBy(() -> new ArchivosPropiedades("s3", null, null,
                new ArchivosPropiedades.S3("https://r2.example", null, "auto", "VALOR-ACCESO", null), null))
                .hasMessage("Con DACAPO_ALMACEN=s3 faltan: DACAPO_S3_BUCKET, DACAPO_S3_CLAVE_SECRETA.")
                .hasMessageNotContaining("VALOR-ACCESO");
        assertThatThrownBy(() -> new ArchivosPropiedades("ftp", null, null, null, null))
                .hasMessageContaining("\"local\" o \"s3\"");
        assertThatThrownBy(() -> new ArchivosPropiedades("s3", null, null,
                new ArchivosPropiedades.S3("http://r2.example", "b", "auto", "a", "s"), null))
                .hasMessageContaining("https://");
    }

    private static byte[] contenido(Resource r) throws Exception {
        try (InputStream in = r.getInputStream()) {
            return in.readAllBytes();
        }
    }
}
