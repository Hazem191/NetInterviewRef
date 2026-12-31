/* app.js — router, events, modals, export/import, print */
const Router = {
  parse() {
    const h = (location.hash || '#/home').replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const params = {};
    (qs || '').split('&').filter(Boolean).forEach(p => { const [k, v] = p.split('='); params[k] = decodeURIComponent(v || ''); });
    return { name: parts[0] || 'home', arg: parts[1], params };
  },
  go(hash) { location.hash = hash; }
};

const Screens = {
  home: () => ({ title: Lang.t('app.name'), html: UI.home(), nav: 'home' }),
  sections: () => ({ title: Lang.t('nav.sections'), html: UI.sections(), nav: 'sections' }),
  section: (id) => { const s = Model.section(id); return { title: s ? Model.title(s) : '', html: UI.section(id), nav: 'sections', back: true }; },
  concept: (id) => { const c = Model.concept(id); return { title: c ? Model.title(c) : '', html: UI.concept(id), nav: 'sections', back: true }; },
  search: (a, p) => ({ title: Lang.t('nav.search'), html: UI.search(p.q || '', Store.searchFilters), nav: 'search' }),
  freq: () => ({ title: Lang.t('nav.freq'), html: UI.freq(), nav: 'search', back: true }),
  progress: () => ({ title: Lang.t('progress.title'), html: UI.progressScreen(), nav: 'progress' }),
  settings: () => ({ title: Lang.t('settings.title'), html: UI.settings(), nav: 'home', back: true }),
  cards: () => ({ title: Lang.t('cards.title'), html: Screens2.cards(), nav: 'cards' }),
  mock: (a, p) => ({ title: Lang.t('mock.title'), html: Screens2.mock(p), nav: 'mock' }),
  add: (a, p) => ({ title: Lang.t('add.title'), html: Screens2.addForm(p), nav: 'home', back: true }),
  generate: () => ({ title: Lang.t('gen.title'), html: Screens2.generate(), nav: 'home', back: true }),
  review: () => ({ title: Lang.t('review.title'), html: SRS.screenReview(), nav: 'review' }),
  plan: (a, p) => {
    if (p && p.section && (!Plan.get() || p.reset === '1')) Plan.create(p.section, p.days || 2, p.hours || 4);
    return { title: Lang.t('plan.title'), html: Plan.screenPlan(), nav: 'plan' };
  },
  skim: () => ({ title: Lang.t('skim.title'), html: Plan.screenSkim(), nav: 'plan', back: true }),
  session: (a, p) => { if (!SRS.session) SRS.start({ oral: p && p.oral === '1' }); if (p && p.show === '1') SRS.reveal(); return { title: Lang.t('review.session'), html: SRS.screenSession(), nav: 'review', back: true }; },
};
const Store = { searchFilters: {} };

const NAV = [
  { id: 'home', href: '#/home', key: 'nav.home' },
  { id: 'review', href: '#/review', key: 'nav.review' },
  { id: 'plan', href: '#/plan', key: 'nav.plan' },
  { id: 'sections', href: '#/sections', key: 'nav.sections' },
  { id: 'search', href: '#/search', key: 'nav.search' },
  { id: 'cards', href: '#/cards', key: 'nav.cards' },
  { id: 'mock', href: '#/mock', key: 'nav.mock' },
  { id: 'progress', href: '#/progress', key: 'nav.progress' },
  { id: 'add', href: '#/add', key: 'nav.add' },
  { id: 'generate', href: '#/generate', key: 'nav.generate' },
  { id: 'settings', href: '#/settings', key: 'nav.settings' },
];

function renderNav(active) {
  document.getElementById('nav').innerHTML = NAV.map(n =>
    `<a href="${n.href}" class="${active === n.id ? 'active' : ''}">${Lang.t(n.key)}</a>`).join('');
  document.getElementById('tabbar').innerHTML = NAV.slice(0, 5).map(n =>
    `<a href="${n.href}" class="${active === n.id ? 'active' : ''}">${Lang.t(n.key)}</a>`).join('');
}

function applyTheme() {
  const s = State.settings;
  let theme = s.theme;
  if (theme === 'auto') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty('--fs', s.fs);
  document.documentElement.lang = s.lang;
  document.documentElement.dir = Lang.dir();
  document.body.dataset.lang = s.lang;
  document.getElementById('btn-lang').textContent = s.lang === 'ar' ? 'EN' : 'ع';
}

