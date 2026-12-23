import { defineConfig } from 'vitest/config';

/**
 * Lo que «ng test» no deja poner en angular.json (allí están el resto de opciones y las exclusiones de la
 * cobertura): el informe va a coverage/lcov.info, sin la carpeta con el nombre del proyecto.
 */
export default defineConfig({
  test: {
    coverage: { reportsDirectory: 'coverage' },
    // Cada archivo en su propio proceso (ng test los junta por defecto): si no, src/pruebas/entorno.ts puede
    // no volver a registrarse y el almacenamiento y los medios de un archivo pasarían al siguiente.
    isolate: true,
    // en el servidor de integración, con menos núcleos, montar la portada entera puede pasar de 5 s
    testTimeout: 30_000,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
