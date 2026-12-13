package com.dacapo.archivos;

import com.dacapo.web.ErrorApi;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Archivos de material en disco. El tipo se decide por los primeros bytes, no por la extensión ni por lo
 * que diga el navegador; se guarda con un nombre aleatorio (UUID y extensión del tipo real), así que el
 * nombre que puso el profesor nunca forma parte de una ruta.
 */
@Component
public class Archivos {

    private static final Logger log = LoggerFactory.getLogger(Archivos.class);
    private static final Pattern RUTA = Pattern.compile("^[0-9a-f-]{36}\\.(pdf|png|jpg|mp3)$");
    private static final Pattern NO_PERMITIDOS = Pattern.compile("[\\p{Cntrl}\\\\/:*?\"<>|]");

    /** Tipos admitidos: tipo MIME y extensión con que se guarda. */
    public enum Tipo {
        PDF("application/pdf", "pdf"), PNG("image/png", "png"), JPEG("image/jpeg", "jpg"), MP3("audio/mpeg", "mp3");

        public final String mime;
        public final String extension;

        Tipo(String mime, String extension) {
            this.mime = mime;
            this.extension = extension;
        }
    }

    /** Un archivo ya guardado: nombre en disco, tipo, tamaño y nombre original limpio. */
    public record Guardado(String ruta, Tipo tipo, long tamano, String nombre) {}

    private final Path directorio;
    private final long maximo;

    public Archivos(ArchivosPropiedades p) {
        this.directorio = p.directorio().toAbsolutePath().normalize();
        this.maximo = p.maximo().toBytes();
        try {
            Files.createDirectories(directorio);
        } catch (IOException e) {
            throw new UncheckedIOException("No se puede crear la carpeta de archivos " + directorio, e);
        }
    }

    public long maximo() {
        return maximo;
    }

    /** Comprueba tamaño y tipo, y lo guarda. 400 si no vale. */
    public Guardado guardar(MultipartFile archivo) {
        if (archivo == null || archivo.isEmpty()) throw invalido("Elige un archivo.");
        if (archivo.getSize() > maximo) {
            throw invalido("El archivo puede ocupar como máximo %d MB.".formatted(maximo / (1024 * 1024)));
        }
        Path temporal = null;
        try {
            Tipo tipo;
            try (InputStream in = archivo.getInputStream()) {
                tipo = detectar(in.readNBytes(16))
                        .orElseThrow(() -> invalido("Solo se admiten archivos PDF, PNG, JPG o MP3."));
            }
            String ruta = UUID.randomUUID() + "." + tipo.extension;
            temporal = Files.createTempFile(directorio, "subida-", ".tmp");
            try (InputStream in = archivo.getInputStream()) {
                Files.copy(in, temporal, StandardCopyOption.REPLACE_EXISTING);
            }
            long tamano = Files.size(temporal);
            if (tamano == 0 || tamano > maximo) throw invalido("El archivo no tiene un tamaño válido.");
            Files.move(temporal, resolver(ruta), StandardCopyOption.ATOMIC_MOVE);
            temporal = null;
            return new Guardado(ruta, tipo, tamano, nombreLimpio(archivo.getOriginalFilename(), tipo));
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo guardar el archivo", e);
        } finally {
            if (temporal != null) borrarSilencioso(temporal);
        }
    }

    /** El archivo para servirlo; vacío si falta en disco. */
    public Optional<Resource> leer(String ruta) {
        Path p = resolver(ruta);
        return Files.isRegularFile(p) ? Optional.of(new FileSystemResource(p)) : Optional.empty();
    }

    /** Borra del disco; si falla, queda en el registro y no rompe la operación que ya se hizo en la base. */
    public void borrar(Collection<String> rutas) {
        for (String r : rutas) {
            if (r != null && RUTA.matcher(r).matches()) borrarSilencioso(resolver(r));
        }
    }

    private Path resolver(String ruta) {
        if (!RUTA.matcher(ruta).matches()) throw new IllegalArgumentException("Ruta de archivo no válida");
        Path p = directorio.resolve(ruta).normalize();
        if (!p.getParent().equals(directorio)) throw new IllegalArgumentException("Ruta de archivo no válida");
        return p;
    }

    /** Por la firma de los primeros bytes. */
    static Optional<Tipo> detectar(byte[] b) {
        if (empieza(b, '%', 'P', 'D', 'F', '-')) return Optional.of(Tipo.PDF);
        if (empieza(b, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A)) return Optional.of(Tipo.PNG);
        if (empieza(b, 0xFF, 0xD8, 0xFF)) return Optional.of(Tipo.JPEG);
        if (empieza(b, 'I', 'D', '3')) return Optional.of(Tipo.MP3);
        // MP3 sin etiqueta: cabecera de trama MPEG-1/2 capa III (11 bits de sincronía y capa 01)
        if (b.length >= 2 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xE0) == 0xE0 && (b[1] & 0x06) == 0x02) {
            return Optional.of(Tipo.MP3);
        }
        return Optional.empty();
    }

    private static boolean empieza(byte[] b, int... firma) {
        if (b.length < firma.length) return false;
        for (int i = 0; i < firma.length; i++) if ((b[i] & 0xFF) != firma[i]) return false;
        return true;
    }

    /** Sin carpetas ni caracteres raros, hasta 120 caracteres, y con la extensión del tipo real. */
    static String nombreLimpio(String original, Tipo tipo) {
        String n = original == null ? "" : original;
        n = n.substring(Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\')) + 1);
        n = NO_PERMITIDOS.matcher(n).replaceAll("").strip();
        int punto = n.lastIndexOf('.');
        String base = (punto > 0 ? n.substring(0, punto) : n).strip();
        if (base.isEmpty() || base.chars().allMatch(c -> c == '.')) base = "material";
        if (base.length() > 120) base = base.substring(0, 120).strip();
        return base + "." + tipo.extension;
    }

    private static void borrarSilencioso(Path p) {
        try {
            Files.deleteIfExists(p);
        } catch (IOException e) {
            log.warn("No se pudo borrar el archivo {}", p.getFileName(), e);
        }
    }

    private static ErrorApi invalido(String detalle) {
        return new ErrorApi(HttpStatus.BAD_REQUEST, "Datos no válidos", detalle).con("errores", Map.of("archivo", detalle));
    }
}
