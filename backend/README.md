# Backend de Da Capo

Spring Boot 4.2, Java 24, PostgreSQL 18, Flyway y Spring Security 7.

## Arrancar en local

1. Copia `.env.example` como `.env` y rellénalo. El `.env` no se sube a git.
   - `DACAPO_DB_*`: la base `dacapo` del PostgreSQL local.
   - `DACAPO_JWT_SECRETO`: base64 de al menos 32 bytes aleatorios. Sin él, el backend no arranca.
   - `DACAPO_ADMIN_CORREO` y `DACAPO_ADMIN_CLAVE`: solo hacen falta para crear el primer ADMIN. Borra la clave
     después del primer arranque.
2. Arranca el backend con `mvn spring-boot:run`. Usa el perfil `dev` por defecto y escucha en el puerto 8080.
3. Pruebas: `mvn test`. Se ejecutan contra el mismo PostgreSQL, en un esquema aparte (`pruebas`) que se vacía al
   empezar. Generan su propio secreto JWT y la clave del ADMIN de prueba en cada ejecución.

En producción hay que arrancar con `SPRING_PROFILES_ACTIVE=prod`. En ese perfil `DACAPO_DB_URL` es obligatoria.
`DACAPO_CORS_ORIGENES` solo hace falta si la web y la API están en orígenes distintos del mismo dominio (por ejemplo
`dacapo.app` y `api.dacapo.app`).

## Datos de demostración (solo desarrollo)

Para enseñar la app: cuatro cuentas (`demo-profesor`, `demo-estudiante`, `demo-estudiante-sin-plan` y `demo-admin`,
todas `@dacapo.test`) y el curso "Piano desde cero", con una suscripción manual y 3 clases vistas para
`demo-estudiante`. El código está en `com.dacapo.demo`. Los planes ya los crea V10, con el precio sin definir.

Crearlos (PowerShell, desde `backend`). Repetirlo no duplica nada:

```powershell
$env:DACAPO_DEMO="true"; mvn spring-boot:run
```

Borrarlos. Quita solo lo marcado como `demo` y lo que cuelga de ello, y termina solo:

```powershell
mvn spring-boot:run "-Dspring-boot.run.arguments=--dacapo.demo-borrar=true --server.port=0"
```

Después, abre otra terminal o ejecuta `Remove-Item Env:DACAPO_DEMO`: si la variable sigue puesta, el siguiente
arranque los vuelve a crear.

- **Contraseñas:** aleatorias, solo en `.dacapo-demo/credenciales-demo.txt` de tu carpeta de usuario (otra carpeta:
  `DACAPO_DEMO_DIR`; no admite repositorios ni OneDrive). Si borras el archivo, el siguiente arranque con
  `DACAPO_DEMO=true` pone contraseñas nuevas a esas cuatro cuentas.
- **Nunca en producción:** solo existen con el perfil `dev` y una base de este mismo equipo. Con el perfil `prod`,
  `DACAPO_DEMO` o `DACAPO_DEMO_BORRAR` impiden arrancar.
- **Lo que hagas a mano** con esas cuentas (otros cursos, por ejemplo) no lleva la marca: al borrar, esos cursos se
  quedan sin profesor y el registro lo avisa.

## Endpoints

