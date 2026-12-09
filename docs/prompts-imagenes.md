# Prompts de imágenes — Da Capo (fase 5)

> Estado: **lote de prueba** (5 fotos). El resto se escribe cuando el lote esté aprobado y recortado.
> Herramienta: Google Flow, pestaña *Images*.
> Objetivo de la prueba: comprobar que cada foto se **recorta limpia**, que la luz y la escala casan entre fotos y que la anatomía de cada instrumento es correcta.

## Ajustes en Flow (todas las fotos)

| Ajuste | Valor |
|---|---|
| Modelo | **Nano Banana Pro** (o el mejor disponible en tu plan) |
| Resultados por prompt | **4**; eliges el mejor |
| Formato | El indicado en cada foto. Si Flow no ofrece 3:4 o 4:3, usa **1:1** |
| Resolución al descargar | La mayor disponible (**4K** si aparece; mínimo 2K) |
| Texto en la imagen | Ninguno. Si aparece una marca o un nombre, se descarta o se corrige con edición |

## Reglas comunes (ya van dentro de cada prompt)

- Fotografía realista de producto y objeto **completo**, con margen amplio por todos los lados.
- **Fondo:** gris neutro claro, liso y uniforme, sin degradado ni viñeta. Se elige así porque contrasta con la madera, con el metal y con el naranja, y no tiñe los bordes de verde ni de crema.
- **Luz:** cálida y suave desde arriba a la izquierda, la misma en las 5 fotos. Así, al ponerlas juntas en la web, las sombras coinciden.
- **Ángulo:** 3/4, ligeramente desde arriba.
- **Sombra:** solo una sombra de contacto muy leve, que se pierde al recortar. La sombra real se pone en la web.
- **Sin** manos, soportes, estuches, correas, textos, logotipos ni etiquetas.

## Dónde guardarlas

Guárdalas en `marca/fotos/prueba/` con estos nombres exactos (si Flow descarga JPG, deja la extensión que traiga):

| Archivo | Formato en Flow |
|---|---|
| `guitarra` | 3:4 |
| `violin` | 4:3 |
| `piano` | 4:3 |
| `cejilla` | 1:1 |
| `metronomo` | 3:4 |

---

## 1. Guitarra — `guitarra` · 3:4

```text
Photorealistic studio product photograph of one complete acoustic guitar, standing upright and tilted about 8 degrees to the right, three-quarter view from slightly above. Natural spruce top with fine straight grain, mahogany back and sides, dark rosewood fingerboard and bridge, thin cream binding, round soundhole with a simple ring rosette. Exactly six steel strings running from the bridge over the soundhole and along the whole neck to the headstock, all six clearly visible, evenly spaced and countable. Exactly six tuning machines, three on each side of the headstock. Metal frets along the neck. The whole guitar is fully inside the frame, from the tip of the headstock to the bottom of the body, with generous empty margin on every side. No stand, no strap, no hands, no cable, no case. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, true-to-life wood colors, sharp focus across the entire instrument. No text, no logos, no brand names, no labels anywhere.
```
**Comprobar:**
- 6 cuerdas que se puedan contar de principio a fin;
- 6 clavijas (3 + 3);
- guitarra entera con margen;
- sin marca en la pala.

## 2. Violín — `violin` · 4:3

```text
Photorealistic studio product photograph of one complete violin lying diagonally, scroll pointing to the upper right and chinrest to the lower left, three-quarter view from slightly above. Warm reddish-brown varnish over flamed maple and spruce, black ebony fingerboard, pegs, tailpiece and chinrest, a carved scroll, two f-holes, and a light maple bridge standing upright between them. Exactly four strings running from the tailpiece over the bridge and along the fingerboard into the pegbox. Exactly four tuning pegs, two on each side of the pegbox. The whole violin is fully inside the frame with generous empty margin on every side. No bow, no case, no shoulder rest, no hands. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, true-to-life wood colors, sharp focus across the entire instrument. No text, no logos, no labels anywhere.
```
**Comprobar:**
- 4 cuerdas y 4 clavijas (2 + 2);
- puente de pie entre las dos efes;
- voluta completa;
- sin arco.

