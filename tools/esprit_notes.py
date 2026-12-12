"""Relie les notes Esprit Padel Shop (6 critères sur 100 + fiche) aux raquettes du site, et complète l'équilibre manquant.
Usage : python3 -I tools/esprit_notes.py <coupjuste-notes-esprit.json>  (écrit src/esprit_notes.js)"""
import json, re, sys, os, subprocess
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
E = json.load(open(sys.argv[1]))['rec']
A = ['Puissance', 'Confort', 'Spin', 'Contrôle', 'Tolérance', 'Maniabilité']
files = ['data.js', 'offers.js'] + [f for f in ['catalogue.js', 'catalogue_pm.js', 'catalogue_pps.js', 'catalogue_pr.js', 'catalogue_pn.js', 'specs.js'] if os.path.exists(os.path.join(root, 'src', f))]
data = json.loads(subprocess.run(['node', '-e', "for(const f of process.argv.slice(1))require('./src/'+f);console.log(JSON.stringify(CJ_DATA.padel.map(r=>({slug:r.slug,brand:r.brand,model:r.model,year:r.year,u:(r.src||[]).concat(r.offers.map(o=>o.url)),eq:r.spec?(r.spec.raw.equilibre||(r.spec.extra.equilibre||[])[0]||''):''}))))"] + files, cwd=root, capture_output=True, text=True).stdout)
def norm(s): return re.sub(r'^raquette-de-padel-', '', s)
SRC = open(os.path.join(here, 'import_pm.py')).read()
NS = {'re': re, 'unicodedata': __import__('unicodedata')}
for name in ('def slug', 'PLAYERS =', 'PT =', 'COL =', 'FILL =', 'ALIAS =', 'BR =', 'def key'):
    i = SRC.index(name); j = SRC.index('\n', i) if not name.startswith('def') else SRC.index('\nhave', i) if name == 'def key' else SRC.index('\nbase', i)
    exec(SRC[i:j], NS)
BRANDS = sorted({r['brand'] for r in data}, key=len, reverse=True)
def ekey(h):
    t = re.sub(r'\b3 ([345])\b', r'3.\1', norm(h).replace('-', ' ')); m = re.search(r'\b(20[12]\d)\b', t); y = int(m.group(1)) if m else None
    b = next((b for b in BRANDS if NS['slug'](t).startswith(NS['slug'](b) + '-') or NS['slug'](t) == NS['slug'](b)), None)
    if not b: return None
    return NS['key'](b, t, y)
by_h = {h: r for h, r in E.items() if r.get('s') and all(isinstance(r['s'].get(a), (int, float)) for a in A)}
by_n = {norm(h): h for h in by_h}
by_k = {}
for h in by_h:
    k = ekey(h)
    if k: by_k.setdefault(k, h)
by_k2 = {(k[0], k[1] - {'v1'}, k[2]): h for k, h in by_k.items()}
out, miss, eqfill = {}, 0, 0
for r in data:
    h = next((u.split('/products/')[1].split('?')[0] for u in r['u'] if 'esprit-padel-shop.com/products/' in u and u.split('/products/')[1].split('?')[0] in by_h), None)
    if not h and r['slug'] in by_n: h = by_n[r['slug']]
    if not h:
        k = NS['key'](r['brand'], r['model'], r['year']); h = by_k.get(k) or by_k2.get((k[0], k[1] - {'v1'}, k[2]))
    if not h: miss += 1; continue
    e = by_h[h]; sp = e.get('sp') or []
    rec = {'s': [round(e['s'][a]) for a in A], 'u': 'https://esprit-padel-shop.com/products/' + h}
    if len(sp) >= 3 and sp[2] and not r['eq']: rec['eq'] = sp[2]; eqfill += 1
    out[r['slug']] = rec
js = ('/* Notes sur 100 attribuées par Esprit Padel Shop (puissance, confort, spin, contrôle, tolérance, maniabilité), relevées le 12 décembre 2026 sur leurs fiches, '
      'et équilibre indiqué par Esprit quand il manquait. Généré par tools/esprit_notes.py. */\n(function () {\nconst N = ' + json.dumps(out, ensure_ascii=False) + """;
const BAL = (e) => (/haut/i.test(e) ? 'haut' : /bas/i.test(e) ? 'bas' : 'moyen');
for (const r of globalThis.CJ_DATA.padel) { const n = N[r.slug]; if (!n) continue; r.esprit = { s: n.s, u: n.u };
  if (n.eq) { r.balance = BAL(n.eq); if (r.spec) { r.spec.extra.equilibre = [n.eq, 'Esprit Padel Shop']; r.spec.est = r.spec.est.filter((f) => f !== 'balance'); } } }
})();
""")
open(os.path.join(root, 'src', 'esprit_notes.js'), 'w').write(js)
print(len(out), 'raquettes avec notes Esprit ;', miss, 'sans ;', eqfill, 'équilibres ajoutés ;', len(by_h), 'notes relevées')
