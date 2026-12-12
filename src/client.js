/* Coup Juste : interactions dans le navigateur. */
{
const CJ = globalThis.CJ;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('cj:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cj:' + k, JSON.stringify(v)); } catch { /* sans stockage */ } },
};
let cmp = store.get('cmp', []).filter((s) => CJ.bySlug[s]);
let preset = null;
let quiz = { i: -1, ans: [] };

function route() {
  if (CJ.mode === 'static') {
    const r = JSON.parse(document.body.dataset.route);
    const qs = new URLSearchParams(location.search);
    if (r.p === 'comparer' && qs.get('r')) r.s = qs.get('r').split(',');
    if (r.p === 'quiz' && /^\d+$/.test(qs.get('p') || '')) { r.p = 'profil'; r.s = qs.get('p'); }
    return r;
  }
  return CJ.parseHash(location.hash);
}

function show(r) {
  const v = CJ.render(r);
  document.title = v.title;
  const m = $('#main');
  if (CJ.mode === 'spa' || r.p === 'profil' || (r.p === 'comparer' && r.s)) m.innerHTML = v.html;
  $$('.nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === CJ.href(navKey(r.p))));
  wire(r);
}
const navKey = (p) => ({ raquette: 'catalogue', marque: 'catalogue', profil: 'quiz', guide: 'guides' }[p] || p);

function wire(r) {
  syncCmp();
  syncFollow();
  const f = $('[data-search]');
  if (f) f.addEventListener('submit', (e) => { e.preventDefault(); preset = { q: $('#q').value }; go({ p: 'catalogue' }); });
  $$('[data-preset]').forEach((a) => a.addEventListener('click', () => { const [k, v] = a.dataset.preset.split(':'); preset = { [k]: [v] }; if (CJ.mode === 'static') store.set('preset', preset); }));
  if (r.p === 'catalogue') catalogue();
  if (r.p === 'quiz') { const b = $('[data-qstart]'); if (b) b.addEventListener('click', () => { quiz = { i: 0, ans: [] }; qdraw(); }); }
  if (r.p === 'comparer') {
    const pk = $('[data-pick]');
    pk.addEventListener('submit', (e) => { e.preventDefault(); const s = $('#add').value; if (!s) return; const cur = (r.s || []).filter((x) => x !== s); go({ p: 'comparer', s: cur.concat(s).slice(-4) }); });
    $$('[data-rm]').forEach((b) => b.addEventListener('click', () => { const cur = (r.s || []).filter((x) => x !== b.dataset.rm); go(cur.length ? { p: 'comparer', s: cur } : { p: 'comparer' }); }));
  }
  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    let url = b.dataset.copy; if (url.startsWith('#')) url = location.href.split('#')[0] + url;
    try { await navigator.clipboard.writeText(url); b.textContent = 'Lien copié'; } catch { b.textContent = 'Copie impossible : ' + url; }
  }));
  $$('[data-qrestart]').forEach((a) => a.addEventListener('click', () => { quiz = { i: -1, ans: [] }; }));
}

function go(r) {
  if (CJ.mode === 'static') { if (preset) store.set('preset', preset); location.href = CJ.href(r.p, r.s); return; }
  const h = CJ.href(r.p, r.s);
  if (location.hash === h) { show(r); scrollTo(0, 0); } else location.hash = h;
}

