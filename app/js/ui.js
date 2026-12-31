/* ui.js — screens. Vanilla templates + event delegation from app.js */
const UI = {};

UI.levelTag = l => `<span class="tag ${l}">${Lang.t('level.' + l)}</span>`;
UI.kindTag = k => `<span class="tag kind">${Lang.t('kind.' + k)}</span>`;
UI.freqTag = f => f >= 4 ? `<span class="tag freq" dir="ltr" title="${Lang.t('q.freq')}">${stars(f)}</span>` : '';

UI.bar = (pct, green) => `<div class="progress ${green ? 'green' : ''}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;

UI.questionCard = function (q, opts) {
  const open = !!State.open[q.id];
  const st = Model.status(q.id);
  const bm = Model.bookmark(q.id);
  const mine = q.source === 'user';
  const explain = Model.explain(q);
  return `<article class="q ${open ? 'open' : ''}" data-qid="${q.id}">
    <div class="q-head" data-act="toggle" data-id="${q.id}">
      <div class="q-meta">
        ${UI.levelTag(q.level)}${UI.kindTag(q.kind)}${mine ? `<span class="tag user">${Lang.t('q.mine')}</span>` : ''}
        ${UI.freqTag(q.freq)}<span class="tiny muted">${Model.qMinutes(q)} ${Lang.t('common.min')}</span>
        ${st === 'memorized' ? `<span class="tag beginner">✓ ${Lang.t('st.memorized')}</span>` : ''}
        ${st === 'review' ? `<span class="tag freq">↻ ${Lang.t('st.review')}</span>` : ''}
        ${bm ? `<span class="tag user">★</span>` : ''}
      </div>
      <div class="q-text" dir="ltr">${esc(q.q.en || q.q.ar || '')}</div>
    </div>
    <div class="q-body">
      <div class="q-label">${Lang.t('q.answer')}</div>
      <div class="q-answer" dir="ltr">${esc(q.a.en || q.a.ar || '').replace(/\n/g, '<br>')}</div>
      ${q.probe && q.probe.en ? `<div class="q-label">${Lang.t('q.probe')}</div><div class="q-probe" dir="ltr">${esc(q.probe.en)}</div>` : ''}
      ${q.code ? `<div class="q-label">${Lang.t('q.code')} <span class="tiny muted">${esc(q.code.lang || '')}</span></div><div class="q-code"><pre>${esc(q.code.text)}</pre></div>` : ''}
      ${explain ? `<div class="q-explain" dir="rtl"><div class="q-label">${Lang.t('q.explain')}</div><div>${esc(explain).replace(/\n/g, '<br>')}</div></div>` : ''}
      <div class="q-actions">
        <button class="st-btn ${st === 'memorized' ? 'on mem' : ''}" data-act="st" data-id="${q.id}" data-s="memorized">✓ ${Lang.t('st.memorized')}</button>
        <button class="st-btn ${st === 'review' ? 'on rev' : ''}" data-act="st" data-id="${q.id}" data-s="review">↻ ${Lang.t('st.review')}</button>
        <button class="st-btn ${bm ? 'on bm' : ''}" data-act="bm" data-id="${q.id}">★ ${Lang.t('st.bookmark')}</button>
        ${mine ? `<button class="st-btn" data-act="editq" data-id="${q.id}">✎ ${Lang.t('q.edit')}</button><button class="st-btn" data-act="delq" data-id="${q.id}">🗑 ${Lang.t('q.delete')}</button>` : ''}
      </div>
    </div>
  </article>`;
};

UI.sectionCard = function (s) {
  const st = Model.sectionStats(s);
  const ico = s.icon || (s.title_en || '?').slice(0, 2);
  const soon = st.questions === 0;
  return `<a class="sec-card" href="#/section/${s.id}">
    <div class="sec-ico" style="background:${s.color || 'var(--accent-soft)'};color:${s.ink || 'var(--accent)'}">${esc(ico)}</div>
    <div class="sec-body">
      <div class="spread"><h3>${esc(Model.title(s))}</h3><span class="tiny muted">${st.pct}%</span></div>
      <div class="meta">
        <span>${st.concepts} ${Lang.t('section.concepts')}</span>
        <span>${st.questions} ${Lang.t('section.questions')}</span>
        <span>${soon ? Lang.t('section.soon') : Lang.t('est.skim') + ' ' + fmtMin(Plan.sectionSkim(s)) + ' · ' + Lang.t('est.full') + ' ' + fmtMin(st.minutes)}</span>
      </div>
      ${UI.bar(st.pct)}
    </div>
  </a>`;
};

UI.home = function () {
  const g = Model.globalStats();
  const next = Model.nextConcept();
  const nextSec = next ? Model.section(next.sectionId) : null;
  return `<div class="hero">
    <h2>${Lang.t('home.hello')}</h2>
    <p class="sub">${Lang.t('home.sub')}</p>
    <div class="stats">
      <div class="stat"><b>${g.done}/${g.questions}</b><span>${Lang.t('home.doneQ')}</span></div>
      <div class="stat"><b>${g.pct}%</b><span>${Lang.t('section.progress')}</span></div>
      <div class="stat"><b>${fmtMin(g.remaining)}</b><span>${Lang.t('home.remainingAll')}</span></div>
    </div>
    ${next ? `<div class="row" style="margin-top:14px">
      <a class="btn block" href="#/concept/${next.id}">${Lang.t('home.continue')} · ${esc(Model.title(next))}</a>
    </div>` : ''}
  </div>

  <div class="card" style="margin-top:14px">
    <div class="row" style="align-items:center;justify-content:space-between">
      <div>
        <div class="tiny muted">${Lang.t('review.dueToday')}</div>
        <div style="font-size:30px;font-weight:700;line-height:1.1">${SRS.dueCount()}</div>
      </div>
      <a class="btn" href="#/review">${Lang.t('review.start')}</a>
    </div>
    <div class="tiny muted" style="margin-top:8px">${SRS.weakCount()} ${Lang.t('review.weakCount')} · ${SRS.newCount()} ${Lang.t('review.newLeft')}</div>
  </div>

  <div class="section-title"><h2>${Lang.t('home.quick')}</h2></div>
  <div class="row">
    <a class="btn secondary small" href="#/plan">${Lang.t('plan.make')}</a>
    <a class="btn secondary small" href="#/skim?must=1">${Lang.t('plan.mustOnly')}</a>
    <a class="btn secondary small" href="#/cards">${Lang.t('home.quickCards')}</a>
    <a class="btn secondary small" href="#/mock">${Lang.t('home.quickMock')}</a>
    <a class="btn secondary small" href="#/freq">${Lang.t('home.quickFreq')}</a>
    <a class="btn secondary small" href="#/add">${Lang.t('home.quickAdd')}</a>
    <a class="btn secondary small" href="#/generate">${Lang.t('home.quickGen')}</a>
  </div>

  <div class="section-title"><h2>${Lang.t('home.sections')}</h2><span>${g.concepts} ${Lang.t('common.concepts')}</span></div>
  ${Model.sections().map(UI.sectionCard).join('')}`;
};

UI.sections = function () {
  return `<div class="section-title"><h2>${Lang.t('nav.sections')}</h2></div>` + Model.sections().map(UI.sectionCard).join('');
};

UI.section = function (id) {
  const s = Model.section(id); if (!s) return UI.notFound();
  const st = Model.sectionStats(s);
  const groups = Model.groups(s).map(g => {
    const rows = (g.concepts || []).map(c => {
      const qs = Model.questions(c);
      const done = qs.filter(q => Model.status(q.id) === 'memorized').length;
      const pct = qs.length ? Math.round(done / qs.length * 100) : 0;
      return `<a class="list-row" href="#/concept/${c.id}" style="color:inherit">
        <div style="flex:1;min-width:0">
          <div class="spread"><strong style="font-size:.92rem">${esc(Model.title(c))}</strong><span class="tiny muted">${qs.length ? pct + '%' : Lang.t('section.soon')}</span></div>
          <div class="tiny muted" style="margin:3px 0 6px">${qs.length} ${Lang.t('section.questions')} · ${Lang.t('section.remaining')} ${fmtMin(Model.conceptRemaining(c))}</div>
          ${UI.bar(pct, pct === 100)}
        </div>
      </a>`;
    }).join('');
    return `<div class="card"><div class="spread" style="margin-bottom:4px"><h3 style="font-size:.95rem">${esc(Model.title(g))}</h3><span class="tiny muted">${(g.concepts || []).length}</span></div>${rows}</div>`;
  }).join('');
  return `<div class="card">
    <div class="spread">
      <div><h2 style="font-size:1.05rem">${esc(Model.title(s))}</h2>
      <div class="tiny muted" style="margin-top:3px">${st.concepts} ${Lang.t('section.concepts')} · ${st.questions} ${Lang.t('section.questions')} · ${Lang.t('est.skim')} ${fmtMin(Plan.sectionSkim(s))} · ${Lang.t('est.full')} ${fmtMin(st.minutes)}</div></div>
      <div class="ring" style="--p:${st.pct}"><div>${st.pct}%</div></div>
    </div>
    <div style="margin-top:12px">${UI.bar(st.pct, st.pct === 100)}</div>
    <div class="row" style="margin-top:12px">
      <a class="btn small" href="#/plan">${Lang.t('plan.make')}</a>
      <a class="btn secondary small" href="#/skim?section=${s.id}">${Lang.t('skim.section')}</a>
      <a class="btn secondary small" href="#/skim?section=${s.id}&must=1">${Lang.t('plan.mustOnly')}</a>
      <a class="btn secondary small" href="#/mock?section=${s.id}">${Lang.t('home.quickMock')}</a>
      <button class="btn secondary small" data-act="pdf" data-scope="section" data-id="${s.id}">PDF</button>
    </div>
  </div>
  <div style="margin-top:12px">${groups}</div>`;
};

UI.concept = function (id) {
  const c = Model.concept(id); if (!c) return UI.notFound();
  const qs = Model.questions(c);
  const sec = Model.section(c.sectionId);
  const done = qs.filter(q => Model.status(q.id) === 'memorized').length;
  const pct = qs.length ? Math.round(done / qs.length * 100) : 0;
  const overridden = State.time[c.id] != null;
  const byLevel = ['beginner', 'intermediate', 'advanced'].map(l => {
    const list = qs.filter(q => q.level === l);
    if (!list.length) return '';
    return `<div class="section-title" style="margin-top:16px"><h2 style="font-size:.86rem">${Lang.t('level.' + l)}</h2><span>${list.length}</span></div>` + list.map(q => UI.questionCard(q)).join('');
  }).join('');
  return `<div class="card">
    <div class="spread"><div style="min-width:0">
      <div class="tiny muted">${esc(Model.title(sec))} · ${esc(Model.title({ title_en: c.groupTitle_en, title_ar: c.groupTitle_ar }))}</div>
      <h2 style="font-size:1.08rem;margin-top:4px">${esc(Model.title(c))}</h2>
      <div class="tiny muted" style="margin-top:4px">${qs.length} ${Lang.t('section.questions')} · ${Lang.t('est.skim')} ${fmtMin(Plan.conceptSkimMinutes(c))} · ${Lang.t('est.full')} ${fmtMin(Model.conceptMinutes(c))}</div>
    </div><div class="ring" style="--p:${pct}"><div>${pct}%</div></div></div>
    <div style="margin-top:12px">${UI.bar(pct, pct === 100)}</div>
    <div class="row" style="margin-top:12px">
      <button class="btn secondary small" data-act="edittime" data-id="${c.id}">${Lang.t('concept.editTime')}${overridden ? ' · ' + Lang.t('concept.overrideNote') : ''}</button>
      <button class="btn secondary small" data-act="pdf" data-scope="concept" data-id="${c.id}">PDF</button>
      <a class="btn secondary small" href="#/add?concept=${c.id}">${Lang.t('home.quickAdd')}</a>
      <button class="btn secondary small" data-act="srsConcept" data-id="${c.id}">${Lang.t('review.oralThis')}</button>
      <a class="btn secondary small" href="#/skim?concept=${c.id}">${Lang.t('skim.concept')}</a>
    </div>
  </div>
  ${qs.length ? byLevel : `<div class="empty"><div class="big">•••</div>${Lang.t('concept.noQ')}</div>`}`;
};

UI.notFound = () => `<div class="empty"><div class="big">404</div>404</div>`;

UI.search = function (q, filters) {
  filters = filters || {};
  const query = (q || '').trim().toLowerCase();
  let rows = [];
  if (query) {
    Model.allQuestions().forEach(item => {
      const hay = [item.q.en, item.a.en, item.probe && item.probe.en, Model.explain(item), item.conceptTitle_en, item.conceptTitle_ar, item.sectionTitle_en, item.sectionTitle_ar].join(' ').toLowerCase();
      if (hay.includes(query)) rows.push(item);
    });
  }
  if (filters.level) rows = rows.filter(r => r.level === filters.level);
  if (filters.kind) rows = rows.filter(r => r.kind === filters.kind);
  if (filters.section) rows = rows.filter(r => r.sectionId === filters.section);
  if (filters.status === 'review') rows = rows.filter(r => Model.status(r.id) === 'review');
  if (filters.status === 'memorized') rows = rows.filter(r => Model.status(r.id) === 'memorized');
  if (filters.status === 'bookmark') rows = rows.filter(r => Model.bookmark(r.id));
  if (filters.status === 'mine') rows = rows.filter(r => r.source === 'user');
  if (filters.status === 'weak') rows = rows.filter(r => SRS.isWeak(r.id));
  if (filters.status === 'must') rows = rows.filter(r => Plan.isMust(r));
  const list = rows.slice(0, 120).map(r => `<a class="list-row" href="#/concept/${r.conceptId}" style="color:inherit">
      <div style="flex:1;min-width:0">
        <div class="q-meta">${UI.levelTag(r.level)}${UI.kindTag(r.kind)}<span class="tiny muted">${esc(Model.title({ title_en: r.conceptTitle_en, title_ar: r.conceptTitle_ar }))}</span></div>
        <div style="font-size:.9rem;font-weight:600;margin-top:4px" dir="ltr">${esc(r.q.en)}</div>
      </div></a>`).join('');
  return `<div class="card">
    <input type="text" id="search-input" placeholder="${Lang.t('search.ph')}" value="${esc(q || '')}" autocomplete="off">
    <div class="chips" style="margin-top:10px">
      ${['', 'beginner', 'intermediate', 'advanced'].map(l => `<button class="pill-filter ${filters.level === l ? 'on' : ''}" data-act="sfilter" data-k="level" data-v="${l}">${l ? Lang.t('level.' + l) : Lang.t('common.all')}</button>`).join('')}
    </div>
    <div class="chips" style="margin-top:6px">
      ${['', 'definition', 'understanding', 'application', 'tradeoff'].map(k => `<button class="pill-filter ${filters.kind === k ? 'on' : ''}" data-act="sfilter" data-k="kind" data-v="${k}">${k ? Lang.t('kind.' + k) : Lang.t('common.all')}</button>`).join('')}
    </div>
    <div class="chips" style="margin-top:6px">
      ${['', 'review', 'memorized', 'bookmark', 'mine', 'weak', 'must'].map(s => `<button class="pill-filter ${filters.status === s ? 'on' : ''}" data-act="sfilter" data-k="status" data-v="${s}">${s ? (s === 'mine' ? Lang.t('q.mine') : s === 'weak' ? Lang.t('review.weak') : s === 'must' ? Lang.t('plan.mustOnly') : Lang.t('st.' + s)) : Lang.t('common.all')}</button>`).join('')}
    </div>
  </div>
  <div class="section-title"><h2>${query ? rows.length + ' ' + Lang.t('search.results') : Lang.t('nav.search')}</h2></div>
  ${rows.length ? list : (query ? `<div class="empty">${Lang.t('search.noResults')}</div>` : '')}`;
};

UI.freq = function () {
  const rows = Model.allQuestions().filter(q => (q.freq || 0) >= 4).sort((a, b) => (b.freq || 0) - (a.freq || 0));
  return `<div class="section-title"><h2>${Lang.t('nav.freq')}</h2><span>${rows.length}</span></div>
  ${rows.length ? rows.map(q => `<a class="list-row" href="#/concept/${q.conceptId}" style="color:inherit"><div style="flex:1">
    <div class="q-meta">${UI.levelTag(q.level)}${UI.kindTag(q.kind)}${UI.freqTag(q.freq)}<span class="tiny muted">${esc(q.conceptTitle_ar || q.conceptTitle_en)}</span></div>
    <div style="font-size:.9rem;font-weight:600;margin-top:4px" dir="ltr">${esc(q.q.en)}</div></div></a>`).join('') : `<div class="empty">${Lang.t('common.none')}</div>`}`;
};

UI.progressScreen = function () {
  const g = Model.globalStats();
  const rows = Model.sections().map(s => { const st = Model.sectionStats(s); return `<div class="list-row"><div style="flex:1">
      <div class="spread"><strong style="font-size:.9rem">${esc(Model.title(s))}</strong><span class="tiny muted">${st.done}/${st.questions} · ${fmtMin(st.remaining)}</span></div>
      <div style="margin-top:6px">${UI.bar(st.pct, st.pct === 100)}</div></div></div>`; }).join('');
  const hist = State.mock.slice().reverse().slice(0, 8).map(m => `<div class="list-row"><div style="flex:1">
      <div class="spread"><span style="font-size:.86rem">${new Date(m.ts).toLocaleDateString()} · ${m.count} ${Lang.t('common.questions')}</span><strong>${m.score}%</strong></div>
      <div class="tiny muted">${(m.sections || []).join(' · ')}</div></div></div>`).join('');
  return `<div class="card">
    <div class="spread"><h2 style="font-size:1rem">${Lang.t('progress.title')}</h2><span class="tiny muted">${g.done}/${g.questions}</span></div>
    <div class="stats" style="margin-top:12px">
      <div class="stat"><b>${g.pct}%</b><span>${Lang.t('section.progress')}</span></div>
      <div class="stat"><b>${fmtMin(g.remaining)}</b><span>${Lang.t('home.remaining')}</span></div>
      <div class="stat"><b>${g.review}</b><span>${Lang.t('st.review')}</span></div>
    </div>
  </div>
  <div class="section-title"><h2>${Lang.t('progress.bySection')}</h2></div>
  <div class="card">${rows}</div>
  ${hist ? `<div class="section-title"><h2>${Lang.t('mock.history')}</h2></div><div class="card">${hist}</div>` : ''}
  <div class="row" style="margin-top:14px"><button class="btn danger small" data-act="resetprogress">${Lang.t('progress.reset')}</button></div>`;
};

UI.settings = function () {
  const s = State.settings;
  return `<div class="card">
    <label class="field"><span>${Lang.t('settings.lang')}</span>
      <select data-set="lang"><option value="ar" ${s.lang === 'ar' ? 'selected' : ''}>العربية</option><option value="en" ${s.lang === 'en' ? 'selected' : ''}>English</option></select></label>
    <label class="field"><span>${Lang.t('settings.theme')}</span>
      <select data-set="theme"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>${Lang.t('settings.theme.auto')}</option>
      <option value="light" ${s.theme === 'light' ? 'selected' : ''}>${Lang.t('settings.theme.light')}</option>
      <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>${Lang.t('settings.theme.dark')}</option></select></label>
    <label class="field"><span>${Lang.t('settings.fs')} — ${Math.round(s.fs * 100)}%</span>
      <input type="range" min="85" max="140" step="5" value="${Math.round(s.fs * 100)}" data-set="fs"></label>
  </div>
  <div class="section-title"><h2>${Lang.t('settings.data')}</h2></div>
  <div class="card">
    <div class="row">
      <button class="btn secondary small" data-act="export">${Lang.t('settings.export')}</button>
      <button class="btn secondary small" data-act="import">${Lang.t('settings.import')}</button>
      <button class="btn secondary small" data-act="pdf" data-scope="all">${Lang.t('settings.exportPdf')}</button>
    </div>
    <input type="file" id="import-file" accept="application/json,.json" class="hidden">
    <p class="tiny muted" style="margin-top:10px">${Lang.t('settings.syncNote')}</p>
  </div>
  <div class="section-title"><h2>${Lang.t('settings.about')}</h2></div>
  <div class="card"><p class="small-t" style="margin:0">${Lang.t('about.text')}</p>
    <p class="tiny muted" style="margin:8px 0 0">${Lang.t('settings.version')}: ${esc(CONTENT.meta.version)} · ${esc(CONTENT.meta.updated)}</p></div>`;
};
