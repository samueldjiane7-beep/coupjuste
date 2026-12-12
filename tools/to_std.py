"""Convertit un relevé Padel Reference (spec) ou Padel Nuestro (at) au format commun lu par import_pm.py.
Usage : python3 -I tools/to_std.py <entrée.json> <sortie.json>"""
import json, re, sys
cat = json.load(open(sys.argv[1]))
STY = {'puissance': 'Potencia', 'contrôle': 'Control', 'controle': 'Control', 'polyvalente': 'Polivalente', 'polyvalence': 'Polivalente', 'polyvalent': 'Polivalente'}
def tags_of(style, sexe):
    t = [v for k, v in STY.items() if k in (style or '').lower()][:1]
    if 'femme' in (sexe or '').lower() and 'homme' not in (sexe or '').lower(): t.append('Mujer')
    return t
def ess(e, k):
    m = re.search(k + r'\s*:\s*(.*?)(?=[A-ZÉ][\wéè ]{2,20}\s:|$)', e or ''); return m.group(1).strip() if m else ''
out, drop = {}, 0
yr = cat.get('yr', {})
for h, r in cat['rec'].items():
    if 'err' in r or not r.get('t') or not r.get('price'): drop += 1; continue
    oos = bool(r.get('oos') or (r.get('avail') and 'in_stock' not in r['avail'] and 'InStock' not in r['avail']))
    t = r['t']
    if 'spec' in r:  # Padel Reference
        s = r['spec']; e = r.get('ess', '')
        rep = (s.get('Répartition du poids') or '').lower()
        eq = 'haut' if 'tête' in rep else 'bas' if 'manche' in rep or 'bas' in rep else 'moyen' if rep else ess(e, 'Équilibre')
        mo = (s.get('Mousse') or '').lower()
        du = 'dure' if re.search(r'rigide|dur', mo) else 'souple' if re.search(r'souple|tendre|confort', mo) else 'intermédiaire' if mo else ''
        rec = {'t': t, 'v': r['v'], 'price': r['price'], 'cmp': r['cmp'], 'tags': tags_of(s.get('Type de raquette'), s.get('Sexe')),
               's': {'forme': s.get('Forme', ''), 'eq': eq, 'poids': s.get('Poids') or ess(e, 'Poids moyen') or ess(e, 'Poids'), 'noyau': ess(e, 'Mousse') or '',
                     'faces': s.get('Surface', ''), 'niveau': s.get('Niveau de jeu', ''), 'joueur': '', 'durete': du}}
        if re.search(r'(?i)junior|enfant|kid', s.get('Sexe', '') + t): rec['t'] += ' junior'
    else:  # Padel Nuestro
        a = r['at']; y = yr.get(h)
        if not re.search(r'\b20[12]\d\b', t):
            m = re.search(r'-(20[12]\d)(?:-|$)', h)
            y = y or (int(m.group(1)) if m else None)
            if y: t = f'{t} {y}'
        t = ' '.join(w.capitalize() if re.fullmatch(r'[A-ZÀ-Ý]{4,}', w) and w not in ('XPLO', 'CTRL', 'FIP') else w for w in t.split())
        nv = a.get('Niveau de Jeu', '')
        if 'Débutant' in nv: nv = 'Intermédiaire' if ('Avancé' in nv or r['price'] >= 90) else 'Débutant'
        a['Niveau de Jeu'] = nv
        rec = {'t': t, 'v': a.get('Marques') or r.get('v') or t.split()[0], 'price': r['price'], 'cmp': r['cmp'], 'tags': tags_of(a.get('Type de Jeu'), a.get('Joueur')),
               's': {'forme': a.get('Forme', ''), 'eq': a.get('Équilibre', ''), 'poids': a.get('Poids', ''), 'noyau': a.get('Noyau', ''), 'faces': a.get('Faces', ''),
                     'niveau': a.get('Niveau de Jeu', ''), 'joueur': a.get('Collection Joueur', ''), 'durete': a.get('Dureté', '')}}
        if 'junior' in (a.get('Joueur') or '').lower(): rec['t'] += ' junior'
    if oos: rec['oos'] = True
    out[h] = rec
json.dump({'checked': cat['checked'], 'rec': out, 'img': cat['img']}, open(sys.argv[2], 'w'))
print(len(out), 'gardées,', drop, 'écartées (fiche illisible)')
