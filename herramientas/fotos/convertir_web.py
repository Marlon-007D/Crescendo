"""Convierte los recortes aprobados a AVIF y WebP en varios anchos para la web.

Uso: python convertir_web.py <marca/fotos> <salida>

Fuente de cada foto (se usan las versiones ajustadas, no los originales):
  piano -> prueba/recortes/piano-ajustado.png
  puas  -> lote2/recortes/puas-ajustadas.png
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

FOTOS, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

# nombre web, archivo fuente, anchos (px reales; el mayor cubre pantalla 2x)
FUENTES = {
    "guitarra": ("prueba/recortes/guitarra.png", [480, 800, 1200]),
    "violin": ("prueba/recortes/violin.png", [640, 1000, 1600]),
    "piano": ("prueba/recortes/piano-ajustado.png", [640, 1000, 1600]),
    "metronomo": ("prueba/recortes/metronomo.png", [240, 480]),
    "cejilla": ("prueba/recortes/cejilla.png", [160, 320]),
    "arco": ("lote2/recortes/arco.png", [480, 960]),
    "colofonia": ("lote2/recortes/colofonia.png", [320, 640]),
    "diapason": ("lote2/recortes/diapason.png", [160, 320]),
}

# las tres púas salen de una sola foto: se separan en archivos propios
# (la verde se pierde sobre bosque y la crema sobre crema, así que se usan por separado)
puas = np.array(Image.open(FOTOS / "lote2/recortes/puas-ajustadas.png").convert("RGBA"))
lbl, n = ndi.label(puas[..., 3] > 0)
# (etiqueta, recuadro) ordenados de izquierda a derecha; la etiqueta se guarda aparte
# porque el recuadro de una púa puede incluir un trozo de la vecina
piezas = sorted(enumerate(ndi.find_objects(lbl), start=1), key=lambda p: p[1][1].start)
SUELTAS = {}
for color, (idx, sl) in zip(["terracota", "crema", "verde"], piezas):
    pieza = puas[sl].copy()
    pieza[..., 3] = np.where(lbl[sl] == idx, pieza[..., 3], 0)
    pieza = np.pad(pieza, ((16, 16), (16, 16), (0, 0)))
    SUELTAS[f"pua-{color}"] = Image.fromarray(pieza, "RGBA")
    FUENTES[f"pua-{color}"] = (None, [160, 320])

# miniaturas del selector: alto fijo
MINI_ALTO = 112

manifest, total = {}, 0
for name, (rel, widths) in FUENTES.items():
    src = SUELTAS[name] if rel is None else Image.open(FOTOS / rel).convert("RGBA")
    entry = {"ratio": round(src.width / src.height, 4), "w": []}
    for w in widths:
        if w > src.width:
            w = src.width
        h = round(src.height * w / src.width)
        im = src.resize((w, h), Image.LANCZOS)
        for ext, kw in (("avif", {"quality": 60, "speed": 4}), ("webp", {"quality": 82, "method": 6})):
            p = OUT / f"{name}-{w}.{ext}"
            im.save(p, **kw)
            total += p.stat().st_size
        entry["w"].append(w)
    if name in ("guitarra", "violin", "piano"):
        mw = round(src.width * MINI_ALTO / src.height)
        im = src.resize((mw, MINI_ALTO), Image.LANCZOS)
        for ext, kw in (("avif", {"quality": 60, "speed": 4}), ("webp", {"quality": 82, "method": 6})):
            p = OUT / f"{name}-mini.{ext}"
            im.save(p, **kw)
            total += p.stat().st_size
        entry["mini"] = [mw, MINI_ALTO]
    entry["alto_max"] = round(src.height * entry["w"][-1] / src.width)
    manifest[name] = entry
    print(f"{name:10s} {src.size} -> {entry['w']}")

(OUT / "fotos.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
print(f"TOTAL {total / 1024:.0f} KB en {len(list(OUT.glob('*.avif')))} AVIF + {len(list(OUT.glob('*.webp')))} WebP")