| Método y ruta | Acceso | Qué hace |
|---|---|---|
| `GET /api/catalogo` | público | Catálogo de cursos publicados (con `_aviso` mientras sean datos de prueba); sin video ni material |
| `GET /api/instrumentos/{slug}` | público | Un instrumento con sus cursos publicados |
| `GET /api/clases/{id}` | público / sesión | Una clase en contexto (video, material, número, temario, anterior, siguiente). La primera de cada curso es pública; las demás, `401` sin sesión |
| `PUT` / `DELETE /api/progreso/{claseId}` | sesión | Marca o desmarca la clase como vista; devuelve cómo queda el curso |
| `GET /api/mi-aprendizaje` | sesión | Cursos iniciados con porcentaje, última clase vista, próxima y "continuar" |
| `GET /api/profesor/cursos` | PROFESOR | Mis cursos (estado, acceso, número de clases) |
| `POST /api/profesor/cursos` | PROFESOR | Crea un curso en borrador (`instrumento`, `nivel`, `titulo`, `descripcion`, `acceso`) |
| `GET` / `PATCH` / `DELETE /api/profesor/cursos/{id}` | PROFESOR | Ver, editar (se envían todos los campos) o borrar (solo en borrador) |
| `PATCH /api/profesor/cursos/{id}/estado` | PROFESOR | `{"estado": "PUBLICADO"}` o `"BORRADOR"` (publicar exige al menos una clase) |
| `POST /api/profesor/cursos/{id}/clases` | PROFESOR | Añade una clase (`titulo`, `descripcion`, `videoUrl`, `duracionMin`, `acceso`) |
| `PATCH /api/profesor/cursos/{id}/orden` | PROFESOR | `{"clases": [ids…]}`: todas las clases del curso en su orden nuevo |
| `PATCH` / `DELETE /api/profesor/clases/{id}` | PROFESOR | Edita o borra una clase |
| `POST /api/profesor/clases/{id}/materiales` | PROFESOR | Añade un material (`titulo`, `url` https) |
| `DELETE /api/profesor/materiales/{id}` | PROFESOR | Quita un material |
| `GET /api/admin/resumen` | ADMIN | Cifras: cuentas por rol, cursos publicados y en borrador, clases vistas (7 y 30 días), registros por semana |
| `GET /api/admin/cursos` | ADMIN | Todos los cursos con el nombre de su profesor y su estado (para despublicar: el `PATCH …/estado` de arriba) |
| `POST /api/auth/registro` | público | Crea una cuenta de ESTUDIANTE y abre sesión |
| `POST /api/auth/ingresar` | público | Abre sesión |
| `POST /api/auth/renovar` | cookie | Entrega un token de acceso nuevo y rota la cookie |
| `POST /api/auth/salir` | cookie | Cierra la sesión (revoca la familia) y borra la cookie |
| `GET /api/auth/yo` | sesión | La cuenta de quien llama (con `tieneClave`: false si solo entra con Google) |
| `POST /api/auth/cambiar-clave` | sesión | Cambia la contraseña, cierra todas las sesiones y abre una nueva |
| `GET /api/admin/usuarios` | ADMIN | Cuentas paginadas: `?q=` (nombre o correo), `?rol=`, `?pagina=` (desde 0), `?tamano=` (1–100) |
| `POST /api/admin/usuarios` | ADMIN | Crea cuentas de PROFESOR o ADMIN (mismas reglas de contraseña que el registro) |
| `PATCH /api/admin/usuarios/{id}/rol` | ADMIN | Cambia el rol (`{"rol": "PROFESOR"}`) y cierra sus sesiones |
| `PATCH /api/admin/usuarios/{id}/estado` | ADMIN | Activa o desactiva (`{"activo": false}`); al desactivar cierra sus sesiones |
| `GET /oauth2/authorization/google` | público | Ingreso con Google: lleva a Google (navegación completa, no `fetch`) |
| `GET /login/oauth2/code/google` | Google | Vuelta de Google: pone la cookie y lleva a la web |

Los errores se devuelven en `application/problem+json` y en castellano (`title`, `detail`, `status`,
`instance`). Los de validación añaden `errores` con un mensaje por campo.

## Sesiones

- **Token de acceso:** JWT HS256 de 15 minutos. Viaja en el cuerpo de la respuesta y se envía como
  `Authorization: Bearer …`. El frontend debe guardarlo en memoria, no en `localStorage`.
- **Token de renovación:** dura 14 días y viaja en la cookie `dacapo_renovacion`, que es `HttpOnly`, `Secure`,
  `SameSite=Strict` y `Path=/api/auth`. En la base solo se guarda su SHA-256.
