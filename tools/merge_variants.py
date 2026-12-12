"""Regroupe les coloris d'un même modèle (même marque, même nom hors couleur, même année) sur une seule fiche.
Usage : python3 -I tools/merge_variants.py  (écrit src/merge.js, chargé en dernier)"""
import json, re, os, subprocess
from collections import defaultdict
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
SRC = open(os.path.join(here, 'import_pm.py')).read()
NS = {'re': re, 'unicodedata': __import__('unicodedata')}
for name in ('def slug', 'PLAYERS =', 'PT =', 'COL =', 'FILL =', 'ALIAS =', 'BR =', 'def key'):
    i = SRC.index(name); j = SRC.index('\nhave', i) if name == 'def key' else SRC.index('\nbase', i) if name == 'def slug' else SRC.index('\n', i)
    exec(SRC[i:j], NS)
EXTRA_COL = set('ash lava emerald emeraude ruby rubis cream creme perla pearl sand midnight ocean sky cyan lime mint coral navy bronze copper aurum cobalt olive teal ice arctic noire temp tempete fire feu shadow iconic stupa'.split())
FIXT = {'silhoutte': 'silhouette'}
files = ['data.js', 'offers.js'] + [f for f in ['catalogue.js', 'catalogue_pm.js', 'catalogue_pps.js', 'catalogue_pr.js', 'catalogue_pn.js', 'specs.js', 'esprit_notes.js'] if os.path.exists(os.path.join(root, 'src', f))]
_p = (subprocess.run(['node', '-e', "for(const f of process.argv.slice(1))require('./src/'+f);console.log(JSON.stringify(CJ_DATA.padel.map((r,i)=>({i,slug:r.slug,brand:r.brand,model:r.model,year:r.year,n:r.offers.length,es:!!r.esprit,women:!!r.women,base:i<87}))))"] + files, cwd=root, capture_output=True, text=True))
if not _p.stdout: print(_p.stderr[-800:])
data = json.loads(_p.stdout)
def k(r):
    b, tk, y = NS['key'](r['brand'], r['model'], r['year'])
    return (b, frozenset(FIXT.get(t, t) for t in tk if t not in EXTRA_COL), y, r['women'])
G = defaultdict(list)
for r in data: G[k(r)].append(r)
merge = {}; rename = {}
for key, l in G.items():
    if len(l) < 2 or not key[1]: continue
    l.sort(key=lambda r: (-r['base'], -r['es'], -r['n'], len(r['model'])))
    p = l[0]
    for o in l[1:]:
        extra = [w for w in o['model'].split() if w.lower() not in p['model'].lower().split()]
        if any(NS['slug'](w) in NS['PT'] for w in extra) or any(NS['slug'](w) in NS['PT'] for w in p['model'].split() if w.lower() not in o['model'].lower().split()): continue
        merge[o['slug']] = [p['slug'], ' '.join(extra) or o['model']]
        RC = (NS['COL'] | EXTRA_COL) - {'stupa', 'iconic', 'shadow', 'et', 'or'}
        cw = [w for w in p['model'].split()[1:] if NS['slug'](w) and all(x in RC for x in NS['slug'](w).split('-') if x)]
        if cw: rename[p['slug']] = [' '.join(w for w in p['model'].split() if w not in cw), ' '.join(cw)]
js = ('/* Coloris d\'un même modèle regroupés sur une seule fiche (les offres de chaque coloris restent listées). Généré par tools/merge_variants.py. */\n(function () {\nconst M = '
      + json.dumps(merge, ensure_ascii=False) + ';\nconst R = ' + json.dumps(rename, ensure_ascii=False) + """;
const D = globalThis.CJ_DATA, by = {}; for (const r of D.padel) by[r.slug] = r;
for (const [s, [p, v]] of Object.entries(M)) { const a = by[s], b = by[p]; if (!a || !b) continue;
  for (const o of a.offers) b.offers.push(Object.assign({}, o, { variant: o.variant || v }));
  b.src = (b.src || []).concat((a.src || []).filter((u) => !(b.src || []).includes(u)));
  b.variants = (b.variants || []).concat(v); if (!b.esprit && a.esprit) b.esprit = a.esprit; }
for (const [s, [m, v]] of Object.entries(R)) { const b = by[s]; if (!b) continue; b.model = m; b.name = b.brand + ' ' + m + (b.year ? ' ' + b.year : ''); for (const o of b.offers) if (!o.variant) o.variant = v; b.variants = [v].concat(b.variants || []); }
const FX = [[/Équipe/g, 'Team'], [/\bAvancé\b/g, 'Advanced'], [/Édition Coupe Du Monde/g, 'World Cup Edition'], [/Coupe Du Monde/gi, 'World Cup'], [/Édition/g, 'Edition'], [/\bdur\b/g, 'Hard'], [/^explosion Pro Drh$/, 'Explosion Pro DRH'], [/Vert Cendré/g, 'Ash Green'],
  [/Fédération espagnole/g, 'Spanish Federation'], [/Atlético DE Madrid/g, 'Atlético de Madrid'], [/Apa Association Argentine de/g, 'APA'], [/10e anniversaire/g, '10th Anniversary'], [/Graphène/g, 'Graphene'], [/Curva power/g, 'Curva Power'], [/\bevo\b/g, 'Evo'], [/États-Unis/g, 'USA'], [/^Coello Team$/, 'Team Coello'], [/^Edition Genius Limited$/, 'Genius Limited Edition']];
for (const r of D.padel) { let m = r.model; for (const [a, b] of FX) m = m.replace(a, b); if (m !== r.model) { r.model = m; r.name = r.brand + ' ' + m + (r.year ? ' ' + r.year : ''); } }
const seen = {}; for (const r of D.padel) { if (M[r.slug]) continue; const k = r.name.toLowerCase(); const b = seen[k]; if (!b) { seen[k] = r; continue; }
  for (const o of r.offers) b.offers.push(o); b.src = (b.src || []).concat((r.src || []).filter((u) => !(b.src || []).includes(u))); if (!b.esprit && r.esprit) b.esprit = r.esprit; M[r.slug] = [b.slug, '']; }
D.alias = M; D.padel = D.padel.filter((r) => !M[r.slug]);
})();
""")
open(os.path.join(root, 'src', 'merge.js'), 'w').write(js)
print(len(merge), 'fiches regroupées ;', len(data) - len(merge), 'raquettes restantes')
for s, (p, v) in list(merge.items())[:60]: print('  ', s, '->', p, '|', v)
