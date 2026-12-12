"""Compare les caractéristiques de chaque raquette aux fiches techniques brutes relevées dans les boutiques,
écrit src/specs.js (valeurs exactes de la fiche boutique, par raquette) et tools/audit.json (écarts trouvés).
Usage : python3 -I tools/audit_specs.py <esprit.json> <padelmarket.json> <padelproshop.json> <padelreference.json> <padelnuestro.json>"""
import json, re, sys, os, subprocess
from collections import Counter, defaultdict
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
ES, PM, PPS, PR, PN = [json.load(open(f)) for f in sys.argv[1:6]]
U = lambda s: re.sub(r'\s+', ' ', (s or '')).strip(' .·,')
DK = ['Couleur', 'Collection', 'Genre', 'Poids', 'Niveau de jeu', 'Forme', 'Cadre', 'Matériau face', 'Gomme', 'Surface', 'Équilibre', 'Joueur', 'Dureté', 'Type de jeu', 'Profil', 'Épaisseur', 'Matériau']
def det_split(det):
    det = re.sub(r'^Détails du produit\s*', '', det or '')
    pos = sorted((m.start(), k) for k in DK for m in [re.search(r'(?:^|\s)' + re.escape(k) + r'\s', det)] if m)
    d = {}
    for i, (st, k) in enumerate(pos):
        if k in d: continue
        en = pos[i + 1][0] if i + 1 < len(pos) else len(det)
        d[k] = det[st:en].strip()[len(k):].strip()
    return d
def tk(tech, k):
    m = re.search(k + r'\s*:\s*([^.:]{1,60})\.', tech or ''); return m.group(1).strip() if m else ''
PMT = {'Potencia': 'Puissance', 'Control': 'Contrôle', 'Polivalente': 'Polyvalente'}
PML = {'Avanzado': 'Avancé', 'Iniciacion': 'Débutant', 'Iniciación': 'Débutant', 'Intermedio': 'Intermédiaire', 'Profesional': 'Professionnel'}
# fiche brute normalisée : forme, poids, equilibre, toucher, noyau, faces, surface, niveau, type
raw = {}
ES_X = json.load(open(os.path.join(here, 'esprit_extra.json'))) if os.path.exists(os.path.join(here, 'esprit_extra.json')) else []
for r in ES['rec'] + ES_X:
    s = r['s']
    raw['esprit-padel-shop.com/products/' + r['h']] = ('Esprit Padel Shop', {'forme': s.get('Forme'), 'poids': s.get('Poids'), 'toucher': s.get('Mousse'), 'faces': s.get('Cadre'),
        'surface': s.get('Surface'), 'niveau': s.get('Niveau de jeu'), 'type': s.get('Type de raquette')})
for h, r in PM['rec'].items():
    s = r.get('s', {}); tg = r.get('tags', [])
    raw['padelmarket.com/fr-eu/products/' + h] = ('Padel Market', {'forme': s.get('forme'), 'poids': s.get('poids'), 'equilibre': s.get('eq'), 'noyau': s.get('noyau'), 'faces': s.get('faces'),
        'niveau': ', '.join(PML[t] for t in tg if t in PML), 'type': ', '.join(PMT[t] for t in tg if t in PMT)})
for h, r in PPS['rec'].items():
    if 'det' not in r: continue
    d = det_split(r['det']); te = r.get('tech', '')
    f = d.get('Forme') or tk(te, 'Forme'); st = re.search(r'\((Puissance|Contrôle|Polyvalente)\)', f)
    raw['padelproshop.com/fr/products/' + h] = ('PadelPROShop', {'forme': re.sub(r'\s*\(.*', '', f), 'poids': d.get('Poids') or tk(te, 'Poids'), 'equilibre': tk(te, 'Équilibre') or d.get('Équilibre'),
        'toucher': d.get('Dureté') or d.get('Gomme') or tk(te, 'Gomme'), 'noyau': d.get('Gomme') or tk(te, 'Gomme'), 'faces': d.get('Matériau face') or tk(te, 'Matériau'), 'cadre': d.get('Cadre'),
        'surface': d.get('Surface'), 'niveau': d.get('Niveau de jeu') or tk(te, 'Niveau'), 'type': st.group(1) if st else ''})
