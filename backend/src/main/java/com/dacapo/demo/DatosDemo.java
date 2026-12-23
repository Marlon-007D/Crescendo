package com.dacapo.demo;

import com.dacapo.archivos.Archivos;
import com.dacapo.demo.CursoDemo.Clase;
import com.dacapo.demo.CursoDemo.Unidad;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.AclEntry;
import java.nio.file.attribute.AclEntryPermission;
import java.nio.file.attribute.AclEntryType;
import java.nio.file.attribute.AclFileAttributeView;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Crea y borra los datos de demostración (cuatro cuentas @dacapo.test y el curso «Piano desde cero»).
 *
 * <ul>
 *   <li>Todo lo creado lleva la marca "demo" en su fila; borrar quita solo lo marcado y lo que cuelga de ello.</li>
 *   <li>Repetirlo no duplica nada. Si una cuenta o un curso sin marca ya usa uno de sus correos o su id, no toca
 *       nada y falla.</li>
 *   <li>Solo contra una base de este mismo equipo, además del perfil dev (DemoConfig).</li>
 *   <li>Las contraseñas son aleatorias y solo se escriben en un archivo local, fuera de repositorios y de
 *       OneDrive. En el registro sale la ruta, nunca una contraseña.</li>
 * </ul>
 */
class DatosDemo {

    private static final Logger log = LoggerFactory.getLogger(DatosDemo.class);

    record Cuenta(String correo, String nombre, String rol) {}

    private static final Cuenta PROFESOR = new Cuenta("demo-profesor@dacapo.test", "Profesor de demostración", "PROFESOR");
    private static final Cuenta ESTUDIANTE =
            new Cuenta("demo-estudiante@dacapo.test", "Estudiante de demostración", "ESTUDIANTE");
    private static final Cuenta SIN_PLAN =
            new Cuenta("demo-estudiante-sin-plan@dacapo.test", "Estudiante sin plan (demostración)", "ESTUDIANTE");
    private static final Cuenta ADMIN = new Cuenta("demo-admin@dacapo.test", "Administración de demostración", "ADMIN");
    private static final List<Cuenta> CUENTAS = List.of(PROFESOR, ESTUDIANTE, SIN_PLAN, ADMIN);

    private static final String PLAN = "piano-anual";
    private static final int CLASES_VISTAS = 3;

    private static final Set<String> ESTE_EQUIPO = Set.of("localhost", "127.0.0.1", "[::1]");
    /** Sin caracteres que se confundan al copiarlos a mano (0/O, 1/l/I). */
    private static final String ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    private static final int LARGO_CLAVE = 20;

    private final JdbcClient db;
    private final PasswordEncoder codificador;
    private final Clock reloj;
    private final TransactionTemplate tx;
    private final Archivos archivos;
    private final String urlBase;
    private final Path archivo;
    private final SecureRandom azar = new SecureRandom();

    DatosDemo(JdbcClient db, PasswordEncoder codificador, Clock reloj, PlatformTransactionManager tm, Archivos archivos,
            String urlBase, String directorio) {
        this.db = db;
        this.codificador = codificador;
        this.reloj = reloj;
        this.tx = new TransactionTemplate(tm);
        this.archivos = archivos;
        this.urlBase = urlBase;
        this.archivo = Path.of(directorio).toAbsolutePath().normalize().resolve("credenciales-demo.txt");
    }

    /** El archivo con los correos y las contraseñas de demostración. */
    Path archivo() {
        return archivo;
    }

    /** Crea lo que falte. Lo que ya está se queda como esté. */
    void crear() {
        exigirBaseLocal();
        exigirCarpetaPrivada();
        boolean[] escrito = {false};
        try {
            tx.executeWithoutResult(s -> {
                Instant ahora = reloj.instant();
                Map<Cuenta, UUID> ids = new LinkedHashMap<>();
                for (Cuenta c : CUENTAS) cuentaMarcada(c).ifPresent(id -> ids.put(c, id));
                boolean estudianteNuevo = !ids.containsKey(ESTUDIANTE);
                if (ids.size() < CUENTAS.size() || !Files.exists(archivo)) escrito[0] = cuentasConClaveNueva(ids, ahora);
                boolean cursoNuevo = !hayCursoMarcado();
                if (cursoNuevo) crearCurso(ids.get(PROFESOR), ahora);
                suscribir(ids.get(ESTUDIANTE), ids.get(ADMIN), ahora);
                if (cursoNuevo || estudianteNuevo) marcarVistas(ids.get(ESTUDIANTE), ahora);
            });
        } catch (RuntimeException e) {
            if (escrito[0]) borrarArchivo(); // sus contraseñas no llegaron a la base
            throw e;
        }
        log.info("Datos de demostración listos. Correos y contraseñas, en {}", archivo);
    }

