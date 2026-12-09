"""Convierte los recortes aprobados a AVIF y WebP en varios anchos para la web.

Uso: python convertir_web.py <marca/fotos> <salida>

Fuente de cada foto (se usan las versiones ajustadas, no los originales):
  piano -> prueba/recortes/piano-ajustado.png
  puas  -> lote2/recortes/puas-ajustadas.png
"""
import json
import sys
from pathlib import Path

from PIL import Image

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
    "puas": ("lote2/recortes/puas-ajustadas.png", [320, 640]),
    "colofonia": ("lote2/recortes/colofonia.png", [320, 640]),
    "diapason": ("lote2/recortes/diapason.png", [160, 320]),
}

manifest, total = {}, 0
for name, (rel, widths) in FUENTES.items():
    src = Image.open(FOTOS / rel).convert("RGBA")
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
    manifest[name] = entry
    print(f"{name:10s} {src.size} -> {entry['w']}")

(OUT / "fotos.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
print(f"TOTAL {total / 1024:.0f} KB en {len(list(OUT.glob('*.avif')))} AVIF + {len(list(OUT.glob('*.webp')))} WebP")
