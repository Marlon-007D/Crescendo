"""Pruebas de los recortes: composición con sombra web, zooms de bordes, halo y madera.

Uso: python componer.py <carpeta_recortes> <portada.png> <carpeta_originales>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

REC = Path(sys.argv[1])
PORTADA = Path(sys.argv[2])
ORIG = Path(sys.argv[3])
OUT = REC / "pruebas"
OUT.mkdir(exist_ok=True)

FONDOS = {"bosque": "#284E3C", "crema": "#F8F4E9", "crema-suave": "#C9D6CB"}
TINTA = (0x14, 0x28, 0x1D)


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def load(name):
    return Image.open(REC / f"{name}.png").convert("RGBA")


def shadow_for(img, dy, blur, opacity):
    """Equivalente a CSS filter: drop-shadow(0 dy blur rgba(tinta, opacity))."""
    a = img.split()[3]
    sh = Image.new("RGBA", img.size, TINTA + (0,))
    sh.putalpha(a.point(lambda v: int(v * opacity)))
    pad = blur * 3
    canvas = Image.new("RGBA", (img.width + pad * 2, img.height + pad * 2 + dy), (0, 0, 0, 0))
    canvas.alpha_composite(sh, (pad, pad + dy))
    canvas = canvas.filter(ImageFilter.GaussianBlur(blur / 2))
    canvas.alpha_composite(img, (pad, pad))
    return canvas, pad


def scaled(img, height):
    w = round(img.width * height / img.height)
    return img.resize((w, height), Image.LANCZOS)


# --- 1. Composición conjunta sobre los tres fondos ---------------------------
W, H = 2880, 1620  # 1440x810 a 2x
layout = [  # nombre, alto en px (escala creíble entre objetos), x, y_base
    ("guitarra", 1100, 160, 1480),
    ("violin", 440, 650, 1480),
    ("piano", 930, 1340, 1480),
    ("metronomo", 380, 2390, 1480),
    ("cejilla", 125, 2670, 1480),
]
for fondo, hx in FONDOS.items():
    canvas = Image.new("RGBA", (W, H), hex2rgb(hx) + (255,))
    for name, h, x, base in layout:
        img = scaled(load(name), h)
        comp, pad = shadow_for(img, dy=48, blur=64, opacity=0.35)
        canvas.alpha_composite(comp, (x - pad, base - h - pad))
    canvas.convert("RGB").save(OUT / f"conjunto-{fondo}.jpg", quality=90)

# --- 2. Zooms de bordes críticos (a tamaño real, sobre bosque y crema) -------
# coordenadas relativas (x0, y0, x1, y1) en el recorte, 0-1
zonas = {
    "guitarra-pala": ("guitarra", (0.35, 0.0, 0.85, 0.2)),
    "guitarra-boca": ("guitarra", (0.15, 0.5, 0.75, 0.75)),
    "violin-voluta": ("violin", (0.7, 0.0, 1.0, 0.35)),
    "violin-mentonera": ("violin", (0.0, 0.45, 0.35, 0.95)),
    "piano-patas": ("piano", (0.0, 0.6, 0.6, 1.0)),
    "piano-pata-der": ("piano", (0.7, 0.55, 1.0, 1.0)),
    "cejilla-muelle": ("cejilla", (0.2, 0.15, 0.8, 0.85)),
    "metronomo-pendulo": ("metronomo", (0.0, 0.1, 0.6, 0.55)),
    "metronomo-llave": ("metronomo", (0.6, 0.5, 1.0, 0.85)),
}
for zona, (name, (x0, y0, x1, y1)) in zonas.items():
    img = load(name)
    box = (int(x0 * img.width), int(y0 * img.height), int(x1 * img.width), int(y1 * img.height))
    crop = img.crop(box)
    tiles = []
    for fondo in ("bosque", "crema"):
        t = Image.new("RGBA", crop.size, hex2rgb(FONDOS[fondo]) + (255,))
        t.alpha_composite(crop)
        tiles.append(t)
    row = Image.new("RGB", (crop.width * 2 + 16, crop.height), (255, 255, 255))
    row.paste(tiles[0].convert("RGB"), (0, 0))
    row.paste(tiles[1].convert("RGB"), (crop.width + 16, 0))
    row.save(OUT / f"zoom-{zona}.jpg", quality=92)

# --- 3. Halo: luminancia del borde frente al interior sobre bosque ------------
def lum(rgb):
    return (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2])

print("HALO (sobre bosque; un halo gris aparece como borde mucho más claro que el interior cercano)")
bosque = np.array(hex2rgb(FONDOS["bosque"]), dtype=np.float32)
for name in ["guitarra", "violin", "piano", "cejilla", "metronomo"]:
    arr = np.array(load(name)).astype(np.float32)
    a = arr[..., 3] / 255.0
    rgb = arr[..., :3]
    comp = rgb * a[..., None] + bosque * (1 - a[..., None])
    solid = a > 0.98
    # banda de borde: semitransparente o sólido pegado a transparente
    er = np.array(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 0
    band = (a > 0.05) & ~er
    inner = er & ~(np.array(Image.fromarray((er * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9))) > 0)
    lb, li = lum(comp[band]).mean(), lum(comp[inner]).mean()
    grey = comp[band]
    sat = (grey.max(axis=1) - grey.min(axis=1)).mean()
    sat_in = (comp[inner].max(axis=1) - comp[inner].min(axis=1)).mean()
    print(f"  {name:10s} borde L={lb:6.1f}  interior L={li:6.1f}  dif={lb - li:+6.1f}  "
          f"saturación borde={sat:5.1f} interior={sat_in:5.1f}  píxeles borde={band.sum()}")

# --- 4. Madera frente a portada.png ------------------------------------------
def srgb2lab(rgb):
    c = np.array(rgb, dtype=np.float64) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = M @ c / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.array([116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])])


def med(path, box):
    im = Image.open(path).convert("RGB").crop(box)
    return np.median(np.array(im).reshape(-1, 3), axis=0)


S = 1.04  # portada: coordenadas medidas en la vista reducida
portada = {
    "guitarra": med(PORTADA, tuple(int(v * S) for v in (290, 880, 400, 1000))),
    "violin": med(PORTADA, tuple(int(v * S) for v in (1150, 1040, 1260, 1130))),
    "piano": med(PORTADA, tuple(int(v * S) for v in (1900, 690, 2150, 760))),
}
Z = 1.06  # fotos nuevas: coordenadas medidas en la vista reducida
nuevas = {
    "guitarra": med(ORIG / "guitarra.jpg", tuple(int(v * Z) for v in (520, 1650, 760, 1850))),
    "violin": med(ORIG / "violin.jpg", tuple(int(v * Z) for v in (560, 1050, 820, 1200))),
    "piano": med(ORIG / "piano.jpg", tuple(int(v * Z) for v in (650, 280, 1500, 420))),
}
print("MADERA (mediana; ΔE76 < ~10 = muy parecido, 10-20 = notable, > 20 = distinta)")
for k in portada:
    p, n = portada[k], nuevas[k]
    lp, ln = srgb2lab(p), srgb2lab(n)
    de = float(np.linalg.norm(lp - ln))
    hexp = "#%02X%02X%02X" % tuple(int(v) for v in p)
    hexn = "#%02X%02X%02X" % tuple(int(v) for v in n)
    print(f"  {k:9s} portada {hexp}  nueva {hexn}  L {lp[0]:.0f}->{ln[0]:.0f}  "
          f"a {lp[1]:.0f}->{ln[1]:.0f}  b {lp[2]:.0f}->{ln[2]:.0f}  ΔE76={de:.1f}")
