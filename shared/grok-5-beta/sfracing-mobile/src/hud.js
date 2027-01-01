// Built-in loading screen, start, pause, speed and rotate prompt. Same calls as the hud add-on.

const CSS = `
@font-face{font-family:SFL;src:url(assets/barlow-500.woff2);font-weight:500;font-display:swap}
@font-face{font-family:SFL;src:url(assets/barlow-600.woff2);font-weight:600;font-display:swap}
@font-face{font-family:SFL;src:url(assets/barlow-700i.woff2);font-weight:700;font-style:italic;font-display:swap}
#lh{--acc:#e8432e;--bg:#0a0b0d;--l:max(20px,env(safe-area-inset-left));--r:max(20px,env(safe-area-inset-right));--t:max(12px,env(safe-area-inset-top));--b:max(16px,env(safe-area-inset-bottom));
font-family:SFL,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;font-weight:500;color:#f2f1ee;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#lh *{box-sizing:border-box}#lh [hidden]{display:none!important}
#lh .scr{position:fixed;inset:0;z-index:100;background:var(--bg);overflow:hidden}
#lh .art{position:absolute;top:0;right:0;bottom:0;left:28%;background:url(assets/cover.jpg) 70% 55%/cover no-repeat}
#lh .art:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0a0b0d 0,rgba(10,11,13,.55) 30%,rgba(10,11,13,0) 60%),linear-gradient(0deg,rgba(10,11,13,.7),rgba(10,11,13,0) 35%)}
#lh .brand{position:absolute;left:var(--l);top:max(18px,env(safe-area-inset-top));display:flex;align-items:center;gap:10px}
#lh .brand svg{width:34px;height:34px;color:var(--acc)}
#lh .brand b{display:block;font-size:24px;line-height:1;font-weight:500;letter-spacing:.06em}#lh .brand i{font-weight:700}
#lh .brand small{display:block;margin-top:4px;font-size:9px;letter-spacing:.32em;color:#c9c9c6}
#lh .body{position:absolute;left:var(--l);bottom:max(24px,env(safe-area-inset-bottom));width:min(380px,calc(100% - 40px))}
#lh .k{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#d6d5d1}
#lh .k:before{content:"";width:14px;height:2px;background:var(--acc)}
#lh h1{margin:8px 0;font-size:34px;line-height:1.05;font-weight:600;letter-spacing:-.01em}
#lh p{margin:0 0 16px;font-size:16px;line-height:1.4;color:#b9babd}
#lh .bar{height:3px;background:rgba(255,255,255,.14);margin:14px 0 10px;overflow:hidden}
#lh .bar i{display:block;height:100%;width:100%;background:var(--acc);transform-origin:0 50%;transform:scaleX(0);transition:transform .3s}
#lh .st{display:flex;justify-content:space-between;font-size:14px;color:#b9babd;font-variant-numeric:tabular-nums}
#lh button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 20px;border:1px solid var(--acc);border-radius:4px;background:var(--acc);color:#fff;font:600 17px SFL,-apple-system,Arial,sans-serif;letter-spacing:.02em;cursor:pointer;touch-action:manipulation}
#lh button.alt{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.28)}
#lh button:active{filter:brightness(1.15);transform:scale(.98)}
#lh .go{width:100%;min-height:52px;font-size:19px;animation:lhp 1.8s ease-in-out infinite}
@keyframes lhp{50%{box-shadow:0 0 0 6px rgba(232,67,46,.25)}}
#lh .menu{background:rgba(10,11,13,.82);display:flex;align-items:center;justify-content:center}
#lh .card{width:min(420px,calc(100% - 40px));max-height:100%;overflow:auto;padding:12px 0}
#lh .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}#lh .grid .w{grid-column:1/3}
#lh .hud{position:fixed;inset:0;z-index:50;pointer-events:none}
#lh .spd{position:absolute;left:var(--l);top:var(--t);display:flex;align-items:baseline;gap:6px;padding:6px 12px 6px 10px;background:rgba(10,11,13,.62);border-left:3px solid var(--acc);border-radius:3px}
#lh .spd b{font-size:34px;line-height:1;font-weight:700;font-style:italic;font-variant-numeric:tabular-nums;min-width:1.6em;text-align:right}
#lh .spd span{font-size:12px;font-weight:600;letter-spacing:.12em;color:var(--acc)}
#lh .pb{position:absolute;right:var(--r);top:var(--t);width:44px;height:44px;min-height:0;padding:0;border-radius:50%;background:rgba(14,16,20,.45);border:2px solid rgba(255,255,255,.55);pointer-events:auto}
#lh .pb:before{content:"";width:10px;height:14px;border-left:4px solid #fff;border-right:4px solid #fff}
#lh .toast{position:absolute;left:50%;top:calc(var(--t) + 56px);transform:translateX(-50%);padding:8px 14px;background:rgba(10,11,13,.75);border-radius:4px;font-size:15px;white-space:nowrap}
#lh .rot{z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px}
#lh .rot svg{width:84px;height:84px;color:var(--acc);margin-bottom:18px;animation:lhr 2.4s ease-in-out infinite}
@keyframes lhr{0%,20%{transform:rotate(0)}55%,100%{transform:rotate(-90deg)}}
@media (orientation:portrait){#lh .art{left:0;bottom:40%}#lh .art:after{background:linear-gradient(180deg,rgba(10,11,13,.8),rgba(10,11,13,0) 30%,rgba(10,11,13,0) 65%,#0a0b0d)}}
`;

