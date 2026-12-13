package com.dacapo.cuentas;

import com.dacapo.seguridad.SeguridadPropiedades;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Primer ADMIN: al arrancar, si no existe ninguno y están DACAPO_ADMIN_CORREO y DACAPO_ADMIN_CLAVE, lo crea.
 * Después esas variables ya no se usan (conviene borrar la clave del .env). Nunca escribe la clave ni el correo.
 */
@Component
class AdminInicial implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminInicial.class);

    private final Usuarios usuarios;
    private final CuentasServicio cuentas;
    private final ValidadorClave validador;
    private final SeguridadPropiedades.Admin admin;

    AdminInicial(Usuarios usuarios, CuentasServicio cuentas, ValidadorClave validador, SeguridadPropiedades p) {
        this.usuarios = usuarios;
        this.cuentas = cuentas;
        this.validador = validador;
        this.admin = p.admin();
    }

    @Override
    public void run(ApplicationArguments args) {
        boolean hayDatos = !vacio(admin.correo()) && !vacio(admin.clave());
        if (usuarios.hayAdmin()) {
            if (!vacio(admin.clave())) {
                log.warn("Ya hay un ADMIN: DACAPO_ADMIN_CLAVE no se usa: quítala de las variables del servicio o de backend/.env.");
            }
            return;
        }
        if (!hayDatos) {
            log.warn("No hay ningún ADMIN. Define DACAPO_ADMIN_CORREO y DACAPO_ADMIN_CLAVE y vuelve a arrancar.");
            return;
        }
        String correo = CuentasServicio.normalizar(admin.correo());
        validador.problema(admin.clave(), correo).ifPresent(motivo -> {
            throw new IllegalStateException("DACAPO_ADMIN_CLAVE no vale: " + motivo);
        });
        if (usuarios.porCorreo(correo).isPresent()) {
            throw new IllegalStateException(
                    "DACAPO_ADMIN_CORREO ya pertenece a una cuenta que no es ADMIN: usa otro correo.");
        }
        cuentas.crear(correo, admin.clave(), "Administración", Rol.ADMIN);
        log.info("Creado el primer ADMIN. Quita DACAPO_ADMIN_CLAVE (de las variables del servicio o de backend/.env).");
    }

    private static boolean vacio(String s) {
        return s == null || s.isBlank();
    }
}
