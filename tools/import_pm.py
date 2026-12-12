"""Ajoute les raquettes vendues chez Padel Market qui ne sont pas encore dans la base (src/data.js + offers.js + catalogue.js)
et ajoute l'offre Padel Market aux modèles déjà présents. Écrit src/catalogue_pm.js et complète tools/photos.orig.json.
Usage : python3 -I tools/import_pm.py <catalogue.json> [boutique] [préfixe URL] [fichier de sortie] [catalogues déjà importés...]
Autres boutiques (même format, ou format PadelPROShop avec un bloc « Détails du produit ») :
  python3 -I tools/import_pm.py pps.json "PadelPROShop" https://padelproshop.com/fr/products/ catalogue_pps.js catalogue.js catalogue_pm.js"""
import json, re, sys, os, unicodedata, subprocess
from collections import Counter
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
cat = json.load(open(sys.argv[1])); CH = cat['checked']
A = sys.argv + [None] * 6
SHOP = A[2] or 'Padel Market'; PREFIX = A[3] or 'https://padelmarket.com/fr-eu/products/'; OUT = A[4] or 'catalogue_pm.js'
PRE = [f for f in sys.argv[5:]] if len(sys.argv) > 5 else ['catalogue.js']
def slug(s):
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = s.replace('+', '-plus'); return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
base = json.loads(subprocess.run(['node', '-e', "require('./src/data.js');require('./src/offers.js');for(const f of process.argv.slice(1))require('./src/'+f);console.log(JSON.stringify(CJ_DATA.padel.map(r=>[r.slug,r.brand,r.model,r.year,r.player||'',r.offers.map(o=>o.shop)])))"] + PRE, cwd=root, capture_output=True, text=True).stdout)
PLAYERS = ['Agustin Tapia', 'Fede Chingotto', 'Paquito Navarro', 'Juan Tello', 'Martin Di Nenno', 'Delfi Brea', 'Bea Gonzalez', 'Alejandra Salazar', 'Gemma Triay', 'Claudia Fernandez', 'Juan Martin Diaz', 'Pablo Cardona', 'Ale Galan', 'Marta Ortega', 'Alex Ruiz', 'Ari Sanchez', 'Juan Lebron', 'Momo Gonzalez', 'Javi Garrido', 'Fernando Belasteguin', 'Manu Martin', 'Edu Alonso', 'Miguel Lamperti', 'Aranzazu Osoro', 'Aimar Goni', 'Leo Augsburger', 'Franco Stupaczuk', 'Javi Leal', 'Sanyo Gutierrez', 'Paula Josemaria', 'Coki Nieto', 'Arturo Coello', 'Mike Yanguas', 'Franco Dal Bianco', 'Martin Abud', 'Ramiro Valenzuela', 'Facu Dominguez', 'Patty Llaguno', 'Chingotto', 'Di Nenno', 'Delfi', 'Tapia']
PT = {t for p in PLAYERS for t in slug(p).split('-')}
COL = set('noir noire blanc blanche rouge bleu bleue vert verte rose gris grise jaune orange violet violette black white red blue green pink grey gray yellow purple lilac lila gold dore doree silver argent ash metallic marine storm anthracite shadow fire marron turquoise fuchsia corail beige kaki bordeaux navy fluo fluor et or verde azul negro rojo blanco amarillo rosa gris morado'.split())
FILL = {'raquette', 'padel', 'de', 'by', 'par', 'pala', 'la', 'le', 'alum', 'officielle'}
ALIAS = {'hyb': 'hybrid', 'hybride': 'hybrid', 'cmf': 'comfort', 'w': 'woman', 'femme': 'woman', 'ctrl': 'control', 'ctr': 'control', 'pwr': 'power', 'attk': 'attack', 'xtrem': 'xtreme', 'se2': 'se', 'lite': 'light', 'hitosar': 'hirostar'}
BR = {'Dropshot': 'Drop Shot', 'DropShot': 'Drop Shot', 'Lõk': 'Lok', 'StarVie': 'Starvie', 'Star Vie': 'Starvie', 'LOK': 'Lok', 'Vibor-a': 'Vibor-A', 'VIBOR-A': 'Vibor-A', 'Kswiss': 'K-Swiss', "J'hayber": "J'Hayber"}
def key(brand, text, year):
    if slug(brand) == 'adidas': text = re.sub(r'\b3[.,]?[45]\b|\+', ' ', text)
    tk = [ALIAS.get(t, t) for t in slug(text).split('-') if t]
    tk = [t for t in tk if t not in ('at10', 'genius', 'se', 'special', 'edition', 'series')]
    if 'ventus' in tk: tk = [t for t in tk if t not in ('ea10', 'vk10', 'ml10')]
    if slug(brand) == 'babolat' and '2' in tk and '6' in tk: tk = [t for t in tk if t not in ('2', '6')]
    if 'ventus' in tk and not {'hybrid', 'attack', 'control'} & set(tk): tk.append('control')
    b = set(slug(brand).split('-'))
    return (slug(brand), frozenset(t for t in tk if t not in FILL and t not in COL and t not in PT and t not in b and not re.fullmatch(r'20[12]\d', t)), year)
