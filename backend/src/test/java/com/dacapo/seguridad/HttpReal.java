package com.dacapo.seguridad;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;

/** Peticiones de verdad contra el Tomcat de la prueba (MockMvc no pasa por la compresión ni por el proxy). */
final class HttpReal {

    private static final HttpClient HTTP = HttpClient.newHttpClient();

    private HttpReal() {}

    static HttpResponse<byte[]> get(int puerto, String ruta, String... cabeceras) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + puerto + ruta)).GET();
        if (cabeceras.length > 0) b.headers(cabeceras);
        return HTTP.send(b.build(), HttpResponse.BodyHandlers.ofByteArray());
    }

    /** Un ingreso con un correo nuevo y una contraseña que no vale: 401, o 429 si la IP ya se pasó. */
    static int ingresoFallido(int puerto, String... cabeceras) throws Exception {
        String cuerpo = "{\"correo\":\"nadie-" + UUID.randomUUID().toString().substring(0, 8)
                + "@dacapo.test\",\"clave\":\"No-vale-" + UUID.randomUUID() + "\"}";
        var b = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + puerto + "/api/auth/ingresar"))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(cuerpo));
        if (cabeceras.length > 0) b.headers(cabeceras);
        return HTTP.send(b.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
    }
}