const LOGO = '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M2 30C10 27 15 19 18 9M46 30C38 27 33 19 30 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15 44V6h5v38zM28 44V6h5v38z" fill="currentColor"/><path d="M20 10h8v4h-8zM20 19h8v3.5h-8zM20 27h8v3h-8z" fill="currentColor"/><path d="M2 36h44" stroke="currentColor" stroke-width="3"/></svg>';

const store = {
  get(k, d) { try { return localStorage.getItem('sflite.' + k) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sflite.' + k, v); } catch (e) { /* private mode */ } },
};

export function createHud(ctx = {}) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'lh';
  root.innerHTML = `
  <div class="scr load"><div class="art"></div><div class="brand">${LOGO}<div><b><i>SF</i> RACING</b><small>SAN FRANCISCO</small></div></div>
    <div class="body"><div class="k">Marina to the Golden Gate</div><h1>Free roam</h1><p class="msg" hidden></p>
    <div class="prog"><div class="bar"><i></i></div><div class="st"><span class="txt">Starting</span><span class="pct">0%</span></div></div>
    <button class="go" hidden>Tap to drive</button><button class="retry" hidden>Try again</button></div></div>
  <div class="hud" hidden><div class="spd"><b>0</b><span>MPH</span></div><button class="pb" aria-label="Pause" hidden></button><div class="toast" hidden></div></div>
  <div class="scr menu" hidden><div class="card"><div class="k">SF Racing</div><h1>Paused</h1><div class="grid">
    <button class="w" data-a="resume">Resume</button><button class="alt" data-a="reset">Reset car</button><button class="alt" data-a="home">Back to start</button>
    <button class="alt" data-a="sound"></button><button class="alt" data-a="units"></button></div></div></div>
  <div class="scr rot" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18.5h2"/></svg>
    <div class="k">Landscape only</div><h1>Turn your phone</h1><p>SF Racing plays in landscape.</p><button class="alt skip">Play anyway</button></div>`;
  (ctx.parent || document.body).appendChild(root);
  const $ = (s) => root.querySelector(s);
  const subs = {};
  const emit = (e, v) => (subs[e] || []).forEach((f) => f(v));
  let units = store.get('units', ctx.units || 'mph'), sound = store.get('sound', '1') !== '0';
  let screen = 'loading', blocked = false, skip = false, pending = null, last = -1, toastT = 0, onStart = null;
  const touchy = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;

  const show = (s) => {
    screen = s;
    $('.load').hidden = !(s === 'loading' || s === 'menu' || s === 'error');
    $('.hud').hidden = s !== 'drive';
    $('.menu').hidden = s !== 'pause';
    $('.prog').hidden = s !== 'loading';
    $('.go').hidden = s !== 'menu';
    $('.retry').hidden = s !== 'error';
    $('.msg').hidden = s !== 'error';
    orient();
    emit('screen', s);
  };
  function orient() {
    const b = touchy && !skip && innerHeight > innerWidth && (screen === 'menu' || screen === 'drive' || screen === 'pause');
    if (b !== blocked) { blocked = b; $('.rot').hidden = !b; emit('rotate', b); }
  }
  addEventListener('resize', orient);
  addEventListener('orientationchange', () => setTimeout(orient, 100));
  $('.skip').onclick = () => { skip = true; orient(); };
  $('.retry').onclick = () => location.reload();
  $('.pb').onclick = () => emit('pause');
  $('.load').addEventListener('click', () => { if (screen === 'menu' && onStart) onStart(); });
  const onKey = (e) => {
    if (screen === 'menu' && onStart && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); onStart(); }
    else if (screen === 'pause' && e.code === 'Escape') done('resume');
    else if (screen === 'drive' && (e.code === 'Escape' || e.code === 'KeyP')) emit('pause');
  };
  addEventListener('keydown', onKey);

  const label = () => {
    $('[data-a=sound]').textContent = 'Sound: ' + (sound ? 'On' : 'Off');
    $('[data-a=units]').textContent = units === 'mph' ? 'Units: mph' : 'Units: km/h';
    $('.spd span').textContent = units === 'mph' ? 'MPH' : 'KM/H';
    last = -1;
  };
  label();
  const done = (action) => { if (!pending) return; const r = pending.r; pending = null; show('drive'); r({ action, sound }); };
  $('.grid').addEventListener('click', (e) => {
    const a = e.target.closest('button') && e.target.closest('button').dataset.a;
    if (a === 'sound') { sound = !sound; store.set('sound', sound ? '1' : '0'); label(); emit('sound', sound); }
    else if (a === 'units') { units = units === 'mph' ? 'kmh' : 'mph'; store.set('units', units); label(); }
    else if (a) done(a);
  });

  return {
    builtin: true,
    get screen() { return screen; }, get sound() { return sound; }, get blocked() { return blocked; }, get paused() { return screen === 'pause'; },
    on(e, f) { (subs[e] = subs[e] || []).push(f); return () => { subs[e] = subs[e].filter((g) => g !== f); }; },
    attach(f) { Object.assign(ctx, f); return this; },
    loading(f, text) {
      if (screen !== 'loading') show('loading');
      f = Math.max(0, Math.min(1, f || 0));
      $('.bar i').style.transform = `scaleX(${f})`;
      $('.pct').textContent = Math.round(f * 100) + '%';
      if (text) $('.txt').textContent = text;
    },
    error(text) { $('.msg').textContent = text; $('h1').textContent = "Couldn't start"; show('error'); },
    menu(opts = {}) {
      return new Promise((r) => {
        onStart = () => { onStart = null; if (opts.onStart) opts.onStart(opts.car); this.show(); r({ car: opts.car, sound }); };
        show('menu');
      });
    },
    show() { $('.pb').hidden = !(ctx.pauseButton ?? !window.__sfTouch); show('drive'); },
    hide() { show('hidden'); },
    pause() {
      if (pending) return pending.p;
      let r; const p = new Promise((res) => (r = res));
      pending = { p, r }; label(); show('pause');
      return p;
    },
    resume() { done('resume'); },
    update(s) {
      s = s || (ctx.drive && ctx.drive.state); if (!s) return;
      const kmh = Math.abs(s.kmh ?? (s.speed || 0) * 3.6);
      const v = Math.round(units === 'mph' ? kmh * 0.621371 : kmh);
      if (v !== last) { last = v; $('.spd b').textContent = v; }
    },
    toast(text, sub, sec = 2.5) {
      const t = $('.toast'); t.textContent = sub ? text + ' · ' + sub : text; t.hidden = false;
      clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), sec * 1000);
    },
    dispose() { removeEventListener('resize', orient); removeEventListener('keydown', onKey); root.remove(); style.remove(); },
  };
}
