/* BOC Pharmacy Learning: narrated-slides lecture player.
   A lecture folder holds lecture.js (window.LECTURE), slides/sNN.jpg and, when narrated, audio/sNN.mp3.
   LECTURE = { id, title, subtitle, voice: true|false, slides: [{ n, say, q?: { ask, options, answer } }], quiz: [{ ask, options, answer, why }] }
   The score (case questions + final quiz, first try) is saved with the same lessonResult call as the animated lessons. */
'use strict';
(() => {
  const L = window.LECTURE, CFG = window.BOCPL || {};
  const voice = L.voice !== false;
  const pad = n => String(n).padStart(2, '0');
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem('bocpl:' + k)) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem('bocpl:' + k, JSON.stringify(v)); } catch {} };
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k === 'class') e.className = v; else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null) e.append(k);
    return e;
  };
  const KEY = 'lec:' + L.id;
  let st = Object.assign({ idx: 0, answers: {}, done: false }, get(KEY, {}));
  const save = () => set(KEY, st);

  /* ---------- page ---------- */
  document.title = L.title + ' · BOC Pharmacy Learning';
  const img = el('img', { alt: '' });
  const start = el('div', { class: 'start' });
  const stage = el('div', { class: 'stage' }, img, start);
  const count = el('span', { class: 'count' });
  const barI = el('i');
  const cap = el('div', { class: 'cap', 'aria-live': 'polite' });
  const qBox = el('div', { hidden: true });
  const audio = new Audio();
  audio.preload = 'auto';
  const bPrev = el('button', { class: 'ic', 'aria-label': 'Previous slide', on: { click: () => go(st.idx - 1) } }, '⏮');
  const bPlay = el('button', { class: 'ic main', 'aria-label': 'Play', on: { click: toggle } }, '▶');
  const bNext = el('button', { class: 'ic', 'aria-label': 'Next slide', on: { click: next } }, '⏭');
  const bCap = el('button', { class: 'pill', 'aria-pressed': String(get('lecCaps', true)), on: { click: () => {
    const on = bCap.getAttribute('aria-pressed') !== 'true'; bCap.setAttribute('aria-pressed', on); set('lecCaps', on); cap.hidden = !on || !qBox.hidden; } } }, 'Captions');
  let rate = get('lecRate', 1);
  const bRate = el('button', { class: 'pill', on: { click: () => { rate = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : 1; audio.playbackRate = rate; set('lecRate', rate); bRate.textContent = rate + '×'; } } }, rate + '×');
  const ctrls = el('div', { class: 'ctrls' }, bPrev, voice ? bPlay : null, bNext, voice ? bRate : null, voice ? bCap : null);
  const hint = el('p', { class: 'hint' }, 'Tip: tap the slide for full screen, or turn your phone sideways.');
  img.addEventListener('click', () => {
    if (document.fullscreenElement) return document.exitFullscreen?.();
    const r = stage.requestFullscreen?.() || stage.webkitRequestFullscreen?.();
    Promise.resolve(r).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  });
  const main = el('div', { class: 'stack' }, stage, cap, qBox, ctrls, hint);
  const quizView = el('div', { class: 'quiz', hidden: true });
  document.body.append(el('main', { class: 'lec' },
    el('div', { class: 'top' }, el('a', { href: '../' }, '‹ Library'), el('span', { class: 'ttl' }, L.title), count),
    el('div', { class: 'bar' }, barI), main, quizView));
  main.style.cssText = 'display:flex;flex-direction:column;gap:10px';
  if (!voice) cap.hidden = true;

  /* ---------- slides ---------- */
  const total = L.slides.length;
  let playing = false, timer = 0;
  const slide = () => L.slides[st.idx];
  const pending = s => s.q && !(s.n in st.answers);

  function show(i, autoplay) {
    st.idx = Math.max(0, Math.min(total - 1, i)); save();
    const s = slide();
    img.classList.add('fade');
    const src = `slides/s${pad(s.n)}.jpg`;
    const pre = new Image(); pre.src = src;
    pre.onload = pre.onerror = () => { img.src = src; img.alt = `Slide ${s.n}`; img.classList.remove('fade'); };
    const nxt = L.slides[st.idx + 1]; if (nxt) new Image().src = `slides/s${pad(nxt.n)}.jpg`;
    count.textContent = `${st.idx + 1} / ${total}`;
    barI.style.width = (100 * (st.idx + 1) / total) + '%';
    cap.textContent = s.say || '';
    hideQ();
    bPrev.disabled = st.idx === 0;
    clearTimeout(timer);
    if (voice) {
      audio.src = `audio/s${pad(s.n)}.mp3`; audio.playbackRate = rate;
      if (autoplay) play(); else pause();
    } else if (pending(s)) askQ(s);
  }
  function play() { playing = true; bPlay.textContent = '⏸'; bPlay.setAttribute('aria-label', 'Pause'); audio.play().catch(() => pause()); }
  function pause() { playing = false; bPlay.textContent = '▶'; bPlay.setAttribute('aria-label', 'Play'); audio.pause(); clearTimeout(timer); }
  function toggle() { if (playing) pause(); else { if (audio.ended) audio.currentTime = 0; play(); } }
  function go(i) { if (i >= total) return finishSlides(); show(i, playing || !voice ? playing : false); }
  function next() {
    const s = slide();
    if (pending(s)) return askQ(s);
    if (st.idx === total - 1) return finishSlides();
    show(st.idx + 1, voice && (playing || audio.ended));
  }
  audio.addEventListener('ended', () => {
    const s = slide();
    if (pending(s)) return askQ(s);
    timer = setTimeout(() => { if (playing) next(); }, 900);
  });

  /* ---------- questions inside the slides ---------- */
  function hideQ() { qBox.hidden = true; qBox.replaceChildren(); cap.hidden = !voice || bCap.getAttribute('aria-pressed') !== 'true'; bNext.disabled = false; }
  function askQ(s) {
    cap.hidden = true; bNext.disabled = true;
    qBox.replaceChildren(question(s.q, ok => { st.answers[s.n] = ok; save(); },
      el('button', { class: 'btn amber', on: { click: () => { bNext.disabled = false; next(); } } }, 'See the answer ›'), 'Spot the error'));
    qBox.hidden = false;
    qBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function question(q, onFirst, cont, tag) {
    const fb = el('p', { class: 'fb', hidden: true });
    const box = el('div', { class: 'q' }, tag ? el('span', { class: 'tag' }, tag) : null, el('h3', {}, q.ask));
    let tries = 0;
    const opts = q.options.map((o, i) => el('button', { class: 'opt', on: { click: () => {
      tries++;
      const ok = i === q.answer;
      if (tries === 1) onFirst(ok);
      if (ok) {
        opts.forEach(b => b.disabled = true); opts[i].classList.add('right');
        fb.className = 'fb ok'; fb.textContent = (tries === 1 ? '✓ Correct. ' : '✓ That’s it. ') + (q.why || '');
        fb.hidden = false; cont.hidden = false; cont.focus();
      } else {
        opts[i].classList.add('wrong'); opts[i].disabled = true;
        fb.className = 'fb no'; fb.textContent = 'Not quite. Look again and try another answer.'; fb.hidden = false;
      }
    } } }, String.fromCharCode(65 + i) + '.  ' + o));
    cont.hidden = true;
    box.append(...opts, fb, cont);
    return box;
  }

  /* ---------- final quiz and result ---------- */
  function finishSlides() {
    pause();
    if (!L.quiz?.length) return result();
    main.hidden = true; quizView.hidden = false; barI.style.width = '100%';
    st.quiz = st.quiz && st.quiz.length === L.quiz.length && !st.done ? st.quiz : []; save();
    quizStep(st.quiz.length);
  }
  function quizStep(k) {
    if (k >= L.quiz.length) return result();
    count.textContent = `Quiz ${k + 1} / ${L.quiz.length}`;
    const cont = el('button', { class: 'btn', on: { click: () => quizStep(k + 1) } }, k === L.quiz.length - 1 ? 'See my score ›' : 'Next question ›');
    quizView.replaceChildren(question(L.quiz[k], ok => { st.quiz[k] = ok; save(); }, cont, `Final quiz · ${k + 1} of ${L.quiz.length}`));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function result() {
    main.hidden = true; quizView.hidden = false; count.textContent = 'Complete';
    const cases = L.slides.filter(s => s.q), right = cases.filter(s => st.answers[s.n]).length + (st.quiz || []).filter(Boolean).length;
    const tot = cases.length + (L.quiz || []).length, pct = tot ? Math.round(100 * right / tot) : 100;
    const line = el('p', { class: 'dim' }, 'Saving your score…');
    quizView.replaceChildren(el('div', { class: 'fin' },
      el('span', { class: 'tag', style: 'color:var(--amber);font-weight:700;font-size:13px;letter-spacing:.04em' }, 'LECTURE COMPLETE'),
      el('h2', { style: 'margin:0' }, L.title),
      el('div', { class: 'big' }, pct + '%'),
      el('p', { class: 'dim' }, `${right} of ${tot} right first time`),
      line,
      el('div', { class: 'acts' },
        el('a', { class: 'btn', href: '../' }, 'Back to library'),
        el('button', { class: 'btn quiet', on: { click: () => { st = { idx: 0, answers: {}, done: false }; save(); location.reload(); } } }, 'Watch again'))));
    if (!tot) { line.hidden = true; return; }
    const was = st.done; st.done = true; st.idx = 0; save();
    if (was && st.savedRef) { line.textContent = '✓ Saved to your training record.'; return; }
    send({ id: L.id, right, total: tot, ref: st.ref || (st.ref = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)) }, pct, line);
  }
  async function send(result, pct, line) {
    save();
    const token = get('token', ''), url = CFG.apiUrl;
    const keep = () => set('pending', [...get('pending', []).filter(p => p.ref !== result.ref), result]);
    if (!token || !url) { keep(); line.textContent = `Sign in to the library to add your ${pct}% to your training record.`; return; }
    try {
      const r = await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'lessonResult', token, ...result }) })).json();
      if (r.ok) { st.savedRef = result.ref; save(); line.textContent = '✓ Saved to your training record.'; }
      else if (r.error === 'signin') { keep(); line.textContent = 'Sign in to the library again to save your score.'; }
      else line.textContent = `Your score could not be saved: ${r.message}`;
    } catch { keep(); line.textContent = 'You seem to be offline: your score will be saved the next time you open the library.'; }
  }

  /* ---------- start ---------- */
  function begin(from) {
    if (from === 0) { st = { idx: 0, answers: {}, done: false }; save(); }
    start.hidden = true;
    show(from, voice);
  }
  const resume = st.idx > 0 && !st.done;
  start.append(el('div', { style: 'display:flex;flex-direction:column;gap:12px;align-items:center' },
    el('button', { class: 'btn amber', on: { click: () => begin(resume ? st.idx : 0) } }, resume ? `▶ Carry on from slide ${st.idx + 1}` : '▶ Start the lecture'),
    resume ? el('button', { class: 'btn quiet', style: 'background:#0008', on: { click: () => begin(0) } }, 'Start from the beginning') : null,
    el('p', { style: 'margin:0;color:#fff;font-size:14px' }, voice ? `${total} slides · narrated · ${(L.quiz || []).length}-question quiz` : `${total} slides · ${(L.quiz || []).length}-question quiz`)));
  show(resume ? st.idx : 0, false);
  bNext.disabled = false;

  document.addEventListener('keydown', e => {
    if (!start.hidden || main.hidden || e.target.closest('button')) return;
    if (e.key === ' ') { e.preventDefault(); if (voice) toggle(); }
    else if (e.key === 'ArrowRight' && !bNext.disabled) next();
    else if (e.key === 'ArrowLeft' && !bPrev.disabled) go(st.idx - 1);
  });
})();
