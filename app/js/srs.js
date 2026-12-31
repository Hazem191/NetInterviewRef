/* srs.js — spaced repetition, daily review queue, oral practice, weak-question stats */
const SRS = {
  DAY: 86400000,
  GRADES: ['again', 'hard', 'good', 'easy'],

  card(qid) {
    State.srs = State.srs || {};
    let c = State.srs[qid];
    if (!c) {
      c = State.srs[qid] = {
        intervalDays: 0, ease: 2.5, dueAt: null, lastReviewedAt: null,
        reps: 0, lapses: 0, last: null, seen: 0
      };
    }
    return c;
  },
  save() { State.saveSrs(); },

  /* old "memorized" marks become a Good grade so nothing starts as new twice */
  migrate() {
    State.srs = State.srs || {};
    let n = 0;
    Object.keys(State.progress || {}).forEach(qid => {
      const p = State.progress[qid] || {};
      if (p.s !== 'memorized') return;
      if (State.srs[qid] && State.srs[qid].reps) return;
      const when = p.ts ? new Date(p.ts).getTime() : Date.now();
      State.srs[qid] = {
        intervalDays: 1, ease: 2.5,
        dueAt: new Date(when + this.DAY).toISOString(),
        lastReviewedAt: new Date(when).toISOString(),
        reps: 1, lapses: 0, last: 'good', seen: p.seen || 1, migrated: true
      };
      n++;
    });
    if (n) this.save();
    return n;
  },

  isNew(qid) { const c = (State.srs || {})[qid]; return !c || !c.reps; },
  isDue(qid, now) {
    const c = (State.srs || {})[qid];
    if (!c || !c.reps) return false;
    if (!c.dueAt) return true;
    return new Date(c.dueAt).getTime() <= (now || Date.now());
  },
  dueCount() {
    const now = Date.now();
    let n = 0;
    Model.allQuestions().forEach(q => { if (this.isDue(q.id, now)) n++; });
    return n;
  },
  newCount() {
    let n = 0;
    Model.allQuestions().forEach(q => { if (this.isNew(q.id)) n++; });
    return n;
  },
  /* weak: lapses >= 2, or the last grade was Again */
  isWeak(qid) {
    const c = (State.srs || {})[qid];
    if (!c) return false;
    return (c.lapses || 0) >= 2 || c.last === 'again';
  },
  weakCount() {
    let n = 0;
    Model.allQuestions().forEach(q => { if (this.isWeak(q.id)) n++; });
    return n;
  },

  /* SM-2 simplified, per the agreed rules */
  grade(qid, g, seconds) {
    const c = this.card(qid);
    const easeMin = 1.3, easeMax = 2.8, cap = 180;
    c.ease = Math.min(easeMax, Math.max(easeMin, c.ease || 2.5));
    let iv = c.intervalDays || 0;

    if (g === 'again') {
      c.ease = Math.max(easeMin, c.ease - 0.2);
      iv = 1;
      c.lapses = (c.lapses || 0) + 1;
    } else if (g === 'hard') {
      iv = iv ? iv * 1.2 : 1;
    } else if (g === 'good') {
      iv = iv ? iv * c.ease : 1;
    } else if (g === 'easy') {
      c.ease = Math.min(easeMax, c.ease + 0.05);
      iv = iv ? iv * c.ease * 1.3 : 2;
    }

    iv = Math.max(1, Math.min(cap, Math.round(iv)));
    c.intervalDays = iv;
    c.ease = Math.round(c.ease * 100) / 100;
    c.reps = (c.reps || 0) + 1;
    c.seen = (c.seen || 0) + 1;
    c.last = g;
    c.lastReviewedAt = new Date().toISOString();
    c.dueAt = new Date(Date.now() + iv * this.DAY).toISOString();
    this.save();

    /* keep the old memorized/review marks meaningful: a pass counts as memorized */
    const p = State.progress[qid] || {};
    if (g === 'again') p.s = 'review';
    else p.s = 'memorized';
    p.seen = (p.seen || 0) + 1;
    p.ts = new Date().toISOString();
    State.progress[qid] = p;
    State.saveProgress();

    /* daily log for the stats screen */
    State.srsLog = State.srsLog || {};
    const day = this.today();
    const row = State.srsLog[day] || { reviews: 0, seconds: 0, again: 0 };
    row.reviews += 1;
    row.seconds += (seconds || 0);
    if (g === 'again') row.again += 1;
    State.srsLog[day] = row;
    this.save();
    return c;
  },

  today() { return new Date().toISOString().slice(0, 10); },

  /* ---------- queue ---------- */
  settings() {
    return Object.assign({ dailyCap: 20, oralSecs: 90 }, State.settings || {});
  },

  buildQueue(opts) {
    opts = opts || {};
    const now = Date.now();
    const all = Model.allQuestions();
    const due = all.filter(q => this.isDue(q.id, now));
    const fresh = all.filter(q => this.isNew(q.id));
    const weak = all.filter(q => this.isWeak(q.id));

    let picked = [];
    if (opts.scope === 'weak') {
      picked = weak.slice();
    } else if (opts.scope === 'concept') {
      picked = all.filter(q => q.conceptId === opts.conceptId);
    } else {
      const cap = Math.max(1, opts.cap || this.settings().dailyCap);
      picked = due.slice();
      if (picked.length < cap) picked = picked.concat(fresh.slice(0, cap - picked.length));
      /* if nothing is due and nothing is new, fall back to the weakest questions */
      if (!picked.length) picked = weak.slice(0, cap);
    }
    /* weakest first inside the queue so hard items land early */
    picked.sort((a, b) => {
      const ca = (State.srs || {})[a.id] || {}, cb = (State.srs || {})[b.id] || {};
      const sa = (ca.lapses || 0) * 10 + (ca.last === 'again' ? 5 : 0);
      const sb = (cb.lapses || 0) * 10 + (cb.last === 'again' ? 5 : 0);
      if (sa !== sb) return sb - sa;
      const da = ca.dueAt ? new Date(ca.dueAt).getTime() : 0;
      const db = cb.dueAt ? new Date(cb.dueAt).getTime() : 0;
      return da - db;
    });
    return picked.slice(0, opts.max || 200);
  },

  session: null,

  start(opts) {
    opts = opts || {};
    const ids = this.buildQueue(opts).map(q => q.id);
    if (!ids.length) { toast(Lang.t('review.empty')); return false; }
    this.session = {
      ids, i: 0, shown: false, oral: !!opts.oral, startedAt: Date.now(),
      results: [], qStart: Date.now(), timer: null, secsLeft: 0
    };
    if (opts.oral) this.startTimer();
    return true;
  },

  startTimer() {
    const s = this.session;
    if (!s) return;
    const secs = Math.max(30, Math.min(180, Number(this.settings().oralSecs) || 90));
    s.secsLeft = secs;
    clearInterval(s.timer);
    s.timer = setInterval(() => {
      if (!SRS.session) { clearInterval(s.timer); return; }
      SRS.session.secsLeft -= 1;
      const el = document.getElementById('srs-timer');
      if (el) el.textContent = SRS.session.secsLeft > 0 ? SRS.session.secsLeft + 's' : Lang.t('review.timeUp');
      if (SRS.session.secsLeft <= 0) { clearInterval(s.timer); }
    }, 1000);
  },

  stopTimer() { if (this.session && this.session.timer) clearInterval(this.session.timer); },

  current() {
    const s = this.session;
    if (!s) return null;
    const id = s.ids[s.i];
    const q = Model.allQuestions().find(x => x.id === id);
    return q || null;
  },

  reveal() { if (this.session) this.session.shown = true; },

  answer(g) {
    const s = this.session;
    if (!s) return;
    const q = this.current();
    if (!q) return;
    const secs = Math.round((Date.now() - s.qStart) / 1000);
    this.grade(q.id, g, secs);
    s.results.push({ id: q.id, g, secs });
    s.i += 1;
    s.shown = false;
    s.qStart = Date.now();
    if (s.i >= s.ids.length) { this.stopTimer(); }
    else if (s.oral) this.startTimer();
  },

  finish() {
    const s = this.session;
    this.stopTimer();
    if (!s) return null;
    const total = s.results.length;
    const good = s.results.filter(r => r.g !== 'again').length;
    const secs = Math.round((Date.now() - s.startedAt) / 1000);
    const out = { total, good, accuracy: total ? Math.round(good / total * 100) : 0, secs, results: s.results };
    State.mock = State.mock || [];
    this.session = null;
    return out;
  },

  /* ---------- stats ---------- */
  stats() {
    const log = State.srsLog || {};
    const today = log[this.today()] || { reviews: 0, seconds: 0, again: 0 };
    const days = Object.keys(log).sort();
    /* streak: consecutive days ending today or yesterday */
    let streak = 0;
    let cursor = new Date();
    for (let i = 0; i < 400; i++) {
      const key = cursor.toISOString().slice(0, 10);
      if (log[key] && log[key].reviews > 0) { streak++; cursor = new Date(cursor.getTime() - this.DAY); }
      else if (i === 0) { cursor = new Date(cursor.getTime() - this.DAY); }
      else break;
    }
    let secs = 0, reviews = 0;
    Object.values(log).forEach(r => { secs += r.seconds || 0; reviews += r.reviews || 0; });

    const byConcept = [];
    Model.sections().forEach(sec => Model.concepts(sec).forEach(c => {
      const qs = Model.questions(c);
      if (!qs.length) return;
      let lapses = 0, reps = 0, done = 0;
      qs.forEach(q => {
        const card = (State.srs || {})[q.id];
        if (card) { lapses += card.lapses || 0; reps += card.reps || 0; }
        if (!this.isNew(q.id)) done++;
      });
      byConcept.push({
        id: c.id, title: Model.title(c), sectionId: sec.id, questions: qs.length,
        lapses, reps, done, rate: reps ? lapses / reps : 0
      });
    }));
    const started = byConcept.filter(c => c.reps > 0);
    const weakest = started.slice().sort((a, b) => b.rate - a.rate || b.lapses - a.lapses).slice(0, 5);
    const strongest = started.slice().sort((a, b) => a.rate - b.rate || b.reps - a.reps).slice(0, 5);

    return {
      due: this.dueCount(), fresh: this.newCount(), weak: this.weakCount(),
      reviewsToday: today.reviews, secondsToday: today.seconds,
      avgSecs: reviews ? Math.round(secs / reviews) : 0,
      streak, totalReviews: reviews, daysStudied: days.length,
      weakest, strongest
    };
  },

  /* ---------- screens ---------- */
  screenReview() {
    const st = this.stats();
    const cap = this.settings().dailyCap;
    const oral = this.settings().oralSecs;
    return `<div class="card">
      <div class="row" style="align-items:center;justify-content:space-between">
        <div>
          <div class="tiny muted">${Lang.t('review.dueToday')}</div>
          <div style="font-size:34px;font-weight:700;line-height:1.1">${st.due}</div>
        </div>
        <div style="text-align:right">
          <div class="tiny muted">${Lang.t('review.newLeft')}</div>
          <div style="font-size:20px;font-weight:600">${st.fresh}</div>
        </div>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn block" data-act="srsStart">${Lang.t('review.start')}</button>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="btn secondary small" data-act="srsStartOral">${Lang.t('review.startOral')}</button>
        <button class="btn secondary small" data-act="srsStartWeak">${Lang.t('review.startWeak')} (${st.weak})</button>
      </div>
    </div>

    <div class="section-title"><h2>${Lang.t('review.settings')}</h2></div>
    <div class="card">
      <label class="field"><span>${Lang.t('review.cap')} — ${cap}</span>
        <input type="range" min="5" max="80" step="5" value="${cap}" data-set="dailyCap"></label>
      <label class="field"><span>${Lang.t('review.oralSecs')} — ${oral}s</span>
        <input type="range" min="30" max="180" step="15" value="${oral}" data-set="oralSecs"></label>
      <p class="tiny muted" style="margin:0">${Lang.t('review.capNote')}</p>
    </div>

    <div class="section-title"><h2>${Lang.t('review.stats')}</h2></div>
    <div class="card">
      <div class="stats">
        <div class="stat"><b>${st.reviewsToday}</b><span>${Lang.t('review.todayReviews')}</span></div>
        <div class="stat"><b>${st.streak}</b><span>${Lang.t('home.streak')}</span></div>
        <div class="stat"><b>${st.avgSecs}s</b><span>${Lang.t('review.avgSecs')}</span></div>
      </div>
      <div class="stats" style="margin-top:10px">
        <div class="stat"><b>${st.weak}</b><span>${Lang.t('review.weakCount')}</span></div>
        <div class="stat"><b>${st.totalReviews}</b><span>${Lang.t('review.totalReviews')}</span></div>
        <div class="stat"><b>${st.daysStudied}</b><span>${Lang.t('review.daysStudied')}</span></div>
      </div>
    </div>

    <div class="section-title"><h2>${Lang.t('review.weakest')}</h2></div>
    <div class="card">${st.weakest.length ? st.weakest.map(c => `<a class="list-row" href="#/concept/${c.id}" style="color:inherit">
        <div style="flex:1"><div style="font-weight:600">${esc(c.title)}</div>
        <div class="tiny muted">${c.lapses} ${Lang.t('review.lapses')} · ${c.reps} ${Lang.t('review.reps')}</div></div>
        <div class="tiny">${Math.round(c.rate * 100)}%</div></a>`).join('') : `<p class="small-t" style="margin:0">${Lang.t('review.noStats')}</p>`}</div>

    <div class="section-title"><h2>${Lang.t('review.strongest')}</h2></div>
    <div class="card">${st.strongest.length ? st.strongest.map(c => `<a class="list-row" href="#/concept/${c.id}" style="color:inherit">
        <div style="flex:1"><div style="font-weight:600">${esc(c.title)}</div>
        <div class="tiny muted">${c.lapses} ${Lang.t('review.lapses')} · ${c.reps} ${Lang.t('review.reps')}</div></div>
        <div class="tiny">${Math.round(c.rate * 100)}%</div></a>`).join('') : `<p class="small-t" style="margin:0">${Lang.t('review.noStats')}</p>`}</div>`;
  },

  screenSession() {
    const s = this.session;
    if (!s) return `<div class="card"><p class="small-t">${Lang.t('review.noSession')}</p>
      <a class="btn block" href="#/review">${Lang.t('review.backToReview')}</a></div>`;

    if (s.i >= s.ids.length) {
      const good = s.results.filter(r => r.g !== 'again').length;
      const total = s.results.length;
      const secs = Math.round((Date.now() - s.startedAt) / 1000);
      return `<div class="card">
        <h2 style="margin:0 0 8px">${Lang.t('review.summary')}</h2>
        <div class="stats">
          <div class="stat"><b>${total}</b><span>${Lang.t('common.questions')}</span></div>
          <div class="stat"><b>${total ? Math.round(good / total * 100) : 0}%</b><span>${Lang.t('review.accuracy')}</span></div>
          <div class="stat"><b>${fmtSecs(secs)}</b><span>${Lang.t('review.time')}</span></div>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="btn block" data-act="srsFinish">${Lang.t('review.finish')}</button>
        </div>
      </div>`;
    }

    const q = this.current();
    if (!q) return `<div class="card"><p class="small-t">${Lang.t('review.noSession')}</p></div>`;
    const pct = Math.round(s.i / s.ids.length * 100);
    const card = (State.srs || {})[q.id] || {};
    const head = `<div class="card">
      <div class="row" style="justify-content:space-between;align-items:center">
        <div class="tiny muted">${s.i + 1} ${Lang.t('mock.of')} ${s.ids.length}</div>
        <div class="tiny muted">${s.oral ? `<span id="srs-timer">${s.secsLeft > 0 ? s.secsLeft + 's' : Lang.t('review.timeUp')}</span>` : ''}
          ${card.intervalDays ? '· ' + card.intervalDays + 'd' : '· ' + Lang.t('review.newCard')}</div>
      </div>
      ${UI.bar(pct)}
      <div class="tiny muted" style="margin-top:10px">${esc(q.conceptTitle_en || '')}</div>
      <h3 style="margin:6px 0 0;line-height:1.35">${esc(Model.txt(q.q))}</h3>
    </div>`;

    if (!s.shown) {
      return head + `<div class="row"><button class="btn block" data-act="srsShow">${Lang.t('common.showAnswer')}</button></div>`;
    }

    return head + `<div class="card">
        <div class="tiny muted">${Lang.t('q.answer')}</div>
        <p class="small-t" style="margin:6px 0 0">${esc(Model.txt(q.a))}</p>
        ${Model.txt(q.probe) ? `<div class="tiny muted" style="margin-top:10px">${Lang.t('q.probe')}</div>
          <p class="small-t" style="margin:4px 0 0">${esc(Model.txt(q.probe))}</p>` : ''}
        ${Model.explain(q) ? `<div class="q-explain">${esc(Model.explain(q))}</div>` : ''}
      </div>
      <div class="card">
        <div class="tiny muted" style="margin-bottom:8px">${Lang.t('review.howWasIt')}</div>
        <div class="row">
          <button class="score-btn missed" data-act="srsGrade" data-v="again">${Lang.t('review.again')}</button>
          <button class="score-btn partial" data-act="srsGrade" data-v="hard">${Lang.t('review.hard')}</button>
          <button class="score-btn good" data-act="srsGrade" data-v="good">${Lang.t('review.good')}</button>
          <button class="score-btn good" data-act="srsGrade" data-v="easy">${Lang.t('review.easy')}</button>
        </div>
      </div>`;
  },

  action(act, el) {
    if (act === 'srsStart') { if (this.start({})) Router.go('#/session'); return true; }
    if (act === 'srsStartOral') { if (this.start({ oral: true })) Router.go('#/session?oral=1'); return true; }
    if (act === 'srsStartWeak') { if (this.start({ scope: 'weak' })) Router.go('#/session?weak=1'); return true; }
    if (act === 'srsShow') { this.reveal(); render(); return true; }
    if (act === 'srsGrade') { this.answer(el.dataset.v); render(); return true; }
    if (act === 'srsFinish') { this.finish(); Router.go('#/review'); return true; }
    if (act === 'srsConcept') {
      const id = el.dataset.id;
      if (this.start({ scope: 'concept', conceptId: id, max: 20 })) Router.go('#/session?concept=' + encodeURIComponent(id));
      return true;
    }
    return false;
  }
};

function fmtSecs(s) {
  s = Math.max(0, Math.round(s));
  const m = Math.floor(s / 60), r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}
