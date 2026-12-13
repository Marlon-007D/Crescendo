"""Lleva solo la púa terracota hacia #C4763A; crema y verde no se tocan.
Uso: python ajustar_pua.py <puas.png> <salida.png>"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab, lab2rgb

src, out = sys.argv[1:3]
arr = np.array(Image.open(src).convert("RGBA")).astype(np.float64)
rgb, alpha = arr[..., :3] / 255, arr[..., 3]
lab = rgb2lab(rgb)
target = rgb2lab(np.array([[[0xC4, 0x76, 0x3A]]]) / 255)[0, 0]

# piezas: la terracota es la de mayor a* medio
lbl, n = ndi.label(alpha > 0)
ids = range(1, n + 1)
sizes = ndi.sum(np.ones_like(alpha), lbl, ids)
big = [i for i, s in zip(ids, sizes) if s > 10000]
a_med = {i: np.median(lab[..., 1][(lbl == i) & (alpha > 250)]) for i in big}
terra = max(a_med, key=a_med.get)
print("piezas grandes:", len(big), {i: round(v, 1) for i, v in a_med.items()}, "-> terracota", terra)
mask = (lbl == terra)
core = mask & (alpha > 250) & ndi.binary_erosion(mask, iterations=12)  # cara, sin borde ni canto

def med_lab(l):
    m = np.median(lab2rgb(l)[core], axis=0)
    return rgb2lab(m[None, None, :])[0, 0], m

hexs = lambda m: "#" + "".join("%02X" % int(round(v * 255)) for v in m)
cur, cur_rgb = med_lab(lab)
de0 = np.linalg.norm(cur - target)
delta = target - cur
new = lab.copy()
new[mask] += delta  # mismo desplazamiento a toda la pieza: conserva luces, sombras y canto
new_rgb = np.clip(lab2rgb(new), 0, 1)
after, after_rgb = med_lab(rgb2lab(new_rgb))
de1 = np.linalg.norm(after - target)
print(f"antes {hexs(cur_rgb)} L{cur[0]:.1f} a{cur[1]:.1f} b{cur[2]:.1f}  ΔE {de0:.1f}")
print(f"después {hexs(after_rgb)} L{after[0]:.1f} a{after[1]:.1f} b{after[2]:.1f}  ΔE {de1:.1f}")
print(f"objetivo #C4763A L{target[0]:.1f} a{target[1]:.1f} b{target[2]:.1f}")
clip = ((lab2rgb(new)[mask] < 0) | (lab2rgb(new)[mask] > 1)).any(axis=1).mean()
print(f"píxeles recortados de gama en la púa: {100*clip:.2f} %")
o = np.dstack([new_rgb * 255, alpha]).round().astype(np.uint8)
diff = np.abs(o[..., :3].astype(int) - arr[..., :3].astype(int)).max(axis=2)
print(f"cambio fuera de la terracota: máx {diff[~mask].max()} (0-255)")
assert np.array_equal(o[..., 3], arr[..., 3].astype(np.uint8))
Image.fromarray(o, "RGBA").save(out, optimize=True)
