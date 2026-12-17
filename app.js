'use strict';
const $ = s => document.querySelector(s);
const LS = { seen: 'gh.seen.v1', gh: 'gh.api.v1' };
const STATUS = { released:['Released','#27d98a'], beta:['Beta','#5cb8ff'], wip:['In progress','#ffb020'], prototype:['Prototype','#c07cff'], archived:['Archived','#8f96b8'] };
const SRC = { github:'GitHub', ltp:'ltp.ovh', local:'Local' };
let cfg, games = [], gh = {}, seen = null, state = { q:'', src:'all', tag:'all', sort:'recent' };

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

function playUrl(g) {
  if (g.play) return g.play;
  if (g.source === 'ltp') return `${cfg.ltpBase}/${g.path || g.id}/`;
  if (g.source === 'local') return `games/${g.path || g.id}/`;
  return `https://${cfg.owner}.github.io/${g.repo}/`;
}
const repoUrl = g => g.repo ? `https://github.com/${cfg.owner}/${g.repo}` : null;
// Last update: newest of manifest date and live GitHub push date.
function lastUpdate(g) {
  const live = g.repo && gh[g.repo] ? gh[g.repo].slice(0, 10) : null;
  return [g.updated, live].filter(Boolean).sort().pop() || null;
}
const isRecent = g => g.added && Date.now() - new Date(g.added) < 14 * 864e5;
const sig = g => `${g.version || ''}|${lastUpdate(g) || ''}`;
function fmtDate(d) {
  if (!d) return '—';
  const days = Math.floor((Date.now() - new Date(d)) / 864e5);
  const abs = new Date(d).toLocaleDateString(undefined, { year:'numeric', month:'short', day:'numeric' });
  return days < 0 ? abs : days === 0 ? `Today` : days < 31 ? `${days}d ago · ${abs}` : abs;
}
// 'new' = id never seen; 'upd' = version or update date changed since last seen.
function flag(g) {
  if (!seen[g.id]) return 'new';
  return seen[g.id] !== sig(g) ? 'upd' : '';
}

async function fetchGitHub() {
  const c = load(LS.gh, null);
  if (c && Date.now() - c.t < 36e5) { gh = c.map; return; }
  try {
    const r = await fetch(`https://api.github.com/users/${cfg.owner}/repos?per_page=100&sort=pushed`);
    if (!r.ok) throw 0;
    gh = Object.fromEntries((await r.json()).map(x => [x.name, x.pushed_at]));
    save(LS.gh, { t: Date.now(), map: gh });
  } catch { gh = c ? c.map : {}; }
}

function persist() { // share 'seen' with the service worker (it cannot read localStorage)
  if (window.caches) caches.open('hub-state').then(c => c.put('state.json', new Response(JSON.stringify({ seen })))).catch(() => {});
}
function markSeen(ids) {
  games.filter(g => !ids || ids.includes(g.id)).forEach(g => seen[g.id] = sig(g));
  save(LS.seen, seen); persist(); render(); badge();
}
function badge() {
  const n = games.filter(flag).length;
  if ('setAppBadge' in navigator) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
  $('#markSeen').hidden = !n;
  document.title = n ? `(${n}) Games Hub` : 'Games Hub';
}