have = {}
for s, b, m, y, p, shops in sorted(base, key=lambda x: -(x[3] or 0)): have.setdefault(key(b, m, y), (s, shops)); have.setdefault(key(b, m, None)[:2] + ('any',), (s, shops))
YEARLESS_OK = {'Padel Reference', 'Padel Nuestro'}
DK = ['Couleur', 'Collection', 'Genre', 'Poids', 'Niveau de jeu', 'Forme', 'Cadre', 'Matériau face', 'Gomme', 'Surface', 'Équilibre', 'Joueur', 'Dureté', 'Type de jeu', 'Profil', 'Épaisseur', 'Matériau']
def conv(r):
    det = re.sub(r'^Détails du produit\s*', '', r.get('det', ''))
    pos = sorted((m.start(), k) for k in DK for m in [re.search(r'(?:^|\s)' + re.escape(k) + r'\s', det)] if m)
    d = {}
    for i, (st, k) in enumerate(pos):
        if k in d: continue
        en = pos[i + 1][0] if i + 1 < len(pos) else len(det)
        d[k] = det[st:en].strip()[len(k):].strip()
    tech = r.get('tech', '')
    def tk(k):
        m = re.search(k + r'\s*:\s*([^.:]{1,60})\.', tech); return m.group(1).strip() if m else ''
    f = d.get('Forme', '') or tk('Forme')
    st = re.search(r'\((Puissance|Contrôle|Polyvalente)\)', f)
    tags = {'Puissance': ['Potencia'], 'Contrôle': ['Control'], 'Polyvalente': ['Polivalente']}.get(st.group(1) if st else '', [])
    if 'Femme' in d.get('Genre', '') and 'Homme' not in d.get('Genre', ''): tags.append('Mujer')
    face = d.get('Matériau face') or tk('Matériau')
    if face and d.get('Surface'): face += ', surface ' + d['Surface'].lower()
    g = d.get('Gomme') or tk('Gomme')
    return {'t': r['t'], 'v': r['v'], 'price': r['price'], 'cmp': r['cmp'], 'tags': tags,
            's': {'forme': re.sub(r'\s*\(.*', '', f), 'eq': tk('Équilibre') or d.get('Équilibre', ''), 'poids': d.get('Poids') or tk('Poids'), 'noyau': g, 'faces': face,
                  'niveau': (d.get('Niveau de jeu', '') + ' ' + tk('Niveau')).replace('Confirmé', 'Avancé'), 'joueur': d.get('Joueur', '') or tk('Joueur'), 'durete': d.get('Dureté', '') or (g if re.search(r'(?i)souple|soft|dure|hard|medium|mid', g or '') else '')}}
