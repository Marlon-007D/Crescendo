# Marca — Da Capo

> Estado: borrador para aprobación (fase 2).
> Imagen base: `marca/portada.png` (2688 × 1512 px).
> Público, cursos y textos se definen en la fase 4; este documento no los incluye.

## 1. Nombre y concepto

- **Nombre:** Da Capo (en textos corridos, dos palabras).
- **Logotipo:** **DaCapo** (una sola palabra, con la D y la C en mayúscula y sin espacio).
- **Concepto:** *da capo* significa "desde el principio". En una partitura indica volver al inicio y tocar otra vez. Para la marca quiere decir repetir, practicar y empezar de nuevo sin miedo.

## 2. Dirección visual

**Póster editorial con instrumentos reales.**

- **Letras gigantes** en crema sobre un fondo verde bosque. El logotipo o un titular ocupa casi todo el ancho, como en un póster.
- **Instrumentos reales y completos**, recortados y con sombra suave, delante de las letras, que quedan parcialmente tapadas. Esa superposición crea la profundidad.
- **Bloques de color planos** en terracota y ámbar: medios discos, arcos y cilindros bajos, como peanas de escenografía. Hacen de soporte y de ritmo visual.
- **La madera como color de acento.** Los tonos cálidos de los instrumentos completan la paleta sin necesidad de añadir colores.

Capas, de atrás hacia delante:

1. Fondo verde.
2. Letras crema.
3. Formas terracota y ámbar.
4. Instrumentos con su sombra.

Las capas son independientes para que en la web se muevan por separado (paralaje).

## 3. Paleta

Los valores *muestreados* son la mediana de zonas de `marca/portada.png`. Los *derivados* no aparecen en la imagen: se añaden para cumplir el contraste de texto.

### Verdes (fondo)
| Token | Hex | Origen | Uso |
|---|---|---|---|
| `bosque` | `#284E3C` | Muestreado: centro de la pared | Fondo principal |
| `bosque-profundo` | `#1F3E2F` | Muestreado: bordes de la pared | Secciones alternas, pie de página, viñeta |
| `musgo` | `#416E5A` | Muestreado: suelo | Superficies elevadas y paneles sobre el fondo |
| `tinta` | `#14281D` | Derivado | Texto sobre crema o ámbar, sombras (con opacidad) |

### Crema (letras)
| Token | Hex | Origen | Uso |
|---|---|---|---|
| `crema` | `#F8F4E9` | Muestreado: letras del logotipo | Logotipo, titulares, texto principal sobre verde |
| `crema-suave` | `#C9D6CB` | Derivado | Texto secundario sobre verde |

### Terracota y ámbar (formas)
| Token | Hex | Origen | Uso |
|---|---|---|---|
| `terracota` | `#C4763A` | Muestreado: cara iluminada de las formas | Bloques y formas planas |
| `ambar` | `#D8843F` | Muestreado: tapa de los discos | Botón principal, formas destacadas |
| `ambar-claro` | `#E29449` | Muestreado: luces de las formas | Acentos de texto sobre `bosque-profundo` |
| `terracota-sombra` | `#8E4C22` | Muestreado: cara en sombra de las formas | Lado oscuro de las formas y estados activos |

### Maderas (solo en fotos, como referencia)
| Instrumento | Hex | Origen |
|---|---|---|
| Guitarra (tapa) | `#AC6A34` | Muestreado |
| Violín | `#934121` | Muestreado |
| Piano (mueble) | `#915129` | Muestreado |
| Madera oscura | `#592B0C` | Muestreado: frente del piano |

Las maderas no se usan como color de interfaz. Sirven para comprobar que las fotos nuevas mantienen la misma temperatura.

### Contraste comprobado (WCAG)
| Texto sobre fondo | Ratio | Válido para |
|---|---|---|
| `crema` sobre `bosque` | 8.51 | Todo texto |
| `crema` sobre `bosque-profundo` | 10.68 | Todo texto |
| `crema` sobre `musgo` | 5.30 | Todo texto |
| `crema-suave` sobre `bosque` | 6.22 | Todo texto |
| `tinta` sobre `ambar` | 5.40 | Todo texto (botón principal) |
| `tinta` sobre `crema` | 14.14 | Todo texto |
| `ambar-claro` sobre `bosque-profundo` | 4.79 | Todo texto |
| `ambar-claro` sobre `bosque` | 3.82 | Solo texto grande (≥ 24 px, o ≥ 19 px en negrita) |
| `crema` sobre `terracota` | 3.18 | Solo texto grande |
| `terracota` sobre `bosque` | 2.67 | **Nunca para texto**: solo formas |

