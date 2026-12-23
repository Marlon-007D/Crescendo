package com.dacapo.demo;

import com.dacapo.archivos.Archivos;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.AnyNestedCondition;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Conditional;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * Datos de demostración: solo existen con el perfil dev (y sin prod) y si se piden con DACAPO_DEMO=true (crear) o
 * DACAPO_DEMO_BORRAR=true (borrar). En cualquier otro caso no hay ni un bean. Además, con el perfil prod y una de
 * las dos la aplicación no arranca (com.dacapo.ComprobacionProduccion).
 */
@Configuration(proxyBeanMethods = false)
@Profile("dev & !prod")
@Conditional(DemoConfig.Pedido.class)
class DemoConfig {

    @Bean
    DatosDemo datosDemo(JdbcClient db, PasswordEncoder claves, Clock reloj, PlatformTransactionManager tm, Archivos archivos,
            @Value("${spring.datasource.url}") String url, @Value("${dacapo.demo-directorio}") String directorio) {
        return new DatosDemo(db, claves, reloj, tm, archivos, url, directorio);
    }

    @Bean
    ArranqueDemo arranqueDemo(DatosDemo demo, @Value("${dacapo.demo-borrar:false}") boolean borrar,
            ConfigurableApplicationContext app) {
        return new ArranqueDemo(demo, borrar, app);
    }

    static class Pedido extends AnyNestedCondition {

        Pedido() {
            super(ConfigurationPhase.PARSE_CONFIGURATION);
        }

        @ConditionalOnProperty(name = "dacapo.demo", havingValue = "true")
        static class Crear {}

        @ConditionalOnProperty(name = "dacapo.demo-borrar", havingValue = "true")
        static class Borrar {}
    }
}
