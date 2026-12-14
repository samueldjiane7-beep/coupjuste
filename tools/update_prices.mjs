// Mise à jour hebdomadaire des prix Coup Juste.
// Usage : node tools/update_prices.mjs [--limit N] [--host padelmarket.com] [--selftest]
// Relit chaque offre (URL boutique) et récupère le prix et la disponibilité affichés :
//   - boutiques Shopify (Esprit Padel Shop, Padel Market, PadelPROShop) : endpoint public <url>.js
//   - autres boutiques (Padel Reference, Padel Nuestro, Decathlon) : données produit JSON-LD de la page
// Écrit src/prices_live.js (appliqué au build, après les catalogues) et tools/update_report.json.
// Puis `node build.mjs` ajoute le relevé du jour à tools/prices_history.json (courbe des fiches).
// Règles : respecte robots.txt, une requête par seconde et par boutique, user-agent identifié,
// garde l'ancien prix si la page ne répond pas ou si le nouveau prix paraît aberrant.
// Quand les flux d'affiliation (Awin, Effiliation…) seront ouverts, remplacer fetchOffer() par la lecture du flux.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const UA = 'CoupJusteBot/1.0 (+https://coupjuste.fr/comment-fonctionne-coup-juste/)';
const SHOPIFY = new Set(['esprit-padel-shop.com', 'padelmarket.com', 'padelproshop.com']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Date().toISOString().slice(0, 10);

/* ---------- lecture des prix ---------- */
function parseShopifyJs(j) {
  const vs = (j.variants || []).filter((v) => v.price != null);
  const avail = vs.filter((v) => v.available);
  const pool = avail.length ? avail : vs;
  if (!pool.length) return null;
  const cents = Math.min(...pool.map((v) => Number(v.price)));
  return { price: Math.round(cents) / 100, stock: avail.length > 0 };
}
function parseJsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let j; try { j = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; }
    const walk = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); if (x['@graph']) walk(x['@graph']); const t = [].concat(x['@type'] || []); if (t.includes('Product') && x.offers) out.push(x.offers); };
    walk(j);
  }
  const offers = out.flat().flatMap((o) => (o['@type'] === 'AggregateOffer' && o.offers ? [].concat(o.offers) : [o]));
  const ok = offers.filter((o) => o && (o.price ?? o.lowPrice) != null && (!o.priceCurrency || o.priceCurrency === 'EUR'));
  if (!ok.length) {
    const mt = html.match(/property=["']product:price:amount["'][^>]*content=["']([\d.,]+)/i);
    return mt ? { price: Number(mt[1].replace(',', '.')), stock: !/OutOfStock|rupture/i.test(html) } : null;
  }
  const inS = ok.filter((o) => !/OutOfStock|SoldOut|Discontinued/i.test(String(o.availability || '')));
  const pool = inS.length ? inS : ok;
  return { price: Math.min(...pool.map((o) => Number(String(o.price ?? o.lowPrice).replace(',', '.')))), stock: inS.length > 0 };
}

