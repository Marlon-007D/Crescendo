package com.dacapo.archivos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.time.Clock;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * El cliente S3 por HTTP de verdad contra un bucket falso en 127.0.0.1 (el servidor HTTP del JDK): sin red
 * externa, sin Docker y sin credenciales reales. Comprueba que firma, sube, baja y borra, y cómo trata los
 * códigos de error sin copiar la respuesta del servicio.
 */
class ClienteS3ServidorLocalTest {

    private HttpServer servidor;
    private final Map<String, byte[]> bucket = new ConcurrentHashMap<>();
    private final Map<String, String> ultimas = new ConcurrentHashMap<>();
    private volatile int forzar;
    private ClienteS3Http cliente;

    @BeforeEach
    void arrancar() throws IOException {
        servidor = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        servidor.createContext("/", x -> {
            String clave = x.getRequestURI().getPath();
            ultimas.put("authorization", String.valueOf(x.getRequestHeaders().getFirst("Authorization")));
            ultimas.put("content-type", String.valueOf(x.getRequestHeaders().getFirst("Content-Type")));
            if (forzar != 0) {
                byte[] error = "<Error><Message>detalle interno del servicio</Message></Error>".getBytes();
                x.sendResponseHeaders(forzar, error.length);
                x.getResponseBody().write(error);
                x.close();
                return;
            }
            switch (x.getRequestMethod()) {
                case "PUT" -> {
                    bucket.put(clave, x.getRequestBody().readAllBytes());
                    x.sendResponseHeaders(200, -1);
                }
                case "GET" -> {
                    byte[] d = bucket.get(clave);
                    if (d == null) {
                        x.sendResponseHeaders(404, -1);
                    } else {
                        x.sendResponseHeaders(200, d.length);
                        x.getResponseBody().write(d);
                    }
                }
                case "DELETE" -> {
                    bucket.remove(clave);
                    x.sendResponseHeaders(204, -1);
                }
                default -> x.sendResponseHeaders(405, -1);
            }
            x.close();
        });
        servidor.start();
        String endpoint = "http://127.0.0.1:" + servidor.getAddress().getPort() + "/storage/v1/s3";
        cliente = new ClienteS3Http(new ArchivosPropiedades.S3(endpoint, "materiales", "auto", "ACCESO-FALSO", "SECRETA-FALSA"),
                Clock.systemUTC());
    }

    @AfterEach
    void parar() {
        servidor.stop(0);
    }

    @Test
    void subeBajaYBorraFirmado() throws Exception {
        byte[] datos = "%PDF-1.4\n".getBytes();
        cliente.subir("materiales/a.pdf", datos, "application/pdf");
        assertThat(bucket).containsKey("/storage/v1/s3/materiales/materiales/a.pdf");
        assertThat(ultimas.get("authorization")).startsWith("AWS4-HMAC-SHA256 Credential=ACCESO-FALSO/")
                .doesNotContain("SECRETA-FALSA");
        assertThat(ultimas.get("content-type")).isEqualTo("application/pdf");

        try (InputStream in = cliente.bajar("materiales/a.pdf").orElseThrow()) {
            assertThat(in.readAllBytes()).isEqualTo(datos);
        }
        cliente.borrar("materiales/a.pdf");
        assertThat(bucket).isEmpty();
        assertThat(cliente.bajar("materiales/a.pdf")).isEmpty();
        cliente.borrar("materiales/a.pdf"); // borrar lo que no está no es un error
    }

    @Test
    void losErroresDicenElCodigoPeroNoLaRespuesta() {
        forzar = 403;
        assertThatThrownBy(() -> cliente.subir("materiales/b.pdf", new byte[] {1}, "application/pdf"))
                .isInstanceOf(IOException.class).hasMessage("El almacén S3 respondió 403 a PUT");
        assertThatThrownBy(() -> cliente.bajar("materiales/b.pdf"))
                .hasMessage("El almacén S3 respondió 403 a GET").hasMessageNotContaining("detalle interno");
        forzar = 500;
        assertThatThrownBy(() -> cliente.borrar("materiales/b.pdf")).hasMessage("El almacén S3 respondió 500 a DELETE");
    }
}
