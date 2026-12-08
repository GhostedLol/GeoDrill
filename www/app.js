'use strict';
// Geo Drill – learn country names, locations, flags, capitals.

const BY = Object.fromEntries(COUNTRIES.map(c => [c.c, c]));
const GBY = Object.fromEntries(GROUPS.map(g => [g.id, g]));
const ORDER = ['name', 'loc', 'flag', 'cap'];
const SK = {
  name: { i: 'Aa', t: 'Name' },
  loc: { i: '📍', t: 'Map' },
  flag: { i: '🏳️', t: 'Flag' },
  cap: { i: '🏛️', t: 'Capital' },
};
const MASTER = 3;     // correct-in-a-row boxes to count as learned
const SOLID = 10;     // correct-in-a-row to count as mastered: shown rarely
const ACTIVE = 6;     // how many unlearned countries in rotation at once

// ---------- storage ----------
const KEY = 'geodrill.v1';
const DEF = { sel: ['europe'], skills: ['loc', 'flag', 'cap'], ans: 4, labels: false, sound: true, stats: {} };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = { ...DEF }; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
const st = (cc, sk) => S.stats[cc]?.[sk];
const box = (cc, sk) => st(cc, sk)?.b || 0;
function record(cc, sk, ok, hinted) {
  const o = ((S.stats[cc] ||= {})[sk] ||= { b: 0, t: 0, w: 0 });
  o.n ??= o.b; // older saves: no total-correct count yet
  if (ok) { if (!hinted) { o.b = Math.min(o.b + 1, 20); o.n++; } }
  else { o.b = 0; o.w++; }
  o.t = Date.now();
  save();
}

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const flag = (cc, cls = '') => `<img class="flag ${cls}" src="flags/${cc.toLowerCase()}.svg" alt="" draggable="false">`;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = a => a[Math.random() * a.length | 0];
const dist = (a, b) => d3.geoDistance([BY[a].ll[1], BY[a].ll[0]], [BY[b].ll[1], BY[b].ll[0]]);
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/\b(the|saint|st)\b/g, m => m === 'the' ? '' : 'st').replace(/[^a-z]/g, '');
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
  {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// Extra names people type. Short ones (≤3 letters) + ISO alpha-3 codes are exact-match only.
const NICK = {
  US: ['US', 'USA', 'America', 'The States'], GB: ['UK', 'GB', 'Britain'], AU: ['Aus', 'Oz'], NZ: ['NZ'],
  KP: ['NK', 'DPRK'], KR: ['SK', 'ROK', 'Republic of Korea'], AE: ['UAE', 'Emirates'], SA: ['KSA', 'Saudi'],
  CD: ['DRC', 'Congo-Kinshasa'], CF: ['CAR'], ZA: ['RSA'], BA: ['Bosnia', 'BiH'], CZ: ['Czech'], NL: ['Holland', 'NL'],
  VA: ['Vatican', 'Holy See'], VC: ['SVG', 'St Vincent'], KN: ['St Kitts'], TT: ['Trinidad'], AG: ['Antigua'],
  ST: ['Sao Tome'], MK: ['Macedonia'], TR: ['Turkey'], CH: ['Swiss'], DE: ['Ger', 'Deutschland'], CN: ['PRC'],
  TW: ['ROC'], DO: ['Dominican Rep'], GQ: ['Eq Guinea'], PG: ['PNG'], SB: ['Solomons'], LA: ['Lao'],
};
const isAbbr = a => norm(a).length <= 3;
const namesOf = cc => [BY[cc].n, ...BY[cc].alt, ...(NICK[cc] || []).filter(a => !isAbbr(a))];
const abbrOf = cc => [BY[cc].c3, ...(NICK[cc] || []).filter(isAbbr)].filter(Boolean).map(norm);
function typedOk(input, answers, abbrs = []) {
  const x = norm(input);
  if (!x) return false;
  if (abbrs.includes(x)) return true;
  return answers.some(a => { const y = norm(a); return y === x || (y.length >= 5 && lev(x, y) <= (y.length >= 9 ? 2 : 1)); });
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1800);
}
const buzz = ms => { try { navigator.vibrate?.(ms); } catch { } };

// Text-to-speech: native plugin inside the Android app, Web Speech in browsers.
function speak(text) {
  if (!text) return;
  const tts = window.Capacitor?.Plugins?.TextToSpeech;
  if (tts) { tts.stop().catch(() => { }).finally(() => tts.speak({ text, lang: 'en-GB', rate: 0.95 }).catch(() => { })); return; }
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB'; u.rate = 0.95;
  speechSynthesis.speak(u);
}
const sayCountry = (cc, withCap = true) => speak(BY[cc].n + (withCap && BY[cc].cap ? `. Capital: ${BY[cc].cap}.` : '.'));
// Find a country by typed text (name, alt names; optional fuzzy).
// Abbreviations only when asked (default: on submit), so live typing "aus…" can still reach Austria.
function findCountry(text, codes, fuzzy = true, field = 'n', abbr = fuzzy) {
  const x = norm(text);
  if (!x) return null;
  const names = cc => field === 'cap' ? [BY[cc].cap] : namesOf(cc);
  for (const cc of codes) {
    if (names(cc).some(a => norm(a) === x)) return cc;
    if (abbr && field !== 'cap' && abbrOf(cc).includes(x)) return cc;
  }
  if (!fuzzy) return null;
  let best = null, bd = 99;
  for (const cc of codes) {
    for (const a of names(cc)) {
      const y = norm(a);
      if (y.startsWith(x) && x.length >= 3) { const d = y.length - x.length; if (d < bd) { bd = d; best = cc; } continue; }
      if (y.length >= 5) { const d = lev(x, y); if (d <= (y.length >= 9 ? 2 : 1) && d < bd) { bd = d; best = cc; } }
    }
  }
  return best;
}

