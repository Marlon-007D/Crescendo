package com.dacapo.archivos;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Firma AWS Signature Version 4 en la cabecera Authorization, la que piden S3, Cloudflare R2 y Supabase
 * Storage. Sin dependencias: HMAC-SHA256 del propio JDK. Comprobada con los vectores de la batería oficial de
 * AWS (FirmaS3Test). No guarda ni escribe las claves en ningún sitio.
 */
final class FirmaS3 {

    private static final HexFormat HEX = HexFormat.of(); // antes que SIN_CUERPO, que lo usa
    static final String ALGORITMO = "AWS4-HMAC-SHA256";
    static final String SIN_CUERPO = sha256(new byte[0]);
    private static final DateTimeFormatter FECHA_HORA =
            DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);

    private final String claveAcceso;
    private final byte[] claveSecreta;
    private final String region;
    private final String servicio;

    FirmaS3(String claveAcceso, String claveSecreta, String region, String servicio) {
        this.claveAcceso = claveAcceso;
        this.claveSecreta = ("AWS4" + claveSecreta).getBytes(StandardCharsets.UTF_8);
        this.region = region;
        this.servicio = servicio;
    }

    static String fechaHora(Instant t) {
        return FECHA_HORA.format(t);
    }

    /**
     * El valor de Authorization.
     *
     * @param ruta      ruta ya codificada (cada segmento en RFC 3986), empezando por /
     * @param cabeceras las que se firman, incluidas host y x-amz-date; los nombres se pasan a minúsculas
     * @param hashCuerpo SHA-256 hexadecimal del cuerpo
     */
    String autorizacion(String metodo, String ruta, String consulta, Map<String, String> cabeceras, String hashCuerpo,
            Instant ahora) {
        var ordenadas = new TreeMap<String, String>();
        cabeceras.forEach((k, v) -> ordenadas.put(k.toLowerCase(java.util.Locale.ROOT), v.strip().replaceAll("\\s+", " ")));
        String firmadas = String.join(";", ordenadas.keySet());
        String canonica = metodo + "\n" + ruta + "\n" + (consulta == null ? "" : consulta) + "\n"
                + ordenadas.entrySet().stream().map(e -> e.getKey() + ":" + e.getValue() + "\n").collect(Collectors.joining())
                + "\n" + firmadas + "\n" + hashCuerpo;
        String dia = fechaHora(ahora).substring(0, 8);
        String alcance = dia + "/" + region + "/" + servicio + "/aws4_request";
        String aFirmar = ALGORITMO + "\n" + fechaHora(ahora) + "\n" + alcance + "\n"
                + sha256(canonica.getBytes(StandardCharsets.UTF_8));
        byte[] clave = hmac(hmac(hmac(hmac(claveSecreta, dia), region), servicio), "aws4_request");
        String firma = HEX.formatHex(hmac(clave, aFirmar));
        return ALGORITMO + " Credential=" + claveAcceso + "/" + alcance + ", SignedHeaders=" + firmadas
                + ", Signature=" + firma;
    }

    /** Un segmento de ruta en RFC 3986: solo letras, cifras y -._~ quedan tal cual. */
    static String codificar(String segmento) {
        var sb = new StringBuilder();
        for (byte b : segmento.getBytes(StandardCharsets.UTF_8)) {
            char c = (char) (b & 0xFF);
            if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || "-._~".indexOf(c) >= 0) {
                sb.append(c);
            } else {
                sb.append('%').append(HEX.withUpperCase().toHexDigits(b));
            }
        }
        return sb.toString();
    }

    static String sha256(byte[] datos) {
        try {
            return HEX.formatHex(MessageDigest.getInstance("SHA-256").digest(datos));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] hmac(byte[] clave, String datos) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(clave, "HmacSHA256"));
            return mac.doFinal(datos.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
