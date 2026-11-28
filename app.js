/* BOC Pharmacy Learning: the app. Every private thing (who you are, policies, records) comes from the Apps Script
   back end after sign-in; this file holds no data of its own. Views: sign in, create PIN, home, a category list,
   one policy, the team record (supervisors and admin). */
'use strict';
{
const CFG = window.BOCPL || {};
const $app = document.getElementById('app');
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('bocpl:' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bocpl:' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('bocpl:' + k); } catch {} },
};
let me = LS.get('me', null), dash = null;

/* ---------- small helpers ---------- */
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') e.setAttribute('style', v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : String(k));
  return e;
}
const svgNS = 'http://www.w3.org/2000/svg';
function icon(paths) {   // stroke icons; paths are fixed strings written in this file
  const s = document.createElementNS(svgNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = paths;
  return s;
}
const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  pathway: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z"/>',
  policy: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
  skill: '<path d="M8 3v6l-4 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-4-9V3"/><path d="M7 3h10"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>',
};
const CATS = {
  pathway: { name: 'Clinical Pathways', colour: 'var(--pink)', hash: '#pathways', blurb: 'Animated lessons that make oncology simple.' },
  policy: { name: 'Policies & Procedures', colour: 'var(--blue)', hash: '#policies', blurb: 'Read, pass the quiz, sign off.' },
  skill: { name: 'Practice Skills', colour: 'var(--amber)', hash: '#skills', blurb: 'Aseptic technique, gowning, spills, hand hygiene.' },
};
const STATUS = { done: 'Done', todo: 'To do', reread: 'Re-read', overdue: 'Overdue', soon: 'Coming soon' };
const fmtDate = d => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); return isNaN(x) ? d : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
const firstName = n => n.split(/\s+/)[0];
function show(...nodes) { $app.replaceChildren(...nodes); window.scrollTo(0, 0); }
function spinner() { show(el('div', { class: 'spinner', role: 'status', 'aria-label': 'Loading' })); }

/* ---------- talking to the back end ---------- */
async function api(action, data = {}) {
  if (!CFG.apiUrl) return { ok: false, error: 'setup', message: 'The app is not connected yet: add the Apps Script link to config.js.' };
  let res;
  try {
    const r = await fetch(CFG.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: LS.get('token', ''), ...data }) });
    res = await r.json();
  } catch {
    return { ok: false, error: 'offline', message: 'Could not reach the server. Check your connection and try again.' };
  }
  if (!res.ok && res.error === 'signin' && action !== 'login') { signOutLocal(); route(); }
  if (!res.ok && res.error === 'pin') { me = { ...(me || {}), mustChange: true }; LS.set('me', me); route(); }
  return res;
}
function signOutLocal() { LS.del('token'); LS.del('me'); me = null; dash = null; }

// lesson scores finished while signed out (lib/scores.js keeps them) go up once signed in
async function flushPending() {
  const list = LS.get('pending', []);
  if (!list.length || !LS.get('token')) return;
  const left = [];
  for (const r of list) {
    const out = await api('lessonResult', r);
    if (!out.ok && out.error === 'offline') left.push(r);
  }
  LS.set('pending', left);
}