function card(g) {
  const f = flag(g), h = hue(g.id), st = STATUS[g.status] || [g.status || '—', '#8f96b8'];
  const r = repoUrl(g);
  return `<article class="card">
    <a class="stretch" href="${esc(playUrl(g))}" data-id="${esc(g.id)}" target="_blank" rel="noopener" aria-label="Play ${esc(g.title)}"></a>
    <div class="cover" style="background:linear-gradient(135deg,hsl(${h} 70% 38%),hsl(${(h + 60) % 360} 75% 28%))"><span>${esc(g.icon || '🎮')}</span></div>
    <div class="badges">${f === 'new' ? '<span class="badge pulse">NEW</span>' : f === 'upd' ? '<span class="badge upd">UPDATED</span>' : ''}</div>
    ${r ? `<a class="src-link" href="${esc(r)}" target="_blank" rel="noopener" title="Source code">&lt;/&gt;</a>` : ''}
    <div class="body"><h2>${esc(g.title)}</h2><p>${esc(g.desc)}</p>
      <button class="more" data-more="${esc(g.id)}">Details</button>
      <div class="meta"><span class="status-pill" style="--c:${st[1]}">${esc(st[0])}</span>
        <span class="tag">v${esc(g.version || '?')}</span><span class="src">${SRC[g.source] || g.source}</span></div>
      <div class="meta">Updated: ${esc(fmtDate(lastUpdate(g)))}</div>
      <div class="meta tagrow">${(g.tags || []).slice(0, 3).map(t => `<span class="tag">${esc(t)}</span>`).join('')}${(g.tags || []).length > 3 ? `<span class="tag">+${g.tags.length - 3}</span>` : ''}</div>
    </div></article>`;
}

function render() {
  const q = state.q.toLowerCase();
  let list = games.filter(g =>
    (state.src === 'all' || g.source === state.src) &&
    (state.tag === 'all' || (g.tags || []).includes(state.tag)) &&
    (!q || [g.title, g.desc, g.status, ...(g.tags || [])].join(' ').toLowerCase().includes(q)));
  const key = { recent: g => lastUpdate(g) || '', az: g => g.title.toLowerCase(), new: g => (flag(g) ? '1' : '0') + (lastUpdate(g) || '') };
  list.sort((a, b) => state.sort === 'az' ? key.az(a).localeCompare(key.az(b)) : key[state.sort](b).localeCompare(key[state.sort](a)));
  $('#grid').innerHTML = list.map(card).join('') || '<div class="empty">No games match.</div>';
  $('#status').textContent = `${list.length} of ${games.length} games`;
  const fresh = games.filter(flag);
  const w = $('#whatsnew');
  w.hidden = !fresh.length;
  w.innerHTML = fresh.length ? `<h3>What's new</h3>` + fresh.map(g => `<a href="${esc(playUrl(g))}" data-id="${esc(g.id)}" target="_blank" rel="noopener">${esc(g.icon || '🎮')} ${esc(g.title)} — ${flag(g) === 'new' ? 'new game' : 'updated to v' + esc(g.version || '?')}</a>`).join('') : '';
}
function openDetails(id) {
  const g = games.find(x => x.id === id), d = $('#details'), st = STATUS[g.status] || [g.status || '—'];
  const r = repoUrl(g);
  d.innerHTML = `<form method="dialog"><button class="x" aria-label="Close">✕</button></form>
    <h2>${esc(g.icon || '🎮')} ${esc(g.title)}</h2>
    <div class="meta"><span class="status-pill" style="--c:${(STATUS[g.status] || [0, '#8f96b8'])[1]}">${esc(st[0])}</span><span class="tag">v${esc(g.version || '?')}</span><span class="src">${SRC[g.source] || g.source}</span><span>Updated: ${esc(fmtDate(lastUpdate(g)))}</span></div>
    <p>${esc(g.desc)}</p>${g.blurb ? `<div class="blurb">${esc(g.blurb)}</div>` : ''}
    <div class="meta">${(g.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
    <div class="dact"><a class="btn primary" href="${esc(playUrl(g))}" data-id="${esc(g.id)}" target="_blank" rel="noopener">▶ Play</a>${r ? `<a class="btn" href="${esc(r)}" target="_blank" rel="noopener">Source</a>` : ''}</div>`;
  d.showModal();
}
function chips(el, items, key, limit = Infinity) {
  const all = items; let shown = items;
  const collapsed = items.length > limit && !el.dataset.open;
  if (collapsed) shown = [...items.slice(0, limit), ...(items.includes(state[key]) && !items.slice(0, limit).includes(state[key]) ? [state[key]] : [])];
  el.innerHTML = ['all', ...shown].map(v => `<button class="chip" aria-pressed="${state[key] === v}" data-v="${esc(v)}">${v === 'all' ? 'All' : esc(SRC[v] || v)}</button>`).join('') + (items.length > limit ? `<button class="chip" data-toggle>${collapsed ? `+${items.length - limit} more` : 'Less'}</button>` : '');
  el.onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    if ('toggle' in b.dataset) { el.dataset.open = collapsed ? '1' : ''; return chips(el, all, key, limit); }
    state[key] = b.dataset.v; chips(el, all, key, limit); render();
  };
}

