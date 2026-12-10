package com.dacapo;

import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Solo en pruebas: al arrancar, Flyway vacía el esquema "pruebas" y lo vuelve a crear con las migraciones.
 * Así cada ejecución empieza sin cuentas ni intentos de ejecuciones anteriores. No toca el esquema public.
 */
@Configuration
@Profile("test")
class BaseDePruebas {

    @Bean
    FlywayMigrationStrategy vaciarYMigrar() {
        return flyway -> {
            flyway.clean();
            flyway.migrate();
        };
    }
}