for h, r in PR['rec'].items():
    if 'err' in r: continue
    s = r.get('spec', {})
    raw['padelreference.com/fr/raquettes-de-padel/p/' + h] = ('Padel Reference', {'forme': s.get('Forme'), 'poids': s.get('Poids'), 'equilibre': s.get('Répartition du poids'), 'toucher': s.get('Mousse'),
        'faces': s.get('Surface'), 'surface': s.get('Relief'), 'niveau': s.get('Niveau de jeu'), 'type': s.get('Type de raquette')})
for h, r in PN['rec'].items():
    if 'err' in r or 'at' not in r: continue
    a = r['at']
    raw['padelnuestro.com/fr/' + h] = ('Padel Nuestro', {'forme': a.get('Forme'), 'poids': a.get('Poids'), 'equilibre': a.get('Équilibre'), 'toucher': a.get('Dureté'), 'noyau': a.get('Noyau'),
        'faces': a.get('Faces'), 'surface': a.get('Surface'), 'niveau': a.get('Niveau de Jeu'), 'type': a.get('Type de Jeu')})
DX = os.path.join(here, 'decathlon_extra.json')
if os.path.exists(DX):
    for u, d in json.load(open(DX)).items(): raw[u] = ('Decathlon', d)
for k, (sh, d) in raw.items(): raw[k] = (sh, {f: U(v) for f, v in d.items() if U(v)})
files = ['data.js', 'offers.js'] + [f for f in ['catalogue.js', 'catalogue_pm.js', 'catalogue_pps.js', 'catalogue_pr.js', 'catalogue_pn.js'] if os.path.exists(os.path.join(root, 'src', f))]
data = json.loads(subprocess.run(['node', '-e', "for(const f of process.argv.slice(1))require('./src/'+f);console.log(JSON.stringify(CJ_DATA.padel))"] + files, cwd=root, capture_output=True, text=True).stdout)
def key(u): return re.sub(r'^https?://(www\.)?', '', u).split('?')[0]
# valeurs attendues d'après la fiche brute
def shape_of(f):
    f = f.lower()
    for k, v in (('hybride', 'hybride'), ('diamant', 'diamant'), ('géométrique', 'diamant'), ('ronde', 'ronde'), ('goutte', 'goutte'), ('larme', 'goutte')):
        if k in f: return v
def bal_of(e):
    e = e.lower()
    if re.search(r'haut|tête|elev', e): return 'haut'
    if re.search(r'\bbas\b|manche', e): return 'bas'
    if re.search(r'm[ée]di|moyen|neutre|équilibr', e): return 'moyen'
def hard_of(t):
    t = t.lower()
    if re.search(r'dur|rigide|ferme|hard', t) and not re.search(r'moyen|souple|interm', t): return 'dur'
    if re.search(r'souple|soft|confort|tendre', t) and not re.search(r'moyen|dur|interm', t): return 'souple'
    if re.search(r'moyen|interm|medium', t) and not re.search(r'dur|souple|rigide', t): return 'moyen'
def style_of(t):
    t = t.lower(); s = {v for k, v in (('puissan', 'puissance'), ('contr', 'controle'), ('polyval', 'polyvalent')) if k in t}
    return s.pop() if len(s) == 1 else None
def levels_of(n):
    n = n.lower(); s = set()
    if re.search(r'd[ée]butant|initiation|occasionnel', n): s.add('debutant')
    if 'interm' in n: s.add('intermediaire')
    if re.search(r'avanc|confirm|compétition', n): s.add('avance')
    if re.search(r'expert|pro', n): s.add('expert')
    return s
def weights(p): return [int(x) for x in re.findall(r'(?<!\d)(3[0-9]{2})(?!\d)', p)]
def note(r):
    sh = {'diamant': 'diamant', 'ronde': 'ronde', 'goutte': "goutte d'eau", 'hybride': 'hybride'}[r['shape']]
    st = {'puissance': "orientée attaque", 'controle': 'orientée contrôle', 'polyvalent': 'polyvalente'}[r['style']]
    hd = {'dur': 'au toucher ferme', 'moyen': 'au toucher intermédiaire', 'souple': 'au toucher souple et confortable'}[r['hardness']]
    lv = r['level']; who = 'pour joueurs confirmés' if 'expert' in lv else 'pour débuter ou jouer en loisir' if 'debutant' in lv else 'pour joueurs réguliers qui progressent'
    s = f"Une raquette {sh} {st}, {hd}, {who}."
    if r.get('weight') and r['weight'][1] <= 355: s += ' Légère, elle reste maniable au filet.'
    if r.get('player'): s += f" Associée à {r['player']}."
    return s
