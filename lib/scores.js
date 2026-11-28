/* BOC Pharmacy Learning: saves a lesson's quiz result to the team record when its finish card shows.
   Load after engine.js and ../config.js, before the chapter's own script (the chapter's BEATS takes finishCard then).
   Signed in on this device: the result goes straight to the record. Not signed in: it waits on this device and is
   sent the next time the person opens the library and signs in. */
'use strict';
// The library calls them lessons: the engine's words for chapters, renamed before the cover and finish card use them.
if (typeof TRANSLATIONS === 'object') Object.assign(TRANSLATIONS.en, { chapterNumber: 'Lesson {n}', chapterComplete: 'Lesson {n} complete',
  allChapters: 'Library', chapterPractice: 'Lesson practice', nextChapter: 'Next lesson' });
if (typeof finishCard === 'function') (() => {
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem('bocpl:' + k)) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem('bocpl:' + k, JSON.stringify(v)); } catch {} };
  const engineFinish = finishCard;
  finishCard = function () {
    engineFinish();
    try { record(); } catch (e) { console.warn('scores:', e); }
  };
  const sums = pre => Object.entries(SCORE).filter(([k]) => k.startsWith(pre)).reduce((a, [, v]) => [a[0] + v.right, a[1] + v.total], [0, 0]);
  async function record() {
    const [cr, ct] = sums('c-'), [pr, pt] = sums('p-'), right = cr + pr, total = ct + pt;
    if (!total) return;
    const result = { id: 'ch' + String(CHAPTER.number).padStart(2, '0'), right, total,
      ref: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
    const pct = Math.round(100 * right / total);
    const wrap = document.querySelector('.card.fin .finwrap');
    const line = h('p', 'fb');
    Object.assign(line.style, { marginTop: '18px', color: 'var(--dim)' });
    wrap?.insertBefore(line, wrap.querySelector('.acts'));
    const token = get('token', ''), url = window.BOCPL?.apiUrl;
    const keep = () => set('pending', [...get('pending', []), result]);
    if (!token || !url) {
      keep();
      line.textContent = `Your score: ${pct}%. Sign in to the library to add it to your training record.`;
      return;
    }
    line.textContent = 'Saving your score…';
    try {
      const r = await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'lessonResult', token, ...result }) })).json();
      if (r.ok) line.textContent = `✓ ${pct}% saved to your training record.`;
      else if (r.error === 'signin') { keep(); line.textContent = `Your score: ${pct}%. Sign in to the library again to save it.`; }
      else line.textContent = `Your score: ${pct}%. It could not be saved: ${r.message}`;
    } catch {
      keep();
      line.textContent = `Your score: ${pct}%. You seem to be offline: it will be saved the next time you open the library.`;
    }
  }
})();
