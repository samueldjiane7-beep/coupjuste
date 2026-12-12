"""Détourage soigné de toutes les photos (même méthode que l'accueil) : fond blanc relié aux bords et ouvertures du cœur retirés,
bord adouci, halo blanc retiré. Lit tools/photos.orig.json, écrit tools/photos.json.
Usage : python3 -I tools/cutout2.py"""
import json, base64, io, os
import numpy as np
from PIL import Image
from scipy import ndimage
here = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(here, 'photos.orig.json'))); out = {}
def cut(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32); H = a.shape[0]
    d = (255 - a).max(axis=2)
    lab, n = ndimage.label(d < 20)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    sizes = ndimage.sum(np.ones_like(d), lab, index=np.arange(1, n + 1))
    coms = ndimage.center_of_mass(np.ones_like(d), lab, index=np.arange(1, n + 1))
    for i in range(1, n + 1):
        if i in edge: continue
        if 150 < sizes[i - 1] < 6000 and coms[i - 1][0] > 0.5 * H:
            m = lab == i; ys, xs = np.nonzero(m)
            if (ys.max() - ys.min() + 1) * (xs.max() - xs.min() + 1) < 3.2 * sizes[i - 1]: bg |= m
    bg = ndimage.binary_opening(bg, iterations=1)
    dist = ndimage.distance_transform_edt(~bg)
    soft = np.clip((d - 5) / 55, 0, 1)
    alpha = np.where(bg, 0, np.where(dist <= 2, np.maximum(soft, np.clip((dist - 0.5) / 2, 0, 1)), 1)).astype(np.float32)
    alpha = np.clip(ndimage.gaussian_filter(alpha, 0.5), 0, 1); alpha[bg] = 0
    # retire dragonne et cordon : on garde la plus grande masse après ouverture, plus une marge de 5 px
    m = alpha > 0.5; st = ndimage.generate_binary_structure(2, 1)
    op = ndimage.binary_opening(m, structure=st, iterations=4)
    lb, nn = ndimage.label(op)
    if nn:
        big = lb == (1 + int(np.argmax(ndimage.sum(op, lb, index=np.arange(1, nn + 1)))))
        keep = ndimage.binary_dilation(big, structure=st, iterations=5)
        if keep.sum() > 0.6 * m.sum(): alpha = alpha * keep
    A = np.maximum(alpha, 1e-3)[..., None]
    col = np.where(alpha[..., None] > 0.98, a, np.clip((a - (1 - A) * 255) / A, 0, 255))
    o = Image.fromarray(np.dstack([col, alpha * 255]).astype(np.uint8), 'RGBA')
    bb = o.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    return o.crop(bb) if bb else o
for k, v in P.items():
    o = cut(Image.open(io.BytesIO(base64.b64decode(v.split(',', 1)[1]))))
    b = io.BytesIO(); o.save(b, 'WEBP', quality=82, method=4); out[k] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
json.dump(out, open(os.path.join(here, 'photos.json'), 'w'))
print(len(out), 'photos détourées')
