"""Mediciones y zooms del lote 2.

Uso: python verificar_lote2.py <recortes_lote2>
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

REC = Path(sys.argv[1])
OUT = REC / "pruebas"
OUT.mkdir(exist_ok=True)
BOSQUE, CREMA = (0x28, 0x4E, 0x3C), (0xF8, 0xF4, 0xE9)


def load(n):
    return np.array(Image.open(REC / f"{n}.png").convert("RGBA")).astype(np.float32)


def runs(col, thr):
    on = col > thr
    edges = np.flatnonzero(np.diff(on.astype(np.int8)))
    starts = list(edges[~on[edges]] + 1) if len(edges) else []
    # devuelve lista de (inicio, fin) de tramos opacos
    out, inside, s = [], False, 0
    for i, v in enumerate(on):
        if v and not inside:
            inside, s = True, i
        elif not v and inside:
            inside = False
            out.append((s, i))
    if inside:
        out.append((s, len(on)))
    return out


def halo(arr):
    a = arr[..., 3] / 255
    rgb = arr[..., :3]
    comp = rgb * a[..., None] + np.array(BOSQUE) * (1 - a[..., None])
    solid = a > 0.98
    er = ndi.binary_erosion(solid, iterations=2)
    band = (a > 0.05) & ~er
    inner = er & ~ndi.binary_erosion(er, iterations=4)
    L = lambda x: (0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2])
    return L(comp[band]).mean() - L(comp[inner]).mean()


print("HALO sobre bosque (borde - interior; positivo alto = halo claro)")
for n in ["puas", "arco", "colofonia", "diapason"]:
    print(f"  {n:10s} {halo(load(n)):+6.1f}")

# --- ARCO: palo y crin separados, hueco transparente --------------------------
arr = load("arco")
a = arr[..., 3] / 255
h, w = a.shape
cols = range(int(w * 0.15), int(w * 0.85))
dos, gap_max, crin_w, palo_w = 0, [], [], []
for x in cols:
    r = runs(a[:, x], 0.5)
    if len(r) == 2:
        dos += 1
        (s1, e1), (s2, e2) = r
        gap = a[e1:s2, x]
        if len(gap):
            gap_max.append(gap.max())
        palo_w.append(e1 - s1)
        crin_w.append(e2 - s2)
total = len(cols)
print("ARCO (columnas del 15 % al 85 % del largo)")
print(f"  columnas con palo y crin separados: {dos}/{total} ({100 * dos / total:.1f} %)")
if gap_max:
    print(f"  opacidad máxima dentro del hueco: mediana {np.median(gap_max) * 255:.0f}/255, peor {max(gap_max) * 255:.0f}/255")
    print(f"  grosor crin (px, vertical): min {min(crin_w)} mediana {int(np.median(crin_w))} máx {max(crin_w)}")
    print(f"  grosor palo (px, vertical): min {min(palo_w)} mediana {int(np.median(palo_w))} máx {max(palo_w)}")

# --- DIAPASÓN: dos ramas, hueco transparente, ramas enteras ------------------
arr = load("diapason")
a = arr[..., 3] / 255
h, w = a.shape
rows = range(int(h * 0.05), int(h * 0.30))  # tramo recto de las ramas
dos, gaps, wl, wr = 0, [], [], []
for y in rows:
    r = runs(a[y, :], 0.5)
    if len(r) == 2:
        dos += 1
        (s1, e1), (s2, e2) = r
        gaps.append(a[y, e1:s2].max())
        wl.append(e1 - s1)
        wr.append(e2 - s2)
print("DIAPASÓN (tramo recto de las ramas)")
print(f"  filas con dos ramas separadas: {dos}/{len(rows)}")
if gaps:
    print(f"  opacidad máxima en el hueco: peor {max(gaps) * 255:.0f}/255")
    print(f"  ancho rama izq px: min {min(wl)} mediana {int(np.median(wl))} máx {max(wl)} | "
          f"rama der: min {min(wr)} mediana {int(np.median(wr))} máx {max(wr)}")
semi = ((a > 0.05) & (a < 0.95)).sum() / (a > 0.05).sum()
print(f"  píxeles semitransparentes: {100 * semi:.1f} % de la silueta")

# --- PÚAS: tres piezas separadas ----------------------------------------------
arr = load("puas")
a = arr[..., 3] / 255
lab, n = ndi.label(a > 0.5)
sizes = ndi.sum(a > 0.5, lab, index=np.arange(1, n + 1))
print(f"PÚAS: piezas opacas = {n}  (tamaños: {sorted(int(s) for s in sizes)[::-1][:5]})")

# --- COLOFONIA: una sola pieza, ámbar opaco y sin cambios ---------------------
arr = load("colofonia")
a = arr[..., 3] / 255
lab, n = ndi.label(a > 0.5)
sizes = sorted((int(s) for s in ndi.sum(a > 0.5, lab, index=np.arange(1, n + 1))), reverse=True)
print(f"COLOFONIA: piezas opacas = {n} (mayores: {sizes[:3]})")
rgb = arr[..., :3]
amber = (rgb[..., 0] > 150) & (rgb[..., 2] < 90) & (rgb[..., 0] - rgb[..., 2] > 110)
amber = ndi.binary_erosion(amber, iterations=3)
print(f"  ámbar: {amber.sum()} px; con alfa 255: {100 * (arr[..., 3][amber] == 255).mean():.2f} %")

# --- Zooms ------------------------------------------------------------------
zonas = {
    "arco-nuez": ("arco", (0.0, 0.62, 0.32, 1.0)),
    "arco-centro": ("arco", (0.42, 0.30, 0.62, 0.62)),
    "arco-punta": ("arco", (0.80, 0.0, 1.0, 0.22)),
    "puas-bordes": ("puas", (0.0, 0.0, 1.0, 1.0)),
    "colofonia-flecos": ("colofonia", (0.45, 0.0, 1.0, 0.5)),
    "colofonia-disco": ("colofonia", (0.25, 0.2, 0.8, 0.85)),
    "diapason-puntas": ("diapason", (0.0, 0.0, 1.0, 0.2)),
    "diapason-curva": ("diapason", (0.0, 0.38, 1.0, 0.62)),
    "diapason-bola": ("diapason", (0.0, 0.82, 1.0, 1.0)),
}
for zona, (n, (x0, y0, x1, y1)) in zonas.items():
    img = Image.open(REC / f"{n}.png").convert("RGBA")
    crop = img.crop((int(x0 * img.width), int(y0 * img.height), int(x1 * img.width), int(y1 * img.height)))
    tiles = []
    for c in (BOSQUE, CREMA):
        t = Image.new("RGBA", crop.size, c + (255,))
        t.alpha_composite(crop)
        tiles.append(t.convert("RGB"))
    row = Image.new("RGB", (crop.width * 2 + 16, crop.height), (255, 255, 255))
    row.paste(tiles[0], (0, 0))
    row.paste(tiles[1], (crop.width + 16, 0))
    row.save(OUT / f"zoom-{zona}.jpg", quality=92)
print("zooms ok")
