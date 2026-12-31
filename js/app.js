import { Matcher, norm } from './match.js';
import { tile } from './tile.js';
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sinehan.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sinehan.' + k, JSON.stringify(v)); } catch { } } };
let M, meta, frame = null, lines = null, box = null, job = 0, stream = null, current = null, scanJob = 0, camJob = 0, scanned = null, dots = [];

/* ---------- catalogue ---------- */
let dataReady, dataBad = 0;
const loadData = () => { dataBad = 0; dataReady = fetch('data/titles.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
  meta = d; M = new Matcher(d.rows.map(r => ({ t: r[0], y: r[1], tv: r[2], id: r[3], rt: r[4], lb: r[5], age: r[6], g: r[7].map(i => d.genres[i]), s: r[8], min: r[9], cast: r[10].map(i => d.people[i]), n: r[11], alt: r[12] }))); d.rows = null; drawDex();
  // every other film, a lighter file: loaded once the main list is up, so the first tap never waits for it
  fetch('data/more.json').then(r => r.ok ? r.json() : null).then(c => { if (c) { M.more(c, d.genres); drawDex(); } }).catch(() => {});
}); dataReady.catch(() => { dataBad = 1; $('#dex').innerHTML = '<p class="hint">Connect to the internet the first time. Connect, then open it again.</p>'; }); };
loadData(); const fresh = () => { crashes = 0; if (dataBad) loadData(); }; addEventListener('online', () => fresh()); // a failed start is tried again on the next scan, not only after closing the app

/* ---------- reader ---------- */
let W = null, seq = 0; const wait = new Map();
const READER = ['ort/ort.wasm.min.mjs', 'ort/ort-wasm-simd-threaded.mjs', 'ort/ort-wasm-simd-threaded.wasm', 'ocr/det.onnx', 'ocr/rec.onnx', 'ocr/keys.txt'];
// no word from the reader for 30 s while it owes an answer: it is stuck or was killed quietly, so a fresh one is made for the next read
let dog = 0; const arm = () => { clearTimeout(dog); if (wait.size) dog = setTimeout(() => { if (wait.size) { note({ err: 'no answer for 30 s' }); renew('slow'); } }, 30000); };
function renew(why) { const rest = [...wait.values()]; wait.clear(); W?.terminate(); W = null; for (const p of rest) p.no(new Error(why)); }
function drop(why) { crashes++; for (const p of [...wait.values()]) p.no(new Error(why)); wait.clear(); W?.terminate(); W = null; }
// the very first visit can load the reader before the offline helper is awake, so save it afterwards too
async function keep() { if (keep.done || !('serviceWorker' in navigator) || location.protocol !== 'https:') return; keep.done = 1; try { await navigator.serviceWorker.ready; const c = await caches.open('sinehan-reader-v1'); for (const f of READER) if (!await c.match('vendor/' + f)) await c.add('vendor/' + f); } catch { keep.done = 0; } }
const why = e => e?.message === 'old phone' ? 'Update your phone, or type the title' : e?.message === 'reader stopped' ? 'The reader stopped. Close the app, open it again, or type the title' : navigator.onLine === false ? 'Connect to the internet once to get ready' : 'Could not read that. Try again, or type the title';
function reader() {
  if (W) return W; W = new Worker('js/reader.js', { type: 'module' });
  W.onmessage = ({ data }) => { arm(); if (data.progress != null) { if (data.progress < 1 && !$('#scan').hidden) tip(`Getting ready ${Math.round(data.progress * 100)}%`); else if ($('#tip').textContent.startsWith('Getting ready')) tip(tapping ? 'Looking' : 'Getting ready'); return; } if (data.fatal) return drop(data.error); const p = wait.get(data.id); if (!p) return; wait.delete(data.id);
    if (data.error) { p.no(new Error(data.error)); renew('reader'); } else p.ok(data); }; // a read that failed inside can leave the reader broken, so the next read gets a new one
  W.onerror = () => drop('reader'); return W;
}
const note = o => { const l = store.get('log', []); l.push({ at: new Date().toISOString().slice(5, 19), ...o }); store.set('log', l.slice(-25)); };
let crashes = 0;
const ask = m => new Promise((ok, no) => { if (typeof OffscreenCanvas === 'undefined') return no(new Error('old phone')); if (crashes >= 2) return no(new Error('reader stopped')); const id = ++seq, t = performance.now(), sz = m.bmp ? m.bmp.width + 'x' + m.bmp.height : 'warm';
  wait.set(id, { ok: d => { crashes = 0; if (!m.warm) note({ sz, side: m.side, ms: Math.round(performance.now() - t), n: d.lines?.length, read: d.lines?.slice(0, 6).map(l => l.text.slice(0, 24)) }); ok(d); }, no: e => { note({ sz, side: m.side, err: String(e.message).slice(0, 80) }); no(e); } });
  reader().postMessage({ id, ...m }, m.bmp ? [m.bmp] : []); arm(); });