function render() {
  applyTheme();
  const r = Router.parse();
  Screens._params = r.params;
  const fn = Screens[r.name] || Screens.home;
  const out = fn(r.arg, r.params) || Screens.home();
  document.getElementById('topbar-title').textContent = out.title || '';
  document.getElementById('btn-back').classList.toggle('hidden', !out.back);
  document.getElementById('view').innerHTML = out.html;
  renderNav(out.nav);
  window.scrollTo(0, 0);
  if (r.name === 'search') {
    const inp = document.getElementById('search-input');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (t) {
    const act = t.dataset.act, id = t.dataset.id;
    if (act === 'toggle') { State.open[id] = !State.open[id]; render(); return; }
    if (act === 'st') { Model.setStatus(id, t.dataset.s); render(); return; }
    if (act === 'bm') { Model.toggleBookmark(id); render(); return; }
    if (act === 'delq') { if (confirm(Lang.t('q.delete') + '?')) { Model.deleteUser(id); render(); } return; }
    if (act === 'editq') { Router.go('#/add?edit=' + id); return; }
    if (act === 'sfilter') {
      const k = t.dataset.k, v = t.dataset.v;
      Store.searchFilters[k] = (Store.searchFilters[k] === v) ? '' : v;
      render(); return;
    }
    if (act === 'export') { Actions.exportBackup(); return; }
    if (act === 'import') { document.getElementById('import-file').click(); return; }
    if (act === 'pdf') { Actions.exportPdf(t.dataset.scope, id); return; }
    if (act === 'resetprogress') { if (confirm(Lang.t('progress.resetAsk'))) { State.progress = {}; State.saveProgress(); render(); } return; }
    if (act === 'edittime') { Actions.editTime(id); return; }
    if (SRS.action(act, t, e)) return;
    if (Plan.action(act, t, e)) return;
    Screens2.action(act, t, e);
    return;
  }
  const a = e.target.closest('[data-nav]');
  if (a) { Router.go(a.dataset.nav); }
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'search-input') {
    clearTimeout(window._st);
    window._st = setTimeout(() => { const v = el.value; Screens2.keepFocus = true; location.hash = '#/search?q=' + encodeURIComponent(v); }, 220);
  }
  if (el.dataset.set === 'fs') { State.settings.fs = Number(el.value) / 100; State.save(); applyTheme(); }
  if (el.dataset.set === 'dailyCap' || el.dataset.set === 'oralSecs') {
    State.settings[el.dataset.set] = Number(el.value); State.save();
    const lab = el.previousElementSibling; if (lab) lab.textContent = (el.dataset.set === 'dailyCap' ? Lang.t('review.cap') : Lang.t('review.oralSecs')) + ' — ' + el.value + (el.dataset.set === 'oralSecs' ? 's' : '');
  }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.set && el.type !== 'range') {
    const k = el.dataset.set;
    State.settings[k] = el.type === 'checkbox' ? el.checked : el.value;
    State.save(); applyTheme(); render();
  }
  if (el.id === 'import-file' && el.files && el.files[0]) { Actions.importBackup(el.files[0]); }
});

document.getElementById('btn-lang').onclick = () => { State.settings.lang = State.settings.lang === 'ar' ? 'en' : 'ar'; State.save(); render(); };
document.getElementById('btn-theme').onclick = () => {
  const order = ['auto', 'light', 'dark'];
  State.settings.theme = order[(order.indexOf(State.settings.theme) + 1) % 3];
  State.save(); applyTheme();
};
document.getElementById('btn-settings').onclick = () => Router.go('#/settings');
document.getElementById('btn-back').onclick = () => history.length > 1 ? history.back() : Router.go('#/home');
document.getElementById('btn-lang-side').onclick = () => document.getElementById('btn-lang').click();
document.getElementById('btn-theme-side').onclick = () => document.getElementById('btn-theme').click();
window.addEventListener('hashchange', render);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (State.settings.theme === 'auto') applyTheme(); });