/* ---------- catalogue ---------- */
function catalogue() {
  const st = Object.assign({ q: '', sort: 'recent', pmax: 400 }, store.get('cat', {}));
  const pre = preset || (CJ.mode === 'static' ? store.get('preset', null) : null);
  if (pre) { for (const k of ['shape', 'level', 'style', 'hardness', 'brand', 'yr', 'wt']) st[k] = []; st.q = ''; st.withprice = false; st.light = false; st.pmax = 400; Object.assign(st, pre); preset = null; store.set('preset', null); }
  const form = $('#filters');
  let shown = 48;
  const apply = (more) => {
    const list = CJ.filter(st);
    shown = more === true ? shown + 48 : 48;
    const rest = list.length - shown;
    $('#list').innerHTML = list.length ? `<div class="grid">${list.slice(0, shown).map(CJ.card).join('')}</div>` + (rest > 0 ? `<p class="more-wrap"><button class="btn btn--line" data-more>Voir ${Math.min(48, rest)} raquettes de plus <span>(${rest} restantes)</span></button></p>` : '') : '<p class="empty">Aucune raquette ne correspond à ces filtres. <button class="link" data-reset2>Effacer les filtres</button></p>';
    const mb = $('[data-more]'); if (mb) mb.addEventListener('click', () => { const y = window.scrollY; apply(true); window.scrollTo(0, y); });
    $('#count').textContent = list.length + ' raquette' + (list.length > 1 ? 's' : '');
    $('#rankinfo').textContent = `Tri : ${CJ.SORTS[st.sort][0].toLowerCase()}. Prix relevés dans ${(globalThis.CJ_DATA.shops || []).length} boutiques (${(globalThis.CJ_DATA.shops || []).join(', ')}) ; la commission éventuelle ne change pas l'ordre.`;
    $('#pmaxv').textContent = st.pmax >= 400 ? 'Tous les prix' : 'Jusqu\'à ' + st.pmax + ' €';
    const r2 = $('[data-reset2]'); if (r2) r2.addEventListener('click', reset);
    store.set('cat', st); syncCmp();
  };
  const read = () => {
    for (const k of ['shape', 'level', 'style', 'hardness', 'brand', 'yr', 'wt']) st[k] = $$(`input[name="${k}"]:checked`, form).map((i) => i.value);
    st.q = $('#fq').value; st.pmax = +$('#pmax').value; st.withprice = $('#withprice').checked; st.light = $('#light').checked; st.sort = $('#sort').value;
    apply();
  };
  const fill = () => {
    for (const k of ['shape', 'level', 'style', 'hardness', 'brand', 'yr', 'wt']) $$(`input[name="${k}"]`, form).forEach((i) => { i.checked = (st[k] || []).includes(i.value); });
    $('#fq').value = st.q || ''; $('#pmax').value = st.pmax; $('#withprice').checked = !!st.withprice; $('#light').checked = !!st.light; $('#sort').value = st.sort;
  };
  const reset = () => { for (const k of ['shape', 'level', 'style', 'hardness', 'brand', 'yr', 'wt']) st[k] = []; st.q = ''; st.pmax = 400; st.withprice = false; st.light = false; fill(); apply(); };
  fill(); apply();
  form.addEventListener('change', read); $('#fq').addEventListener('input', read); $('#pmax').addEventListener('input', read); $('#sort').addEventListener('change', read);
  $('#reset').addEventListener('click', reset);
  const of = $('#openf'); of.addEventListener('click', () => { const o = form.classList.toggle('open'); of.setAttribute('aria-expanded', o); });
}

/* ---------- comparateur ---------- */
function syncCmp() {
  $$('[data-cmp]').forEach((b) => { const on = cmp.includes(b.dataset.cmp); b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); if (!b.classList.contains('btn')) b.textContent = on ? 'Ajoutée' : 'Comparer'; else b.textContent = on ? 'Dans le comparateur' : 'Ajouter au comparateur'; });
  const t = $('#tray'); if (!t) return;
  t.hidden = !cmp.length;
  document.body.classList.toggle('has-tray', !!cmp.length);
  $('#traylist').innerHTML = cmp.map((s) => `<span>${CJ.esc(CJ.bySlug[s].brand + ' ' + CJ.bySlug[s].model)}</span>`).join('') + (cmp.length < 2 ? '<em>Ajoute au moins une autre raquette</em>' : '');
  $('#traylist').dataset.n = cmp.length + ' raquette' + (cmp.length > 1 ? 's' : '') + ' à comparer';
  $('#traygo').href = CJ.href('comparer', cmp);
  $('#traygo').classList.toggle('dis', cmp.length < 2);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cmp]');
  const mb = e.target.closest('[data-menu]'); if (mb) { const n = document.getElementById('mainnav'); const o = n.classList.toggle('open'); mb.setAttribute('aria-expanded', o); mb.setAttribute('aria-label', o ? 'Fermer le menu' : 'Ouvrir le menu'); return; }
  if (e.target.closest('#mainnav a')) { const n = document.getElementById('mainnav'); if (n) n.classList.remove('open'); const bb = document.querySelector('[data-menu]'); if (bb) bb.setAttribute('aria-expanded', 'false'); }
  if (b) { const s = b.dataset.cmp; cmp = cmp.includes(s) ? cmp.filter((x) => x !== s) : cmp.concat(s).slice(-4); store.set('cmp', cmp); syncCmp(); return; }
  if (e.target.closest('#trayclear')) { cmp = []; store.set('cmp', cmp); syncCmp(); }
  if (e.target.closest('#traygo') && cmp.length < 2) e.preventDefault();
});


