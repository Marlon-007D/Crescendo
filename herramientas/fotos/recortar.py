"""Recorte v3: máscara suave del modelo + fondo local + huecos + sombra.

Uso: python recortar3.py <carpeta_prueba> <modelo> [<carpeta_salida>]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from rembg import new_session, remove
from scipy import ndimage as ndi

SRC = Path(sys.argv[1])
MODEL = sys.argv[2]
OUT = Path(sys.argv[3]) if len(sys.argv) > 3 else SRC / "recortes"
OUT.mkdir(parents=True, exist_ok=True)
NAMES = sys.argv[5].split(",") if len(sys.argv) > 5 else ["guitarra", "violin", "piano", "cejilla", "metronomo"]
HOLES = not (len(sys.argv) > 6 and sys.argv[6] == "noholes")
CHOKE = len(sys.argv) > 4 and sys.argv[4] == "choke"

session = new_session(MODEL)
for name in NAMES:
    src = next(SRC.glob(f"{name}.*"))
    im = Image.open(src).convert("RGB")
    rgb = np.array(im).astype(np.float32)
    m = np.array(remove(im, session=session, only_mask=True)).astype(np.float32) / 255.0

    # fondo local: media de los píxeles de fondo seguro, difuminada (convolución normalizada)
    sure_bg = (m < 0.02).astype(np.float32)
    sig = 30
    num = np.stack([ndi.gaussian_filter(rgb[..., c] * sure_bg, sig) for c in range(3)], axis=2)
    den = ndi.gaussian_filter(sure_bg, sig)[..., None]
    bg_local = num / np.maximum(den, 1e-3)
    bg_global = np.median(rgb[sure_bg > 0], axis=0)
    bg_local = np.where(den > 0.05, bg_local, bg_global)

    alpha = m.copy()
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    lum = rgb.mean(axis=2)

    # sombra de contacto: más oscura que el fondo local, sin color, donde el modelo duda
    shadow = (m < 0.6) & (chroma < 14) & (lum < bg_local.mean(axis=2) - 3)
    alpha[shadow] = 0

    # huecos cerrados del color del fondo (gris claro sin color) dentro del objeto
    hole_like = (alpha > 0.3) & (chroma < 8) & (np.abs(lum - bg_global.mean()) < 22)
    lab, n = ndi.label(hole_like)
    holes = 0
    if n and HOLES:
        sizes = ndi.sum(hole_like, lab, index=np.arange(1, n + 1))
        big_ids = np.where(sizes >= 1500)[0] + 1
        big = ndi.binary_dilation(np.isin(lab, big_ids), iterations=2)
        alpha[big] = 0
        holes = len(big_ids)

    alpha[alpha < 0.04] = 0
    alpha = np.clip((alpha - 0.04) / 0.92, 0, 1)
    if CHOKE:
        # recorta 1 px del borde para quitar el filo claro del fondo
        alpha = ndi.grey_erosion(alpha, size=(3, 3))

    # descontaminar con el fondo local
    a = alpha[..., None]
    edge = (alpha > 0) & (alpha < 0.98)
    ac = np.clip(a, 0.2, 1)
    fixed = (rgb - (1 - ac) * bg_local) / ac
    out_rgb = np.where(edge[..., None], fixed, rgb)

    rgba = np.dstack([np.clip(out_rgb, 0, 255), alpha * 255]).astype(np.uint8)
    img = Image.fromarray(rgba, "RGBA")
    bbox = img.getbbox()
    pad = 24
    img = img.crop((max(bbox[0] - pad, 0), max(bbox[1] - pad, 0),
                    min(bbox[2] + pad, img.width), min(bbox[3] + pad, img.height)))
    img.save(OUT / f"{name}.png", optimize=True)
    print(f"recorte {name}: {img.size} huecos={holes} borde={int(edge.sum())}")