const selCodes = (sel = S.sel) => [...new Set(sel.flatMap(id => GBY[id]?.codes || []))];
const selName = (sel = S.sel) => sel.map(id => {
  const g = GBY[id]; const p = g.parent && GBY[g.parent];
  if (!p || !/^(Northern|Western|Central|Southern|Eastern|North|West|East|South)$/.test(g.name)) return g.name;
  return p.id === "americas" ? `${g.name} America` : `${g.name} ${p.name}`;
}).join(' + ');
// How often you get it wrong (smoothed: unseen = 0.5), 0..1
const errRate = (cc, sk) => { const o = st(cc, sk); return o ? (o.w + 1) / (o.w + (o.n ?? o.b) + 2) : 0.5; };
const learned = (cc, skills) => skills.every(s => box(cc, s) >= MASTER);
const pct = (codes, skills) => codes.length ? codes.filter(c => learned(c, skills)).length / codes.length : 0;

// ---------- screens ----------
const app = $('#app');
let cur = null; // current screen object with optional destroy()
function show(screen) {
  cur?.destroy?.();
  cur = screen;
  window.scrollTo(0, 0);
}
document.addEventListener('keydown', e => cur?.key?.(e));

// ===== HOME =====
function Home() {
  let miniMap = null;
  const render = () => {
    const codes = selCodes();
    const sk = S.skills;
    const mistakes = codes.filter(c => sk.some(s => st(c, s) && box(c, s) === 0 && st(c, s).w));
    app.innerHTML = `
    <div class="home">
      <header class="top"><div class="logo">${globeSvg}<b>Geo Drill</b></div>
        <span><button class="ghost sm" id="snd" title="Sound">${S.sound ? '🔊' : '🔇'}</button><button class="ghost sm" id="reset" title="Reset progress">↺</button></span></header>

      <button class="regcard" id="region">
        <div class="mini"></div>
        <div class="rc-txt"><b>${esc(selName())}</b><span>${codes.length} countries</span></div>
        <span class="chev">›</span>
      </button>

      <section>
        <h2>Practise</h2>
        <div class="seg skills">
          ${ORDER.map(s => `<button class="${sk.includes(s) ? 'on' : ''}" data-s="${s}"><span class="ic">${SK[s].i}</span>${SK[s].t}</button>`).join('')}
        </div>
        <div class="seg ans">
          ${[[4, '4 choices'], [6, '6 choices'], [0, '⌨ Type']].map(([v, t]) => `<button class="${S.ans === v ? 'on' : ''}" data-a="${v}">${t}</button>`).join('')}
        </div>
      </section>

      <div class="go">
        <div class="bars">${sk.map(s => {
      const p = pct(codes, [s]);
      return `<div class="bar" title="${SK[s].t}"><span>${SK[s].i}</span><div><i style="width:${p * 100}%"></i></div><em>${Math.round(p * 100)}%</em></div>`;
    }).join('')}</div>
        <div class="btns">
          <button class="primary" id="quiz">▶ Quiz</button>
          <button id="explore">📖 Learn</button>
        </div>
        <div class="btns sub">
          <button id="sweep" title="Every country once, highlighted on the map">🎯 Sweep</button>
          <button id="typeall" title="Type every country you know">⌨ Type all</button>
          ${mistakes.length ? `<button id="mist" class="warn" title="Practise mistakes">✗ ${mistakes.length}</button>` : ''}
        </div>
      </div>
    </div>`;

    $('#region').onclick = () => show(Regions());
    miniMap?.destroy();
    miniMap = new GeoMap($('.mini'), { codes, fitGroups: S.sel.map(id => GBY[id]), world: S.sel.includes('world') });
    codes.forEach(c => miniMap.mark(c, 'hl'));
    app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
      const s = b.dataset.s;
      let sk = S.skills.includes(s) ? S.skills.filter(x => x !== s) : [...S.skills, s];
      if (!sk.length) sk = [s];
      S.skills = ORDER.filter(x => sk.includes(x)); save(); render();
    });
    app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { S.ans = +b.dataset.a; save(); render(); });
    $('#quiz').onclick = () => show(Quiz(codes));
    $('#explore').onclick = () => show(Explore(codes));
    if ($('#mist')) $('#mist').onclick = () => show(Quiz(mistakes, 'mistakes'));
    $('#sweep').onclick = () => show(Quiz(codes, 'sweep'));
    $('#typeall').onclick = () => show(TypeAll(codes));
    $('#snd').onclick = () => { S.sound = !S.sound; save(); render(); };
    $('#reset').onclick = () => {
      if (confirm('Reset all progress?')) { S.stats = {}; save(); render(); }
    };
  };
  render();
  return { isHome: true, destroy() { miniMap?.destroy(); }, key: e => { if (e.key === 'Enter') $('#quiz')?.click(); } };
}