if cat['rec'] and 'det' in next(iter(cat['rec'].values())): cat['rec'] = {h: conv(r) for h, r in cat['rec'].items()}
def clean(v): return re.sub(r'\s*\(.*?\)|[.·]\s*$', '', v or '').strip(' .·') or None
def shape_of(f, tags):
    f = (f or '').lower()
    if f.startswith('hybride'): return 'hybride'
    for k, v in (('diamant', 'diamant'), ('géométrique', 'diamant'), ('ronde', 'ronde'), ('goutte', 'goutte'), ('larme', 'goutte'), ('all round', 'goutte'), ('hybride', 'hybride')):
        if k in f: return v
    for k, v in (('Diamante', 'diamant'), ('Redonda', 'ronde'), ('Lágrima', 'goutte'), ('Hibrida', 'hybride'), ('Híbrida', 'hybride')):
        if k in tags: return v
BAL = {'diamant': 'haut', 'ronde': 'bas', 'goutte': 'moyen', 'hybride': 'moyen'}
def bal_of(e, shape):
    e = (e or '').lower()
    if 'haut' in e: return 'haut'
    if 'bas' in e: return 'bas'
    if re.search(r'm[ée]di|moyen|neutre|équilibr', e): return 'moyen'
    return BAL[shape]
def weight_of(p):
    n = [int(x) for x in re.findall(r'(?<!\d)(3[0-9]{2})(?!\d)', p or '')]
    if len(n) >= 2: return [min(n[:2]), max(n[:2])]
    if n: return [n[0] - 5, n[0] + 5]
def hard_of(d, core):
    d = (d or '').lower(); c = (core or '').lower()
    if re.search(r'\bdur|ferme', d): return 'dur'
    if re.search(r'souple|doux|tendre|soft', d): return 'souple'
    if 'interm' in d: return 'moyen'
    if re.search(r'soft|souple|cloud|basse densit|faible densit|ultra soft|white eva', c): return 'souple'
    if re.search(r'hard|haute densit|high memory|haute duret|dure|mid hard', c): return 'dur'
    return 'moyen'
def style_of(tags, shape):
    p, c, v = 'Potencia' in tags, 'Control' in tags, 'Polivalente' in tags
    if p and not c and not v: return 'puissance'
    if c and not p and not v: return 'controle'
    if v and not p and not c: return 'polyvalent'
    if p and c: return 'polyvalent'
    if p and v: return 'puissance' if shape == 'diamant' else 'polyvalent'
    if c and v: return 'controle' if shape == 'ronde' else 'polyvalent'
    return {'diamant': 'puissance', 'ronde': 'controle'}.get(shape, 'polyvalent')
def level_of(n, tags, face, price):
    n = (n or '').lower()
    if re.search(r'd[ée]butant|initiation', n): return 'Débutant'
    if re.search(r'pro|expert|avanc', n) and 'interm' not in n: return 'Expert'
    if 'interm' in n: return 'Intermédiaire'
    if 'Avanzado' in tags: return 'Expert'
    f = (face or '').lower()
    if re.search(r'verre|glass|polyglass', f) and price < 100: return 'Débutant'
    return 'Intermédiaire'
LEVEL = {'Expert': ['avance', 'expert'], 'Intermédiaire': ['intermediaire', 'avance'], 'Débutant': ['debutant', 'intermediaire']}
def note(shape, style, hard, lv, w):
    sh = {'diamant': 'diamant', 'ronde': 'ronde', 'goutte': "goutte d'eau", 'hybride': 'hybride'}[shape]
    st = {'puissance': "orientée attaque", 'controle': 'orientée contrôle', 'polyvalent': 'polyvalente'}[style]
    hd = {'dur': 'au toucher ferme', 'moyen': 'au toucher intermédiaire', 'souple': 'au toucher souple et confortable'}[hard]
    who = {'Expert': 'pour joueurs confirmés', 'Intermédiaire': 'pour joueurs réguliers qui progressent', 'Débutant': 'pour débuter ou jouer en loisir'}[lv]
    s = f"Une raquette {sh} {st}, {hd}, {who}."
    if w and w[1] <= 355: s += ' Légère, elle reste maniable au filet.'
    return s[0].upper() + s[1:]
