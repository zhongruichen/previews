// SF Racing phone build: landscape touch controls.
// Driving input reaches src/input as a virtual gamepad, so the game's own steering assist, brake mapping,
// auto reverse and gating apply. Camera, reset and pause go through the input module's action path.
// Without window.__sf it runs standalone for the lite client through window.__sfTouch.
(function () {
  'use strict';
  var W = window, D = document;
  if (W.__sfTouch) return;
  var M = W.__sfMobile || {};

  var q = new URLSearchParams(location.search);
  function flag(k, d) {
    var v = q.get(k);
    if (v == null && M.flags) v = M.flags[k];
    return v == null || v === '' ? d : String(v);
  }
  if (/^(0|off|false)$/.test(flag('sftouch', '1'))) return;

  var KEY = 'sfracing.touch.steer';
  var mode = flag('touchsteer', '');
  if (!mode) { try { mode = localStorage.getItem(KEY) || ''; } catch (e) { /* private mode */ } }
  if (mode !== 'buttons') mode = 'slider';

  var S = { steer: 0, throttle: 0, brake: 0, handbrake: 0, boost: 0, lift: 0 };
  var input = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
  var subs = {}, shown = null, host = null, forced = false;
  var api = W.__sfTouch = {
    input: input, state: S, visible: false, mode: mode, path: 'none',
    on: function (ev, fn) {
      (subs[ev] = subs[ev] || []).push(fn);
      return function () { var L = subs[ev], i = L.indexOf(fn); if (i >= 0) L.splice(i, 1); };
    },
    // show(null) hands visibility back to the full game.
    show: function (on) { shown = on == null ? null : !!on; if (shown && !root) build(); sync(); return api; },
    mount: function (e) {
      host = e || D.body;
      if (root) host.appendChild(root); else build();
      if (shown === null && !W.__sf) shown = true;
      sync(); return api;
    },
    setMode: setMode, hide: function (on) { forced = !!on; sync(); }, release: releaseAll,
  };
  if (W.__sfMobile) W.__sfMobile.touch = api;

  // ---- page: no scroll, zoom or selection
  function viewport() {
    var m = D.querySelector('meta[name=viewport]');
    if (!m) { m = D.createElement('meta'); m.name = 'viewport'; (D.head || D.documentElement).appendChild(m); }
    var c = m.getAttribute('content') || 'width=device-width,initial-scale=1';
    var parts = c.split(',').map(function (s) { return s.trim(); }).filter(function (s) {
      return s && !/^(maximum-scale|minimum-scale|user-scalable|viewport-fit)\s*=/i.test(s);
    });
    parts.push('maximum-scale=1', 'user-scalable=no', 'viewport-fit=cover');
    m.setAttribute('content', parts.join(','));
  }

  var css = [
    'html,body{overscroll-behavior:none;touch-action:manipulation}',
    'canvas{touch-action:none}',
    '#sft{position:fixed;inset:0;z-index:var(--sft-z,60);pointer-events:none;display:none;',
    '--u:clamp(.8px,min(.26vh,.125vw),1.5px);',
    '--l:max(calc(16*var(--u)),env(safe-area-inset-left,0px));--r:max(calc(16*var(--u)),env(safe-area-inset-right,0px));',
    '--t:max(calc(10*var(--u)),env(safe-area-inset-top,0px));--b:max(calc(16*var(--u)),env(safe-area-inset-bottom,0px));',
    'font:700 calc(12*var(--u))/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#fff;',
    '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;touch-action:none}',
    '#sft.on{display:block}',
    '#sft *{box-sizing:border-box;touch-action:none;-webkit-user-select:none;user-select:none}',
    '#sft .z{position:absolute;pointer-events:auto}',
    '#sft .c{position:absolute;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:calc(4*var(--u));',
    'background:rgba(14,16,20,.38);border:2px solid rgba(255,255,255,.55);border-radius:calc(18*var(--u));',
    'text-shadow:0 1px 2px rgba(0,0,0,.7);letter-spacing:.06em;transition:background .08s,transform .08s}',
    '#sft .c svg{width:calc(26*var(--u));height:calc(26*var(--u));fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}',
    '#sft .c span{pointer-events:none}',
    '#sft .c.d{background:rgba(232,69,47,.72);border-color:#fff;transform:scale(.96)}',
    '#sft .sz{left:0;bottom:0;width:42%;height:62%}',
    '#sft .tr{position:absolute;left:var(--l);bottom:calc(var(--b) + 24*var(--u));width:calc(210*var(--u));height:calc(64*var(--u));',
    'border-radius:999px;background:rgba(14,16,20,.32);border:2px solid rgba(255,255,255,.45);pointer-events:none}',
    '#sft .tr:before,#sft .tr:after{position:absolute;top:50%;transform:translateY(-50%);font-size:calc(26*var(--u));opacity:.7}',
    '#sft .tr:before{content:"\\2039";left:calc(16*var(--u))}#sft .tr:after{content:"\\203A";right:calc(16*var(--u))}',
    '#sft .k{position:absolute;left:50%;top:50%;width:calc(54*var(--u));height:calc(54*var(--u));margin:calc(-27*var(--u)) 0 0 calc(-27*var(--u));',
    'border-radius:50%;background:rgba(255,255,255,.75);box-shadow:0 2px 8px rgba(0,0,0,.4)}',
    '#sft .tr.d .k{background:#e8452f}',
    '#sft .ar{bottom:var(--b);width:calc(96*var(--u));height:calc(104*var(--u));display:none}',
    '#sft .ar svg{width:calc(40*var(--u));height:calc(40*var(--u))}',
    '#sft [data-c=left]{left:var(--l)}#sft [data-c=right]{left:calc(var(--l) + 108*var(--u))}',
    '#sft.btn .ar{display:flex}#sft.btn .tr{display:none}',
    '#sft .pz{right:0;bottom:0;width:calc(var(--r) + 204*var(--u));height:calc(var(--b) + 164*var(--u))}',
    '#sft [data-c=throttle]{right:var(--r);bottom:var(--b);width:calc(84*var(--u));height:calc(150*var(--u))}',
    '#sft [data-c=throttle].d{background:rgba(46,160,90,.75)}',
    '#sft [data-c=brake]{right:calc(var(--r) + 98*var(--u));bottom:var(--b);width:calc(92*var(--u));height:calc(88*var(--u))}',
    '#sft [data-c=handbrake]{right:calc(var(--r) + 98*var(--u));bottom:calc(var(--b) + 100*var(--u));width:calc(92*var(--u));height:calc(50*var(--u));font-size:calc(11*var(--u))}',
    '#sft .jx{display:none;bottom:var(--b);width:calc(62*var(--u));height:calc(62*var(--u));border-radius:50%;font-size:calc(11*var(--u))}',
    '#sft [data-c=boost]{right:calc(var(--r) + 204*var(--u))}#sft [data-c=lift]{right:calc(var(--r) + 204*var(--u));bottom:calc(var(--b) + 74*var(--u))}',
    '#sft .jx.up{display:flex}',
    '#sft .bar{top:var(--t);right:var(--r);display:flex;gap:calc(10*var(--u))}',
    '#sft .bar .c{position:relative;width:max(44px,calc(46*var(--u)));height:max(44px,calc(46*var(--u)));border-radius:50%}',
    '#sft .bar svg{width:calc(22*var(--u));height:calc(22*var(--u))}',
    '#sft [data-c=act]{display:none;right:var(--r);bottom:calc(var(--b) + 176*var(--u));min-width:calc(110*var(--u));height:max(44px,calc(46*var(--u)));padding:0 calc(16*var(--u));background:rgba(232,69,47,.7)}',
    '#sft [data-c=act].up{display:flex}',
  ].join('') + (flag('touchhud', '1') === '0' ? '' : [
    // Keeps the HUD clear of the thumbs. `touchhud=0` when the ui part lays it out itself.
    'html.sft-on #sfui .coach{display:none!important}',
    'html.sft-on #sfui .clock{display:none!important}',
    'html.sft-on #sfui .miniwrap{bottom:auto;top:max(12px,env(safe-area-inset-top,0px));left:max(16px,env(safe-area-inset-left,0px));scale:.8;transform-origin:0 0}',
    'html.sft-on #sfui .gauge{translate:calc(-1 * (max(16px,env(safe-area-inset-right,0px)) + 190px)) 0;scale:.8;transform-origin:100% 100%}',
    'html.sft-jets #sfui .gauge{translate:calc(-1 * (max(16px,env(safe-area-inset-right,0px)) + 260px)) 0}',
  ].join(''));
  var style = D.createElement('style');
  style.id = 'sft-style'; style.textContent = css;

  var stop = function (e) { if (e.cancelable) e.preventDefault(); };
  var guarded = false;
  function guard() {
    if (guarded) return; guarded = true;
    viewport();
    (D.head || D.documentElement).appendChild(style);
    ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function (n) { D.addEventListener(n, stop, { passive: false }); });
    D.addEventListener('touchmove', function (e) {
      if (e.touches.length > 1 || api.visible || (e.target && e.target.tagName === 'CANVAS')) stop(e);
    }, { passive: false });
  }
  if (W.__sfMobile && D.documentElement) guard();

  // ---- virtual gamepad
  var nav = navigator, realPads = typeof nav.getGamepads === 'function' ? nav.getGamepads.bind(nav) : null;
  var HB = 17; // spare button: holding A (the usual handbrake) while parked opens the doors
  var pad = { id: 'SF touch controls', index: 7, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: [], vibrationActuator: null, hapticActuators: [] };
  for (var i = 0; i < 18; i++) pad.buttons.push({ pressed: false, touched: false, value: 0 });
  var padOn = false, padOk = false;
  function getPads() {
    var L = [];
    try { if (realPads) L = Array.prototype.slice.call(realPads() || []); } catch (e) { L = []; }
    if (padOn) L.push(pad);
    return L;
  }
  var hooked = false;
  function hook() {
    hooked = true;
    try { Object.defineProperty(nav, 'getGamepads', { value: getPads, configurable: true, writable: true }); } catch (e) { try { nav.getGamepads = getPads; } catch (e2) { /* fallback below */ } }
    padOk = nav.getGamepads === getPads;
  }

  // `pressed` stays false: src/input reads `value`, while the menus read `pressed` and would switch to gamepad prompts.
  function btn(i, v) { var b = pad.buttons[i]; if (b) { b.value = v; b.touched = v > 0; } }
  var saved = null, bound = null;
  function bind(I) {
    var G = I && I.bindings && I.bindings.gamepad;
    if (!G) return;
    if (bound !== G) { bound = G; saved = G.handbrake; }
    if (G.handbrake !== HB) { saved = G.handbrake; G.handbrake = HB; }
  }
  function unbind() { if (bound && bound.handbrake === HB) bound.handbrake = saved; bound = null; }
  function realPad() {
    if (!realPads) return false;
    try { return Array.prototype.some.call(realPads() || [], function (p) { return p && p.connected !== false; }); } catch (e) { return false; }
  }

  function ctx() { return W.__sf && W.__sf.ctx; }
  function inp() { var c = ctx(); return c && c.mods && c.mods.input; }

  var out = { throttle: 0, brake: 0 };
  function push() {
    var I = inp(), c = ctx();
    input.steer = S.steer; input.throttle = out.throttle; input.brake = out.brake; input.handbrake = S.handbrake;
    if (!c) { api.path = 'standalone'; return; }
    if (padOk && I) {
      api.path = 'gamepad';
      if (!padOn) { pad.axes[0] = 0; for (var i = 0; i < pad.buttons.length; i++) btn(i, 0); return; }
      bind(I);
      var G = (I.bindings && I.bindings.gamepad) || {}, st = I.settings || {};
      var dz = +st.deadzone || 0, od = +st.outerDeadzone || 1, a = Math.abs(S.steer);
      pad.axes[0] = a > 0 ? (S.steer < 0 ? -1 : 1) * (a >= 1 ? 1 : dz + a * (od - dz)) : 0;
      btn(G.throttle != null ? G.throttle : 7, out.throttle);
      btn(G.brake != null ? G.brake : 6, out.brake);
      btn(HB, S.handbrake);
      var A = jets();
      ['boost', 'lift'].forEach(function (k) {
        var i = A && A[k] && G[A[k]] != null ? G[A[k]] : jetBtn[k];
        if (i != null && i !== HB) { btn(i, S[k] && A && A[k] ? 1 : 0); jetBtn[k] = i; }
      });
      pad.timestamp = performance.now();
    } else if (c && c.state && c.state.input && (api.visible || api.path === 'direct')) {
      api.path = 'direct';
      var o = c.state.input;
      o.steer = S.steer; o.throttle = out.throttle; o.brake = out.brake; o.handbrake = S.handbrake;
    }
  }

  var jetBtn = {};
  function jets() {
    var c = ctx(), m = c && c.mods && c.mods.roadster26, b = m && m.away !== 'taken' && m.state;
    return b && b.enabled !== false && b.actions ? b.actions : null;
  }

  // ---- actions
  function fire(a) {
    (subs[a] || []).slice().forEach(function (fn) { try { fn(a); } catch (e) { console.warn('[touch]', a, e); } });
    var c = ctx(); if (!c) return;
    var I = inp(), mods = c.mods || {};
    try {
      if (a === 'pause') {
        // 'keyboard' keeps the pause menu in its touch-friendly layout.
        if (c.events && c.events.emit) c.events.emit('inputAction', { action: 'pause', name: 'pause', device: 'keyboard', pressed: true });
        else if (mods.ui && mods.ui.open) mods.ui.open('pause');
        else if (mods.game && mods.game.pause) mods.game.pause(true);
      } else if (I && I.trigger) I.trigger(a);
      else if (a === 'camera' && mods.camera && mods.camera.next) mods.camera.next();
      else if (a === 'reset' && mods.game && mods.game.resetToRoad) mods.game.resetToRoad();
    } catch (e) { console.warn('[touch]', a, e); }
    if (M.emit) try { M.emit('touchAction', { action: a }); } catch (e) { /* optional */ }
  }
  function prompt() {
    var c = ctx(), s = c && c.state, I = inp();
    if (!s || !I || !I.trigger) return '';
    if (s.fuel && s.fuel.prompt && s.fuel.active) return 'fuelAction';
    if (s.story && s.story.active && s.story.prompt && !s.story.menuOpen && !s.story.cutscene) return 'storyAction';
    if (s.fun && s.fun.offer && s.fun.live !== false && s.fun.enabled !== false) return 'funAccept';
    return '';
  }

  // ---- DOM
  var ICON = {
    pause: 'M8 5v14M16 5v14',
    camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    reset: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5',
    mode: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 10.5c5-1.5 12-1.5 17 0M12 12v9M12 12l-8-1M12 12l8-1',
    left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
    throttle: 'M6 14l6-6 6 6M6 20l6-6 6 6', brake: 'M6 10l6 6 6-6',
  };
  function ctl(n, label, text) {
    return '<div class="c' + (n === 'left' || n === 'right' ? ' ar' : '') + '" data-c="' + n + '" role="button" aria-label="' + label + '">' +
      (ICON[n] ? '<svg viewBox="0 0 24 24"><path d="' + ICON[n] + '"/></svg>' : '') + (text ? '<span>' + text + '</span>' : '') + '</div>';
  }
  var root, el = {}, track, knob, brakeText;
  function build() {
    if (root || !(host || D.body)) return;
    guard();
    root = D.createElement('div'); root.id = 'sft';
    root.innerHTML =
      '<div class="z sz"><div class="tr"><div class="k"></div></div>' + ctl('left', 'Steer left') + ctl('right', 'Steer right') + '</div>' +
      '<div class="z pz">' + ctl('handbrake', 'Handbrake', 'E-BRAKE') + ctl('brake', 'Brake or reverse', 'BRAKE') + ctl('throttle', 'Accelerate', 'GAS') + '</div>' +
      '<div class="c z jx" data-c="boost" role="button" aria-label="Boost"><span>BOOST</span></div>' +
      '<div class="c z jx" data-c="lift" role="button" aria-label="Lift"><span>LIFT</span></div>' +
      '<div class="c z" data-c="act" role="button" aria-label="Accept"><span>ACCEPT</span></div>' +
      '<div class="z bar">' + ctl('mode', 'Switch steering style') + ctl('reset', 'Reset car') + ctl('camera', 'Change camera') + ctl('pause', 'Pause') + '</div>';
    (host || D.body).appendChild(root);
    Array.prototype.forEach.call(root.querySelectorAll('[data-c]'), function (n) { el[n.getAttribute('data-c')] = n; });
    track = root.querySelector('.tr'); knob = root.querySelector('.k'); brakeText = el.brake.querySelector('span');
    root.classList.toggle('btn', mode === 'buttons');
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointermove', move);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { root.addEventListener(n, up); });
    ['touchstart', 'touchmove', 'touchend', 'contextmenu'].forEach(function (n) {
      root.addEventListener(n, function (e) { stop(e); e.stopPropagation(); }, { passive: false });
    });
  }

  function setMode(m) {
    mode = api.mode = m === 'buttons' ? 'buttons' : 'slider';
    try { localStorage.setItem(KEY, mode); } catch (e) { /* private mode */ }
    releaseAll();
    if (root) root.classList.toggle('btn', mode === 'buttons');
    return mode;
  }

  // ---- pointers: each finger owns one control until it lifts
  var P = {};
  function inside(n, x, y, m) { var r = n.getBoundingClientRect(); return x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; }
  function pedalAt(x, y, cur) {
    var L = ['throttle', 'brake', 'handbrake'];
    if (cur && inside(el[cur], x, y, 6)) return cur;
    for (var i = 0; i < L.length; i++) if (inside(el[L[i]], x, y, 8)) return L[i];
    return cur || null;
  }
  function side(x) { var r = el.left.getBoundingClientRect(), s = el.right.getBoundingClientRect(); return x < (r.right + s.left) / 2 ? 'left' : 'right'; }

  function down(e) {
    stop(e); e.stopPropagation();
    if (!api.visible) return;
    var t = e.target.closest ? e.target : null; if (!t) return;
    var c = t.closest('[data-c]'), n = c && c.getAttribute('data-c'), z = t.closest('.z');
    var x = e.clientX, y = e.clientY, p = { n: n };
    if (n === 'mode' || n === 'reset' || n === 'camera' || n === 'pause' || n === 'act') {
      p.tap = true;
    } else if (n === 'boost' || n === 'lift') {
      // held in place
    } else if (z && z.classList.contains('sz')) {
      for (var k in P) if (P[k].steer) delete P[k];
      p.steer = true;
      if (mode === 'buttons') p.n = side(x);
      else {
        p.n = 'steer';
        var r = track.getBoundingClientRect();
        p.range = r.width * 0.36;
        // Centre under the thumb, kept far enough from the edge that full lock is reachable.
        p.x0 = Math.max(p.range * 0.7, x); p.y = y;
        home(p.x0, y, r);
      }
    } else if (z && z.classList.contains('pz')) {
      p.n = n || pedalAt(x, y, null); p.pedal = true;
    } else return;
    P[e.pointerId] = p;
    try { (z || c).setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    if (!p.tap && padOk && inp()) padOn = true;
    apply();
  }
  function home(x, y, r) {
    var z = track.parentNode.getBoundingClientRect();
    var top = Math.max(z.top, Math.min(z.bottom - r.height - 4, y - r.height / 2));
    track.style.left = Math.max(4, x - r.width / 2 - z.left) + 'px'; track.style.top = (top - z.top) + 'px'; track.style.bottom = 'auto';
  }
  function move(e) {
    var p = P[e.pointerId]; if (!p) return;
    stop(e); e.stopPropagation();
    if (p.n === 'steer') {
      var d = (e.clientX - p.x0) / p.range;
      // Dragging past full lock carries the centre along, so reversing direction is immediate.
      if (d > 1) { p.x0 = e.clientX - p.range; d = 1; } else if (d < -1) { p.x0 = e.clientX + p.range; d = -1; }
      p.v = Math.abs(d) < 0.06 ? 0 : (d < 0 ? -1 : 1) * (Math.abs(d) - 0.06) / 0.94;
    } else if (p.steer) p.n = side(e.clientX);
    else if (p.pedal) p.n = pedalAt(e.clientX, e.clientY, p.n);
    else return;
    apply();
  }
  function up(e) {
    var p = P[e.pointerId]; if (!p) return;
    delete P[e.pointerId];
    apply();
    if (p.tap && e.type === 'pointerup' && inside(el[p.n], e.clientX, e.clientY, 12)) {
      if (p.n === 'mode') setMode(mode === 'buttons' ? 'slider' : 'buttons');
      else if (p.n === 'act') { var a = prompt(); if (a) fire(a); }
      else { if (p.n !== 'camera') releaseAll(); fire(p.n); sync(); }
    }
  }

  var target = 0;
  function apply() {
    var held = {}, v = 0, steering = false;
    for (var k in P) {
      var p = P[k];
      if (p.n) held[p.n] = true;
      if (p.n === 'steer') { v = p.v || 0; steering = true; }
    }
    S.boost = held.boost ? 1 : 0; S.lift = held.lift ? 1 : 0;
    S.throttle = held.throttle ? 1 : 0; S.brake = held.brake ? 1 : 0; S.handbrake = held.handbrake ? 1 : 0;
    if (mode === 'buttons') target = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    else S.steer = target = v;
    if (!S.throttle) out.throttle = 0; else if (!out.throttle) out.throttle = 0.55;
    if (!S.brake) out.brake = 0; else if (!out.brake) out.brake = 0.6;
    if (root) {
      for (var n in el) el[n].classList.toggle('d', !!held[n]);
      track.classList.toggle('d', steering);
      knob.style.transform = 'translateX(' + (S.steer * track.offsetWidth * 0.36).toFixed(1) + 'px)';
      if (!steering && track.style.top) track.style.left = track.style.top = track.style.bottom = '';
    }
    push();
  }
  function releaseAll() { P = {}; S.steer = target = 0; apply(); }

  // Pedals and button steering ease in, so a tap is gentle and a hold is full.
  function ease(dt) {
    var ch = false;
    if (S.throttle && out.throttle < 1) { out.throttle = Math.min(1, out.throttle + dt * 1.5); ch = true; }
    if (S.brake && out.brake < 1) { out.brake = Math.min(1, out.brake + dt * 1.6); ch = true; }
    if (mode === 'buttons' && S.steer !== target) {
      var rate = (target === 0 || target * S.steer < 0 ? 6 : 3.2) * dt;
      S.steer += Math.max(-rate, Math.min(rate, target - S.steer)); ch = true;
    }
    if (ch || api.path === 'direct') push();
  }

  // ---- visibility
  function wanted() {
    var sf = W.__sf, c = ctx();
    if (forced || D.hidden) return false;
    if (shown !== null) return shown;
    if (!c || !sf.isReady) return false;
    var s = c.state || {}, m = c.mods || {}, u = s.ui || {}, ui = m.ui, I = m.input;
    if (u.screen || u.blocking || u.transition || (ui && (ui.isOpen || ui.screen))) return false;
    if (s.paused || s.inputBlocked) return false;
    if ((s.replay && s.replay.active) || (s.photo && s.photo.active) || s.cameraOverride === 'replay' || s.cameraOverride === 'photo') return false;
    if ((s.story && s.story.active && (s.story.cutscene || s.story.menuOpen)) || (s.fuelscene && s.fuelscene.active)) return false;
    if (I && (I.enabled === false || I.onFoot)) return false;
    var B = ui && ui._ui && ui._ui.B;
    if (B && (B.external || B.billHoldsInput || (B.foot && (B.foot.covered || B.foot.held)))) return false;
    if (s.game && s.game.phase === 'loading') return false;
    return true;
  }
  var since = 0;
  function sync() {
    var on = false;
    if (!hooked && ctx()) { hook(); if (W.__sfMobile) W.__sfMobile.touch = api; }
    try { on = wanted(); } catch (e) { on = false; }
    // Show only once play has settled, so a gap between two covers does not flash the controls.
    if (on && !api.visible && shown === null) { var now = performance.now(); if (!since) since = now; if (now - since < 250) return; } else since = 0;
    if (on && !root) build();
    if (!root) return;
    if (on !== api.visible) {
      api.visible = on;
      root.classList.toggle('on', on);
      D.documentElement.classList.toggle('sft-on', on);
      if (on) padOn = padOk && !!inp() && !realPad();
      releaseAll();
      if (!on) { padOn = false; unbind(); }
    }
    if (on && ctx()) {
      var c = ctx(), v = c.state.vehicle, rev = !!(v && v.drivetrain && v.drivetrain.reversedPedals);
      var t = rev ? 'REVERSE' : 'BRAKE';
      if (brakeText.textContent !== t) brakeText.textContent = t;
      el.act.classList.toggle('up', !!prompt());
      var A = padOk && inp() ? jets() : null;
      el.boost.classList.toggle('up', !!(A && A.boost)); el.lift.classList.toggle('up', !!(A && A.lift));
      D.documentElement.classList.toggle('sft-jets', !!(A && (A.boost || A.lift)));
    }
  }

  var last = 0, tick = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t;
    if (api.visible) ease(dt);
    if (W.__sf && (++tick % 3 === 0 || api.visible || since)) sync();
  }
  requestAnimationFrame(frame);
  W.addEventListener('blur', releaseAll);
  W.addEventListener('pagehide', releaseAll);
  W.addEventListener('resize', releaseAll);
  D.addEventListener('visibilitychange', function () { releaseAll(); sync(); });
  if (typeof M.on === 'function') ['ready', 'play', 'menu', 'pause'].forEach(function (n) { try { M.on(n, function () { sync(); }); } catch (e) { /* polling covers it */ } });
})();
