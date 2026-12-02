"""Favicon from David's art/src/favicon.jpeg: key out the grey background,
crop to the icon and write the sizes browsers and phones ask for."""
from PIL import Image
import numpy as np, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
im = np.asarray(Image.open(os.path.join(root, "art/src/favicon.jpeg")).convert("RGB")).astype(np.float32)
bg = np.median(np.concatenate([im[:40].reshape(-1, 3), im[-40:].reshape(-1, 3)]), axis=0)
d = np.sqrt(((im - bg) ** 2).sum(-1))
a = np.clip((d - 18) / 40, 0, 1)
rgb = np.clip((im - bg * (1 - a[..., None])) / np.maximum(a[..., None], 1e-3), 0, 255)
rgba = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8))
ys, xs = np.where(a > 0.35)
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
side = int(max(x1 - x0, y1 - y0) * 1.06)
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
icon = rgba.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))
out = os.path.join(root, "public")
for size, name in [(32, "favicon-32.png"), (180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
    im2 = icon.resize((size, size), Image.LANCZOS)
    if name == "apple-touch-icon.png":  # iOS shows transparency as black: give it the game's navy
        bgc = Image.new("RGBA", (size, size), (7, 26, 61, 255)); bgc.alpha_composite(im2); im2 = bgc
    im2.save(os.path.join(out, name))
icon.resize((64, 64), Image.LANCZOS).save(os.path.join(out, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print("crop", x0, y0, x1, y1)