// ===== REGION PICKER: continent list, then its parts =====
const CONT_IC = { world: '🌍', europe: '🏰', asia: '🏯', africa: '🦁', americas: '🗽', oceania: '🏝️' };
function Regions(parent = null) {
  const sk = S.skills;
  const rows = parent
    ? [{ ...GBY[parent], name: 'All of ' + GBY[parent].name, all: true }, ...GROUPS.filter(g => g.parent === parent)]
    : GROUPS.filter(g => !g.parent);
  app.innerHTML = `
  <div class="regions-pick">
    <header class="qbar">
      <button class="ghost" id="back">${parent ? '‹' : '✕'}</button>
      <b class="ttl">${parent ? esc(GBY[parent].name) : 'Region'}</b>
    </header>
    <div class="rlist">
      ${rows.map(g => {
        const p = pct(g.codes, sk), hasKids = !parent && GROUPS.some(x => x.parent === g.id);
        const on = S.sel.length === 1 && S.sel[0] === g.id;
        return `<button class="rrow ${on ? 'on' : ''}" data-id="${g.id}" data-kids="${hasKids ? 1 : ''}">
          <span class="ric">${parent ? g.codes.slice(0, 3).map(c => flag(c)).join('') : CONT_IC[g.id] || ''}</span>
          <span class="rt"><b>${esc(g.name)}</b><small>${g.codes.length}</small></span>
          <span class="rp"><i style="width:${p * 100}%"></i></span>
          ${hasKids ? '<span class="chev">›</span>' : ''}
        </button>`;
      }).join('')}
    </div>
  </div>`;
  $('#back').onclick = () => show(parent ? Regions() : Home());
  app.querySelectorAll('.rrow').forEach(b => b.onclick = () => {
    if (b.dataset.kids) return show(Regions(b.dataset.id));
    S.sel = [b.dataset.id]; save(); show(Home());
  });
  return { key: e => { if (e.key === 'Escape') $('#back').click(); } };
}

