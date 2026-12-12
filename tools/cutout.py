"""Détoure les photos (fond blanc -> transparent) par remplissage depuis les bords.
Usage : python3 -I tools/cutout.py  (réécrit tools/photos.json, garde une copie .orig)"""
import json, base64, io, os, sys
import numpy as np
from PIL import Image, ImageFilter
from collections import deque
here = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(here, 'photos.json')
d = json.load(open(P))
orig = P.replace('.json', '.orig.json')
if not os.path.exists(orig): json.dump(d, open(orig, 'w'))
src = json.load(open(orig))
def cut(du):
    im = Image.open(io.BytesIO(base64.b64decode(du.split(',')[1]))).convert('RGBA')
    a = np.asarray(im).astype(np.int16)
    h, w = a.shape[:2]
    light = (a[:, :, :3].min(axis=2) >= 247) | (a[:, :, 3] < 20)
    bg = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if light[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if light[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and light[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    # trous fermés du tamis (blancs, petits) : transparents aussi
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    im.putalpha(alpha)
    out = io.BytesIO(); im.save(out, 'WEBP', quality=82, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode()
done = {} if '--all' in sys.argv else d
res = {k: (done[k] if k in done else cut(v)) for k, v in src.items()}
json.dump(res, open(P, 'w'))
print(len(res), 'photos détourées')