const tip = t => { $('#tip').textContent = t; };

/* ---------- what a rating means, for kids too ---------- */
const AGE = { 'G': [0, 'Okay for everyone', 'All ages can watch.'], 'PG': [1, 'Ask a grown-up first', 'Some parts may not suit young kids.'], 'PG-13': [2, 'Best for 13 and up', 'Some parts may not suit kids under 13.'], 'R': [3, 'Not for kids', 'Under 17 needs a parent watching too.'], 'NC-17': [3, 'Adults only', 'No one 17 or under.'], 'TV-Y': [0, 'Okay for everyone', 'Made for all kids.'], 'TV-G': [0, 'Okay for everyone', 'Most ages can watch.'], 'TV-Y7': [1, 'For 7 and up', 'Made for kids 7 and older.'], 'TV-PG': [1, 'Ask a grown-up first', 'Some parts may not suit young kids.'], 'TV-14': [2, 'Best for 14 and up', 'Not for kids under 14.'], 'TV-MA': [3, 'Not for kids', 'Made for adults.'] };
const age = r => {
  const a = AGE[r.age]; if (a) return { k: a[0], tag: r.age, say: a[1], why: a[2] };
  const m = /^(UK|DE)(PG|\d+)$/.exec(r.age || ''); if (!m) return { k: 9, tag: '?', say: 'Age unknown', why: 'It could be for adults only. Ask a grown-up.' };
  const who = m[1] === 'UK' ? 'This is the UK rating.' : 'This is the German rating.', n = +m[2];
  if (m[1] === 'DE' && n < 16) return { k: n < 12 ? 1 : 2, tag: 'DE ' + n, say: 'Ask a grown-up first', why: `Germany says ${n ? n + ' and up' : 'all ages'}. The US rating may be much stricter.` };
  return m[2] === 'PG' ? { k: 1, tag: 'PG', say: 'Ask a grown-up first', why: who } : n === 0 ? { k: 0, tag: 'All', say: 'Okay for everyone', why: who } : { k: n < 12 ? 1 : n < 15 ? 2 : 3, tag: n + '+', say: n >= 18 ? 'Adults only' : `Best for ${n} and up`, why: who };
};
const url = { im: r => `https://www.imdb.com/title/${r.id}/`, rt: r => r.rt ? `https://www.rottentomatoes.com/${r.rt}` : `https://www.rottentomatoes.com/search?search=${encodeURIComponent(r.t)}`, lb: r => r.lb ? `https://letterboxd.com/film/${r.lb}/` : `https://letterboxd.com/imdb/${r.id}/` };
const LB = '<span class="lbx" aria-hidden="true"><i></i><i></i><i></i></span>';
const link = (k, r) => `href="${esc(url[k](r))}" target="_blank" rel="noopener"`;
const im = r => r.s.im ? r.s.im[0].toFixed(1) : '', rt = r => r.s.rt ? r.s.rt[0] + '%' : '', lb = r => r.s.lb ? r.s.lb[0].toFixed(1) : '';

/* ---------- live numbers, only with the person's own free MDBList key ---------- */
async function live(r) {
  const key = store.get('key', ''); if (!key) return false;
  const c = store.get('live', {}), h = c[r.id]; let v = h && Date.now() - h.at < 6 * 864e5 ? h.v : null;
  if (!v) {
    const q = await fetch(`https://api.mdblist.com/imdb/${r.tv ? 'show' : 'movie'}/${r.id}?apikey=${encodeURIComponent(key)}`); if (!q.ok) throw new Error(q.status);
    const d = await q.json(), f = s => (d.ratings || []).find(x => x.source === s)?.value;
    v = { im: f('imdb'), rt: f('tomatoes'), lb: f('letterboxd'), age: d.certification || '' };
    c[r.id] = { at: Date.now(), v }; const ks = Object.keys(c); if (ks.length > 300) delete c[ks.sort((a, b) => c[a].at - c[b].at)[0]]; store.set('live', c);
  }
  const now = new Date().toISOString().slice(0, 7); for (const k of ['im', 'rt', 'lb']) if (v[k]) r.s[k] = [v[k], now]; if (AGE[v.age]) r.age = v.age; r.live = true; return true;
}