// ===== QUIZ =====
function Quiz(codes, mode = 'drill') {
  const mistakesOnly = mode === 'mistakes', sweep = mode === 'sweep';
  const skills = S.skills.slice();
  const SS = new Set(skills);
  const attrs = ORDER.filter(a => a === 'name' || SS.has(a) || (sweep && a === 'loc'));
  const sweepQ = sweep ? shuffle(codes.slice()) : null, sweepRes = [];
  if (attrs.length === 1) attrs.push('loc'); // name-only: learn names from the map
  const useMap = attrs.includes('loc');
  const order = shuffle(codes.slice());
  const intro = new Set();
  const due = new Map();
  const recent = [];
  let turn = 0, streak = 0, best = 0, round = null, timer = null, map = null, allDone = pct(codes, skills) === 1;

  const level = cc => Math.min(...skills.map(s => box(cc, s)));
  const seen = cc => skills.some(s => st(cc, s));
  const lastT = cc => Math.max(0, ...skills.map(s => st(cc, s)?.t || 0));
  const hard = cc => Math.max(...skills.map(s => errRate(cc, s))); // worst skill decides
  // learning pool: harder + lower streak = more often
  const wLearn = cc => (0.5 + 2 * hard(cc)) / (1 + level(cc));
  // review pool, 0..1: fresh learns ~1, long streaks fade, mastered (SOLID) very rare
  const wReview = cc => {
    const l = level(cc);
    const f = l >= SOLID ? 0.06 : 1 / Math.sqrt(l - MASTER + 1);
    return f * Math.min(1, 0.4 + 1.5 * hard(cc));
  };
  const pickW = (pool, wf) => {
    const w = pool.map(wf);
    let r = Math.random() * d3.sum(w);
    for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
    return pool[0];
  };

  app.innerHTML = `
  <div class="quiz ${useMap ? 'withmap' : 'nomap'}">
    <header class="qbar">
      <button class="ghost" id="x" aria-label="Close">✕</button>
      <div class="prog"><i></i></div>
      <span class="count"></span>
      <span class="streak"></span>
    </header>
    <div class="stage">
      ${useMap ? `<div class="mapbox"><div class="zbtns"><button data-z="1.6">+</button><button data-z="0.6">−</button><button data-z="0">⤢</button></div></div>` : ''}
      <div class="panel">
        <div class="card"></div>
        <div class="ask"></div>
        <div class="opts"></div>
        <div class="foot">
          <button class="ghost" id="hint">💡</button>
          <button class="primary" id="next" hidden>→</button>
        </div>
      </div>
    </div>
  </div>`;
  $('#x').onclick = () => show(Home());
  const cardEl = $('.card'), askEl = $('.ask'), optsEl = $('.opts'), nextB = $('#next'), hintB = $('#hint');
  nextB.onclick = () => proceed();
  cardEl.onclick = () => { if (round?.finished || round?.wrong) sayCountry(round.cc); };
  hintB.onclick = () => hint();

  const makeMap = () => {
    map?.destroy();
    const fitGroups = S.sel.map(id => GBY[id]);
    map = new GeoMap($('.mapbox'), {
      codes, fitGroups: mistakesOnly ? [] : fitGroups,
      world: !mistakesOnly && S.sel.includes('world'),
      onPick: cc => onMapPick(cc),
    });
  };
  if (useMap) {
    makeMap();
    app.querySelectorAll('[data-z]').forEach(b => b.onclick = () => +b.dataset.z ? map.zoomBy(+b.dataset.z) : map.reset());
  }

  function updateBar() {
    if (sweep) {
      const done = sweepRes.length, good = sweepRes.filter(r => r.ok).length;
      $('.prog i').style.width = (done / codes.length * 100) + '%';
      $('.count').textContent = `${done}/${codes.length}`;
      $('.streak').textContent = done ? `✓${good}` : '';
      return;
    }
    const p = pct(codes, skills);
    $('.prog i').style.width = (p * 100) + '%';
    $('.count').textContent = `${codes.filter(c => learned(c, skills)).length}/${codes.length}`;
    $('.streak').textContent = streak >= 3 ? `🔥${streak}` : '';
    if (p === 1 && !allDone) { allDone = true; toast('✓ All learned! Keep reviewing.'); }
  }

  function pickCountry() {
    turn++;
    if (sweep) return sweepQ.shift();
    const avoid = new Set(recent.slice(-Math.min(3, codes.length - 1)));
    for (const [cc, t] of due) if (t <= turn && !avoid.has(cc)) { due.delete(cc); return cc; }
    const unl = order.filter(c => level(c) < MASTER);
    const active = unl.filter(c => seen(c) || intro.has(c));
    for (const c of unl) { if (active.length >= ACTIVE) break; if (!active.includes(c)) { active.push(c); intro.add(c); } }
    let pool = active.filter(c => !avoid.has(c));
    const rev = codes.filter(c => level(c) >= MASTER && !avoid.has(c));
    if (rev.length) {
      // review chance (up to 20%) shrinks as reviews become mastered
      const avg = d3.mean(rev, wReview);
      if (!pool.length || Math.random() < 0.2 * avg) {
        const now = Date.now();
        const stale = cc => 1 + Math.min(3, (now - lastT(cc)) / 864e5); // longer unseen = more likely, up to 4x
        return pickW(rev, c => wReview(c) * stale(c));
      }
    }
    if (!pool.length) pool = codes.filter(c => !avoid.has(c));
    if (!pool.length) pool = codes;
    return pickW(pool, wLearn);
  }

  function newRound() {
    clearTimeout(timer);
    const cc = pickCountry();
    recent.push(cc);
    // prompt: what you're shown. asked: what you answer, in order.
    let P = sweep ? 'loc' : rnd(attrs);
    if (!sweep && P === 'loc' && !BY[cc].g && Math.random() < 0.7) P = rnd(attrs.filter(a => a !== 'loc')); // tiny islands are poor prompts
    let asked = attrs.filter(a => a !== P);
    if (!sweep && !SS.has('name') && P !== 'name' && asked.length > 1) asked = asked.filter(a => a !== 'name');
    round = { cc, P, asked, i: 0, res: {}, hint: {}, wrong: false };
    if (useMap) {
      map.clear();
      if (P === 'loc') { map.mark(cc, 'hl'); map.focus(cc, { frac: 0.18, maxK: 6 }); }
      else if (map.k > 1.01) map.reset();
    }
    renderCard();
    step();
  }

  const credit = X => SS.has(X) ? X : SS.has(round.P) ? round.P : null;

  function renderCard(full = false) {
    const { cc, P, res } = round, c = BY[cc];
    const known = a => full || a === P || a in res;
    const cls = a => a === P ? 'p' : a in res ? (res[a] ? 'ok' : 'bad') : '';
    const has = a => attrs.includes(a);
    cardEl.innerHTML = `
      ${has('flag') ? `<div class="slot f ${cls('flag')}">${known('flag') ? flag(cc) : '<span class="q">?</span>'}</div>` : ''}
      <div class="txt">
        <div class="slot n ${cls('name')}">${known('name') ? esc(c.n) : '<span class="q">?</span>'}</div>
        ${has('cap') ? `<div class="slot c ${cls('cap')}">🏛️ ${known('cap') ? esc(c.cap) : '<span class="q">?</span>'}</div>` : ''}
      </div>
      ${has('loc') ? `<div class="slot l ${cls('loc')}">${P === 'loc' ? '📍' : known('loc') ? '📍' : '<span class="q">📍</span>'}</div>` : ''}`;
    cardEl.classList.toggle('big', P === 'flag' && !full && !round.i);
  }

  function step() {
    const X = round.asked[round.i];
    round.X = X; round.done = false;
    nextB.hidden = true; hintB.hidden = false; hintB.disabled = false;
    const q = { loc: '📍 Tap it on the map', flag: '🏳️ Which flag?', name: 'Aa Which country?', cap: '🏛️ Capital?' };
    askEl.innerHTML = `<span>${q[X]}</span><small>${round.i + 1}/${round.asked.length}</small>`;
    if (X === 'loc') { optsEl.innerHTML = ''; optsEl.className = 'opts'; return; }
    const typed = !S.ans && (X === 'name' || X === 'cap');
    if (typed) {
      optsEl.className = 'opts typed';
      optsEl.innerHTML = `<form autocomplete="off"><input id="ti" placeholder="${X === 'cap' ? 'Capital' : 'Country'}" autocapitalize="words" spellcheck="false"><button class="primary">✓</button></form><button class="ghost sm" id="skip">?</button>`;
      const f = optsEl.querySelector('form'), ti = $('#ti');
      setTimeout(() => ti.focus(), 50);
      f.onsubmit = e => {
        e.preventDefault();
        const c = BY[round.cc];
        const ok = X === 'cap' ? typedOk(ti.value, [c.cap]) : typedOk(ti.value, namesOf(c.c), abbrOf(c.c));
        ti.disabled = true;
        ti.classList.add(ok ? 'ok' : 'bad');
        if (!ok) ti.value = (ti.value ? ti.value + ' → ' : '') + (X === 'cap' ? c.cap : c.n);
        answer(ok);
      };
      $('#skip').onclick = () => { ti.value = X === 'cap' ? BY[round.cc].cap : BY[round.cc].n; ti.disabled = true; ti.classList.add('bad'); answer(false); };
      return;
    }
    const n = S.ans || 4;
    const ch = choices(round.cc, Math.min(n, Math.max(2, COUNTRIES.length)));
    optsEl.className = 'opts ' + (X === 'flag' ? 'flags' : 'words') + (n === 6 ? ' six' : '');
    optsEl.innerHTML = ch.map((o, i) => `<button data-c="${o}"><kbd>${i + 1}</kbd>${X === 'flag' ? flag(o) : esc(X === 'cap' ? BY[o].cap : BY[o].n)}</button>`).join('');
    optsEl.querySelectorAll('button').forEach(b => b.onclick = () => {
      if (round.done) return;
      const o = b.dataset.c, ok = o === round.cc;
      b.classList.add(ok ? 'ok' : 'bad');
      if (!ok) {
        optsEl.querySelector(`[data-c="${round.cc}"]`).classList.add('ok');
        if (X !== 'name') b.insertAdjacentHTML('beforeend', `<small>${esc(BY[o].n)}</small>`);
        if (useMap) { map.mark(o, 'bad'); map.label(o, BY[o].n, 'bad'); }
      }
      optsEl.querySelectorAll('button').forEach(x => x.disabled = x !== b && !x.classList.contains('ok'));
      answer(ok);
    });
  }

  // Distractors: mostly nearby countries (harder + teaches neighbours), some random.
  function choices(cc, n) {
    let pool = codes.length >= n + 2 ? codes : COUNTRIES.map(c => c.c);
    pool = pool.filter(c => c !== cc && (round.X !== 'cap' || BY[c].cap));
    const near = pool.slice().sort((a, b) => dist(cc, a) - dist(cc, b)).slice(0, n + 3);
    const pick = new Set(shuffle(near).slice(0, Math.ceil((n - 1) / 2)));
    const rest = codes.length >= n + 2 ? pool : pool.slice().sort((a, b) => dist(cc, a) - dist(cc, b)).slice(0, n * 3);
    for (const c of shuffle(rest.slice())) { if (pick.size >= n - 1) break; pick.add(c); }
    return shuffle([cc, ...pick]);
  }

  function onMapPick(cc) {
    if (!round || round.done || round.X !== 'loc') return;
    const ok = cc === round.cc;
    map.mark(round.cc, 'ok');
    if (!ok) { map.mark(cc, 'bad'); map.label(cc, BY[cc].n, 'bad'); map.label(round.cc, BY[round.cc].n, 'ok'); map.focusMany([cc, round.cc]); }
    answer(ok);
  }

  function answer(ok) {
    round.done = true;
    const X = round.X, sk = credit(X);
    round.res[X] = ok;
    if (sk) record(round.cc, sk, ok, round.hint[X]);
    hintB.hidden = true;
    if (ok) { streak++; best = Math.max(best, streak); }
    else { streak = 0; round.wrong = true; if (!sweep) due.set(round.cc, turn + 3); buzz(80); }
    renderCard();
    updateBar();
    if (ok) timer = setTimeout(proceed, X === 'loc' ? 550 : 380);
    else { nextB.hidden = false; nextB.focus({ preventScroll: true }); }
  }

  function proceed() {
    clearTimeout(timer);
    if (!round) return;
    if (round.finished) return (sweep && !sweepQ.length) ? show(Summary(sweepRes)) : newRound();
    if (!round.done) return;
    round.i++;
    if (round.i < round.asked.length) return step();
    // round summary: full card + map
    round.finished = true;
    if (sweep) { sweepRes.push({ cc: round.cc, ok: !round.wrong }); updateBar(); }
    if (S.sound) sayCountry(round.cc, attrs.includes('cap'));
    renderCard(true);
    askEl.innerHTML = round.wrong ? '<span>Remember:</span>' : '<span class="good">✓</span>';
    optsEl.innerHTML = ''; optsEl.className = 'opts';
    if (useMap) {
      map.mark(round.cc, 'ok');
      if (!map.labels.select('text.ok').size()) map.label(round.cc, BY[round.cc].n, 'ok');
      if (round.P !== 'loc' && !round.asked.includes('loc')) map.focus(round.cc, { frac: 0.2, maxK: 6 });
    }
    hintB.hidden = true;
    if (round.wrong) { nextB.hidden = false; nextB.focus({ preventScroll: true }); }
    else timer = setTimeout(proceed, useMap ? 1000 : 750);
  }

  function hint() {
    if (!round || round.done) return;
    const X = round.X;
    round.hint[X] = true;
    hintB.disabled = true;
    if (X === 'loc') return map.hint(round.cc);
    const ti = $('#ti');
    if (ti) {
      const a = X === 'cap' ? BY[round.cc].cap : BY[round.cc].n;
      ti.placeholder = a.slice(0, 2) + a.slice(2).replace(/[^\s-]/g, '·');
      ti.focus();
      return;
    }
    const wrong = shuffle([...optsEl.querySelectorAll('button')].filter(b => b.dataset.c !== round.cc));
    wrong.slice(0, Math.floor(wrong.length / 2) + (wrong.length > 3 ? 1 : 0)).forEach(b => { b.disabled = true; b.classList.add('gone'); });
  }

  updateBar();
  newRound();

  return {
    map: () => map,
    destroy() { clearTimeout(timer); map?.destroy(); },
    resize() { if (useMap) { makeMap(); const r = round; if (r) { if (r.P === 'loc' || r.finished) map.mark(r.cc, r.finished ? 'ok' : 'hl'); } } },
    key(e) {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') return show(Home());
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { if (!nextB.hidden) { e.preventDefault(); proceed(); } return; }
      if (e.key === 'h') return hint();
      const n = +e.key;
      if (n >= 1 && n <= 6) optsEl.querySelectorAll('button[data-c]')[n - 1]?.click();
    },
  };
}