/* ---------- actions ---------- */
const Actions = {
  exportBackup() {
    const data = { app: 'muqabla', version: 1, exported: new Date().toISOString(), settings: State.settings, progress: State.progress, userq: State.userq, time: State.time, mock: State.mock, srs: State.srs, srsLog: State.srsLog, plan: State.plan };
    saveFile('muqabla-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(data, null, 2), 'application/json');
    toast(Lang.t('settings.exported'));
  },
  importBackup(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const d = JSON.parse(fr.result);
        if (!d || d.app !== 'muqabla') throw new Error('bad');
        if (d.settings) State.settings = Object.assign(State.settings, d.settings);
        if (d.progress) State.progress = d.progress;
        if (d.userq) State.userq = d.userq;
        if (d.time) State.time = d.time;
        if (d.mock) State.mock = d.mock;
        if (d.srs) State.srs = d.srs;
        if (d.srsLog) State.srsLog = d.srsLog;
        if (d.plan) State.plan = d.plan;
        State.save(); render(); toast(Lang.t('settings.imported'));
      } catch (e) { toast(Lang.t('settings.importErr')); }
    };
    fr.readAsText(file);
  },
  editTime(conceptId) {
    const c = Model.concept(conceptId);
    const cur = Model.conceptMinutes(c);
    const v = prompt(Lang.t('time.override') + ' (' + Lang.t('common.min') + ')', cur);
    if (v === null) return;
    if (v.trim() === '' ) { delete State.time[conceptId]; }
    else { const n = parseInt(v, 10); if (!isNaN(n) && n > 0) State.time[conceptId] = n; }
    State.saveTime(); render();
  },
  exportPdf(scope, id) {
    let title = Lang.t('app.name'), items = [];
    if (scope === 'concept') { const c = Model.concept(id); title = Model.title(c); items = Model.questions(c).map(q => Object.assign({}, q, { conceptTitle_ar: c.title_ar, conceptTitle_en: c.title_en })); }
    else if (scope === 'section') { const s = Model.section(id); title = Model.title(s); Model.concepts(s).forEach(c => Model.questions(c).forEach(q => items.push(Object.assign({}, q, { conceptTitle_ar: c.title_ar, conceptTitle_en: c.title_en })))); }
    else { title = Model.title(CONTENT.meta); items = Model.allQuestions(); }
    const html = Print.build(title, items);
    if (window.AndroidBridge && window.AndroidBridge.printHtml) {
      window.AndroidBridge.printHtml(html, title);
    } else {
      const w = window.open('', '_blank');
      w.document.write(html); w.document.close();
      setTimeout(() => { try { w.print(); } catch (e) {} }, 400);
    }
  }
};

function saveFile(name, content, mime) {
  if (window.AndroidBridge && window.AndroidBridge.saveFile) {
    window.AndroidBridge.saveFile(name, mime, btoa(unescape(encodeURIComponent(content))));
    toast(name);
    return;
  }
  const blob = new Blob([content], { type: mime || 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const Print = {
  build(title, items) {
    const rows = items.map(q => `<div class="pq"><div class="meta">${Lang.t('level.' + q.level)} · ${Lang.t('kind.' + q.kind)} · ${esc(q.conceptTitle_en || '')}</div>
        <div class="qq" dir="ltr">${esc(q.q.en || '')}</div>
        <div class="lbl">Model answer</div><div dir="ltr">${esc(q.a.en || '').replace(/\n/g, '<br>')}</div>
        ${q.probe && q.probe.en ? `<div class="lbl">What they probe for</div><div dir="ltr">${esc(q.probe.en)}</div>` : ''}
        ${Model.explain(q) ? `<div class="lbl">شرح</div><div dir="rtl">${esc(Model.explain(q)).replace(/\n/g, '<br>')}</div>` : ''}
        ${q.code ? `<pre dir="ltr">${esc(q.code.text)}</pre>` : ''}</div>`).join('');
    return `<!DOCTYPE html><html dir="ltr" lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
    <style>body{font-family:'Cairo',Tahoma,sans-serif;padding:24px;color:#221C16;line-height:1.7}
    h1{font-size:20px;border-bottom:2px solid #C2603C;padding-bottom:8px}
    .pq{break-inside:avoid;border:1px solid #E7DFD3;border-radius:10px;padding:12px;margin:12px 0}
    .meta{font-size:11px;color:#8A7E72;margin-bottom:6px}
    .qq{font-weight:700;margin:4px 0}
    .lbl{font-size:11px;font-weight:700;color:#8A7E72;margin-top:8px}
    pre{background:#F2ECE3;padding:10px;border-radius:8px;direction:ltr;text-align:left;overflow:auto;font-size:12px}
    </style></head><body><h1>${esc(title)}</h1><div style="font-size:12px;color:#8A7E72">${new Date().toLocaleDateString('en-GB')} · ${items.length} questions</div>${rows}</body></html>`;
  }
};

/* ---------- boot ---------- */
function boot() {
  if (!window.CONTENT) {
    document.getElementById('view').innerHTML = '<div class="empty">content.js missing</div>';
    return;
  }
  SRS.migrate();
  if (!location.hash) location.hash = '#/home';
  render();
}
boot();