/* ---------- the one-tap answer ---------- */
const GO = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16l8-8M9 8h7v7"/></svg>';
// a score shows as a number; with no number the name itself is the button
const face = (k, v, n) => v ? `<b>${v}${k === 'lb' ? '<i class="st">★</i>' : ''}</b><small>${n}</small>` : k === 'lb' ? `${LB}<small>${n}</small>` : `<b class="src">${n}${GO}</b>`;
// Letterboxd's own ratings box carries the stars, so nothing else on screen repeats Letterboxd
const lbx = r => !r.tv && /^tt\d+$/.test(r.id) && !lb(r) && navigator.onLine !== false;
function chips(r) {
  const a = age(r), sc = (k, v, n) => `<a class="chip" ${link(k, r)} aria-label="${n}${v ? ' ' + v : ', open their page'}">${face(k, v, n)}</a>`, L = [
    [0, -114, `<span class="chip age k${a.k}${a.tag.length > 3 ? ' long' : ''}"><b>${a.tag}</b>${a.k === 9 ? '<small>Age unknown</small>' : ''}</span>`],
    ...(lbx(r) ? [[-114, 4, sc('im', im(r), 'IMDb')], [114, 4, sc('rt', rt(r), 'Tomatoes')]] : [[-114, -22, sc('im', im(r), 'IMDb')], [114, -22, sc('rt', rt(r), 'Tomatoes')], [-114, 46, sc('lb', lb(r), 'Letterboxd')]]),
    ...(r.g[0] && !lbx(r) ? [[114, 46, `<span class="chip kind"><b>${esc(r.g[0])}</b><small>${r.tv ? 'Show' : 'Movie'}</small></span>`]] : [])];
  return L.map(([x, y, h], i) => h.replace('class="chip', `style="--x:${x}px;--y:${y}px;--d:${i * 40}ms" class="chip`)).join('');
}
function show(r, at, others = [], unsure = false) {
  // a remake can share the name and carry a stricter rating, so it is always offered
  const same = o => norm(o.t) === norm(r.t), twins = (M.exact.get(norm(r.t)) || []).map(i => M.rows[i]).filter(o => o !== r && same(o) && o.n >= 15);
  others = [...new Set([...twins, ...others])].filter(o => o !== r).slice(0, 6);
  current = r; const draw = () => {
    if (current !== r) return; const a = age(r), strict = a.k === 9 ? null : twins.find(o => { const k = age(o).k; return k !== 9 && k > a.k; }), dates = ['im', 'rt'].map(k => r.s[k]?.[1]).filter(Boolean).sort();
    if (at) { $('#burst').style.left = at.x + 'px'; $('#burst').style.top = at.y + 'px'; $('#burst').innerHTML = '<span class="spot"></span><span class="lock"></span>' + chips(r); }
    const rate = (k, v, n) => `<a class="rate" ${link(k, r)} aria-label="${n}${v ? ' ' + v : ', open their page'}">${face(k, v, n)}</a>`, long = a.tag.length > 3 ? ' class="long"' : '';
    $('#card').innerHTML = `<button class="round x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h2>${esc(r.t)}</h2><p class="meta">${[r.y || '', r.tv ? 'TV show' : 'Movie', r.min ? `${r.min / 60 | 0}h ${r.min % 60}m` : ''].filter(Boolean).join(', ')}${r.g.length ? '<br>' + r.g.slice(0, 3).join(', ') : ''}</p>
${unsure ? '<p class="note">I think it is this one. Check the name.</p>' : ''}<div class="kid k${a.k}"><strong${long}>${a.tag}</strong><span><b>${a.say}</b>${a.why}</span></div>${strict ? `<p class="note">The ${strict.y} ${strict.tv ? 'show' : 'movie'} with this name is rated ${age(strict).tag}. Check the year.</p>` : ''}
${lbx(r) ? `<div class="lbox"><iframe title="Letterboxd ratings for ${esc(r.t)}" src="https://embed.letterboxd.com/imdb/${r.id}/embed-histogram/" scrolling="no" loading="lazy" referrerpolicy="no-referrer"></iframe></div>` : ''}
${at ? '' : `<div class="rates">${rate('im', im(r), 'IMDb')}${rate('rt', rt(r), 'Tomatoes')}${lbx(r) ? '' : rate('lb', lb(r), 'Letterboxd')}</div>`}
${others.length ? `<h3 class="q">Not this one?</h3><div class="also">${others.map((o, i) => `<button data-i="${i}" aria-label="${esc(o.t)}${o.y ? ' ' + o.y : ''}, ${age(o).k === 9 ? 'age unknown' : 'rated ' + age(o).tag}">${esc(o.t)}${o.y ? ` (${o.y})` : ''}<i class="dot k${age(o).k}">${age(o).tag}</i></button>`).join('')}</div>` : ''}
${r.live ? '<p class="asof">Fresh scores from MDBList.</p>' : dates.length ? `<p class="asof">Scores saved ${new Date(dates[0] + '-02').toLocaleDateString('en', { month: 'short', year: 'numeric' })}.</p>` : ''}`;
    $('#card').style.maxHeight = at ? Math.max(200, innerHeight - at.y - 80) + 'px' : ''; $('#card').hidden = false; $('#card').scrollTop = 0; $('#card .x').onclick = close; $('#card').querySelectorAll('.also button').forEach(b => b.onclick = () => show(others[b.dataset.i], at, [r, ...others.filter((_, i) => i != b.dataset.i)]));
  };
  draw(); live(r).then(ok => ok && draw()).catch(() => { });
  store.set('dex', [r.id, ...store.get('dex', []).filter(i => i !== r.id)].slice(0, 60)); drawDex();
}
function close() { $('#still').style.transform = ''; $('#marks').hidden = false; $('#card').hidden = true; $('#burst').innerHTML = ''; current = null; if (!$('#scan').hidden && frame) tip('Tap another one'); }
function rows(list) { return list.map(r => { const a = age(r), v = rt(r) || im(r); return `<button class="row" data-id="${r.id}"><span class="dot k${a.k}">${a.tag}</span><span><b>${esc(r.t)}</b><small>${[r.y || '', r.g[0]].filter(Boolean).join(', ')}</small></span>${v ? `<span class="sc">${v}<small>${rt(r) ? 'Tomatoes' : 'IMDb'}</small></span>` : ''}</button>`; }).join(''); }
const byId = id => M.byId(id);
function wire(el, done) { el.querySelectorAll('.row').forEach(b => b.onclick = () => { done?.(); show(byId(b.dataset.id)); }); }
function drawDex() { if (!M) return; const l = store.get('dex', []).map(byId).filter(Boolean); $('#dex').innerHTML = l.length ? `<h2>Your <b>movies</b></h2>${rows(l)}` : ''; wire($('#dex')); }