- **Roles:** ESTUDIANTE, PROFESOR y ADMIN. ADMIN incluye PROFESOR, y PROFESOR incluye ESTUDIANTE. El registro
  abierto solo crea ESTUDIANTES; los PROFESORES y ADMINS los crea un ADMIN.
- **Límites:** 5 ingresos fallidos por correo o 20 por IP en 15 minutos, y 10 registros por IP en una hora. Al
  pasarse, la respuesta es `429` con `Retry-After`. El error de ingreso es el mismo, y tarda lo mismo, exista o no
  el correo.
- **Salir o cambiar de rol:** el token de acceso sigue valiendo hasta que caduca (como mucho 15 minutos). Es lo
  normal en JWT.

## Ingreso con Google

Está desactivado mientras falten `DACAPO_GOOGLE_CLIENT_ID` o `DACAPO_GOOGLE_CLIENT_SECRET`: el botón de la web
vuelve a `/ingresar?error=google-no-disponible` y lo demás funciona igual.

**Cómo funciona.** OpenID Connect con los alcances `openid email profile`, PKCE (S256), `state` y `nonce`. Solo
las dos rutas de arriba pueden crear sesión de servidor: guarda esos valores entre la ida y la vuelta, su cookie
(`DACAPO_OAUTH`) solo viaja a `/login/oauth2`, caduca a los 10 minutos y se invalida al terminar. La API sigue sin
sesión. Los datos salen del `id_token` (no se llama a userinfo) y los tokens de Google no se guardan.

Al volver con éxito, el backend pone **nuestra** cookie `dacapo_renovacion` (las mismas reglas y familia nueva) y
redirige a `DACAPO_FRONTEND_URL` + `/auth/google/listo`, sin tokens en la URL; la web llama a `/api/auth/renovar`.
Si algo falla (cancelado, correo sin verificar, error de Google), redirige a `/ingresar?error=google`. Los
registros solo anotan un código de error o el id de la cuenta, nunca el correo ni tokens.

**Reglas de cuenta.**
- Ya enlazada (mismo `sub` de Google): entra en esa cuenta.
- Si no, el correo debe venir con `email_verified=true`; si no, se rechaza.
- Correo verificado de una cuenta existente: se enlaza a ella (conserva su nombre, su rol y su contraseña).
- Correo nuevo: cuenta de ESTUDIANTE, siempre, sin contraseña. Cuenta para el límite de registros por IP.
- Una cuenta solo-Google no puede ingresar con contraseña: mismo error y mismo tiempo que un correo inexistente.
- Cada rechazo cuenta como ingreso fallido de esa IP (el mismo límite de 20 en 15 minutos).

**Qué hace falta para probarlo de verdad** (Google Cloud Console, proyecto propio):
1. *Pantalla de consentimiento de OAuth*: tipo Externo, en modo de prueba, con tu cuenta en *Usuarios de prueba*.
2. *Credenciales > Crear credenciales > ID de cliente de OAuth*, tipo *Aplicación web*, con el URI de
   redireccionamiento autorizado `http://localhost:8080/login/oauth2/code/google` (en producción, el del dominio
   real con https). No hace falta *Orígenes de JavaScript autorizados*.
3. Copiar el ID y el secreto en `backend/.env` (`DACAPO_GOOGLE_CLIENT_ID`, `DACAPO_GOOGLE_CLIENT_SECRET`) y
   reiniciar el backend.

## Administración y contraseña

- **ADMIN de verdad:** además del rol del token, cada petición de `/api/admin` comprueba en la base que quien
  llama sigue siendo ADMIN y está activo. Un ADMIN degradado pierde el panel al momento, no a los 15 minutos.
- **Último ADMIN:** un ADMIN no puede quitarse su propio rol ni desactivarse, y nunca puede quedar el sistema sin
  un ADMIN activo (los cambios bloquean las filas de los ADMIN, así que dos cambios a la vez no lo rompen).
  Responde `409` con el motivo.
- **Sesiones:** cambiar el rol o desactivar cierra todas las sesiones de esa cuenta. Una cuenta inactiva no puede
  ingresar (mismo error y mismo tiempo que un correo que no existe), renovar, cambiar la contraseña ni usar `/yo`.
