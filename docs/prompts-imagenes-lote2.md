# Prompts de imágenes, lote 2 (accesorios), Da Capo

> Estado: guitarra, violín, piano, cejilla y metrónomo ya están aprobados y recortados. Este lote añade los accesorios que faltan.
> Herramienta: Google Flow, pestaña Images, mismos ajustes que el lote de prueba (máxima resolución disponible, 2 resultados por prompt, elegir el mejor).

## Reglas comunes (ya van dentro de cada prompt)

- Mismo fondo gris neutro claro, liso, sin degradado ni viñeta.
- Misma luz: cálida y suave desde arriba a la izquierda, ángulo 3/4 ligeramente desde arriba.
- Solo una sombra de contacto muy leve; la sombra real se pone en la web.
- Objeto completo, con margen amplio. Sin manos, estuches, textos, logotipos ni grabados.

## Archivos y formato

| Archivo | Formato | Dónde |
|---|---|---|
| `puas` | 1:1 | `marca/fotos/lote2/` |
| `arco` | 4:3 | `marca/fotos/lote2/` |
| `colofonia` | 1:1 | `marca/fotos/lote2/` |
| `diapason` | 3:4 | `marca/fotos/lote2/` |

---

## 1. Púas, `puas` · 1:1

```text
Photorealistic studio product photograph of three guitar picks lying separately on a surface, not touching each other and not overlapping, arranged loosely in a gentle diagonal line, three-quarter view from slightly above. Classic rounded-triangle shape, medium thickness celluloid with a soft satin finish. One pick in matte burnt-orange terracotta, one in warm cream, one in deep forest green. Plain smooth surface on every pick. All three picks are fully inside the frame with generous empty margin on every side. No guitar, no hands, no pick holder. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, sharp focus across all objects. No text, no logos, no engraving, no symbols anywhere.
```
**Comprobar:**
- exactamente 3 púas, separadas, sin tocarse (si se tocan, el recorte las une);
- sin letras ni dibujos en ninguna;
- el terracota se acerca a `#C4763A`, sin fluorescencia.

## 2. Arco de violín, `arco` · 4:3

```text
Photorealistic studio product photograph of one complete violin bow lying diagonally, frog at the lower left and tip at the upper right, three-quarter view from slightly above. Slender dark brown pernambuco stick, black ebony frog with a small mother-of-pearl eye and a thin silver ferrule, an adjustment screw with a black button at the end, thin silver-wrapped grip near the frog, flat natural white horsehair stretched evenly from frog to tip. The whole bow is fully inside the frame from the screw button to the tip, with generous empty margin on every side. No violin, no case, no hands. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, true-to-life colors, sharp focus along the entire bow. No text, no logos, no brand names, no engraving anywhere.
```
**Comprobar:**
- arco entero, del botón al extremo de la punta;
- crin recta y continua, sin cruces raros;
- sin marca en el talón;
- el color del palo casa con la madera del violín.

## 3. Colofonia, `colofonia` · 1:1

```text
Photorealistic studio product photograph of one round cake of violin rosin, translucent amber with a small natural crack on its surface, resting in a loosely folded square of soft cream cotton cloth with one corner folded back, three-quarter view from slightly above. The whole object is fully inside the frame and centered, with generous empty margin on every side. No box, no violin, no bow, no hands. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, sharp focus across the whole object. No text, no logos, no stamp, no label anywhere.
```
**Comprobar:**
- el ámbar se lee como colofonia, no como un caramelo ni una piedra;
- el paño es liso, sin estampado ni etiqueta;
- el tono ámbar no choca con `#D8843F`.

## 4. Diapasón, `diapason` · 3:4

```text
Photorealistic studio product photograph of one classic tuning fork, polished steel with a smooth rounded U-shaped fork of two parallel prongs and a short straight stem ending in a small rounded knob, standing upright and tilted slightly to the right, three-quarter view from slightly above. The whole tuning fork is fully inside the frame with generous empty margin on every side. No hands, no resonator box, no mallet. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, realistic steel highlights, sharp focus across the whole object. No text, no numbers, no letters, no markings, no engraving anywhere.
```
**Comprobar:**
- dos ramas paralelas y un solo mango;
- sin letras ni números grabados (los diapasones reales traen "A440");
- el acero no se pierde contra el gris: si el recorte sale mal, se genera otra con acero más oscuro.

---

## Si una foto sale casi bien: corrección con edición en Flow

```text
remove all text, numbers and engraving from the object
```
```text
the three picks must be fully separate, with clear space between them
```
```text
make the background a plain, evenly lit light neutral grey with no gradient
```
```text
show the whole object with more empty space around it
```