// ===== LEARN (explore) =====
function Explore(codes) {
  let view = 'map', map = null, picked = null;
  const sorted = codes.slice().sort((a, b) => BY[a].n.localeCompare(BY[b].n));
  const allCodes = COUNTRIES.map(c => c.c);
  app.innerHTML = `
  <div class="explore">
    <header class="qbar">
      <button class="ghost" id="x">✕</button>
      <form class="search" autocomplete="off"><input id="find" placeholder="🔍 Search" list="cl" spellcheck="false"><datalist id="cl">${sorted.map(cc => `<option value="${esc(BY[cc].n)}">`).join('')}</datalist></form>
      <div class="seg mini"><button data-v="map" class="on">🗺</button><button data-v="list">☰</button></div>
      <button class="ghost ${S.labels ? 'on' : ''}" id="lbl" title="Show all names">Aa</button>
    </header>
    <div class="ex-map"><div class="mapbox"><div class="zbtns"><button data-z="1.6">+</button><button data-z="0.6">−</button><button data-z="0">⤢</button></div></div>
      <div class="sheet" hidden></div>
      <div class="tip">👆 Tap a country</div>
    </div>
    <div class="ex-list" hidden></div>
  </div>`;
  $('#x').onclick = () => show(Home());
  const sheet = $('.sheet'), tip = $('.tip');

  const dots = cc => `<span class="dots">${S.skills.map(s => `<i class="${box(cc, s) >= SOLID ? 'on solid' : box(cc, s) >= MASTER ? 'on' : box(cc, s) ? 'half' : ''}" title="${SK[s].t}: ${box(cc, s)} in a row">${SK[s].i}</i>`).join('')}</span>`;
  const info = cc => {
    const c = BY[cc];
    return `${flag(cc)}<div class="ti"><b>${esc(c.n)}</b><span>🏛️ ${esc(c.cap)}</span>${dots(cc)}</div>`;
  };
  const makeMap = () => {
    map?.destroy();
    map = new GeoMap($('.ex-map .mapbox'), {
      codes, fitGroups: S.sel.map(id => GBY[id]), world: S.sel.includes('world'),
      onPick: cc => select(cc),
    });
    map.labelAll(S.labels);
    if (picked) { map.mark(picked, 'hl'); if (!S.labels) map.label(picked, BY[picked].n); }
  };
  function select(cc, zoom = false) {
    picked = cc;
    map.clear(); map.mark(cc, 'hl');
    if (!S.labels) map.label(cc, BY[cc].n);
    if (zoom) map.focus(cc, { frac: 0.25, maxK: 8 });
    tip.hidden = true;
    sheet.hidden = false;
    const c = BY[cc];
    const nb = (c.nb || []).filter(x => BY[x]);
    const i = sorted.indexOf(cc);
    sheet.innerHTML = `
      <div class="row">${flag(cc, 'big')}
        <div class="ti"><b>${esc(c.n)}</b><span>🏛️ ${esc(c.cap)}</span>${dots(cc)}</div>
        <button class="ghost say" title="Say it">🔊</button>
      </div>
      ${nb.length ? `<div class="nb">${nb.map(x => `<button data-c="${x}">${flag(x)}${esc(BY[x].n)}</button>`).join('')}</div>` : ''}
      ${i >= 0 ? `<div class="nav"><button data-n="-1">◀</button><span>${i + 1}/${sorted.length}</span><button data-n="1">▶</button></div>` : ''}`;
    sheet.querySelector('.say').onclick = () => sayCountry(cc);
    sheet.querySelectorAll('.nb button').forEach(b => b.onclick = () => select(b.dataset.c, true));
    sheet.querySelectorAll('[data-n]').forEach(b => b.onclick = () => select(sorted[(i + +b.dataset.n + sorted.length) % sorted.length], true));
    if (S.sound) sayCountry(cc);
  }
  makeMap();
  app.querySelectorAll('[data-z]').forEach(b => b.onclick = () => +b.dataset.z ? map.zoomBy(+b.dataset.z) : map.reset());
  $('#lbl').onclick = e => { S.labels = !S.labels; save(); e.currentTarget.classList.toggle('on', S.labels); map.labelAll(S.labels); if (picked) select(picked); };

  // search: country name or capital, region first then whole world
  const find = $('#find');
  const go = fuzzy => {
    const t = find.value;
    const cc = findCountry(t, codes, false) || findCountry(t, codes, false, 'cap') || findCountry(t, allCodes, false)
      || (fuzzy && (findCountry(t, codes) || findCountry(t, codes, true, 'cap') || findCountry(t, allCodes) || findCountry(t, allCodes, true, 'cap')));
    if (!cc) { if (fuzzy) toast('?'); return; }
    find.value = ''; find.blur();
    setView('map'); select(cc, true);
  };
  find.addEventListener('input', () => go(false));
  $('.search').onsubmit = e => { e.preventDefault(); go(true); };

  const list = $('.ex-list');
  list.innerHTML = sorted.map(cc => `<div class="lc" data-c="${cc}">${info(cc)}<button class="ghost say" data-say="${cc}">🔊</button></div>`).join('');
  list.querySelectorAll('.lc').forEach(el => el.onclick = e => {
    if (e.target.closest('.say')) return sayCountry(el.dataset.c);
    setView('map'); select(el.dataset.c, true);
  });

  function setView(v) {
    view = v;
    app.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    $('.ex-map').hidden = v !== 'map'; list.hidden = v !== 'list';
    $('#lbl').hidden = v !== 'map';
  }
  app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => setView(b.dataset.v));

  return {
    map: () => view === 'map' ? map : null,
    destroy() { map?.destroy(); },
    resize() { if (view === 'map') makeMap(); },
    key(e) {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') show(Home());
      if (picked && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) sheet.querySelector(`[data-n="${e.key === 'ArrowRight' ? 1 : -1}"]`)?.click();
    },
  };
}

