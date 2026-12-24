package com.dacapo.pagos;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Firma de los eventos de Paddle (Billing): la cabecera {@value #CABECERA} vale
 * "ts=&lt;segundos Unix&gt;;h1=&lt;HMAC-SHA256 en hexadecimal&gt;", calculado con el secreto del destino del
 * webhook sobre "&lt;ts&gt;:" seguido del cuerpo exacto. Puede haber varios h1 (cambio de secreto). Se comprueba sin
 * expresiones regulares y comparando en tiempo constante; la hora evita que un evento capturado se reenvíe
 * más tarde.
 */
final class FirmaWebhook {

    static final String CABECERA = "Paddle-Signature";
    private static final String ALGORITMO = "HmacSHA256";
    private static final int MAX_CABECERA = 1024;

    enum Resultado { VALIDA, MAL_FORMADA, FUERA_DE_HORA, NO_COINCIDE }

    private FirmaWebhook() {}

    static Resultado comprobar(String cabecera, byte[] cuerpo, byte[] secreto, Instant ahora, Duration tolerancia) {
        if (cabecera == null || cabecera.isEmpty() || cabecera.length() > MAX_CABECERA) return Resultado.MAL_FORMADA;
        Long t = null;
        List<byte[]> firmas = new ArrayList<>();
        for (String parte : cabecera.split(";")) {
            int igual = parte.indexOf('=');
            if (igual <= 0) return Resultado.MAL_FORMADA;
            String clave = parte.substring(0, igual).strip();
            String valor = parte.substring(igual + 1).strip();
            switch (clave) {
                case "ts" -> {
                    if (t != null) return Resultado.MAL_FORMADA;
                    t = segundos(valor);
                    if (t == null) return Resultado.MAL_FORMADA;
                }
                case "h1" -> {
                    byte[] f = hex(valor);
                    if (f == null) return Resultado.MAL_FORMADA;
                    firmas.add(f);
                }
                default -> { } // otras versiones: se ignoran
            }
        }
        if (t == null || firmas.isEmpty()) return Resultado.MAL_FORMADA;
        long diferencia = Math.abs(ahora.getEpochSecond() - t);
        if (diferencia > tolerancia.toSeconds()) return Resultado.FUERA_DE_HORA;
        byte[] esperada = hmac(secreto, t, cuerpo);
        boolean alguna = false;
        for (byte[] f : firmas) alguna |= MessageDigest.isEqual(esperada, f); // sin cortar antes: tiempo constante
        return alguna ? Resultado.VALIDA : Resultado.NO_COINCIDE;
    }

    /** La cabecera para ese cuerpo y esa hora (la usan las pruebas; la pasarela calcula la suya). */
    static String firmar(byte[] cuerpo, byte[] secreto, Instant hora) {
        long t = hora.getEpochSecond();
        return "ts=" + t + ";h1=" + HexFormat.of().formatHex(hmac(secreto, t, cuerpo));
    }

    private static byte[] hmac(byte[] secreto, long t, byte[] cuerpo) {
        try {
            Mac mac = Mac.getInstance(ALGORITMO);
            mac.init(new SecretKeySpec(secreto, ALGORITMO));
            mac.update((t + ":").getBytes(StandardCharsets.US_ASCII));
            return mac.doFinal(cuerpo);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 no disponible", e);
        }
    }

    /** Solo dígitos, de 1 a 12 (segundos Unix razonables). */
    private static Long segundos(String s) {
        if (s.isEmpty() || s.length() > 12) return null;
        for (int i = 0; i < s.length(); i++) if (s.charAt(i) < '0' || s.charAt(i) > '9') return null;
        return Long.parseLong(s);
    }

    /** 64 caracteres hexadecimales (32 bytes de HMAC-SHA256). */
    private static byte[] hex(String s) {
        if (s.length() != 64) return null;
        try {
            return HexFormat.of().parseHex(s);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
