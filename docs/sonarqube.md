# Análisis de calidad con SonarQube Cloud

El repositorio se analiza en SonarQube Cloud con GitHub Actions. El resultado se ve en tres sitios:

- **Pestaña Actions** de GitHub: el workflow «SonarQube Cloud» (`.github/workflows/sonar.yml`).
- **Pull requests**: SonarQube Cloud añade su comprobación y un comentario con el Quality Gate.
- **SonarQube Cloud**: proyecto `Marlon-007D_Crescendo` de la organización `marlon-007d`
  (<https://sonarcloud.io/summary/new_code?id=Marlon-007D_Crescendo>). Las insignias del README apuntan ahí.

## Cuándo se ejecuta

- En cada push a `main` y a `develop`.
- En cada pull request (al abrirlo, al subir commits y al reabrirlo).

Un análisis nuevo de la misma rama o del mismo pull request cancela el que estuviera en marcha.

## Qué hace el workflow

1. **Código con todo el historial** (`fetch-depth: 0`). SonarQube lo necesita para saber qué es código nuevo y
   quién cambió cada línea.
2. **Java 24 (Temurin) y Node 26**, con caché de Maven y de npm.
3. **PostgreSQL 18.1 como servicio**. Las pruebas de integración del backend necesitan una base real: cada clase
   de prueba trabaja en su propio esquema, que Flyway crea con las mismas migraciones.
4. **`mvn test` en `backend/`**. Además de las pruebas, JaCoCo deja el informe de cobertura en
   `backend/target/site/jacoco/jacoco.xml` (y la versión HTML en `backend/target/site/jacoco/index.html`).
5. **`npm ci` en `frontend/`**, para las pruebas y para que el análisis resuelva los tipos de TypeScript.
6. **`npm run test:cobertura` en `frontend/`** (`ng test` con Vitest y jsdom: sin navegador ni servidor). Deja el
   informe en `frontend/coverage/lcov.info`; si alguna prueba falla, no hay informe y el análisis no sigue.
7. **Acción oficial `SonarSource/sonarqube-scan-action`**, que lee `sonar-project.properties` y envía el análisis.

## Credenciales y secretos

- **`SONAR_TOKEN`**: es un secreto del repositorio en GitHub (Settings → Secrets and variables → Actions). El
  workflow lo pasa al escáner como variable de entorno. No está en ningún archivo del repositorio.
- **Base de datos de las pruebas**: el usuario y la contraseña del PostgreSQL del workflow son credenciales de
  prueba que solo existen en el propio workflow y en ese contenedor, que se destruye al terminar. No sirven para
  ningún entorno real.
- **Variables `DACAPO_*`**: las pruebas solo necesitan `DACAPO_DB_URL`, `DACAPO_DB_USUARIO` y `DACAPO_DB_CLAVE`.
  El perfil `test` genera en cada ejecución un secreto JWT y una clave de ADMIN aleatorios
  (`backend/src/test/resources/application-test.yml`). El workflow no usa `backend/.env`, que no está en git.
- **Permisos del `GITHUB_TOKEN`**: solo `contents: read`. SonarQube Cloud comenta los pull requests con su propia
  aplicación de GitHub, no con este token.
- **Acciones fijadas por commit** (con la versión en un comentario) y la imagen de PostgreSQL fijada por digest,
  para que una etiqueta movida no cambie lo que se ejecuta. Para actualizarlas, cambia el commit y el comentario
  a la vez.

## Qué se analiza (`sonar-project.properties`)

- **Fuentes**: `backend/src/main` (Java y configuración) y `frontend/src` (Angular).
- **Pruebas**: `backend/src/test/java`, los `*.spec.ts` del frontend (junto al código que prueban) y su ayuda común,
  `frontend/src/pruebas`.
- **Excluido**: `node_modules`, `dist`, `target`, `.angular`, `backend/almacen` (archivos subidos),
  `herramientas/`, las migraciones de Flyway (`backend/src/main/resources/db/migration`), `frontend/public/fotos`,
  `.claude` y `marca`.
- **Cobertura**:
  - Backend: `backend/target/site/jacoco/jacoco.xml` (JaCoCo).
  - Frontend: `frontend/coverage/lcov.info`. Los archivos sin ninguna prueba también cuentan (al 0 %).
  - Sin cobertura, solo lo que no tiene lógica: `main.ts`, `app.config.ts`, `environments/` y las listas de rutas
    (`*.routes.ts`). La lista está en `sonar-project.properties` y en `frontend/angular.json`: cambia las dos a la vez.

## Probarlo en local

- Cobertura del backend: `mvn test` en `backend/` y abre `backend/target/site/jacoco/index.html`.
- Pruebas del frontend: `npm test` en `frontend/` (se repiten al guardar) o `npm run test:cobertura` (una vez, con el
  resumen en pantalla y el informe en `frontend/coverage/`).
- El análisis completo solo se lanza desde GitHub Actions: así el token no tiene que estar en ningún equipo.

## Si el análisis falla

- **«Automatic Analysis» activado**: SonarQube Cloud no admite a la vez el análisis automático y el de CI. Hay que
  desactivarlo en el proyecto (Administration → Analysis Method).
- **`SONAR_TOKEN` vacío o caducado**: el paso del escáner falla al autenticar. Hay que crear un token nuevo en
  SonarQube Cloud y actualizar el secreto en GitHub. Los pull requests que vienen de un fork no reciben secretos.
- **Pruebas en rojo**: el análisis no llega a ejecutarse. El registro del paso «Pruebas del backend» o «Pruebas del
  frontend» dice cuál falló.