SP = {}; issues = defaultdict(list); fixed = Counter(); est = Counter(); nosrc = []
FIELDS = ['shape', 'weight', 'balance', 'hardness', 'style', 'level']
for r in data:
    urls = [key(u) for u in (r.get('src') or [])] + [key(o['url']) for o in r['offers']]
    found = [raw[u] for u in urls if u in raw]
    if not found: nosrc.append(r['slug']); continue
    shop, d = found[0]
    # complète avec les autres boutiques seulement pour les champs absents de la première fiche
    extra = {}
    for sh2, d2 in found[1:]:
        for f, v in d2.items():
            if f not in d and f not in extra: extra[f] = (v, sh2)
    full = dict(d); full.update({f: v for f, (v, _) in extra.items()})
    fix = {}
    if full.get('forme') and shape_of(full['forme']) and shape_of(full['forme']) != r['shape']: fix['shape'] = shape_of(full['forme'])
    w = weights(full.get('poids', ''))
    if w:
        exp = [min(w[:2]), max(w[:2])] if len(w) >= 2 else [w[0] - 5, w[0] + 5] if len(w) == 1 else None
        if r.get('weight') and len(w) == 1 and not (r['weight'][0] <= w[0] <= r['weight'][1]): fix['weight'] = exp
        elif r.get('weight') and len(w) >= 2 and r['weight'] != exp: fix['weight'] = exp
        elif not r.get('weight'): fix['weight'] = exp
    if full.get('equilibre') and bal_of(full['equilibre']) and bal_of(full['equilibre']) != r['balance']: fix['balance'] = bal_of(full['equilibre'])
    if full.get('toucher') and hard_of(full['toucher']) and hard_of(full['toucher']) != r['hardness']: fix['hardness'] = hard_of(full['toucher'])
    if full.get('type') and style_of(full['type']) and style_of(full['type']) != r['style']: fix['style'] = style_of(full['type'])
    lv = levels_of(full.get('niveau', ''))
    if lv and not lv & set(r['level']): fix['level'] = sorted(lv, key=['debutant', 'intermediaire', 'avance', 'expert'].index)
    if set(fix) & {'shape', 'style', 'hardness'}:
        R = dict(r); R.update(fix); fix['note'] = note(R)
    for f, v in fix.items():
        if f == 'note': continue
        issues[f].append((r['slug'], shop, r.get(f), v)); fixed[f] += 1
    e = [f for f, raw_f in (('balance', 'equilibre'), ('hardness', 'toucher'), ('weight', 'poids'), ('style', 'type'), ('level', 'niveau')) if not full.get(raw_f)]
    for f in e: est[f] += 1
    SP[r['slug']] = {'shop': shop, 'raw': d, 'extra': {f: list(v) for f, v in extra.items()}, 'fix': fix, 'est': e}
js = ('/* Fiche technique exacte relevée en boutique pour chaque raquette (12 décembre 2026), corrections appliquées quand nos valeurs '
      'différaient de la fiche, et champs estimés faute d\'information. Généré par tools/audit_specs.py. */\n(function () {\nconst S = ' + json.dumps(SP, ensure_ascii=False) + """;
for (const r of globalThis.CJ_DATA.padel) { const s = S[r.slug]; if (!s) continue; Object.assign(r, s.fix); r.spec = s; }
})();
""")
open(os.path.join(root, 'src', 'specs.js'), 'w').write(js)
json.dump({'issues': issues, 'nosrc': nosrc}, open(os.path.join(here, 'audit.json'), 'w'), ensure_ascii=False, indent=1)
print(len(data), 'raquettes ;', len(SP), 'reliées à une fiche boutique ;', len(nosrc), 'sans fiche brute')
print('corrections :', dict(fixed)); print('champs absents de la fiche (estimés) :', dict(est))
print(Counter(v['shop'] for v in SP.values()))
for f, l in issues.items():
    print('==', f, len(l))
    for x in l[:8]: print('  ', x)
