// Génère le site Coup Juste :
//  dist/site/      site statique multi-pages (une page par raquette), prêt pour Vercel, Netlify ou OVH
//  dist/artifact/  version une page (navigation par #), pour tester dans Claude
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.dirname(new URL(import.meta.url).pathname);
const read = (f) => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const opt = (f) => fs.existsSync(path.join(root, 'src', f)) ? '\n' + read(f) : '';
let data = read('data.js') + '\n' + read('offers.js') + opt('catalogue.js') + opt('catalogue_pm.js') + opt('catalogue_pps.js') + opt('catalogue_pr.js') + opt('catalogue_pn.js') + opt('specs.js') + opt('esprit_notes.js') + opt('merge.js') + opt('prices_live.js') + '\n' + read('brand.js'), core = read('core.js'), client = read('client.js'), css = read('styles.css');
const FONTS = (base) => ['archivo-italic', 'inter'].map((f) => `<link rel="preload" href="${base}fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('');
const copyFonts = (dir) => { fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(path.join(root, 'src/fonts'))) fs.copyFileSync(path.join(root, 'src/fonts', f), path.join(dir, f)); };
const SEARCH = 'Guide et comparateur gratuit de raquettes de padel en français. On filtre un catalogue de modèles par forme, niveau, style, toucher, marque et prix, on ouvre des fiches avec notes de puissance, contrôle, confort et maniabilité et prix en boutique, on compare jusqu\'à quatre raquettes et on fait un quiz de profil de joueur. Identité noir carbone, titres en capitales italiques condensées, accent unique vert acide, logo C incliné avec une balle au point d\'impact. Comparable à un comparateur de prix spécialisé sport.';

const BASE = (process.env.CJ_BASE || '').replace(/\/$/, ''), SITE = process.env.CJ_SITE || '';
const ctx = { console, URL, Intl };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(data, ctx);
/* historique des prix : un relevé par date (meilleur prix en stock, sinon meilleur prix), conservé dans tools/prices_history.json */
{
  const HF = path.join(root, 'tools/prices_history.json');
  const hist = fs.existsSync(HF) ? JSON.parse(fs.readFileSync(HF, 'utf8')) : {};
  const day = ctx.CJ_DATA.priced || ctx.CJ_DATA.checked, snap = {};
  for (const r of ctx.CJ_DATA.padel) { const o = r.offers.filter((x) => x.stock !== false); const l = o.length ? o : r.offers; if (l.length) snap[r.slug] = Math.min(...l.map((x) => x.price)); }
  if (!process.env.CJ_NO_RECORD) { hist[day] = snap; fs.writeFileSync(HF, JSON.stringify(hist)); }
  const days = Object.keys(hist).sort().slice(-60), per = {};
  for (const k of Object.keys(snap)) per[k] = days.map((d) => hist[d][k] ?? null);
  const js = `\nCJ_DATA.hist=${JSON.stringify({ d: days, p: per })};`;
  vm.runInContext(js, ctx); data += js;
}
const PH = path.join(root, 'tools/photos.json');
const photos = fs.existsSync(PH) ? JSON.parse(fs.readFileSync(PH, 'utf8')) : {};
{ const live = new Set(ctx.CJ_DATA.padel.map((r) => r.slug)); for (const k of Object.keys(photos)) if (!live.has(k)) delete photos[k]; }
const plist = Object.keys(photos);
ctx.CJ = { mode: 'static', photos: plist, base: BASE, site: SITE || undefined };
vm.runInContext(core, ctx);
const CJ = ctx.CJ;

const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });

/* ---------- site statique ---------- */
const site = path.join(out, 'site');
const appjs = data + `\nglobalThis.CJ={mode:"static",base:${JSON.stringify(BASE)},photos:${JSON.stringify(plist)}};\n` + core + '\n' + client;
const HERO = ['head-extreme-pro-2026', 'bullpadel-hack-04-2026', 'siux-electra-st5-stupa-pro-2026'];
const writeImgs = (dir) => { fs.mkdirSync(path.join(dir, 'hero'), { recursive: true }); for (const [k, v] of Object.entries(photos)) fs.writeFileSync(path.join(dir, k + '.webp'), Buffer.from(v.split(',')[1], 'base64')); for (const h of HERO) fs.copyFileSync(path.join(root, 'src/hero', h + '.webp'), path.join(dir, 'hero', h + '.webp')); };
writeImgs(path.join(site, 'img'));
fs.mkdirSync(path.join(site, 'assets'), { recursive: true });
fs.writeFileSync(path.join(site, 'assets/app.js'), appjs);
fs.writeFileSync(path.join(site, 'assets/styles.css'), css);
const toPath = (r) => (r.p === 'raquette' ? `/raquette-padel/${r.s}/` : r.p === 'marque' ? `/marques/${r.s}/` : r.p === 'guide' ? `/guides/${r.s}/` : CJ.href(r.p).slice(BASE.length));
const urls = [];
for (const r of CJ.allRoutes()) {
  const v = CJ.render(r);
  const p = toPath(r);
  urls.push(p);
  const canon = CJ.site + p;
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${CJ.esc(v.title)}</title><meta name="description" content="${CJ.esc(v.desc)}"><link rel="canonical" href="${canon}">
<meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:site_name" content="Coup Juste"><meta property="og:title" content="${CJ.esc(v.title)}"><meta property="og:description" content="${CJ.esc(v.desc)}"><meta property="og:url" content="${canon}">
<meta name="theme-color" content="#0B0D10"><link rel="icon" href="${BASE}/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${BASE}/favicon-180.png">${FONTS(BASE + '/assets/')}<link rel="stylesheet" href="${BASE}/assets/styles.css">
${v.ld ? `<script type="application/ld+json">${JSON.stringify(v.ld).replace(/</g, '\\u003c')}</script>` : ''}</head>
<body data-route='${JSON.stringify(r).replace(/'/g, '&#39;')}'>${CJ.header()}<main id="main">${v.html}</main>${CJ.footer()}<script src="${BASE}/assets/app.js" defer></script></body></html>`;
  const dir = path.join(site, p);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}
