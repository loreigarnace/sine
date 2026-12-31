// The intro film. A pure function of time: seek(t) draws any moment, so every frame can be checked.
export const DUR = 17;
const c01 = x => x < 0 ? 0 : x > 1 ? 1 : x, out = x => 1 - Math.pow(1 - c01(x), 4), inn = x => Math.pow(c01(x), 3), io = x => { x = c01(x); return x < .5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2; };
const P = (t, a, d) => (t - a) / d, mix = (a, b, k) => a + (b - a) * k;
// made-up films only
const POST = [['Moon Bakery', '#f0a03c,#7a2a10'], ['The Last Jeepney', '#c51230,#24040b'], ['Tala', '#6f5bd0,#150b33'], ['Night Shift', '#2f3b46,#07090b'], ['Kuya Robot', '#1fa58c,#06302b'], ['Low Tide', '#2f86d6,#0a2038']];
const CSS = `#film .st{position:absolute;left:50%;top:50%;width:390px;height:760px;margin:-380px 0 0 -195px;transform-origin:50% 50%}
#film .a{position:absolute;opacity:0;will-change:transform,opacity}#film h3{left:0;right:0;text-align:center;font-size:46px;line-height:1.02;letter-spacing:-.045em;font-weight:750}#film h3 i{font-style:normal;font-weight:250}
#film .bg{position:absolute;inset:-20%;background:radial-gradient(closest-side,rgba(214,18,46,.58),rgba(90,4,20,.22) 40%,transparent 66%)}
#film .po{position:absolute;width:104px;height:150px;border-radius:16px;padding:12px;display:flex;align-items:flex-end;font-weight:800;font-size:19px;line-height:1;letter-spacing:-.03em;overflow:hidden;text-shadow:0 2px 8px rgba(0,0,0,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 0 0 1px rgba(255,255,255,.1),inset 0 -40px 50px -20px rgba(0,0,0,.45),0 20px 46px -8px rgba(0,0,0,.75)}#film .po:before{content:"";position:absolute;inset:0;background:linear-gradient(118deg,rgba(255,255,255,.3),transparent 34%)}
#film .cp{position:absolute;width:92px;height:66px;margin:-33px -46px;border-radius:26px;background:linear-gradient(150deg,#4a1a22,#1a0509 42%,#0a0204);border:1px solid rgba(255,200,192,.3);display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 rgba(255,226,220,.35),0 16px 28px -10px rgba(0,0,0,.85)}#film .cp b{font-size:25px;font-weight:300;letter-spacing:-.04em;line-height:1.05}#film .cp.gem b{font-weight:800;font-size:25px}#film .cp.gem small{text-shadow:none}#film .cp small{font-size:12px;font-weight:600;color:#dcb9b6}
#film .rg{position:absolute;width:120px;height:120px;margin:-60px;border-radius:50%;border:3px solid #ff6a72;box-shadow:0 0 0 1px rgba(255,220,215,.35) inset,0 0 44px rgba(255,50,70,.9),0 0 30px rgba(255,50,70,.6) inset}
#film .fg{position:absolute;width:54px;height:54px;margin:-27px;border-radius:50%;background:rgba(255,245,243,.92);box-shadow:0 0 0 9px rgba(255,245,243,.25)}
#film .kd{left:30px;width:330px;height:86px;border-radius:24px;padding:11px;display:flex;gap:16px;align-items:center;color:#fff5f3;background:rgba(5,1,2,.72);box-shadow:inset 0 0 0 1px rgba(255,220,215,.13),inset 0 1px 0 rgba(255,230,225,.16),0 18px 30px -14px #000}#film .kd b{font-size:21px;font-weight:700;line-height:1.05;letter-spacing:-.02em;white-space:nowrap}#film .kd strong{width:96px;height:64px;border-radius:14px;display:grid;place-items:center;font-size:28px;font-weight:800;flex:none;white-space:nowrap;border-width:2px}
#film .ph{left:85px;top:250px;width:220px;height:400px;border-radius:38px;background:#160307;border:6px solid #2b1014;box-shadow:0 30px 90px rgba(200,10,40,.55);overflow:hidden}#film .ph .po{width:88px;height:116px;font-size:15px;padding:10px}
#film .dt{position:absolute;width:20px;height:20px;margin:-10px;border-radius:50%;background:#fff;box-shadow:0 0 0 6px rgba(255,60,75,.8),0 0 28px 10px rgba(255,40,60,.8)}
#film .ls{left:65px;top:150px;width:260px;height:260px}#film .tube{animation:hum 5.5s steps(1) infinite}
#film .wm{left:0;right:0;top:430px;text-align:center;font-size:64px;font-weight:800;letter-spacing:-.05em}
#film .bt{position:absolute;left:50%;bottom:calc(var(--sb) + 30px);width:min(330px,84vw);transform:translateX(-50%);z-index:2}#film .sk{position:absolute;right:16px;top:calc(var(--st) + 14px);z-index:2;height:48px;padding:0 18px;font-weight:700;font-size:17px}#film #c4 b{font-size:19px;font-weight:700;letter-spacing:-.02em}#film .gem{background:rgba(8,2,4,.55);color:var(--c);border:1.5px solid var(--c);text-shadow:0 0 12px color-mix(in srgb,var(--c),transparent 35%);box-shadow:0 0 14px -2px color-mix(in srgb,var(--c),transparent 45%),inset 0 0 12px -4px color-mix(in srgb,var(--c),transparent 40%)}`;
const poster = (i, x, y) => `<div class="po" data-p="${i}" style="left:${x}px;top:${y}px;background:linear-gradient(150deg,${POST[i][1]})">${POST[i][0]}</div>`;
const chip = (id, b, s, bg) => `<div class="a cp${bg ? ' gem' : ''}" id="${id}"${bg ? ` style="--c:${bg}"` : ''}><b>${b}</b><small>${s}</small></div>`;
export function mount(el) {
  el.innerHTML = `<style>${CSS}</style><div class="bg"></div><div class="st">
<h3 class="a" id="h0" style="top:300px"><i>So many</i><br>movies.</h3><div class="a" id="wall" style="inset:0">${[0, 1, 2, 3, 4, 5].map(i => poster(i, 27 + i % 3 * 116, 270 + (i / 3 | 0) * 164)).join('')}</div>
<h3 class="a" id="h1" style="top:96px"><i>See one?</i><br>Tap it.</h3><div class="a rg" id="rg" style="left:195px;top:345px"></div>
${chip('c0', '8.1', 'IMDb')}${chip('c1', '92%', 'Tomatoes')}${chip('c2', '<span class="lbx"><i></i><i></i><i></i></span>', 'Letterboxd')}${chip('c3', 'PG', 'Rated', '#ffdc55')}${chip('c4', 'Comedy', 'Movie')}<div class="a fg" id="fg"></div>
<h3 class="a" id="h2" style="top:96px"><i>Okay for</i><br>kids?</h3><div class="a kd" id="k0" style="top:276px;--c:#5be79a"><strong class="gem">G</strong><b>Okay for everyone</b></div><div class="a kd" id="k1" style="top:382px;--c:#ffa348"><strong class="gem">PG-13</strong><b>Best for 13 and up</b></div><div class="a kd" id="k2" style="top:488px;--c:#ff5a50"><strong class="gem">R</strong><b>Not for kids</b></div>
<h3 class="a" id="h3" style="top:96px"><i>Or use a</i><br>screenshot.</h3><div class="a ph" id="ph">${[4, 2, 0, 5].map((p, i) => poster(p, 12 + i % 2 * 100, 60 + (i / 2 | 0) * 130)).join('')}${[0, 1, 2, 3].map(i => `<div class="a dt" id="d${i}" style="left:${56 + i % 2 * 100}px;top:${108 + (i / 2 | 0) * 130}px"></div>`).join('')}</div>
<div class="a ls" id="ls"><span class="crt"><span class="tube"><i class="reel"></i></span></span></div><div class="a wm" id="wm">sine<i>.</i></div><h3 class="a" id="h4" style="top:516px;font-size:25px;letter-spacing:-.02em;font-weight:600">Point. Tap. Know.</h3></div><button class="sk">Skip</button><button class="pill bt" hidden>Start</button>`;
  const $ = i => el.querySelector('#' + i), st = el.querySelector('.st'), bg = el.querySelector('.bg'), fit = () => { st.style.scale = Math.min(innerWidth / 390, innerHeight / 780, 1.35); }; fit(); addEventListener('resize', fit);
  const set = (e, o, x = 0, y = 0, s = 1, r = 0) => { e.style.opacity = o; e.style.visibility = o < .004 ? 'hidden' : 'visible'; e.style.transform = `translate(${x}px,${y}px) scale(${s}) rotate(${r}deg)`; };
  // each thing arrives, holds, and is fully gone before the next one in its place
  const line = (id, t, a, b) => { const i = out(P(t, a, .5)), o = inn(P(t, b, .26)); set($(id), c01(P(t, a, .16)) * (1 - o), 0, mix(36, 0, i) - 30 * o, 1); };
  const pos = [...$('wall').children];
  return function seek(t) {
    { const e = io(P(t, 13.5, .9)); bg.style.transform = `translate(${Math.sin(t * .5) * 30 * (1 - e)}px,${Math.cos(t * .4) * 40 * (1 - e) - innerHeight * .13 * e}px) scale(${1 + .06 * Math.sin(t * .8) * (1 - e)})`; } // the light settles behind the lens for the end card
    line('h0', t, .15, 1.75);
    set($('wall'), t < 7.1 ? 1 : 0); pos.forEach((p, i) => { const a = 2.05 + [2, 0, 3, 4, 1, 5][i] * .07, k = out(P(t, a, .6)), foc = io(P(t, 4.1, .45)), gone = inn(P(t, 6.6 + i * .03, .3)), hero = i === 1; p.style.opacity = c01(P(t, a, .12)) * (hero ? 1 : 1 - foc * .72) * (1 - gone); p.style.transform = `translate(${mix((i % 3 - 1) * 60, 0, k)}px,${mix(330, 0, k) + 220 * gone}px) rotate(${mix((i % 3 - 1) * 14, 0, k)}deg) scale(${hero ? 1 + .05 * foc : 1 - .05 * foc})`; });
    line('h1', t, 2.35, 6.45);
    { const g = out(P(t, 3.3, .65)), d = c01(P(t, 3.95, .1)) - c01(P(t, 4.08, .16)), o = c01(P(t, 4.3, .2)); set($('fg'), c01(P(t, 3.3, .12)) * (1 - o), mix(330, 195, g), mix(700, 345, g), 1 - .26 * d); }
    { const g = out(P(t, 4.08, .4)), o = inn(P(t, 6.45, .24)); set($('rg'), c01(P(t, 4.08, .06)) * (1 - o), 0, 0, mix(.4, 1, g) * (1 - .6 * o)); }
    [[-118, -58], [118, -58], [-118, 38], [0, -112], [118, 38]].forEach(([x, y], i) => { const g = out(P(t, 4.2 + i * .09, .45)), o = inn(P(t, 6.42, .24)); set($('c' + i), c01(P(t, 4.2 + i * .09, .1)) * (1 - o), 195 + x * g * (1 - o), 345 + y * g * (1 - o), mix(.4, 1, g) * (1 - .4 * o)); });
    line('h2', t, 7.25, 10.1); [0, 1, 2].forEach(i => { const a = 7.7 + i * .42, g = out(P(t, a, .4)), o = inn(P(t, 10.05 + i * .05, .28)); set($('k' + i), c01(P(t, a, .08)) * (1 - o), -430 * o, 0, mix(1.28, 1, g), mix([-5, 4, -4][i], 0, g)); });
    line('h3', t, 10.75, 13.3); { const g = out(P(t, 10.95, .6)), o = inn(P(t, 13.25, .32)); set($('ph'), c01(P(t, 10.95, .1)) * (1 - o), 0, mix(420, 0, g) + 460 * o); }
    [0, 1, 2, 3].forEach(i => { const g = out(P(t, 11.75 + i * .16, .35)); set($('d' + i), c01(P(t, 11.75 + i * .16, .08)), 0, 0, mix(2.2, 1, g)); });
    { const g = out(P(t, 13.8, .7)); set($('ls'), c01(P(t, 13.8, .12)), 0, 0, mix(.2, 1, g) * (1 + .012 * Math.sin((t - 14) * 2.4))); }
    { const g = out(P(t, 14.25, .55)); set($('wm'), c01(P(t, 14.25, .16)), 0, mix(50, 0, g)); } { const g = out(P(t, 14.7, .5)); set($('h4'), c01(P(t, 14.7, .16)), 0, mix(26, 0, g)); }
  };
}
export const EVENTS = [['whoosh', 2.0], ['tap', 4.0], ['reveal', 4.15], ['whoosh', 6.6], ['stamp', 7.74], ['stamp', 8.16], ['stamp', 8.58], ['whoosh', 10.95], ['pop', 11.75], ['pop', 11.91], ['pop', 12.07], ['pop', 12.23], ['end', 13.8]];
let raf = 0;
export function play(el, done) {
  el.hidden = false; const seek = mount(el), bt = el.querySelector('.bt'), sk = el.querySelector('.sk'); let t0 = 0, au = null;
  const end = () => { cancelAnimationFrame(raf); au?.pause(); done(); el.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out' }).finished.finally(() => { el.hidden = true; el.innerHTML = ''; }); };
  sk.onclick = end; bt.hidden = false;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { seek(DUR); el.insertAdjacentHTML('beforeend', '<p class="calm">Point your phone at a movie, or use a screenshot. Then tap the movie.</p>'); bt.textContent = 'Start'; bt.onclick = end; return; }
  seek(DUR); bt.textContent = 'Show me how'; // one tap first, so the phone allows sound
  bt.onclick = () => {
    bt.hidden = true; au = new Audio('audio/intro.m4a'); au.play().catch(() => { }); t0 = performance.now(); let last = -1;
    const step = n => { let t = (n - t0) / 1000; if (!au.paused && au.currentTime > 0 && Math.abs(au.currentTime - t) > .08) { t0 = n - au.currentTime * 1000; t = au.currentTime; } t = Math.max(last, t); last = t; seek(t); if (t > 15.3 && bt.hidden) { bt.textContent = 'Start'; bt.hidden = false; bt.onclick = end; sk.hidden = true; } if (el.hidden) return; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
}
