#!/usr/bin/env python3
"""Draw QR Wrider icons: QR finder squares with the Wrider Scanner red scanner on Obsidian."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

OBSIDIAN = (18, 18, 18, 255)       # #121212
OBSIDIAN_EDGE = (54, 54, 54, 255)  # #363636
LIGHT = (245, 245, 245, 255)      # #f5f5f5

def finder(d, x, y, u):
    d.rectangle([x, y, x+7*u, y+7*u], fill=LIGHT)
    d.rectangle([x+u, y+u, x+6*u, y+6*u], fill=OBSIDIAN)
    d.rectangle([x+2*u, y+2*u, x+5*u, y+5*u], fill=LIGHT)

def draw(size):
    s = size * 4
    img = Image.new("RGBA", (s, s), (0,0,0,0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, s-1, s-1], radius=s*0.18, fill=OBSIDIAN, outline=OBSIDIAN_EDGE, width=max(2, s//64))
    u = s / 25.0  # module unit on a 25-module grid with quiet zone
    finder(d, 2*u, 2*u, u)
    finder(d, 16*u, 2*u, u)
    finder(d, 2*u, 16*u, u)
    # scattered modules bottom-right
    for (cx, cy) in [(12,12),(14,12),(12,14),(16,14),(18,12),(20,14),(14,16),(18,16),(12,18),(16,18),(20,18),(14,20),(18,20),(20,20),(12,20)]:
        d.rectangle([cx*u, cy*u, (cx+1)*u, (cy+1)*u], fill=LIGHT)
    # Wrider scanner across the middle
    seg_w, seg_h, gap = s*0.055, s*0.07, s*0.02
    total = 7*seg_w + 6*gap
    sx, sy = (s-total)/2, s*0.465
    colors = [(61,6,8),(122,13,16),(255,42,42),(255,90,90),(255,42,42),(122,13,16),(61,6,8)]
    for i, c in enumerate(colors):
        x = sx + i*(seg_w+gap)
        d.rectangle([x, sy, x+seg_w, sy+seg_h], fill=c+(255,))
    return img.resize((size, size), Image.LANCZOS)

os.makedirs(os.path.join(ROOT, "icons"), exist_ok=True)
for size in (16, 32, 48, 128):
    draw(size).save(os.path.join(ROOT, "icons", f"icon{size}.png"))
print("icons written")
