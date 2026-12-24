# Despliegue de Da Capo

Guía para publicar Da Capo. Todavía no hay nada desplegado: en local todo sigue igual (perfil `dev`,
archivos en disco). Aquí no hay valores reales; `TU-DOMINIO` es un marcador.

## Piezas

| Pieza | Qué es | Dónde puede vivir |
|---|---|---|
| Base de datos | PostgreSQL 18 | Un servicio gestionado (Supabase, Neon, Render…) |
| Backend | Spring Boot (`backend/Dockerfile`), perfil `prod` | Cualquier servicio que ejecute contenedores (Render, Fly.io, Railway…) |
| Archivos de material | Disco del backend o un bucket compatible con S3 | Volumen persistente (`DACAPO_ALMACEN=local`) o Cloudflare R2 / Supabase Storage (`DACAPO_ALMACEN=s3`) |
| Frontend | SPA estática de Angular (`frontend/dist/frontend/browser`) | Cloudflare Pages o Netlify (usan `_headers` y `_redirects`) |

## Plan de dominio

Web y API en subdominios del **mismo dominio registrable**:

- `https://www.TU-DOMINIO`: la web (o el dominio raíz, `https://TU-DOMINIO`).
- `https://api.TU-DOMINIO`: la API.

Así web y API son el mismo *sitio*, aunque sean orígenes distintos. La cookie de renovación de sesión es
`SameSite=Strict` y `Secure`, y solo viaja entre páginas del mismo sitio. Con la API en otro dominio
(p. ej. `*.onrender.com`) el navegador no la enviaría y la sesión no se podría renovar. Por eso no se usan
los dominios que dan las plataformas: hay que poner los dos subdominios propios.

El ingreso con Google vuelve a `https://api.TU-DOMINIO/login/oauth2/code/google`. Esa dirección se añade
como URI de redireccionamiento autorizado en Google Cloud Console.

## Variables de entorno

Solo nombres y para qué sirven. Los valores se ponen en el panel de cada servicio, nunca en git.

### Backend (perfil `prod`)

Si falta una obligatoria, el backend no arranca y dice cuál falta y para qué sirve, sin enseñar valores.

| Variable | Obligatoria | Para qué sirve |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | Sí (`prod`; la imagen ya la trae) | Activa el perfil de producción |
| `DACAPO_DB_URL` | Sí | Dirección JDBC de PostgreSQL (`jdbc:postgresql://…`) |
| `DACAPO_DB_USUARIO` | Sí | Usuario de PostgreSQL |
| `DACAPO_DB_CLAVE` | Sí | Contraseña de PostgreSQL |
| `DACAPO_JWT_SECRETO` | Sí | Secreto HS256 (base64, ≥ 32 bytes aleatorios) con que se firman las sesiones |
| `DACAPO_CORS_ORIGENES` | Sí | Origen de la web, `https://www.TU-DOMINIO` (varios, separados por comas) |
| `DACAPO_FRONTEND_URL` | Sí | Dirección de la web, para volver tras ingresar con Google |
| `DACAPO_ALMACEN` | Sí | `local` o `s3` |
| `DACAPO_ARCHIVOS_DIR` | Con `local` | Carpeta de un volumen persistente (la imagen usa `/app/almacen`) |
| `DACAPO_S3_ENDPOINT` | Con `s3` | Dirección del servicio S3 (R2: `https://ID.r2.cloudflarestorage.com`; Supabase: `https://PROYECTO.supabase.co/storage/v1/s3`) |
| `DACAPO_S3_BUCKET` | Con `s3` | Bucket **privado** de los archivos |
| `DACAPO_S3_REGION` | Con `s3` | Región del bucket (`auto` en R2) |
| `DACAPO_S3_CLAVE_ACCESO` | Con `s3` | Identificador de la clave de acceso |
| `DACAPO_S3_CLAVE_SECRETA` | Con `s3` | Clave secreta de acceso |
| `DACAPO_ADMIN_CORREO` | Primer arranque | Correo del primer ADMIN (solo si no hay ninguno) |
| `DACAPO_ADMIN_CLAVE` | Primer arranque | Su contraseña. Quítala tras el primer arranque |
| `DACAPO_GOOGLE_CLIENT_ID` | No | Ingreso con Google (sin las dos, el botón avisa de que no está disponible) |
| `DACAPO_GOOGLE_CLIENT_SECRET` | No | Ídem |
| `DACAPO_PAGOS_WEBHOOK_ACTIVO` | No (`false`) | Recepción de eventos de Paddle en `POST /api/pagos/eventos`. Desactivada responde 404 (ver «Pagos con Paddle») |
| `DACAPO_PAGOS_WEBHOOK_SECRETO` | Si la anterior es `true` | Secreto del destino del webhook en Paddle (HMAC-SHA256), de al menos 32 caracteres. Solo como variable del servicio o en `backend/.env`; nunca en git |
| `DACAPO_PADDLE_API_KEY` | Para cobrar | Clave de la API de Paddle. Solo como variable del servicio o en `backend/.env` |
| `DACAPO_PADDLE_TOKEN_CLIENTE` | Para cobrar | Token de cliente de Paddle para Paddle.js (público) |
| `DACAPO_PADDLE_ENTORNO` | No (`sandbox`) | `sandbox` o `live` |
| `DACAPO_PAGOS_WEBHOOK_TOLERANCIA` | No (`5m`) | Diferencia máxima entre la hora de la firma y la del servidor (de 1 s a 30 min) |
| `DACAPO_SUBIDAS_MAX` | No (30) | Subidas de archivos por cuenta y ventana |
| `DACAPO_SUBIDAS_VENTANA` | No (`1h`) | Ventana del límite anterior |
| `DACAPO_CUOTA_PROFESOR` | No (`500MB`) | Espacio total de los archivos de los cursos de un profesor |
| `DACAPO_DB_POOL_MAX` | No (10) | Conexiones máximas a PostgreSQL (ajústalo al límite del plan) |
| `DACAPO_JWT_ACCESO` / `DACAPO_JWT_RENOVACION` | No (`15m` / `14d`) | Duración del token de acceso y de la sesión |
| `PORT` | No (8080) | Puerto; muchas plataformas lo ponen solas |
| `SERVER_TOMCAT_REMOTEIP_INTERNAL_PROXIES` | No | Expresión regular de las IP del proxy, si no está en una red privada (ver «Proxy») |

