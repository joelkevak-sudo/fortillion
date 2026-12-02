import sys
from PIL import Image
import numpy as np
src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.int32)
bg = np.median(np.concatenate([im[:20].reshape(-1,3), im[-20:].reshape(-1,3)]), axis=0)
d = np.sqrt(((im - bg) ** 2).sum(-1))
alpha = np.clip((d - 14) / 26, 0, 1)  # soft key: near-bg -> transparent
# un-blend the bg out of semi-transparent pixels
a3 = np.maximum(alpha[..., None], 1e-3)
rgb = np.clip((im - bg * (1 - a3)) / a3, 0, 255)
rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
mask = alpha > 0.5
cols = mask.sum(0) > 0
# frame columns = runs of non-empty columns separated by gaps >= 8px
runs, start, gap = [], None, 0
for x, c in enumerate(cols):
    if c:
        if start is None: start = x
        gap = 0; end = x
    elif start is not None:
        gap += 1
        if gap >= 8: runs.append((start, end)); start = None
if start is not None: runs.append((start, end))
print('runs', runs)
rows = np.where(mask.sum(1) > 0)[0]
y0, y1 = rows.min(), rows.max()
# body rows for feet: use frame 0 (no effects)
fx0, fx1 = runs[0]
body = np.where(mask[:, fx0:fx1+1].sum(1) > 0)[0]
print('frame0 body', body.min(), body.max(), 'all', y0, y1)
cw = max(e - s + 1 for s, e in runs) + 8
ch = y1 - y0 + 1 + 4
sheet = Image.new('RGBA', (cw * len(runs), ch), (0, 0, 0, 0))
img = Image.fromarray(rgba)
for i, (s, e) in enumerate(runs):
    # centre each frame on its body centre (frame width varies with sparks)
    legs = mask[250:362, s:e+1]
    xs = np.where(legs)[1]
    cx = s + int(np.median(xs))
    print(i, 'centre', cx)
    left = cx - cw // 2
    arr = rgba.copy()
    arr[:, :s, 3] = 0
    arr[:, e+1:, 3] = 0
    piece = Image.fromarray(arr).crop((left, y0, left + cw, y1 + 1))
    sheet.paste(piece, (i * cw, 2), piece)
sheet.save(out)
print('cell', cw, ch, 'frames', len(runs), 'feet', body.max() - y0 + 2, 'head', body.min() - y0 + 2)
