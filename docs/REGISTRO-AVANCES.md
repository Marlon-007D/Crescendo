# Registro de avances — Da Capo (Crescendo)

Registro vivo del proyecto. Cada fase del plan termina actualizando esta tabla.
Estados: **pendiente**, **en curso**, **hecho**. Fechas en AAAA-MM-DD.

Última revisión: 2026-12-24, rama `claude/crescendo-fase-7-pagos` (encima de las fases 3 y 4, que salen de `develop` en `d23eb6c`).

## Stack real del repo

- **Frontend:** Angular 21 standalone, signals, rutas en diferido, Tailwind 4, GSAP. Carpeta `frontend/`.
- **Backend:** Spring Boot 4.2 (Java 24), Spring Security 7, JWT + cookie de renovación, Flyway. Carpeta `backend/`.
- **Base de datos:** PostgreSQL con migraciones V1 a V12 (catálogo, cuentas, cursos editables, archivos de material,
  límite de subidas, índices del panel, plan de estudio, planes y suscripciones, datos de demostración, posición del video).
- **Clases:** plan de estudio por unidades con texto, objetivos, materiales y video opcional (YouTube sin cookies).
  **Archivos:** PDF, PNG, JPG y MP3 en disco o en S3 (Cloudflare R2, Supabase Storage), con límite de subidas.

Nota: el plan de módulos proponía Supabase. El repo ya usa Spring Boot + PostgreSQL, así que las fases siguientes
se adaptan a ese stack.

## Tabla de avances

| Módulo | Estado | Fecha | Notas |
|---|---|---|---|
| Repositorio en GitHub | hecho | 2026-12-09 | `main` solo tiene marca y docs; el código está en `develop` |
| Arquitectura base (rutas, marcos, guardas por rol) | hecho | 2026-12-11 | Marco público y marco de app por rol; `/estudiante`, `/profesor`, `/admin` en diferido; guardas `portada`, `sinSesion`, `claseEnModulo` y de rol; redirección de rutas antiguas |
| Backend: API, base de datos y migraciones | hecho | 2026-12-23 | Catálogo, clases, progreso, profesor, admin, planes y suscripciones; pruebas de API y del frontend (Vitest) con cobertura en SonarQube |
| Auth y roles | hecho | 2026-12-10 | Registro (solo ESTUDIANTE), ingreso, renovación, salir, cambiar clave; ADMIN ⊃ PROFESOR ⊃ ESTUDIANTE; límite de intentos; Google opcional (se activa con credenciales) |
| Público: portada con selector de instrumento | hecho | 2026-12-10 | Guitarra, violín y piano con cambio de tema |
| Público: secciones de inicio | en curso | 2026-12-10 | Cinta, cómo funciona, para quién, quiénes somos y lista de espera; varios textos siguen como **[texto pendiente]** |
| Público: catálogo, instrumento y clase | hecho | 2026-12-11 | La primera clase de cada curso es pública; las demás piden sesión (401) |
| Público: precios | hecho | 2026-12-24 | Página Planes con los planes de la base. El precio se edita en /admin/planes; mientras vale 0 sale «[precio por definir]» |
| Estudiante: inicio y mis cursos | hecho | 2026-12-11 | "Continuar donde lo dejaste", % por curso, estado vacío |
| Estudiante: reproductor de clases | hecho | 2026-12-24 | Plan de estudio por unidades, texto, objetivos, materiales y video opcional; el video sigue donde lo dejó el estudiante |
| Estudiante: progreso y cuenta | hecho | 2026-12-24 | `/estudiante/progreso`: racha, mejor racha, días con práctica en 30 días, total y últimas 30 clases por día; cambio de contraseña |
| Profesor: cursos y editor | hecho | 2026-12-13 | Crear, editar, publicar y armar el plan de estudio por unidades con reunión semanal |
| Profesor: subir material | hecho | 2026-12-13 | Enlace https o archivo PDF, PNG, JPG o MP3 de hasta 20 MB. El tipo se comprueba por el contenido, no por el nombre. La descarga sigue los mismos permisos que la clase. Video propio queda fuera (sigue YouTube) |
| Profesor: alumnos | hecho | 2026-12-13 | `/profesor/cursos/:id/alumnos`: nombre, clases vistas, % de avance y última vista; no muestra correos |
| Admin: usuarios y roles | hecho | 2026-12-10 | Buscar, paginar, crear PROFESOR/ADMIN, cambiar rol, activar/desactivar |
| Admin: cursos | hecho | 2026-12-13 | Quitado del panel por decisión del 13 dic (los cursos los llevan los profesores); el admin conserva despublicar |
| Admin: planes y pagos | hecho | 2026-12-24 | Precios en /admin/planes, suscripciones manuales y las que crea cada pago de Paddle |
| Admin: reportes | hecho | 2026-12-13 | Panel del negocio: cuentas activas, altas y uso por semana; usuarios de 10 en 10. Los ingresos llegan con los pagos |
| Pagos en línea | en curso | 2026-12-24 | Paddle (tarjeta de crédito o débito, PayPal, Apple Pay, Google Pay) en modo de pruebas; falta que Marlon cree la cuenta y ponga las claves |
| Responsive y pulido final | en curso | 2026-12-09 | Responsive desde el inicio (pase revisado de 320 a 1440 px); falta el pulido final |
| Despliegue | en curso | 2026-12-13 | Guía en `docs/despliegue.md`, perfil de producción endurecido y CSP; falta desplegar |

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

## Puesta al día del 2026-12-24 (lo que entró en `develop` del 12 al 23 dic)