const nf = CJ.render({ p: 'notfound' });
fs.writeFileSync(path.join(site, '404.html'), `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${nf.title}</title>${FONTS(BASE + '/assets/')}<link rel="stylesheet" href="${BASE}/assets/styles.css"></head><body>${CJ.header()}<main>${nf.html}</main>${CJ.footer()}</body></html>`);
fs.copyFileSync(path.join(root, 'src/favicon.svg'), path.join(site, 'favicon.svg'));
for (const f of ['favicon-32.png', 'favicon-180.png', 'favicon-512.png']) if (fs.existsSync(path.join(root, 'src', f))) fs.copyFileSync(path.join(root, 'src', f), path.join(site, f));
copyFonts(path.join(site, 'assets/fonts'));
fs.writeFileSync(path.join(site, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${CJ.site}/sitemap.xml\n`);
fs.writeFileSync(path.join(site, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${CJ.site}${u}</loc><lastmod>${ctx.CJ_DATA.checked}</lastmod></url>`).join('\n')}\n</urlset>\n`);

/* ---------- version une page ---------- */
const art = path.join(out, 'artifact');
fs.mkdirSync(art, { recursive: true });
// l'artifact accepte 512 fichiers au plus : les photos (version réduite) sont regroupées en paquets JSON chargés à la demande
const small = fs.existsSync(path.join(root, 'tools/photos.small.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'tools/photos.small.json'), 'utf8')) : {};
const yr = (k) => (ctx.CJ.bySlug[k] || {}).year || 0;
const keys = Object.keys(photos).sort((a, b) => yr(b) - yr(a) || a.localeCompare(b));
const packs = [[]], pk = {}; let size = 0;
for (const k of keys) { const v = small[k] || photos[k]; if (size + v.length > 2.5e6) { packs.push([]); size = 0; } packs[packs.length - 1].push(k); size += v.length; pk[k] = packs.length - 1; }
const spa = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Coup Juste · raquettes de padel</title>
<meta name="claude:search" content="${SEARCH}">
<meta name="theme-color" content="#0B0D10"><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(fs.readFileSync(path.join(root, 'src/favicon.svg'), 'utf8'))}">${FONTS('')}<style>${css}</style></head>
<body><script>${data}\nglobalThis.CJ={mode:"spa",photos:${JSON.stringify(plist)},pk:${JSON.stringify(pk)}};\n${core}\n${client}</script></body></html>`;
fs.writeFileSync(path.join(art, 'index.html'), spa);
fs.mkdirSync(path.join(art, 'img/hero'), { recursive: true }); for (const h of HERO) fs.copyFileSync(path.join(root, 'src/hero', h + '.webp'), path.join(art, 'img/hero', h + '.webp'));
packs.forEach((l, i) => fs.writeFileSync(path.join(art, 'img', `p${i}.json`), JSON.stringify(Object.fromEntries(l.map((k) => [k, small[k] || photos[k]])))));
copyFonts(path.join(art, 'fonts'));
console.log(`photos : ${plist.length} · site : ${urls.length} pages · artifact : ${(spa.length / 1024).toFixed(0)} Ko, ${packs.length} paquets de photos`);
