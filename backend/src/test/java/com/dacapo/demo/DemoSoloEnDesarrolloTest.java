package com.dacapo.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import com.dacapo.ComprobacionProduccion.ConfiguracionIncompleta;
import com.dacapo.DacapoApplication;
import com.dacapo.archivos.Archivos;
import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;

/** El seeder no existe fuera del perfil dev con DACAPO_DEMO=true, y con prod la aplicación no arranca. */
class DemoSoloEnDesarrolloTest {

    @ParameterizedTest
    @CsvSource({
            "prod,      --DACAPO_DEMO=true",
            "prod,      --dacapo.demo=true",
            "prod,      --DACAPO_DEMO=si",
            "'dev,prod', --DACAPO_DEMO=true",
            "'prod,dev', --DACAPO_DEMO=true",
            "prod,      --DACAPO_DEMO_BORRAR=true",
            "prod,      --dacapo.demo-borrar=true"})
    void conElPerfilProdLaAplicacionEnteraNoArranca(String perfiles, String demo) {
        // todo lo demás está completo: lo único que impide arrancar es la demostración
        String[] args = {"--spring.profiles.active=" + perfiles, demo,
                "--DACAPO_DB_URL=jdbc:postgresql://127.0.0.1:1/nada", "--DACAPO_DB_USUARIO=x", "--DACAPO_DB_CLAVE=x",
                "--DACAPO_JWT_SECRETO=x", "--DACAPO_CORS_ORIGENES=https://www.example.org",
                "--DACAPO_FRONTEND_URL=https://www.example.org", "--DACAPO_ALMACEN=local", "--DACAPO_ARCHIVOS_DIR=x"};
        assertThatThrownBy(() -> new SpringApplication(DacapoApplication.class).run(args).close())
                .isInstanceOfSatisfying(ConfiguracionIncompleta.class, e -> assertThat(e.problemas()).singleElement()
                        .asString().contains("DACAPO_DEMO", "producción"));
    }

    @ParameterizedTest
    @CsvSource({
            "dev,        true,  false, true",
            "dev,        false, true,  true",
            "dev,        false, false, false",
            "prod,       true,  true,  false",
            "'dev,prod', true,  true,  false",
            "test,       true,  true,  false"})
    void soloHaySeederEnDevYSiSePide(String perfiles, String crear, String borrar, boolean existe) {
        contexto(perfiles, crear, borrar).run(c -> {
            assertThat(c).hasNotFailed();
            assertThat(c.getBeansOfType(DatosDemo.class).isEmpty()).isEqualTo(!existe);
            assertThat(c.getBeansOfType(ArranqueDemo.class).isEmpty()).isEqualTo(!existe);
        });
    }

    @Test
    void sinLasVariablesNoHaySeeder() {
        contexto("dev", null, null).run(c -> assertThat(c).doesNotHaveBean(DatosDemo.class));
    }

    @Test
    void crearNoBorraYBorrarNoCreaYTermina() {
        DatosDemo demo = mock(DatosDemo.class);
        ConfigurableApplicationContext app = mock(ConfigurableApplicationContext.class);
        new ArranqueDemo(demo, false, app).run(new DefaultApplicationArguments());
        verify(demo).crear();
        verifyNoMoreInteractions(demo, app);

        DatosDemo otra = mock(DatosDemo.class);
        new ArranqueDemo(otra, true, app).run(new DefaultApplicationArguments());
        verify(otra).borrar();
        verify(app).close();
        verifyNoMoreInteractions(otra, app);
    }

    private static ApplicationContextRunner contexto(String perfiles, String crear, String borrar) {
        var r = new ApplicationContextRunner()
                .withInitializer(c -> c.getEnvironment().setActiveProfiles(perfiles.split(",")))
                .withBean(JdbcClient.class, () -> mock(JdbcClient.class))
                .withBean(PasswordEncoder.class, () -> mock(PasswordEncoder.class))
                .withBean(Clock.class, Clock::systemUTC)
                .withBean(PlatformTransactionManager.class, () -> mock(PlatformTransactionManager.class))
                .withBean(Archivos.class, () -> mock(Archivos.class))
                .withPropertyValues("spring.datasource.url=jdbc:postgresql://127.0.0.1/x", "dacapo.demo-directorio=x")
                .withUserConfiguration(DemoConfig.class);
        if (crear != null) r = r.withPropertyValues("dacapo.demo=" + crear);
        if (borrar != null) r = r.withPropertyValues("dacapo.demo-borrar=" + borrar);
        return r;
    }
}
