'use strict';
// Geo Drill – learn country names, locations, flags, capitals.

const BY = Object.fromEntries(COUNTRIES.map(c => [c.c, c]));
const GBY = Object.fromEntries(GROUPS.map(g => [g.id, g]));
const ORDER = ['name', 'loc', 'flag', 'cap'];
const SK = { name: 'Name', loc: 'Map', flag: 'Flag', cap: 'Capital' };
const MASTER = 3;     // correct-in-a-row boxes to count as learned
const ACTIVE = 6;     // how many unlearned countries in rotation at once

// ---------- storage ----------
const KEY = 'geodrill.v1';
const DEF = { sel: ['europe'], skills: ['loc', 'flag', 'cap'], ans: 4, labels: false, sound: true, stats: {} };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = { ...DEF }; }
S.sel = (S.sel || []).filter(id => GBY[id]);
if (!S.sel.length) S.sel = DEF.sel.slice();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
const st = (cc, sk) => S.stats[cc]?.[sk];
const box = (cc, sk) => st(cc, sk)?.b || 0;
function record(cc, sk, ok, hinted) {
  const o = ((S.stats[cc] ||= {})[sk] ||= { b: 0, t: 0, w: 0 });
  if (ok) { if (!hinted) o.b = Math.min(o.b + 1, 6); }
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
const nCountries = n => `${n} ${n === 1 ? 'country' : 'countries'}`;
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
function typedOk(input, answers) {
  const x = norm(input);
  if (!x) return false;
  return answers.some(a => { const y = norm(a); return y === x || (y.length >= 5 && lev(x, y) <= (y.length >= 9 ? 2 : 1)); });
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 1800);
}
const buzz = ms => { try { navigator.vibrate?.(ms); } catch { } };

// Line icons (24px grid, stroke = currentColor)
const svgI = (d, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  close: svgI('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: svgI('<path d="M15 5l-7 7 7 7"/>'),
  chev: svgI('<path d="M9 5l7 7-7 7"/>', 'chev'),
  plus: svgI('<path d="M12 5v14M5 12h14"/>'),
  minus: svgI('<path d="M5 12h14"/>'),
  fit: svgI('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  sound: svgI('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>'),
  mute: svgI('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>'),
  reset: svgI('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>'),
  pin: svgI('<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>', 'pin'),
  check: svgI('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'tick'),
  search: svgI('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  next: svgI('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};
const zoomBtns = `<div class="zbtns"><button class="icon" data-z="1.6" aria-label="Zoom in">${IC.plus}</button><button class="icon" data-z="0.6" aria-label="Zoom out">${IC.minus}</button><button class="icon" data-z="0" aria-label="Fit">${IC.fit}</button></div>`;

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
function findCountry(text, codes, fuzzy = true, field = 'n') {
  const x = norm(text);
  if (!x) return null;
  for (const cc of codes) {
    const c = BY[cc];
    const names = field === 'cap' ? [c.cap] : [c.n, ...c.alt];
    if (names.some(a => norm(a) === x)) return cc;
  }
  if (!fuzzy) return null;
  let best = null, bd = 99;
  for (const cc of codes) {
    const c = BY[cc];
    for (const a of field === 'cap' ? [c.cap] : [c.n, ...c.alt]) {
      const y = norm(a);
      if (y.startsWith(x) && x.length >= 3) { const d = y.length - x.length; if (d < bd) { bd = d; best = cc; } continue; }
      if (y.length >= 5) { const d = lev(x, y); if (d <= (y.length >= 9 ? 2 : 1) && d < bd) { bd = d; best = cc; } }
    }
  }
  return best;
}

// Long-press (and right-click) handler. Swallows the click that follows a hold.
function onHold(el, fn, ms = 420) {
  let t = null, x0 = 0, y0 = 0, fired = false;
  const cancel = () => { clearTimeout(t); t = null; el.classList.remove('pressing'); };
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    fired = false; x0 = e.clientX; y0 = e.clientY;
    cancel(); el.classList.add('pressing');
    t = setTimeout(() => { t = null; fired = true; el.classList.remove('pressing'); buzz(20); fn(); }, ms);
  });
  el.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, cancel);
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (t) cancel(); else if (fired) return;
    fired = true; fn();
  });
  el.addEventListener('click', e => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}