- CI con SonarQube Cloud y cobertura (JaCoCo en el backend, Vitest con lcov en el frontend).
- Sitio público con páginas Planes, Profesores, Recursos y Ayuda; registro e ingreso con la foto del tema.
- Almacén de archivos local o S3, límite de 30 subidas por hora y 500 MB por profesor (V7), perfil `prod` y CSP.
- Panel del negocio en /admin y usuarios de 10 en 10 (V8); la lista de cursos sale del panel.
- Plan de estudio por unidades con texto, objetivos, video opcional y reunión semanal (V9).
- Planes y suscripciones sin cobro, receptor de eventos de pago desactivado por defecto (V10).
- Datos de demostración solo en desarrollo (V11).

## Fase 3 del 2026-12-24: precios editables

Rama `claude/crescendo-fase-3`, sin unir a `develop`.

- **API:** `PATCH /api/admin/planes/{id}` (solo ADMIN activo) cambia precio, inscripción, descuento informativo y si el
  plan se ofrece. Montos en centavos, de 0 a 100 000 USD; no toca las suscripciones que ya existen.
- **Frontend:** página `/admin/planes` con un formulario por plan (montos en USD con punto o coma) y enlace en el menú.
- **Pruebas:** una prueba de API nueva (permisos, cambio visible en `/api/planes`, retirar un plan, datos no válidos y
  plan inexistente) y una de Vitest para la conversión de montos.
- **Probado con la app levantada:**
  - Como ADMIN, el precio mensual pasó a 29,99 y `/api/planes` lo mostró.
  - El estudiante y el profesor recibieron 403, y un precio negativo, 400 con el mensaje en español.
  - Al final se dejó el precio en 0 otra vez.

## Fase 4 del 2026-12-24: video que se retoma y progreso detallado

Rama `claude/crescendo-fase-4`, encima de la fase 3 (conviene unir primero la fase 3).

- **Migración V12:** tabla `posicion_video` (cuenta, clase, segundos).
- **API:**
  - `GET` y `PUT /api/progreso/{claseId}/posicion` (con sesión y solo en clases que la cuenta puede ver).
  - `GET /api/mi-progreso?zona=` con racha, mejor racha, días activos en 30 días, total e historial.
- **Frontend:**
  - La clase pide dónde se quedó el estudiante y abre el video 3 s antes, con un aviso del minuto.
  - Mientras mira, guarda la posición cada 15 s, al cambiar de clase y al salir. La lee de los mensajes del
    reproductor de YouTube, sin cargar scripts de YouTube y solo desde youtube-nocookie.com.
  - Página nueva `/estudiante/progreso` con enlace «Mi progreso» en el menú.
- **Pruebas:** dos pruebas de API nuevas (posición y permisos; racha, días activos e historial) y una de Vitest.
- **Probado con la app levantada:**
  - Como estudiante, se guardó la posición 142 en la primera clase de guitarra y se leyó de vuelta.
  - Al marcar la clase como vista, `/api/mi-progreso` devolvió la racha y el historial.
  - `/estudiante/progreso` y la clase responden en `ng serve`.
- **Pendiente de comprobar en un navegador:** que YouTube mande la posición al reproducir. Aquí no hay navegador,
  así que no se vio el video retomarse en pantalla.

## Fase 7 del 2026-12-24: pagos en línea con Paddle

Rama `claude/crescendo-fase-7-pagos`, encima de la fase 4.

- **Plataforma:** Paddle Billing (Merchant of Record). Lemon Squeezy quedó descartada porque su documentación dice
  que ya no acepta cuentas nuevas y que cierra el 31 de marzo de 2027. Polar no deja claro que acepte PayPal.
  Paddle cobra con tarjeta de crédito o débito, PayPal, Apple Pay y Google Pay, y acepta vendedores de cualquier
  país salvo una lista corta. Hay que confirmar con Paddle que aprueba un negocio de cursos de música.
- **API:**
  - `POST /api/pagos/cobro` crea la transacción en Paddle con el precio de la base.
  - `POST /api/pagos/eventos` usa ahora la firma de Paddle (`Paddle-Signature`).
  - `transaction.completed` crea la suscripción del periodo pagado, una vez por transacción. Si ya hay una
    vigente, la nueva empieza al acabar aquella.
  - Un reembolso aprobado cancela la suscripción de ese pago.
- **Frontend:** «Suscribirme» en `/planes` abre el cobro de Paddle encima de la página. Las cabeceras de la web
  permiten Paddle.js, su ventana de pago y la de PayPal.
- **Pruebas:** firma de Paddle, pago completado, pago repetido, renovación, reembolso aprobado o pendiente y pago
  sin cuenta válida. También abrir el cobro contra un servidor local que hace de Paddle: precio, `custom_data`,
  sin sesión, sin precio, plan retirado y fallo de Paddle.
- **Probado con la app levantada** contra un servidor local que hacía de Paddle (nada salió a internet):
  - Con precio 29,99, el estudiante abrió el cobro y a «Paddle» le llegó el precio y su cuenta.
  - Un evento firmado `transaction.completed` le activó la suscripción mensual, y una firma mala recibió 401.
- **Lo que falta y es de Marlon:** crear la cuenta de Paddle (primero sandbox), la clave de API, el token de
  cliente y el destino del webhook, y poner las variables. Los pasos están en `docs/despliegue.md`, sección
  «Pagos con Paddle».

## Próximos pasos sugeridos

1. Probar en el navegador que el video se retoma.
2. Definir el precio y el periodo del programa (decisión de ustedes) y ponerlos en /admin/planes.
3. Crear la cuenta de Paddle en sandbox, poner las claves y comprar un plan con una tarjeta de prueba.
4. Desplegar siguiendo `docs/despliegue.md` y pedir a Paddle la aprobación del dominio para cobrar de verdad.
