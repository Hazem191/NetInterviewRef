/* gen.js — local question generator (offline, no key).
   It never invents technical facts: questions come from templates, answers come from the pasted text. */
const Gen = {
  out: [],
  srcLang: 'en',

  isArabic(s) { return /[\u0600-\u06FF]/.test(s); },

  clean(s) { return s.replace(/\s+/g, ' ').trim(); },

  parse(text) {
    const lines = text.split(/\r?\n/);
    const blocks = [];
    let cur = null;
    const push = () => { if (cur && (cur.body.trim() || cur.title)) blocks.push(cur); cur = null; };
    for (const raw of lines) {
      const line = raw.replace(/\t/g, '    ');
      const t = line.trim();
      if (!t) { continue; }
      const isHeading = /^#{1,6}\s+/.test(t) ||
        /^(\d+[.)]|[A-Z][.)]|[-*•])\s+/.test(t) && t.length < 90 && !/[.!?]$/.test(t) ||
        (t.length < 70 && !/[.:;،؛]$/.test(t) && !/^[{}()<>]/.test(t) && !/[=<>+\-*/]{1,}\s*[^;]*;/.test(t) && t.split(' ').length <= 8);
      const isCode = /[;{}]\s*$/.test(t) || /^\s{2,}\S/.test(line) || /^(public|private|class|var|int|string|using|SELECT|FROM|WHERE|CREATE|namespace|async|await|return)\b/i.test(t);
      if (isCode) {
        if (!cur || cur.type !== 'code') { push(); cur = { type: 'code', title: '', body: '' }; }
        cur.body += line + '\n';
        continue;
      }
      if (isHeading) {
        push(); cur = { type: 'section', title: t.replace(/^#{1,6}\s+/, '').replace(/^(\d+[.)]|[-*•])\s+/, '').trim(), body: '' };
        continue;
      }
      if (!cur) { cur = { type: 'text', title: '', body: '' }; }
      cur.body += t + ' ';
    }
    push();
    return blocks;
  },

  sentences(body) {
    return body.split(/(?<=[.!?؟])\s+/).map(s => this.clean(s)).filter(s => s.length > 25);
  },

  /* extract "X is Y" style definitions */
  defs(blocks) {
    const out = [];
    blocks.forEach(b => {
      if (b.type === 'code') return;
      const sents = this.sentences(b.body);
      sents.forEach(s => {
        const en = s.match(/^([A-Z][\w\s.<>()\/-]{2,45}?)\s+(?:is|are|means|refers to|represents|allows|happens when)\s+(.{20,})$/);
        const ar = s.match(/^(.{2,45}?)\s+(?:هو|هي|معناها|يعني|بمعنى|بيحصل لما|بيسمح)\s+(.{15,})$/);
        if (en) out.push({ term: this.clean(en[1]), def: this.clean(en[2]), src: 'en' });
        else if (ar) out.push({ term: this.clean(ar[1]), def: this.clean(ar[2]), src: 'ar' });
      });
    });
    return out;
  },

  qTemplates(kind, level, term) {
    const t = {
      definition: {
        en: [`What is ${term}, and what problem does it solve?`],
        ar: [`إيه هو ${term}، وبيحل أنهي مشكلة؟`]
      },
      understanding: {
        en: [`Why does ${term} behave this way? Explain what happens internally.`,
             `What would change if ${term} were removed or used differently here?`],
        ar: [`ليه ${term} بيشتغل بالطريقة دي؟ اشرح اللي بيحصل جوّه.`,
             `إيه اللي هيحصل لو شيلنا ${term} أو استخدمناه بشكل مختلف؟`]
      },
      application: {
        en: [`Here's a real scenario: ${term} is used in a production path. What would you check first, and how would you debug it?`,
             `Write or reason about a small example using ${term}. What is the output and why?`],
        ar: [`سيناريو حقيقي: ${term} مستخدم في مسار production. هتفحص إيه الأول وإزاي تعمل debugging؟`,
             `اكتب أو حلّل مثال صغير بيستخدم ${term}. الناتج إيه وليه؟`]
      },
      tradeoff: {
        en: [`When would you NOT use ${term}, and what do you pay for using it?`,
             `Compare ${term} with its usual alternative. When does each win?`],
        ar: [`إمتى ما تستخدمش ${term}، وإيه الثمن اللي بتدفعه؟`,
             `قارن ${term} بالبديل المعتاد. كل واحد بيكسب إمتى؟`]
      }
    };
    return t[kind] || t.understanding;
  },

  probe(kind) {
    const p = {
      definition: { en: 'Precision of the definition and whether the candidate connects it to a concrete problem, not a memorized line.', ar: 'دقة التعريف، وهل بيربطه بمشكلة حقيقية ولا بيسمّع كلام محفوظ.' },
      understanding: { en: 'Causal reasoning: can they explain the mechanism and predict behaviour, not just name it?', ar: 'تفكير سببي: يقدر يشرح الميكانيزم ويتوقع السلوك، مش مجرد يسمّي الحاجة؟' },
      application: { en: 'Hands-on judgement: do they know where to look, which tool to use, and what evidence they need?', ar: 'حكم عملي: عارف يبص فين، ويستخدم أنهي أداة، ويحتاج أنهي دليل؟' },
      tradeoff: { en: 'Engineering maturity: awareness of cost, alternatives, and the conditions that flip the decision.', ar: 'نضج هندسي: إدراك التكلفة والبدائل والظروف اللي بتقلب القرار.' }
    };
    return p[kind] || p.understanding;
  },

  build(text) {
    const blocks = this.parse(text);
    this.srcLang = this.isArabic(text) ? 'ar' : 'en';
    const out = [];
    const defs = this.defs(blocks);
    const add = (term, kind, level, answerSrc, codeSrc) => {
      const tpl = this.qTemplates(kind, level, term);
      const lang = this.srcLang;
      const answer = answerSrc || '';
      const item = {
        term, kind, level,
        minutes: kind === 'tradeoff' ? 4 : kind === 'application' ? 4 : 3,
        freq: kind === 'understanding' ? 3 : 2,
        q: { en: tpl.en[0], ar: tpl.ar[0] },
        a: { en: lang === 'en' ? answer : '', ar: lang === 'ar' ? answer : '' },
        probe: this.probe(kind),
        code: codeSrc ? { lang: 'csharp', text: codeSrc } : null,
        sel: true
      };
      out.push(item);
      if (tpl.en[1] && kind !== 'definition') {
        out.push(Object.assign({}, item, { q: { en: tpl.en[1], ar: tpl.ar[1] }, sel: false }));
      }
    };

    // 1) definitions found in the text
    defs.slice(0, 14).forEach(d => add(d.term, 'definition', 'beginner', d.def));

    // 2) headings: full set of kinds per heading
    const headings = blocks.filter(b => b.type === 'section').map(b => ({ term: b.title, body: this.sentences(b.body).slice(0, 3).join(' ') }));
    headings.slice(0, 12).forEach(h => {
      add(h.term, 'understanding', 'intermediate', h.body);
      add(h.term, 'application', 'intermediate', h.body);
      add(h.term, 'tradeoff', 'advanced', h.body);
    });

    // 3) code blocks
    const codes = blocks.filter(b => b.type === 'code' && b.body.trim().length > 40).slice(0, 4);
    codes.forEach((c, i) => {
      out.push({
        term: 'code sample ' + (i + 1), kind: 'application', level: 'advanced', minutes: 5, freq: 2,
        q: { en: 'Read this code: what does it do, what is wrong or risky in it, and how would you fix it?',
             ar: 'اقرا الكود ده: بيعمل إيه، فيه إيه غلط أو خطر، وهتصلحه إزاي؟' },
        a: { en: '', ar: '' }, probe: this.probe('application'),
        code: { lang: 'csharp', text: c.body.trim() }, sel: true
      });
    });

    if (!out.length) {
      // fallback: treat the whole text as one topic
      const firstLine = this.clean((text.split(/\r?\n/).find(l => l.trim()) || 'topic')).slice(0, 60);
      add(firstLine, 'understanding', 'intermediate', this.sentences(text).slice(0, 3).join(' '));
    }
    return out;
  },

  run() {
    const src = (document.getElementById('gen-src') || {}).value || '';
    const conceptId = (document.getElementById('gen-concept') || {}).value || '';
    if (!src.trim()) { toast(Lang.t('gen.none')); return; }
    this.out = this.build(src).map(o => Object.assign(o, { conceptId }));
    this.renderOut();
  },

  renderOut() {
    const host = document.getElementById('gen-out');
    if (!host) return;
    if (!this.out.length) { host.innerHTML = `<div class="empty">${Lang.t('gen.none')}</div>`; return; }
    host.innerHTML = `<div class="section-title"><h2>${Lang.t('gen.suggestions')}</h2><span>${this.out.length}</span></div>
      ${this.out.map((o, i) => `<div class="card">
        <div class="spread" style="align-items:flex-start">
          <div class="q-meta">${UI.levelTag(o.level)}${UI.kindTag(o.kind)}<span class="tiny muted">${o.minutes} ${Lang.t('common.min')}</span></div>
          <input type="checkbox" data-act="genSel" data-idx="${i}" ${o.sel ? 'checked' : ''} style="width:20px;height:20px">
        </div>
        <div class="q-text" dir="rtl" style="margin-top:8px">${esc(o.q.ar)}</div>
        <div class="q-text small-t muted" dir="ltr" style="font-weight:600">${esc(o.q.en)}</div>
        ${o.a.ar || o.a.en ? `<div class="q-label">${Lang.t('q.answer')}</div><div class="small-t">${esc(o.a.ar || o.a.en)}</div>` : `<div class="tiny muted" style="margin-top:6px">✎ ${Lang.t('common.edit')} — ${Lang.t('add.aAr')}</div>`}
        ${o.code ? `<div class="q-code"><pre>${esc(o.code.text.slice(0, 400))}</pre></div>` : ''}
        <div class="row" style="margin-top:10px"><button class="btn secondary small" data-act="genEdit" data-idx="${i}">✎ ${Lang.t('common.edit')}</button></div>
      </div>`).join('')}
      <button class="btn block" data-act="genSave">${Lang.t('gen.saveSel')}</button>`;
  },

  edit(i) {
    const o = this.out[i];
    const v = prompt('AR question', o.q.ar); if (v !== null) o.q.ar = v;
    const v2 = prompt('EN question', o.q.en); if (v2 !== null) o.q.en = v2;
    const v3 = prompt('AR answer', o.a.ar); if (v3 !== null) o.a.ar = v3;
    const v4 = prompt('EN answer', o.a.en); if (v4 !== null) o.a.en = v4;
    this.renderOut();
  },

  save() {
    const sel = document.querySelectorAll('[data-act="genSel"]');
    let n = 0;
    sel.forEach(cb => {
      const i = Number(cb.dataset.idx);
      if (!cb.checked) return;
      const o = this.out[i];
      Model.upsertUser({
        id: Model.newId(), conceptId: o.conceptId, level: o.level, kind: o.kind, minutes: o.minutes, freq: o.freq,
        source: 'user', q: o.q, a: o.a, probe: o.probe, code: o.code, created: new Date().toISOString()
      });
      n++;
    });
    toast(n + ' ' + Lang.t('gen.saved'));
    if (n) location.hash = '#/concept/' + this.out[0].conceptId;
  }
};