/* ---------- camera and screenshots ---------- */
function view() { const w = innerWidth, h = innerHeight, c = $('#still'), fit = c.classList.contains('fit'), s = (fit ? Math.min : Math.max)(w / c.width, h / c.height); return { s, ox: (w - c.width * s) / 2, oy: (h - c.height * s) / 2 }; }
function openScan() { job++; scanJob++; camJob++; W?.postMessage({ cancel: seq }); fresh(); scanned = null; dots = []; close(); $('#scan').hidden = false; document.body.classList.add('scanning'); $('#marks').innerHTML = ''; $('#burst').innerHTML = ''; frame = lines = null; $('#bAgain').hidden = true; $('#still').hidden = true; $('#back').hidden = true; }
async function camera() {
  openScan(); $('#vid').hidden = false; tip('Starting camera'); ask({ warm: 1 }).then(() => { keep(); if (!frame && !grabbing && $('#vid').videoWidth) tip('Tap a movie'); }, e => tip(why(e)));
  const me = camJob;
  try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); if (me !== camJob || $('#scan').hidden) return s.getTracks().forEach(t => t.stop()); stream = s; const v = $('#vid'); v.onloadeddata = v.onplaying = () => { if (me === camJob && !frame && !tapping && !grabbing && !$('#tip').textContent.startsWith('Getting ready')) tip('Tap a movie'); };
    s.getVideoTracks()[0].onended = () => { if (me === camJob && !frame && !document.hidden) camera(); }; // a call or another app took the camera
    v.srcObject = s; v.play().catch(() => { }); }
  catch { if (me !== camJob) return; stopCam(); $('#scan').hidden = true; document.body.classList.remove('scanning'); sheet('Camera is off', `<p>The camera is needed to see the screen. Allow it when your phone asks, or use a screenshot.</p><label class="pill" for="file">Use a screenshot</label>`); }
}
function stopCam() { camJob++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('#vid').srcObject = null; }
function put(src, w, h, fit) { const c = $('#still'), k = Math.min(1, 1920 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); c.classList.toggle('fit', fit); c.hidden = false; $('#vid').hidden = true; frame = c; const b = $('#back'); b.width = 64; b.height = Math.max(8, Math.round(64 * c.height / c.width)); b.getContext('2d').drawImage(c, 0, 0, b.width, b.height); b.hidden = false; $('#bAgain').hidden = false; }
async function photo(f) {
  if (!f) return; $('#sheet').open && $('#sheet').close(); openScan(); stopCam(); tip('Looking');
  let i; try { i = await createImageBitmap(f); } catch { try { const m = new Image(); m.src = URL.createObjectURL(f); await m.decode(); i = await createImageBitmap(m); URL.revokeObjectURL(m.src); } catch { $('#scan').hidden = true; document.body.classList.remove('scanning'); return sheet('That picture did not open', '<p>Try another screenshot.</p>'); } }
  put(i, i.width, i.height, true); i.close?.(); scanAll();
}
// read the whole picture once, then put a glowing dot on every title found
// The whole picture, for the dots. A tall screenshot is read in overlapping bands, or its small titles come out too tiny to read.
async function readAll(me) {
  const w = frame.width, h = frame.height; if (!$('#still').classList.contains('fit') || h < w * 1.3) return ask({ bmp: await createImageBitmap(frame), side: 960, max: 40 });
  const bh = Math.round(w * .95), n = Math.min(4, Math.ceil((h - bh * .2) / (bh * .8))), step = n > 1 ? (h - bh) / (n - 1) : 0, out = [];
  for (let i = 0; i < n; i++) { while (tapping) await new Promise(r => setTimeout(r, 120)); if (!frame || me !== scanJob) return { lines: out }; // a tap goes first
    const y0 = Math.round(i * step), r = await ask({ bmp: await createImageBitmap(frame, 0, y0, w, Math.min(bh, h - y0)), side: 960, max: 40 });
    for (const l of r.lines) { const m = { ...l, y: l.y + y0 }; if (!out.some(o => Math.abs(o.x - m.x) < m.h && Math.abs(o.y - m.y) < m.h * .6)) out.push(m); } }
  return { lines: out };
}
async function scanAll() {
  const me = ++scanJob, idle = () => !$('#burst').innerHTML && $('#card').hidden; scanned = frame; try {
    await dataReady; const r = lines ? { lines } : await readAll(me); if (me !== scanJob) return; lines = r.lines; keep();
    const v = view(), used = [], found = M.find(lines).filter(f => f.score > .5 && f.by === 'title');
    for (const f of found) { if (used.length >= 14) break; if (used.some(u => Math.hypot(u.x - f.x, u.y - f.y) < Math.max(f.h * 2.2, 46 / v.s) || u.row === f.row)) continue; used.push(f); }
    dots = used; $('#marks').innerHTML = used.map((f, i) => `<button data-i="${i}" aria-label="${esc(f.row.t)}"></button>`).join(''); place();
    $('#marks').querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); const f = dots[b.dataset.i], v = view(); tapAt(f.x * v.s + v.ox, f.y * v.s + v.oy, f); });
    if (idle()) tip(used.length ? 'Tap a movie' : 'Tap right on a movie');
  } catch (e) { if (me === scanJob) { scanned = null; if (idle()) tip(why(e)); } }
}
function place() { const v = view(); $('#marks').querySelectorAll('button').forEach((b, i) => { b.style.left = dots[i].x * v.s + v.ox + 'px'; b.style.top = dots[i].y * v.s + v.oy + 'px'; }); }
let wide = innerWidth; addEventListener('resize', () => { if ($('#scan').hidden || !frame) return; if (wide !== innerWidth) { wide = innerWidth; job++; close(); } place(); });
const id = l => l; let tapping = 0, grabbing = 0;
// A finger on the glass shakes the phone, and one frozen frame can be the blurred one: three frames over a fifth of a second, the crispest around the finger is kept.
async function sharpest(v, px, py) {
  const w = v.videoWidth, h = v.videoHeight, s = Math.max(innerWidth / w, innerHeight / h), tx = (px - (innerWidth - w * s) / 2) / s, ty = (py - (innerHeight - h * s) / 2) / s, cj = camJob; let best = null, top = -1;
  for (let i = 0; i < 3; i++) { if (i) await new Promise(r => setTimeout(r, 100)); if (cj !== camJob || !v.videoWidth) return best;
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, w, h);
    const R = Math.round(Math.min(w, h) * .16), x0 = Math.max(0, Math.min(w - 2 * R, Math.round(tx - R))), y0 = Math.max(0, Math.min(h - 2 * R, Math.round(ty - R))), p = g.getImageData(x0, y0, 2 * R, 2 * R).data, n = 2 * R; let e = 0;
    for (let y = 1; y < n - 1; y += 2) for (let x = 1; x < n - 1; x += 2) { const o = (y * n + x) * 4, a = p[o + 1] - p[o + 5], b = p[o + 1] - p[o + n * 4 + 1]; e += a * a + b * b; }
    if (e > top * 1.05) { top = e; best = c; } }
  return best;
}
async function tapAt(px, py, known) { tapping++; try { return await tapNow(px, py, known); } finally { tapping--; } }
async function tapNow(px, py, known) {
  if (!frame) { const v = $('#vid'); if (!v.videoWidth || v.readyState < 2) { tip('Starting camera'); v.play().catch(() => { }); return; }
    if (grabbing) return; grabbing = 1; tip('Looking'); const cj = camJob; let best; try { best = await sharpest(v, px, py); } finally { grabbing = 0; } if (cj !== camJob || !best) return; put(best, best.width, best.height, false); stopCam(); }
  const me = ++job, v = view(), at = { x: innerWidth / 2, y: Math.max(216, innerHeight * .3) };
  $('#card').hidden = true; current = null; $('#burst').style.left = px + 'px'; $('#burst').style.top = py + 'px'; $('#burst').innerHTML = '<span class="lock busy"></span>'; tip('Looking'); $('#marks').hidden = true;
  try {
    await dataReady; const tap = { x: (px - v.ox) / v.s, y: (py - v.oy) / v.s }, size = Math.max(frame.width, frame.height);
    // a close look around the finger, about one poster big
    const u = Math.min(innerWidth, innerHeight), cw = Math.min(frame.width, u * .62 / v.s), ch = Math.min(frame.height, u * .9 / v.s), cx = Math.max(0, Math.min(frame.width - cw, tap.x - cw / 2)), cy = Math.max(0, Math.min(frame.height - ch, tap.y - ch / 2));
    // The poster under the finger. When its edges can be found, that box alone is read, bigger and whole: the poster next door cannot answer for it.
    const bx = tile(frame, tap.x, tap.y, cw * 1.1); let fb = [], keepIn = (l) => l;
    if (bx) { const m = .05, ox = Math.max(0, bx.x - bx.w * m), oy = Math.max(0, bx.y - bx.h * m), bw = Math.min(frame.width - ox, bx.w * (1 + 2 * m)), bh = Math.min(frame.height - oy, bx.h * (1 + 2 * m));
      const r = await ask({ bmp: await createImageBitmap(frame, ox, oy, bw, bh), side: Math.round(Math.min(1280, Math.max(800, 2.2 * Math.max(bw, bh))) / 32) * 32, max: 16 }); if (me !== job) return;
      fb = M.find(r.lines, { x: tap.x - ox, y: tap.y - oy }, bh);
      if (fb[0] && M.sequel(fb[0].row)) { /* the name has longer versions (Top Gun: Maverick): small words under it read differently at another size, so look once more */
        const r2 = await ask({ bmp: await createImageBitmap(frame, ox, oy, bw, bh), side: 1120, max: 16 }); if (me !== job) return;
        fb = [...fb, ...M.find(r2.lines, { x: tap.x - ox, y: tap.y - oy }, bh)].sort((a, b) => b.score - a.score).filter((x, i, l) => l.findIndex(y => y.row === x.row) === i); } const under = fb.some(x => x.by === 'title') ? .1 : .45; // no name inside the box: it may be written under the picture
      const inside = (x, y) => x > bx.x - bx.w * .1 && x < bx.x + bx.w * 1.1 && y > bx.y - bx.h * .1 && y < bx.y + bx.h * (1 + under);
      keepIn = (l, ax, ay) => l.filter(a => a.g ? a.g.every(q => inside(q.x + ax, q.y + ay)) : inside(a.x + ax, a.y + ay)); } // every word of the name must sit in the box, not just their middle
    let f = fb, guard = id; const sure = fb[0]?.by === 'title' && fb[0].score >= .5; // the whole poster was read, so a sequel number would have been seen: no second guessing
    if (!sure) { // no box, or the box did not settle it: the looks around the finger, and with a box only what they find inside it counts
      const near = await ask({ bmp: await createImageBitmap(frame, cx, cy, cw, ch), side: 800, max: 24 }); if (me !== job) return;
      f = keepIn(M.find(near.lines, { x: tap.x - cx, y: tap.y - cy }, ch), cx, cy);
      // and a tight look, one small tile big: a title that is tiny in the wide look is large here (a TV menu across the room)
      const tw = Math.min(frame.width, cw * .66), th = Math.min(frame.height, cw * .46), tx = Math.max(0, Math.min(frame.width - tw, tap.x - tw / 2)), ty = Math.max(0, Math.min(frame.height - th, tap.y - th / 2));
      const tight = await ask({ bmp: await createImageBitmap(frame, tx, ty, tw, th), side: 800, max: 12 }); if (me !== job) return;
      const ft = keepIn(M.find(tight.lines, { x: tap.x - tx, y: tap.y - ty }, th * 1.6), tx, ty); guard = (l, whole) => M.neighbours(l, whole ? { cx: 0, cy: 0, ch } : { cx, cy, ch }, tight.lines, { tx, ty, tw, th }, ft);
      f = [...fb, ...guard(f), ...ft].sort((a, b) => b.score - a.score).filter((x, i, l) => l.findIndex(y => y.row === x.row) === i);
    }
    if (!sure && !known && (!f.length || f[0].score < .5 || M.sequel(f[0].row))) { // unsure, or the name has longer versions (a sequel): look once more, closer
      { // one tile, closer still: fancy lettering that came out garbled at one size often reads cleanly at another
        const sw = Math.min(frame.width, cw * .5), sh = Math.min(frame.height, cw * .36), sx = Math.max(0, Math.min(frame.width - sw, tap.x - sw / 2)), sy = Math.max(0, Math.min(frame.height - sh, tap.y - sh / 2));
        const small = await ask({ bmp: await createImageBitmap(frame, sx, sy, sw, sh), side: 800, max: 12 }); if (me !== job) return;
        f = [...f, ...keepIn(M.find(small.lines, { x: tap.x - sx, y: tap.y - sy }, sh * 2), sx, sy)].sort((a, b) => b.score - a.score).filter((x, i, l) => l.findIndex(y => y.row === x.row) === i);
      }
      const again = f[0]?.score >= .6 && !M.sequel(f[0].row) ? { lines: [] } : await ask({ bmp: await createImageBitmap(frame, cx, cy, cw, ch), side: 1120, max: 24 }); if (me !== job) return;
      f = [...f, ...guard(keepIn(M.find(again.lines, { x: tap.x - cx, y: tap.y - cy }, ch), cx, cy))].sort((a, b) => b.score - a.score).filter((x, i, l) => l.findIndex(y => y.row === x.row) === i);
      // the whole name read up close (Now You See Me: Now You Don't) beats its first half read from one look
      const whole = f[0] && f.find(x => x !== f[0] && x.score >= .5 && x.k && norm(x.row.t).length > norm(f[0].row.t).length && norm(x.row.t).startsWith(norm(f[0].row.t)) && Math.abs(norm(x.row.t).length - x.k.length) <= 2); if (whole) f = [whole, ...f.filter(x => x !== whole)];
    }
    // a dot read from far away can miss half a name (Breaking / Breaking Bad), so a longer name read up close wins
    const fuller = known && f[0]?.score > .5 && f[0].row !== known.row && norm(f[0].row.t).length > norm(known.row.t).length && (norm(f[0].row.t).includes(norm(known.row.t)) || (f[0].g?.length > 1 && Math.abs(norm(f[0].row.t).length - f[0].k.length) <= 2));
    // the dot was read from far away; a confident answer from the close looks replaces it
    if (known) f = fuller || (f[0]?.score >= .6 && f[0].row !== known.row) ? f : [known, ...f.filter(x => x.row !== known.row)];
    else if (!f.length || f[0].score < .42) { if (!lines) { const r = await ask({ bmp: await createImageBitmap(frame), side: 960, max: 40 }); if (me !== job) return; lines = r.lines; } f = [...f, ...guard(keepIn(M.find(lines, tap, size * .6), 0, 0), true)].sort((a, b) => b.score - a.score).filter((x, i, a) => a.findIndex(y => y.row === x.row) === i); }
    $('#marks').hidden = false;
    if (!f.length || f[0].score < .32) { $('#burst').innerHTML = ''; tip('Can’t read it. Move closer, or type it'); return miss(); }
    tip(''); $('#marks').hidden = true;
    // bring the tapped poster to the middle, so its scores fit around it
    const z = Math.max(1, Math.min(3, $('#still').classList.contains('fit') ? 150 / (innerWidth * .2) * Math.max(1, frame.width / frame.height * .56) : 1.25));
    $('#still').style.transform = `translate(${at.x - px * z}px,${at.y - py * z}px) scale(${z})`; show(f[0].row, at, f.slice(1, 5).filter(x => x.score > f[0].score * .45).map(x => x.row), !known && (f[0].by === 'cast' || f[0].score < .5)); if (scanned !== frame && $('#still').classList.contains('fit')) scanAll();
  } catch (e) { console.error(e); if (me === job) { $('#burst').innerHTML = ''; $('#marks').hidden = false; tip(why(e)); } }
}
function miss() { $('#card').innerHTML = '<h2>Which one is it?</h2><p class="meta">The title was too fancy or too small to read.</p><div class="two"><button class="pill" id="mT">Type it</button><button class="pill dark" id="mA">Try again</button></div>'; $('#card').hidden = false; $('#mT').onclick = () => { $('#card').hidden = true; typeIt(); }; $('#mA').onclick = () => $('#still').classList.contains('fit') ? close() : $('#bAgain').onclick(); }

