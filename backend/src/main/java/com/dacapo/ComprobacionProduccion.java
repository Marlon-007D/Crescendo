package com.dacapo;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.boot.context.event.ApplicationEnvironmentPreparedEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.Environment;

/**
 * Con el perfil prod, antes de crear nada, comprueba que estén todas las variables obligatorias. Si falta
 * alguna (o no vale, o se piden datos de demostración), no arranca y dice cuál y para qué sirve, nunca su valor (ver FallaConfiguracion).
 * Registrado en META-INF/spring.factories, así vale igual con java -jar que en las pruebas.
 */
public class ComprobacionProduccion implements ApplicationListener<ApplicationEnvironmentPreparedEvent>, Ordered {

    /** Variable obligatoria y para qué sirve. */
    record Obligatoria(String nombre, String para) {}

    static final List<Obligatoria> SIEMPRE = List.of(
            new Obligatoria("DACAPO_DB_URL", "dirección JDBC de PostgreSQL"),
            new Obligatoria("DACAPO_DB_USUARIO", "usuario de PostgreSQL"),
            new Obligatoria("DACAPO_DB_CLAVE", "contraseña de PostgreSQL"),
            new Obligatoria("DACAPO_JWT_SECRETO", "secreto con que se firman las sesiones"),
            new Obligatoria("DACAPO_CORS_ORIGENES", "origen de la web que puede usar la API"),
            new Obligatoria("DACAPO_FRONTEND_URL", "dirección de la web, para volver tras ingresar con Google"),
            new Obligatoria("DACAPO_ALMACEN", "dónde se guardan los archivos: local o s3"));
    static final List<Obligatoria> LOCAL = List.of(
            new Obligatoria("DACAPO_ARCHIVOS_DIR", "carpeta persistente de los archivos del almacén local"));
    static final List<Obligatoria> S3 = List.of(
            new Obligatoria("DACAPO_S3_ENDPOINT", "dirección del servicio S3"),
            new Obligatoria("DACAPO_S3_BUCKET", "bucket privado de los archivos"),
            new Obligatoria("DACAPO_S3_REGION", "región del bucket (auto en Cloudflare R2)"),
            new Obligatoria("DACAPO_S3_CLAVE_ACCESO", "identificador de la clave de acceso a S3"),
            new Obligatoria("DACAPO_S3_CLAVE_SECRETA", "clave secreta de acceso a S3"));

    @Override
    public void onApplicationEvent(ApplicationEnvironmentPreparedEvent evento) {
        ConfigurableEnvironment env = evento.getEnvironment();
        if (!env.matchesProfiles("prod")) return;
        List<String> problemas = problemas(env);
        if (!problemas.isEmpty()) throw new ConfiguracionIncompleta(problemas);
    }

    /** Lo que falta o no vale, sin valores. Vacía si todo está bien. */
    static List<String> problemas(Environment env) {
        var p = new ArrayList<String>();
        faltan(env, SIEMPRE, p);
        sinDemostracion(env, p);
        String almacen = valor(env, "DACAPO_ALMACEN").toLowerCase(Locale.ROOT);
        switch (almacen) {
            case "local" -> faltan(env, LOCAL, p);
            case "s3" -> faltan(env, S3, p);
            case "" -> { }
            default -> p.add("DACAPO_ALMACEN tiene que ser \"local\" o \"s3\".");
        }
        String db = valor(env, "DACAPO_DB_URL");
        if (!db.isEmpty() && !db.startsWith("jdbc:postgresql://")) {
            p.add("DACAPO_DB_URL tiene que empezar por jdbc:postgresql://.");
        }
        for (String o : valor(env, "DACAPO_CORS_ORIGENES").split(",")) {
            if (!o.isBlank() && !origenSeguro(o.strip(), true)) {
                p.add("DACAPO_CORS_ORIGENES: cada origen tiene que ser https://dominio, sin ruta ni barra final.");
                break;
            }
        }
        String web = valor(env, "DACAPO_FRONTEND_URL");
        if (!web.isEmpty() && !origenSeguro(web, false)) p.add("DACAPO_FRONTEND_URL tiene que empezar por https://.");
        if (!"true".equalsIgnoreCase(env.getProperty("dacapo.seguridad.cookie.secure", "true"))
                || !"strict".equalsIgnoreCase(env.getProperty("dacapo.seguridad.cookie.same-site", "Strict"))) {
            p.add("La cookie de renovación tiene que ser Secure y SameSite=Strict en producción.");
        }
        return p;
    }

    /** https, o http solo en localhost (para probar el perfil en el propio equipo). */
    private static boolean origenSeguro(String s, boolean soloOrigen) {
        try {
            URI u = URI.create(s);
            if (u.getHost() == null) return false;
            boolean local = u.getHost().equals("localhost") || u.getHost().equals("127.0.0.1");
            if (!"https".equals(u.getScheme()) && !("http".equals(u.getScheme()) && local)) return false;
            return !soloOrigen || ((u.getRawPath() == null || u.getRawPath().isEmpty()) && u.getRawQuery() == null);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static void faltan(Environment env, List<Obligatoria> lista, List<String> p) {
        for (Obligatoria o : lista) {
            if (valor(env, o.nombre()).isEmpty()) p.add("Falta " + o.nombre() + " (" + o.para() + ").");
        }
    }

    /** Los datos de demostración (com.dacapo.demo) son solo de desarrollo: con cualquier valor que no sea false, no arranca. */
    private static void sinDemostracion(Environment env, List<String> p) {
        for (String[] v : new String[][] {{"DACAPO_DEMO", "dacapo.demo"}, {"DACAPO_DEMO_BORRAR", "dacapo.demo-borrar"}}) {
            if (desactivada(valor(env, v[0])) && desactivada(valor(env, v[1]))) continue;
            p.add("Quita " + v[0] + ": los datos de demostración son solo de desarrollo y no pueden usarse en producción.");
        }
    }

    private static boolean desactivada(String valor) {
        return valor.isEmpty() || valor.equalsIgnoreCase("false");
    }

    private static String valor(Environment env, String nombre) {
        String v = env.getProperty(nombre);
        return v == null ? "" : v.strip();
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE; // después de cargar application*.yml y backend/.env
    }

    /** No arranca: la lista de problemas, sin valores. */
    public static class ConfiguracionIncompleta extends RuntimeException {
        private final List<String> problemas;

        ConfiguracionIncompleta(List<String> problemas) {
            super("Configuración de producción incompleta: " + String.join(" ", problemas));
            this.problemas = List.copyOf(problemas);
        }

        public List<String> problemas() {
            return problemas;
        }
    }
}
