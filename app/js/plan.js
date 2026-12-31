/* plan.js — study plan (1–2 days), must-know priority, and skim mode */
const Plan = {
  skimSecs(q) {
    const k = q && q.kind;
    if (k === 'definition') return 20;
    if (k === 'understanding') return 40;
    return 60; /* application + tradeoff */
  },
  conceptSkimMinutes(c) {
    const qs = Model.questions(c);
    const read = c.read_min || Math.max(2, Math.round(qs.length * 0.5));
    const secs = qs.reduce((a, q) => a + this.skimSecs(q), 0);
    return Math.round(read + secs / 60);
  },
  sectionSkim(s) {
    return Model.concepts(s).reduce((a, c) => a + this.conceptSkimMinutes(c), 0);
  },
  conceptSkimRemaining(c) {
    const qs = Model.questions(c);
    if (!qs.length) return 0;
    const total = this.conceptSkimMinutes(c);
    const done = qs.filter(q => Model.status(q.id) === 'memorized').length / qs.length;
    return Math.round(total * (1 - done));
  },
  isMust(q) { return (q.freq || 0) >= 4; },
  mustCount(concept) { return Model.questions(concept).filter(q => this.isMust(q)).length; },

  /* ---------- plan ---------- */
  get() { return State.plan || null; },
  save() { State.save(); },

  create(sectionId, days, hours) {
    days = Math.max(1, Math.min(2, Number(days) || 1));
    hours = Math.max(0.5, Math.min(12, Number(hours) || 4));
    const sec = Model.section(sectionId);
    if (!sec) return null;
    const concepts = Model.concepts(sec).filter(c => Model.questions(c).length);
    /* must-know-heavy concepts first */
    const scored = concepts.map(c => {
      const qs = Model.questions(c);
      const must = qs.filter(q => this.isMust(q)).length;
      return { c, score: qs.length ? must / qs.length : 0, mins: this.conceptSkimMinutes(c) };
    }).sort((a, b) => b.score - a.score || b.mins - a.mins);

    const total = scored.reduce((a, x) => a + x.mins, 0);
    const capacity = hours * 60;
    const perDay = Math.min(capacity, Math.ceil(total / days));
    const daysList = Array.from({ length: days }, () => ({ concepts: [], minutes: 0 }));
    let d = 0;
    scored.forEach(x => {
      const last = d >= days - 1;
      if (!last && daysList[d].minutes > 0 && daysList[d].minutes + x.mins > perDay) d += 1;
      daysList[d].concepts.push(x.c.id);
      daysList[d].minutes += x.mins;
    });

    State.plan = {
      sectionId, days, hours, createdAt: new Date().toISOString(),
      dayOverride: null, daysList, totalMinutes: total
    };
    this.save();
    return State.plan;
  },

  dayIndex() {
    const p = this.get();
    if (!p) return 0;
    if (p.dayOverride != null) return Math.max(0, Math.min(p.days - 1, p.dayOverride));
    const start = new Date(p.createdAt);
    const today = new Date();
    const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
    const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const diff = Math.round((b - a) / 86400000);
    return Math.max(0, Math.min(p.days - 1, diff));
  },

  setDay(i) { const p = this.get(); if (!p) return; p.dayOverride = i; this.save(); },

  dayConcepts(i) {
    const p = this.get();
    if (!p || !p.daysList[i]) return [];
    return p.daysList[i].concepts.map(id => Model.concept(id)).filter(Boolean);
  },

  dayStats(i) {
    const cs = this.dayConcepts(i);
    let qs = 0, done = 0, must = 0, mins = 0;
    cs.forEach(c => {
      const list = Model.questions(c);
      qs += list.length;
      done += list.filter(q => Model.status(q.id) === 'memorized').length;
      must += list.filter(q => this.isMust(q)).length;
      mins += this.conceptSkimMinutes(c);
    });
    return { concepts: cs.length, questions: qs, done, must, minutes: mins, pct: qs ? Math.round(done / qs * 100) : 0 };
  },

  dayQuestionIds(i, mustOnly) {
    const out = [];
    this.dayConcepts(i).forEach(c => {
      const list = Model.questions(c).filter(q => !mustOnly || this.isMust(q));
      list.slice().sort((a, b) => (b.freq || 0) - (a.freq || 0)).forEach(q => out.push(q.id));
    });
    return out;
  },

  clear() { State.plan = null; this.save(); },

  /* ---------- skim session ---------- */
  skim: null,

  startSkim(ids, title) {
    if (!ids || !ids.length) { toast(Lang.t('skim.empty')); return false; }
    this.skim = { ids, i: 0, more: false, title: title || '' };
    return true;
  },

  skimQuestion() {
    if (!this.skim) return null;
    const id = this.skim.ids[this.skim.i];
    return Model.allQuestions().find(q => q.id === id) || null;
  },

  skimNext(step) {
    const s = this.skim;
    if (!s) return;
    s.i = Math.max(0, Math.min(s.ids.length - 1, s.i + (step || 1)));
    s.more = false;
    if (Model.status(s.ids[s.i]) === 'new') Model.touch(s.ids[s.i]);
    render();
  },

  skimIdsFromParams(p) {
    p = p || {};
    if (p.day != null && this.get()) return this.dayQuestionIds(this.dayIndex(), p.must === '1');
    if (p.concept) {
      const c = Model.concept(p.concept);
      return c ? Model.questions(c).map(q => q.id) : [];
    }
    if (p.section) {
      const sec = Model.section(p.section);
      if (!sec) return [];
      const ids = [];
      Model.concepts(sec).forEach(c => Model.questions(c).forEach(q => { if (p.must !== '1' || this.isMust(q)) ids.push(q.id); }));
      return ids;
    }
    if (p.must === '1') return Model.allQuestions().filter(q => this.isMust(q)).map(q => q.id);
    return [];
  },

  /* ---------- screens ---------- */
  screenPlan() {
    const p = this.get();
    const secs = Model.sections();
    const sectionOpts = secs.map(s => `<option value="${s.id}" ${p && p.sectionId === s.id ? 'selected' : ''}>${esc(Model.title(s))}</option>`).join('');

    let setup = `<div class="card">
      <h2 style="margin:0 0 10px">${Lang.t('plan.make')}</h2>
      <label class="field"><span>${Lang.t('plan.section')}</span><select id="plan-section">${sectionOpts}</select></label>
      <label class="field"><span>${Lang.t('plan.days')}</span><select id="plan-days">
        <option value="1" ${p && p.days === 1 ? 'selected' : ''}>1</option>
        <option value="2" ${!p || p.days === 2 ? 'selected' : ''}>2</option></select></label>
      <label class="field"><span>${Lang.t('plan.hours')}</span><input id="plan-hours" type="number" min="0.5" max="12" step="0.5" value="${p ? p.hours : 4}"></label>
      <button class="btn block" data-act="planCreate">${Lang.t('plan.create')}</button>
      <p class="tiny muted" style="margin:10px 0 0">${Lang.t('plan.note')}</p>
    </div>`;

    if (!p) return setup;

    const sec = Model.section(p.sectionId);
    const di = this.dayIndex();
    const ds = this.dayStats(di);
    const dayList = p.daysList.map((d, i) => {
      const st = this.dayStats(i);
      const names = this.dayConcepts(i).slice(0, 3).map(c => esc(Model.title(c))).join(' · ');
      return `<div class="card" style="margin-bottom:10px">
        <div class="row" style="justify-content:space-between;align-items:center">
          <div><div style="font-weight:700">${Lang.t('plan.day')} ${i + 1}${i === di ? ' · ' + Lang.t('plan.today') : ''}</div>
          <div class="tiny muted">${st.concepts} ${Lang.t('common.concepts')} · ${st.questions} ${Lang.t('section.questions')} · ${fmtMin(st.minutes)} · ${st.must} ${Lang.t('plan.must')}</div></div>
          <div class="tiny">${st.pct}%</div>
        </div>
        ${UI.bar(st.pct)}
        <div class="tiny muted" style="margin-top:8px">${names}${this.dayConcepts(i).length > 3 ? ' …' : ''}</div>
        <div class="row" style="margin-top:10px">
          <button class="btn secondary small" data-act="planDay" data-v="${i}">${i === di ? Lang.t('plan.setToday') : Lang.t('plan.makeToday')}</button>
          <button class="btn secondary small" data-act="planSkim" data-v="${i}">${Lang.t('skim.start')}</button>
        </div>
      </div>`;
    }).join('');

    return `<div class="card">
      <div class="row" style="justify-content:space-between;align-items:center">
        <div>
          <div class="tiny muted">${esc(Model.title(sec))} · ${p.days} ${Lang.t('plan.daysUnit')} · ${p.hours}${Lang.t('plan.hoursUnit')}</div>
          <h2 style="margin:4px 0 0">${Lang.t('plan.today')} · ${Lang.t('plan.day')} ${di + 1}</h2>
        </div>
        <div class="tiny">${ds.pct}%</div>
      </div>
      ${UI.bar(ds.pct)}
      <div class="stats" style="margin-top:12px">
        <div class="stat"><b>${ds.concepts}</b><span>${Lang.t('common.concepts')}</span></div>
        <div class="stat"><b>${ds.questions}</b><span>${Lang.t('section.questions')}</span></div>
        <div class="stat"><b>${fmtMin(ds.minutes)}</b><span>${Lang.t('plan.skimTime')}</span></div>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn block" data-act="planSkim" data-v="${di}">${Lang.t('skim.startToday')}</button>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="btn secondary small" data-act="planMust" data-v="${di}">${Lang.t('plan.mustOnly')} (${ds.must})</button>
        <a class="btn secondary small" href="#/session">${Lang.t('review.start')}</a>
      </div>
    </div>
    <div class="section-title"><h2>${Lang.t('plan.daysTitle')}</h2></div>
    ${dayList}
    <div class="row"><button class="btn secondary small" data-act="planClear">${Lang.t('plan.clear')}</button></div>
    ${setup}`;
  },

  screenSkim() {
    const s = this.skim;
    if (!s) {
      const ids = this.skimIdsFromParams(Screens._params || {});
      if (ids.length) this.startSkim(ids);
    }
    if (!this.skim) return `<div class="card"><p class="small-t">${Lang.t('skim.empty')}</p>
      <a class="btn block" href="#/plan">${Lang.t('plan.make')}</a></div>`;

    const q = this.skimQuestion();
    if (!q) return `<div class="card"><p class="small-t">${Lang.t('skim.empty')}</p></div>`;
    const i = this.skim.i, total = this.skim.ids.length;
    const pct = Math.round((i + 1) / total * 100);
    const answer = Model.txt(q.a);
    /* first two sentences = the core answer */
    const core = answer.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
    const more = this.skim.more;

    return `<div class="card">
      <div class="row" style="justify-content:space-between;align-items:center">
        <div class="tiny muted">${i + 1} ${Lang.t('mock.of')} ${total}</div>
        <div class="tiny muted">${this.isMust(q) ? '★'.repeat(q.freq || 0) : ''}</div>
      </div>
      ${UI.bar(pct)}
      <div class="tiny muted" style="margin-top:10px">${esc(q.conceptTitle_en || '')}</div>
      <h3 style="margin:6px 0 0;line-height:1.35">${esc(Model.txt(q.q))}</h3>
    </div>
    <div class="card">
      <div class="tiny muted">${Lang.t('skim.core')}</div>
      <p class="small-t" style="margin:6px 0 0">${esc(core)}</p>
      ${Model.explain(q) ? `<div class="q-explain">${esc(Model.explain(q))}</div>` : ''}
      ${more ? `${Model.txt(q.probe) ? `<div class="tiny muted" style="margin-top:12px">${Lang.t('q.probe')}</div>
          <p class="small-t" style="margin:4px 0 0">${esc(Model.txt(q.probe))}</p>` : ''}
        ${q.code ? `<pre class="code">${esc(q.code)}</pre>` : ''}
        ${answer.length > core.length ? `<div class="tiny muted" style="margin-top:12px">${Lang.t('q.answer')}</div>
          <p class="small-t" style="margin:4px 0 0">${esc(answer)}</p>` : ''}` : ''}
      <div class="row" style="margin-top:12px">
        <button class="btn secondary small" data-act="skimMore">${more ? Lang.t('skim.less') : Lang.t('skim.more')}</button>
        <button class="btn secondary small" data-act="skimKnown">${Lang.t('skim.known')}</button>
      </div>
    </div>
    <div class="row">
      <button class="btn secondary" data-act="skimPrev" ${i === 0 ? 'disabled' : ''}>${Lang.t('common.prev')}</button>
      <button class="btn block" data-act="skimNext">${i >= total - 1 ? Lang.t('skim.done') : Lang.t('common.next')}</button>
    </div>`;
  },

  action(act, el) {
    if (act === 'planCreate') {
      const sec = document.getElementById('plan-section');
      const days = document.getElementById('plan-days');
      const hours = document.getElementById('plan-hours');
      if (!sec) return true;
      this.create(sec.value, days ? days.value : 1, hours ? hours.value : 4);
      render();
      return true;
    }
    if (act === 'planDay' || act === 'planMakeToday') { this.setDay(Number(el.dataset.v)); render(); return true; }
    if (act === 'planSkim') {
      const i = Number(el.dataset.v);
      if (this.startSkim(this.dayQuestionIds(i), Lang.t('plan.day') + ' ' + (i + 1))) Router.go('#/skim');
      return true;
    }
    if (act === 'planMust') {
      const i = Number(el.dataset.v);
      if (this.startSkim(this.dayQuestionIds(i, true), Lang.t('plan.mustOnly'))) Router.go('#/skim');
      return true;
    }
    if (act === 'planClear') { if (confirm(Lang.t('plan.clearAsk'))) { this.clear(); render(); } return true; }
    if (act === 'skimMore') { if (this.skim) { this.skim.more = !this.skim.more; render(); } return true; }
    if (act === 'skimKnown') {
      const q = this.skimQuestion();
      if (q) { Model.setStatus(q.id, 'memorized'); if (Model.status(q.id) !== 'memorized') Model.setStatus(q.id, 'memorized'); }
      this.skimNext(1);
      return true;
    }
    if (act === 'skimNext') { this.skimNext(1); return true; }
    if (act === 'skimPrev') { this.skimNext(-1); return true; }
    return false;
  }
};