/* ---------- sign in ---------- */
function viewLogin(note) {
  // staff pick their name from the list; if the list can't load, they type it instead
  const name = el('select', { class: 'input', id: 'name', required: true, autocomplete: 'username' }, el('option', { value: '' }, 'Loading names…'));
  name.disabled = true;
  api('names').then(r => {
    if (!r.ok || !r.names || !r.names.length) {
      const typed = el('input', { class: 'input', id: 'name', autocomplete: 'username', autocapitalize: 'words', placeholder: 'As on the staff list', required: true });
      name.replaceWith(typed); return;
    }
    const last = LS.get('lastName', '');
    name.replaceChildren(el('option', { value: '' }, 'Choose your name'), ...r.names.map(n => el('option', { value: n, selected: n === last }, n)));
    name.disabled = false;
    (last && r.names.includes(last) ? pin : name).focus();
  });
  const pin = el('input', { class: 'input pin', id: 'pin', type: 'password', inputmode: 'numeric', autocomplete: 'current-password', placeholder: '4–6 digits', maxlength: '6', required: true });
  const msg = el('p', { class: 'msg bad', role: 'alert', hidden: !note }, note || '');
  const go = el('button', { class: 'btn full', type: 'submit' }, 'Sign in');
  const form = el('form', { class: 'stack', style: 'margin-top: 32px', onsubmit: async e => {
    e.preventDefault();
    const who = document.getElementById('name').value;
    if (!who) { msg.textContent = 'Choose your name from the list.'; msg.hidden = false; return; }
    go.disabled = true; go.textContent = 'Signing in…'; msg.hidden = true;
    const r = await api('login', { name: who, pin: pin.value });
    go.disabled = false; go.textContent = 'Sign in';
    if (!r.ok) { msg.textContent = r.message; msg.hidden = false; pin.value = ''; pin.focus(); return; }
    LS.set('token', r.token); me = r.me; LS.set('me', me); LS.set('lastName', r.me.name);
    location.hash = '#home'; route();
  } },
    el('label', { class: 'field', for: 'name' }, 'Your name', name),
    el('label', { class: 'field', for: 'pin' }, 'PIN', pin),
    msg, go);
  show(el('div', { class: 'screen', style: 'padding-bottom: 28px' },
    brand(),
    el('h1', { style: 'margin-top: 20px; font-size: 30px' }, 'BOC Pharmacy Learning'),
    el('p', { class: 'dim', style: 'margin-top: 6px' }, 'Lessons, policies and practice skills for the oncology pharmacy team.'),
    form,
    el('p', { class: 'dim', style: 'margin-top: 20px; font-size: 15px' }, 'First time? Use the PIN your supervisor gave you. You’ll make your own next. Forgot your PIN? Ask your supervisor to reset it.'),
    el('div', { class: 'card small dim', style: 'margin-top: auto; display: flex; gap: 10px; align-items: flex-start' },
      icon('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
      el('span', {}, 'For BOC Pharmacy staff only. Your sign-offs and scores are saved under your name.'))));
}
function brand() {
  const s = document.createElementNS(svgNS, 'svg');
  s.setAttribute('width', '44'); s.setAttribute('height', '54'); s.setAttribute('viewBox', '0 0 46 56'); s.setAttribute('aria-hidden', 'true');
  s.style.marginTop = '36px';
  s.innerHTML = '<path d="M9 52C15 40 27 25 27 14C27 4 17 4 17 14C17 25 29 40 37 52" fill="none" stroke="#e8a0c8" stroke-width="6" stroke-linecap="round"/>';
  return s;
}

/* ---------- create or change PIN ---------- */
function viewPin(first) {
  const cur = el('input', { class: 'input pin', id: 'cur', type: 'password', inputmode: 'numeric', maxlength: '6', autocomplete: 'current-password' });
  const a = el('input', { class: 'input pin', id: 'p1', type: 'password', inputmode: 'numeric', maxlength: '6', autocomplete: 'new-password', placeholder: '4–6 digits' });
  const b = el('input', { class: 'input pin', id: 'p2', type: 'password', inputmode: 'numeric', maxlength: '6', autocomplete: 'new-password', placeholder: '4–6 digits' });
  const msg = el('p', { class: 'msg bad', role: 'alert', hidden: true });
  const go = el('button', { class: 'btn full', type: 'submit' }, first ? 'Save PIN and continue' : 'Change PIN');
  const form = el('form', { class: 'stack', style: 'margin-top: 24px', onsubmit: async e => {
    e.preventDefault(); msg.hidden = true;
    if (a.value !== b.value) { msg.textContent = 'The two PINs are not the same.'; msg.hidden = false; return; }
    go.disabled = true;
    const r = await api('setPin', { pin: a.value, current: cur.value });
    go.disabled = false;
    if (!r.ok) { msg.textContent = r.message; msg.hidden = false; return; }
    me = r.me; LS.set('me', me);
    location.hash = '#home'; route();
  } },
    first ? null : el('label', { class: 'field', for: 'cur' }, 'Current PIN', cur),
    el('label', { class: 'field', for: 'p1' }, 'New PIN', a),
    el('label', { class: 'field', for: 'p2' }, 'Type it again', b),
    el('ul', { class: 'dim', style: 'margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.7' },
      el('li', {}, 'Not your birthday, or a run like 1234 or 1111'), first ? el('li', {}, 'Not the temporary PIN from your supervisor') : null),
    msg, go);
  show(el('div', { class: 'screen', style: 'padding-bottom: 28px' },
    first ? el('button', { class: 'back', style: 'background: none; border: 0; padding: 0; cursor: pointer; align-self: flex-start', onclick: () => { api('logout'); signOutLocal(); route(); } }, '← Not you? Sign out')
      : el('a', { class: 'back', href: '#home' }, '← Home'),
    el('p', { style: 'margin-top: 20px; font-size: 14px; font-weight: 600; color: var(--pink)' }, first ? 'First sign-in' : 'Your PIN'),
    el('h1', { style: 'margin-top: 4px' }, first ? `Welcome, ${firstName(me.name)}` : 'Change your PIN'),
    el('p', { class: 'dim', style: 'margin-top: 8px' }, 'Make a PIN that only you know. Your policy sign-offs carry your name, so keep it private.'),
    form));
  (first ? a : cur).focus();
}

/* ---------- shared pieces ---------- */
function header() {
  const hour = new Date().getHours(), hi = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const role = { admin: 'Admin', supervisor: 'Supervisor', staff: 'Staff' }[me.role];
  return el('header', { style: 'display: flex; align-items: center; gap: 12px; padding: 12px 0 18px' },
    el('div', { 'aria-hidden': 'true', style: 'width: 44px; height: 44px; flex: none; border-radius: 50%; background: var(--pink); color: var(--bg); display: grid; place-items: center; font-weight: 700' }, initials(me.name)),
    el('div', { class: 'grow' }, el('p', { style: 'font-size: 18px; font-weight: 700' }, `${hi}, ${firstName(me.name)}`),
      el('p', { class: 'small dim' }, role, ' · ', el('a', { href: '#pin', style: 'color: var(--dim)' }, 'change PIN'))),
    el('button', { class: 'btn quiet', style: 'width: 44px; min-height: 44px; padding: 0', 'aria-label': 'Sign out', title: 'Sign out',
      onclick: async () => { api('logout'); signOutLocal(); location.hash = ''; route(); } }, icon(ICONS.out)));
}
function tabs(current) {
  const t = (hash, label, ic) => el('a', { href: hash, 'aria-current': current === hash ? 'page' : null }, icon(ICONS[ic]), label);
  const four = me.role === 'staff' ? t('#skills', 'Skills', 'skill') : t('#admin', 'Team', 'team');
  return el('nav', { class: 'tabs', 'aria-label': 'Main' }, el('div', {}, t('#home', 'Home', 'home'), t('#pathways', 'Pathways', 'pathway'), t('#policies', 'Policies', 'policy'), four));
}
const live = items => items.filter(i => i.status !== 'soon');
function catStats(cat) {
  const all = dash.items.filter(i => i.category === cat), on = live(all), done = on.filter(i => i.status === 'done');
  const scored = done.filter(i => i.best != null);
  return { all, on, done, redo: on.filter(i => i.status === 'reread' || i.status === 'overdue'),
    avg: scored.length ? Math.round(scored.reduce((a, i) => a + i.best, 0) / scored.length) : null, soon: all.length - on.length };
}
function itemHref(i) { return i.category === 'policy' ? `#policy/${encodeURIComponent(i.id)}` : i.link; }
function chip(s) { return el('span', { class: 'chip ' + s }, STATUS[s] || s); }
function itemMeta(i) {
  const bits = [];
  if (i.category === 'policy') {
    bits.push('v' + i.version);
    if (i.status === 'done') bits.push(`signed ${fmtDate(i.signedAt)}`, i.best != null ? i.best + '%' : null);
    else if (i.due) bits.push((i.status === 'overdue' ? 'was due ' : 'due ') + fmtDate(i.due));
  } else {
    if (i.minutes) bits.push(i.minutes + ' min');
    if (i.status === 'done' && i.best != null) bits.push('best ' + i.best + '%');
    if (i.sub) bits.unshift(i.sub);
  }
  return bits.filter(Boolean).join(' · ');
}
async function loadDash() {
  const r = await api('dashboard');
  if (r.ok) { dash = r; me = r.me; LS.set('me', me); }
  return r;
}
function errorView(r) {
  show(el('div', { class: 'screen stack', style: 'justify-content: center' },
    el('p', { class: 'msg bad' }, r.message || 'Something went wrong.'),
    el('button', { class: 'btn', onclick: () => route() }, 'Try again')));
}

/* ---------- home ---------- */
async function viewHome() {
  if (!dash) spinner();
  const r = await loadDash();
  if (!r.ok) return errorView(r);
  const items = live(dash.items), done = items.filter(i => i.status === 'done');
  const pct = items.length ? Math.round(100 * done.length / items.length) : 0;
  const scored = done.filter(i => i.best != null), avg = scored.length ? Math.round(scored.reduce((a, i) => a + i.best, 0) / scored.length) : null;
  const ring = document.createElementNS(svgNS, 'svg');
  ring.setAttribute('viewBox', '0 0 100 100'); ring.setAttribute('width', '92'); ring.setAttribute('height', '92'); ring.setAttribute('class', 'ring');
  ring.setAttribute('role', 'img'); ring.setAttribute('aria-label', `${pct}% done`);
  ring.innerHTML = `<circle cx="50" cy="50" r="42" fill="none" stroke="#2f4640" stroke-width="10"/><circle cx="50" cy="50" r="42" fill="none" stroke="#8fd6b0" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(2.639 * pct).toFixed(1)} 264" transform="rotate(-90 50 50)"/><text x="50" y="58" text-anchor="middle">${pct}%</text>`;
  // what needs doing: re-reads and overdue first, then anything due in the next 14 days
  const soonDay = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const attention = items.filter(i => i.status === 'reread' || i.status === 'overdue' || (i.status === 'todo' && i.due && i.due <= soonDay))
    .sort((a, b) => ({ overdue: 0, reread: 1, todo: 2 }[a.status] - { overdue: 0, reread: 1, todo: 2 }[b.status]) || String(a.due).localeCompare(String(b.due)));
  const attn = attention.length ? el('section', { class: 'card attn' },
    el('p', { style: 'font-size: 14px; font-weight: 700; color: var(--amber); margin-bottom: 4px' }, `Needs your attention · ${attention.length}`),
    attention.slice(0, 4).map(i => el('a', { href: itemHref(i) },
      el('span', { class: 't', style: 'display: block' }, i.status === 'reread' ? `${i.title} updated to v${i.version}` : i.title),
      el('span', { class: 's', style: 'display: block' }, i.status === 'overdue' ? `Overdue since ${fmtDate(i.due)}` : i.status === 'reread' ? `Re-read and sign${i.due ? ' by ' + fmtDate(i.due) : ''}` : `Due ${fmtDate(i.due)}`)))) : null;
  const cats = Object.entries(CATS).map(([k, c]) => {
    const s = catStats(k), w = s.on.length ? Math.round(100 * s.done.length / s.on.length) : 0;
    const extra = [s.redo.length ? `${s.redo.length} to re-read or overdue` : null, s.avg != null ? `average ${s.avg}%` : null, s.soon ? `${s.soon} coming soon` : null].filter(Boolean).join(' · ');
    return el('a', { class: 'card cat', href: c.hash, style: `--c: ${c.colour}` },
      el('span', { class: 'top' }, el('span', {}, c.name), el('span', {}, s.on.length ? `${s.done.length} / ${s.on.length}` : 'Soon')),
      el('span', { class: 'bar' }, el('i', { style: `width: ${w}%` })),
      el('span', { class: 'small dim' }, extra || c.blurb));
  });
  const nextLesson = items.find(i => i.category !== 'policy' && i.status !== 'done') || items.filter(i => i.category !== 'policy' && i.status === 'done').pop();
  const cont = nextLesson ? el('a', { class: 'row', href: itemHref(nextLesson) },
    el('span', { style: `width: 44px; height: 44px; flex: none; border-radius: 12px; background: #4a3542; color: var(--pink); display: grid; place-items: center` }, icon(ICONS.pathway)),
    el('span', { class: 'grow' }, el('span', { class: 't', style: 'display: block' }, nextLesson.title),
      el('span', { class: 's', style: 'display: block' }, `${CATS[nextLesson.category].name} · ${nextLesson.status === 'done' ? `✓ ${nextLesson.best}% · watch again` : `${nextLesson.minutes} min · start`}`))) : null;
  const team = me.role !== 'staff' ? el('a', { class: 'row', href: '#admin' }, icon(ICONS.team), el('span', { class: 'grow t' }, 'Team training record'), el('span', { class: 'dim' }, '→')) : null;
  show(el('div', { class: 'screen pad-b' }, header(), el('div', { class: 'stack' },
    el('section', { class: 'card', style: 'display: flex; align-items: center; gap: 18px' }, ring,
      el('div', {}, el('p', { style: 'font-size: 17px; font-weight: 700' }, 'Your training'),
        el('p', { class: 'dim', style: 'font-size: 14px' }, `${done.length} of ${items.length} items done`),
        el('p', { class: 'dim', style: 'font-size: 14px' }, avg != null ? `Average score ${avg}%` : 'No scores yet'))),
    attn, el('h2', {}, 'Categories'), cats,
    cont ? el('h2', {}, 'Continue') : null, cont, team)), tabs('#home'));
  flushPending();
}

/* ---------- one category ---------- */
let filter = 'all';
async function viewCategory(cat) {
  if (!dash) { spinner(); const r = await loadDash(); if (!r.ok) return errorView(r); }
  const c = CATS[cat], s = catStats(cat);
  const head = el('header', { style: 'padding: 4px 0 14px' }, el('a', { class: 'back', href: '#home' }, '← Home'),
    el('h1', { style: 'margin-top: 8px' }, c.name),
    el('p', { class: 'dim small', style: 'margin-top: 4px' }, s.on.length ? `${s.done.length} of ${s.on.length} done${s.redo.length ? ` · ${s.redo.length} to re-read or overdue` : ''}${s.avg != null ? ` · average ${s.avg}%` : ''}` : c.blurb));
  const list = el('ul', { style: 'list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px' });
  const order = { overdue: 0, reread: 1, todo: 2, done: 3, soon: 4 };
  const draw = () => {
    const shown = s.all.filter(i => filter === 'all' || (filter === 'redo' ? i.status === 'reread' || i.status === 'overdue' : i.status === filter))
      .sort((a, b) => order[a.status] - order[b.status]);
    list.replaceChildren(...shown.map(i => {
      const sheet = CFG.cheatSheets && CFG.cheatSheets[i.id];
      const body = [el('span', { class: 'grow' }, el('span', { class: 't', style: 'display: block' }, i.title), el('span', { class: 's', style: 'display: block' }, itemMeta(i))), chip(i.status)];
      if (i.status === 'soon') return el('li', {}, el('div', { class: 'row soon' }, ...body));
      return el('li', {}, el('a', { class: 'row', href: itemHref(i) }, ...body),
        sheet ? el('a', { href: sheet, class: 'small', style: 'display: inline-block; margin: 6px 0 0 16px; color: var(--dim)' }, 'Cheat sheet') : null);
    }));
    if (!shown.length) list.append(el('li', { class: 'dim', style: 'padding: 20px 4px' }, s.all.length ? 'Nothing here.' : 'Nothing has been added yet.'));
  };
  let bar = null;
  if (cat === 'policy' && s.all.length) {
    const opts = [['all', `All ${s.all.length}`], ['todo', 'To do'], ['redo', 'Re-read / overdue'], ['done', 'Done']];
    bar = el('div', { class: 'filters', role: 'group', 'aria-label': 'Filter', style: 'margin-bottom: 12px' },
      opts.map(([k, label]) => el('button', { type: 'button', 'aria-pressed': String(filter === k), onclick: e => {
        filter = k; for (const b of bar.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); } }, label)));
  } else filter = 'all';
  draw();
  show(el('div', { class: 'screen pad-b' }, head, bar, list), tabs(c.hash));
}

/* ---------- one policy ---------- */
async function viewPolicy(id) {
  spinner();
  const r = await api('policy', { id });
  if (!r.ok) return errorView(r);
  const p = r.item, st = r.state;
  const state = { opened: st.opened, passed: st.passed, done: st.status === 'done' };
  const chipFor = st.status === 'done' ? chip('done') : chip(st.status);
  // step 1: the document
  const openMsg = el('p', { class: 'small', style: 'margin-top: 10px', hidden: true });
  const openBtn = el('button', { class: state.opened ? 'btn quiet' : 'btn blue', type: 'button', disabled: !p.hasPdf }, state.opened ? '✓ Opened · open again' : 'Open policy (PDF)');
  openBtn.onclick = async () => {
    const win = window.open('', '_blank');   // opened now, inside the tap, so a phone allows it
    openBtn.disabled = true; openBtn.textContent = 'Opening…';
    const d = await api('policyPdf', { id });
    openBtn.disabled = false;
    if (!d.ok) { win && win.close(); openMsg.textContent = d.message; openMsg.className = 'msg bad small'; openMsg.hidden = false; openBtn.textContent = 'Open policy (PDF)'; return; }
    const bytes = Uint8Array.from(atob(d.data), ch => ch.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: d.mime }));
    if (win) win.location.href = url;
    else { openMsg.replaceChildren('Your browser blocked the new tab. ', el('a', { href: url, target: '_blank', rel: 'noopener' }, 'Tap here to open the policy.')); openMsg.className = 'small'; openMsg.hidden = false; }
    state.opened = true; openBtn.className = 'btn quiet'; openBtn.textContent = '✓ Opened · open again'; refreshSign();
  };
  const step1 = el('section', { class: 'card' }, el('p', { class: 'step' }, 'Step 1 · Read'),
    el('p', { style: 'margin-bottom: 12px' }, p.hasPdf ? 'Open the full policy and read it through.' : 'The document for this policy has not been added yet.'), openBtn, openMsg);
  // step 2: key points
  const step2 = (p.points.length || p.changed) ? el('section', { class: 'card' }, el('p', { class: 'step' }, 'Step 2 · Key points'),
    p.changed ? el('p', { style: 'color: var(--amber); font-size: 14px; margin-bottom: 8px' }, `What changed in v${p.version}: ${p.changed}`) : null,
    el('ul', { style: 'margin: 0; padding-left: 18px; font-size: 15px; line-height: 1.55; display: flex; flex-direction: column; gap: 4px' }, p.points.map(t => el('li', {}, t)))) : null;
  // step 3: the quiz (graded by the server; answers never reach the phone before submitting)
  const answers = p.questions.map(() => null), qMsg = el('div', { role: 'status' });
  const qEls = p.questions.map((q, qi) => {
    const btns = q.opts.map((o, oi) => el('button', { type: 'button', class: 'opt', 'aria-pressed': 'false', onclick: () => {
      if (state.passed && !retake) return;
      answers[qi] = oi; btns.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === oi)); b.classList.remove('right', 'wrong'); }); submit.disabled = answers.some(a => a === null);
    } }, o));
    const why = el('p', { class: 'small dim', style: 'margin-top: 8px', hidden: true });
    return { box: el('div', { class: 'q' }, el('p', {}, `${qi + 1}. ${q.q}`), el('div', { class: 'stack', style: 'gap: 8px' }, btns), why), btns, why };
  });
  let retake = false;
  const submit = el('button', { class: 'btn full', type: 'button', disabled: true, style: 'margin-top: 14px' }, 'Check my answers');
  submit.onclick = async () => {
    submit.disabled = true; submit.textContent = 'Checking…';
    const g = await api('submitQuiz', { id, answers });
    submit.textContent = 'Check my answers';
    if (!g.ok) { qMsg.replaceChildren(el('p', { class: 'msg bad' }, g.message)); submit.disabled = false; return; }
    g.results.forEach((res, qi) => {
      const q = qEls[qi];
      q.btns[answers[qi]].classList.add(res.right ? 'right' : 'wrong');
      if (g.passed && res.correct != null) q.btns[res.correct].classList.add('right');
      q.why.textContent = g.passed ? res.why || '' : ''; q.why.hidden = !(g.passed && res.why);
    });
    if (g.passed) {
      state.passed = true; retake = false;
      qMsg.replaceChildren(el('p', { class: 'msg ok' }, `✓ Passed: ${g.right} of ${g.total} (${g.score}%).`));
      submit.hidden = true;
    } else {
      qMsg.replaceChildren(el('p', { class: 'msg bad' }, `${g.right} of ${g.total} (${g.score}%). The pass mark is ${g.pass}%. The ones marked red are wrong: read the policy again and try once more.`),
        el('button', { class: 'btn quiet', type: 'button', style: 'margin-top: 10px', onclick: () => {
          answers.fill(null); qEls.forEach(q => q.btns.forEach(b => { b.setAttribute('aria-pressed', 'false'); b.classList.remove('right', 'wrong'); }));
          qMsg.replaceChildren(); submit.disabled = true; } }, 'Try again'));
    }
    refreshSign();
  };
  const step3 = p.questions.length ? el('section', { class: 'card' }, el('p', { class: 'step' }, `Step 3 · Quiz · ${p.questions.length} questions · pass mark ${p.pass}%`),
    state.passed ? el('p', { class: 'msg ok', style: 'margin-bottom: 8px' }, `✓ You passed this quiz (best ${st.best}%).`) : null,
    state.passed ? null : qEls.map(q => q.box), state.passed ? null : submit, qMsg) : null;
  if (state.passed) submit.hidden = true;
  // step 4: sign off
  const agree = el('input', { type: 'checkbox', id: 'agree' });
  const sign = el('button', { class: 'btn full', type: 'button', style: 'margin-top: 14px' });
  const signMsg = el('p', { role: 'status' });
  function refreshSign() {
    if (state.done) { sign.disabled = true; sign.textContent = `✓ Signed ${fmtDate(state.signedAt || st.signedAt)}`; agree.checked = true; agree.disabled = true; return; }
    const need = [p.hasPdf && !state.opened ? 'open the policy' : null, p.questions.length && !state.passed ? 'pass the quiz' : null, !agree.checked ? 'tick the box' : null].filter(Boolean);
    sign.disabled = need.length > 0;
    sign.textContent = need.length ? `To sign: ${need.join(', ')}` : 'Sign off';
  }
  agree.onchange = refreshSign;
  sign.onclick = async () => {
    sign.disabled = true; sign.textContent = 'Signing…';
    const s = await api('sign', { id });
    if (!s.ok) { signMsg.replaceChildren(el('p', { class: 'msg bad', style: 'margin-top: 10px' }, s.message)); refreshSign(); return; }
    state.done = true; state.signedAt = s.signedAt; dash = null; refreshSign();
    signMsg.replaceChildren(el('p', { class: 'msg ok', style: 'margin-top: 10px' }, 'Thank you. Your sign-off is saved with your name, the date and the version.'));
  };
  refreshSign();
  const step4 = el('section', { class: 'card' }, el('p', { class: 'step' }, 'Step 4 · Sign off'),
    el('label', { class: 'check', for: 'agree' }, agree, el('span', {}, 'I have read and understood ', el('b', {}, `${p.title}, version ${p.version}`), '.')),
    sign, signMsg);
  show(el('div', { class: 'screen pad-b' },
    el('a', { class: 'back', href: '#policies' }, '← Policies'),
    el('div', { style: 'margin: 8px 0 14px' }, chipFor,
      el('h1', { style: 'margin-top: 10px; font-size: 25px' }, p.title),
      el('p', { class: 'dim small', style: 'margin-top: 6px' }, [`Version ${p.version}`, p.effective ? `effective ${fmtDate(p.effective)}` : null, st.status !== 'done' && p.due ? `sign by ${fmtDate(p.due)}` : null].filter(Boolean).join(' · ')),
      p.sub ? el('p', { class: 'dim small', style: 'margin-top: 2px' }, p.sub) : null),
    el('div', { class: 'stack' }, step1, step2, step3, step4)), tabs('#policies'));
}