// ===== SWEEP SUMMARY =====
function Summary(res) {
  const good = res.filter(r => r.ok).length, miss = res.filter(r => !r.ok).map(r => r.cc);
  const p = Math.round(good / res.length * 100);
  app.innerHTML = `
  <div class="summary">
    <div class="score"><b>${good}/${res.length}</b><span>${p === 100 ? '🏆' : p >= 80 ? '⭐' : ''} ${p}%</span></div>
    ${miss.length ? `<h2>✗ Missed</h2><div class="ex-list">${miss.map(cc => `<div class="lc" data-c="${cc}">${flag(cc)}<div class="ti"><b>${esc(BY[cc].n)}</b><span>🏛️ ${esc(BY[cc].cap)}</span></div></div>`).join('')}</div>` : ''}
    <div class="btns">
      ${miss.length ? `<button class="primary" id="again">↺ Missed (${miss.length})</button>` : ''}
      <button id="all">🎯 Again</button>
      <button id="home">⌂</button>
    </div>
  </div>`;
  app.querySelectorAll('.lc').forEach(el => el.onclick = () => sayCountry(el.dataset.c));
  if ($('#again')) $('#again').onclick = () => show(Quiz(miss, 'sweep'));
  $('#all').onclick = () => show(Quiz(res.map(r => r.cc), 'sweep'));
  $('#home').onclick = () => show(Home());
  return { key: e => { if (e.key === 'Escape') show(Home()); } };
}

