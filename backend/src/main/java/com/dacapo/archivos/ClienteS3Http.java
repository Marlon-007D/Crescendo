package com.dacapo.archivos;

import com.dacapo.Textos;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Cliente S3 sobre el HttpClient del JDK, con direcciones de ruta (endpoint/bucket/clave), que es lo que
 * aceptan Cloudflare R2 (https://ID.r2.cloudflarestorage.com) y Supabase Storage
 * (https://PROYECTO.supabase.co/storage/v1/s3). Firma cada petición con SigV4 y el hash real del cuerpo.
 * Los errores dicen el método y el código HTTP, nunca las claves ni la respuesta del servicio.
 */
public class ClienteS3Http implements ClienteS3 {

    private static final Duration ESPERA = Duration.ofSeconds(60);

    private final HttpClient http;
    private final URI base;
    private final String host;
    private final String rutaBase;
    private final FirmaS3 firma;
    private final Clock reloj;

    public ClienteS3Http(ArchivosPropiedades.S3 c, Clock reloj) {
        this(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
                .followRedirects(HttpClient.Redirect.NEVER).build(), c, reloj);
    }

    ClienteS3Http(HttpClient http, ArchivosPropiedades.S3 c, Clock reloj) {
        this.http = http;
        URI endpoint = URI.create(Textos.sinBarrasFinales(c.endpoint().strip()));
        this.base = endpoint;
        this.host = endpoint.getPort() == -1 ? endpoint.getHost() : endpoint.getHost() + ":" + endpoint.getPort();
        String ruta = endpoint.getRawPath() == null ? "" : endpoint.getRawPath();
        this.rutaBase = ruta + "/" + FirmaS3.codificar(c.bucket());
        this.firma = new FirmaS3(c.claveAcceso(), c.claveSecreta(), c.region(), "s3");
        this.reloj = reloj;
    }

    @Override
    public void subir(String clave, byte[] datos, String tipo) throws IOException {
        var extra = new LinkedHashMap<String, String>();
        extra.put("content-type", tipo);
        HttpResponse<Void> r = enviar("PUT", clave, datos, extra, HttpResponse.BodyHandlers.discarding());
        if (r.statusCode() / 100 != 2) throw fallo("PUT", r.statusCode());
    }

    @Override
    public Optional<InputStream> bajar(String clave) throws IOException {
        HttpResponse<InputStream> r = enviar("GET", clave, null, Map.of(), HttpResponse.BodyHandlers.ofInputStream());
        if (r.statusCode() == 200) return Optional.of(r.body());
        r.body().close();
        if (r.statusCode() == 404) return Optional.empty();
        throw fallo("GET", r.statusCode());
    }

    @Override
    public void borrar(String clave) throws IOException {
        HttpResponse<Void> r = enviar("DELETE", clave, null, Map.of(), HttpResponse.BodyHandlers.discarding());
        if (r.statusCode() / 100 != 2 && r.statusCode() != 404) throw fallo("DELETE", r.statusCode());
    }

    /** La petición firmada (visible para las pruebas de la firma y de la dirección). */
    HttpRequest peticion(String metodo, String clave, byte[] cuerpo, Map<String, String> extra) {
        String ruta = rutaBase + "/" + Arrays.stream(clave.split("/", -1)).map(FirmaS3::codificar)
                .collect(Collectors.joining("/"));
        String hash = cuerpo == null ? FirmaS3.SIN_CUERPO : FirmaS3.sha256(cuerpo);
        Instant ahora = reloj.instant();
        var firmadas = new LinkedHashMap<String, String>(extra);
        firmadas.put("host", host);
        firmadas.put("x-amz-content-sha256", hash);
        firmadas.put("x-amz-date", FirmaS3.fechaHora(ahora));
        HttpRequest.Builder b = HttpRequest.newBuilder(base.resolve(ruta)).timeout(ESPERA)
                .method(metodo, cuerpo == null ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofByteArray(cuerpo));
        firmadas.forEach((k, v) -> {
            if (!k.equals("host")) b.header(k, v); // Host lo pone el cliente a partir de la dirección
        });
        b.header("Authorization", firma.autorizacion(metodo, ruta, "", firmadas, hash, ahora));
        return b.build();
    }

    private <T> HttpResponse<T> enviar(String metodo, String clave, byte[] cuerpo, Map<String, String> extra,
            HttpResponse.BodyHandler<T> manejo) throws IOException {
        try {
            return http.send(peticion(metodo, clave, cuerpo, extra), manejo);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Petición al almacén S3 interrumpida", e);
        }
    }

    private static IOException fallo(String metodo, int estado) {
        return new IOException("El almacén S3 respondió " + estado + " a " + metodo);
    }
}