- **Cambiar la contraseña** pide la actual; sus fallos cuentan para el mismo límite que el ingreso (5 por correo
  en 15 minutos). La nueva sigue las reglas del registro y tiene que ser distinta. Se cierran todas las sesiones
  de la cuenta y se abre una nueva para quien la cambió (otros dispositivos tendrán que volver a ingresar).
- **Cuentas solo-Google:** no tienen contraseña, así que `cambiar-clave` responde `409` ("no hay ninguna que
  cambiar") y no se crea ninguna. Siguen entrando con Google.

## Cursos, clases y acceso (V5)

- **Datos:** los 6 cursos de V2 (los de `catalogo.json`) siguen ahí, publicados y sin profesor dueño: solo un ADMIN
  los edita. Un curso nuevo nace en borrador y con acceso `GRATIS`. Las clases pueden tener acceso propio
  (`GRATIS` o `SUSCRIPTORES`); si no, usan el del curso.
- **Quién ve qué:** lo decide solo `PermisoDeContenido`. Un borrador no existe (`404`) salvo para su profesor y los
  ADMIN, que lo ven como vista previa (`"borrador": true`). La primera clase de un curso publicado es pública; las
  demás exigen sesión (`401` con el título, el curso y cuál es la primera clase, para ofrecer ingresar). El
  catálogo y los temarios nunca llevan el video ni el material.
- **Suscripciones:** todavía no existen; toda cuenta con sesión cuenta como suscrita. Cuando lleguen, se cambia
  `PermisoDeContenido.tieneSuscripcion` y nada más.
- **Dueño:** un PROFESOR solo toca sus cursos; uno ajeno en borrador le da `404` y uno ajeno publicado, `403`. Un ADMIN
  puede con todos. El rol se comprueba en la base en cada petición, como en `/api/admin`.
- **Validación en el servidor:** textos recortados con mínimo y máximo, sin HTML (se rechazan `<` y `>`); el video
  solo de YouTube (`youtube.com/watch?v=`, `youtu.be/`, `/embed/`, `/shorts/`, `/live/`, `youtube-nocookie.com`;
  https y sin puerto ni usuario) y se guarda solo su identificador; los enlaces de material, solo `https://`.
  Los fallos llegan juntos en `errores` (un mensaje por campo), como en el registro.
- **Progreso:** marcar es idempotente (no cambia la fecha). Solo cuentan clases de cursos publicados; si un curso se
  despublica, desaparece de "mi aprendizaje".

### El frontend debe renovar de una en una

Cada renovación invalida el token de renovación usado y entrega uno nuevo. **Si llega un token ya usado, el
backend lo trata como robado y revoca toda la familia: se cierra la sesión.** No hay margen de gracia.

Por eso, si dos pestañas o dos peticiones renuevan a la vez, la segunda cierra la sesión. El frontend tiene que
compartir una única renovación en curso: la primera petición que la necesite la lanza, y las demás esperan a su
resultado. Al recibir un 401 de `/api/auth/renovar`, toca volver a ingresar.

### Un despliegue con dominios distintos no funcionará

La cookie va con `SameSite=Strict` en los dos perfiles, y el backend se niega a arrancar con `SameSite=None`.
Esto da por hecho que la web y la API están en el mismo sitio:

- en desarrollo, `localhost:4200` y `localhost:8080` (el puerto no cuenta);
- en producción, el mismo dominio (la API en `/api` detrás del mismo servidor, o en un subdominio como
  `api.dacapo.app`).

Si la web y la API acabaran en dominios distintos (por ejemplo `dacapo.app` y `dacapo-api.com`), el navegador no
enviaría la cookie y la renovación fallaría siempre. Para ese caso harían falta `SameSite=None` más protección
CSRF propia, y eso no está hecho.

Safari no acepta cookies `Secure` en `http://localhost`. Para desarrollar, usa Chrome, Edge o Firefox.
