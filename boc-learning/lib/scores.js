/* BOC Pharmacy Learning: saves a lesson's quiz result when its finish card shows.
   Load after engine.js and ../config.js, before the chapter's own script (the chapter's BEATS takes finishCard then).
   The result is kept on this device (the library page shows it) and sent to the Google Sheet when config.js has a
   scoresUrl. A send that fails waits in an outbox and is tried again on the next finish or library visit. */
'use strict';
const BOCPL_STORE = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('bocpl:' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bocpl:' + k, JSON.stringify(v)); } catch {} },
};
// Send every waiting result. no-cors: the Sheet's answer cannot be read, so a request that left counts as sent.
async function bocplFlush() {
  const url = window.BOCPL?.scoresUrl, box = BOCPL_STORE.get('outbox', []);
  if (!url || !box.length) return { sent: 0, left: box.length, off: !url };
  const left = [];
  for (const r of box) {
    try { await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(r) }); }
    catch { left.push(r); }
  }
  BOCPL_STORE.set('outbox', left);
  return { sent: box.length - left.length, left: left.length };
}
// The library calls them lessons: the engine's words for chapters, renamed before the cover and finish card use them.
if (typeof TRANSLATIONS === 'object') Object.assign(TRANSLATIONS.en, { chapterNumber: 'Lesson {n}', chapterComplete: 'Lesson {n} complete',
  allChapters: 'Library', chapterPractice: 'Lesson practice', nextChapter: 'Next lesson' });
if (typeof finishCard === 'function') (() => {
  const engineFinish = finishCard;
  finishCard = function () {
    engineFinish();
    try { bocplRecord(); } catch (e) { console.warn('scores:', e); }
  };
  function sums(pre) {
    return Object.entries(SCORE).filter(([k]) => k.startsWith(pre)).reduce((a, [, v]) => [a[0] + v.right, a[1] + v.total], [0, 0]);
  }
  function bocplRecord() {
    const [cr, ct] = sums('c-'), [pr, pt] = sums('p-'), right = cr + pr, total = ct + pt;
    if (!total) return;
    const result = { lesson: CHAPTER.number, title: CHAPTER.title, checks: [cr, ct], practice: [pr, pt], percent: Math.round(100 * right / total), at: new Date().toISOString() };
    const all = BOCPL_STORE.get('results', {}), prev = all[result.lesson];
    all[result.lesson] = { ...result, best: Math.max(result.percent, prev?.best ?? 0), attempts: (prev?.attempts || 0) + 1 };
    BOCPL_STORE.set('results', all);
    const wrap = document.querySelector('.card.fin .finwrap');
    const line = h('p', 'fb bocpl-status');
    Object.assign(line.style, { marginTop: '18px', color: 'var(--dim)' });
    wrap?.insertBefore(line, wrap.querySelector('.acts'));
    const send = async () => {
      const who = BOCPL_STORE.get('who', {});
      const row = { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), name: who.name, staffId: who.staffId || '',
        lesson: result.lesson, title: result.title, checksRight: cr, checksTotal: ct, practiceRight: pr, practiceTotal: pt,
        percent: result.percent, at: result.at };
      BOCPL_STORE.set('outbox', [...BOCPL_STORE.get('outbox', []), row]);
      line.textContent = 'Saving your score…';
      const r = await bocplFlush();
      line.textContent = r.off ? `Score ${result.percent}% saved on this device.`
        : r.left ? `Score ${result.percent}% saved on this device. It will be sent to the team record next time you are online.`
        : `Score ${result.percent}% saved to the team record, ${who.name}.`;
    };
    if (BOCPL_STORE.get('who', {}).name) { send(); return; }
    // No name yet (the lesson was opened directly): ask for it here, inside the card.
    const input = h('input'), btn = h('button', 'btn go', 'Save my score');
    Object.assign(input, { placeholder: 'Your name', autocomplete: 'name' });
    Object.assign(input.style, { font: 'inherit', fontSize: '22px', padding: '10px 16px', borderRadius: '999px', border: '1.5px solid var(--edge)', background: 'transparent', color: 'var(--chalk)', marginInlineEnd: '10px', width: '280px' });
    const ask = h('div', 'bocpl-ask', [input, btn]);
    ask.style.marginTop = '16px';
    line.textContent = 'Type your name to add this score to the team record:';
    line.after(ask);
    const go = () => {
      const name = input.value.trim().slice(0, 60);
      if (!name) { input.focus(); return; }
      BOCPL_STORE.set('who', { name });
      ask.remove(); send();
    };
    btn.onclick = go;
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } });
  }
})();