// ===== TYPE ALL: name every country, the map fills in =====
function TypeAll(codes, field = 'n') {
  const found = new Set();
  let map = null, gaveUp = false, t0 = Date.now(), tick = null;
  app.innerHTML = `
  <div class="quiz withmap typeall">
    <header class="qbar">
      <button class="ghost" id="x">✕</button>
      <div class="seg mini"><button data-f="n" class="${field === 'n' ? 'on' : ''}">Aa</button><button data-f="cap" class="${field === 'cap' ? 'on' : ''}">🏛️</button></div>
      <div class="prog"><i></i></div>
      <span class="count"></span>
      <span class="time"></span>
    </header>
    <div class="stage">
      <div class="mapbox"><div class="zbtns"><button data-z="1.6">+</button><button data-z="0.6">−</button><button data-z="0">⤢</button></div></div>
      <div class="panel">
        <form class="typebox" autocomplete="off"><input id="ti" placeholder="${field === 'cap' ? 'Type capitals…' : 'Type countries…'}" spellcheck="false" autocapitalize="words"></form>
        <div class="last"></div>
        <div class="foot"><button class="ghost" id="give">🏳 Give up</button></div>
      </div>
    </div>
  </div>`;
  $('#x').onclick = () => show(Home());
  app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => show(TypeAll(codes, b.dataset.f)));
  const ti = $('#ti'), last = $('.last');
  const lab = cc => field === 'cap' ? BY[cc].cap : BY[cc].n;
  const makeMap = () => {
    map?.destroy();
    map = new GeoMap($('.mapbox'), {
      codes, fitGroups: S.sel.map(id => GBY[id]), world: S.sel.includes('world'),
      onPick: cc => { if (found.has(cc) || gaveUp) sayCountry(cc); },
    });
    for (const cc of found) { map.mark(cc, 'ok'); map.label(cc, lab(cc), 'ok'); }
    if (gaveUp) for (const cc of codes) if (!found.has(cc)) { map.mark(cc, 'bad'); map.label(cc, lab(cc), 'bad'); }
  };
  makeMap();
  app.querySelectorAll('[data-z]').forEach(b => b.onclick = () => +b.dataset.z ? map.zoomBy(+b.dataset.z) : map.reset());
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const bar = () => {
    $('.prog i').style.width = (found.size / codes.length * 100) + '%';
    $('.count').textContent = `${found.size}/${codes.length}`;
  };
  tick = setInterval(() => { $('.time').textContent = fmt(Date.now() - t0); }, 500);
  bar();
  const left = () => codes.filter(c => !found.has(c));
  const allNames = COUNTRIES.flatMap(c => [...namesOf(c.c).map(norm), ...abbrOf(c.c)]);
  const hit = cc => {
    found.add(cc);
    map.mark(cc, 'ok'); map.label(cc, lab(cc), 'ok');
    ti.value = '';
    last.innerHTML = `<span class="pop">${flag(cc)}${esc(BY[cc].n)}${field === 'cap' ? ' · ' + esc(BY[cc].cap) : ''}</span>`;
    bar();
    if (found.size === codes.length) finish(true);
  };
  ti.addEventListener('input', () => {
    if (gaveUp) return;
    let cc = findCountry(ti.value, left(), false, field);
    const x = norm(ti.value);
    if (!cc && field === 'n' && x) { // abbreviation, unless it could still grow into another name ("us" → "usa", "aus" → "austria")
      const a = left().find(c => abbrOf(c).includes(x));
      if (a && !allNames.some(y => y !== x && y.startsWith(x))) cc = a;
    }
    if (!cc && x.length >= 5) { // unique prefix, e.g. "bosnia", "czech"
      const m = codes.filter(c => (field === 'cap' ? [BY[c].cap] : namesOf(c)).some(a => norm(a).startsWith(x)));
      if (m.length === 1 && !found.has(m[0])) cc = m[0];
    }
    if (cc) hit(cc);
    else if (findCountry(ti.value, [...found], false, field)) { ti.classList.add('dup'); setTimeout(() => ti.classList.remove('dup'), 300); }
  });
  $('.typebox').onsubmit = e => {
    e.preventDefault();
    if (gaveUp) return;
    const cc = findCountry(ti.value, left(), true, field);
    if (cc && (!ti.value.match(/^.{0,3}$/) || (field === 'n' && abbrOf(cc).includes(norm(ti.value))))) hit(cc);
    else { ti.classList.add('bad'); buzz(40); setTimeout(() => ti.classList.remove('bad'), 350); }
  };
  function finish(won) {
    gaveUp = true; clearInterval(tick);
    ti.disabled = true;
    if (!won) for (const cc of left()) { map.mark(cc, 'bad'); map.label(cc, lab(cc), 'bad'); }
    $('.foot').innerHTML = `<span class="res">${won ? '🏆 ' : ''}${found.size}/${codes.length} · ${fmt(Date.now() - t0)}</span><button class="primary" id="again">↺</button>`;
    $('#again').onclick = () => show(TypeAll(codes, field));
    if (won) toast('🏆 All found!');
  }
  $('#give').onclick = () => finish(false);
  setTimeout(() => ti.focus(), 100);
  return {
    map: () => map,
    destroy() { clearInterval(tick); map?.destroy(); },
    resize: makeMap,
    key(e) { if (e.key === 'Escape') show(Home()); },
  };
}

const globeSvg = `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="var(--acc)"/><path d="M9 9c3 1 4 4 7 3s2-4 5-4 3 3 2 5-4 2-4 5 3 3 2 6M6 18c3-1 5 1 6 3s0 4 2 5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;

// Debounced resize: rebuild maps only when the map box really changed size
{
  let h;
  window.addEventListener('resize', () => {
    clearTimeout(h);
    h = setTimeout(() => {
      const mb = document.querySelector('.mapbox:not([hidden])');
      const m = cur?.map?.();
      if (!mb || !m) return;
      if (Math.abs(mb.clientWidth - m.W) > 20 || Math.abs(mb.clientHeight - m.H) > m.H * 0.25) cur.resize?.();
    }, 250);
  });
}

show(Home());

// Android hardware back: go home, exit from home
window.Capacitor?.Plugins?.App?.addListener('backButton', () => {
  if (cur?.isHome) window.Capacitor.Plugins.App.exitApp(); else show(Home());
});

if ('serviceWorker' in navigator && !window.Capacitor && location.protocol.startsWith('http') && location.hostname !== 'localhost') {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
