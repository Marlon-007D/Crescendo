# Plan de construcción — Da Capo (fase 4)

> Estado: aprobado; actualizado el 2026-12-09 con el cambio de alcance a SPA (sección 0).
> Base: `docs/marca.md` (paleta, Rubik, reglas) y `docs/referencias.md` (mapa por sección, ★ Ramo).
> Regla general: sin precios, profesores, cifras ni testimonios inventados. Donde falte un texto real, el plan lo marca como **[texto pendiente]**; en la web se verá como un hueco evidente, nunca relleno falso.

---

## 0. Alcance (cambio del 2026-12-09): SPA con clases dentro

Da Capo **no es una landing page**: es una aplicación de una sola página (SPA) en la que las clases se ven dentro de la misma web. La portada con el selector pasa a ser la **ruta de inicio** y se añaden pantallas propias.

| Ruta | Pantalla | Estado |
|---|---|---|
| `/` | Inicio: portada con selector (fase 6.1, aprobada). Debajo irán las secciones de la sección 3 | Hecha la portada |
| `/instrumentos` | Catálogo de instrumentos | Fase 6.3 |
| `/instrumentos/:slug` | Instrumento: sus cursos y las clases de cada curso | Fase 6.3 |
| `/clases/:id` | Clase: video, material y paso a la siguiente | Fase 6.3 |
| `/ingresar` | Ingreso | Esqueleto, sin lógica hasta el backend |
| `/registro` | Registro | Esqueleto, sin lógica hasta el backend |
| `/mi-aprendizaje` | Progreso del alumno | Esqueleto, sin lógica hasta el backend |

**Decisiones de arquitectura**
- **Router de Angular** con rutas *lazy*: cada pantalla se descarga al entrar en ella. La barra y el pie son persistentes.
- **Tema global:** el instrumento elegido vive en un servicio con *signal* y se aplica a toda la app con la misma animación de color (GSAP, ~0.6 s; con movimiento reducido, fundido de 0.15 s). Se guarda en `localStorage`, así que se mantiene al cambiar de ruta y al recargar. Entrar en `/instrumentos/violin` también elige el violín.
- **Datos tras una interfaz:** las pantallas solo conocen `CatalogoRepositorio`. Hoy lo implementa `CatalogoJsonRepositorio`, que lee `public/datos/catalogo.json`; cuando exista Spring Boot se cambia por un repositorio HTTP en un solo sitio (`app.config.ts`), sin tocar las pantallas.
- **Datos de prueba:** 3 instrumentos, 2 cursos por instrumento y 4 clases por curso, con título, duración, nivel y un video embebido de prueba. Se muestran marcados como **"Datos de prueba"** y no son contenido real: no hay profesores, precios ni cifras de alumnos.
- **Video:** reproductor de YouTube en modo sin cookies (`youtube-nocookie.com`). El identificador del video se valida antes de construir la URL.

**Qué cambia en las fases**
- **Fase 6** se reordena (abajo): tras la portada viene la base de la SPA y las pantallas de clases. Las secciones de la página de inicio siguen, pero después.
- **Fase 7** cubre todas las rutas, no solo una página. **Cambio del 2026-12-09:** ya no es el primer pase de celular, sino el pulido final de responsive (ver abajo).
- **Fase 8 (revisión)** suma título y descripción por ruta, enlaces internos sin recargar, cabeceras para el video embebido (CSP con `frame-src`) y la seguridad del ingreso cuando exista.
- **Fase 9 (nueva): backend** con Spring Boot + PostgreSQL: API del catálogo, ingreso y registro, y progreso del alumno. Sustituye al JSON de prueba.
- La **lista de espera** queda en duda: con registro propio, el botón principal podría llevar a `/registro` (ver pregunta 1 de la sección 7).

---

## 1. El momento que más debe impresionar

**El selector de instrumento de la portada, tipo Ramo.**
Al elegir guitarra, violín o piano, la portada entera cambia de color: el instrumento real sale y el nuevo "aterriza" con su sombra, las letras gigantes de "DaCapo" cambian de color y hacen una pequeña ola, y la barra se adapta al fondo.

Todo ocurre en menos de un segundo, sin cargas visibles. Ese cambio es lo que tiene que hacer decir "wow"; el resto de la página lo acompaña sin competir con él.

---

## 2. Temas de la portada

