package com.dacapo.archivos;

import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;

/**
 * Dónde se guardan los archivos que sube el profesorado, cuánto pueden ocupar y cuánto se puede subir
 * (prefijo "dacapo.archivos").
 *
 * @param almacen    "local" (disco, por defecto) o "s3" (DACAPO_ALMACEN)
 * @param directorio carpeta en disco del almacén local; fuera de git (./almacen por defecto)
 * @param maximo     tamaño máximo de un archivo; spring.servlet.multipart tiene que admitir algo más
 * @param s3         conexión al almacén compatible con S3; las claves solo llegan por variables de entorno
 * @param limite     subidas por usuario y ventana, y espacio total por profesor
 */
@ConfigurationProperties("dacapo.archivos")
public record ArchivosPropiedades(String almacen, Path directorio, DataSize maximo, S3 s3, Limite limite) {

    public static final String ALMACEN_LOCAL = "local";
    public static final String ALMACEN_S3 = "s3";

    public ArchivosPropiedades {
        almacen = almacen == null || almacen.isBlank() ? ALMACEN_LOCAL : almacen.strip().toLowerCase(Locale.ROOT);
        if (!almacen.equals(ALMACEN_LOCAL) && !almacen.equals(ALMACEN_S3)) {
            throw new IllegalArgumentException("DACAPO_ALMACEN tiene que ser \"local\" o \"s3\".");
        }
        directorio = directorio == null ? Path.of("almacen") : directorio;
        maximo = maximo == null ? DataSize.ofMegabytes(20) : maximo;
        s3 = s3 == null ? new S3(null, null, null, null, null) : s3;
        limite = limite == null ? new Limite(0, null, null) : limite;
        if (almacen.equals(ALMACEN_S3)) s3.comprobar();
    }

    /**
     * @param endpoint     p. ej. https://ID.r2.cloudflarestorage.com o https://PROYECTO.supabase.co/storage/v1/s3
     * @param bucket       bucket privado
     * @param region       "auto" en R2; la del proyecto en Supabase
     * @param claveAcceso  DACAPO_S3_CLAVE_ACCESO
     * @param claveSecreta DACAPO_S3_CLAVE_SECRETA
     */
    public record S3(String endpoint, String bucket, String region, String claveAcceso, String claveSecreta) {

        /** Que no falte nada: el mensaje nombra las variables, nunca sus valores. */
        void comprobar() {
            List<String> faltan = new ArrayList<>();
            if (vacio(endpoint)) faltan.add("DACAPO_S3_ENDPOINT");
            if (vacio(bucket)) faltan.add("DACAPO_S3_BUCKET");
            if (vacio(region)) faltan.add("DACAPO_S3_REGION");
            if (vacio(claveAcceso)) faltan.add("DACAPO_S3_CLAVE_ACCESO");
            if (vacio(claveSecreta)) faltan.add("DACAPO_S3_CLAVE_SECRETA");
            if (!faltan.isEmpty()) {
                throw new IllegalArgumentException("Con DACAPO_ALMACEN=s3 faltan: " + String.join(", ", faltan) + ".");
            }
            String e = endpoint.strip().toLowerCase(Locale.ROOT);
            if (!e.startsWith("https://") && !e.startsWith("http://localhost") && !e.startsWith("http://127.0.0.1")) {
                throw new IllegalArgumentException("DACAPO_S3_ENDPOINT tiene que empezar por https://.");
            }
        }

        @Override
        public String toString() { // sin las claves, por si alguien lo escribe en el registro
            return "S3[endpoint=" + endpoint + ", bucket=" + bucket + ", region=" + region + "]";
        }
    }

    /**
     * @param maxSubidas  subidas que puede hacer una cuenta en cada ventana (30 por defecto)
     * @param ventana     ventana del límite anterior (1 hora por defecto)
     * @param cuotaProfesor espacio total de los archivos de los cursos de un profesor (500 MB por defecto)
     */
    public record Limite(int maxSubidas, Duration ventana, DataSize cuotaProfesor) {
        public Limite {
            maxSubidas = maxSubidas <= 0 ? 30 : maxSubidas;
            ventana = ventana == null || ventana.isZero() || ventana.isNegative() ? Duration.ofHours(1) : ventana;
            cuotaProfesor = cuotaProfesor == null ? DataSize.ofMegabytes(500) : cuotaProfesor;
        }
    }

    private static boolean vacio(String s) {
        return s == null || s.isBlank();
    }
}
