"""Los 9 recortes juntos sobre bosque, crema y crema-suave con la sombra web.
Uso: python componer9.py <recortes_prueba> <recortes_lote2>"""
import sys
from pathlib import Path
from PIL import Image, ImageFilter
P1, P2 = Path(sys.argv[1]), Path(sys.argv[2])
OUT = P2 / "pruebas"
FONDOS = {"bosque": (0x28, 0x4E, 0x3C), "crema": (0xF8, 0xF4, 0xE9), "crema-suave": (0xC9, 0xD6, 0xCB)}
TINTA = (0x14, 0x28, 0x1D)

def shadow_for(img, dy=48, blur=64, opacity=0.35):
    a = img.split()[3]
    sh = Image.new("RGBA", img.size, TINTA + (0,))
    sh.putalpha(a.point(lambda v: int(v * opacity)))
    pad = blur * 3
    c = Image.new("RGBA", (img.width + pad * 2, img.height + pad * 2 + dy), (0, 0, 0, 0))
    c.alpha_composite(sh, (pad, pad + dy))
    c = c.filter(ImageFilter.GaussianBlur(blur / 2))
    c.alpha_composite(img, (pad, pad))
    return c, pad

def scaled(img, h):
    return img.resize((round(img.width * h / img.height), h), Image.LANCZOS)

W, H = 2880, 1800
filas = [  # (base_y, [(carpeta, archivo, alto)])
    (860, [(P1, "guitarra", 720), (P1, "violin", 290), (P1, "piano-ajustado", 610),
           (P1, "metronomo", 250), (P1, "cejilla", 85)]),
    (1680, [(P2, "arco", 520), (P2, "puas-ajustadas", 200), (P2, "colofonia", 330), (P2, "diapason", 560)]),
]
GAP = 110
for fondo, col in FONDOS.items():
    canvas = Image.new("RGBA", (W, H), col + (255,))
    for base, items in filas:
        imgs = [scaled(Image.open(d / f"{n}.png").convert("RGBA"), h) for d, n, h in items]
        total = sum(i.width for i in imgs) + GAP * (len(imgs) - 1)
        x = (W - total) // 2
        for img in imgs:
            comp, pad = shadow_for(img)
            canvas.alpha_composite(comp, (x - pad, base - img.height - pad))
            x += img.width + GAP
    canvas.convert("RGB").save(OUT / f"conjunto9-{fondo}.jpg", quality=90)
print("ok")
