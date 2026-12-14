/* Coup Juste : logique partagée (navigateur et génération statique). */
(function () {
const D = globalThis.CJ_DATA;
const RK = D.padel;
const CJ = (globalThis.CJ = globalThis.CJ || {});
CJ.mode = CJ.mode || 'spa'; // 'spa' (hash) ou 'static' (pages)
CJ.site = CJ.site || 'https://coupjuste.fr';
CJ.base = CJ.base || '';

/* ---------- utilitaires ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n == null ? '' : n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
const dateFr = (iso) => { const [y, m, d] = iso.split('-').map(Number); return d + ' ' + ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m - 1] + ' ' + y; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const half = (x) => Math.round(clamp(x, 1, 10) * 2) / 2;
const fmt1 = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
CJ.esc = esc; CJ.eur = eur;

const LABEL = {
  shape: { ronde: 'Ronde', goutte: "Goutte d'eau", diamant: 'Diamant', hybride: 'Hybride' },
  balance: { bas: 'Bas (vers le manche)', moyen: 'Moyen', haut: 'Haut (vers la tête)' },
  hardness: { souple: 'Souple', moyen: 'Moyen', dur: 'Dur' },
  level: { debutant: 'Débutant', intermediaire: 'Intermédiaire', avance: 'Avancé', expert: 'Expert' },
  style: { controle: 'Contrôle', polyvalent: 'Polyvalent', puissance: 'Puissance' },
};
CJ.LABEL = LABEL;
const LEVELS = ['debutant', 'intermediaire', 'avance', 'expert'];
const BRANDS = [...new Set(RK.map((r) => r.brand))].sort();
const bslug = (b) => b.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/* ---------- notes Coup Juste (0 à 10), calculées depuis les caractéristiques ---------- */
const wmid = (r) => (r.weight ? (r.weight[0] + r.weight[1]) / 2 : 365);
function scores(r) {
  if (r._s) return r._s;
  const w = wmid(r);
  const f = (r.face || '').toLowerCase();
  const glass = f.includes('verre') && !f.startsWith('carbone');
  const sh = { ronde: [-1.2, 2.2, 0.6], goutte: [0.4, 1, 0], hybride: [0.8, 1.1, 0.2], diamant: [2, -0.6, -0.5] }[r.shape];
  const ba = { bas: [-1, 1, 1.6], moyen: [0, 0.4, 0.6], haut: [1.2, -0.6, -0.8] }[r.balance];
  const ha = { souple: [-0.6, -0.2, 2.2], moyen: [0.3, 0.3, 0.8], dur: [1, 0.5, -1] }[r.hardness];
  const power = 5 + sh[0] + ba[0] + ha[0] + (w >= 370 ? 0.4 : w <= 355 ? -0.4 : 0);
  const control = 5 + sh[1] + ba[1] + ha[1];
  const comfort = 5 + ha[2] + (glass ? 1.2 : 0) + (r.balance === 'bas' ? 0.5 : r.balance === 'haut' ? -0.6 : 0) + (w <= 358 ? 0.4 : 0);
  const handling = 5 + ba[2] + clamp((365 - w) / 6, -2, 2) + sh[2];
  return (r._s = { power: half(power), control: half(control), comfort: half(comfort), handling: half(handling) });
}
CJ.scores = scores;
const avg = (r) => { const s = scores(r); return (s.power + s.control + s.comfort + s.handling) / 4; };
const SC = [['power', 'Puissance'], ['control', 'Contrôle'], ['comfort', 'Confort'], ['handling', 'Maniabilité']];

const best = (r) => { const o = r.offers.filter((x) => x.stock !== false); const l = o.length ? o : r.offers; return l.length ? l.reduce((a, x) => (x.price < a.price ? x : a)) : null; };
const priceOf = (r) => best(r)?.price ?? r.msrp ?? null;
const discount = (r) => { const b = best(r); return b && r.msrp && b.price < r.msrp ? Math.round((1 - b.price / r.msrp) * 100) : 0; };
CJ.best = best; CJ.priceOf = priceOf;

/* ---------- historique des prix (un relevé par semaine) ---------- */
const DAY = 864e5;
const hseries = (r) => { const h = D.hist; if (!h || !h.p[r.slug]) return []; return h.d.map((d, i) => [d, h.p[r.slug][i]]).filter((x) => x[1] != null); };
// « au plus bas depuis 30 jours » : au moins 30 jours de relevés, prix actuel = plus bas des 30 derniers jours, et il a bien baissé
function low30(r) {
  const s = hseries(r); if (s.length < 2) return false;
  const [ld, lp] = s[s.length - 1], t = Date.parse(ld);
  if ((t - Date.parse(s[0][0])) / DAY < 30) return false;
  const w = s.filter(([d]) => Date.parse(d) >= t - 30 * DAY).map((x) => x[1]);
  return lp <= Math.min(...w) && lp < Math.max(...w);
}
CJ.low30 = low30;
function spark(s, W = 320, Hh = 84) {
  const ps = s.map((x) => x[1]), mn = Math.min(...ps), mx = Math.max(...ps), t0 = Date.parse(s[0][0]), t1 = Date.parse(s[s.length - 1][0]) || t0 + 1;
  const X = (d) => 8 + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * (W - 16), Y = (p) => (mx === mn ? Hh / 2 : 10 + (1 - (p - mn) / (mx - mn)) * (Hh - 24));
  const pts = s.map(([d, p]) => `${X(d).toFixed(1)},${Y(p).toFixed(1)}`).join(' ');
  const [ld, lp] = s[s.length - 1];
  return `<svg class="spark" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Évolution du meilleur prix : de ${eur(s[0][1])} le ${dateFr(s[0][0])} à ${eur(lp)} le ${dateFr(ld)}"><line x1="8" x2="${W - 8}" y1="${Y(mn).toFixed(1)}" y2="${Y(mn).toFixed(1)}" class="spark__min"/><polyline points="${pts}" class="spark__l"/>${s.map(([d, p]) => `<circle cx="${X(d).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="2.5" class="spark__p"/>`).join('')}<circle cx="${X(ld).toFixed(1)}" cy="${Y(lp).toFixed(1)}" r="5" class="spark__last"/></svg>`;
}
function priceHistory(r) {
  if (!best(r)) return '';
  const s = hseries(r);
  const follow = `<button class="btn btn--small btn--line" data-follow="${r.slug}" aria-pressed="false">Suivre le prix</button>`;
  if (s.length < 2) return `<div class="ph-box"><div class="ph-box__head"><h2 class="label">Historique du prix</h2>${follow}</div><p class="small">On relève ce prix chaque semaine depuis le ${dateFr((s[0] || [D.checked])[0])}. La courbe apparaît dès le deuxième relevé, et on te signale quand la raquette est au plus bas depuis 30 jours.</p><p class="small" data-follow-msg="${r.slug}"></p></div>`;
  const ps = s.map((x) => x[1]), mn = Math.min(...ps), mx = Math.max(...ps), lp = ps[ps.length - 1], minD = s.filter((x) => x[1] === mn).pop()[0];
  const tag = low30(r) ? '<span class="lowtag">Au plus bas depuis 30 jours</span>' : lp === mn && mn < mx ? '<span class="lowtag">Prix le plus bas relevé</span>' : '';
  return `<div class="ph-box"><div class="ph-box__head"><h2 class="label">Historique du prix</h2>${follow}</div>${tag}${spark(s)}<p class="small">Meilleur prix relevé chaque semaine depuis le ${dateFr(s[0][0])} (${s.length} relevés). Plus bas : ${eur(mn)} le ${dateFr(minD)}. Plus haut : ${eur(mx)}.${lp > mn ? ` Aujourd'hui, ${eur(lp - mn)} au-dessus du plus bas.` : ''}</p><p class="small" data-follow-msg="${r.slug}"></p></div>`;
}

/* ---------- routes ---------- */
// r = { p: page, s?: slug, x?: extra }
const STATIC_PATH = {
  home: '/', catalogue: '/raquettes-padel/', marques: '/marques/', guides: '/guides/', quiz: '/quiz/', comparer: '/comparer/',
  'bons-plans': '/bons-plans/', tennis: '/tennis/', methode: '/comment-fonctionne-coup-juste/', 'mentions-legales': '/mentions-legales/', confidentialite: '/confidentialite/',
};
const HASH = { home: 'accueil', catalogue: 'raquettes', marques: 'marques', guides: 'guides', quiz: 'quiz', comparer: 'comparer', 'bons-plans': 'bons-plans', tennis: 'tennis', methode: 'methode', 'mentions-legales': 'mentions-legales', confidentialite: 'confidentialite' };
function href(p, s) {
  if (CJ.mode === 'static') return CJ.base + hrefS(p, s);
  return hrefH(p, s);
}
function hrefS(p, s) {
  {
    if (p === 'raquette') return '/raquette-padel/' + s + '/';
    if (p === 'marque') return '/marques/' + s + '/';
    if (p === 'guide') return '/guides/' + s + '/';
    if (p === 'profil') return '/quiz/?p=' + s;
    if (p === 'comparer' && s) return '/comparer/?r=' + s.join(',');
    return STATIC_PATH[p];
  }
}
function hrefH(p, s) {
  if (p === 'raquette') return '#raquette-' + s;
  if (p === 'marque') return '#marque-' + s;
  if (p === 'guide') return '#guide-' + s;
  if (p === 'profil') return '#profil-' + s;
  if (p === 'comparer' && s) return '#comparer-' + s.join('--');
  return '#' + HASH[p];
}
CJ.href = href;
CJ.parseHash = function (h) {
  h = (h || '').replace(/^#/, '');
  if (!h || h === 'accueil') return { p: 'home' };
  for (const [k, v] of Object.entries(HASH)) if (h === v) return { p: k };
  let m;
  if ((m = h.match(/^raquette-(.+)$/))) return { p: 'raquette', s: m[1] };
  if ((m = h.match(/^marque-(.+)$/))) return { p: 'marque', s: m[1] };
  if ((m = h.match(/^guide-(.+)$/))) return { p: 'guide', s: m[1] };
  if ((m = h.match(/^profil-(\d+)$/))) return { p: 'profil', s: m[1] };
  if ((m = h.match(/^comparer-(.+)$/))) return { p: 'comparer', s: m[1].split('--') };
  return { p: 'home' };
};
const bySlug = Object.fromEntries(RK.map((r) => [r.slug, r]));
CJ.bySlug = bySlug;

/* ---------- illustrations ---------- */
const BCOL = { Bullpadel: ['#E5352B', '#1B1B1B'], Nox: ['#111111', '#C9A227'], Adidas: ['#1D1D1D', '#E9E9E9'], Head: ['#1D3F8F', '#E8E8E8'], Babolat: ['#0A66C2', '#FFD400'], Siux: ['#6D28D9', '#F43F5E'], Starvie: ['#0F766E', '#F5F5F4'], Wilson: ['#C8102E', '#F2F2F2'], Tecnifibre: ['#0B1F3A', '#E11D48'], Kuikma: ['#0082C3', '#7AFFA6'], Hirostar: ['#F97316', '#1C1917'] };
const HEADS = {
  ronde: 'M100 14 C152 14 180 52 180 108 C180 166 150 214 118 232 L82 232 C50 214 20 166 20 108 C20 52 48 14 100 14 Z',
  goutte: 'M100 10 C150 10 182 46 182 98 C182 160 152 210 118 234 L82 234 C48 210 18 160 18 98 C18 46 50 10 100 10 Z',
  diamant: 'M100 8 C134 8 170 22 182 56 C190 80 186 120 168 160 C154 192 136 216 118 236 L82 236 C64 216 46 192 32 160 C14 120 10 80 18 56 C30 22 66 8 100 8 Z',
  hybride: 'M100 10 C142 10 178 34 184 76 C188 112 172 160 150 194 C138 212 126 226 118 234 L82 234 C74 226 62 212 50 194 C28 160 12 112 16 76 C22 34 58 10 100 10 Z',
};
let uid = 0;
CJ.photos = CJ.photos || [];
CJ.imgBase = CJ.imgBase || (CJ.mode === 'static' ? CJ.base + '/img/' : 'img/');
const hasPhoto = (r) => CJ.photos.includes(r.slug);
const photoBy = (r) => r.brand === 'Kuikma' ? 'Decathlon' : (['bullpadel-xplo-2025', 'adidas-cross-it-ctrl-2026'].includes(r.slug) || /padelmarket/.test((r.src || [])[0] || '')) ? 'Padel Market' : /padelproshop/.test((r.src || [])[0] || '') ? 'PadelPROShop' : /padelreference/.test((r.src || [])[0] || '') ? 'Padel Reference' : /padelnuestro/.test((r.src || [])[0] || '') ? 'Padel Nuestro' : 'Esprit Padel Shop';
const shopList = () => { const l = D.shops || []; return l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : l.join(''); };
function visual(r, size) {
  if (hasPhoto(r) && CJ.pk) return `<img class="ph" data-pk="${r.slug}" src="${(CJ.pkData && CJ.pkData[r.slug]) || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='}" alt="${esc(r.name)}" width="${Math.round(size * 0.55)}" height="${size}" decoding="async">`;
  if (hasPhoto(r)) return `<img class="ph" src="${CJ.imgBase + r.slug + '.webp'}" alt="${esc(r.name)}" width="${Math.round(size * 0.55)}" height="${size}" loading="lazy" decoding="async">`;
  return racketSVG(r, size);
}
CJ.visual = visual;
function racketSVG(r, size) {
  const [c1, c2] = BCOL[r.brand] || ['#333', '#ddd'];
  const id = 'g' + (uid++);
  const holes = [];
  const rows = r.shape === 'diamant' ? [[60, 4], [82, 5], [104, 6], [126, 6], [148, 5], [170, 4]] : r.shape === 'ronde' ? [[70, 5], [94, 6], [118, 6], [142, 6], [166, 5], [188, 3]] : [[56, 4], [80, 5], [104, 6], [128, 6], [152, 5], [176, 4]];
  for (const [y, n] of rows) for (let i = 0; i < n; i++) holes.push(`<circle cx="${100 + (i - (n - 1) / 2) * 19}" cy="${y}" r="4.2"/>`);
  return `<svg class="rk" viewBox="0 0 200 400" width="${size || 200}" role="img" aria-label="Illustration d'une raquette de forme ${esc(LABEL.shape[r.shape].toLowerCase())}">
<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${shade(c1)}"/></linearGradient></defs>
<path d="M82 230 L74 286 L126 286 L118 230 Z" fill="${shade(c1)}"/>
<path d="${HEADS[r.shape]}" fill="url(#${id})" stroke="${c2}" stroke-width="7"/>
<path d="${HEADS[r.shape]}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="2" transform="translate(100 120) scale(.9) translate(-100 -120)"/>
<path d="M46 196 L100 176 L154 196" stroke="${c2}" stroke-width="7" fill="none" stroke-linejoin="round" opacity=".9"/>
<g fill="#000" fill-opacity=".35">${holes.join('')}</g>
<rect x="84" y="284" width="32" height="104" rx="10" fill="#151515"/>
<g stroke="#fff" stroke-opacity=".12" stroke-width="2">${[300, 316, 332, 348, 364].map((y) => `<line x1="86" y1="${y}" x2="114" y2="${y + 8}"/>`).join('')}</g>
</svg>`;
}
function shade(hex) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.round(v * 0.72)); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); }
CJ.racketSVG = racketSVG;