    /** Borra las cuentas y los cursos marcados, lo que cuelga de ellos y el archivo de contraseñas. */
    void borrar() {
        exigirBaseLocal();
        List<String> sueltos = new ArrayList<>();
        int[] borrados = new int[2];
        tx.executeWithoutResult(s -> {
            sueltos.addAll(db.sql("""
                    SELECT m.archivo_ruta FROM material m JOIN clase k ON k.id = m.clase_id JOIN curso c ON c.id = k.curso_id
                    WHERE c.demo AND m.archivo_ruta IS NOT NULL
                    """).query(String.class).list());
            borrados[0] = db.sql("DELETE FROM curso WHERE demo").update();
            long ajenos = db.sql("SELECT count(*) FROM curso c JOIN usuario u ON u.id = c.profesor_id WHERE u.demo")
                    .query(Long.class).single();
            if (ajenos > 0) {
                log.warn("Se quedan {} cursos creados a mano con las cuentas de demostración, ahora sin profesor.", ajenos);
            }
            borrados[1] = db.sql("DELETE FROM usuario WHERE demo").update();
        });
        archivos.borrar(sueltos); // después de confirmar: si la base falla, los archivos siguen ahí
        borrarArchivo();
        log.info("Datos de demostración borrados: {} cursos y {} cuentas.", borrados[0], borrados[1]);
    }

    // --- cuentas --------------------------------------------------------------------------------------

    private Optional<UUID> cuentaMarcada(Cuenta c) {
        record Fila(UUID id, boolean demo) {}
        Optional<Fila> f = db.sql("SELECT id, demo FROM usuario WHERE correo = ?").param(c.correo())
                .query((rs, n) -> new Fila(rs.getObject(1, UUID.class), rs.getBoolean(2))).optional();
        if (f.isPresent() && !f.get().demo()) {
            throw new IllegalStateException("Ya hay una cuenta " + c.correo()
                    + " que no creó la demostración: no se toca y no se crea nada.");
        }
        return f.map(Fila::id);
    }

    /** Crea las que falten y pone una contraseña nueva a las cuatro: las anteriores no se pueden recuperar. */
    private boolean cuentasConClaveNueva(Map<Cuenta, UUID> ids, Instant ahora) {
        var texto = new StringBuilder("# Cuentas de demostración de Da Capo (solo en este equipo). No lo compartas ni lo subas.\n");
        for (Cuenta c : CUENTAS) {
            String clave = claveAlAzar();
            String hash = codificador.encode(clave);
            UUID id = ids.get(c);
            if (id == null) {
                ids.put(c, db.sql("""
                        INSERT INTO usuario (correo, clave_hash, nombre, rol, creado_en, demo) VALUES (?, ?, ?, ?, ?, TRUE)
                        RETURNING id
                        """).params(c.correo(), hash, c.nombre(), c.rol(), sql(ahora)).query(UUID.class).single());
            } else {
                db.sql("UPDATE usuario SET clave_hash = ? WHERE id = ? AND demo").params(hash, id).update();
            }
            texto.append(c.correo()).append(" = ").append(clave).append('\n');
        }
        escribirArchivo(texto.toString());
        return true;
    }

    private String claveAlAzar() {
        var s = new StringBuilder(LARGO_CLAVE);
        for (int i = 0; i < LARGO_CLAVE; i++) s.append(ALFABETO.charAt(azar.nextInt(ALFABETO.length())));
        return s.toString();
    }

    // --- curso, suscripción y progreso ----------------------------------------------------------------

    private boolean hayCursoMarcado() {
        Optional<Boolean> demo = db.sql("SELECT demo FROM curso WHERE id = ?").param(CursoDemo.ID).query(Boolean.class).optional();
        if (demo.isPresent() && !demo.get()) {
            throw new IllegalStateException("Ya hay un curso " + CursoDemo.ID
                    + " que no creó la demostración: no se toca y no se crea nada.");
        }
        return demo.isPresent();
    }

    private void crearCurso(UUID profesor, Instant ahora) {
        // como al crear un curso desde la web: dos altas a la vez no calculan el mismo orden
        db.sql("SELECT slug FROM instrumento WHERE slug = 'piano' FOR UPDATE").query(String.class).single();
        db.sql("""
                INSERT INTO curso (id, instrumento_slug, titulo, nivel, descripcion, orden, estado, profesor_id, acceso,
                                   creado_en, actualizado_en, reunion_url, reunion_horario, reunion_zona, demo)
                VALUES (?, 'piano', ?, 'Inicial', ?, (SELECT COALESCE(MAX(orden), 0) + 1 FROM curso WHERE instrumento_slug = 'piano'),
                        'PUBLICADO', ?, 'SUSCRIPTORES', ?, ?, ?, ?, ?, TRUE)
                """).params(CursoDemo.ID, CursoDemo.TITULO, CursoDemo.DESCRIPCION, profesor, sql(ahora), sql(ahora),
                CursoDemo.REUNION_URL, CursoDemo.REUNION_HORARIO, CursoDemo.REUNION_ZONA).update();
        int numero = 0;
        for (Unidad u : CursoDemo.UNIDADES) {
            numero++;
            UUID unidad = db.sql("INSERT INTO unidad (curso_id, titulo, descripcion, orden) VALUES (?, ?, ?, ?) RETURNING id")
                    .params(CursoDemo.ID, u.titulo(), u.descripcion(), numero).query(UUID.class).single();
            int orden = 0;
            for (Clase k : u.clases()) {
                orden++;
                db.sql("""
                        INSERT INTO clase (id, curso_id, unidad_id, titulo, descripcion, objetivos, video_proveedor, video_id, orden)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """).params(CursoDemo.idClase(numero, orden), CursoDemo.ID, unidad, k.titulo(), k.texto(), k.objetivos(),
                        k.video() == null ? null : "youtube", k.video(), orden).update();
            }
        }
    }

