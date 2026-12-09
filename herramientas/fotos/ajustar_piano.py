"""Calienta solo la madera del piano recortado hacia la madera de portada.png.

Uso: python ajustar_piano.py <piano.png> <piano.jpg original> <portada.png> <salida.png> <mascara_debug.png>
"""
import sys

import numpy as np
from PIL import Image
from skimage.color import lab2rgb, rgb2lab
from skimage.registration import phase_cross_correlation

CUT, ORIG, PORTADA, OUT, DBG = sys.argv[1:6]
TARGET_DE = 5.5

cut = np.array(Image.open(CUT).convert("RGBA")).astype(np.float64)
rgb, alpha = cut[..., :3] / 255.0, cut[..., 3]
lab = rgb2lab(rgb)
L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
C = np.hypot(a, b)
hue = np.degrees(np.arctan2(b, a))


def ramp(x, lo, hi):
    return np.clip((x - lo) / (hi - lo), 0, 1)


# madera: marrón anaranjado con color; fuera teclas (sin color), latón (más amarillo y claro)
w = ramp(C, 8, 14)                       # teclas blancas/negras: casi sin croma
w *= 1 - ramp(hue, 64, 70)               # latón de pedales y bisagras: tono más amarillo
w *= ramp(hue, 30, 36)                   # nada rojizo-rosado fuera de rango
w *= 1 - ramp(L, 68, 74)                 # brillos muy claros (latón pulido, reflejos)
w *= (alpha > 0)
w3 = w[..., None]

# --- región de medida: la misma del panel superior usada antes en el original ---
orig = np.array(Image.open(ORIG).convert("RGB")).astype(np.float64)
Z = 1.06
x0, y0, x1, y1 = (int(v * Z) for v in (650, 280, 1500, 420))
# localizar el recorte dentro del original (desplazamiento por correlación de fase)
canvas = np.zeros(orig.shape[:2])
gray_cut = rgb.mean(axis=2) * (alpha > 0)
canvas[:gray_cut.shape[0], :gray_cut.shape[1]] = gray_cut
shift, _, _ = phase_cross_correlation(orig.mean(axis=2) / 255.0 * (canvas.sum() > 0), canvas)
dy, dx = (int(round(s)) for s in shift)
rx0, ry0, rx1, ry1 = x0 - dx, y0 - dy, x1 - dx, y1 - dy
print(f"desplazamiento recorte->original: dx={dx} dy={dy}")


def region_lab(arr_rgb01):
    reg = arr_rgb01[ry0:ry1, rx0:rx1].reshape(-1, 3)
    med = np.median(reg, axis=0)
    return rgb2lab(med[None, None, :])[0, 0], med


p = np.array(Image.open(PORTADA).convert("RGB")).astype(np.float64) / 255.0
S = 1.04
px0, py0, px1, py1 = (int(v * S) for v in (1900, 690, 2150, 760))
target_lab = rgb2lab(np.median(p[py0:py1, px0:px1].reshape(-1, 3), axis=0)[None, None, :])[0, 0]

cur_lab, cur_rgb = region_lab(rgb)
orig_lab = rgb2lab((np.median(orig[y0:y1, x0:x1].reshape(-1, 3), axis=0) / 255)[None, None, :])[0, 0]
print(f"comprobación región: recorte L{cur_lab[0]:.1f} a{cur_lab[1]:.1f} b{cur_lab[2]:.1f} | "
      f"original jpg L{orig_lab[0]:.1f} a{orig_lab[1]:.1f} b{orig_lab[2]:.1f}")
de0 = np.linalg.norm(cur_lab - target_lab)
delta = target_lab - cur_lab


def apply(k):
    new_lab = lab + w3 * (k * delta)[None, None, :]
    return np.clip(lab2rgb(new_lab), 0, 1)


# buscar k para dejar ΔE en el objetivo
lo, hi = 0.0, 1.0
for _ in range(20):
    k = (lo + hi) / 2
    de = np.linalg.norm(region_lab(apply(k))[0] - target_lab)
    if de > TARGET_DE:
        lo = k
    else:
        hi = k
k = (lo + hi) / 2
new_rgb = apply(k)
new_lab_reg, new_med = region_lab(new_rgb)
de_final = np.linalg.norm(new_lab_reg - target_lab)

# fuera de la madera no debe cambiar nada
changed = np.abs(new_rgb - rgb).max(axis=2) * 255
non_wood = (w < 0.01) & (alpha > 0)
print(f"k={k:.3f}  ΔE antes={de0:.1f}  ΔE después={de_final:.1f}")
print(f"portada #{''.join('%02X' % int(round(v * 255)) for v in lab2rgb(target_lab[None, None, :])[0, 0])}  "
      f"antes #{''.join('%02X' % int(round(v * 255)) for v in cur_rgb)}  "
      f"después #{''.join('%02X' % int(round(v * 255)) for v in new_med)}")
print(f"cambio fuera de la madera: máx {changed[non_wood].max():.2f} (0-255) en {non_wood.sum()} px")
print(f"madera afectada: {(w > 0.5).sum()} px de {(alpha > 0).sum()} visibles")

out = np.dstack([new_rgb * 255, alpha]).round().astype(np.uint8)
assert np.array_equal(out[..., 3], cut[..., 3].astype(np.uint8)), "el alfa cambió"
Image.fromarray(out, "RGBA").save(OUT, optimize=True)

dbg = np.dstack([np.full_like(w, 255), (1 - w) * 255, (1 - w) * 255, alpha]).astype(np.uint8)
Image.fromarray(dbg, "RGBA").save(DBG)