/* ---------- sheets ---------- */
function sheet(t, html) { const d = $('#sheet'); d.innerHTML = `<div class="sh"><div class="bar"><h2>${t}</h2><button class="round" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${html}</div>`; d.querySelector('.bar button').onclick = () => d.close(); if (!d.open) d.showModal(); return d; }
function typeIt() {
  const d = sheet('Find a title', '<input class="in" type="search" placeholder="Movie or show" autocomplete="off" aria-label="Movie or show"><div id="res"></div>'), i = d.querySelector('.in'); i.focus();
  i.oninput = () => { if (!M) return; const l = M.search(i.value); d.querySelector('#res').innerHTML = l.length ? rows(l) : i.value.trim().length > 2 ? '<p>No match yet. Check the spelling.</p>' : ''; wire(d.querySelector('#res'), () => d.close()); };
}
function more() {
  const d = sheet('sine<i class="pt">.</i>', `<button class="pill" id="sFilm" style="width:100%">Watch how it works</button>${installed() ? '' : '<button class="pill dark" id="sHome" style="width:100%;margin-top:10px">Add to Home Screen</button>'}
<h3>See Letterboxd scores inside the app</h3><p>Make a free account at <a href="https://mdblist.com/preferences/" target="_blank" rel="noopener">mdblist.com</a>, copy your API key and paste it here. It also keeps every score fresh. Without it, the Letterboxd button opens their page.</p>
<input class="in" id="sKey" placeholder="Paste your key" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="MDBList key" value="${esc(store.get('key', ''))}"><button class="pill dark" id="sSave" style="width:100%">Save</button><p id="sMsg" role="status" style="margin-top:12px"></p>
<h3>Private</h3><p>Pictures stay on your phone. Nothing is uploaded. To show its stars, Letterboxd is asked for the one movie you tapped.</p><h3>Something not working?</h3><p>This copies a short report of your last scans (no pictures), so it can be fixed.</p><button class="pill dark" id="sLog" style="width:100%">Copy report</button><h3>Where the facts come from</h3><p>Titles, genres, age ratings and saved scores come from <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0)${meta ? `, saved ${meta.made}` : ''}. Fresh scores come from MDBList when you add a key. Age ratings are the US ones, or the UK or German one when there is no US rating. Most TV shows have no saved age rating, so they say Age unknown. The Letterboxd stars are Letterboxd’s own ratings box, loaded from letterboxd.com for the movie you tapped. This app is not connected to IMDb, Rotten Tomatoes or Letterboxd.</p>`);
  d.querySelector('#sFilm').onclick = () => { d.close(); intro(); }; const sh = d.querySelector('#sHome'); if (sh) sh.onclick = () => addHome(); d.querySelector('#sLog').onclick = async e => { const t = JSON.stringify({ ua: navigator.userAgent, screen: [innerWidth, innerHeight, devicePixelRatio], app: installed(), log: store.get('log', []) }); try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; } catch { const a = document.createElement('textarea'); a.className = 'in'; a.value = t; a.rows = 6; e.target.after(a); a.select(); } };
  d.querySelector('#sSave').onclick = async () => { const k = d.querySelector('#sKey').value.trim(), m = d.querySelector('#sMsg'); store.set('key', k); store.set('live', {}); if (!k) { m.textContent = 'Key removed.'; return; } m.textContent = 'Checking'; try { await dataReady; await live({ ...byId('tt1375666'), s: {} }); m.textContent = 'It works. Scores now show in one tap.'; } catch (e) { if (['401', '403'].includes(e.message)) { store.set('key', ''); m.textContent = 'That key did not work. Copy it again from mdblist.com.'; } else m.textContent = 'Saved. Could not check it right now.'; } };
}