/* ---------- fragments ---------- */
const bars = (r, compact) => `<div class="bars${compact ? ' bars--s' : ''}">${SC.map(([k, l]) => { const v = scores(r)[k]; return `<div class="bar"><span>${l}</span><i><b style="width:${v * 10}%"></b></i><em>${fmt1(v)}</em></div>`; }).join('')}</div>`;
const chips = (r) => `<ul class="chips"><li>${LABEL.shape[r.shape]}</li>${r.weight ? `<li>${r.weight[0]}–${r.weight[1]} g</li>` : ''}<li>${LABEL.style[r.style]}</li><li>${r.level.map((l) => LABEL.level[l]).join(' à ')}</li></ul>`;
function priceLine(r) {
  const b = best(r);
  if (b) { const n = new Set(r.offers.map((o) => o.shop)).size; return `<p class="price"><strong>${eur(b.price)}</strong>${discount(r) ? `<span class="off">−${discount(r)} %</span>` : ''}<small>${r.msrp && discount(r) ? `au lieu de ${eur(r.msrp)} · ` : ''}${n > 1 ? n + ' boutiques' : esc(b.shop)}</small></p>`; }
  if (r.msrp) return `<p class="price"><strong>${eur(r.msrp)}</strong><small>prix public conseillé</small></p>`;
  return `<p class="price price--none"><small>Prix pas encore relevé</small></p>`;
}
const strong = (r) => { const sc = scores(r); return SC.reduce((a, k) => (sc[k[0]] > sc[a[0]] ? k : a), SC[0]).concat([]).map((x, i) => (i === 0 ? sc[x] : x)); };
const note = (r) => { const [v, l] = strong(r); return `<span class="note" role="img" aria-label="Point fort : ${l.toLowerCase()}, ${fmt1(v)} sur 10"><small>${l}</small>${fmt1(v)}</span>`; };
CJ.note = note;
function card(r) {
  return `<article class="card" data-slug="${r.slug}">
<a class="card__vis${hasPhoto(r) ? '' : ' card__vis--ill'}" href="${href('raquette', r.slug)}" tabindex="-1" aria-hidden="true"><span class="pill">${LABEL.shape[r.shape]}</span>${visual(r, 190)}</a>${note(r)}
<div class="card__body">
<p class="eyebrow">${esc(r.brand)}${r.year ? ' · ' + r.year : ''}</p>
<h3><a href="${href('raquette', r.slug)}">${esc(r.model)}</a></h3>
<p class="card__meta">${[r.weight ? `${r.weight[0]}–${r.weight[1]} g` : null, LABEL.style[r.style], r.level.map((l) => LABEL.level[l]).join(' à ')].filter(Boolean).join(' · ')}</p>
${bars(r, true)}
${low30(r) ? '<span class="lowtag lowtag--card">Au plus bas (30 j)</span>' : ''}<div class="card__foot">${priceLine(r)}<button class="cmp" data-cmp="${r.slug}" aria-pressed="false">Comparer</button></div></div></article>`;
}
CJ.card = card;
const grid = (list) => `<div class="grid">${list.map(card).join('')}</div>`;
const notice = `<p class="notice">Coup Juste peut toucher une commission si vous achetez via ces liens, sans surcoût pour vous. Elle ne change pas le classement. <a href="${'{M}'}">Comment fonctionne Coup Juste</a></p>`;
const commission = () => notice.replace('{M}', href('methode'));

/* ---------- pages ---------- */

