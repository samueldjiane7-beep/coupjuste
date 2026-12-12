"""Versions réduites des photos (hauteur 340, webp q72) regroupées en paquets pour l'artifact.
Usage : python3 -I tools/mk_small.py  (écrit tools/photos.small.json)"""
import json, base64, io, os
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(here, 'photos.json'))); out = {}
keep = set()
for k, v in P.items():
    if k in keep: continue
    im = Image.open(io.BytesIO(base64.b64decode(v.split(',', 1)[1])))
    if im.height > 340: im = im.resize((max(1, round(im.width * 340 / im.height)), 340), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=72, method=4); out[k] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
json.dump(out, open(os.path.join(here, 'photos.small.json'), 'w'))
print(len(out), 'photos réduites,', sum(len(v) for v in out.values()) // 1024, 'Ko')