FIX = [(r'(?i)^(?:pala|pelle|raquette)\s+(?:de padel\s+)?', ''), (r'Obsidienne', 'Obsidian'), (r'Fantôme', 'Phantom'), (r'Rapace', 'Raptor'), (r'(?i)Éternel(?: de)?', 'Eternal'),
       (r'Endurer', 'Endure'), (r'\bLame\b', 'Blade'), (r'\bAttaque\b', 'Attack'), (r'\bHAE\b|\bHae\b', 'EDT'), (r'(?i)Légende', 'Legend'), (r'Génération', 'Generation'),
       (r'Édition spéciale folle', 'MAD SE'), (r'informatique 26', 'IT26'), (r'(?i)\bFemmes?\b', 'Woman'), (r'Marthe', 'Marta'), (r'Nérone', 'Nerone'), (r'Géa', 'Gea'),
       (r'(\D)(20[12]\d)\b', r'\1 \2'), (r'\bDrh\b', 'DRH'), (r'\b(?:Sft|SFT)\b', 'Soft'), (r'\bHrd\b', 'HRD'), (r'\s*\((?:Exclusivit|Exclusiv)[^)]*\)', ''), (r'\bStûpa\b', 'Stupa'),
       (r'\bVertex 05 F\b', 'Vertex 05 Woman'), (r'(?i)\bContre Crête\b', 'Counter Crest'), (r'(?i)\bCrête\b', 'Crest'), (r'(?i)\bJeu\b', 'Game'), (r'(?i)\bRéponse\b', 'Response'), (r'(?i)\bCoupe du Monde\b', 'World Cup'), (r'(?i)\bContrôle\b', 'Control'), (r'(?i)\bÉmeraude\b', 'Emerald'), (r'(?i)\bWoman Women\b', 'Woman'), (r'\s+(?:[a-z]{2}[_ -][a-z]{2})\b', ''), (r'\s+/\s*$|\s+/(?=\s)', ''), (r'(?i)\bJules Marie\b', ''), (r'\bLave Orange\b', 'Orange')]
JUNK = r'(?i)coffret|emballage|potentiel sain|lot de 2|emballer|paquet|\bpack\b|\btest\b|cadeau|regalo|\bkid\b|\bjr\b|junior'
def title_model(t, brand):
    for a, b in FIX: t = re.sub(a, b, t)
    t = re.sub(r'(?i)^raquette(?: de padel)?\s+', '', t); t = re.sub(r'(?i)\s+raquette(?: de padel)?.*$', '', t)
    t = re.sub(r'\s*\([^)]*\)', '', t); t = re.sub(r'\s+[-–]\s+.*$', '', t)
    for b in {brand, brand.replace('Starvie', 'StarVie'), brand.replace(' ', ''), 'Lõk' if brand == 'Lok' else brand}: t = re.sub(r'(?i)(?:^|\s)' + re.escape(b) + r'\s+', ' ', t).strip()
    if SHOP in YEARLESS_OK and not re.search(r'\b20[12]\d\b', t): t = re.sub(r'(?:\bPDL\s+)?\b(2[3-7])\b(?=\s|$)(?!\s*\.)', lambda m: ' 20' + m.group(1) + ' ', t).strip()
    m = re.search(r'\b(20[12]\d)\b', t); year = int(m.group(1)) if m else None
    player = None
    if m:
        after = t[m.end():].strip(' -–')
        if after and re.fullmatch(r"(?:[A-ZÁÉÍÓÚÑ][\w'’áéíóúñüç-]+\s?){2,3}", after) and not re.search(r'(?i)edition|édition|series|ltd|light|lite|pro|power|control|padel|rouge|feu|noir|blanc|bleu|vert|gris|rose|jaune|orange|red|blue|black|white|green|grey|gold|silver', after):
            player = after; t = t[:m.end()]
    mp = re.search(r'(?i)\s+(?:by|par)\s+(.+)$', t)
    if mp: player = mp.group(1).strip(); t = t[:mp.start()]
    tn = unicodedata.normalize('NFD', t); tn = ''.join(c for c in tn if unicodedata.category(c) != 'Mn')
    for p in PLAYERS:
        i = tn.lower().find(p.lower())
        if i >= 0: player = player or t[i:i + len(p)]; t = t[:i] + t[i + len(p):]; tn = tn[:i] + tn[i + len(p):]
    mi = re.search(r"\s([A-Z]\.\s?[A-ZÁÉ][\w'áéíóúñ]+)", t)
    if mi: player = player or mi.group(1); t = t[:mi.start()] + t[mi.end():]
    t = re.sub(r'\b20[12]\d\b', ' ', t)
    if year: t = re.sub(r'\b%02d\b(?!\s*[.,]\d)' % (year % 100), ' ', t)
    t = re.sub(r'(?i)\bpadel\b(?!\s*2\b)', ' ', t) if brand not in ('Royal Padel',) else t
    t = re.sub(r'\s{2,}', ' ', t).strip(' -–')
    return t, year, player