### Frontend (al compilar)

| Variable | Para qué sirve |
|---|---|
| `DACAPO_API_URL` | Origen de la API, `https://api.TU-DOMINIO`. Va al código y a la `Content-Security-Policy` (`connect-src`) |
| `DACAPO_SITIO_URL` | Origen de la web, `https://www.TU-DOMINIO`. Va a `robots.txt`, `sitemap.xml` y las etiquetas Open Graph |

Se compila así (en la plataforma, como orden de compilación):

```
cd frontend
npm ci
npm run build:produccion
```

Publica la carpeta `frontend/dist/frontend/browser`. El script `scripts/compilar-produccion.mjs` comprueba
las dos variables (https, solo el origen), pasa la API a `ng build --define` y sustituye los marcadores
`__DACAPO_API__` y `__DACAPO_SITIO__`. También quita del `index.html` el `onload` que Angular añade para
cargar los estilos, que la CSP bloquearía. Un `ng build` a secas deja la API vacía (mismo origen) y los
marcadores sin sustituir: no lo publiques.

## Seguridad que ya viene configurada

- **Backend:** cookie de renovación `Secure`, `HttpOnly` y `SameSite=Strict`; HSTS (solo por https),
  `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy` y una CSP mínima en
  la API; errores sin trazas; actuator solo con `/actuator/health` y sin detalles; registro sin correos
  ni tokens (los errores de la base se registran sin su mensaje); JSON comprimido con gzip.
- **Proxy:** el backend toma la IP del cliente y el https de `X-Forwarded-For` / `X-Forwarded-Proto`,
  pero solo si la conexión viene de un proxy de confianza (por defecto, redes privadas y localhost). De
  la lista de `X-Forwarded-For` se queda con la última dirección que no es de confianza, que es la que
  añade el proxy. Así un cliente no puede saltarse el límite de ingresos inventando cabeceras. Si el
  proxy de la plataforma conecta desde IP públicas, ponlas en `SERVER_TOMCAT_REMOTEIP_INTERNAL_PROXIES`.
- **Archivos:** el bucket es privado. Las descargas pasan siempre por el backend, que comprueba si quien
  pide el archivo puede ver su clase; no hay URLs públicas ni firmadas. Se sigue comprobando el tipo por
  el contenido, el límite de 20 MB, el nombre aleatorio, `attachment`, `nosniff` y `CSP sandbox`.
- **Límites:** subidas por cuenta y hora (429 con `Retry-After`) y espacio por profesor (413), contados
  en PostgreSQL. Ingresos y registros, como antes.
