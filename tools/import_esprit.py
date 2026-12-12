"""Importe le catalogue relevé chez Esprit Padel Shop (fichier JSON du navigateur) dans src/catalogue.js
et ajoute les photos dans tools/photos.orig.json. Usage : python3 -I tools/import_esprit.py <catalogue.json>"""
import json, re, sys, os, unicodedata, subprocess
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
cat = json.load(open(sys.argv[1]))
def slug(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = s.replace('+', '-plus'); return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
# raquettes déjà dans la base
base = json.loads(subprocess.run(['node', '-e', "require('./src/data.js');require('./src/offers.js');console.log(JSON.stringify(CJ_DATA.padel.map(r=>[r.slug,r.offers.map(o=>o.url)])))"], cwd=root, capture_output=True, text=True).stdout)
have_slug = {s for s, _ in base}; have_url = {u for _, us in base for u in us}
# prix Padel Market
pm = dict(x.split('=') for x in open(os.path.join(root, '..', 'scrape', 'pm_prices.txt')).read().split())
BR = {'Stealth Padel': 'Stealth', 'Pro Kennex': 'Pro Kennex', 'StarVie': 'Starvie', 'Star Vie': 'Starvie'}
COL = set('noir noire blanc blanche rouge bleu bleue vert verte rose gris grise jaune orange violet violette black white red blue green pink grey gray yellow purple lilac lila gold dore doree silver argent ash metallic marine storm anthracite shadow fire marron turquoise fuchsia corail beige kaki bordeaux navy fluo'.split())
FILL = {'raquette', 'padel', 'de', 'by', 'par', 'pala', 'la', 'le'}
ALIAS = {'hyb': 'hybrid', 'cmf': 'comfort', 'hybride': 'hybrid', 'w': 'woman', 'femme': 'woman'}
SHAPE = {'Diamant': 'diamant', "Goutte d'eau": 'goutte', 'Ronde': 'ronde', 'Hybride': 'hybride'}
BAL = {'diamant': 'haut', 'ronde': 'bas', 'goutte': 'moyen', 'hybride': 'moyen'}
HARD = {'Dure / Rigide': 'dur', 'Intermédiaire': 'moyen', 'Souple / Confort': 'souple'}
STYLE = {'Puissante': 'puissance', 'Polyvalente': 'polyvalent', 'Contrôle': 'controle'}
LEVEL = {'Expert': ['avance', 'expert'], 'Intermédiaire': ['intermediaire', 'avance'], 'Débutant': ['debutant', 'intermediaire']}
SURF = {'Sablée': 'surface sablée', 'Lisse': 'surface lisse', 'Reliefs 3D': 'surface à reliefs 3D'}
PLAYERS = {'Mike Yanguas', 'Franco Dal Bianco', 'Martin Abud', 'Martín Abud', 'Ramiro Valenzuela', 'Juan Lebron', 'Juan Lebrón', 'Facu Dominguez', 'Patty Llaguno', 'Aimar Goñi', 'Agustín Tapia', 'Miguel Lamperti', 'Aranzazu Osoro', 'Edu Alonso', 'Momo Gonzalez', 'Ale Galan', 'Marta Ortega', 'Bea Gonzalez', 'Delfi Brea', 'Fede Chingotto', 'Alejandra Salazar', 'Gemma Triay', 'Claudia Fernandez', 'Pablo Cardona', 'Coki Nieto'}
for r in cat['rec']:
    for t in r.get('tags', []):
        if re.match(r"^[A-ZÉ][a-zéèíáóúñ]+ [A-ZÉ][a-zA-Zéèíáóúñ' -]+$", t) and t.split()[0] not in ('Goutte', 'Hard', 'Soft', 'Fibre', 'No', 'Arturo') or t == 'Arturo Coello': PLAYERS.add(t)
def tokens(s): return [ALIAS.get(t, t) for t in slug(s).split('-') if t]
pm_keys = {}
for h in pm:
    tk = [t for t in tokens(h) if t not in FILL]
    pm_keys.setdefault(frozenset(tk), h)
def note(r, shape, style, hard, lv, w):
    sh = {'diamant': 'diamant', 'ronde': 'ronde', 'goutte': "goutte d'eau", 'hybride': 'hybride'}[shape]
    st = {'puissance': "orientée attaque", 'controle': 'orientée contrôle', 'polyvalent': 'polyvalente'}[style]
    hd = {'dur': 'au toucher ferme', 'moyen': 'au toucher intermédiaire', 'souple': 'au toucher souple et confortable'}[hard]
    who = {'Expert': 'pour joueurs confirmés', 'Intermédiaire': 'pour joueurs réguliers qui progressent', 'Débutant': 'pour débuter ou jouer en loisir'}[lv]
    s = f"Une raquette {sh} {st}, {hd}, {who}."
    if w and w[1] <= 355: s += ' Légère, elle reste maniable au filet.'
    return s[0].upper() + s[1:]
out, photos, seen, skipped = [], {}, {}, {'deja': 0, 'doublon': 0, 'incomplet': 0}
for r in sorted(cat['rec'], key=lambda r: r['price']):
    s = r['s']
    if r['h'].startswith(('pack-', 'coffret-')): skipped['incomplet'] += 1; continue
    if s.get('Forme') not in SHAPE or s.get('Type de raquette') not in STYLE or s.get('Mousse') not in HARD or s.get('Niveau de jeu') not in LEVEL or r['h'] not in cat['img']:
        skipped['incomplet'] += 1; continue
    url = 'https://esprit-padel-shop.com/products/' + r['h']
    brand = BR.get(r['v'], r['v'])
    t = re.sub(r'^Raquette de padel\s+', '', r['t'], flags=re.I).strip()
    t = re.sub(r'^' + re.escape(r['v']) + r'\s+', '', t, flags=re.I); t = re.sub(r'^' + re.escape(brand) + r'\s+', '', t, flags=re.I)
    m = re.search(r'\b(20[12]\d)\b', t); year = int(m.group(1)) if m else (int(s['Collection']) if re.fullmatch(r'20[12]\d', s.get('Collection', '')) else None)
    model = re.sub(r'\s*\b20[12]\d\b\s*', ' ', t).strip(' -–')
    player = None
    mp = re.search(r'\s+(?:by|par)\s+(.+)$', model, flags=re.I)
    if mp: player = mp.group(1).strip(); model = model[:mp.start()].strip()
    for p in PLAYERS:
        if p.lower() in model.lower(): player = player or p; model = re.sub(re.escape(p), '', model, flags=re.I).strip(' -')
    if not player:
        for p in PLAYERS:
            if p in r.get('tags', []): player = p
    model = re.sub(r'\s+\+', '+', re.sub(r'\s{2,}', ' ', model)).strip()
    if not model: skipped['incomplet'] += 1; continue
    name = f"{brand} {model}" + (f" {year}" if year else '')
    sl = slug(name)
    if sl in have_slug or url in have_url: skipped['deja'] += 1; continue
    key = (slug(brand), tuple(t for t in slug(model).split('-') if t not in COL), year)
    if key in seen: skipped['doublon'] += 1; continue
    seen[key] = sl
    wm = re.match(r'(\d{3})-(\d{3})', s.get('Poids', '')); w = [int(wm.group(1)), int(wm.group(2))] if wm else None
    shape = SHAPE[s['Forme']]; style = STYLE[s['Type de raquette']]; hard = HARD[s['Mousse']]
    face = s.get('Cadre') or None
    if face and s.get('Surface') in SURF: face += ', ' + SURF[s['Surface']]
    offers = [{'shop': 'Esprit Padel Shop', 'price': r['price'], 'url': url, 'checked': cat['checked']}]
    rk = frozenset(t for t in tokens(name) if t not in FILL)
    for k, h in pm_keys.items():
        pk = set(k) - set(tokens(player or '')) - {t for p in PLAYERS for t in tokens(p)}
        if pk and pk == set(rk) - {t for p in PLAYERS for t in tokens(p)}:
            offers.append({'shop': 'Padel Market', 'price': float(pm[h]), 'url': 'https://padelmarket.com/fr-eu/products/' + h, 'checked': cat['checked']}); break
    rec = {'brand': brand, 'model': model, 'year': year, 'shape': shape, 'weight': w, 'balance': BAL[shape], 'face': face, 'core': None,
           'hardness': hard, 'level': LEVEL[s['Niveau de jeu']], 'style': style, 'player': player, 'msrp': r['cmp'] if r['cmp'] > r['price'] else None,
           'offers': offers, 'src': [url], 'note': note(r, shape, style, hard, s['Niveau de jeu'], w)}
    if s.get('Genre') == 'Femme': rec['women'] = True
    out.append(rec); photos[sl] = cat['img'][r['h']]
js = '/* Raquettes relevées le 12 décembre 2026 dans le catalogue d\'Esprit Padel Shop (fiche technique de la boutique), prix Padel Market quand le même modèle y est vendu. Généré par tools/import_esprit.py. */\n(function () {\nconst A = ' + json.dumps(out, ensure_ascii=False, indent=0) + """;
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/\\+/g, '-plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const r of A) { r.name = r.brand + ' ' + r.model + (r.year ? ' ' + r.year : ''); r.slug = slug(r.name); globalThis.CJ_DATA.padel.push(r); }
})();
"""
open(os.path.join(root, 'src', 'catalogue.js'), 'w').write(js)
po = os.path.join(here, 'photos.orig.json'); P = json.load(open(po)); P.update(photos); json.dump(P, open(po, 'w'))
print(len(out), 'raquettes ajoutées ;', sum(len(r['offers']) > 1 for r in out), 'avec Padel Market ;', skipped)
from collections import Counter
print(Counter(r['brand'] for r in out).most_common()); print(Counter(r['shape'] for r in out), Counter(r['level'][0] for r in out))
print('joueurs', sorted(PLAYERS)[:40])