out, photos, seen, stat, added_offer = [], {}, {}, Counter(), []
patch = {}
for h, r in sorted(cat['rec'].items(), key=lambda kv: kv[1].get('price', 0)):
    if 'err' in r: stat['erreur'] += 1; continue
    if re.search(JUNK, r['t']) or re.search(JUNK, h.replace('-', ' ')): stat['pack/junior'] += 1; continue
    if re.match(r'^(pack|coffret)-', h) or re.search(r'junior|kids|enfant', h): stat['pack/junior'] += 1; continue
    brand = BR.get(r['v'], r['v']); s = r['s']; tags = r.get('tags', [])
    model, year, player = title_model(r['t'], brand)
    if not year:
        m = re.search(r'-(20[12]\d)-', h); year = int(m.group(1)) if m else None
    if not model or (not year and SHOP != 'Padel Market' and SHOP not in YEARLESS_OK): stat['incomplet'] += 1; continue
    url = PREFIX + h
    k = key(brand, model, year)
    if not year and k[:2] + ('any',) in have: k = k[:2] + ('any',)
    offer = {'shop': SHOP, 'price': r['price'], 'url': url, 'checked': CH}
    if r.get('oos'): offer['stock'] = False
    if k in have:
        sl, shops = have[k]
        if SHOP not in shops and sl not in patch: patch[sl] = offer; added_offer.append(sl)
        stat['deja'] += 1; continue
    shape = shape_of(s.get('forme'), tags)
    if not shape or h not in cat['img']: stat['incomplet'] += 1; continue
    if k in seen or (not year and k[:2] + ('any',) in seen): stat['doublon'] += 1; continue
    seen[k] = 1; seen[k[:2] + ('any',)] = 1
    w = weight_of(s.get('poids')); core = clean(s.get('noyau')); face = clean(s.get('faces'))
    hard = hard_of(s.get('durete'), core); style = style_of(tags, shape); lv = level_of(s.get('niveau'), tags, face, r['price'])
    pl = clean(s.get('joueur')) or player
    if pl:
        pl = re.sub(r'\s+\(.*|\b20[12]\d\b', '', pl).strip(' .-')
        pn = slug(pl)
        hit = [p for p in PLAYERS if slug(p) == pn or (len(slug(p)) > 6 and slug(p) in pn) or (re.fullmatch(r'[a-z]-[a-z]+', pn) and slug(p).split('-')[-1] == pn.split('-')[1] and slug(p)[0] == pn[0])]
        pl = {'Di Nenno': 'Martín Di Nenno', 'Chingotto': 'Fede Chingotto', 'Tapia': 'Agustín Tapia', 'Delfi': 'Delfi Brea'}.get(hit[0], hit[0]) if hit else (None if re.search(r'(?i)adulte|expert|niveau', pl) else pl.title())
    KEEP = {'III', 'IV', 'XPLO', 'LTD', 'HRD', 'NFA', 'FIP', 'CTRL', 'EDT', 'GEO', 'LS', 'SE', 'II', 'X'}
    REP = {'PWR': 'Power', 'CTR': 'Control', 'W': 'Woman', 'Ctr': 'Control', 'Pwr': 'Power'}
    model = ' '.join(REP.get(w, w if (w in KEEP or not re.fullmatch(r'[A-Z]{3,}', w)) else w.capitalize()) for w in model.split())
    model = re.sub(r'\b([A-Z])([A-Z]{2,})\b', lambda m: m.group(0) if m.group(0) in KEEP | {'PRO', 'EDT'} and '-' not in model else m.group(1) + m.group(2).lower(), model)
    model = re.sub(r'\s+\+', '+', model).replace('Cross IT', 'Cross It').replace(' Usa', ' USA').replace('Pro-Edt', 'Pro EDT').replace('Xplo', 'XPLO').replace('Pro-edt', 'Pro EDT').replace('PRO-EDT', 'Pro EDT')
    rec = {'brand': brand, 'model': model, 'year': year, 'shape': shape, 'weight': w, 'balance': bal_of(s.get('eq'), shape), 'face': face, 'core': core,
           'hardness': hard, 'level': LEVEL[lv], 'style': style, 'player': pl, 'msrp': r['cmp'] if r['cmp'] > r['price'] else None,
           'offers': [offer], 'src': [url], 'note': note(shape, style, hard, lv, w)}
    if re.search(r'(?i)\b(woman|femme|w)\b', model) or 'Mujer' in tags: rec['women'] = True
    name = f"{brand} {model}" + (f" {year}" if year else ''); sl = slug(name)
    out.append(rec); photos[sl] = cat['img'][h]
