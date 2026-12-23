package com.dacapo.demo;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.ConfigurableApplicationContext;

/** Al arrancar: crea los datos de demostración o, si se pidió borrarlos, los borra y termina el proceso. */
class ArranqueDemo implements ApplicationRunner {

    private final DatosDemo demo;
    private final boolean borrar;
    private final ConfigurableApplicationContext app;

    ArranqueDemo(DatosDemo demo, boolean borrar, ConfigurableApplicationContext app) {
        this.demo = demo;
        this.borrar = borrar;
        this.app = app;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (borrar) {
            demo.borrar();
            app.close();
        } else {
            demo.crear();
        }
    }
}