Contrastes calculados con WCAG. En la madera, el valor es el de la luminancia entre madera y fondo: cuanto más alto, mejor se despega el instrumento.

### Piano: ámbar o crema-suave

| Fondo | Letras `tinta` | Mueble frontal `#592B0C` | Madera clara `#915129` | Forma `terracota` | Forma `terracota-sombra` |
|---|---|---|---|---|---|
| `ambar` `#D8843F` | 5.40 | 4.11 | **2.14** | **1.22** | 2.27 |
| `crema-suave` `#C9D6CB` | **10.34** | **7.86** | **4.09** | 2.33 | **4.35** |

**Recomendación: `crema-suave` (#C9D6CB) con letras `tinta`.**
- Casi duplica el contraste de la madera: 7.86 frente a 4.11 en el frente y 4.09 frente a 2.14 en la parte clara.
- Las letras pasan de 5.40 a 10.34.
- Sobre ámbar, las formas terracota casi desaparecen (1.22).
- La parte blanca del teclado contrasta poco con crema-suave (1.29), pero queda enmarcada por la madera, así que no se pierde.

**Riesgo:** `crema` (violín) y `crema-suave` (piano) se parecen (1.37 entre sí), así que el cambio de violín a piano será más suave que el de guitarra a cualquiera de los dos.
- Se compensa con el color de las letras (`bosque` frente a `tinta`), con las formas (`terracota` frente a `terracota-sombra`) y con el propio instrumento.
- Se comprueba con capturas reales en la fase 6. Si el cambio se siente flojo, el piano pasa a `ambar`, que es la alternativa ya calculada.

### Tabla final de temas

| Instrumento | Fondo | Letras | Formas | Barra | Punto del botón |
|---|---|---|---|---|---|
| **Guitarra** (inicial) | `bosque` | `crema` (8.51) | `terracota` / `ambar` | clara | `ambar` |
| **Violín** | `crema` | `bosque` (8.51) | `terracota` / `ambar` | **oscura** | `terracota` |
| **Piano** | `crema-suave` | `tinta` (10.34) | `terracota-sombra` / `terracota` | **oscura** | `terracota-sombra` |

### Barra crema sobre fondo crema (violín): solución

La barra tiene **dos variantes** y cambia de una a otra según lo que tenga debajo, igual en la portada que al bajar por la página. Esto también resuelve las secciones en `crema` y `crema-suave` de más abajo.

| Variante | Píldora | Enlaces | Botón (tipo Ramo) | Se usa sobre |
|---|---|---|---|---|
| **Clara** | `crema` | `tinta` | `tinta` con texto `crema` (14.14) y punto de color | `bosque`, `bosque-profundo`, `ambar` |
| **Oscura** | `bosque-profundo` | `crema` (10.68) | `crema` con texto `tinta` (14.14) y punto de color | `crema` (10.68 frente al fondo), `crema-suave` (7.81) |

- **Por qué no dejar la píldora crema con un borde:** sobre crema, la píldora y el fondo dan 1.0, así que un borde fino sería lo único que la separa y se vería como un error. Cambiar de variante deja claro dónde está la barra y además refuerza el cambio de tema.
- **Cómo se hace:** cada tema y cada sección declaran el tono de barra que necesitan (`data-barra="clara|oscura"`).
  - En la portada, el cambio va dentro de la misma línea de tiempo del cambio de instrumento.
  - Al bajar, ScrollTrigger detecta qué sección queda bajo la barra y cambia la variante.
  - Se animan solo variables de color (unos 0.3 s).
- **Botón negro tipo Ramo:** en la variante oscura, un botón `tinta` sobre la píldora `bosque-profundo` no se distinguiría (1.32). Por eso en esa variante el botón se invierte a `crema`.

---

## 3. Secciones de la página

**Datos confirmados (2026-12-09):**
- **Botón principal:** "Únete a la lista de espera". Más adelante pasará a "Empezar".
- **Enlaces de la barra:** Instrumentos · Cómo funciona · Para quién es · Quiénes somos · Contacto.
- **Público:** personas que quieren aprender música desde cero, jóvenes y adultos, en español.
- **Instrumentos de la portada:** guitarra, violín y piano (los de la imagen de marca).

El resto de los textos sigue marcado como **[texto pendiente]**.

Orden de arriba abajo. La columna "Ancla" es el destino de cada enlace de la barra.

**Sin sección "Instrumentos" en inicio (decisión del 2026-12-09):** el enlace de la barra ya lleva a `/instrumentos`, así que no se repite el catálogo en la portada.

| # | Sección | Ancla | Referencia | Fondo | Barra | Contenido |
|---|---|---|---|---|---|---|
| 0 | **Barra** | — | navbar-1, Ramo | — | clara u oscura | Logo, los 5 enlaces y el botón "Únete a la lista de espera" con punto de color |
| 1 | **★ Portada con selector** | `#inicio` | Ramo, portada-1, portada-2 | Según el tema | Según el tema | "DaCapo" gigante, instrumento, formas, adornos, selector (guitarra, violín y piano), [frase pendiente] y botón "Únete a la lista de espera" |
| 2 | **Cinta de texto** | — | movimiento-1 | `bosque-profundo` | clara | Hecha (6.4). Fila 1: "Guitarra · Violín · Piano · Desde cero · En español"; fila 2: "Da capo · Volver al principio · Practicar · Repetir". Separadores: fotos reales de púas, cejilla, metrónomo, diapasón y colofonia |
| 3 | **Cómo funciona** | `#como-funciona` | movimiento-2/3 | `ambar` | clara | Abre con la idea de *da capo*: volver al principio, practicar y repetir. Titular en Rubik con una palabra en Newsreader Italic. [Explicación del método pendiente] |
| 4 | **Para quién es** | `#para-quien-es` | movimiento-2/3 | `crema-suave` | oscura | Personas que empiezan **desde cero**, **jóvenes y adultos**, **en español** (dato confirmado). [Redacción pendiente] |
| 5 | **Quiénes somos** | `#quienes-somos` | movimiento-2/3 | `bosque` | clara | [Texto pendiente] sobre el grupo de amigos músicos. Fotos o nombres solo si ustedes los dan; si no, la sección es solo texto |
| 6 | **Lista de espera** | `#lista-de-espera` | portada-1 (botones) | `crema` | oscura | [Frase pendiente] y formulario o botón "Únete a la lista de espera" (ver pregunta 1 de la sección 7) |
| 7 | **Pie y contacto** | `#contacto` | footer-1 | `bosque-profundo` | clara | [Datos de contacto pendientes], enlaces de la barra repetidos y "DaCapo" gigante recortado por el borde inferior |

- **Botones "Únete a la lista de espera":** el de la barra y el de la portada llevan a `#lista-de-espera`. El texto del botón vive en un solo sitio del código, para poder cambiarlo a "Empezar" sin tocar nada más.
- **Colores:** no hay dos secciones seguidas con el mismo fondo, y `crema` y `crema-suave` nunca van juntas, porque se parecen demasiado. El botón principal en `ambar` nunca va sobre un fondo `ambar`.
- **Longitud del botón de la barra:** "Únete a la lista de espera" es largo para la píldora. Se comprobará a 1440 px que cabe junto a los 5 enlaces sin apretarlos. Si no cabe, se te propondrá una versión corta solo para la barra; no se acortará sin tu OK.

**Movimiento entre secciones:** el fondo de cada bloque es de una sola tinta. Al cruzar de una sección a otra, el color de la barra cambia y el contenido entra con desplazamientos cortos (solo `transform` y `opacity`).

---

## 4. Orden de trabajo por fases

### Fase 5 — Fotos (`docs/prompts-imagenes.md`)
1. Escribo los prompts con formato, fondo, ángulo, luz y nombre de archivo de cada foto.
2. **Lote de prueba (5 fotos):** guitarra, violín, piano, cejilla y metrónomo.
3. Las recorto y las coloco de prueba sobre los tres fondos para comprobar bordes, sombra y escala.
4. Con el lote de prueba aprobado, genero el resto.
5. **A decidir:** cómo se hace el recorte. O lo haces tú con tu herramienta, o yo instalo en local una herramienta de recorte, pero solo con tu permiso.

### Fase 6 — Construcción (responsive desde el principio)

**Regla desde el 2026-12-09:** la web es responsive desde ya. Toda sección nueva se construye y se revisa en **375, 768 y 1440 px** (y sin scroll horizontal en ningún ancho) antes de pedir aprobación. La cinta (6.4) es la primera sección que se hace así.

**Pase de celular y tableta de lo que ya existe (2026-12-09):** barra con menú de hamburguesa por debajo de 1280 px; portada en columna (letras, escena y pie) por debajo de 1280 px; pie, catálogo, instrumento y clase en una columna. Revisado en 320, 375, 414, 768, 1024, 1280, 1366 y 1440 px.

**6.0 Preparación** (te pido permiso antes de instalar):
- proyecto Angular standalone en `/frontend`;
- Tailwind con los *tokens* de `marca.md`;
- GSAP (núcleo + ScrollTrigger);
- Rubik y Newsreader alojadas en el propio sitio.

**6.1 Barra + portada con selector**, primero y sola:
- Construcción completa: temas, línea de tiempo, precarga, accesibilidad y movimiento reducido.
- **Antes de enseñártela:** capturas de los tres temas (al principio solo a 1440 × 900; desde el 2026-12-09, también a 375 y 768). Las comparo con Ramo (tu descripción), portada-1 y navbar-1, corrijo lo que no esté a la altura, y solo entonces te la muestro.
- Commit en `develop` cuando la apruebes.

**6.2 Base de la SPA:** router con rutas *lazy*, barra y pie persistentes, tema global persistente y capa de datos con JSON de prueba.

**6.3 Pantallas de clases:** catálogo, instrumento (cursos y clases) y clase (video, material y siguiente). Ingreso, registro y mi-aprendizaje como esqueletos.

**6.4 Inicio, debajo de la portada:** cinta de texto y cambio de color entre secciones.

**6.5 Cómo funciona, Para quién es y Quiénes somos** (en la ruta de inicio). **Hecha el 2026-12-09 con textos provisionales** (marcados en pantalla con "[texto provisional]" y guardados en `contenido.ts`), junto con la lista de espera de la 6.6. Plan de partida:

- **Orden y color de inicio:** portada (según el tema) → cinta (`bosque-profundo`) → Cómo funciona (`ambar`) → Para quién es (`crema-suave`) → Quiénes somos (`bosque`) → lista de espera (`crema`, 6.6) → pie (`bosque-profundo`). Cumple la regla de colores: ningún fondo se repite seguido, `crema` y `crema-suave` no se tocan y el botón ámbar nunca va sobre `ambar` (en "Cómo funciona" el botón, si lo hay, va en `tinta`). Hasta que exista la 6.5, la cinta toca el pie y los dos son `bosque-profundo`: es provisional.
- **Barra:** cada sección pide su variante con `appBarra` (ya existe desde la 6.4): clara sobre `ambar` y `bosque`, oscura sobre `crema-suave`.
- **Cambio de color entre secciones (movimiento-2/3):** cada sección es un bloque de una sola tinta a todo el ancho; al cruzar, la barra cambia en 0,35 s y el contenido entra con desplazamientos cortos (solo `transform` y `opacity`, una vez, con IntersectionObserver). Con movimiento reducido no hay entrada animada. Sin librerías nuevas.
- **Anclas:** `#como-funciona`, `#para-quien-es` y `#quienes-somos`; los enlaces de la barra ya apuntan ahí. Se compensa la altura de la barra (`scroll-margin-top`).
- **Cómo funciona** (`ambar`, texto `tinta`): titular Rubik con una palabra en Newsreader Italic (la idea *da capo*: volver al principio, practicar y repetir) y los pasos del método en fila (en columna en celular), cada uno con una foto real de accesorio como marca (metrónomo, diapasón, cejilla). Textos: [Titular pendiente] y [Pasos del método pendientes].
- **Para quién es** (`crema-suave`, texto `tinta`): tres bloques con los datos confirmados, **desde cero**, **jóvenes y adultos** y **en español**, cada uno con [Redacción pendiente]. Sin fotos de personas inventadas ni de banco.
- **Quiénes somos** (`bosque`, texto `crema`): [Texto pendiente] sobre el grupo de amigos músicos. Con fotos y nombres reales solo si se dan (pregunta 3); si no, solo texto grande, sin dibujos ni siluetas.
- **Revisión antes de enseñarla:** 375, 768 y 1440 px en los tres temas; sin scroll horizontal; objetivos de 44 px; contraste AA (tinta sobre ámbar 5,4; tinta sobre crema-suave 10,3; crema sobre bosque 8,5); las anclas llevan a su sitio con la barra encima; el peso que sube.

**6.6 Lista de espera o registro, y pie con contacto.** Lista de espera hecha (bloque `crema`, botón a `/registro`, "[Frase de la lista de espera pendiente]"); el pie ya existía. Falta decidir la pregunta 1 (qué pasa al enviar sin backend) y los datos de contacto.

Cada bloque pasa por la verificación de la sección 6 de este plan y se aprueba por separado, con su commit en `develop`.

### Fase 7 — Pulido final de responsive
El primer pase de celular y tableta ya se hizo (fase 6) y cada sección nueva nace responsive. Esta fase es el **pulido final** sobre **todas las rutas** de la SPA:
- celular en horizontal y pantallas muy bajas (p. ej. 667 px de alto);
- gestos táctiles finos (por ejemplo, deslizar para cambiar de instrumento, si se aprueba);
- revisión en dispositivos reales (iOS Safari y Android Chrome), zona segura de las pantallas con muesca y teclado virtual en los formularios;
- tipografía y espaciados finos entre puntos de corte.

### Fase 8 — Revisión final
- **Seguridad:**
  - `npm audit`;
  - sin secretos en el repositorio;
  - cabeceras recomendadas (CSP, `X-Content-Type-Options`, `Referrer-Policy`) para el despliegue;
  - enlaces externos con `rel="noopener"`.
- **Enlaces y botones:** recorrer todos; ninguno lleva a `#` ni a una página inexistente.
- **Accesibilidad:**
  - teclado completo;
  - foco visible;
  - contraste según `marca.md`;
  - `alt` en todas las fotos;
  - movimiento reducido;
  - revisión con axe y Lighthouse.
- **Velocidad:**
  - imágenes en AVIF/WebP con tamaño reservado;
  - carga diferida fuera de la portada;
  - fuentes con `font-display: swap`;
  - objetivos: LCP < 2.5 s, CLS < 0.1, sin tareas largas al cambiar de instrumento.
- **SEO:**
  - `lang="es"`;
  - título y descripción [pendientes];
  - un solo `h1`;
  - `robots.txt` y `sitemap.xml`;
  - URL canónica [dominio pendiente].
- **SPA:** título y descripción propios en cada ruta; enlaces internos sin recargar la página; ruta inexistente con su pantalla; CSP con `frame-src` limitado al reproductor de video.
- **Imagen para compartir:** 1200 × 630 con "DaCapo" sobre `bosque` y un instrumento recortado, hecha con los mismos elementos y no generada aparte.

### Fase 9 — Backend (nueva)
- Spring Boot + PostgreSQL en `/backend`.
- API del catálogo (instrumentos, cursos, clases): sustituye a `catalogo.json` cambiando solo el proveedor de `CatalogoRepositorio`.
- Ingreso y registro con contraseñas cifradas y sesión segura; da lógica a `/ingresar`, `/registro` y `/mi-aprendizaje`.
- Progreso del alumno por clase.

---

## 5. Fotos reales para la fase 5

**Reglas comunes:**
- Fotografía realista de estudio y objeto **completo**.
- Luz cálida y suave desde arriba a la izquierda, igual en todas las fotos.
- Ángulo de 3/4 ligeramente elevado.
- **Fondo liso de un color que no se parezca a la madera**, para recortar fácil (el color exacto se define en la fase 5).
- **Sin texto ni marcas comerciales.**
- Lado largo de 2400 px o más.
- La sombra no va en la foto: se pone en la web.

### Instrumentos (protagonistas de la portada y de las tarjetas)
| Archivo | Qué | Comprobación obligatoria |
|---|---|---|
| `guitarra.png` | Guitarra acústica completa, de pie con una ligera inclinación | 6 cuerdas, 6 clavijas, boca, puente, trastes |
| `violin.png` | Violín completo, tumbado en diagonal | 4 cuerdas, 4 clavijas, puente, efes, mentonera |
| `piano.png` | Piano vertical completo, de frente en 3/4 | Teclas negras en grupos alternos de 2 y 3; pedales visibles |

### Accesorios (adornos sueltos, 2–3 por instrumento)
| Archivo | Instrumento | Qué | Comprobación |
|---|---|---|---|
| `cejilla.png` | Guitarra | **Cejilla (*capo*) de guitarra**, guiño al nombre | Mecanismo de pinza claro |
| `pua-1.png`, `pua-2.png` | Guitarra | Púas en `terracota` y `crema` (colores de la marca) | Lisas, sin logo |
| `arco.png` | Violín | Arco de violín completo | Cerdas tensas, nuez y punta visibles |
| `colofonia.png` | Violín | Pastilla de colofonia en su estuche abierto | Sin texto en la etiqueta |
| `metronomo.png` | Piano | Metrónomo mecánico de pirámide | Péndulo y escala sin números legibles |
| `diapason.png` | Común | Diapasón metálico | Dos brazos y mango |

**Lote de prueba (fase 5, paso 2):** `guitarra`, `violin`, `piano`, `cejilla` y `metronomo`.

Otros usos sin fotos nuevas: las miniaturas de la cinta (sección 2) y las de las tarjetas (sección 3) reutilizan estas mismas fotos.

---

## 6. Cómo se verifica cada sección

Se repite para cada bloque antes de enseñártelo:

1. **Comparación visual:**
   - capturas a 375, 768 y 1440 px en los tres temas; la de 1440 × 900, al lado de su referencia del mapa;
   - sin scroll horizontal en ningún ancho;
   - objetivos táctiles de al menos 44 px, y nada que dependa solo de *hover*;
   - lista de qué se tomó y qué no se copió;
   - corrijo antes de mostrar.
2. **Marca:**
   - solo *tokens* de `marca.md`, sin colores sueltos;
   - Rubik y Newsreader Italic, sin una tercera familia;
   - sin degradados, neón ni dibujos CSS en lugar de fotos.
3. **Contraste:** todo texto cumple su ratio de `marca.md` (≥ 4.5, o ≥ 3 en texto grande), comprobado sobre su fondo real.
4. **Teclado:** se llega a todo con Tab, el foco es visible y el orden es lógico. En el selector, las flechas cambian de instrumento.
5. **Movimiento:**
   - solo se anima `transform`, `opacity` y variables de color;
   - con `prefers-reduced-motion` no hay desplazamientos;
   - sin errores en consola;
   - en la portada: cinco clics rápidos seguidos terminan siempre en el último instrumento.
6. **Rendimiento:** sin saltos de diseño al cargar (las imágenes tienen tamaño reservado). Al cambiar de instrumento no aparece un hueco, gracias a la precarga.
7. **Contenido:** ningún precio, profesor, cifra o testimonio inventado. Los textos pendientes se ven como pendientes.

---

## 7. Preguntas abiertas

**Respondidas (2026-12-09):**
- botón principal;
- los 5 enlaces de la barra;
- público;
- instrumentos de la portada.

Están en la sección 3.

**Pendientes antes de terminar la fase 6** (se puede construir con huecos marcados):
1. **¿Qué pasa al enviar la lista de espera mientras no exista el backend?**
   - Opción a: el formulario se construye y se conecta cuando exista Spring Boot; mientras tanto la web no se publica.
   - Opción b: el botón lleva a un formulario externo que ustedes elijan.

   No se guardará ningún correo en ningún sitio sin tu decisión.
2. **Textos:**
   - ~~frase de la portada~~ (hecha);
   - ~~palabras de la cinta~~ (hechas);
   - descripciones de los instrumentos;
   - explicación de "Cómo funciona" (hay texto provisional);
   - redacción de "Para quién es" (hay texto provisional);
   - "Quiénes somos" (solo el hueco "[Somos un grupo de músicos que...]");
   - frase de la lista de espera.
3. ¿Hay fotos o nombres reales del grupo para "Quiénes somos", o va solo texto?
4. ~~¿El cambio de tema afecta solo a la portada o a toda la página?~~ **Respondida (2026-12-09):** a toda la app, y persiste al recargar.
5. Dominio, redes sociales y datos de contacto para el pie y el SEO.
6. ~~Barra en la SPA~~ **Respondida (2026-12-09):** "Instrumentos" va a `/instrumentos`. "Cómo funciona", "Para quién es" y "Quiénes somos" irán a sus secciones de la portada cuando existan (fase 6.5). "Contacto" e "Ingresar" no entraron en la respuesta y siguen como están: "Contacto" lleva a `/#contacto` (el pie, al final de la portada) e "Ingresar" a `/ingresar`.
7. ~~Botón principal~~ **Respondida (2026-12-09):** por ahora sigue llevando a `/registro`. El texto "Únete a la lista de espera" no cambia (vive solo en `contenido.ts`).
8. ~~Contenido real de los cursos~~ **Respondida (2026-12-09):** pendiente; lo define Marlon (títulos, duraciones, niveles, videos y material). Hasta entonces se usan los datos de prueba marcados como tales.