js = (f'/* Raquettes relevées le 12 décembre 2026 chez {SHOP} (fiche technique de la boutique) absentes des autres sources, et prix {SHOP} '
      'ajoutés aux modèles déjà présents. Généré par tools/import_pm.py. */\n(function () {\nconst A = ' + json.dumps(out, ensure_ascii=False, indent=0) +
      ';\nconst P = ' + json.dumps(patch, ensure_ascii=False) + """;
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/\\+/g, '-plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const S = globalThis.CJ_DATA.shops = globalThis.CJ_DATA.shops || []; if (!S.includes(""" + json.dumps(SHOP) + """)) S.push(""" + json.dumps(SHOP) + """);
for (const r of globalThis.CJ_DATA.padel) if (P[r.slug]) { r.offers.push(P[r.slug]); r.src = (r.src || []).concat(P[r.slug].url); }
for (const r of A) { r.name = r.brand + ' ' + r.model + (r.year ? ' ' + r.year : ''); r.slug = slug(r.name); globalThis.CJ_DATA.padel.push(r); }
})();
""")
open(os.path.join(root, 'src', OUT), 'w').write(js)
po = os.path.join(here, 'photos.orig.json'); P = json.load(open(po)); P.update(photos); json.dump(P, open(po, 'w'))
print(len(out), 'nouvelles ;', len(patch), 'offres PM ajoutées ;', dict(stat))
print(Counter(r['brand'] for r in out).most_common()); print(Counter(r['shape'] for r in out), Counter(r['level'][0] for r in out), Counter(r['style'] for r in out))
for r in out: print(' ', r['brand'], '|', r['model'], '|', r['year'], '|', r['player'], '|', r['offers'][0]['price'])