    /** Una suscripción MANUAL desde ahora, si no tiene ya una vigente. */
    private void suscribir(UUID estudiante, UUID admin, Instant ahora) {
        boolean vigente = db.sql("""
                SELECT EXISTS (SELECT 1 FROM suscripcion s JOIN plan p ON p.id = s.plan_id
                               WHERE s.usuario_id = ? AND p.instrumento_slug = 'piano' AND s.estado = 'ACTIVA' AND s.fin > ?)
                """).params(estudiante, sql(ahora)).query(Boolean.class).single();
        if (vigente) return;
        db.sql("""
                INSERT INTO suscripcion (usuario_id, plan_id, estado, inicio, fin, origen, creada_en, creada_por)
                VALUES (?, ?, 'ACTIVA', ?, ?, 'MANUAL', ?, ?)
                """).params(estudiante, PLAN, sql(ahora), sql(ahora.atZone(ZoneOffset.UTC).plusYears(1).toInstant()), sql(ahora), admin)
                .update();
    }

    /** Las primeras del curso, una por día hasta ayer. */
    private void marcarVistas(UUID estudiante, Instant ahora) {
        List<String> primeras = db.sql("""
                SELECT k.id FROM clase k JOIN unidad u ON u.id = k.unidad_id WHERE k.curso_id = ? ORDER BY u.orden, k.orden LIMIT ?
                """).params(CursoDemo.ID, CLASES_VISTAS).query(String.class).list();
        for (int i = 0; i < primeras.size(); i++) {
            db.sql("INSERT INTO progreso (usuario_id, clase_id, completado_en) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
                    .params(estudiante, primeras.get(i), sql(ahora.minus(Duration.ofDays(primeras.size() - i)))).update();
        }
    }

    // --- dónde se permite trabajar --------------------------------------------------------------------

    private void exigirBaseLocal() {
        String host = null;
        if (urlBase.startsWith("jdbc:")) {
            try {
                host = URI.create(urlBase.substring("jdbc:".length())).getHost(); // null si hay varios servidores
            } catch (IllegalArgumentException e) {
                // no se entiende: se trata como remota
            }
        }
        if (host == null || !ESTE_EQUIPO.contains(host.toLowerCase(Locale.ROOT))) {
            throw new IllegalStateException(
                    "Los datos de demostración solo se crean o borran en una base de este equipo (localhost): revisa DACAPO_DB_URL.");
        }
    }

    /** Ni dentro de un repositorio de git ni de una carpeta de OneDrive (también si se llega por un enlace). */
    private void exigirCarpetaPrivada() {
        Path existente = archivo.getParent();
        while (existente != null && !Files.exists(existente)) existente = existente.getParent();
        Path real;
        try {
            real = existente == null ? null : existente.toRealPath();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        if (compartida(archivo.getParent()) || compartida(real)) {
            throw new IllegalStateException("Las contraseñas de demostración no se guardan en un repositorio ni en OneDrive: "
                    + "elige otra carpeta en DACAPO_DEMO_DIR.");
        }
    }

    private static boolean compartida(Path carpeta) {
        for (Path p = carpeta; p != null; p = p.getParent()) {
            if (Files.exists(p.resolve(".git"))) return true;
            Path nombre = p.getFileName();
            if (nombre != null && nombre.toString().toLowerCase(Locale.ROOT).startsWith("onedrive")) return true;
        }
        return false;
    }

    private void escribirArchivo(String texto) {
        try {
            Files.createDirectories(archivo.getParent());
            Files.deleteIfExists(archivo);
            crearSoloParaSuDueno();
            Files.writeString(archivo, texto);
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo escribir " + archivo, e);
        }
    }

    /** Vacío y sin acceso para otras cuentas del equipo, antes de escribir nada en él. */
    private void crearSoloParaSuDueno() throws IOException {
        if (archivo.getFileSystem().supportedFileAttributeViews().contains("posix")) {
            Files.createFile(archivo, PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
            return;
        }
        Files.createFile(archivo);
        AclFileAttributeView acl = Files.getFileAttributeView(archivo, AclFileAttributeView.class);
        if (acl == null) return; // un disco sin permisos por cuenta
        acl.setAcl(List.of(AclEntry.newBuilder().setType(AclEntryType.ALLOW).setPrincipal(acl.getOwner())
                .setPermissions(EnumSet.allOf(AclEntryPermission.class)).build()));
    }

    private void borrarArchivo() {
        try {
            Files.deleteIfExists(archivo);
        } catch (IOException e) {
            log.warn("No se pudo borrar {}: bórralo a mano.", archivo);
        }
    }

    private static OffsetDateTime sql(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }
}
