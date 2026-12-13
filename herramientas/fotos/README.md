# Herramientas de fotos

Scripts con los que se recortaron y prepararon las fotos de producto. Se ejecutan con Python en un entorno virtual aparte que tenga `rembg` (CPU), `scikit-image` y `scipy`. Ese entorno no se guarda en el repositorio.

| Script | Qué hace |
|---|---|
| `recortar.py` | Recorta el fondo con BiRefNet (`birefnet-general`), quita la sombra de contacto, descontamina el borde con el fondo local y aplica 1 px de filo (`choke`). |
| `ajustar_piano.py` | Calienta solo la madera del piano hacia `#915129` (objetivo ΔE 5–6). Deja intactos teclas, latón y alfa. |
| `ajustar_pua.py` | Lleva la púa terracota a `#C4763A`. Deja intactos la crema, la verde y el alfa. |
| `componer.py`, `componer9.py` | Montan los recortes sobre bosque, crema y crema-suave con la sombra de la web. |
| `verificar_lote2.py` | Mide halos, el hueco del arco, las ramas del diapasón y las piezas sueltas, y genera zooms. |
| `convertir_web.py` | Genera AVIF y WebP en varios anchos para la web, más `fotos.json`. |

Ejemplos:

```
python recortar.py marca/fotos/lote2 birefnet-general marca/fotos/lote2/recortes choke puas,arco noholes
python convertir_web.py marca/fotos frontend/public/fotos
```

Los originales y los recortes de `marca/fotos/` no se suben a git. A la web solo va lo que genera `convertir_web.py`.