## 3. Piano — `piano` · 4:3

```text
Photorealistic studio product photograph of one complete upright piano in warm walnut wood, three-quarter view from the front left, camera at about chest height. Keyboard lid open showing the full keyboard: white keys with raised black keys arranged exactly like a real piano, black keys in alternating groups of two and three across the whole keyboard, never two groups of three side by side. Plain fallboard with no name and no logo, music desk folded flat with no sheet music, two front legs, three brass pedals at the bottom, small brass casters. The whole piano is fully inside the frame, from the top lid to the casters, with generous empty margin on every side. No bench, no lamp, no objects on top, no hands. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, true-to-life wood colors, sharp focus across the entire instrument. No text, no logos, no brand names anywhere.
```
**Comprobar:**
- teclas negras en grupos alternos de 2 y 3, sin dos grupos de 3 seguidos;
- tapa del teclado lisa, sin nombre;
- pedales y ruedas visibles;
- piano entero con margen.

## 4. Cejilla — `cejilla` · 1:1

```text
Photorealistic studio product photograph of one guitar capo, spring-loaded trigger clamp style, made of matte burnt-orange terracotta anodized aluminum with black rubber pads and a visible steel spring, shown closed, three-quarter view from slightly above. The whole capo is fully inside the frame and centered, with generous empty margin on every side. No guitar, no hands. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, sharp focus across the whole object. No text, no engraving, no logos anywhere.
```
**Comprobar:**
- se reconoce como cejilla: pinza, muelle y gomas;
- el naranja es cercano a `terracota` (#C4763A), no fluorescente;
- sin grabados.

## 5. Metrónomo — `metronomo` · 3:4

```text
Photorealistic studio product photograph of one classic mechanical pyramid metronome in warm walnut wood, front three-quarter view from slightly above. Front cover removed, showing the metal pendulum rod with a sliding brass weight, the pendulum slightly tilted to the left as if mid-swing. The tempo scale behind the pendulum shows only small plain tick marks, with no numbers and no words. Small brass winding key on the side. The whole metronome is fully inside the frame with generous empty margin on every side. No hands, no other objects. Plain, evenly lit, light neutral grey seamless studio backdrop, no gradient, no vignette, only a very faint soft contact shadow. Soft warm key light from the upper left with gentle fill, true-to-life wood colors, sharp focus across the whole object. No text, no numbers, no logos anywhere.
```
**Comprobar:**
- péndulo con pesa;
- escala sin números ni letras;
- forma de pirámide completa.

---

## Si una foto sale casi bien: corrección con edición en Flow

Usa la edición de la imagen elegida en lugar de generar otra. Por ejemplo:

```text
the guitar must have exactly six strings and six tuning pegs, three on each side
```
```text
remove all text and logos from the piano fallboard
```
```text
make the background a plain, evenly lit light neutral grey with no gradient
```
```text
show the whole instrument with more empty space around it
```

## Qué reviso yo cuando me las pases

| Prueba | Cómo |
|---|---|
| Anatomía | Cuento cuerdas, clavijas y grupos de teclas sobre la imagen ampliada |
| Resolución | Lado largo ≥ 2400 px. Si solo llega a 2K, te aviso antes de seguir |
| Recorte | Bordes limpios en cuerdas, clavijas, voluta y patas del piano; sin halo gris |
| Casado | Las 5 recortadas juntas sobre `bosque`, `crema` y `crema-suave`, con la sombra de la web: misma luz, escala creíble y madera de la misma temperatura que en `marca/portada.png` |
| Formato | Compruebo el formato real del archivo (`portada.png` resultó ser un JPEG) |