/* notes Esprit Padel Shop (6 critères sur 100), radar SVG */
const EAX = ['Puissance', 'Confort', 'Spin', 'Contrôle', 'Tolérance', 'Maniabilité'];
function radar(v, size = 260) {
  const c = size / 2, R = c - 46, pt = (i, k) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [c + Math.cos(a) * R * k, c + Math.sin(a) * R * k]; };
  const poly = (k) => EAX.map((_, i) => pt(i, k).map((n) => n.toFixed(1)).join(',')).join(' ');
  const grid = [0.25, 0.5, 0.75, 1].map((k) => `<polygon points="${poly(k)}" class="rd__g"/>`).join('') + EAX.map((_, i) => { const [x, y] = pt(i, 1); return `<line x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="rd__g"/>`; }).join('');
  const shape = `<polygon points="${v.map((n, i) => pt(i, Math.max(0, Math.min(100, n)) / 100).map((m) => m.toFixed(1)).join(',')).join(' ')}" class="rd__v"/>`;
  const lab = EAX.map((l, i) => { const [x, y] = pt(i, 1.2); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" class="rd__t">${l} <tspan class="rd__n">${v[i]}</tspan></text>`; }).join('');
  return `<svg class="rd" viewBox="0 0 ${size} ${size}" role="img" aria-label="${EAX.map((l, i) => l + ' ' + v[i] + ' sur 100').join(', ')}">${grid}${shape}${lab}</svg>`;
}
function espritBlock(r) {
  const e = r.esprit; if (!e) return '';
  return `<details class="esp"><summary>Voir aussi l'avis d'Esprit Padel Shop <small>notes sur 100, dont le spin et la tolérance</small></summary>${radar(e.s)}<ul class="esp__l">${EAX.map((l, i) => `<li><span>${l}</span><i><b style="width:${e.s[i]}%"></b></i><em>${e.s[i]}</em></li>`).join('')}</ul><p class="small">Notes sur 100 attribuées par <a href="${esc(e.u)}" rel="nofollow noopener" target="_blank">Esprit Padel Shop</a>, reprises telles quelles le ${dateFr(D.checked)}. Elles complètent la note Coup Juste sans la remplacer.</p></details>`;
}

const P = {};

P.home = () => {
  const deals = RK.filter(discount).sort((a, b) => discount(b) - discount(a)).slice(0, 4);
  const shapes = ['ronde', 'goutte', 'diamant', 'hybride'];
  const fan = ['head-extreme-pro-2026', 'bullpadel-hack-04-2026', 'siux-electra-st5-stupa-pro-2026'].map((x) => bySlug[x]).filter(Boolean);
  return { title: 'Coup Juste · Le guide indépendant des raquettes de padel', desc: `Comparez ${RK.length} raquettes de padel de ${BRANDS.length} marques : caractéristiques, notes, prix en boutique et quiz pour trouver la vôtre en 2 minutes.`,
  html: `<section class="hero"><div class="lines" aria-hidden="true"></div><div class="wrap hero__in">
<div class="hero__txt"><p class="eyebrow eyebrow--acid">Guide indépendant · ${RK.length} raquettes de padel</p><h1 class="display">Trouve ta <em>raquette.</em></h1>
<p class="lead">${RK.length} raquettes de ${BRANDS.length} marques, notées sur la puissance, le contrôle, le confort et la maniabilité, avec les prix relevés en boutique. Gratuit et indépendant.</p>
<div class="cta"><a class="btn btn--acid" href="${href('quiz')}">Lancer le quiz <span aria-hidden="true">→</span></a><a class="btn btn--outline-l" href="${href('catalogue')}">Voir les raquettes</a></div>
<form class="search" role="search" data-search><label for="q" class="sr">Chercher une raquette</label><input id="q" name="q" type="search" placeholder="Vertex, AT10, Metalbone…" autocomplete="off"><button class="btn btn--small btn--light">Chercher</button></form></div>
<div class="hero__art" aria-hidden="true">${fan.map((r, i) => `<a class="fan fan--${i}" href="${href('raquette', r.slug)}" tabindex="-1"><img class="ph" src="${CJ.imgBase}hero/${r.slug}.webp" alt="" width="240" height="420" decoding="async" fetchpriority="high"></a>`).join('')}</div>
</div><p class="wrap hero__stats"><span><b>${RK.length}</b> raquettes</span><span><b>${BRANDS.length}</b> marques</span><span><b>${(D.shops || []).length}</b> boutiques comparées</span></p></section>
<section class="wrap sec"><h2>Par forme de raquette</h2><p class="sub">La forme décide d'abord du jeu : la ronde pour le contrôle, la diamant pour la puissance, la goutte d'eau entre les deux.</p>
<div class="shapes">${shapes.map((s) => { const n = RK.filter((r) => r.shape === s).length; const ex = RK.filter((r) => r.shape === s)[s === 'ronde' ? 2 : s === 'goutte' ? 1 : s === 'hybride' ? 3 : 4]; const exp = RK.filter((r) => r.shape === s && hasPhoto(r)); const e2 = exp[s === 'diamant' ? 3 : 0] || ex; return `<a class="shape" href="${href('catalogue')}" data-preset="shape:${s}"><span class="shape__vis">${visual(e2, 120)}</span><span><strong>${LABEL.shape[s]}</strong><small>${n} raquettes</small></span></a>`; }).join('')}</div></section>
<section class="band"><div class="wrap sec"><div class="sec__head"><div><p class="eyebrow eyebrow--terre">Bons plans</p><h2>Les plus grosses baisses</h2></div><a class="more" href="${href('bons-plans')}">Tous les bons plans <span aria-hidden="true">→</span></a></div>${grid(deals)}${commission()}</div></section>
<section class="wrap sec"><h2>Comment on note une raquette</h2><p class="sub">Chaque raquette reçoit quatre notes sur 10, calculées à partir de ses caractéristiques officielles, avec la même formule pour toutes les marques.</p>
<div class="how">${[
  ['Puissance', 'Monte avec la forme diamant, un équilibre en tête, une gomme dure et du poids.'],
  ['Contrôle', 'Monte avec la forme ronde, un équilibre bas et une gomme ferme qui garde la balle sous contrôle.'],
  ['Confort', 'Monte avec une gomme souple, la fibre de verre et un équilibre bas : moins de vibrations dans le bras.'],
  ['Maniabilité', 'Monte quand la raquette est légère et équilibrée vers le manche : plus rapide au filet.'],
].map(([t, d], i) => `<div><span class="how__n">0${i + 1}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
<p><a href="${href('methode')}">La formule complète et nos sources</a></p></section>
<section class="band band--dark"><div class="lines" aria-hidden="true"></div><div class="wrap sec quizband"><div><p class="eyebrow eyebrow--acid">Quiz · 2 minutes</p><h2>Tu ne sais pas par où commencer ?</h2><p>7 questions sur ton niveau, ton côté de piste, tes coups et ton budget. Tu obtiens ton profil de joueur et les 3 raquettes de la base qui te vont le mieux, avec leur prix.</p></div><a class="btn btn--acid" href="${href('quiz')}">Faire le quiz <span aria-hidden="true">→</span></a></div></section>
<section class="wrap sec"><h2>Guides pour bien choisir</h2><div class="glist">${GUIDES.filter((g) => !g.duel).slice(0, 6).map(gcard).join('')}</div></section>
<section class="wrap sec"><h2>Les marques</h2><ul class="brands">${BRANDS.map((b) => `<li><a href="${href('marque', bslug(b))}">${esc(b)} <small>${RK.filter((r) => r.brand === b).length}</small></a></li>`).join('')}</ul></section>` };
};

P.catalogue = () => ({ title: `Toutes les raquettes de padel (${RK.length}) · Coup Juste`, desc: `Catalogue de ${RK.length} raquettes de padel filtrables par marque, forme, niveau, style, dureté, poids et prix. Notes Coup Juste et prix en boutique.`,
  html: `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Raquettes de padel</nav>
<h1>Toutes les raquettes de padel</h1>
<div class="cat"><aside class="filters" id="filters">${filtersHTML()}</aside>
<div><div class="cat__bar"><p id="count" aria-live="polite"></p><label class="sort">Trier par <select id="sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label><button class="btn btn--small btn--line only-m" id="openf" aria-controls="filters" aria-expanded="false">Filtres</button></div>
<p class="rank" id="rankinfo"></p>
<div id="list">${grid(RK)}</div>${commission()}</div></div></div>` });

const SORTS = {
  recent: ['Nouveautés d\'abord', (a, b) => (b.year || 0) - (a.year || 0) || a.name.localeCompare(b.name)],
  note: ['Mieux notées', (a, b) => avg(b) - avg(a) || (priceOf(a) ?? 1e9) - (priceOf(b) ?? 1e9)],
  prix: ['Prix croissant', (a, b) => (priceOf(a) ?? 1e9) - (priceOf(b) ?? 1e9)],
  prixd: ['Prix décroissant', (a, b) => (priceOf(b) ?? -1) - (priceOf(a) ?? -1)],
  remise: ['Plus grosse remise', (a, b) => discount(b) - discount(a)],
  power: ['Puissance', (a, b) => scores(b).power - scores(a).power],
  control: ['Contrôle', (a, b) => scores(b).control - scores(a).control],
  comfort: ['Confort', (a, b) => scores(b).comfort - scores(a).comfort],
  handling: ['Maniabilité', (a, b) => scores(b).handling - scores(a).handling],
  poids: ['Plus légère', (a, b) => wmid(a) - wmid(b)],
};
CJ.SORTS = SORTS;
const YR = [['2027', '2027', (r) => r.year === 2027], ['2026', '2026', (r) => r.year === 2026], ['2025', '2025', (r) => r.year === 2025], ['old', '2024 et avant', (r) => !r.year || r.year <= 2024]];
const WT = [['l', 'Légère (moins de 355 g)', (r) => r.weight && wmid(r) < 357], ['m', 'Moyenne (355 à 370 g)', (r) => r.weight && wmid(r) >= 357 && wmid(r) <= 368], ['h', 'Lourde (plus de 370 g)', (r) => r.weight && wmid(r) > 368]];
function filtersHTML() {
  const grp = (key, title, opts) => `<fieldset><legend>${title}</legend>${opts.map(([v, l, n]) => `<label><input type="checkbox" name="${key}" value="${esc(v)}"> ${esc(l)} <small>${n}</small></label>`).join('')}</fieldset>`;
  const cnt = (f) => RK.filter(f).length;
  return `<div class="filters__head"><h2>Filtres</h2><button type="button" class="link" id="reset">Tout effacer</button></div>
<label class="fsearch">Recherche<input type="search" id="fq" placeholder="Modèle, joueur…" autocomplete="off"></label>
${grp('shape', 'Forme', Object.entries(LABEL.shape).map(([k, l]) => [k, l, cnt((r) => r.shape === k)]))}
${grp('level', 'Niveau', Object.entries(LABEL.level).map(([k, l]) => [k, l, cnt((r) => r.level.includes(k))]))}
${grp('style', 'Style de jeu', Object.entries(LABEL.style).map(([k, l]) => [k, l, cnt((r) => r.style === k)]))}
${grp('hardness', 'Toucher', Object.entries(LABEL.hardness).map(([k, l]) => [k, l, cnt((r) => r.hardness === k)]))}
${grp('yr', 'Année', YR.map(([k, l, f]) => [k, l, cnt(f)]))}
${grp('wt', 'Poids', WT.map(([k, l, f]) => [k, l, cnt(f)]))}
${grp('brand', 'Marque', BRANDS.map((b) => [b, b, cnt((r) => r.brand === b)]))}
<fieldset><legend>Prix maximum</legend><input type="range" id="pmax" min="80" max="400" step="10" value="400" aria-describedby="pmaxv"><output id="pmaxv">Tous les prix</output></fieldset>
<fieldset><legend>Disponibilité</legend><label><input type="checkbox" id="withprice"> Avec un prix relevé</label><label><input type="checkbox" id="light"> Légères (360 g ou moins)</label></fieldset>`;
}
CJ.filter = function (st) {
  const q = (st.q || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  return RK.filter((r) => {
    if (q) { const hay = (r.name + ' ' + (r.player || '')).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); if (!q.split(/\s+/).every((t) => hay.includes(t))) return false; }
    for (const k of ['shape', 'style', 'hardness', 'brand']) if (st[k]?.length && !st[k].includes(r[k])) return false;
    if (st.level?.length && !st.level.some((l) => r.level.includes(l))) return false;
    if (st.yr?.length && !YR.some(([k, , f]) => st.yr.includes(k) && f(r))) return false;
    if (st.wt?.length && !WT.some(([k, , f]) => st.wt.includes(k) && f(r))) return false;
    if (st.pmax < 400 && !(priceOf(r) != null && priceOf(r) <= st.pmax)) return false;
    if (st.withprice && !best(r)) return false;
    if (st.light && !(r.weight && r.weight[0] <= 355 && wmid(r) <= 360)) return false;
    return true;
  }).sort(SORTS[st.sort || 'recent'][1]);
};

P.raquette = ({ s }) => {
  const r = bySlug[s];
  if (!r) return P.notfound();
  const sc = scores(r);
  const offers = [...r.offers].sort((a, b) => a.price - b.price);
  const b = best(r);
  const sim = RK.filter((x) => x !== r).map((x) => { const t = scores(x); return [x, Math.abs(t.power - sc.power) + Math.abs(t.control - sc.control) + Math.abs(t.comfort - sc.comfort) + Math.abs(t.handling - sc.handling) + (x.shape === r.shape ? 0 : 1.5) + (x.brand === r.brand ? 0.3 : 0)]; }).sort((a, c) => a[1] - c[1]).slice(0, 4).map((x) => x[0]);
  const q = encodeURIComponent(r.brand + ' ' + r.model);
  const forWho = [];
  forWho.push(`Niveau ${r.level.map((l) => LABEL.level[l].toLowerCase()).join(' à ')}.`);
  if (r.style === 'puissance') forWho.push('Joueur offensif, souvent à gauche, qui aime finir les points au smash.');
  if (r.style === 'controle') forWho.push('Joueur qui construit le point, défend bien et place la balle, souvent à droite.');
  if (r.style === 'polyvalent') forWho.push('Joueur complet qui alterne défense et attaque, à droite comme à gauche.');
  if (sc.comfort >= 7) forWho.push('Bon choix si tu as le bras ou le coude sensible.');
  if (sc.comfort <= 4.5) forWho.push("À éviter si tu as déjà eu mal au coude : c'est une raquette rigide.");
  if (sc.handling >= 7) forWho.push('Très maniable : idéale pour les échanges rapides au filet.');
  const sp = r.spec || null;
  const sv = (f, alt) => { if (!sp) return alt; const v = sp.raw[f] || (sp.extra[f] && sp.extra[f][0]); if (!v) return '<span class="muted">Non indiqué par la boutique</span>'; return esc(v) + (!sp.raw[f] && sp.extra[f] ? ` <small>(fiche ${esc(sp.extra[f][1])})</small>` : ''); };
  const rows = [
    ['Marque', esc(r.brand)], ['Modèle', esc(r.model)], ['Année', r.year || 'Non communiquée'], ['Forme', sv('forme', LABEL.shape[r.shape])],
    ['Poids', sv('poids', r.weight ? `${r.weight[0]} à ${r.weight[1]} g` : 'Non communiqué')], ['Équilibre', sv('equilibre', LABEL.balance[r.balance])], ['Toucher (mousse)', sv('toucher', LABEL.hardness[r.hardness])],
    ['Gomme (noyau)', sv('noyau', esc(r.core || 'Non communiquée'))], ['Faces', sv('faces', esc(r.face || 'Non communiquée'))], ['Surface', sv('surface', '—')],
    ['Niveau', sv('niveau', r.level.map((l) => LABEL.level[l]).join(', '))], ['Type de jeu', sv('type', LABEL.style[r.style])], ['Joueur associé', esc(r.player || '—')], ['Prix public conseillé', r.msrp ? eur(r.msrp) : 'Non communiqué'],
  ];
  if (r.adjustable) rows.splice(5, 0, ['Poids ajustable', 'Oui']);
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: r.name, brand: { '@type': 'Brand', name: r.brand }, description: r.note, category: 'Raquette de padel',
    additionalProperty: [{ '@type': 'PropertyValue', name: 'Forme', value: LABEL.shape[r.shape] }].concat(r.weight ? [{ '@type': 'PropertyValue', name: 'Poids', value: `${r.weight[0]}-${r.weight[1]} g` }] : []) };
  if (offers.length) ld.offers = { '@type': 'AggregateOffer', priceCurrency: 'EUR', lowPrice: offers[0].price, highPrice: offers[offers.length - 1].price, offerCount: offers.length };
  return { title: `${r.name} : avis, caractéristiques et meilleur prix · Coup Juste`, desc: `${r.name} : raquette de padel ${LABEL.shape[r.shape].toLowerCase()}${r.weight ? ', ' + r.weight[0] + '-' + r.weight[1] + ' g' : ''}, ${LABEL.style[r.style].toLowerCase()}. Notes Coup Juste, caractéristiques complètes${b ? ' et meilleur prix relevé : ' + eur(b.price) : ''}.`, ld,
  html: `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › <a href="${href('catalogue')}">Raquettes de padel</a> › <a href="${href('marque', bslug(r.brand))}">${esc(r.brand)}</a> › ${esc(r.model)}</nav>
<div class="pdp"><div class="pdp__img${hasPhoto(r) ? ' pdp__img--ph' : ''}"><span class="pill">${LABEL.shape[r.shape]}</span>${visual(r, 420)}${note(r)}<p class="pdp__ill">${hasPhoto(r) ? `Photo : ${photoBy(r)} (version de test).` : 'Illustration de la forme : pas encore de photo pour ce modèle.'}</p></div>
<div class="pdp__main"><p class="eyebrow">${esc(r.brand)}${r.player ? ' · ' + esc(r.player) : ''}</p><h1>${esc(r.name)}</h1>${chips(r)}<div class="verdict">${CJ_BRAND_SYM()}<p><strong>Le verdict Coup Juste.</strong> ${esc(r.note)}</p></div>
<div class="buy">${priceLine(r)}${b ? `<a class="btn btn--acid" href="${esc(b.url)}" rel="sponsored nofollow noopener" target="_blank">Voir l'offre chez ${esc(b.shop)}</a>` : `<a class="btn btn--line" href="https://www.google.com/search?tbm=shop&q=${q}" rel="nofollow noopener" target="_blank">Chercher un prix</a>`}<button class="cmp btn btn--line" data-cmp="${r.slug}" aria-pressed="false">Ajouter au comparateur</button></div>
${b ? `<p class="small">Prix relevé le ${dateFr(b.checked)}${b.stock === false ? ', en rupture de stock ce jour-là' : ''}. ${commission().replace(/<\/?p[^>]*>/g, '')}</p>` : ''}${priceHistory(r)}
<h2 class="label">Note Coup Juste</h2>${bars(r)}<p class="small">Notes Coup Juste calculées à partir de la fiche technique (forme, poids, équilibre, toucher) : les boutiques ne donnent pas ces notes, et ce n'est pas un test sur piste. <a href="${href('methode')}">Voir la formule</a></p>${espritBlock(r)}</div></div>
<div class="cols"><section><h2>Pour qui ?</h2><ul class="ticks">${forWho.map((t) => `<li>${t}</li>`).join('')}</ul>
<h2>Caractéristiques</h2>${sp ? `<p class="small">Fiche technique telle qu'affichée par ${esc(sp.shop)} le ${dateFr(D.checked)}, sans retouche.</p>` : ''}<table class="specs"><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></section>
<section><h2>Où l'acheter</h2>${offers.length ? `<p class="rank">Triées du moins cher au plus cher. ${offers.length} offre${offers.length > 1 ? 's' : ''} relevée${offers.length > 1 ? 's' : ''} dans ${new Set(offers.map((o) => o.shop)).size} boutique${new Set(offers.map((o) => o.shop)).size > 1 ? 's' : ''}.</p><table class="offers"><thead><tr><th>Boutique</th><th>Prix</th><th></th></tr></thead><tbody>${offers.map((o) => `<tr><td>${esc(o.shop)}${o.variant ? `<small>Coloris ${esc(o.variant)}</small>` : ''}</td><td><strong>${eur(o.price)}</strong>${o.stock === false ? '<small>Rupture</small>' : ''}</td><td><a class="btn btn--small" href="${esc(o.url)}" rel="sponsored nofollow noopener" target="_blank">Voir</a></td></tr>`).join('')}</tbody></table>` : `<p>Pas encore de prix relevé pour cette raquette.</p>`}
<p class="small">Chercher aussi chez : <a href="https://www.padelreference.com/fr/raquettes-de-padel" rel="nofollow noopener" target="_blank">Padel Reference</a> · <a href="https://www.decathlon.fr/search?Ntt=${q}" rel="nofollow noopener" target="_blank">Decathlon</a> · <a href="https://www.amazon.fr/s?k=${q}+padel" rel="nofollow noopener" target="_blank">Amazon</a></p>
<h2>Sources</h2><ul class="src">${r.src.filter((u, i, a) => a.findIndex((x) => new URL(x).hostname === new URL(u).hostname) === i).map((u) => `<li><a href="${esc(u)}" rel="nofollow noopener" target="_blank">${esc(new URL(u).hostname.replace('www.', ''))}</a></li>`).join('')}</ul><p class="small">Caractéristiques vérifiées le ${dateFr(D.checked)}. Une erreur ? Elle sera corrigée sous 48 h.</p></section></div>
<section class="sec"><h2>Raquettes similaires</h2>${grid(sim)}</section></div>` };
};

P.comparer = ({ s }) => {
  const list = (s || []).map((x) => bySlug[x]).filter(Boolean).slice(0, 4);
  const opts = RK.slice().sort((a, b) => a.name.localeCompare(b.name)).map((r) => `<option value="${r.slug}">${esc(r.name)}</option>`).join('');
  const head = `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Comparateur</nav><h1>Comparer des raquettes de padel</h1>`;
  const picker = `<form class="pick" data-pick><label for="add">Ajouter une raquette (4 au maximum)</label><div><select id="add"><option value="">Choisir…</option>${opts}</select><button class="btn btn--small">Ajouter</button></div></form>`;
  if (!list.length) return { title: 'Comparateur de raquettes de padel · Coup Juste', desc: 'Comparez jusqu\'à 4 raquettes de padel côte à côte : notes, caractéristiques et prix.', html: `${head}<p class="lead">Choisis 2 à 4 raquettes, ou clique sur « Comparer » depuis le catalogue.</p>${picker}<h2>Idées de duels</h2><div class="glist">${GUIDES.filter((g) => g.duel).map(gcard).join('')}</div></div>` };
  const bestOf = (k) => Math.max(...list.map((r) => scores(r)[k]));
  const lowP = Math.min(...list.map((r) => priceOf(r) ?? 1e9));
  const row = (label, f) => `<tr><th scope="row">${label}</th>${list.map((r) => `<td>${f(r)}</td>`).join('')}</tr>`;
  return { title: 'Comparaison : ' + list.map((r) => r.brand + ' ' + r.model).join(' vs ') + ' · Coup Juste', desc: 'Comparaison côte à côte : ' + list.map((r) => r.name).join(', ') + '.',
  html: `${head}${picker}<div class="scroll"><table class="cmpt" style="--n:${list.length}"><thead><tr><th></th>${list.map((r) => `<th scope="col"><a href="${href('raquette', r.slug)}">${visual(r, 110)}<span>${esc(r.brand)}</span><strong>${esc(r.model)}${r.year ? ' ' + r.year : ''}</strong></a><button class="link" data-rm="${r.slug}">Retirer</button></th>`).join('')}</tr></thead><tbody>
${row('Meilleur prix', (r) => { const p = priceOf(r); return p == null ? '—' : `<span class="${p === lowP && list.length > 1 ? 'win' : ''}">${eur(p)}</span>${best(r) ? '' : '<small>prix conseillé</small>'}`; })}
${SC.map(([k, l]) => row(l, (r) => `<div class="mbar ${scores(r)[k] === bestOf(k) && list.length > 1 ? 'win' : ''}"><i><b style="width:${scores(r)[k] * 10}%"></b></i><em>${fmt1(scores(r)[k])}</em></div>`)).join('')}
${list.some((r) => r.esprit) ? `<tr class="sub"><th scope="rowgroup" colspan="${list.length + 1}">Avis Esprit Padel Shop, notes sur 100</th></tr>` + EAX.map((l, i) => { const mx = Math.max(...list.map((r) => (r.esprit ? r.esprit.s[i] : -1))); return row(l, (r) => (r.esprit ? `<div class="mbar ${r.esprit.s[i] === mx && list.length > 1 ? 'win' : ''}"><i><b style="width:${r.esprit.s[i]}%"></b></i><em>${r.esprit.s[i]}</em></div>` : '<span class="muted">—</span>')); }).join('') : ''}
${row('Forme', (r) => LABEL.shape[r.shape])}${row('Poids', (r) => (r.weight ? `${r.weight[0]}–${r.weight[1]} g` : '—'))}${row('Équilibre', (r) => LABEL.balance[r.balance])}${row('Toucher', (r) => LABEL.hardness[r.hardness])}${row('Surface', (r) => esc(r.face || '—'))}${row('Gomme', (r) => esc(r.core || '—'))}${row('Niveau', (r) => r.level.map((l) => LABEL.level[l]).join(', '))}${row('Style', (r) => LABEL.style[r.style])}${row('Joueur', (r) => esc(r.player || '—'))}
${row('', (r) => (best(r) ? `<a class="btn btn--small" href="${esc(best(r).url)}" rel="sponsored nofollow noopener" target="_blank">Voir l'offre</a>` : `<a class="btn btn--small btn--line" href="${href('raquette', r.slug)}">Voir la fiche</a>`))}
</tbody></table></div><p class="small">En vert : la meilleure valeur de la sélection.</p>${commission()}</div>` };
};

/* ---------- quiz ---------- */
const PROFILES = {
  puncheur: { name: 'Le Puncheur', tag: '« Un smash, un point. »', desc: "Tu cherches à finir vite, au smash ou à la volée. Il te faut une raquette qui sort la balle de la piste quand tu frappes fort : forme diamant ou hybride, équilibre plutôt en tête.", w: { power: 0.5, control: 0.15, comfort: 0.1, handling: 0.25 }, shapes: ['diamant', 'hybride'] },
  sniper: { name: 'Le Sniper', tag: '« Chaque balle a une adresse. »', desc: "Tu construis le point, tu défends derrière la vitre et tu places la balle au centimètre. Une raquette ronde ou goutte d'eau, équilibrée vers le manche, te donnera la précision qu'il te faut.", w: { power: 0.1, control: 0.5, comfort: 0.15, handling: 0.25 }, shapes: ['ronde', 'goutte'] },
  magicien: { name: 'Le Magicien', tag: '« Personne ne voit venir ton prochain coup. »', desc: 'Bandejas, víboras, amorties, chiquitas : tu joues avec les effets. Il te faut une raquette maniable avec une surface qui accroche la balle, ni trop dure ni trop molle.', w: { power: 0.2, control: 0.3, comfort: 0.15, handling: 0.35 }, shapes: ['goutte', 'hybride'] },
  polyvalent: { name: 'Le Polyvalent', tag: '« Partout chez toi sur la piste. »', desc: "Défense, transition, attaque : tu t'adaptes. Une goutte d'eau équilibrée, tolérante, qui ne te lâche dans aucune situation.", w: { power: 0.25, control: 0.3, comfort: 0.2, handling: 0.25 }, shapes: ['goutte', 'hybride', 'ronde'] },
};
CJ.PROFILES = PROFILES;
const Q = [
  { t: 'Tu joues au padel depuis combien de temps ?', a: [['Je débute', { polyvalent: 2 }, { level: 'debutant' }], ['Je joue régulièrement', { polyvalent: 1 }, { level: 'intermediaire' }], ['Je joue des tournois', { puncheur: 1, sniper: 1 }, { level: 'avance' }], ['Je joue à haut niveau', { puncheur: 1, sniper: 1 }, { level: 'expert' }]] },
  { t: 'Sur la piste, tu joues plutôt…', a: [['À gauche', { puncheur: 2 }], ['À droite', { sniper: 2 }], ['Des deux côtés', { polyvalent: 1, magicien: 1 }]] },
  { t: 'Ton coup préféré ?', a: [['Le smash', { puncheur: 2 }], ['La bandeja ou la víbora', { magicien: 2 }], ['Le lob et la défense', { sniper: 2 }], ['La volée', { polyvalent: 1, magicien: 1 }]] },
  { t: "Quand l'échange dure…", a: [["J'accélère pour finir", { puncheur: 2 }], ["Je remets tout et j'attends la faute", { sniper: 2 }], ['Je varie les hauteurs et les effets', { magicien: 2 }]] },
  { t: 'As-tu déjà eu mal au coude ou à l\'épaule ?', a: [['Oui', {}, { pain: true }], ['Non', {}, {}]] },
  { t: 'Tu préfères une raquette…', a: [['Légère et rapide', { magicien: 1 }, { wt: 'leger' }], ['Dans la moyenne', {}, { wt: 'moyen' }], ['Lourde et stable', { puncheur: 1 }, { wt: 'lourd' }]] },
  { t: 'Ton budget ?', a: [['Moins de 100 €', {}, { budget: 100 }], ['100 à 200 €', {}, { budget: 200 }], ['200 à 300 €', {}, { budget: 300 }], ['Peu importe', {}, {}]] },
];
CJ.Q = Q;
CJ.quizResult = function (code) {
  const ans = String(code).split('').map(Number);
  if (ans.length !== Q.length || ans.some((a, i) => !(a >= 0 && a < Q[i].a.length))) return null;
  const pts = { puncheur: 0, sniper: 0, magicien: 0, polyvalent: 0 }; const pref = {};
  ans.forEach((a, i) => { const [, p, s] = Q[i].a[a]; for (const k in p) pts[k] += p[k]; Object.assign(pref, s || {}); });
  const max = Math.max(...Object.values(pts));
  const win = ['polyvalent', 'puncheur', 'sniper', 'magicien'].filter((k) => pts[k] === max);
  const pid = win.length === 1 ? win[0] : 'polyvalent';
  const P0 = PROFILES[pid];
  const w = { ...P0.w }; if (pref.pain) { w.comfort += 0.25; }
  const li = LEVELS.indexOf(pref.level);
  const ranked = RK.map((r) => {
    const sc = scores(r);
    let s = (w.power * sc.power + w.control * sc.control + w.comfort * sc.comfort + w.handling * sc.handling) / (w.power + w.control + w.comfort + w.handling) / 10 * 0.6;
    const d = Math.min(...r.level.map((l) => Math.abs(LEVELS.indexOf(l) - li)));
    s += d === 0 ? 0.22 : d === 1 ? 0.1 : -0.1;
    s += P0.shapes[0] === r.shape ? 0.08 : P0.shapes.includes(r.shape) ? 0.04 : -0.04;
    if (pref.pain && r.hardness === 'dur') s -= 0.15;
    if (pref.wt === 'leger' && wmid(r) >= 368) s -= 0.08;
    if (pref.wt === 'lourd' && wmid(r) <= 360) s -= 0.08;
    const p = priceOf(r);
    if (pref.budget) { if (p == null) s -= 0.12; else if (p > pref.budget) s -= 1; }
    if (best(r)) s += 0.04;
    return [r, s];
  }).sort((a, b) => b[1] - a[1] || (priceOf(a[0]) ?? 1e9) - (priceOf(b[0]) ?? 1e9));
  const seen = new Set(); const pick = [];
  for (const x of ranked) { if (seen.has(x[0].brand)) continue; seen.add(x[0].brand); pick.push(x); if (pick.length === 3) break; }
  const top = pick.map(([r, s]) => ({ r, pct: Math.round(clamp(s / 0.8, 0, 0.98) * 100) }));
  return { pid, P: P0, pref, top, ans };
};

P.quiz = () => ({ title: 'Quiz : quelle raquette de padel est faite pour toi ? · Coup Juste', desc: '7 questions pour trouver ton profil de joueur de padel et les 3 raquettes qui te correspondent le mieux, avec leurs prix.',
  html: `<div class="wrap page quiz" id="quiz"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Quiz</nav><div id="qbox"><h1>Quelle raquette de padel est faite pour toi ?</h1><p class="lead">7 questions, 2 minutes. Tu obtiens ton profil de joueur et les 3 raquettes de notre base qui te vont le mieux.</p><button class="btn btn--acid" data-qstart>Commencer</button></div></div>` });

CJ.quizQuestion = function (i, ans) {
  const q = Q[i];
  return `<div class="qhead"><p class="qnum">Question ${i + 1} sur ${Q.length}</p><div class="qprog"><b style="width:${(i / Q.length) * 100}%"></b></div></div>
<h1 class="qtitle">${q.t}</h1><div class="answers">${q.a.map((a, k) => `<button class="answer${ans[i] === k ? ' on' : ''}" data-ans="${k}">${a[0]}</button>`).join('')}</div>
${i > 0 ? '<button class="link" data-qback>Question précédente</button>' : ''}`;
};

P.profil = ({ s }) => {
  const res = CJ.quizResult(s);
  if (!res) return P.quiz();
  const { P: pr, top, pref } = res;
  const why = (r) => { const t = []; const sc = scores(r); if (pr.shapes.includes(r.shape)) t.push(`forme ${LABEL.shape[r.shape].toLowerCase()}`); if (r.level.includes(pref.level)) t.push(`niveau ${LABEL.level[pref.level].toLowerCase()}`); if (pref.pain && sc.comfort >= 6.5) t.push('confortable pour le bras'); if (pref.budget && priceOf(r) != null && priceOf(r) <= pref.budget) t.push('dans ton budget'); return t.join(', '); };
  const share = (CJ.mode === 'static' ? CJ.site + href('profil', s) : href('profil', s));
  return { title: `Mon profil padel : ${pr.name} · Coup Juste`, desc: `${pr.name} ${pr.tag} Les 3 raquettes de padel recommandées par Coup Juste.`,
  html: `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › <a href="${href('quiz')}">Quiz</a> › Ton profil</nav>
<section class="profile"><p class="qnum">Ton profil de joueur</p><h1>${pr.name}</h1><p class="tag">${pr.tag}</p><p class="lead">${pr.desc}</p>
<p class="small">Tes critères : niveau ${LABEL.level[pref.level].toLowerCase()}${pref.pain ? ', bras sensible' : ''}${pref.wt ? ', raquette ' + { leger: 'légère', moyen: 'de poids moyen', lourd: 'lourde' }[pref.wt] : ''}${pref.budget ? ', budget ' + eur(pref.budget) + ' maximum' : ', budget libre'}.</p></section>
<h2>Tes 3 raquettes</h2><div class="picks">${top.map(({ r, pct }, i) => `<div class="pick3"><p class="match"><strong>${pct} %</strong> compatible${i === 0 ? ' · notre premier choix' : ''}</p>${card(r)}<p class="small">Pourquoi : ${why(r) || 'le meilleur équilibre des notes pour ton profil'}.</p></div>`).join('')}</div>
<div class="share"><a class="btn btn--line" href="${href('comparer', top.map((t) => t.r.slug))}">Comparer ces 3 raquettes</a><button class="btn btn--line" data-copy="${esc(share)}">Copier le lien de mon profil</button><a class="btn btn--ghost-d" href="${href('quiz')}" data-qrestart>Refaire le quiz</a></div>
${commission()}</div>` };
};

/* ---------- marques, bons plans ---------- */
P.marques = () => ({ title: 'Raquettes de padel par marque · Coup Juste', desc: `Les raquettes de padel de ${BRANDS.join(', ')}.`,
  html: `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Marques</nav><h1>Les marques de raquettes de padel</h1><div class="blist">${BRANDS.map((b) => { const l = RK.filter((r) => r.brand === b); return `<a class="bcard" href="${href('marque', bslug(b))}">${racketSVG(l[0], 50)}<span><strong>${esc(b)}</strong><small>${l.length} raquette${l.length > 1 ? 's' : ''}${l.some(best) ? ' · dès ' + eur(Math.min(...l.filter(best).map((r) => best(r).price))) : ''}</small></span></a>`; }).join('')}</div></div>` });
const BINFO = { Bullpadel: 'Marque espagnole historique du padel, avec les gammes Vertex, Hack, Neuron et XPLO.', Nox: "Marque espagnole, connue pour la gamme AT10 d'Agustín Tapia.", Adidas: 'La gamme Metalbone, portée par Ale Galán, et la gamme Cross It.', Head: 'Les gammes Extreme, Speed, Radical, Gravity et la raquette d\'Arturo Coello.', Babolat: 'Marque française, avec les gammes Viper (puissance), Counter (contrôle) et Air (maniabilité).', Siux: 'Marque argentine, avec Electra (Franco Stupaczuk) et Fenix (Leo Augsburger).', Starvie: 'Marque espagnole, avec Metheora, Tritón et la nouvelle Eternal.', Wilson: 'Les gammes Bela, de Fernando Belasteguín, Defy, Endure, Blade et Optix.', Tecnifibre: 'Marque française, avec les gammes Wall Breaker, Wall Master et Curva.', Kuikma: 'La marque de padel de Decathlon, réputée pour ses prix.', Hirostar: 'Marque espagnole, avec les raquettes Alien de Tolito Aguirre.', Oxdog: 'Les gammes Ultimate, Hyper et Pure, du modèle loisir à la raquette de compétition.', Dunlop: 'Les gammes FX, Galactica, CX et Tristorm.', Lok: 'Les gammes Maxx, Carb-On, Be et Easy, dont la raquette de Mike Yanguas.', Kombat: 'La collection Vulcano signée Manu Martin : Teide, Etna, Krakatoa, Osorno et les autres.', 'Royal Padel': 'Les gammes M27, Japan Pro, Europe et 36 Aniversario.', 'Drop Shot': 'Les gammes Explorer, Axion, Cyber et Flame.', 'Black Crown': 'Les gammes Piton, Gladius, Iconic et Special.', Joma: 'Les gammes Hyper, Valkiria, Slam et Gold.', Macron: 'Les modèles Hero, Ares, Poseidon et Tridens.', Stealth: 'Les modèles Nemesis, Nighthawk, Avenger, Radian et Spirit.', Pallap: 'Les gammes Velocity et Power.', Prince: 'Les modèles Premier et Phantom.', Xcalion: 'La gamme Unum.', 'Just Ten': 'Des raquettes à petit prix pour débuter.', 'Vibor-A': 'Les gammes Black Mamba et Yarara.', Lacoste: 'Les raquettes L-Soft et L-Maximum.', Set: 'La Platinum Wolf de Sanyo Gutiérrez.', Enebe: 'Marque espagnole, avec les gammes Response, RSX, Mustang et Phoenix.', Sane: 'Marque espagnole, avec les gammes Agressor, Assassin et Cinetik.', Softee: 'Marque espagnole aux raquettes accessibles, avec Trionic, Speed et Summit.', Varlion: 'Marque espagnole, connue pour ses raquettes Bourne et Maxima au cadre creusé.', Vairo: 'Marque espagnole, avec les gammes Black Karbon, Genetic et Grapheno.', Akkeron: 'Marque espagnole, avec la série Black (Pegasus, Diavolo, Poseidon).', Cork: 'Marque espagnole haut de gamme au noyau en liège : Classic, Premium, Supreme et Extreme.', Osaka: 'Marque néerlandaise, avec les gammes Vision, Deshi et Pro Tour.', Slazenger: 'Marque anglaise, avec la Metal Series.', Volt: 'Marque espagnole, avec les modèles 950 et 1000.', Harlem: 'Marque espagnole, avec la gamme Pro Helix.', Legend: 'Raquettes de la marque espagnole Legend.', 'K-Swiss': 'La marque américaine se met au padel.', "J'Hayber": 'Marque espagnole de sport, présente aussi en padel.' };
P.marque = ({ s }) => {
  const b = BRANDS.find((x) => bslug(x) === s); if (!b) return P.notfound();
  const l = RK.filter((r) => r.brand === b).sort(SORTS.recent[1]);
  return { title: `Raquettes de padel ${b} : modèles et prix · Coup Juste`, desc: `Les ${l.length} raquettes de padel ${b} de notre base : notes, caractéristiques et meilleurs prix.`,
  html: `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › <a href="${href('marques')}">Marques</a> › ${esc(b)}</nav><h1>Raquettes de padel ${esc(b)}</h1><p class="lead">${esc(BINFO[b] || '')} ${l.length} raquette${l.length > 1 ? 's' : ''} dans notre base.</p>${grid(l)}${commission()}</div>` };
};
P['bons-plans'] = () => {
  const l = RK.filter(discount).sort((a, b) => discount(b) - discount(a));
  return { title: 'Bons plans raquettes de padel : les plus grosses baisses · Coup Juste', desc: `${l.length} raquettes de padel vendues sous leur prix conseillé, triées par remise.`,
  html: `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Bons plans</nav><h1>Bons plans raquettes de padel</h1><p class="lead">Les raquettes vendues le plus loin sous leur prix public conseillé. Remise calculée entre le prix relevé et le prix barré de la boutique.</p><p class="rank">Tri : plus grosse remise d'abord. ${l.length} raquettes, ${(D.shops || []).length} boutiques, prix relevés le ${dateFr(D.checked)}.</p>${grid(l)}${commission()}</div>` };
};

/* ---------- guides ---------- */
const sel = (f, sort, n) => RK.filter(f).sort(sort || SORTS.recent[1]).slice(0, n || 6);
const GUIDES = [
  { id: 'comment-choisir-raquette-padel', t: 'Comment choisir sa raquette de padel', d: 'Forme, poids, équilibre, gomme, surface : les 5 critères qui comptent, expliqués simplement.',
    body: () => `<p class="lead">Pour choisir une raquette de padel, regarde dans l'ordre : la forme, le toucher de la gomme, le poids, l'équilibre, puis la surface. Le reste (couleur, joueur associé) est secondaire.</p>
<h2>1. La forme</h2><p>C'est le critère qui change le plus le jeu.</p><table class="specs"><thead><tr><th>Forme</th><th>Zone de frappe</th><th>Pour qui</th></tr></thead><tbody><tr><th>Ronde</th><td>Grande et basse, très tolérante</td><td>Débutants, défenseurs, joueurs de droite</td></tr><tr><th>Goutte d'eau</th><td>Au centre, compromis</td><td>La plupart des joueurs, intermédiaires et polyvalents</td></tr><tr><th>Diamant</th><td>Haute et plus petite</td><td>Joueurs offensifs et techniques, souvent à gauche</td></tr><tr><th>Hybride</th><td>Entre goutte et diamant</td><td>Joueurs avancés qui veulent attaquer sans perdre le contrôle</td></tr></tbody></table>
<p>Détails dans <a href="${href('guide', 'forme-raquette-padel-ronde-goutte-diamant')}">Ronde, goutte d'eau ou diamant</a>.</p>
<h2>2. Le toucher (la gomme)</h2><p>Une gomme <strong>souple</strong> renvoie la balle facilement quand tu frappes doucement et filtre les vibrations : c'est plus confortable. Une gomme <strong>dure</strong> donne plus de puissance sur les frappes fortes et plus de précision, mais demande une bonne technique et fatigue davantage le bras.</p>
<h2>3. Le poids</h2><p>La plupart des raquettes pèsent entre 350 et 375 g. Une raquette légère (moins de 360 g) est plus rapide au filet et moins fatigante. Une raquette lourde est plus stable et frappe plus fort, mais demande du physique.</p>
<h2>4. L'équilibre</h2><p>Un équilibre <strong>bas</strong>, vers le manche, rend la raquette maniable. Un équilibre <strong>haut</strong>, vers la tête, donne de l'inertie et donc de la puissance. Il va souvent avec la forme : bas pour les rondes, haut pour les diamants.</p>
<h2>5. La surface</h2><p>La <strong>fibre de verre</strong> est plus souple et plus confortable, idéale pour débuter. Le <strong>carbone</strong> est plus rigide, plus précis et plus durable. Le chiffre (3K, 12K, 18K…) indique le nombre de filaments par mèche de carbone : il change le toucher, mais beaucoup moins que la forme et la gomme. Une surface <strong>rugueuse</strong> ou sablée aide à donner de l'effet.</p>
<h2>Le bon choix selon ton niveau</h2><ul class="ticks"><li><strong>Tu débutes :</strong> ronde ou goutte d'eau, gomme souple, fibre de verre, budget 60 à 150 €.</li><li><strong>Tu joues régulièrement :</strong> goutte d'eau ou ronde en carbone, gomme moyenne, 120 à 250 €.</li><li><strong>Tu joues des tournois :</strong> choisis selon ton côté et ton style. Une raquette de la saison précédente coûte souvent moitié prix.</li></ul>
<div class="callout"><p>Le plus simple : réponds aux 7 questions du quiz, il applique ces règles pour toi.</p><a class="btn btn--acid" href="${href('quiz')}">Faire le quiz</a></div>` },
  { id: 'forme-raquette-padel-ronde-goutte-diamant', t: "Raquette ronde, goutte d'eau ou diamant : laquelle choisir ?", d: 'Les différences entre les formes, et les meilleurs modèles de chaque forme dans notre base.',
    body: () => `<p class="lead">La ronde pour le contrôle, la diamant pour la puissance, la goutte d'eau pour tout faire. Si tu hésites, prends une goutte d'eau.</p>
${['ronde', 'goutte', 'diamant'].map((s) => `<h2>${LABEL.shape[s]}</h2><p>${{ ronde: "Le point d'impact idéal est bas et large : la raquette pardonne les frappes décentrées et reste facile à manier. C'est la forme des débutants et des joueurs de contrôle.", goutte: "Le point d'impact est au centre de la tête. C'est le meilleur compromis entre contrôle et puissance, et la forme la plus répandue.", diamant: "Le point d'impact est haut et plus petit, l'équilibre est en tête : beaucoup de puissance au smash, mais une raquette plus exigeante et plus dure pour le bras." }[s]}</p>${grid(sel((r) => r.shape === s && best(r), SORTS.prix[1], 3))}`).join('')}` },
  { id: 'meilleures-raquettes-padel-debutant', t: 'Les meilleures raquettes de padel pour débutant', d: 'Des raquettes tolérantes et confortables pour apprendre, la plupart sous 150 €.',
    body: () => `<p class="lead">Pour débuter, choisis une raquette ronde ou goutte d'eau, au toucher souple, sans dépasser 150 €. Voici les modèles de notre base qui cochent ces cases, du moins cher au plus cher.</p>${grid(sel((r) => (r.level.includes('debutant') || (r.level.includes('intermediaire') && r.hardness === 'souple' && r.shape !== 'diamant')), SORTS.prix[1], 9))}
<p>À éviter quand on débute : les raquettes diamant et dures, pensées pour les joueurs qui frappent déjà fort.</p>` },
  { id: 'raquettes-padel-moins-150-euros', t: 'Les raquettes de padel à moins de 150 €', d: "Les meilleures affaires du moment, souvent des modèles haut de gamme de l'an dernier.",
    body: () => `<p class="lead">À moins de 150 €, on trouve aujourd'hui des raquettes vendues plus de 300 € il y a un an. Classées par remise, de la plus forte à la plus faible.</p>${grid(sel((r) => best(r) && best(r).price <= 150, SORTS.remise[1], 12))}<p class="small">Prix relevés le ${dateFr(D.checked)}.</p>` },
  { id: 'raquettes-padel-offensives', t: 'Les meilleures raquettes de padel pour attaquer', d: 'Diamant, équilibre en tête : les raquettes des smasheurs.',
    body: () => `<p class="lead">Pour attaquer, il faut une raquette diamant ou hybride, équilibrée en tête, avec une gomme plutôt dure. Classées par note de puissance.</p>${grid(sel((r) => r.style === 'puissance', SORTS.power[1], 9))}<p>Ces raquettes demandent une bonne technique. Si tu as le bras sensible, regarde plutôt <a href="${href('guide', 'raquettes-padel-confort-bras-coude')}">les raquettes confort</a>.</p>` },
  { id: 'raquettes-padel-confort-bras-coude', t: 'Raquettes de padel pour le bras et le coude sensibles', d: 'Gomme souple, fibre de verre, équilibre bas : les raquettes qui filtrent le mieux les vibrations.',
    body: () => `<p class="lead">Si tu as déjà eu mal au coude ou à l'épaule, choisis une gomme souple, un équilibre bas ou moyen, et évite les raquettes très légères ou très rigides. Classées par note de confort.</p>${grid(sel((r) => r.hardness === 'souple', SORTS.comfort[1], 9))}<p class="small">Ce guide ne remplace pas l'avis d'un médecin ou d'un kinésithérapeute si la douleur persiste.</p>` },
  { id: 'raquettes-padel-femme', t: 'Les meilleures raquettes de padel pour femme', d: 'Modèles féminins et raquettes légères : comment choisir, et notre sélection.',
    body: () => `<p class="lead">Il n'existe pas de règle « raquette de femme ». Ce qui compte, c'est le poids, l'équilibre et le toucher. Les modèles « Woman » des marques sont surtout plus légers (souvent 345 à 360 g), avec un équilibre un peu plus bas : plus maniables, moins fatigants.</p>
<h2>Les critères</h2><ul class="ticks"><li><strong>Poids :</strong> entre 340 et 360 g pour la plupart des joueuses. Plus lourd si tu frappes fort et que ton bras suit.</li><li><strong>Forme :</strong> ronde ou goutte d'eau pour progresser, diamant légère si tu joues à gauche et que tu finis les points.</li><li><strong>Toucher :</strong> souple ou moyen pour le confort, dur seulement à haut niveau.</li></ul>
<h2>Les modèles féminins de notre base</h2>${grid(sel((r) => r.women && best(r), SORTS.note[1], 12))}
<h2>Les raquettes légères, femmes et hommes</h2><p>Beaucoup de joueuses choisissent aussi un modèle mixte léger. Voici les mieux notés sous 360 g.</p>${grid(sel((r) => !r.women && r.weight && wmid(r) <= 357 && best(r), SORTS.note[1], 6))}` },
  { id: 'raquettes-padel-petit-budget', t: 'Les meilleures raquettes de padel à petit budget (moins de 100 €)', d: 'Débuter ou jouer en loisir sans se ruiner : les meilleurs choix sous 100 €.',
    body: () => `<p class="lead">Sous 100 €, tu trouves deux types de raquettes : des modèles d'initiation en fibre de verre, très tolérants, et des modèles carbone de l'an dernier en promotion. Pour débuter, les premiers suffisent largement. Si tu joues déjà une fois par semaine, cherche les seconds.</p>
<h2>Pour débuter, sous 70 €</h2>${grid(sel((r) => best(r) && best(r).stock !== false && best(r).price < 70 && r.shape !== 'diamant', SORTS.note[1], 6))}
<h2>Les bonnes affaires entre 70 et 100 €</h2>${grid(sel((r) => best(r) && best(r).stock !== false && best(r).price >= 70 && best(r).price <= 100, SORTS.note[1], 9))}
<h2>Ce qu'on sacrifie à petit prix</h2><p>La durabilité d'abord : une surface en fibre de verre s'use plus vite que le carbone. Ensuite la précision : le toucher est moins net. Pour un joueur loisir, c'est rarement un problème.</p><p class="small">Prix relevés le ${dateFr(D.checked)}, seulement pour les raquettes en stock ce jour-là.</p>` },
  { id: 'raquette-padel-gaucher', t: 'Quelle raquette de padel pour un gaucher ?', d: 'Côté de jeu, forme et équilibre : ce qui change vraiment quand on est gaucher.',
    body: () => `<p class="lead">Bonne nouvelle : une raquette de padel est symétrique, il n'existe pas de modèle « gaucher ». Ce qui change, c'est le côté où tu joues, et donc le style de raquette qui te convient.</p>
<h2>Gaucher à gauche : le côté de l'attaque</h2><p>Un gaucher placé à gauche a son coup droit au centre de la piste : c'est la configuration la plus offensive, celle de nombreux joueurs pros. Les smashs et les bandejas passent par toi. Une raquette diamant ou hybride, équilibrée en tête, t'aidera à finir les points.</p>${grid(sel((r) => (r.shape === 'diamant' || r.shape === 'hybride') && r.style === 'puissance' && best(r), SORTS.power[1], 6))}
<h2>Gaucher à droite : le côté de la construction</h2><p>À droite, ton coup droit longe la vitre : tu défends davantage et tu prépares le point. Une goutte d'eau ou une ronde, plus tolérante et plus précise, est un meilleur choix.</p>${grid(sel((r) => (r.shape === 'ronde' || r.shape === 'goutte') && r.style !== 'puissance' && best(r), SORTS.control[1], 6))}
<h2>Et le grip ?</h2><p>Rien de spécial non plus : le surgrip s'enroule dans un sens, mais la plupart sont réversibles. Si ton surgrip se défait vite, enroule-le simplement dans l'autre sens.</p>` },
  { id: 'raquettes-padel-legeres', t: 'Les raquettes de padel légères', d: 'Moins de 360 g : plus rapides au filet, moins fatigantes.',
    body: () => `<p class="lead">Une raquette légère gagne en vitesse au filet et fatigue moins le bras sur un long match. Classées par maniabilité.</p>${grid(sel((r) => r.weight && wmid(r) <= 360, SORTS.handling[1], 12))}` },
  { id: 'nox-at10-ou-bullpadel-vertex-05', duel: ['nox-at10-genius-18k-alum-2026', 'bullpadel-vertex-05-2026'], t: 'Nox AT10 Genius 18K ou Bullpadel Vertex 05 ?', d: "Les deux raquettes de pros les plus demandées, face à face." },
  { id: 'adidas-metalbone-ou-head-coello-pro', duel: ['adidas-metalbone-3-5-2026', 'head-coello-pro-2025'], t: 'Adidas Metalbone 3.5 ou Head Coello Pro ?', d: 'Deux diamants de numéros un pour les attaquants.' },
];
for (const b of BRANDS.filter((x) => RK.filter((r) => r.brand === x).length >= 15)) {
  GUIDES.push({ id: 'meilleures-raquettes-' + bslug(b), brand: b, t: `Les meilleures raquettes de padel ${b}`, d: `Notre sélection ${b} par forme et par niveau, avec les prix du moment.`,
    body: () => { const l = RK.filter((r) => r.brand === b && best(r)); const prices = l.map((r) => best(r).price);
      const top = (f, n) => grid(l.filter(f).sort(SORTS.note[1]).slice(0, n));
      return `<p class="lead">${esc(BINFO[b] || '')} Nous suivons ${RK.filter((r) => r.brand === b).length} raquettes ${esc(b)}, dont ${l.length} avec un prix relevé, de ${eur(Math.min(...prices))} à ${eur(Math.max(...prices))}.</p>
<h2>Pour attaquer</h2>${top((r) => r.style === 'puissance', 3)}<h2>Pour contrôler et défendre</h2>${top((r) => r.style === 'controle', 3)}<h2>Polyvalentes</h2>${top((r) => r.style === 'polyvalent', 3)}
<h2>Pour débuter ou à petit prix</h2>${grid(l.filter((r) => r.level.includes('debutant') || best(r).price <= 100).sort(SORTS.prix[1]).slice(0, 3))}
<p>Toutes les raquettes ${esc(b)} sont sur <a href="${href('marque', bslug(b))}">la page de la marque</a>. Les classements utilisent la note Coup Juste ; à note égale, la moins chère passe devant.</p>`; } });
}
CJ.GUIDES = GUIDES;
function gcard(g) { return `<a class="gcard" href="${href('guide', g.id)}"><strong>${esc(g.t)}</strong><span>${esc(g.d)}</span></a>`; }
P.guides = () => ({ title: 'Guides pour choisir sa raquette de padel · Coup Juste', desc: 'Nos guides et comparatifs de raquettes de padel : par profil, par budget et par marque.', html: `<div class="wrap page"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Guides</nav><h1>Guides et comparatifs</h1><h2>Pour bien choisir</h2><div class="glist">${GUIDES.filter((g) => !g.brand && !g.duel).map(gcard).join('')}</div><h2>Duels</h2><div class="glist">${GUIDES.filter((g) => g.duel).map(gcard).join('')}</div><h2>Par marque</h2><div class="glist">${GUIDES.filter((g) => g.brand).map(gcard).join('')}</div></div>` });
P.guide = ({ s }) => {
  const g = GUIDES.find((x) => x.id === s); if (!g) return P.notfound();
  let body;
  if (g.duel) {
    const [a, b] = g.duel.map((x) => bySlug[x]); const sa = scores(a), sb = scores(b);
    const lines = SC.map(([k, l]) => sa[k] === sb[k] ? `${l} : égalité (${fmt1(sa[k])}).` : `${l} : avantage ${esc(sa[k] > sb[k] ? a.model : b.model)} (${fmt1(Math.max(sa[k], sb[k]))} contre ${fmt1(Math.min(sa[k], sb[k]))}).`);
    body = `<p class="lead">La ${esc(a.name)} est une ${LABEL.shape[a.shape].toLowerCase()} ${LABEL.style[a.style].toLowerCase()}, la ${esc(b.name)} une ${LABEL.shape[b.shape].toLowerCase()} orientée ${LABEL.style[b.style].toLowerCase()}. ${scores(a).control > scores(b).control ? `Prends la ${esc(a.model)} si tu veux du contrôle, la ${esc(b.model)} si tu veux frapper.` : `Prends la ${esc(b.model)} si tu veux du contrôle, la ${esc(a.model)} si tu veux frapper.`}</p><ul class="ticks">${lines.map((l) => `<li>${l}</li>`).join('')}</ul>${grid([a, b])}<p><a class="btn btn--line" href="${href('comparer', g.duel)}">Voir la comparaison complète</a></p>`;
  } else body = g.body();
  return { title: g.t + ' · Coup Juste', desc: g.d, html: `<div class="wrap page article"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › <a href="${href('guides')}">Guides</a> › ${esc(g.t)}</nav><h1>${esc(g.t)}</h1><p class="small">Mis à jour le ${dateFr(D.checked)}</p>${body}${commission()}</div>` };
};

/* ---------- pages fixes ---------- */
P.tennis = () => ({ title: 'Raquettes de tennis · Coup Juste', desc: 'Le guide des raquettes de tennis de Coup Juste arrive en 2027.', html: `<div class="wrap page article"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Tennis</nav><h1>Le tennis arrive en 2027</h1><p class="lead">Coup Juste commence par le padel. Le guide des raquettes de tennis suivra, avec les mêmes outils : catalogue, notes, prix et un quiz dédié, hérité de notre configurateur Sweetspot.</p><p>Il couvrira Babolat, Head, Wilson, Yonex, Tecnifibre, Prince, Dunlop et Artengo, avec la taille du tamis, le plan de cordage, la rigidité et des conseils de cordage et de tension.</p><a class="btn btn--acid" href="${href('catalogue')}">En attendant, les raquettes de padel</a></div>` });

P.methode = () => ({ title: 'Comment fonctionne Coup Juste', desc: 'Critères de classement, rémunération, boutiques référencées et mise à jour des prix sur Coup Juste.', html: `<div class="wrap page article"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Comment fonctionne Coup Juste</nav><h1>Comment fonctionne Coup Juste</h1>
<p class="lead">Coup Juste est un guide gratuit et indépendant des raquettes de padel. Cette page répond aux obligations d'information des sites comparateurs (article L111-7 du Code de la consommation).</p>
<h2>Ce que contient le site</h2><p>${RK.length} raquettes de padel de ${BRANDS.length} marques. La base n'est pas exhaustive : elle commence par les modèles les plus vendus et s'élargit chaque semaine. Chaque caractéristique vient d'une source citée sur la fiche (site de la marque ou fiche d'une boutique). Une valeur absente des sources est notée « non communiquée ».</p>
<h2>Comment les raquettes sont classées</h2><ul class="ticks"><li><strong>Catalogue :</strong> par défaut, les modèles les plus récents d'abord, puis par ordre alphabétique. Tu peux trier par prix, remise, puissance, contrôle, confort, maniabilité ou poids.</li><li><strong>Offres d'une fiche :</strong> du prix le plus bas au plus élevé, sans exception.</li><li><strong>Quiz :</strong> les raquettes sont classées par compatibilité avec tes réponses : 60 % pour les notes pondérées selon ton profil, puis le niveau, la forme, le confort si tu as le bras sensible, le poids et le budget. Une raquette avec un prix relevé reçoit un petit bonus (4 points sur 100), parce qu'on peut l'acheter tout de suite.</li><li><strong>Bons plans :</strong> par remise, calculée entre le prix relevé et le prix barré de la boutique.</li></ul>
<h2>Les notes Coup Juste</h2><p>Quatre notes sur 10, calculées par la même formule pour toutes les raquettes, à partir de la forme, de l'équilibre, du toucher de la gomme, du poids et de la surface. Ce ne sont pas des tests sur piste : elles servent à comparer les raquettes entre elles. Partant d'une base de 5 : la forme diamant ajoute 2 points de puissance, la ronde 2,2 points de contrôle ; un équilibre haut ajoute 1,2 point de puissance, un équilibre bas 1,6 point de maniabilité ; une gomme souple ajoute 2,2 points de confort, une dure en retire 1 ; la fibre de verre ajoute 1,2 point de confort ; chaque tranche de 6 g sous 365 g ajoute 1 point de maniabilité.</p>
<h2>Comment Coup Juste est rémunéré</h2><p>Le site est gratuit. Il sera financé par l'affiliation : quand tu achètes via un lien, la boutique peut nous verser une commission, sans surcoût pour toi. Cette commission ne change ni les notes ni l'ordre des offres. Toute mise en avant payée par une marque ou une boutique portera la mention « Annonce ». Dans cette version de test, aucun lien n'est encore affilié et aucune annonce n'est diffusée.</p>
<h2>Boutiques et mise à jour des prix</h2><p>Les prix de cette version ont été relevés le ${dateFr(D.checked)} chez ${(D.shops || []).length} boutiques, ${shopList()}, à partir des prix affichés sur leur site (quelques offres plus anciennes, du 4 décembre, portent leur date sur la fiche). Les photos de cette version de test viennent de ces mêmes boutiques ; avant l'ouverture au public, elles seront remplacées par celles des flux d'affiliation ou des marques, dont l'usage est autorisé. Des liens de recherche renvoient aussi vers Padel Reference et Amazon, sans prix affiché. À terme, les prix viendront des flux des boutiques partenaires et seront mis à jour plusieurs fois par jour. Un prix peut avoir changé depuis son relevé : seul le prix affiché par la boutique fait foi.</p>
<h2>Une erreur ?</h2><p>Une caractéristique ou un prix faux ? Écris-nous à l'adresse indiquée dans les <a href="${href('mentions-legales')}">mentions légales</a> : nous corrigeons sous 48 heures.</p></div>` });

const blank = (t) => `<span class="blank">À compléter : ${t}</span>`;
P['mentions-legales'] = () => ({ title: 'Mentions légales · Coup Juste', desc: 'Mentions légales du site Coup Juste.', html: `<div class="wrap page article"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Mentions légales</nav><h1>Mentions légales</h1>
<h2>Éditeur du site</h2><p>${blank('nom et prénom, ou raison sociale')}<br>Entrepreneur individuel (micro-entreprise), SIRET ${blank('numéro SIRET')}<br>Adresse : ${blank('adresse postale')}<br>Contact : ${blank('adresse e-mail')}<br>Directeur de la publication : ${blank('nom')}</p>
<h2>Hébergement</h2><p>${blank("nom, adresse et téléphone de l'hébergeur (par exemple Vercel Inc. si le site y est hébergé)")}</p>
<h2>Propriété intellectuelle</h2><p>Les textes, notes, illustrations et la base de données de Coup Juste sont protégés. Les noms de marques et de modèles appartiennent à leurs propriétaires et sont cités à titre d'information.</p>
<h2>Liens d'affiliation</h2><p>Certains liens vers des boutiques peuvent être des liens d'affiliation. Voir <a href="${href('methode')}">Comment fonctionne Coup Juste</a>.</p>
<h2>Données personnelles</h2><p>Voir la <a href="${href('confidentialite')}">politique de confidentialité</a>.</p></div>` });
P.confidentialite = () => ({ title: 'Confidentialité et cookies · Coup Juste', desc: 'Politique de confidentialité et cookies de Coup Juste.', html: `<div class="wrap page article"><nav class="crumbs"><a href="${href('home')}">Accueil</a> › Confidentialité</nav><h1>Confidentialité et cookies</h1>
<p class="lead">Coup Juste ne demande aucun compte et ne dépose aucun cookie publicitaire.</p>
<h2>Ce qui est enregistré</h2><ul class="ticks"><li><strong>Sur ton appareil uniquement :</strong> les raquettes ajoutées au comparateur, les prix que tu suis et tes réponses au quiz, dans la mémoire locale du navigateur. Rien n'est envoyé à nos serveurs. Tu peux les effacer en vidant les données du site.</li><li><strong>Mesure d'audience :</strong> ${blank('outil retenu, par exemple Plausible, sans cookie ni donnée personnelle')}.</li><li><strong>Newsletter (à venir) :</strong> ton adresse e-mail, seulement si tu t'inscris, pour t'envoyer les bons plans. Désinscription en un clic.</li></ul>
<h2>Liens vers les boutiques</h2><p>Quand tu cliques vers une boutique, celle-ci et son réseau d'affiliation peuvent déposer leurs propres cookies, selon leur politique.</p>
<h2>Tes droits</h2><p>Tu peux demander l'accès, la rectification ou la suppression de tes données à ${blank('adresse e-mail de contact')}, et saisir la CNIL (cnil.fr) en cas de désaccord.</p>
<p class="small">Responsable du traitement : l'éditeur indiqué dans les <a href="${href('mentions-legales')}">mentions légales</a>.</p></div>` });
P.notfound = () => ({ title: 'Page introuvable · Coup Juste', desc: '', html: `<div class="wrap page"><h1>Page introuvable</h1><p><a href="${href('home')}">Retour à l'accueil</a></p></div>` });

CJ.render = (route) => (P[route.p] || P.home)(route);
CJ.allRoutes = () => [{ p: 'home' }, { p: 'catalogue' }, { p: 'marques' }, { p: 'guides' }, { p: 'quiz' }, { p: 'comparer' }, { p: 'bons-plans' }, { p: 'tennis' }, { p: 'methode' }, { p: 'mentions-legales' }, { p: 'confidentialite' }]
  .concat(RK.map((r) => ({ p: 'raquette', s: r.slug })), BRANDS.map((b) => ({ p: 'marque', s: bslug(b) })), GUIDES.map((g) => ({ p: 'guide', s: g.id })));

/* ---------- gabarit ---------- */
const BR = globalThis.CJ_BRAND || { logo: '', sym: '' };
const CJ_BRAND_SYM = () => BR.sym.replace('<svg ', '<svg class="sym" aria-hidden="true" ');
CJ.header = () => `<header class="top"><div class="wrap top__in"><a class="logo" href="${href('home')}" aria-label="Coup Juste, accueil">${BR.logo.replace('<svg ', '<svg aria-hidden="true" ')}</a>
<button class="burger" type="button" aria-label="Ouvrir le menu" aria-expanded="false" aria-controls="mainnav" data-menu><span></span><span></span><span></span></button><nav class="nav" id="mainnav" aria-label="Menu principal"><a href="${href('catalogue')}">Raquettes</a><a href="${href('quiz')}">Quiz</a><a href="${href('comparer')}">Comparateur</a><a href="${href('bons-plans')}">Bons plans</a><a href="${href('guides')}">Guides</a><a href="${href('tennis')}">Tennis</a></nav></div></header>`;
CJ.footer = () => `<footer class="foot"><div class="wrap foot__in"><div><p class="logo">${BR.logo.replace('<svg ', '<svg aria-hidden="true" ')}<span class="sr">Coup Juste</span></p><p class="foot__claim">Le bon tamis.<br>Le bon prix.</p><p>Le guide gratuit et indépendant des raquettes de padel.</p></div>
<div><h2>Le site</h2><a href="${href('catalogue')}">Toutes les raquettes</a><a href="${href('marques')}">Marques</a><a href="${href('quiz')}">Quiz</a><a href="${href('comparer')}">Comparateur</a><a href="${href('bons-plans')}">Bons plans</a></div>
<div><h2>Guides</h2>${GUIDES.filter((g) => !g.duel).slice(0, 5).map((g) => `<a href="${href('guide', g.id)}">${esc(g.t)}</a>`).join('')}</div>
<div><h2>Infos</h2><a href="${href('methode')}">Comment fonctionne Coup Juste</a><a href="${href('mentions-legales')}">Mentions légales</a><a href="${href('confidentialite')}">Confidentialité et cookies</a></div></div>
<p class="wrap foot__note">Caractéristiques vérifiées le ${dateFr(D.checked)}. Les prix peuvent avoir changé depuis leur relevé : seul le prix de la boutique fait foi.</p></footer>
<div class="tray" id="tray" hidden><div class="wrap tray__in"><div id="traylist"></div><a class="btn btn--acid btn--small" id="traygo" href="#">Comparer</a><button class="link" id="trayclear">Vider</button></div></div>`;
})();