- **Web estática:** `frontend/public/_headers` pone la CSP (`script-src 'self'`, API en `connect-src`,
  `youtube-nocookie.com` en `frame-src`), HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy` y
  `Permissions-Policy`. Fija también la caché: un año para los archivos con huella y `no-cache` para
  `index.html`. Las rutas de la SPA (`/ingresar`, `/instrumentos/piano`…) reciben `index.html` con el
  `Cache-Control: public, max-age=0, must-revalidate` que Cloudflare Pages y Netlify ponen por defecto; no
  se añade un `no-cache` general en `/*` porque las dos plataformas juntan las cabeceras repetidas y
  anularía la caché larga. En otro hosting, haz que las rutas sin regla tampoco se guarden en caché.
- **SPA:** `_redirects` sirve `index.html` en cualquier ruta, como pide Netlify. Cloudflare Pages ya lo
  hace sola si no hay `404.html`; si al desplegar avisa de esa regla, se puede quitar del build.
- **Después de un despliegue:** quien tenga la web abierta pedirá partes de la versión anterior que ya no
  existen. La app lo detecta, vuelve a pedir ese archivo sin caché y recarga la página una vez, ya con la
  versión nueva (`src/app/nueva-version.ts`).
- **SEO:** título y descripción por página, Open Graph, `robots.txt`, `sitemap.xml`, y `noindex` en los
  módulos de estudiante, profesor y admin, en ingresar, en registro y en el 404.

## Orden de despliegue

1. **Base de datos.** Crea la base y un usuario propio con permisos sobre ella, no el superusuario. Activa
   las copias de seguridad automáticas del servicio. Las tablas las crea Flyway al arrancar el backend.
2. **Almacén de archivos.** Con `s3`: crea un bucket privado y una clave con permiso solo sobre ese bucket.
   Con `local`: crea un volumen persistente montado en `/app/almacen`.
3. **Backend.** Construye la imagen desde `backend/` con su `Dockerfile` y define las variables. Arráncalo
   una vez con `DACAPO_ADMIN_*` para crear el primer ADMIN y luego quita `DACAPO_ADMIN_CLAVE`. Asigna
   `api.TU-DOMINIO`. Comprueba `https://api.TU-DOMINIO/actuator/health`.
4. **Frontend.** Compila con `npm run build:produccion` (variables arriba) y publica `dist/frontend/browser`.
   Asigna `www.TU-DOMINIO`.
5. **Google (opcional).** Añade la URI de redireccionamiento de la API y define las dos variables.

## Lista de comprobación antes del lanzamiento

- [ ] `https://api.TU-DOMINIO/actuator/health` responde `UP` y la API sirve `/api/catalogo` con gzip.
- [ ] El backend arranca sin avisos de variables y el registro no muestra correos ni tokens.
- [ ] La respuesta de la API lleva `Strict-Transport-Security` (señal de que el proxy pasa el https).
- [ ] La web carga sin errores ni violaciones de CSP en la consola, a 375 y 1440 px y en los tres temas.
- [ ] Registro, ingreso, renovación de sesión (recargar la página sigue con sesión) y salir.
- [ ] Recorrido de estudiante, profesor (crear curso, subir y descargar un archivo) y admin.
- [ ] Un alumno sin permiso recibe 404 al pedir el archivo de una clase que no puede ver.
- [ ] `robots.txt` y `sitemap.xml` tienen el dominio real, y `/estudiante` lleva `noindex`.
- [ ] `index.html` se sirve con `Cache-Control: no-cache`, una ruta como `/ingresar` con `max-age=0` y los
      `chunk-*.js` con caché de un año.
- [ ] `DACAPO_ADMIN_CLAVE` ya no está definida y la copia de seguridad de la base está activa.

## Pagos con Paddle

DaCapo cobra con **Paddle Billing**, que actúa como vendedor (Merchant of Record): cobra al estudiante con
tarjeta de crédito o débito, PayPal, Apple Pay o Google Pay, se encarga de los impuestos y paga a DaCapo.
Cada compra paga un periodo del plan (cobro único, sin renovación automática); volver a comprar renueva desde
que acaba el periodo vigente.

**Precios.** Se ponen en `/admin/planes` (tabla `plan`, en centavos). El backend manda a Paddle el precio de la
base al abrir cada cobro, así que no hace falta crear productos ni precios en Paddle. Con precio 0, el botón
«Suscribirme» sale desactivado y la web dice «[precio por definir]».

**Cómo funciona.**
1. El estudiante pulsa «Suscribirme» en `/planes` (si no tiene sesión, primero ingresa).
2. `POST /api/pagos/cobro` crea la transacción en Paddle con la cuenta y el plan en `custom_data`, y devuelve
   solo su id y el token de cliente.
3. La web carga Paddle.js y abre el cobro encima de la página.
4. Paddle avisa a `POST /api/pagos/eventos`. Con `transaction.completed`, el backend crea la suscripción
   (origen `PASARELA`, con el id de la transacción). Un reembolso aprobado (`adjustment.created` o
   `adjustment.updated`) la cancela. El navegador nunca da el acceso por su cuenta.
5. Cada evento se guarda una sola vez por su `event_id`, solo con su huella SHA-256: ningún dato de tarjeta.

**Lo que tienes que hacer tú (una vez):**
1. Crear la cuenta de pruebas en el entorno *sandbox* de Paddle y, cuando todo funcione, la cuenta real (Paddle
   revisa el negocio y el dominio antes de cobrar de verdad).
2. En Paddle, crear una clave de API (permiso para escribir transacciones) y un token de cliente.
3. En Paddle, crear el destino de webhook (*notification destination*) con la URL
   `https://<tu-api>/api/pagos/eventos` y los eventos `transaction.completed`, `adjustment.created` y
   `adjustment.updated`. Paddle te da el secreto de ese destino.
4. Poner estas variables en el servicio del backend (nunca en git):

| Variable | Valor |
|---|---|
| `DACAPO_PADDLE_API_KEY` | la clave de API |
| `DACAPO_PADDLE_TOKEN_CLIENTE` | el token de cliente |
| `DACAPO_PADDLE_ENTORNO` | `sandbox` para pruebas, `live` para cobrar de verdad |
| `DACAPO_PAGOS_WEBHOOK_ACTIVO` | `true` |
| `DACAPO_PAGOS_WEBHOOK_SECRETO` | el secreto del destino del webhook |

5. Poner precios en `/admin/planes` y comprar un plan con una tarjeta de prueba de Paddle en sandbox.

Sin la clave y el token, `POST /api/pagos/cobro` responde 503 con un aviso, y un ADMIN puede seguir activando
suscripciones MANUALES desde `/admin/suscripciones` (pruebas, regalos o pagos fuera de la plataforma).

**Firma de los eventos:** cabecera `Paddle-Signature: ts=<segundos Unix>;h1=<HMAC-SHA256 en hexadecimal>`,
calculada con el secreto del destino sobre `<ts>:` seguido del cuerpo exacto. Sin firma válida o fuera de hora
(5 minutos por defecto, `DACAPO_PAGOS_WEBHOOK_TOLERANCIA`): 401. Cuerpo de 64 KB como mucho (413).

**Cabeceras de la web.** `frontend/public/_headers` deja cargar Paddle.js (`cdn.paddle.com`), abrir su ventana
de pago (`buy.paddle.com` y `sandbox-buy.paddle.com`), llamar a `*.paddle.com` y abrir la ventana de PayPal
(`Cross-Origin-Opener-Policy: same-origin-allow-popups`). Al activar los pagos, comprueba en la documentación de
Paddle que esos dominios siguen siendo los suyos.

## Cómo volver atrás

- **Frontend:** Cloudflare Pages y Netlify guardan cada despliegue; se vuelve al anterior desde su panel
  («Rollback» o «Publish deploy»). Como `index.html` no se cachea, el cambio se ve al recargar.
- **Backend:** vuelve a desplegar la imagen o el commit anterior desde el panel de la plataforma.
- **Base de datos:** las migraciones de Flyway solo avanzan. Una versión anterior del backend funciona
  con el esquema nuevo mientras la migración solo añada cosas (V7 solo añade la tabla `subida`). Si una
  migración futura cambia o borra columnas, haz antes una copia, o restaura la copia automática del
  servicio. Nunca edites una migración ya aplicada: se corrige con una nueva. V10 (planes y
  suscripciones) tiene su vuelta atrás escrita en `backend/src/main/resources/db/deshacer/V10__planes_y_suscripciones.sql`:
  borra las tablas `evento_pago`, `suscripcion` y `plan` (y con ellas las suscripciones y eventos guardados)
  y quita la V10 del historial de Flyway. Antes, despliega un backend anterior a V10 y haz una copia.
- **Archivos:** borrar un material borra su archivo. Con R2 o Supabase, activa el versionado o las
  copias del bucket si quieres poder recuperarlos.