/* ---------- suivi des prix (dans ce navigateur ; alerte e-mail après la mise en ligne) ---------- */
let follow = store.get('follow', {});
const cur = (s) => CJ.bySlug[s] && CJ.priceOf(CJ.bySlug[s]);
function syncFollow() {
  for (const k of Object.keys(follow)) if (!CJ.bySlug[k]) delete follow[k];
  $$('[data-follow]').forEach((b) => { const on = !!follow[b.dataset.follow]; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); b.textContent = on ? 'Prix suivi ✓' : 'Suivre le prix'; });
  $$('[data-follow-msg]').forEach((m) => { const s = m.dataset.followMsg, f = follow[s], p = cur(s);
    m.textContent = !f ? '' : p < f.p ? `Baisse depuis que tu suis ce prix : ${CJ.eur(f.p)} → ${CJ.eur(p)}.` : `Tu suis ce prix depuis le ${new Date(f.t).toLocaleDateString('fr-FR')} (${CJ.eur(f.p)}). On te montrera ici toute baisse à ta prochaine visite. L'alerte par e-mail arrivera avec la mise en ligne du site.`; });
  const old = $('#drops'); if (old) old.parentNode.removeChild(old);
  const drops = Object.entries(follow).filter(([s, f]) => cur(s) != null && cur(s) < f.p);
  const m = $('#main');
  if (drops.length && m) m.insertAdjacentHTML('afterbegin', `<div id="drops" class="drops wrap" role="status"><strong>Baisse de prix sur ${drops.length > 1 ? 'tes raquettes suivies' : 'ta raquette suivie'}</strong><ul>${drops.map(([s, f]) => `<li><a href="${CJ.href('raquette', s)}">${CJ.esc(CJ.bySlug[s].name)}</a> : ${CJ.eur(f.p)} → <b>${CJ.eur(cur(s))}</b></li>`).join('')}</ul><button class="link" data-drops-ok>OK, vu</button></div>`);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-follow]');
  if (b) { const s = b.dataset.follow; if (follow[s]) delete follow[s]; else follow[s] = { p: cur(s), t: Date.now() }; store.set('follow', follow); syncFollow(); }
  if (e.target.closest('[data-drops-ok]')) { for (const [s, f] of Object.entries(follow)) if (cur(s) != null && cur(s) < f.p) follow[s] = { p: cur(s), t: Date.now() }; store.set('follow', follow); syncFollow(); }
});

/* ---------- quiz ---------- */
function qdraw() {
  const box = $('#qbox');
  box.innerHTML = CJ.quizQuestion(quiz.i, quiz.ans);
  $$('[data-ans]', box).forEach((b) => b.addEventListener('click', () => {
    quiz.ans[quiz.i] = +b.dataset.ans;
    if (quiz.i < CJ.Q.length - 1) { quiz.i++; qdraw(); } else { const code = quiz.ans.join(''); store.set('quiz', code); go({ p: 'profil', s: code }); }
  }));
  const bk = $('[data-qback]', box); if (bk) bk.addEventListener('click', () => { quiz.i--; qdraw(); });
  const first = $('.answer', box); if (first) first.focus({ preventScroll: true });
}

/* ---------- démarrage ---------- */
if (CJ.mode === 'spa') {
  document.body.insertAdjacentHTML('afterbegin', CJ.header() + '<main id="main"></main>' + CJ.footer());
  addEventListener('hashchange', () => { show(route()); scrollTo(0, 0); });
}
show(route());
}

/* artifact : photos regroupées en paquets JSON, chargés à la demande */
if (CJ.pk) {
  CJ.pkData = {}; const busy = {};
  const fill = () => { for (const im of document.querySelectorAll('img[data-pk]')) { const s = im.dataset.pk, d = CJ.pkData[s]; if (d) { if (im.src !== d) im.src = d; im.removeAttribute('data-pk'); continue; }
    const n = CJ.pk[s]; if (n == null || busy[n]) continue; busy[n] = fetch(CJ.imgBase + 'p' + n + '.json').then((r) => r.json()).then((j) => { Object.assign(CJ.pkData, j); fill(); }).catch(() => { busy[n] = null; }); } };
  new MutationObserver(fill).observe(document.body, { childList: true, subtree: true }); fill();
}
