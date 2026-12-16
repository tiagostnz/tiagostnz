"""Transforma uma foto em assets/portrait.json (grade de níveis de cor).

Uso (uma vez, ou quando trocar a foto):
    pip install pillow numpy opencv-python-headless "rembg[cpu]"
    python tools/pixelate.py caminho/da/foto.jpg --crop 230,430,870,1070

O --crop é x1,y1,x2,y2 em pixels da foto: escolha um quadrado com cabeça e ombros.
Saída: assets/portrait.json, que o scripts/generate.mjs usa para desenhar o header.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from rembg import new_session, remove

GRID = 44
LEVELS = 6

p = argparse.ArgumentParser()
p.add_argument("photo")
p.add_argument("--crop", help="x1,y1,x2,y2")
p.add_argument("--out", default="assets/portrait.json")
args = p.parse_args()

img = Image.open(args.photo).convert("RGB")
if args.crop:
    img = img.crop(tuple(int(v) for v in args.crop.split(",")))

# tira o fundo (modelo leve, específico para pessoas)
cut = remove(img, session=new_session("u2net_human_seg")).convert("RGBA")
w, h = cut.size
side = min(w, h)
cut = cut.crop(((w - side) // 2, 0, (w + side) // 2, side))

# realça o contraste do rosto antes de reduzir
rgba = np.asarray(cut)
gray = cv2.cvtColor(rgba[..., :3], cv2.COLOR_RGB2GRAY)
gray = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(6, 6)).apply(gray)
small = Image.fromarray(np.dstack([gray, rgba[..., 3]]), "LA").resize((GRID, GRID), Image.LANCZOS)
a = np.asarray(small).astype(float)
lum, alpha = a[..., 0], a[..., 1]
mask = alpha > 110
lo, hi = np.percentile(lum[mask], [3, 99])
norm = np.clip((lum - lo) / (hi - lo), 0, 1) ** 1.3
levels = np.minimum((norm * LEVELS).astype(int), LEVELS - 1)
levels[~mask] = -1  # -1 = fundo (quadradinho vazio)

Path(args.out).parent.mkdir(parents=True, exist_ok=True)
Path(args.out).write_text(json.dumps({"size": GRID, "levels": levels.tolist()}))
print(f"salvo em {args.out}")
