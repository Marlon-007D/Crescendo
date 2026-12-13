# Registro de avances — Da Capo (Crescendo)

Registro vivo del proyecto. Cada fase del plan termina actualizando esta tabla.
Estados: **pendiente**, **en curso**, **hecho**. Fechas en AAAA-MM-DD.

Última revisión: 2026-12-13, rama `claude/crescendo-fase-2` (sale de `develop`, commit `71b9125`).

## Stack real del repo

- **Frontend:** Angular 21 standalone, signals, rutas en diferido, Tailwind 4, GSAP. Carpeta `frontend/`.
- **Backend:** Spring Boot 4.2 (Java 24), Spring Security 7, JWT + cookie de renovación, Flyway. Carpeta `backend/`.
- **Base de datos:** PostgreSQL (migraciones V1 a V6: instrumento, curso, clase, material, progreso, usuario,
  sesión de renovación, intentos, identidad externa; V6 añade archivos a los materiales).
- **Videos:** YouTube embebido sin cookies. **Materiales:** enlaces https o archivos subidos (PDF, PNG, JPG, MP3)
  guardados en disco, en la carpeta `DACAPO_ARCHIVOS_DIR` (por defecto `backend/almacen/`, fuera de git).

Nota: el plan de módulos proponía Supabase. El repo ya usa Spring Boot + PostgreSQL, así que las fases siguientes
se adaptan a ese stack.

## Tabla de avances

| Módulo | Estado | Fecha | Notas |
|---|---|---|---|
| Repositorio en GitHub | hecho | 2026-12-09 | `main` solo tiene marca y docs; el código está en `develop` |
| Arquitectura base (rutas, marcos, guardas por rol) | hecho | 2026-12-11 | Marco público y marco de app por rol; `/estudiante`, `/profesor`, `/admin` en diferido; guardas `portada`, `sinSesion`, `claseEnModulo` y de rol; redirección de rutas antiguas |
| Backend: API, base de datos y migraciones | hecho | 2026-12-11 | Catálogo, clases, progreso, profesor y admin; pruebas de API en `backend/src/test` |
| Auth y roles | hecho | 2026-12-10 | Registro (solo ESTUDIANTE), ingreso, renovación, salir, cambiar clave; ADMIN ⊃ PROFESOR ⊃ ESTUDIANTE; límite de intentos; Google opcional (se activa con credenciales) |
| Público: portada con selector de instrumento | hecho | 2026-12-10 | Guitarra, violín y piano con cambio de tema |
| Público: secciones de inicio | en curso | 2026-12-10 | Cinta, cómo funciona, para quién, quiénes somos y lista de espera; varios textos siguen como **[texto pendiente]** |
| Público: catálogo, instrumento y clase | hecho | 2026-12-11 | La primera clase de cada curso es pública; las demás piden sesión (401) |
| Público: precios | pendiente | | No hay página de precios todavía |
| Estudiante: inicio y mis cursos | hecho | 2026-12-11 | "Continuar donde lo dejaste", % por curso, estado vacío |
| Estudiante: reproductor de clases | hecho | 2026-12-11 | Video, materiales, anterior/siguiente, marcar como vista. No guarda el segundo del video |
| Estudiante: progreso y cuenta | en curso | 2026-12-11 | % por curso y cambio de contraseña hechos; falta una pantalla de progreso con más detalle (racha, historial) |
| Profesor: cursos y editor | hecho | 2026-12-11 | Crear, editar, ordenar clases por teclado, publicar (exige al menos una clase), borrar solo borradores |
| Profesor: subir material | hecho | 2026-12-13 | Enlace https o archivo PDF, PNG, JPG o MP3 de hasta 20 MB. El tipo se comprueba por el contenido, no por el nombre. La descarga sigue los mismos permisos que la clase. Video propio queda fuera (sigue YouTube) |
| Profesor: alumnos | hecho | 2026-12-13 | `/profesor/cursos/:id/alumnos`: nombre, clases vistas, % de avance y última vista; no muestra correos |
| Admin: usuarios y roles | hecho | 2026-12-10 | Buscar, paginar, crear PROFESOR/ADMIN, cambiar rol, activar/desactivar |
| Admin: cursos | hecho | 2026-12-11 | Todos los cursos con su profesor; despublicar |
| Admin: planes y pagos | pendiente | | Los cursos ya tienen acceso GRATIS o SUSCRIPTORES, pero no hay planes, suscripciones ni pagos |
| Admin: reportes | en curso | 2026-12-11 | Resumen con cuentas por rol, cursos, clases vistas (7 y 30 días) y registros por semana |
| Pagos en línea | pendiente | | |
| Responsive y pulido final | en curso | 2026-12-09 | Responsive desde el inicio (pase revisado de 320 a 1440 px); falta el pulido final |
| Despliegue | pendiente | | |

