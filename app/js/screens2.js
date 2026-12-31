/* screens2.js — flashcards, mock interview, add/edit question, generate-from-text */
const Screens2 = {
  keepFocus: false,
  cardsState: { i: 0, flipped: false, ids: null, onlyReview: false, section: '' },

  pool(onlyReview, section) {
    let qs = Model.allQuestions().filter(q => q.q && q.a);
    if (section) qs = qs.filter(q => q.sectionId === section);
    if (onlyReview) qs = qs.filter(q => Model.status(q.id) === 'review' || Model.status(q.id) === 'new');
    return qs;
  },

  cards() {
    const s = this.cardsState;
    const pool = this.pool(s.onlyReview, s.section);
    if (!s.ids || s.ids.length === 0) s.ids = pool.map(q => q.id);
    const valid = s.ids.map(id => pool.find(q => q.id === id)).filter(Boolean);
    if (!valid.length) {
      return `<div class="empty"><div class="big">🃏</div>${Lang.t('cards.empty')}</div>
      <div class="row" style="justify-content:center">
        <button class="btn secondary small" data-act="cardsToggle">${Lang.t('cards.onlyReview')}</button>
        <button class="btn secondary small" data-act="cardsShuffle">${Lang.t('cards.shuffle')}</button>
      </div>`;
    }
    if (s.i >= valid.length) s.i = 0;
    const q = valid[s.i];
    const lang = State.qlang[q.id] || State.settings.lang;
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    return `<div class="spread"><span class="tiny muted" dir="ltr">${s.i + 1} / ${valid.length}</span>
      <div class="row">
        <button class="pill-filter ${s.onlyReview ? 'on' : ''}" data-act="cardsToggle">${Lang.t('cards.onlyReview')}</button>
        <button class="pill-filter" data-act="cardsShuffle">${Lang.t('cards.shuffle')}</button>
      </div></div>
      <div class="fc-stage">
        <div class="fc ${s.flipped ? 'flipped' : ''}" data-act="cardsFlip">
          <div class="fc-face">
            <div class="q-meta" style="margin-bottom:10px">${UI.levelTag(q.level)}${UI.kindTag(q.kind)}</div>
            <div class="q-text" dir="${dir}">${esc(q.q[lang] || q.q.ar || q.q.en)}</div>
            <div class="tiny muted" style="margin-top:14px">${esc(q.conceptTitle_ar || '')} · ${Lang.t('cards.tap')}</div>
          </div>
          <div class="fc-face back">
            <div class="q-label" style="margin-top:0">${Lang.t('q.answer')}</div>
            <div dir="${dir}" style="font-size:.92rem">${esc(q.a[lang] || q.a.ar || q.a.en).replace(/\n/g, '<br>')}</div>
            ${q.probe ? `<div class="q-label">${Lang.t('q.probe')}</div><div class="q-probe" dir="${dir}">${esc(q.probe[lang] || q.probe.ar || '')}</div>` : ''}
          </div>
        </div>
      </div>
      <div class="row" style="justify-content:center;margin-top:12px">
        <button class="btn secondary small" data-act="cardsPrev">${Lang.t('common.prev')}</button>
        <button class="st-btn" data-act="st" data-id="${q.id}" data-s="memorized">${Lang.t('st.memorized')}</button>
        <button class="st-btn" data-act="st" data-id="${q.id}" data-s="review">${Lang.t('st.review')}</button>
        <button class="btn small" data-act="cardsNext">${Lang.t('common.next')}</button>
      </div>`;
  },

  mock(p) {
    const M = window.MOCK;
    if (M && M.running) return this.mockRun();
    if (M && M.done) return this.mockSummary();
    const sections = Model.sections().filter(s => Model.sectionStats(s).questions > 0);
    const sel = (p && p.section) || (M && M.cfg && M.cfg.sections[0]) || '';
    window.MOCK = window.MOCK || { cfg: { sections: sel ? [sel] : [], count: 10, secs: 90, levels: ['beginner', 'intermediate', 'advanced'] } };
    const cfg = window.MOCK.cfg;
    return `<div class="card">
      <label class="field"><span>${Lang.t('mock.sections')}</span>
        <select id="mock-section"><option value="">${Lang.t('common.all')}</option>
        ${sections.map(s => `<option value="${s.id}" ${cfg.sections[0] === s.id ? 'selected' : ''}>${esc(Model.title(s))}</option>`).join('')}</select></label>
      <div class="grid2">
        <label class="field"><span>${Lang.t('mock.count')}</span><input type="number" id="mock-count" min="3" max="60" value="${cfg.count}"></label>
        <label class="field"><span>${Lang.t('mock.secs')}</span><input type="number" id="mock-secs" min="30" max="600" step="15" value="${cfg.secs}"></label>
      </div>
      <div class="chips" style="margin-bottom:12px">
        ${['beginner', 'intermediate', 'advanced'].map(l => `<button class="pill-filter ${cfg.levels.includes(l) ? 'on' : ''}" data-act="mockLevel" data-v="${l}">${Lang.t('level.' + l)}</button>`).join('')}
      </div>
      <button class="btn block" data-act="mockStart">${Lang.t('mock.start')}</button>
    </div>`;
  },

  mockRun() {
    const M = window.MOCK, q = M.items[M.i];
    const lang = State.qlang[q.id] || State.settings.lang;
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    return `<div class="mock-top">
      <span class="small-t">${Lang.t('mock.question')} ${M.i + 1} ${Lang.t('mock.of')} ${M.items.length}</span>
      <span class="timer ${M.left <= 15 ? 'warn' : ''}" id="mock-timer">${String(Math.floor(M.left / 60)).padStart(2, '0')}:${String(M.left % 60).padStart(2, '0')}</span>
    </div>
    <div class="card">
      <div class="q-meta">${UI.levelTag(q.level)}${UI.kindTag(q.kind)}<span class="tiny muted">${esc(q.conceptTitle_ar || '')}</span></div>
      <div class="q-text" dir="${dir}" style="font-size:1.02rem;margin:10px 0 4px">${esc(q.q[lang] || q.q.ar || q.q.en)}</div>
    </div>
    ${M.revealed ? `<div class="card">
      <div class="q-label" style="margin-top:0">${Lang.t('q.answer')}</div>
      <div dir="${dir}" style="font-size:.92rem">${esc(q.a[lang] || q.a.ar || q.a.en).replace(/\n/g, '<br>')}</div>
      ${q.probe ? `<div class="q-label">${Lang.t('q.probe')}</div><div class="q-probe" dir="${dir}">${esc(q.probe[lang] || q.probe.ar || '')}</div>` : ''}
      ${q.code ? `<div class="q-code"><pre>${esc(q.code.text)}</pre></div>` : ''}
      <div class="q-label">${Lang.t('mock.howGood')}</div>
      <div class="score-grid">
        <button class="score-btn good" data-act="mockScore" data-v="1">${Lang.t('mock.good')}</button>
        <button class="score-btn partial" data-act="mockScore" data-v="0.5">${Lang.t('mock.partial')}</button>
        <button class="score-btn missed" data-act="mockScore" data-v="0">${Lang.t('mock.missed')}</button>
      </div>
    </div>` : `<div class="row" style="margin-top:12px"><button class="btn block" data-act="mockReveal">${Lang.t('mock.reveal')}</button></div>`}`;
  },

  mockSummary() {
    const M = window.MOCK;
    const pct = Math.round(M.score / M.items.length * 100);
    const rows = M.items.map((q, i) => {
      const r = M.results[i];
      const tag = r === 1 ? `<span class="tag beginner">${Lang.t('mock.good')}</span>` : r === 0.5 ? `<span class="tag freq">${Lang.t('mock.partial')}</span>` : `<span class="tag advanced">${Lang.t('mock.missed')}</span>`;
      return `<a class="list-row" href="#/concept/${q.conceptId}" style="color:inherit"><div style="flex:1">
        <div class="q-meta">${tag}${UI.levelTag(q.level)}<span class="tiny muted">${esc(q.conceptTitle_ar || '')}</span></div>
        <div style="font-size:.88rem;margin-top:4px">${esc(q.q.ar || q.q.en)}</div></div></a>`;
    }).join('');
    return `<div class="card" style="text-align:center">
      <div class="ring" style="--p:${pct};margin:0 auto 10px;width:96px;height:96px;flex-basis:96px"><div style="width:78px;height:78px;font-size:1.1rem">${pct}%</div></div>
      <h2 style="font-size:1.05rem">${Lang.t('mock.summary')}</h2>
      <p class="small-t muted" style="margin:6px 0 0">${M.items.length} ${Lang.t('common.questions')} · ${fmtMin(M.spentSec / 60)}</p>
      <div class="row" style="justify-content:center;margin-top:14px">
        <button class="btn" data-act="mockAgain">${Lang.t('mock.again')}</button>
      </div>
    </div>
    <div class="section-title"><h2>${Lang.t('common.all')}</h2></div><div class="card">${rows}</div>`;
  },

  addForm(p) {
    const editing = p && p.edit ? State.userq.find(q => q.id === p.edit) : null;
    const presetConcept = (p && p.concept) || (editing ? editing.conceptId : '');
    const all = [];
    Model.sections().forEach(s => Model.concepts(s).forEach(c => all.push({ c, s })));
    const q = editing || { level: 'intermediate', kind: 'understanding', minutes: 3, freq: 2, q: { en: '', ar: '' }, a: { en: '', ar: '' }, probe: { en: '', ar: '' }, code: null };
    const opts = all.map(x => `<option value="${x.c.id}" ${presetConcept === x.c.id ? 'selected' : ''}>${esc(Model.title(x.s))} → ${esc(Model.title(x.c))}</option>`).join('');
    return `<div class="card">
      <label class="field"><span>${Lang.t('add.concept')}</span><select id="f-concept">${opts}</select></label>
      <div class="grid2">
        <label class="field"><span>${Lang.t('add.level')}</span><select id="f-level">${['beginner', 'intermediate', 'advanced'].map(l => `<option value="${l}" ${q.level === l ? 'selected' : ''}>${Lang.t('level.' + l)}</option>`).join('')}</select></label>
        <label class="field"><span>${Lang.t('add.kind')}</span><select id="f-kind">${['definition', 'understanding', 'application', 'tradeoff'].map(k => `<option value="${k}" ${q.kind === k ? 'selected' : ''}>${Lang.t('kind.' + k)}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>${Lang.t('add.qEn')}</span><textarea id="f-qen" dir="ltr">${esc(q.q.en)}</textarea></label>
      <label class="field"><span>${Lang.t('add.qAr')}</span><textarea id="f-qar" dir="rtl">${esc(q.q.ar)}</textarea></label>
      <label class="field"><span>${Lang.t('add.aEn')}</span><textarea id="f-aen" dir="ltr">${esc(q.a.en)}</textarea></label>
      <label class="field"><span>${Lang.t('add.aAr')}</span><textarea id="f-aar" dir="rtl">${esc(q.a.ar)}</textarea></label>
      <label class="field"><span>${Lang.t('add.pEn')}</span><textarea id="f-pen" dir="ltr" style="min-height:60px">${esc((q.probe && q.probe.en) || '')}</textarea></label>
      <label class="field"><span>${Lang.t('add.pAr')}</span><textarea id="f-par" dir="rtl" style="min-height:60px">${esc((q.probe && q.probe.ar) || '')}</textarea></label>
      <label class="field"><span>${Lang.t('add.code')}</span><textarea id="f-code" dir="ltr" style="min-height:70px">${esc(q.code ? q.code.text : '')}</textarea></label>
      <div class="grid2">
        <label class="field"><span>${Lang.t('add.minutes')}</span><input type="number" id="f-min" min="1" max="20" value="${q.minutes || 3}"></label>
        <label class="field"><span>${Lang.t('q.freq')} (1-5)</span><input type="number" id="f-freq" min="1" max="5" value="${q.freq || 2}"></label>
      </div>
      <div class="row"><button class="btn" data-act="saveQ" data-id="${editing ? editing.id : ''}">${Lang.t('common.save')}</button>
      ${editing ? `<button class="btn danger small" data-act="delq" data-id="${editing.id}">${Lang.t('common.delete')}</button>` : ''}</div>
    </div>`;
  },

  generate() {
    return `<div class="card">
      <p class="small-t muted" style="margin-top:0">${Lang.t('gen.sub')}</p>
      <textarea id="gen-src" placeholder="${Lang.t('gen.ph')}" style="min-height:160px"></textarea>
      <label class="field" style="margin-top:10px"><span>${Lang.t('add.concept')}</span><select id="gen-concept">
        ${Model.sections().map(s => Model.concepts(s).map(c => `<option value="${c.id}">${esc(Model.title(s))} → ${esc(Model.title(c))}</option>`).join('')).join('')}
      </select></label>
      <div class="row"><button class="btn" data-act="genRun">${Lang.t('gen.run')}</button>
      <span class="tiny muted">${Lang.t('gen.engine')}</span></div>
      <p class="tiny muted" style="margin-bottom:0">${Lang.t('gen.aiNote')}</p>
    </div>
    <div id="gen-out"></div>`;
  },

  action(act, el, e) {
    const M = window.MOCK;
    if (act === 'cardsFlip') { this.cardsState.flipped = !this.cardsState.flipped; render(); return; }
    if (act === 'cardsNext') { this.cardsState.i++; this.cardsState.flipped = false; render(); return; }
    if (act === 'cardsPrev') { this.cardsState.i = Math.max(0, this.cardsState.i - 1); this.cardsState.flipped = false; render(); return; }
    if (act === 'cardsShuffle') {
      const ids = this.pool(this.cardsState.onlyReview, this.cardsState.section).map(q => q.id);
      for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      this.cardsState.ids = ids; this.cardsState.i = 0; this.cardsState.flipped = false; render(); return;
    }
    if (act === 'cardsToggle') { this.cardsState.onlyReview = !this.cardsState.onlyReview; this.cardsState.ids = null; this.cardsState.i = 0; render(); return; }
    if (act === 'mockLevel') {
      const l = el.dataset.v, cfg = M.cfg;
      cfg.levels = cfg.levels.includes(l) ? cfg.levels.filter(x => x !== l) : cfg.levels.concat([l]);
      render(); return;
    }
    if (act === 'mockStart') { this.startMock(); return; }
    if (act === 'mockReveal') { M.revealed = true; render(); return; }
    if (act === 'mockScore') { this.scoreMock(Number(el.dataset.v)); return; }
    if (act === 'mockAgain') { window.MOCK = null; render(); return; }
    if (act === 'saveQ') { this.saveQuestion(el.dataset.id); return; }
    if (act === 'genRun') { Gen.run(); return; }
    if (act === 'genSave') { Gen.save(el.dataset.idx); return; }
    if (act === 'genEdit') { Gen.edit(el.dataset.idx); return; }
  },

  startMock() {
    const M = window.MOCK;
    const sec = document.getElementById('mock-section').value;
    const count = parseInt(document.getElementById('mock-count').value, 10) || 10;
    const secs = parseInt(document.getElementById('mock-secs').value, 10) || 90;
    M.cfg = { sections: sec ? [sec] : [], count, secs, levels: M.cfg.levels };
    let pool = Model.allQuestions().filter(q => M.cfg.levels.includes(q.level));
    if (sec) pool = pool.filter(q => q.sectionId === sec);
    if (!pool.length) { toast(Lang.t('mock.needQ')); return; }
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    M.items = pool.slice(0, Math.min(count, pool.length));
    M.i = 0; M.score = 0; M.results = []; M.revealed = false; M.done = false; M.running = true;
    M.spentSec = 0; M.left = secs; M.perQ = secs;
    clearInterval(M.timer);
    M.timer = setInterval(() => {
      M.spentSec++; M.left--;
      const el = document.getElementById('mock-timer');
      if (el) { el.textContent = String(Math.floor(Math.max(0, M.left) / 60)).padStart(2, '0') + ':' + String(Math.max(0, M.left) % 60).padStart(2, '0'); el.classList.toggle('warn', M.left <= 15); }
      if (M.left <= 0) { clearInterval(M.timer); M.revealed = true; render(); }
    }, 1000);
    render();
  },

  scoreMock(v) {
    const M = window.MOCK;
    M.results[M.i] = v; M.score += v;
    Model.setStatus(M.items[M.i].id, v === 1 ? 'memorized' : 'review');
    M.i++; M.revealed = false; M.left = M.perQ;
    if (M.i >= M.items.length) {
      clearInterval(M.timer); M.running = false; M.done = true;
      State.mock.push({ ts: new Date().toISOString(), count: M.items.length, score: Math.round(M.score / M.items.length * 100), sections: M.cfg.sections.length ? M.cfg.sections : ['all'] });
      State.mock = State.mock.slice(-40); State.saveMock();
    }
    render();
  },

  saveQuestion(id) {
    const g = x => (document.getElementById(x) ? document.getElementById(x).value.trim() : '');
    const qen = g('f-qen'), qar = g('f-qar'), aen = g('f-aen'), aar = g('f-aar');
    if ((!qen && !qar) || (!aen && !aar)) { toast(Lang.t('add.needQ')); return; }
    const codeText = g('f-code');
    const q = {
      id: id || Model.newId(),
      conceptId: document.getElementById('f-concept').value,
      level: document.getElementById('f-level').value,
      kind: document.getElementById('f-kind').value,
      minutes: parseInt(g('f-min'), 10) || 3,
      freq: Math.min(5, Math.max(1, parseInt(g('f-freq'), 10) || 2)),
      source: 'user',
      q: { en: qen, ar: qar }, a: { en: aen, ar: aar },
      probe: { en: g('f-pen'), ar: g('f-par') },
      code: codeText ? { lang: 'csharp', text: codeText } : null,
      created: new Date().toISOString()
    };
    Model.upsertUser(q);
    toast(Lang.t('add.saved'));
    location.hash = '#/concept/' + q.conceptId;
  }
};
