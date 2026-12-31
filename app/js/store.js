/* store.js — state, persistence, model helpers, time estimates */
const K = {
  settings: 'dni.settings.v1', progress: 'dni.progress.v1', userq: 'dni.userq.v1',
  time: 'dni.time.v1', mock: 'dni.mock.v1', sync: 'dni.sync.v1', srs: 'dni.srs.v1', srsLog: 'dni.srslog.v1', plan: 'dni.plan.v1'
};
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('storage full', e); } }
};

const State = {
  settings: Object.assign({ lang: 'en', theme: 'auto', fs: 1, both: false, syncUrl: '' }, ls.get(K.settings, {})),
  progress: ls.get(K.progress, {}),
  userq: ls.get(K.userq, []),
  time: ls.get(K.time, {}),
  mock: ls.get(K.mock, []),
  srs: ls.get(K.srs, {}),
  srsLog: ls.get(K.srsLog, {}),
  plan: ls.get(K.plan, null),
  qlang: {},      // in-memory per-question language override
  open: {},       // in-memory expanded state
  save() {
    ls.set(K.settings, this.settings); ls.set(K.progress, this.progress);
    ls.set(K.userq, this.userq); ls.set(K.time, this.time); ls.set(K.mock, this.mock);
    ls.set(K.srs, this.srs); ls.set(K.srsLog, this.srsLog); ls.set(K.plan, this.plan);
  },
  saveProgress() { ls.set(K.progress, this.progress); },
  saveUser() { ls.set(K.userq, this.userq); },
  saveTime() { ls.set(K.time, this.time); },
  saveMock() { ls.set(K.mock, this.mock); },
  saveSrs() { ls.set(K.srs, this.srs); ls.set(K.srsLog, this.srsLog); }
};

/* ---------- model ---------- */
const Model = {
  sections() { return CONTENT.sections || []; },
  section(id) { return this.sections().find(s => s.id === id); },
  groups(sec) { return (sec && sec.groups) || []; },
  concepts(sec) { const out = []; this.groups(sec).forEach(g => (g.concepts || []).forEach(c => out.push(Object.assign({ groupId: g.id, groupTitle: g.title_en }, c)))); return out; },
  concept(id) {
    for (const s of this.sections()) for (const g of this.groups(s)) for (const c of (g.concepts || [])) if (c.id === id) return Object.assign({ sectionId: s.id, groupId: g.id, groupTitle_en: g.title_en, groupTitle_ar: g.title_ar }, c);
    return null;
  },
  coreQuestions(concept) { return (concept && concept.questions) || []; },
  userQuestions(conceptId) { return State.userq.filter(q => q.conceptId === conceptId); },
  questions(concept) { return this.coreQuestions(concept).concat(this.userQuestions(concept.id)); },
  allQuestions() {
    const out = [];
    this.sections().forEach(s => this.concepts(s).forEach(c => this.questions(c).forEach(q => out.push(Object.assign({}, q, {
      conceptId: c.id, conceptTitle_en: c.title_en, conceptTitle_ar: c.title_ar, sectionId: s.id, sectionTitle_en: s.title_en, sectionTitle_ar: s.title_ar
    })))));
    return out;
  },
  status(qid) { return (State.progress[qid] || {}).s || 'new'; },
  bookmark(qid) { return !!(State.progress[qid] || {}).bm; },
  setStatus(qid, s) {
    const p = State.progress[qid] || {}; p.s = (p.s === s ? 'new' : s); p.ts = new Date().toISOString();
    p.seen = (p.seen || 0) + 1; State.progress[qid] = p; State.saveProgress();
  },
  toggleBookmark(qid) { const p = State.progress[qid] || {}; p.bm = !p.bm; State.progress[qid] = p; State.saveProgress(); },
  touch(qid) { const p = State.progress[qid] || {}; p.seen = (p.seen || 0) + 1; p.last = new Date().toISOString(); State.progress[qid] = p; State.saveProgress(); },

  /* time estimates (minutes) */
  qMinutes(q) { return q.minutes || (q.level === 'advanced' ? 4 : q.level === 'intermediate' ? 3 : 2); },
  conceptAutoMinutes(c) {
    const qs = this.questions(c);
    const read = c.read_min || Math.max(2, Math.round(qs.length * 0.6));
    return read + qs.reduce((a, q) => a + this.qMinutes(q), 0);
  },
  conceptMinutes(c) { return State.time[c.id] != null ? State.time[c.id] : this.conceptAutoMinutes(c); },
  conceptRemaining(c) {
    const qs = this.questions(c);
    const total = this.conceptMinutes(c);
    if (!qs.length) return 0;
    const auto = this.conceptAutoMinutes(c);
    const doneRatio = qs.filter(q => this.status(q.id) === 'memorized').length / qs.length;
    // scale with the manual override too, so an edited estimate moves the remaining number
    const scaled = total * (auto ? (auto - auto * doneRatio) / auto : 1 - doneRatio);
    return Math.round(scaled);
  },
  sectionStats(s) {
    const cs = this.concepts(s);
    let q = 0, done = 0, mins = 0, rem = 0, withQ = 0;
    cs.forEach(c => {
      const qs = this.questions(c);
      q += qs.length; done += qs.filter(x => this.status(x.id) === 'memorized').length;
      mins += this.conceptMinutes(c); rem += this.conceptRemaining(c);
      if (qs.length) withQ++;
    });
    return { concepts: cs.length, withQ, questions: q, done, minutes: mins, remaining: rem, pct: q ? Math.round(done / q * 100) : 0 };
  },
  globalStats() {
    let q = 0, done = 0, mins = 0, rem = 0, review = 0, bookmarks = 0, concepts = 0, conceptsWithQ = 0;
    this.sections().forEach(s => { const st = this.sectionStats(s); q += st.questions; done += st.done; mins += st.minutes; rem += st.remaining; concepts += st.concepts; conceptsWithQ += st.withQ; });
    Object.values(State.progress).forEach(p => { if (p.s === 'review') review++; if (p.bm) bookmarks++; });
    return { questions: q, done, minutes: mins, remaining: rem, review, bookmarks, concepts, conceptsWithQ, pct: q ? Math.round(done / q * 100) : 0 };
  },
  nextConcept() {
    for (const s of this.sections()) for (const c of this.concepts(s)) {
      const qs = this.questions(c);
      if (qs.length && qs.some(q => this.status(q.id) !== 'memorized')) return Object.assign({ sectionId: s.id }, c);
    }
    return null;
  },
  /* content is English; the Arabic block is an explanation, not a translation */
  txt(obj) { return (obj && (obj.en || obj.ar)) || ''; },
  explain(q) { return (q && q.explain && (q.explain.ar || q.explain.en)) || ''; },
  title(obj) { return (obj.title_en || obj.title_ar || ''); },

  /* user questions */
  upsertUser(q) {
    const i = State.userq.findIndex(x => x.id === q.id);
    if (i >= 0) State.userq[i] = q; else State.userq.push(q);
    State.saveUser();
  },
  deleteUser(id) { State.userq = State.userq.filter(x => x.id !== id); State.saveUser(); },
  newId() { return 'u-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }
};

/* ---------- misc helpers ---------- */
function fmtMin(m) {
  m = Math.max(0, Math.round(m));
  if (m < 60) return m + ' ' + Lang.t('common.min');
  const h = Math.floor(m / 60), r = m % 60;
  return h + ' ' + (h > 1 ? Lang.t('common.hours') : Lang.t('common.hour')) + (r ? ' ' + r + ' ' + Lang.t('common.min') : '');
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function stars(n) { n = n || 0; return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); }
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.add('hidden'), 1900);
}