async function init() {
  cfg = await (await fetch('games.json', { cache: 'no-cache' })).json();
  games = cfg.games;
  await fetchGitHub();
  const first = load(LS.seen, null) === null;
  seen = load(LS.seen, {});
  if (first) games.forEach(g => { if (!isRecent(g)) seen[g.id] = sig(g); }); // first visit: baseline, except games added in the last 14 days
  save(LS.seen, seen); persist();
  chips($('#sources'), [...new Set(games.map(g => g.source))], 'src');
  const cnt = {}; games.forEach(g => (g.tags || []).forEach(t => cnt[t] = (cnt[t] || 0) + 1));
  chips($('#tags'), Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a.localeCompare(b)), 'tag', 10);
  $('#q').oninput = e => { state.q = e.target.value; render(); };
  $('#sort').onchange = e => { state.sort = e.target.value; render(); };
  $('#markSeen').onclick = () => markSeen();
  document.body.addEventListener('click', e => {
    const m = e.target.closest('[data-more]');
    if (m) return openDetails(m.dataset.more); const a = e.target.closest('[data-id]'); if (a) setTimeout(() => markSeen([a.dataset.id]), 300); });
  render(); badge();
}
async function refresh() {
  try {
    const before = new Set(games.filter(flag).map(g => g.id + sig(g)));
    cfg = await (await fetch('games.json', { cache: 'no-store' })).json();
    games = cfg.games; await fetchGitHub();
    render(); badge();
    const fresh = games.filter(g => flag(g) && !before.has(g.id + sig(g)));
    if (fresh.length) announce(fresh);
  } catch {}
}
function announce(list) {
  const txt = list.map(g => (flag(g) === 'new' ? 'New game: ' : 'Updated: ') + g.title).join(' · ');
  const t = $('#toast'); t.hidden = false; t.textContent = '🎮 ' + txt; setTimeout(() => t.hidden = true, 8000);
  if ('Notification' in window && Notification.permission === 'granted')
    navigator.serviceWorker.ready.then(r => r.showNotification('Games Hub', { body: txt, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'games-hub' }));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) refresh(); }, 10 * 6e4);
$('#notify').onclick = async () => {
  const p = await Notification.requestPermission();
  if (p !== 'granted') return announce([{ title: 'notifications are blocked in browser settings' }]);
  const r = await navigator.serviceWorker.ready;
  try { await r.periodicSync.register('check-games', { minInterval: 6 * 36e5 }); } catch {}
  persist(); $('#notify').hidden = true;
  const t = $('#toast'); t.hidden = false; t.textContent = '🔔 Notifications on'; setTimeout(() => t.hidden = true, 4000);
};
if (!('Notification' in window) || Notification.permission !== 'default') $('#notify').hidden = true;
init().catch(() => { $('#status').textContent = 'Could not load games.json'; });

// PWA
let deferred;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#install').hidden = false; });
$('#install').onclick = async () => { deferred.prompt(); await deferred.userChoice; $('#install').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(reg => {
  reg.addEventListener('updatefound', () => reg.installing.addEventListener('statechange', function () {
    if (this.state === 'installed' && navigator.serviceWorker.controller) {
      const t = $('#toast'); t.hidden = false; t.innerHTML = 'New version of Games Hub <button class="primary" id="rl">Reload</button>';
      $('#rl').onclick = () => location.reload();
    }
  }));
});
