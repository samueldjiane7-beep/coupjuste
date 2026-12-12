"""Détourage soigné des 3 raquettes de l'accueil : fond blanc relié aux bords retiré, bord adouci, halo blanc retiré, agrandi x2.
Usage : python3 -I tools/hero_cut.py slug1 slug2 slug3  (écrit src/hero/<slug>.webp)"""
import json, base64, io, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
P = json.load(open(os.path.join(here, 'photos.orig.json')))
os.makedirs(os.path.join(root, 'src', 'hero'), exist_ok=True)
for s in sys.argv[1:]:
    im = Image.open(io.BytesIO(base64.b64decode(P[s].split(',', 1)[1]))).convert('RGB')
    im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    d = (255 - a).max(axis=2)
    near = d < 22
    lab, n = ndimage.label(near)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    H = a.shape[0]
    for i in range(1, n + 1):
        if i in edge: continue
        m = lab == i; ar = m.sum()
        if 800 < ar < 40000 and ndimage.center_of_mass(m)[0] > 0.45 * H: bg |= m  # ouvertures du cœur de la raquette
    bg = ndimage.binary_opening(bg, iterations=1)
    # alpha doux sur une bande de 3 px autour du fond
    dist = ndimage.distance_transform_edt(~bg)
    soft = np.clip((d - 6) / 60, 0, 1)
    alpha = np.where(bg, 0, np.where(dist <= 3, np.maximum(soft, np.clip((dist - 1) / 3, 0, 1)), 1)).astype(np.float32)
    alpha = ndimage.gaussian_filter(alpha, 0.6) * (~bg | (dist > 0))
    alpha = np.clip(alpha, 0, 1)
    # retire la contamination blanche sur les bords
    A = np.maximum(alpha, 1e-3)[..., None]
    col = np.clip((a - (1 - A) * 255) / A, 0, 255)
    col = np.where(alpha[..., None] > 0.98, a, col)
    out = np.dstack([col, alpha * 255]).astype(np.uint8)
    o = Image.fromarray(out, 'RGBA')
    bb = o.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); o = o.crop(bb)
    o.save(os.path.join(root, 'src', 'hero', s + '.webp'), 'WEBP', quality=88, method=4)
    print(s, o.size, os.path.getsize(os.path.join(root, 'src', 'hero', s + '.webp')))
