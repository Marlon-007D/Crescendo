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

## Endpoints

| Método y ruta | Acceso | Qué hace |
|---|---|---|
| `GET /api/catalogo` | público | Catálogo entero (con `_aviso` mientras sean datos de prueba) |
| `GET /api/instrumentos/{slug}` | público | Un instrumento con sus cursos |
| `GET /api/clases/{id}` | público | Una clase en contexto (número, curso, anterior, siguiente…) |
| `POST /api/auth/registro` | público | Crea una cuenta de ESTUDIANTE y abre sesión |
| `POST /api/auth/ingresar` | público | Abre sesión |
| `POST /api/auth/renovar` | cookie | Entrega un token de acceso nuevo y rota la cookie |
| `POST /api/auth/salir` | cookie | Cierra la sesión (revoca la familia) y borra la cookie |
| `GET /api/auth/yo` | sesión | La cuenta de quien llama |
| `POST /api/admin/usuarios` | ADMIN | Crea cuentas de PROFESOR o ADMIN |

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