// --- Add to Home Screen: shown as pictures, because a new user only sees a web page until they do this
const ua = navigator.userAgent, isAndroid = /Android/.test(ua), isIOS = !isAndroid && (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const inApp = /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|musical_ly|Snapchat/i.test(ua);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let installEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; }); addEventListener('appinstalled', () => { $('#bHome').hidden = true; });
const IC = { share: '<svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>', plus: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>', dots: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>', safari: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>' };
const step = (n, pic, words) => `<li><i>${n}</i><span class="pic">${pic}</span><b>${words}</b></li>`;
function addHome(auto) {
  if (installed()) return; if (auto) store.set('home', 1);
  const app = '<span class="app"><img src="icon-192.png" alt=""><em>sine.</em></span>';
  let steps;
  if (inApp) steps = step(1, IC.dots, 'Tap the dots') + step(2, IC.safari, isIOS ? 'Open in Safari' : 'Open in Chrome') + step(3, app, 'Then come back here');
  else if (isIOS) steps = step(1, `${IC.dots}<u>or</u>${IC.share}`, 'Tap Share') + step(2, `<span class="rowpic">Add to Home Screen ${IC.plus}</span>`, 'Scroll, tap this') + step(3, app, 'Tap Add');
  else if (installEvt) steps = step(1, app, 'One tap') + `<li class="go"><button class="pill" id="hGo" style="width:100%">Install</button></li>`;
  else steps = step(1, '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>', 'Tap the menu') + step(2, `<span class="rowpic">Add to Home screen ${IC.plus}</span>`, 'Tap this') + step(3, app, 'Tap Add');
  const d = sheet('Keep sine<i class="pt">.</i> as an app', `<p>Put it on your Home Screen. It opens full screen, like any app.</p><ol class="steps">${steps}</ol>`);
  const go = d.querySelector('#hGo'); if (go) go.onclick = async () => { d.close(); installEvt.prompt(); await installEvt.userChoice.catch(() => { }); installEvt = null; };
}
function homeHint() { const b = $('#bHome'); if (!b) return; const show = !installed() && (isIOS || isAndroid); b.hidden = !show; b.onclick = () => addHome(); if (show && !store.get('home', 0) && $('#film').hidden && !$('#sheet').open) addHome(true); }
async function intro() { const { play } = await import('./intro.js'); play($('#film'), () => { store.set('seen', 1); setTimeout(homeHint, 500); }); }

$('#lens').onclick = () => { crashes = 0; camera(); }; $('#file').onchange = e => { crashes = 0; photo(e.target.files[0]); e.target.value = ''; }; $('#bType').onclick = typeIt; $('#bMore').onclick = more;
$('#bBack').onclick = () => { job++; scanJob++; W?.postMessage({ cancel: seq }); close(); stopCam(); frame = null; $('#scan').hidden = true; document.body.classList.remove('scanning'); }; $('#bAgain').onclick = () => { job++; crashes = 0; camera(); };
$('#scan').onclick = e => { if (e.target.closest('button,a')) return; if (!$('#card').hidden && current) return close(); tapAt(e.clientX, e.clientY); };
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f) photo(f); });
document.addEventListener('visibilitychange', () => { arm(); if (document.hidden) stopCam(); else if (!$('#scan').hidden && !frame) camera(); });
if (!store.get('seen', 0)) intro(); else setTimeout(homeHint, 900);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