## Verificación del 2026-12-12 (fase 0)

Hecha en un entorno limpio con PostgreSQL local y el backend en marcha:

- `ng build` compila sin errores; `ng serve` responde en `http://localhost:4200` con el título "Da Capo".
- Backend arranca, aplica las migraciones y crea el primer ADMIN desde `.env`.
- Prueba de humo de la API: el ADMIN crea un PROFESOR; un visitante se registra como ESTUDIANTE; el PROFESOR crea
  un curso en borrador; el ESTUDIANTE marca una clase como vista y su curso queda en 25 %; una clase que no es la
  primera da 401 sin sesión; el ESTUDIANTE recibe 403 en `/api/admin/*` y `/api/profesor/*`.
- `mvn test` (con Java 21 y PostgreSQL 16 en vez de Java 24 y PostgreSQL 18): 45 de 68 pruebas pasan. Las 23 que
  fallan (`CursosApiTest` y `AdminApiTest`) reciben 429: el límite de 20 ingresos por IP en 15 minutos se agota
  entre pruebas porque todas comparten la IP. Conviene revisarlo (por ejemplo, vaciar los intentos antes de cada
  clase de prueba) y confirmar en tu equipo con Java 24.
- No se sacaron capturas: el entorno de la revisión no tenía navegador.

## Fase 2 del 2026-12-13: alumnos y subida de archivos

Rama `claude/crescendo-fase-2`, sin unir a `develop`.

- **Nuevas rutas de la API:** `GET /api/profesor/cursos/{id}/alumnos`, `POST /api/profesor/clases/{id}/materiales/archivo`
  (multipart con `titulo` y `archivo`) y `GET /api/materiales/{id}/archivo` (descarga con los permisos de la clase).
- **Migración V6:** columnas `archivo_*` en `material`.
- **Configuración nueva:** `DACAPO_ARCHIVOS_DIR` en `.env` (opcional).
- **Frontend:**
  - El editor tiene un selector Enlace/Archivo y un enlace "Alumnos".
  - Hay una página nueva de alumnos.
  - En la clase, los archivos se descargan con un botón.
- **Arreglo de las pruebas 429:** `GoogleApiTest` levantaba un segundo contexto que vaciaba el esquema compartido y
  cambiaba la clave del ADMIN. Ahora usa su propio esquema (`pruebas_google`), y `CursosApiTest` y la prueba nueva
  usan `pruebas_cursos`. Resultado: **74 de 74 pruebas pasan**.
- **Probado con la app levantada** (backend y `ng serve`):
  - Subir un PDF funciona; un HTML disfrazado de PDF se rechaza y un archivo de 25 MB recibe 413.
  - Un estudiante no puede subir, y no puede descargar mientras el curso es borrador.
  - Con el curso publicado, descarga con sesión y recibe 401 sin ella.
  - La lista de alumnos muestra el 50 %.
- **Revisión con skills:** code-review, security-review, angular-developer, springboot-patterns y verification-loop.
  Se corrigieron 7 puntos:
  - Un archivo podía borrarse después de guardarse.
  - Una elección de archivo quedaba al cambiar a enlace.
  - Una subida grande cortaba la conexión en vez de dar 413.
  - El archivo se escribía antes de comprobar el límite de materiales.
  - El mensaje del 413 tenía el tamaño fijo en el código.
  - Las cuentas desactivadas salían en la lista de alumnos.
  - La página de alumnos podía mostrar datos de otro curso al cambiar rápido.
- **Pendiente:**
  - No hay límite de subidas por tiempo ni cuota de disco, más allá de 20 materiales por clase. Conviene añadirlo
    antes de producción, junto con un almacenamiento externo (S3 o similar).
  - No se sacaron capturas, porque el entorno no tenía navegador.

## Próximos pasos sugeridos

1. Página de precios y modelo de planes y suscripciones (tablas, admin de planes, acceso SUSCRIPTORES).
2. Guardar el segundo del video para retomar la clase.
3. Límite de subidas y almacenamiento externo de archivos para producción.
4. Pagos en línea (pasarela que funcione en Ecuador) y despliegue.
