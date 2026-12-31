// Turns the words read off a screen into a film or show from the catalogue.
export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
// letters the reader mixes up on fancy posters cost less than a real difference
const LOOK = new Set('mn nm nh hn eo oe co oc ce ec il li l1 1l i1 1i o0 0o dg gd qo oq bh hb vy yv uv vu wm mw s5 5s b8 8b rn tl lt it ti ft tf ao oa ae ea lj jl ij ji kh hk og go'.split(' '));
function dist(a, b, lim) { // edit distance, stops early past lim
  if (Math.abs(a.length - b.length) > lim) return lim + 1;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; let lo = i; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : LOOK.has(a[i - 1] + b[j - 1]) ? .45 : 1)); if (c[j] < lo) lo = c[j]; } if (lo > lim) return lim + 1; p = c; }
  return p[b.length];
}
const grams = s => { const o = new Set(), t = '^' + s + '$'; for (let i = 0; i < t.length - 2; i++) o.add(t.slice(i, i + 3)); return o; };
// words that belong to the streaming app or the poster's small print, never the title
const UI = new Set('play mylist top10 home search netflix movies movie series shows tvshows trailer watchnow watch moreinfo info new newepisodes newseason continuewatching trendingnow popular disney primevideo hbomax max hulu appletv youtube categories originals download downloads intheaters intheatres comingsoon onlyintheaters nowplaying imax originalfilm originalseries signin more seeall library foryou recentlyadded'.split(' '));
const junk = k => UI.has(k) || /^\d{1,2}$/.test(k) || /^(january|february|march|april|may|june|july|august|september|october|november|december)\d{1,4}$/.test(k);
export class Matcher {
  // rows: {t, y, n, alt:[...], cast:[...]}
  constructor(rows) {
    this.reach = .32; this.rows = rows; this.names = []; this.exact = new Map(); this.tri = new Map(); this.people = new Map(); this.word = new Map();
    rows.forEach((r, i) => {
      for (const k of new Set([r.t, ...(r.alt || [])].map(norm))) {
        if (!k) continue; const id = this.names.length; this.names.push([k, i]);
        this.exact.has(k) ? this.exact.get(k).push(i) : this.exact.set(k, [i]);
        if (k.length >= 5) for (const g of grams(k)) this.tri.has(g) ? this.tri.get(g).push(id) : this.tri.set(g, [id]);
      }
      // one readable word of a well-known title is still a clue
      if (r.n >= 25) { const ws = r.t.split(/[\s:,\-–]+/).map(norm).filter(w => w.length >= 4); if (ws.length > 1 || norm(r.t) !== ws[0]) for (const w of new Set(ws)) this.word.has(w) ? this.word.get(w).push(i) : this.word.set(w, [i]); }
      for (const c of r.cast || []) for (const k of new Set([norm(c), norm(c.split(' ').slice(-1)[0])])) if (k.length >= 5) { const l = this.people.get(k); l ? l.push(i) : this.people.set(k, [i]); }
    });
    const idx = m => { const g = new Map(); for (const w of m.keys()) if (w.length >= 5) for (const x of grams(w)) g.has(x) ? g.get(x).push(w) : g.set(x, [w]); return g; };
    this.wordTri = idx(this.word); this.peopleTri = idx(this.people);
  }
  close(map, tri, k) { // [[rows, closeness]] for a word that may be misread
    if (map.has(k)) return [[map.get(k), 1]]; if (k.length < 6) return [];
    const hit = new Map(), gs = grams(k); for (const g of gs) for (const w of tri.get(g) || []) hit.set(w, (hit.get(w) || 0) + 1);
    return [...hit].filter(([, n]) => n >= gs.size * .3).sort((a, b) => b[1] - a[1]).filter(([w]) => Math.abs(w.length - k.length) <= 2).slice(0, 40).map(([w]) => [map.get(w), 1 - dist(k, w, 1.5) / k.length]).filter(([, c]) => c >= .78).slice(0, 4);
  }
  look(k) { // [[row, 0..1 closeness]]
    const out = new Map(); for (const i of this.exact.get(k) || []) out.set(i, 1);
    if (k.length >= 5) {
      const hit = new Map(), gs = grams(k); for (const g of gs) { const l = this.tri.get(g); if (l && l.length < 6000) for (const id of l) hit.set(id, (hit.get(id) || 0) + 1); }
      const top = [...hit].filter(([, n]) => n >= Math.max(1, gs.size * .22)).sort((a, b) => b[1] - a[1] || this.rows[this.names[b[0]][1]].n - this.rows[this.names[a[0]][1]].n).slice(0, 160), lim = k.length < 9 ? 1 : k.length < 14 ? 2 : 3; // at most about a fifth of the letters may be misread
      for (const [id] of top) { const [nm, i] = this.names[id], d = dist(k, nm, lim); if (d <= lim) { const s = 1 - d / Math.max(k.length, nm.length) * 1.5; if (s > (out.get(i) || 0)) out.set(i, s); } }
    }
    for (const [wl, near] of this.close(this.word, this.wordTri, k)) if (wl.length < 40) for (const i of wl) { const c = (.62 + .3 * Math.min(1, k.length / norm(this.rows[i].t).length)) * near * near; if (c > (out.get(i) || 0)) out.set(i, c); }
    return out;
  }
  // lines: [{text,conf,x,y,w,h}], tap: {x,y} in the same units (optional). Returns best first.
  find(lines, tap, size = 1000) {
    if (!lines.length) return [];
    const big = Math.max(...lines.map(l => l.h)), cand = [], L = lines.map(l => ({ ...l, k: norm(l.text) })).filter(l => l.k && !junk(l.k));
    if (!L.length) return [];
    for (const l of L) cand.push([l.k, l.h, l.x, l.y, l.conf, 1, [l]]);
    // titles set on two or three lines
    const under = (a, b) => b.y > a.y && b.y - a.y < (a.h + b.h) * 1.1 && Math.abs(a.x - b.x) < Math.max(a.w, b.w) * .75;
    const beside = (a, b) => b.x > a.x && Math.abs(a.y - b.y) < Math.min(a.h, b.h) * .6 && b.x - b.w / 2 - (a.x + a.w / 2) < Math.max(a.h, b.h) * 1.2;
    const add = g => cand.push([g.map(l => l.k).join(''), Math.max(...g.map(l => l.h)) * 1.02, g.reduce((s, l) => s + l.x, 0) / g.length, g.reduce((s, l) => s + l.y, 0) / g.length, Math.min(...g.map(l => l.conf)), g.length, g]);
    for (const a of L) for (const b of L) if (a !== b && (under(a, b) || beside(a, b))) { add([a, b]); add([b, a]); for (const c of L) if (c !== a && c !== b && (under(b, c) || beside(b, c))) add([a, b, c]); }
    const near = (x, y) => tap ? Math.exp(-Math.hypot(x - tap.x, (y - tap.y) * .7) / (size * this.reach)) : 1;
    const who = new Map(); // people named near the tap back up a title, or give it away when the title is unreadable
    for (const l of L) { const hit = new Map(); for (const k of new Set([l.k, ...l.text.split(/[\s,·.]+/).map(norm)])) if (k.length >= 5) for (const [pl, c] of this.close(this.people, this.peopleTri, k)) for (const i of pl) hit.set(i, Math.max(c, hit.get(i) || 0)); for (const [i, q] of hit) { const e = who.get(i) || who.set(i, { n: 0, x: 0, y: 0 }).get(i); e.n += near(l.x, l.y) * q; e.c = (e.c || 0) + 1; e.x += l.x; e.y += l.y; } }
    const best = new Map();
    // a lone number after a name is a sequel number (Toy Story 3), unless it is far bigger or smaller than the name (a Top 10 rank, a date)
    const D = lines.map(l => ({ ...l, k: norm(l.text) })).filter(l => /^[2-9]$/.test(l.k));
    if (D.length) for (const c of [...cand]) { const g = c[6], a = g[g.length - 1], mh = Math.max(...g.map(l => l.h)); for (const d of D) if ((under(a, d) || beside(a, d)) && d.h <= mh * 1.6 && d.h >= mh * .4) add([...g, d]); }
    for (const [k, h, x, y, conf, parts, g] of cand) {
      if (k.length < 2) continue; const rel = h / big;
      if (k.length <= 3 && (rel < .6 || conf < .8)) continue;
      const num = parts > 1 && /^(\D{5,})([2-9])$/.exec(k);
      if (num && !this.exact.has(k)) { const ser = this.series(num[1]), r = ser.length >= 3 && ser[num[2] - 1], i = r ? this.rows.indexOf(r) : -1; if (r) { const s = .95 * (.75 + .25 * Math.min(1, k.length / 9)) * (.25 + .75 * near(x, y)) * (.6 + .4 * conf); const o = best.get(i); if (!o || s > o.score) best.set(i, { row: r, score: s, x, y, h, by: 'title', g, k: norm(r.t) }); } }
      for (let [i, c] of this.look(k)) {
        const r = this.rows[i]; if (c < 1 && conf < .6) continue; if (c === 1 && norm(r.t) !== k) c = .93; // a shaky read may only match a name exactly if (c < 1 && r.n < 6 && k.length < 9) continue;
        const s = c ** 1.4 * (.35 + .4 * Math.sqrt(Math.min(1, rel)) + .25 * Math.min(1, k.length / 9)) * (.5 + .5 * Math.min(1, Math.log1p(r.n) / 4.4)) * (.25 + .75 * near(x, y)) * (.6 + .4 * conf) * (parts > 1 && c > .9 ? 1.25 : 1) + Math.min(.3, .15 * (who.get(i)?.n || 0));
        const o = best.get(i); if (!o || s > o.score) best.set(i, { row: r, score: s, x, y, h, by: 'title', g, k });
      }
    }
    for (const [i, e] of who) if (e.c >= 2 && !best.has(i)) { const r = this.rows[i]; best.set(i, { row: r, score: Math.min(.62, .24 * e.n + .05 * Math.log1p(r.n)), x: e.x / e.c, y: e.y / e.c, by: 'cast' }); }
    const all = [...best.values()].filter(b => b.score > .2);
    // half of a famous name can also be a little-known film's whole name (Breaking / Breaking Bad): on a near tie the famous one leads
    for (const s of all) if (s.row.n < 10 && s.by === 'title') { const k = norm(s.row.t), b = all.filter(o => o !== s && o.row.n > s.row.n * 5 && o.score > s.score - .1 && norm(o.row.t).startsWith(k)).sort((p, q) => q.score - p.score)[0]; if (b && b.score <= s.score) b.score = s.score + .001; }
    // a name read from the whole title block beats one read from a single line of that block, on a near tie (PROJECT / HAIL MARY is not Project X)
    for (const s of all) if (s.by === 'title' && s.g.length > 1 && Math.abs(norm(s.row.t).length - s.k.length) <= 2) { const b = all.filter(o => o !== s && o.by === 'title' && o.g.every(l => s.g.includes(l)) && norm(o.row.t).length < norm(s.row.t).length && o.score >= s.score && o.score < s.score + .08).sort((p, q) => q.score - p.score)[0]; if (b) s.score = b.score + .001; }
    // films sharing one name: the newest leads unless an older one is clearly ahead (what is on a screen today is mostly new)
    for (const s of all) if (s.by === 'title') { const k = norm(s.row.t), b = all.filter(o => o !== s && o.by === 'title' && norm(o.row.t) === k && (o.row.y || 0) < (s.row.y || 0) && o.score >= s.score && o.score < s.score + .03).sort((p, q) => q.score - p.score)[0]; if (b) s.score = b.score + .001; }
    return all.sort((a, b) => b.score - a.score || (b.row.y || 0) - (a.row.y || 0));
  }
  series(kk) { // the films of one series, oldest first (Harry Potter 3 = the third Harry Potter film)
    const got = (this.ser ||= new Map()).get(kk); if (got) return got;
    const rows = [...new Set(this.names.filter(([nm]) => nm.length > kk.length && nm.startsWith(kk)).map(([, i]) => this.rows[i]))].filter(r => !r.tv && r.n >= 30 && r.y).sort((a, b) => a.y - b.y);
    this.ser.set(kk, rows); return rows;
  }
  // The tight look saw a name-like line at the finger that matched nothing, and the wide look answers with a small title from outside that tile: that is the neighbour, not the tapped one.
  neighbours(wide, o, tight, box, found) { // o: wide crop {cx,cy,ch}; box: tight crop {tx,ty,tw,th}; lines and results in their own crop's pixels
    if (found.some(x => x.score >= .5)) return wide;
    const used = new Set(found.filter(x => x.score >= .32).flatMap(x => x.g || [])), lettered = tight.filter(l => /\p{L}/u.test(l.text) && !junk(norm(l.text))), top = Math.max(0, ...lettered.map(l => l.h)), real = lettered.filter(l => !used.has(l) && l.h >= top * .8 && l.conf >= .45 && /^\p{L}{5,}$/u.test(norm(l.text))); // the biggest words at the finger: the tile's own name
    if (!real.length) return wide;
    return wide.filter(x => { const fx = x.x + o.cx, fy = x.y + o.cy; return x.by !== 'title' || x.h >= o.ch * .055 || (fx >= box.tx && fx <= box.tx + box.tw && fy >= box.ty && fy <= box.ty + box.th); });
  }
  sequel(row) { const k = norm(row.t); return k.length >= 4 && this.names.some(([nm, i]) => nm.length > k.length && nm.startsWith(k) && this.rows[i].n >= 8); } // other well-known names start with this one
  search(q) { // typing a title
    const k = norm(q); if (!k) return []; const o = new Map();
    for (const [nm, i] of this.names) { const p = nm.indexOf(k); if (p >= 0) { const s = (nm === k ? 3 : p === 0 ? 2 : 1) + Math.log1p(this.rows[i].n) / 3; if (s > (o.get(i) || 0)) o.set(i, s); } }
    if (o.size < 5) for (const [i, c] of this.look(k)) if (!o.has(i)) o.set(i, c);
    return [...o].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([i]) => this.rows[i]);
  }
}