### Variables CSS
```css
:root {
  --dc-bosque: #284E3C;
  --dc-bosque-profundo: #1F3E2F;
  --dc-musgo: #416E5A;
  --dc-tinta: #14281D;
  --dc-crema: #F8F4E9;
  --dc-crema-suave: #C9D6CB;
  --dc-terracota: #C4763A;
  --dc-ambar: #D8843F;
  --dc-ambar-claro: #E29449;
  --dc-terracota-sombra: #8E4C22;
}
```

## 4. Tipografía

| Rol | Fuente | Pesos | Notas |
|---|---|---|---|
| Logotipo y titulares | **Rubik** | 800–900 | Sans-serif pesada con esquinas suavemente redondeadas. Interletraje de −0.02 em a −0.04 em en tamaños grandes |
| Texto e interfaz | **Rubik** | 400, 500, 600 | Cuerpo de 18 px con interlineado de 1.6. Etiquetas en 600, mayúsculas y +0.08 em |
| Acento editorial | **Newsreader** *Italic* | 400 | Solo frases cortas, entradillas o citas. Nunca en párrafos largos ni en botones |

- Las dos familias son de Google Fonts y se alojarán en el propio sitio (*self-hosted*) para no depender de terceros.
- Máximo dos familias. No añadir una tercera.

> **Decidido:** el logotipo usa **Rubik** (redondeada y pesada).
> El logotipo de `marca/portada.png` es una grotesca de remates rectos; en la web no se imita, porque se rehace con Rubik. Las fotos nuevas de la fase 5 no deben llevar texto.

## 5. Fotografía de instrumentos

- **Instrumentos reales y completos**, nunca cortados por el borde de su recorte. Madera natural con luz de estudio suave y cálida.
- **Exactitud física obligatoria:**
  - guitarra: 6 cuerdas y 6 clavijas;
  - violín: 4 cuerdas;
  - piano: teclas negras en grupos de 2 y 3 que se alternan.

  Una foto con errores se descarta, aunque sea bonita.
- **Recorte:** PNG o WebP con transparencia y bordes limpios, sin restos del fondo verde ni de las formas.
- **Sombra suave:** se aplica en la web con el color `tinta` en baja opacidad, nunca negro puro. Así se mueve con la capa del instrumento.
- **Orden de capas:** el instrumento siempre va delante de las letras gigantes. Debe tapar una parte, pero nunca dejar la palabra ilegible.
- **Sobre `marca/portada.png`:** sirve de base, pero sus recortes rondan los 700–1100 px de ancho, justos para usarlos a gran tamaño en pantallas de alta densidad. En la fase 5 se generarán fotos individuales a mayor resolución.

## 6. Formas planas

- Medios discos, arcos y cilindros bajos en `terracota` y `ambar`, con `terracota-sombra` en la cara oscura.
- Colores planos: sin degradados, brillos ni texturas.
- Su función es sostener o enmarcar un instrumento, o marcar el ritmo de una sección. No son decoración aleatoria.

## 7. Reglas de uso

**Sí**
- Logotipo "DaCapo" en `crema` sobre verde, o en `tinta` sobre `crema`.
- Espacio libre alrededor del logotipo de al menos la altura de la "a" minúscula.
- Tamaño mínimo del logotipo: 24 px de alto en pantalla.
- Un solo protagonista por composición: letras gigantes con 1 a 3 instrumentos.

**No**
- Copiar las letras de la imagen. El logotipo y todos los textos se rehacen en la web como texto o SVG.
- Degradados, brillos de neón, sombras negras duras ni efectos de vidrio.
- Instrumentos dibujados con CSS, ilustraciones o iconos que sustituyan una foto.
- Emojis como iconos.
- Deformar, inclinar o cambiar de color el logotipo fuera de la paleta.
- Inventar datos, profesores, precios o testimonios para rellenar.
