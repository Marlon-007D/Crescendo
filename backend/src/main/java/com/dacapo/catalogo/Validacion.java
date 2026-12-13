package com.dacapo.catalogo;

import com.dacapo.web.ErrorApi;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;

/**
 * Validación de lo que escribe el profesorado. Se acumulan los fallos por campo y se responde una sola vez
 * (400 con "errores", como el registro), así el formulario puede marcar todos a la vez.
 *
 * <ul>
 *   <li>Textos: recortados, con longitud mínima y máxima, sin caracteres de control y sin HTML (se rechazan
 *       los signos &lt; y &gt;, que es lo que lo haría posible).</li>
 *   <li>Video: solo YouTube, de una lista cerrada de hosts y rutas, con https; se guarda solo el identificador.</li>
 *   <li>Enlaces de material: solo https, con host, sin usuario ni contraseña en la URL.</li>
 * </ul>
 */
final class Validacion {

    static final Set<String> NIVELES = Set.of("Inicial", "Básico", "Intermedio");
    static final Set<String> ACCESOS = Set.of("GRATIS", "SUSCRIPTORES");

    private static final Set<String> HOSTS_YOUTUBE = Set.of(
            "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com");
    private static final Pattern ID_YOUTUBE = Pattern.compile("[A-Za-z0-9_-]{11}");
    /** /embed/ID, /shorts/ID, /live/ID y /v/ID (con o sin barra final). */
    private static final Pattern RUTA_YOUTUBE = Pattern.compile("^/(?:embed|shorts|live|v)/([A-Za-z0-9_-]{11})/?$");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cntrl}&&[^\\n\\t]]");
    static final int MAX_URL = 500;

    private final Map<String, String> errores = new LinkedHashMap<>();

    /** Texto obligatorio de una línea (títulos). Devuelve el valor recortado. */
    String linea(String campo, String valor, String nombre, int min, int max) {
        String v = valor == null ? "" : valor.strip();
        if (v.isEmpty()) return fallo(campo, "Escribe " + nombre + ".");
        if (v.contains("\n") || v.contains("\r")) return fallo(campo, capital(nombre) + " tiene que ir en una sola línea.");
        return comprobarTexto(campo, v, nombre, min, max);
    }

    /** Texto de varias líneas; si no es obligatorio y llega vacío, devuelve null. */
    String parrafo(String campo, String valor, String nombre, int min, int max, boolean obligatorio) {
        String v = valor == null ? "" : valor.strip().replace("\r\n", "\n");
        if (v.isEmpty()) return obligatorio ? fallo(campo, "Escribe " + nombre + ".") : null;
        return comprobarTexto(campo, v, nombre, min, max);
    }

    private String comprobarTexto(String campo, String v, String nombre, int min, int max) {
        if (v.indexOf('<') >= 0 || v.indexOf('>') >= 0) return fallo(campo, "No se admite HTML: quita los signos < y >.");
        if (CONTROL.matcher(v).find()) return fallo(campo, capital(nombre) + " tiene caracteres no válidos.");
        int largo = v.codePointCount(0, v.length());
        if (largo < min) return fallo(campo, "%s debe tener al menos %d caracteres.".formatted(capital(nombre), min));
        if (largo > max) return fallo(campo, "%s puede tener como máximo %d caracteres (tiene %d).".formatted(capital(nombre), max, largo));
        return v;
    }

    String opcion(String campo, String valor, Set<String> permitidas, String mensaje) {
        String v = valor == null ? "" : valor.strip();
        if (!permitidas.contains(v)) return fallo(campo, mensaje);
        return v;
    }

    /** Duración opcional en minutos (1 a 600). */
    Integer duracion(String campo, Integer minutos) {
        if (minutos == null) return null;
        if (minutos < 1 || minutos > 600) {
            fallo(campo, "La duración tiene que estar entre 1 y 600 minutos (o dejarse vacía).");
            return null;
        }
        return minutos;
    }

    /** El identificador de un video de YouTube a partir de su URL; null (y fallo) si no es válida. */
    String videoYoutube(String campo, String url) {
        String v = url == null ? "" : url.strip();
        if (v.isEmpty()) return fallo(campo, "Pega el enlace del video de YouTube.");
        String id = idYoutube(v);
        if (id == null) {
            return fallo(campo, "El video tiene que ser un enlace https de YouTube (youtube.com/watch?v=… o youtu.be/…).");
        }
        return id;
    }

    /** Enlace https del material. */
    String enlace(String campo, String url) {
        String v = url == null ? "" : url.strip();
        if (v.isEmpty()) return fallo(campo, "Pega el enlace del material.");
        if (v.length() > MAX_URL) return fallo(campo, "El enlace puede tener como máximo %d caracteres.".formatted(MAX_URL));
        URI u = uri(v);
        if (u == null || !"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getHost().isBlank()
                || u.getRawUserInfo() != null || v.chars().anyMatch(Character::isWhitespace)) {
            return fallo(campo, "El enlace tiene que empezar por https:// y ser una dirección web válida.");
        }
        return v;
    }

    /** Un fallo que decide el servicio (p. ej. un instrumento que no existe). */
    void marcar(String campo, String mensaje) {
        errores.putIfAbsent(campo, mensaje);
    }

    private <T> T fallo(String campo, String mensaje) {
        errores.putIfAbsent(campo, mensaje);
        return null;
    }

    /** Si hubo fallos, 400 con todos ellos. */
    void comprobar() {
        if (errores.isEmpty()) return;
        throw new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos", "Revisa los datos: " + String.join(" ", errores.values()))
                .con("errores", errores);
    }

    static String idYoutube(String url) {
        if (url.length() > 300) return null;
        URI u = uri(url);
        if (u == null || !"https".equalsIgnoreCase(u.getScheme()) || u.getRawUserInfo() != null) return null;
        if (u.getPort() != -1 && u.getPort() != 443) return null;
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
        if (!HOSTS_YOUTUBE.contains(host)) return null;
        String ruta = u.getRawPath() == null ? "" : u.getRawPath();
        if (host.equals("youtu.be")) {
            String id = ruta.startsWith("/") ? ruta.substring(1) : ruta;
            if (id.endsWith("/")) id = id.substring(0, id.length() - 1);
            return ID_YOUTUBE.matcher(id).matches() ? id : null;
        }
        if (ruta.equals("/watch") || ruta.equals("/watch/")) {
            String query = u.getRawQuery() == null ? "" : u.getRawQuery();
            for (String par : query.split("&")) {
                if (par.startsWith("v=")) {
                    String id = par.substring(2);
                    return ID_YOUTUBE.matcher(id).matches() ? id : null;
                }
            }
            return null;
        }
        Matcher m = RUTA_YOUTUBE.matcher(ruta);
        return m.matches() ? m.group(1) : null;
    }

    private static URI uri(String v) {
        try {
            return new URI(v);
        } catch (URISyntaxException e) {
            return null;
        }
    }

    private static String capital(String s) {
        // "el título" → "El título"
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