/* ---------- team record (supervisors and admin) ---------- */
let adminTab = 'policy';
async function viewAdmin() {
  spinner();
  const r = await api('adminMatrix');
  if (!r.ok) return errorView(r);
  const isAdmin = me.role === 'admin';
  const pol = r.items.map((it, k) => ({ it, k })).filter(x => x.it.category === 'policy');
  const cells = (who, list) => list.map(x => who.cells[x.k]);
  const polCells = r.staff.flatMap(s => cells(s, pol));
  const pct = polCells.length ? Math.round(100 * polCells.filter(c => c.status === 'done').length / polCells.length) : null;
  const overdue = polCells.filter(c => c.status === 'overdue').length;
  const lessonScores = r.staff.flatMap(s => r.items.map((it, k) => it.category !== 'policy' ? s.cells[k] : null)).filter(c => c && c.best != null);
  const avgLesson = lessonScores.length ? Math.round(lessonScores.reduce((a, c) => a + c.best, 0) / lessonScores.length) : null;
  const kpi = (v, label, col) => el('div', { class: 'card kpi' }, el('b', { style: `color: ${col}` }, v), el('span', { class: 'small dim' }, label));
  const tabBtn = (k, label) => el('button', { type: 'button', 'aria-pressed': String(adminTab === k), onclick: () => { adminTab = k; viewAdminDraw(); } }, label);
  const area = el('div');
  function grid(cat) {
    const cols = r.items.map((it, k) => ({ it, k })).filter(x => x.it.category === cat);
    if (!cols.length) return el('p', { class: 'dim', style: 'padding: 16px' }, 'Nothing live in this category yet.');
    const statusCell = c => c.status === 'done' ? el('span', { class: 'chip done' }, c.best != null ? `✓ ${c.best}%` : '✓') : chip(c.status);
    return el('div', { class: 'tablewrap' }, el('table', { style: `min-width: ${220 + cols.length * 130}px` },
      el('thead', {}, el('tr', {}, el('th', {}, 'Staff'), cols.map(x => el('th', {}, x.it.title, el('br'), el('span', { style: 'font-weight: 400' }, cat === 'policy' ? `v${x.it.version}${x.it.due ? ' · due ' + fmtDate(x.it.due) : ''}` : ''))), el('th', { style: 'text-align: right; padding-right: 16px' }, 'Done'))),
      el('tbody', {}, r.staff.map(s => {
        const cs = cells(s, cols), n = cs.filter(c => c.status === 'done').length;
        return el('tr', {}, el('td', {}, el('b', {}, s.name), el('br'), el('span', { class: 'small dim' }, { admin: 'Admin', supervisor: 'Supervisor', staff: '' }[s.role])),
          cs.map(c => el('td', {}, statusCell(c))), el('td', { style: 'text-align: right; padding-right: 16px; font-weight: 700' }, `${n} / ${cols.length}`));
      }))));
  }
  function staffList() {
    const box = el('div', { class: 'stack' });
    if (isAdmin) {
      const nm = el('input', { class: 'input', placeholder: 'Full name', 'aria-label': 'New staff name' });
      const rl = el('select', { class: 'input', 'aria-label': 'Role' }, el('option', { value: '' }, 'Staff'), el('option', { value: 'Supervisor' }, 'Supervisor'), el('option', { value: 'Admin' }, 'Admin'));
      const pn = el('input', { class: 'input pin', inputmode: 'numeric', maxlength: '6', placeholder: 'Temporary PIN', 'aria-label': 'Temporary PIN' });
      const msg = el('p', { role: 'status' });
      box.append(el('form', { class: 'card stack', onsubmit: async e => {
        e.preventDefault();
        const x = await api('adminAddStaff', { name: nm.value, role: rl.value, pin: pn.value });
        msg.replaceChildren(el('p', { class: 'msg ' + (x.ok ? 'ok' : 'bad') }, x.ok ? `${nm.value} added. They make their own PIN at first sign-in.` : x.message));
        if (x.ok) setTimeout(viewAdmin, 900);
      } }, el('p', { style: 'font-weight: 700' }, 'Add a staff member'),
        el('div', { style: 'display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px' }, nm, rl, pn),
        el('button', { class: 'btn', type: 'submit', style: 'justify-self: start' }, 'Add'), msg));
    }
    box.append(el('div', { class: 'tablewrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'Name'), el('th', {}, 'Role'), el('th', {}, 'PIN'), isAdmin ? el('th', {}, '') : null)),
      el('tbody', {}, r.staff.map(s => {
        const act = isAdmin ? el('td', { style: 'white-space: nowrap' },
          el('button', { class: 'btn quiet small', type: 'button', onclick: async e => {
            const pin = String(Math.floor(1000 + Math.random() * 9000));
            const x = await api('adminResetPin', { name: s.name, pin });
            e.target.closest('td').replaceChildren(el('span', { class: x.ok ? '' : 'dim' }, x.ok ? `Temporary PIN: ${pin}. Tell ${firstName(s.name)} in person.` : x.message));
          } }, 'Reset PIN'), ' ',
          s.name === me.name ? null : el('button', { class: 'btn quiet small', type: 'button', onclick: async () => {
            if (!(await confirmInline(`Remove ${s.name} from the list? Their records are kept.`))) return;
            const x = await api('adminSetActive', { name: s.name, active: false }); if (x.ok) viewAdmin(); } }, 'Remove')) : null;
        return el('tr', {}, el('td', {}, s.name), el('td', {}, { admin: 'Admin', supervisor: 'Supervisor', staff: 'Staff' }[s.role]),
          el('td', {}, s.mustChange ? el('span', { class: 'chip reread' }, 'Not set yet') : el('span', { class: 'chip done' }, 'Set')), act);
      })))));
    if (r.inactive.length) box.append(el('p', { class: 'small dim' }, `Removed (records kept): ${r.inactive.join(', ')}. To bring someone back, set Active to TRUE in the Staff tab.`));
    return box;
  }
  function viewAdminDraw() {
    for (const b of tabRow.children) b.setAttribute('aria-pressed', String(b.textContent.startsWith({ policy: 'Policies', pathway: 'Clinical', skill: 'Practice', staff: 'Staff' }[adminTab])));
    area.replaceChildren(adminTab === 'staff' ? staffList() : grid(adminTab));
  }
  const tabRow = el('div', { class: 'filters', role: 'group', 'aria-label': 'View' },
    tabBtn('policy', 'Policies'), tabBtn('pathway', 'Clinical pathways'), tabBtn('skill', 'Practice skills'), tabBtn('staff', 'Staff & PINs'));
  const exportBtn = el('button', { class: 'btn small', type: 'button', onclick: () => exportCsv(r) }, 'Export for audit (CSV)');
  show(el('div', { class: 'screen wide pad-b' },
    el('a', { class: 'back', href: '#home' }, '← Home'),
    el('header', { style: 'display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: flex-end; margin: 6px 0 18px' },
      el('div', { class: 'grow' }, el('p', { class: 'small', style: 'color: var(--pink); font-weight: 600' }, 'BOC Pharmacy Learning · ' + (isAdmin ? 'Admin' : 'Supervisor')), el('h1', {}, 'Team training record')), exportBtn),
    el('div', { class: 'stack' },
      el('div', { class: 'kpis' }, kpi(pct == null ? '–' : pct + '%', 'Policy sign-offs complete', 'var(--blue)'), kpi(String(overdue), 'Overdue sign-offs', 'var(--amber)'),
        kpi(avgLesson == null ? '–' : avgLesson + '%', 'Average lesson score', 'var(--pink)'), kpi(String(r.staff.length), 'Active staff', 'var(--ink)')),
      tabRow, area,
      el('p', { class: 'small dim' }, 'A new policy version (change the Version in the Content tab) moves everyone who signed the old one to Re-read.'))), tabs('#admin'));
  viewAdminDraw();
}
function confirmInline(text) {
  return new Promise(res => {
    const box = el('div', { role: 'alertdialog', 'aria-label': text, style: 'position: fixed; inset: 0; z-index: 9; display: grid; place-items: center; background: rgba(0,0,0,.55); padding: 20px' },
      el('div', { class: 'card stack', style: 'max-width: 380px' }, el('p', {}, text),
        el('div', { style: 'display: flex; gap: 10px; justify-content: flex-end' },
          el('button', { class: 'btn quiet small', type: 'button', onclick: () => { box.remove(); res(false); } }, 'Cancel'),
          el('button', { class: 'btn small', type: 'button', onclick: () => { box.remove(); res(true); } }, 'Remove'))));
    document.body.append(box); box.querySelector('button').focus();
  });
}
function exportCsv(r) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Staff', 'Role', 'Category', 'Item', 'Version', 'Status', 'Best %', 'Signed'].map(q).join(',')];
  for (const s of r.staff) r.items.forEach((it, k) => { const c = s.cells[k];
    lines.push([s.name, s.role, it.category, it.title, it.version, STATUS[c.status] || c.status, c.best ?? '', c.signedAt || ''].map(q).join(',')); });
  const a = el('a', { href: URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' })), download: `training-record-${r.today}.csv` });
  document.body.append(a); a.click(); a.remove();
}

/* ---------- router ---------- */
function route() {
  if (!LS.get('token')) return viewLogin(CFG.apiUrl ? null : 'This app is not connected yet. The admin needs to add the Apps Script link to config.js.');
  if (!me) { spinner(); api('me').then(r => { if (r.ok) { me = r.me; LS.set('me', me); route(); } else if (r.error !== 'signin') errorView(r); }); return; }
  if (me.mustChange) return viewPin(true);
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'pin') return viewPin(false);
  if (h === 'pathways') return viewCategory('pathway');
  if (h === 'policies') return viewCategory('policy');
  if (h === 'skills') return viewCategory('skill');
  if (h.startsWith('policy/')) return viewPolicy(h.slice(7));
  if (h === 'admin' && me.role !== 'staff') return viewAdmin();
  return viewHome();
}
addEventListener('hashchange', route);
route();
}