/* ---------- robots.txt (règles du groupe *, jokers * et $, la règle la plus longue l'emporte) ---------- */
const robots = {};
const rx = (p) => new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
async function allowed(u) {
  const { origin, pathname, search } = new URL(u);
  if (!(origin in robots)) {
    robots[origin] = [];
    try {
      const t = await (await fetch(origin + '/robots.txt', { headers: { 'user-agent': UA } })).text();
      let on = false, prevUA = false;
      for (const line of t.split(/\r?\n/)) {
        const [k, ...v] = line.replace(/#.*$/, '').split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim();
        if (key === 'user-agent') { const me = val === '*' || /coupjuste/i.test(val); on = prevUA ? on || me : me; prevUA = true; continue; }
        prevUA = false;
        if (on && (key === 'disallow' || key === 'allow') && val) robots[origin].push({ allow: key === 'allow', len: val.length, re: rx(val) });
      }
    } catch { /* pas de robots.txt lisible : on continue */ }
  }
  const p = pathname + search;
  const hit = robots[origin].filter((r) => r.re.test(p)).sort((a, b) => b.len - a.len || b.allow - a.allow)[0];
  return !hit || hit.allow;
}

async function fetchOffer(url) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  const shopify = SHOPIFY.has(host);
  const target = shopify ? url.replace(/[?#].*$/, '') + '.js' : url;
  if (!(await allowed(target))) return { err: 'robots' };
  const res = await fetch(target, { headers: { 'user-agent': UA, accept: shopify ? 'application/json' : 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (res.status === 404 || res.status === 410) return { err: 'gone' };
  if (!res.ok) return { err: 'http ' + res.status };
  const r = shopify ? parseShopifyJs(await res.json()) : parseJsonLd(await res.text());
  return r && r.price > 0 ? r : { err: 'no price' };
}

/* ---------- test des fonctions de lecture ---------- */
if (args.includes('--selftest')) {
  const a = parseShopifyJs({ variants: [{ price: 12995, available: false }, { price: 13995, available: true }] });
  const b = parseJsonLd('<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"X","offers":{"@type":"Offer","price":"114.95","priceCurrency":"EUR","availability":"https://schema.org/InStock"}}</script>');
  const c = parseJsonLd('<script type="application/ld+json">{"@graph":[{"@type":"Product","offers":[{"price":99.9,"priceCurrency":"EUR","availability":"OutOfStock"}]}]}</script>');
  const d = parseJsonLd('<meta property="product:price:amount" content="89,90">');
  const ok = a.price === 139.95 && a.stock && b.price === 114.95 && b.stock && c.price === 99.9 && !c.stock && d.price === 89.9;
  console.log(JSON.stringify({ a, b, c, d }), ok ? 'OK' : 'ÉCHEC');
  process.exit(ok ? 0 : 1);
}

/* ---------- offres actuelles ---------- */
const files = ['data.js', 'offers.js', 'catalogue.js', 'catalogue_pm.js', 'catalogue_pps.js', 'catalogue_pr.js', 'catalogue_pn.js', 'specs.js', 'esprit_notes.js', 'merge.js'];
const ctx = { console, URL, Intl }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(files.filter((f) => fs.existsSync(path.join(root, 'src', f))).map((f) => fs.readFileSync(path.join(root, 'src', f), 'utf8')).join('\n'), ctx);
const LIVE = path.join(root, 'src/prices_live.js');
const prev = fs.existsSync(LIVE) ? (() => { const c2 = { globalThis: {} }; c2.globalThis = c2; vm.createContext(c2); vm.runInContext(fs.readFileSync(LIVE, 'utf8').split('/*APPLY*/')[0], c2); return c2.CJ_LIVE.o; })() : {};
let offers = [...new Map(ctx.CJ_DATA.padel.flatMap((r) => r.offers).map((o) => [o.url, o])).values()];
if (arg('--host')) offers = offers.filter((o) => new URL(o.url).hostname.includes(arg('--host')));
if (arg('--limit')) offers = offers.slice(0, +arg('--limit'));

const byHost = {};
for (const o of offers) (byHost[new URL(o.url).hostname] ||= []).push(o);
const live = { ...prev }, rep = { date: today, ok: 0, changed: 0, suspect: [], errors: {} };
await Promise.all(Object.values(byHost).map(async (list) => {
  for (const o of list) {
    let r; try { r = await fetchOffer(o.url); } catch (e) { r = { err: e.name === 'TimeoutError' ? 'timeout' : 'network' }; }
    await sleep(1000);
    if (r.err) { (rep.errors[r.err] ||= []).push(o.url); if (r.err === 'gone') live[o.url] = [(live[o.url] || [o.price])[0], 0, today]; continue; }
    const old = (live[o.url] || [o.price])[0];
    if (r.price < old * 0.3 || r.price > old * 2.5) { rep.suspect.push({ url: o.url, old, new: r.price }); continue; }
    if (r.price !== old) rep.changed++;
    rep.ok++;
    live[o.url] = [r.price, r.stock ? 1 : 0, today];
  }
}));

fs.writeFileSync(LIVE, `/* Généré par tools/update_prices.mjs le ${today}. url: [prix, en stock, date du relevé] */
globalThis.CJ_LIVE = { date: ${JSON.stringify(today)}, o: ${JSON.stringify(live)} };
/*APPLY*/
for (const r of CJ_DATA.padel) for (const o of r.offers) { const l = CJ_LIVE.o[o.url]; if (l) { o.price = l[0]; o.stock = l[1] ? undefined : false; if (l[1]) delete o.stock; o.checked = l[2]; } }
CJ_DATA.priced = CJ_LIVE.date;
`);
fs.writeFileSync(path.join(root, 'tools/update_report.json'), JSON.stringify(rep, null, 1));
console.log(`${offers.length} offres relues · ${rep.ok} prix lus · ${rep.changed} changés · ${rep.suspect.length} suspects ignorés · erreurs : ${Object.entries(rep.errors).map(([k, v]) => k + ' ' + v.length).join(', ') || 'aucune'}`);