const groupLabel = id => {
  const g = GBY[id]; const p = g.parent && GBY[g.parent];
  if (!p || !/^(Northern|Western|Central|Southern|Eastern|North|West|East|South)$/.test(g.name)) return g.name;
  return p.id === 'americas' ? `${g.name} America` : `${g.name} ${p.name}`;
};
const sortSel = sel => GROUPS.map(g => g.id).filter(id => sel.includes(id));
const selCodes = (sel = S.sel) => [...new Set(sel.flatMap(id => GBY[id]?.codes || []))];
const selName = (sel = S.sel) => {
  const n = sel.map(groupLabel);
  return n.length <= 2 ? n.join(' + ') : `${n[0]}, ${n[1]} + ${n.length - 2} more`;
};
const learned = (cc, skills) => skills.every(s => box(cc, s) >= MASTER);
const nLearned = (codes, skills) => codes.filter(c => learned(c, skills)).length;
const pct = (codes, skills) => codes.length ? nLearned(codes, skills) / codes.length : 0;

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
  pickDraft = null;
  const render = () => {
    const codes = selCodes();
    const sk = S.skills;
    const mistakes = codes.filter(c => sk.some(s => st(c, s) && box(c, s) === 0 && st(c, s).w));
    app.innerHTML = `
    <div class="home">
      <header class="top">
        <div class="logo">${globeSvg}<span>Geo Drill</span></div>
        <div class="tools">
          <button class="icon" id="snd" aria-label="${S.sound ? 'Mute' : 'Unmute'}" title="${S.sound ? 'Sound on' : 'Sound off'}">${S.sound ? IC.sound : IC.mute}</button>
          <button class="icon" id="reset" aria-label="Reset progress" title="Reset progress">${IC.reset}</button>
        </div>
      </header>

      <button class="regcard" id="region">
        <div class="mini"></div>
        <div class="rc-txt">
          <small>${S.sel.length > 1 ? `${S.sel.length} regions` : 'Region'}</small>
          <b>${esc(selName())}</b>
          <span>${nCountries(codes.length)} · ${nLearned(codes, sk)} learned</span>
        </div>
        ${IC.chev}
      </button>

      <h2>Practise</h2>
      <div class="seg skills">
        ${ORDER.map(s => {
          const p = Math.round(pct(codes, [s]) * 100);
          return `<button class="${sk.includes(s) ? 'on' : ''}" data-s="${s}" aria-pressed="${sk.includes(s)}">
            <span>${SK[s]}</span><small>${p}%</small><i style="width:${p}%"></i></button>`;
        }).join('')}
      </div>

      <h2>Answer with</h2>
      <div class="seg ans">
        ${[[4, '4 choices'], [6, '6 choices'], [0, 'Typing']].map(([v, t]) => `<button class="${S.ans === v ? 'on' : ''}" data-a="${v}" aria-pressed="${S.ans === v}">${t}</button>`).join('')}
      </div>

      <h2>More ways to practise</h2>
      <div class="modes">
        <button id="explore"><span><b>Study</b><small>Browse the map, flags and capitals</small></span>${IC.chev}</button>
        <button id="sweep"><span><b>Sweep</b><small>Every country once, scored at the end</small></span>${IC.chev}</button>
        <button id="typeall"><span><b>Name them all</b><small>Type every country you can remember</small></span>${IC.chev}</button>
        ${mistakes.length ? `<button id="mist" class="warn"><span><b>Review mistakes</b><small>${nCountries(mistakes.length)} you got wrong</small></span>${IC.chev}</button>` : ''}
      </div>

      <div class="go"><button class="primary big" id="quiz">Start quiz</button></div>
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
      if (confirm('Reset all progress? This clears every score on this device.')) { S.stats = {}; save(); render(); }
    };
  };
  render();
  return { isHome: true, destroy() { miniMap?.destroy(); }, key: e => { if (e.key === 'Enter' && e.target === document.body) $('#quiz')?.click(); } };
}

// ===== REGION PICKER =====
// Tap = use that region. Hold (or right-click) = start picking several; then taps toggle.
// The draft survives moving between the continent list and its parts.
let pickDraft = null;
const ancestors = id => { const a = []; for (let g = GBY[id]; g?.parent; g = GBY[g.parent]) a.push(g.parent); return a; };
function toggleDraft(id) {
  const d = pickDraft;
  if (d.has(id)) { d.delete(id); return; }
  if (id === 'world') d.clear(); else d.delete('world');
  // a region and its own parent/child would be redundant: keep the one just picked
  for (const x of [...d]) if (ancestors(x).includes(id) || ancestors(id).includes(x)) d.delete(x);
  d.add(id);
}
function Regions(parent = null) {
  const kidsOf = id => GROUPS.filter(g => g.parent === id);
  const rows = parent
    ? [{ ...GBY[parent], name: 'All of ' + GBY[parent].name }, ...kidsOf(parent)]
    : GROUPS.filter(g => !g.parent);
  app.innerHTML = `
  <div class="regions-pick">
    <header class="qbar">
      <button class="icon" id="back" aria-label="Back">${parent ? IC.back : IC.close}</button>
      <b class="ttl"></b>
      <button class="ghost sm" id="cancel">Cancel</button>
    </header>
    <p class="note">Tip: hold a region to select several.</p>
    <div class="rlist">
      ${rows.map(g => {
        const kids = !parent && kidsOf(g.id).length > 0;
        const n = nLearned(g.codes, S.skills);
        return `<div class="rrow" data-id="${g.id}">
          <button class="rmain" data-id="${g.id}" data-kids="${kids ? 1 : ''}">
            <span class="box">${IC.check}</span>
            <span class="ric">${g.codes.slice(0, 3).map(c => flag(c)).join('')}</span>
            <span class="rt"><b>${esc(g.name)}</b><small>${nCountries(g.codes.length)}${n ? ` · ${n} learned` : ''}<em></em></small>
              ${n ? `<span class="rp"><i style="width:${n / g.codes.length * 100}%"></i></span>` : ''}</span>
          </button>
          ${kids ? `<button class="rgo icon" data-go="${g.id}" aria-label="Open ${esc(g.name)}">${IC.chev}</button>` : ''}
        </div>`;
      }).join('')}
    </div>
    <div class="go pickbar">
      <div class="selsum"></div>
      <button class="primary big" id="done"></button>
    </div>
  </div>`;
  const root = $('.regions-pick');

  const update = () => {
    const multi = !!pickDraft, sel = multi ? pickDraft : new Set(S.sel);
    root.classList.toggle('multi', multi);
    $('.ttl').textContent = multi ? (pickDraft.size ? `${pickDraft.size} selected` : 'Select regions') : parent ? GBY[parent].name : 'Choose a region';
    app.querySelectorAll('.rrow').forEach(r => {
      const id = r.dataset.id;
      r.classList.toggle('on', sel.has(id));
      const inside = [...sel].filter(x => ancestors(x).includes(id)).length;
      r.querySelector('em').textContent = !parent && inside ? ` · ${inside} selected` : '';
    });
    if (multi) {
      const ids = sortSel([...pickDraft]), n = selCodes(ids).length;
      $('.selsum').textContent = ids.length ? `${selName(ids)} · ${nCountries(n)}` : 'Tap regions to add them';
      $('#done').textContent = ids.length > 1 ? `Use these ${ids.length} regions` : 'Use this region';
      $('#done').disabled = !ids.length;
    }
  };
  const use = ids => { S.sel = sortSel(ids); pickDraft = null; save(); show(Home()); };

  app.querySelectorAll('.rmain').forEach(b => {
    const id = b.dataset.id;
    onHold(b, () => {
      if (!pickDraft) pickDraft = new Set();
      toggleDraft(id); update();
    });
    b.onclick = () => {
      if (pickDraft) { toggleDraft(id); return update(); }
      if (b.dataset.kids) return show(Regions(id));
      use([id]);
    };
  });
  app.querySelectorAll('.rgo').forEach(b => b.onclick = () => show(Regions(b.dataset.go)));
  $('#back').onclick = () => { if (parent) return show(Regions()); pickDraft = null; show(Home()); };
  $('#cancel').onclick = () => { pickDraft = null; update(); };
  $('#done').onclick = () => use([...pickDraft]);
  update();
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
  let turn = 0, streak = 0, round = null, timer = null, map = null, allDone = pct(codes, skills) === 1;

  const level = cc => Math.min(...skills.map(s => box(cc, s)));
  const seen = cc => skills.some(s => st(cc, s));
  const lastT = cc => Math.max(0, ...skills.map(s => st(cc, s)?.t || 0));

  app.innerHTML = `
  <div class="quiz ${useMap ? 'withmap' : 'nomap'}">
    <header class="qbar">
      <button class="icon" id="x" aria-label="Close">${IC.close}</button>
      <div class="prog"><i></i></div>
      <span class="count"></span>
    </header>
    <div class="stage">
      ${useMap ? `<div class="mapbox">${zoomBtns}</div>` : ''}
      <div class="panel">
        <div class="card"></div>
        <div class="ask"></div>
        <div class="opts"></div>
        <div class="foot">
          <button class="ghost" id="hint">Hint</button>
          <span class="streak"></span>
          <button class="primary" id="next" hidden>Next ${IC.next}</button>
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
      $('.streak').textContent = done ? `${good} right` : '';
      return;
    }
    const p = pct(codes, skills);
    $('.prog i').style.width = (p * 100) + '%';
    $('.count').textContent = `${nLearned(codes, skills)}/${codes.length} learned`;
    $('.streak').textContent = streak >= 3 ? `${streak} in a row` : '';
    if (p === 1 && !allDone) { allDone = true; toast('All learned. Keep going to stay sharp.'); }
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
    const learnedC = codes.filter(c => level(c) >= MASTER && !avoid.has(c));
    if (learnedC.length && (!pool.length || Math.random() < 0.15)) {
      learnedC.sort((a, b) => lastT(a) - lastT(b));
      return rnd(learnedC.slice(0, 4));
    }
    if (!pool.length) pool = codes.filter(c => !avoid.has(c));
    if (!pool.length) pool = codes;
    const w = pool.map(c => 1 / (1 + level(c)));
    let r = Math.random() * d3.sum(w);
    for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
    return pool[0];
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
    const q = '<span class="q">?</span>';
    cardEl.innerHTML = `
      ${has('flag') ? `<div class="slot f ${cls('flag')}">${known('flag') ? flag(cc) : q}</div>` : ''}
      <div class="txt">
        <div class="slot n ${cls('name')}">${known('name') ? esc(c.n) : q}</div>
        ${has('cap') ? `<div class="slot c ${cls('cap')}"><span class="k">Capital</span> ${known('cap') ? esc(c.cap) : q}</div>` : ''}
      </div>
      ${has('loc') ? `<div class="slot l ${cls('loc')} ${known('loc') ? 'known' : ''}" title="Location">${IC.pin}</div>` : ''}`;
    cardEl.classList.toggle('big', P === 'flag' && !full && !round.i);
    cardEl.classList.toggle('tappable', !!(full || round.wrong));
  }

  function step() {
    const X = round.asked[round.i];
    round.X = X; round.done = false;
    nextB.hidden = true; hintB.hidden = false; hintB.disabled = false;
    const q = { loc: 'Find it on the map', flag: 'Pick the flag', name: 'Which country is this?', cap: 'What is the capital?' };
    askEl.innerHTML = `<span>${q[X]}</span>${round.asked.length > 1 ? `<small>${round.i + 1} of ${round.asked.length}</small>` : ''}`;
    if (X === 'loc') { optsEl.innerHTML = ''; optsEl.className = 'opts'; return; }
    const typed = !S.ans && (X === 'name' || X === 'cap');
    if (typed) {
      optsEl.className = 'opts typed';
      optsEl.innerHTML = `<form autocomplete="off"><input id="ti" placeholder="${X === 'cap' ? 'Capital city' : 'Country name'}" autocapitalize="words" spellcheck="false" enterkeyhint="done"><button class="primary">Check</button></form><button type="button" class="ghost sm" id="skip">Don’t know</button>`;
      const f = optsEl.querySelector('form'), ti = $('#ti');
      setTimeout(() => ti.focus(), 50);
      f.onsubmit = e => {
        e.preventDefault();
        if (round.done) return;
        if (!ti.value.trim()) return ti.focus();
        const c = BY[round.cc];
        const ok = typedOk(ti.value, X === 'cap' ? [c.cap] : [c.n, ...c.alt]);
        ti.disabled = true;
        ti.classList.add(ok ? 'ok' : 'bad');
        if (!ok) ti.value = (ti.value ? ti.value + ' → ' : '') + (X === 'cap' ? c.cap : c.n);
        answer(ok);
      };
      $('#skip').onclick = () => { if (round.done) return; ti.value = X === 'cap' ? BY[round.cc].cap : BY[round.cc].n; ti.disabled = true; ti.classList.add('bad'); answer(false); };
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
        if (X !== 'name' && !(X === 'cap' && BY[o].cap === BY[o].n)) b.insertAdjacentHTML('beforeend', `<small>${esc(BY[o].n)}</small>`);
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
    if (ok) streak++;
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
    askEl.innerHTML = round.wrong ? '<span>Remember this one</span><small>Tap the card to hear it</small>' : '<span class="good">Correct</span>';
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

// ===== STUDY (explore) =====
function Explore(codes) {
  let view = 'map', map = null, picked = null;
  const sorted = codes.slice().sort((a, b) => BY[a].n.localeCompare(BY[b].n));
  const allCodes = COUNTRIES.map(c => c.c);
  app.innerHTML = `
  <div class="explore">
    <header class="qbar">
      <button class="icon" id="x" aria-label="Close">${IC.close}</button>
      <form class="search" autocomplete="off">${IC.search}<input id="find" placeholder="Country or capital" list="cl" spellcheck="false" enterkeyhint="search"><datalist id="cl">${sorted.map(cc => `<option value="${esc(BY[cc].n)}">`).join('')}</datalist></form>
      <div class="seg mini"><button data-v="map" class="on">Map</button><button data-v="list">List</button></div>
    </header>
    <div class="ex-map"><div class="mapbox">${zoomBtns}<button class="lblbtn ${S.labels ? 'on' : ''}" id="lbl" aria-pressed="${S.labels}">Names</button></div>
      <div class="sheet" hidden></div>
      <div class="tip">Tap a country</div>
    </div>
    <div class="ex-list" hidden></div>
  </div>`;
  $('#x').onclick = () => show(Home());
  const sheet = $('.sheet'), tip = $('.tip');

  const dots = cc => !S.skills.some(s => box(cc, s)) ? '' : `<span class="dots">${S.skills.map(s => `<i class="${box(cc, s) >= MASTER ? 'on' : box(cc, s) ? 'half' : ''}">${SK[s]}</i>`).join('')}</span>`;
  const info = cc => {
    const c = BY[cc];
    return `${flag(cc)}<div class="ti"><b>${esc(c.n)}</b><span>${esc(c.cap)}</span>${dots(cc)}</div>`;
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
        <div class="ti"><b>${esc(c.n)}</b><span><span class="k">Capital</span> ${esc(c.cap || '—')}</span>${dots(cc)}</div>
        <button class="icon say" aria-label="Say it">${IC.sound}</button>
      </div>
      ${nb.length ? `<div class="nbh">Neighbours</div><div class="nb">${nb.map(x => `<button data-c="${x}">${flag(x)}${esc(BY[x].n)}</button>`).join('')}</div>` : ''}
      ${i >= 0 ? `<div class="nav"><button class="ghost" data-n="-1">${IC.back} Prev</button><span>${i + 1} of ${sorted.length}</span><button class="ghost" data-n="1">Next ${IC.chev}</button></div>` : ''}`;
    sheet.querySelector('.say').onclick = () => sayCountry(cc);
    sheet.querySelectorAll('.nb button').forEach(b => b.onclick = () => select(b.dataset.c, true));
    sheet.querySelectorAll('[data-n]').forEach(b => b.onclick = () => select(sorted[(i + +b.dataset.n + sorted.length) % sorted.length], true));
    if (S.sound) sayCountry(cc);
  }
  makeMap();
  app.querySelectorAll('[data-z]').forEach(b => b.onclick = () => +b.dataset.z ? map.zoomBy(+b.dataset.z) : map.reset());
  $('#lbl').onclick = e => { S.labels = !S.labels; save(); e.currentTarget.classList.toggle('on', S.labels); e.currentTarget.setAttribute('aria-pressed', S.labels); map.labelAll(S.labels); if (picked) select(picked); };

  // search: country name or capital, region first then whole world
  const find = $('#find');
  const go = fuzzy => {
    const t = find.value;
    const cc = findCountry(t, codes, false) || findCountry(t, codes, false, 'cap') || findCountry(t, allCodes, false)
      || (fuzzy && (findCountry(t, codes) || findCountry(t, codes, true, 'cap') || findCountry(t, allCodes) || findCountry(t, allCodes, true, 'cap')));
    if (!cc) { if (fuzzy) toast('No match'); return; }
    find.value = ''; find.blur();
    setView('map'); select(cc, true);
  };
  find.addEventListener('input', () => go(false));
  $('.search').onsubmit = e => { e.preventDefault(); go(true); };

  const list = $('.ex-list');
  list.innerHTML = sorted.map(cc => `<div class="lc" data-c="${cc}">${info(cc)}<button class="icon say" data-say="${cc}" aria-label="Say it">${IC.sound}</button></div>`).join('');
  list.querySelectorAll('.lc').forEach(el => el.onclick = e => {
    if (e.target.closest('.say')) return sayCountry(el.dataset.c);
    setView('map'); select(el.dataset.c, true);
  });

  function setView(v) {
    view = v;
    app.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    $('.ex-map').hidden = v !== 'map'; list.hidden = v !== 'list';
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
  const verdict = p === 100 ? 'Perfect sweep.' : p >= 80 ? 'Strong result.' : p >= 50 ? 'Getting there.' : 'Worth another pass.';
  app.innerHTML = `
  <div class="summary">
    <div class="score"><small>Sweep result</small><b>${good}<span>/${res.length}</span></b><p>${p}% · ${verdict}</p></div>
    ${miss.length ? `<h2>Missed (${miss.length})</h2><div class="ex-list">${miss.map(cc => `<div class="lc" data-c="${cc}">${flag(cc)}<div class="ti"><b>${esc(BY[cc].n)}</b><span>${esc(BY[cc].cap)}</span></div></div>`).join('')}</div>` : ''}
    <div class="btns">
      ${miss.length ? `<button class="primary" id="again">Retry missed</button>` : ''}
      <button class="${miss.length ? '' : 'primary'}" id="all">Sweep again</button>
      <button id="home">Home</button>
    </div>
  </div>`;
  app.querySelectorAll('.lc').forEach(el => el.onclick = () => sayCountry(el.dataset.c));
  if ($('#again')) $('#again').onclick = () => show(Quiz(miss, 'sweep'));
  $('#all').onclick = () => show(Quiz(res.map(r => r.cc), 'sweep'));
  $('#home').onclick = () => show(Home());
  return { key: e => { if (e.key === 'Escape') show(Home()); } };
}

// ===== NAME THEM ALL: type every country, the map fills in =====
function TypeAll(codes, field = 'n') {
  const found = new Set();
  let map = null, gaveUp = false, t0 = Date.now(), tick = null;
  app.innerHTML = `
  <div class="quiz withmap typeall">
    <header class="qbar">
      <button class="icon" id="x" aria-label="Close">${IC.close}</button>
      <div class="seg mini"><button data-f="n" class="${field === 'n' ? 'on' : ''}">Countries</button><button data-f="cap" class="${field === 'cap' ? 'on' : ''}">Capitals</button></div>
      <div class="prog"><i></i></div>
      <span class="count"></span>
    </header>
    <div class="stage">
      <div class="mapbox">${zoomBtns}</div>
      <div class="panel">
        <form class="typebox" autocomplete="off"><input id="ti" placeholder="${field === 'cap' ? 'Type a capital…' : 'Type a country…'}" spellcheck="false" autocapitalize="words" enterkeyhint="done"></form>
        <div class="last"><span class="mute">Answers are accepted as soon as they match.</span></div>
        <div class="foot"><span class="time"></span><button class="ghost" id="give">Give up</button></div>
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
  const clock = () => { $('.time').textContent = fmt(Date.now() - t0); };
  tick = setInterval(clock, 500); clock();
  bar();
  const left = () => codes.filter(c => !found.has(c));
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
    if (!cc) { // unique prefix, e.g. "bosnia", "czech"
      const x = norm(ti.value);
      if (x.length >= 5) {
        const m = codes.filter(c => (field === 'cap' ? [BY[c].cap] : [BY[c].n, ...BY[c].alt]).some(a => norm(a).startsWith(x)));
        if (m.length === 1 && !found.has(m[0])) cc = m[0];
      }
    }
    if (cc) hit(cc);
    else if (findCountry(ti.value, [...found], false, field)) { ti.classList.add('dup'); setTimeout(() => ti.classList.remove('dup'), 300); }
  });
  $('.typebox').onsubmit = e => {
    e.preventDefault();
    if (gaveUp) return;
    const cc = findCountry(ti.value, left(), true, field);
    if (cc && !ti.value.match(/^.{0,3}$/)) hit(cc);
    else { ti.classList.add('bad'); buzz(40); setTimeout(() => ti.classList.remove('bad'), 350); }
  };
  function finish(won) {
    gaveUp = true; clearInterval(tick);
    ti.disabled = true;
    if (!won) for (const cc of left()) { map.mark(cc, 'bad'); map.label(cc, lab(cc), 'bad'); }
    $('.foot').innerHTML = `<span class="res">${found.size}/${codes.length} in ${fmt(Date.now() - t0)}</span><button class="primary" id="again">Play again</button>`;
    $('#again').onclick = () => show(TypeAll(codes, field));
    if (won) toast('All found');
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

const globeSvg = `<svg class="globe" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="16" cy="16" r="13"/><ellipse cx="16" cy="16" rx="5.5" ry="13"/><path d="M3 16h26M5.2 9.5h21.6M5.2 22.5h21.6"/></svg>`;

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

// Android hardware back: step back one screen, exit from home
window.Capacitor?.Plugins?.App?.addListener('backButton', () => {
  if (cur?.isHome) window.Capacitor.Plugins.App.exitApp();
  else if ($('#back')) $('#back').click();
  else show(Home());
});

if ('serviceWorker' in navigator && !window.Capacitor && location.protocol.startsWith('http') && location.hostname !== 'localhost') {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
