// SF Racing lite HUD: loading, start menu, car picker, speedometer, minimap, pause menu, rotate prompt.
// DOM and canvas 2D only. API in README.md.

const CARS = {
  roadster26: ['Roadster', 'Rocket'], models: ['Model S', 'Plaid'], model3: ['Model 3', 'Performance'],
  modelx: ['Model X', 'Plaid'], modely: ['Model Y', 'Performance'], cyberbeast: ['Cybertruck', 'Cyberbeast'],
  roadster: ['Roadster', 'Sport 2.5'],
};
const own = (f) => new URL('./assets/' + f, import.meta.url).href;
const safe = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch (_) { return d; } };
const store = {
  get: (k) => safe(() => localStorage.getItem('sflite.' + k), null),
  set: (k, v) => safe(() => localStorage.setItem('sflite.' + k, v)),
};

const FONT = '"SFH",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif';
const CSS = `
@font-face{font-family:SFH;src:url(${own('barlow-500.woff2')});font-weight:500;font-display:swap}
@font-face{font-family:SFH;src:url(${own('barlow-600.woff2')});font-weight:600;font-display:swap}
@font-face{font-family:SFH;src:url(${own('barlow-700i.woff2')});font-weight:700;font-style:italic;font-display:swap}
#sfh{--l:env(safe-area-inset-left,0px);--r:env(safe-area-inset-right,0px);--t:env(safe-area-inset-top,0px);--b:env(safe-area-inset-bottom,0px);--acc:#e8432e;
position:fixed;inset:0;z-index:100;pointer-events:none;overflow:hidden;color:#f2f1ee;font:500 16px/1.3 ${FONT};-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%;text-size-adjust:100%;-webkit-font-smoothing:antialiased}
#sfh *{box-sizing:border-box;margin:0;padding:0}
#sfh [hidden]{display:none!important}
#sfh button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;touch-action:manipulation;-webkit-appearance:none;appearance:none;outline:0;pointer-events:auto}
#sfh button:active{filter:brightness(1.25);transform:scale(.98)}
#sfh button:focus-visible{outline:2px solid #fff;outline-offset:2px}
#sfh svg{display:block;flex:none}
#sfh .scr{position:absolute;inset:0;pointer-events:auto;touch-action:none;display:flex;flex-direction:column;justify-content:flex-end;
padding:max(14px,var(--t)) max(24px,var(--r)) max(18px,var(--b)) max(28px,var(--l))}
#sfh .art{position:absolute;inset:0;background:#0a0b0d url(${own('bg.webp')}) 70% 55%/cover no-repeat}
#sfh .art:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(10,11,13,.96) 0,rgba(10,11,13,.82) 30%,rgba(10,11,13,.2) 58%,rgba(10,11,13,0) 75%),linear-gradient(0deg,rgba(10,11,13,.7),transparent 35%)}
#sfh .brand{position:absolute;left:max(28px,var(--l));top:max(16px,var(--t));display:flex;align-items:center;gap:10px}
#sfh .brand svg{width:34px;height:34px;color:var(--acc)}
#sfh .brand b{display:block;font-size:24px;line-height:1;font-weight:500;letter-spacing:.06em}#sfh .brand i{font-weight:700}
#sfh .brand small{display:block;margin-top:4px;font-size:9px;letter-spacing:.32em;color:#c9c9c6}
#sfh .col{position:relative;width:min(320px,100%)}
#sfh .k{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#d6d5d1}
#sfh .k:before{content:"";width:14px;height:2px;background:var(--acc)}
#sfh h1{margin:6px 0 12px;font-size:34px;line-height:1.05;font-weight:600;letter-spacing:-.01em}
#sfh p{margin:0 0 14px;font-size:16px;line-height:1.4;color:#b9babd}
#sfh .bar{height:4px;background:rgba(255,255,255,.14);overflow:hidden;margin-top:14px}#sfh .bar i{display:block;height:100%;width:100%;background:var(--acc);transform-origin:0 50%;transform:scaleX(0);transition:transform .3s}
#sfh .lrow{display:flex;justify-content:space-between;gap:12px;margin-top:8px;font-size:14px;color:#b9babd;font-variant-numeric:tabular-nums}
#sfh .btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px;margin-top:8px;padding:0 14px;border:1px solid rgba(255,255,255,.28);border-radius:4px;background:rgba(10,11,13,.35);color:#fff;font-size:17px;font-weight:600;letter-spacing:.02em}
#sfh .btn.go{background:var(--acc);border-color:var(--acc);min-height:54px;font-size:20px;text-transform:uppercase;letter-spacing:.08em}
#sfh .btn svg{width:18px;height:18px}
#sfh .btn.run{justify-content:flex-start;background:rgba(10,11,13,.6)}#sfh .row .btn.run{padding:0 12px}#sfh .btn.run svg{color:#ff7a66}
#sfh .btn.run small{margin-left:auto;font-size:14px;font-weight:500;color:#c9c9c6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
#sfh .btn.run span{white-space:nowrap}
#sfh.tight .menu h1,#sfh.tight .pause h1{display:none}#sfh.tight .pause .k,#sfh.tight .menu .k{margin-bottom:8px}
#sfh.tight .btn{min-height:44px;margin-top:6px}#sfh.tight .btn.go{min-height:48px}#sfh.tight .pick{height:54px}
#sfh .row{display:flex;gap:8px}#sfh .row .btn{padding:0 6px;font-size:16px}
#sfh .pick{display:flex;align-items:center;width:100%;height:64px;margin-bottom:4px;border:1px solid rgba(255,255,255,.18);border-radius:4px;background:rgba(255,255,255,.06);overflow:hidden;text-align:left}
#sfh .pick .im{width:112px;height:100%;flex:none;background:center/cover no-repeat}
#sfh .pick div{flex:1;min-width:0;padding:0 6px}
#sfh .pick b{display:block;font-size:18px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sfh .pick span{display:block;font-size:13px;color:#b9babd}
#sfh .pick em{font-style:normal;font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#ff7a66;padding:0 12px}
#sfh .pick.solo{pointer-events:none}#sfh .pick.solo em{display:none}
#sfh .pause{justify-content:center;background:linear-gradient(90deg,rgba(10,11,13,.94),rgba(10,11,13,.7) 50%,rgba(10,11,13,.45))}
#sfh .pause h1{margin-bottom:6px}
#sfh .garage{justify-content:flex-start;background:rgba(10,11,13,.97)}
#sfh .head{display:flex;align-items:center;gap:12px;margin-bottom:12px;flex:none}#sfh .head h1{margin:0;font-size:26px}
#sfh .back{width:44px;height:44px;border:1px solid rgba(255,255,255,.28);border-radius:4px;display:grid;place-items:center}#sfh .back svg{width:20px;height:20px}
#sfh .grid{flex:1;min-height:0;overflow-y:auto;touch-action:pan-y;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;align-content:start;padding:2px 2px 8px}
#sfh .car{position:relative;display:flex;flex-direction:column;border:1px solid rgba(255,255,255,.16);border-radius:4px;background:linear-gradient(180deg,#23262b,#14161a);overflow:hidden;text-align:left;touch-action:pan-y}
#sfh .car .im{height:84px;background:center/cover no-repeat}
#sfh .car div{padding:6px 10px 8px}#sfh .car b{display:block;font-size:17px;font-weight:600}#sfh .car span{font-size:13px;color:#b9babd}
#sfh .car.on{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}
#sfh .car.on:after{content:"Selected";position:absolute;top:6px;left:6px;padding:1px 6px;border-radius:2px;background:var(--acc);font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase}
#sfh .drive{position:absolute;inset:var(--t) var(--r) var(--b) var(--l);text-shadow:0 1px 2px rgba(0,0,0,.7),0 0 10px rgba(0,0,0,.35)}
#sfh .mm{position:absolute;left:14px;top:12px;display:flex;align-items:flex-start;gap:12px}
#sfh .mm canvas{width:112px;height:112px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(255,255,255,.3),0 4px 14px rgba(0,0,0,.4);opacity:.95}
#sfh .loc{max-width:var(--sidew);padding-top:4px}
#sfh .loc b{display:block;font-size:16px;font-weight:600;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sfh .loc span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.8)}
#sfh .mm{--sidew:170px}#sfh .mm canvas{flex:none}#sfh .side{display:flex;flex-direction:column;align-items:flex-start;gap:14px;min-width:0;width:var(--sidew)}#sfh .side .loc{min-height:40px;width:100%}
#sfh .spd{position:relative;display:flex;align-items:flex-end;gap:7px;font-variant-numeric:tabular-nums}
#sfh .spd .g{width:26px;height:30px;margin-bottom:5px;display:grid;place-items:center;border-radius:3px;background:rgba(10,11,13,.6);border-bottom:2px solid var(--acc);font-size:18px;font-weight:600;text-shadow:none}
#sfh .spd b{display:block;min-width:1.1em;text-align:right;font-size:46px;line-height:.9;font-weight:700;font-style:italic}
#sfh .spd small{display:block;margin-bottom:6px;font-size:13px;font-weight:600;letter-spacing:.1em;text-transform:uppercase}
#sfh .spd .m{position:absolute;left:0;right:0;bottom:-6px;height:3px;background:rgba(255,255,255,.2)}#sfh .spd .m i{display:block;height:100%;background:var(--acc);transform-origin:0 50%;transform:scaleX(0)}
#sfh .pb{position:absolute;right:12px;top:12px;width:46px;height:46px;border-radius:50%;border:1.5px solid rgba(255,255,255,.6);background:rgba(10,11,13,.45);display:grid;place-items:center}#sfh .pb svg{width:18px;height:18px}
#sfh .toast{position:absolute;left:50%;top:calc(var(--t) + 128px);transform:translateX(-50%);padding:7px 16px;border-left:3px solid var(--acc);background:rgba(10,11,13,.72);text-align:center;white-space:nowrap;animation:sfhin .25s ease}
#sfh .toast b{display:block;font-size:17px;font-weight:600}#sfh .toast span{font-size:13px;color:#c9c9c6}
#sfh .rot{z-index:3;justify-content:center;align-items:center;text-align:center;background:#0a0b0d}
#sfh .rot svg{width:80px;height:80px;margin-bottom:18px;color:var(--acc);animation:sfmrot 2.6s ease-in-out infinite}
#sfh .rot p{max-width:290px}
#sfh .rot .skip{margin-top:20px;min-height:44px;padding:0 16px;color:#8d8f94;font-size:15px;text-decoration:underline}
@keyframes sfmrot{0%,20%{transform:rotate(0)}50%,85%{transform:rotate(-90deg)}100%{transform:rotate(0)}}
@keyframes sfhin{from{opacity:0}}
@media (max-height:350px){#sfh .mm canvas{width:96px;height:96px}#sfh .spd b{font-size:38px}#sfh .side{gap:8px}#sfh h1{font-size:28px;margin:4px 0 8px}#sfh .btn{min-height:44px;margin-top:6px}#sfh .btn.go{min-height:48px}#sfh .pick{height:54px}#sfh .brand{top:10px}}
@media (orientation:portrait){#sfh .art:after{background:linear-gradient(0deg,#0a0b0d 35%,rgba(10,11,13,.3) 70%,rgba(10,11,13,.6))}#sfh .col{width:100%}}
@media (max-width:760px),(max-height:350px){#sfh .mm{--sidew:140px;left:10px;top:10px;gap:10px}#sfh .mm canvas{width:92px;height:92px}#sfh .side{gap:8px}#sfh .side .loc{min-height:36px;padding-top:2px}#sfh .loc b{font-size:15px}#sfh .spd b{font-size:36px}#sfh .spd .g{width:24px;height:27px;margin-bottom:3px;font-size:16px}#sfh .toast{top:calc(var(--t) + 150px)}}
@media (min-width:1100px) and (min-height:700px){#sfh .mm{--sidew:220px;left:20px;top:18px;gap:16px}#sfh .mm canvas{width:150px;height:150px}#sfh .loc b{font-size:20px}#sfh .loc span{font-size:13px}#sfh .spd{zoom:1.25}#sfh .toast{top:calc(var(--t) + 190px)}}
#sfh.running .toast{top:calc(var(--t) + max(160px,22vh))}
@media (prefers-reduced-motion:reduce){#sfh .rot svg{animation:none;transform:rotate(-90deg)}}`;

const I = {
  logo: '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M2 30C10 27 15 19 18 9M46 30C38 27 33 19 30 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15 44V6h5v38zM28 44V6h5v38z" fill="currentColor"/><path d="M20 10h8v4h-8zM20 19h8v3.5h-8zM20 27h8v3h-8z" fill="currentColor"/><path d="M2 36h44" stroke="currentColor" stroke-width="3"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>',
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5"/></svg>',
  on: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 2.5h5M18.5 6.5l1.5-1.5"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  rot: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><rect x="20" y="8" width="24" height="48" rx="5"/><path d="M29 49h6"/></svg>',
};

// ---------- map data
const COL = { sea: '#10171e', land: '#1d2126', pier: '#2c3138', park: '#1f2a25', sand: '#2e2c27', water: '#10171e',
  road: ['#d8b48c', '#a08a74', '#b4bac2', '#9aa1aa', '#858c95', '#6a717a'], w: [16, 10, 14, 12, 10, 8] };
const OSM = { motorway: 0, trunk: 0, motorway_link: 1, trunk_link: 1, primary: 2, primary_link: 2, secondary: 3, secondary_link: 3, tertiary: 4, tertiary_link: 4 };
// Public classes run 0 minor .. 3 highway; the game's run 0 highway .. 5 minor.
const clsOf = (c) => (typeof c === 'string' ? OSM[c] ?? 5 : [5, 4, 2, 0][Math.max(0, Math.min(3, c | 0))]);
const CELL = 256;
function undelta(a, o = 0) { const f = new Float32Array((a.length - o) & ~1); let x = 0, z = 0; for (let i = 0; i < f.length; i += 2) { x += a[o + i]; z += a[o + i + 1]; f[i] = x; f[i + 1] = z; } return f; }
function flat(a) {
  if (!a || !a.length) return null;
  if (typeof a[0] === 'number') return Float32Array.from(a);
  const f = new Float32Array(a.length * 2);
  a.forEach((p, i) => { if (Array.isArray(p)) { f[i * 2] = p[0]; f[i * 2 + 1] = p.length > 2 ? p[2] : p[1]; } else { f[i * 2] = p.x; f[i * 2 + 1] = p.z; } });
  return f;
}
function box(f) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < f.length; i += 2) { a = Math.min(a, f[i]); c = Math.max(c, f[i]); b = Math.min(b, f[i + 1]); d = Math.max(d, f[i + 1]); } return [a, b, c, d]; }
function trace(p, f, close) { p.moveTo(f[0], f[1]); for (let i = 2; i < f.length; i += 2) p.lineTo(f[i], f[i + 1]); if (close) p.closePath(); }
function inside(f, x, z) { let r = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) if ((f[i + 1] > z) !== (f[j + 1] > z) && x < ((f[j] - f[i]) * (z - f[i + 1])) / (f[j + 1] - f[i + 1]) + f[i]) r = !r; return r; }

function buildMap(d) {
  if (Array.isArray(d)) d = { roads: d };
  const M = { layers: [], chunks: [], roads: [], grid: new Map(), hoods: [], places: [], game: false };
  const chunks = new Map();
  const add = (c, name, f) => {
    if (!f || f.length < 4) return;
    const bb = box(f), k = c + ':' + Math.floor((bb[0] + bb[2]) / 2048) + ':' + Math.floor((bb[1] + bb[3]) / 2048);
    let ch = chunks.get(k);
    if (!ch) { chunks.set(k, (ch = { c, p: new Path2D(), bb: bb.slice() })); M.chunks.push(ch); }
    trace(ch.p, f);
    ch.bb[0] = Math.min(ch.bb[0], bb[0]); ch.bb[1] = Math.min(ch.bb[1], bb[1]); ch.bb[2] = Math.max(ch.bb[2], bb[2]); ch.bb[3] = Math.max(ch.bb[3], bb[3]);
    if (!name) return;
    const r = { name, f };
    for (let s = 0; s + 3 < f.length; s += 2)
      for (let i = Math.floor(Math.min(f[s], f[s + 2]) / CELL); i <= Math.floor(Math.max(f[s], f[s + 2]) / CELL); i++)
        for (let j = Math.floor(Math.min(f[s + 1], f[s + 3]) / CELL); j <= Math.floor(Math.max(f[s + 1], f[s + 3]) / CELL); j++) {
          const g = i + ',' + j; let l = M.grid.get(g); if (!l) M.grid.set(g, (l = [])); l.push(r, s);
        }
  };
  if (Array.isArray(d.names) && Array.isArray(d.roads)) {
    M.game = true; M.bounds = d.bounds || [-1e9, -1e9, 1e9, 1e9];
    for (const k of ['land', 'park', 'sand', 'water', 'pier']) for (const rings of d[k] || []) {
      const p = new Path2D(); let bb;
      rings.forEach((r, i) => { const f = undelta(r); if (!i) bb = box(f); trace(p, f, true); });
      if (bb) M.layers.push({ k, p, bb });
    }
    for (const r of d.roads) add(Math.max(0, Math.min(5, r[0])), d.names[r[1]], undelta(r, 3));
    for (const [name, rings] of d.hoods || []) for (const r of rings) { const f = undelta(r); M.hoods.push({ name, f, bb: box(f) }); }
    M.places = d.places || [];
  } else if (d.nodes && d.edges) {
    const N = flat(d.nodes), byId = Array.isArray(d.nodes) && d.nodes[0] && d.nodes[0].id != null ? new Map(d.nodes.map((n, i) => [n.id, i])) : null;
    for (const e of d.edges) {
      let [a, b, c, name] = Array.isArray(e) ? e : [e.a ?? e.from, e.b ?? e.to, e.cls ?? e.class ?? e.kind, e.name];
      if (byId) { a = byId.get(a); b = byId.get(b); }
      const pts = !Array.isArray(e) && (e.pts || e.points);
      if (pts) add(clsOf(c), name, flat(pts));
      else if (a != null && b != null && N[a * 2] !== undefined && N[b * 2] !== undefined) add(clsOf(c), name, Float32Array.of(N[a * 2], N[a * 2 + 1], N[b * 2], N[b * 2 + 1]));
    }
  } else for (const r of d.roads || d.lines || []) add(clsOf(r.cls ?? r.class ?? r.kind ?? r.highway), r.name, flat(Array.isArray(r) ? r : r.pts || r.points || r.path));
  M.chunks.sort((a, b) => b.c - a.c);
  M.street = (x, z) => {
    let best = '', bd = 30 * 30;
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const l = M.grid.get(i + ',' + j); if (!l) continue;
      for (let n = 0; n < l.length; n += 2) {
        const f = l[n].f, s = l[n + 1], ax = f[s], az = f[s + 1], dx = f[s + 2] - ax, dz = f[s + 3] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const ex = ax + dx * t - x, ez = az + dz * t - z, q = ex * ex + ez * ez;
        if (q < bd) { bd = q; best = l[n].name; }
      }
    }
    return best;
  };
  M.area = (x, z) => {
    if (!M.game) return '';
    if (x > -2350 && x < -1850 && z < -2850 && z > -5000) return 'Golden Gate Strait';
    for (const h of M.hoods) if (x >= h.bb[0] && x <= h.bb[2] && z >= h.bb[1] && z <= h.bb[3] && inside(h.f, x, z)) return h.name;
    if (z < -4000 && x < -1500) return 'Marin Headlands';
    let best = '', bd = 2600;
    for (const p of M.places) { const q = Math.hypot(p[1] - x, p[2] - z); if (q < bd) { bd = q; best = p[0]; } }
    return best;
  };
  return M.chunks.length || M.layers.length ? M : null;
}

// ---------- HUD
export function createHud(ctx = {}) {
  // The client passes a child object, so inherited fields count too.
  const given = ctx || {}; ctx = {}; for (const k in given) ctx[k] = given[k];
  const D = document, W = window, L = {}, offs = [];
  const S = { screen: 'hidden', car: store.get('car') || 'roadster26', sound: store.get('sound') !== '0', blocked: false, upright: false,
    wait: null, garage: null, map: null, mapGen: 0, zoom: 0.32, drawn: 0, named: 0, last: {}, frac: 0, dead: false };
  const on = (ev, fn) => { (L[ev] ||= new Set()).add(fn); return () => L[ev].delete(fn); };
  const emit = (ev, v) => { for (const fn of [...(L[ev] || [])]) try { fn(v); } catch (e) { console.error('[hud]', e); } };
  const listen = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const el = (tag, cls, html, parent) => { const e = D.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
  const btn = (cls, html, parent, fn, id) => { const b = el('button', cls, html, parent); b.type = 'button'; b.dataset.hud = id; b.addEventListener('click', (e) => { e.stopPropagation(); fn(e); }); return b; };
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const url = (u) => safe(() => new URL(u, new URL(ctx.base || './', location.href)).href, u);

  const style = el('style'); style.textContent = CSS; D.head.appendChild(style);
  const root = el('div'); root.id = 'sfh';
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup']) root.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  const brand = `<div class="art"></div><div class="brand">${I.logo}<div><b><i>SF</i> RACING</b><small>SAN FRANCISCO</small></div></div>`;

  // driving
  const drive = el('div', 'drive', '<div class="mm"><canvas></canvas><div class="side"><div class="loc"><b></b><span></span></div><div class="spd"><div class="g">D</div><b>0</b><small></small><div class="m"><i></i></div></div></div></div>', root);
  const $ = (s, r = root) => r.querySelector(s);
  const cv = $('canvas', drive), g = cv.getContext('2d'), stEl = $('.loc b', drive), arEl = $('.loc span', drive);
  const gEl = $('.g', drive), vEl = $('.spd b', drive), uEl = $('.spd small', drive), mEl = $('.m i', drive);
  const pb = btn('pb', I.pause, drive, () => ask('button'), 'pause'); pb.setAttribute('aria-label', 'Pause');

  // loading
  const load = el('section', 'scr load', brand + '<div class="col"><div class="k">Free roam</div><h1>Heading to the Marina</h1><p hidden></p><div class="bar"><i></i></div><div class="lrow"><span></span><span></span></div></div>', root);
  const lcol = $('.col', load), lmsg = $('p', load), lbar = $('.bar i', load), [ltxt, lpct] = load.querySelectorAll('.lrow span');
  load.setAttribute('role', 'status');
  const retry = btn('btn go', 'Reload', lcol, () => location.reload(), 'reload');

  const picker = (parent, id) => { const b = btn('pick', '<i class="im"></i><div><b></b><span></span></div><em>Change</em>', parent, () => openGarage(), id); return b; };
  // start
  const menu = el('section', 'scr menu', brand + '<div class="col"><div class="k">Free roam</div><h1>Ready to drive</h1></div>', root);
  const mcol = $('.col', menu), mpick = picker(mcol, 'cars');
  btn('btn go', I.play + '<span>Tap to drive</span>', mcol, () => start(), 'start');
  const mrun = btn('btn run', I.flag + '<span>Timed run</span><small></small>', mcol, () => start('run'), 'run');
  // pause
  const pauseEl = el('section', 'scr pause', '<div class="col"><div class="k">Free roam</div><h1>Paused</h1></div>', root);
  const pcol = $('.col', pauseEl);
  btn('btn go', I.play + '<span>Resume</span>', pcol, () => finish('resume'), 'resume');
  const rrow = el('div', 'row', '', pcol);
  const prun = btn('btn run', I.flag + '<span></span><small></small>', rrow, () => finish('resume', 'run'), 'run2');
  const pquit = btn('btn run', '<span>Quit run</span>', rrow, () => finish('resume', 'quit'), 'quit'); pquit.style.justifyContent = 'center';
  const ppick = picker(pcol, 'cars2'); ppick.style.marginTop = '8px';
  const prow = el('div', 'row', '', pcol);
  btn('btn', I.reset + '<span>Reset car</span>', prow, () => finish('reset'), 'reset');
  const snd = btn('btn', '', prow, () => { S.sound = !S.sound; store.set('sound', S.sound ? '1' : '0'); applySound(); paint(); emit('sound', S.sound); }, 'sound');
  // garage
  const garage = el('section', 'scr garage', '<div class="head"></div><div class="grid"></div>', root);
  btn('back', I.back, $('.head', garage), () => { S.garage = null; paint(); }, 'back').setAttribute('aria-label', 'Back');
  el('h1', '', 'Choose your Tesla', $('.head', garage));
  const grid = $('.grid', garage);
  const toastEl = el('div', 'toast', '<b></b><span></span>', root); toastEl.hidden = true;
  const rot = el('section', 'scr rot', I.rot + '<h1>Turn your phone sideways</h1><p>SF Racing plays in landscape. If the screen stays upright, turn off rotation lock.</p>', root);
  btn('skip', 'Play upright anyway', rot, () => { S.upright = true; layout(); }, 'upright');
  (ctx.parent || D.body).appendChild(root);

  // ---------- cars and sound
  function cars() {
    const src = S.cars || ctx.cars || safe(() => ctx.drive.cars) || safe(() => ctx.drive.carIds);
    const list = (Array.isArray(src) && src.length ? src : Object.keys(CARS)).map((c) => {
      const o = typeof c === 'string' ? { id: c } : c || {}, k = CARS[o.id];
      if (!k) return null;
      return { id: o.id, name: o.name || k[0], sub: o.sub ?? (o.name ? 'Tesla' : k[1]), img: o.img ? url(o.img) : own(o.id + '.webp') };
    }).filter(Boolean);
    return list.length ? list : [{ id: 'roadster26', name: CARS.roadster26[0], sub: CARS.roadster26[1], img: own('roadster26.webp') }];
  }
  const current = () => { const l = cars(); return l.find((c) => c.id === S.car) || l[0]; };
  function openGarage() {
    const cur = current().id; grid.textContent = '';
    for (const c of cars()) {
      const b = btn('car' + (c.id === cur ? ' on' : ''), '<i class="im"></i><div><b></b><span></span></div>', grid, () => {
        S.garage = null; const was = S.car; S.car = c.id; store.set('car', c.id);
        if (S.screen === 'pause' && c.id !== was) finish('car'); else paint();
      }, 'car-' + c.id);
      b.firstChild.style.backgroundImage = `url("${c.img}")`; $('b', b).textContent = c.name; $('span', b).textContent = c.sub;
    }
    S.garage = true; paint();
  }
  function applySound() {
    const a = safe(() => ctx.drive.audio); if (!a) return;
    safe(() => {
      if (a.setMuted) a.setMuted(!S.sound); else if (a.setEnabled) a.setEnabled(S.sound); else if (a.mute) a.mute(!S.sound);
      else if (a.setVolume) { if (S.vol === undefined) S.vol = typeof a.volume === 'number' && a.volume > 0 ? a.volume : 1; a.setVolume(S.sound ? S.vol : 0); }
    });
  }
  const unlock = () => safe(() => { const p = ctx.drive.audio.unlock(); if (p && p.catch) p.catch(() => {}); });

  // ---------- screens
  function paint() {
    const s = S.screen, gar = !!S.garage;
    load.hidden = s !== 'loading'; menu.hidden = s !== 'menu' || gar; pauseEl.hidden = s !== 'pause' || gar;
    garage.hidden = !gar; drive.hidden = s !== 'drive'; rot.hidden = !S.blocked;
    if (s === 'menu' || s === 'pause') {
      const c = current(), solo = cars().length < 2;
      for (const b of [mpick, ppick]) { b.firstChild.style.backgroundImage = `url("${c.img}")`; text($('b', b), c.name); text($('span', b), c.sub); b.classList.toggle('solo', solo); }
      const run = S.run, has = !!(run && run.routes && run.routes.length), live = has && run.active;
      mrun.hidden = rrow.hidden = !has; pquit.hidden = !live; $('small', prun).hidden = live; prun.style.justifyContent = live ? 'center' : ''; root.classList.toggle('tight', has);
      if (has) {
        const r0 = run.routes.find((r) => r.id === safe(() => run.state.route)) || run.routes[0], b = r0.best;
        const m = Math.floor((b || 0) / 60), sub = b ? 'Best ' + m + ':' + String(Math.floor(b % 60)).padStart(2, '0') : r0.name;
        text($('small', mrun), sub); text($('small', prun), live ? '' : sub); text($('span', prun), live ? 'Restart run' : 'Timed run');
        text($('.k', menu), 'Free roam or timed run');
      }
      snd.innerHTML = (S.sound ? I.on : I.off) + `<span>Sound ${S.sound ? 'on' : 'off'}</span>`;
      text($('.k', pauseEl), S.area || 'Free roam');
    }
    if (s === 'drive') { pb.hidden = !(ctx.pauseButton ?? !W.__sfTouch); size(); }
  }
  function go(s) {
    const was = S.screen; S.screen = s; S.garage = null;
    if (s !== 'drive') toastEl.hidden = true;
    paint();
    if (ctx.touch !== false && W.__sfTouch && typeof W.__sfTouch.show === 'function' && (s === 'drive' || was === 'drive')) safe(() => W.__sfTouch.show(s === 'drive'));
    S.tick = 0;
    if (was !== s) emit('screen', s);
  }
  function open(s, opts) {
    if (S.wait) { const w = S.wait; S.wait = null; w.done({ action: 'resume', car: S.car, sound: S.sound, cancelled: true }); }
    S.opts = opts || {};
    if (S.opts.cars) S.cars = S.opts.cars;
    if (S.opts.car) S.car = S.opts.car;
    S.car = current().id;
    const w = {}; w.p = new Promise((r) => (w.done = r)); S.wait = w;
    go(s); return w.p;
  }
  function settle(r, mode) {
    const w = S.wait; if (!w) return; S.wait = null;
    const run = S.run;
    // Changing cars mid-run starts the run over in the new car.
    if (run && r.action === 'car' && run.active) mode = 'run';
    if (run && mode) {
      r.mode = mode;
      if (mode === 'quit') safe(() => run.stop());
      else if (mode === 'run') { safe(() => run.active && run.stop()); S.pending = true; }
    }
    go('drive'); w.done({ ...r, car: S.car, sound: S.sound });
  }
  function start(mode) {
    if (S.screen !== 'menu' || !S.wait) return;
    store.set('car', S.car);
    if (typeof S.opts.onStart === 'function') safe(() => S.opts.onStart(S.car)); else unlock();
    if (!S.sound) applySound();
    settle({}, mode);
  }
  function finish(action, mode) { if (S.screen !== 'pause') return; if (S.sound) unlock(); settle({ action }, mode); }

  // ---------- timed run, hosted here unless the client brings its own
  function useRun(run, hosted) {
    S.run = run || null; S.hosted = !!hosted; S.pending = false;
    if (run && run.on) S.runOff = run.on('stop', () => root.classList.remove('running'));
    paint();
  }
  function hostRun() {
    if (ctx.run === false || /[?&]run=0/.test(location.search)) return;
    if (ctx.run && typeof ctx.run.start === 'function') { if (S.run !== ctx.run) useRun(ctx.run, false); return; }
    if (S.run || S.runLoading || !ctx.drive || !ctx.THREE || !ctx.scene) return;
    S.runLoading = true;
    const cfg = W.__liteCfg, listed = cfg && Array.isArray(cfg.addons) && cfg.addons.includes('run');
    const load = (u) => import(/* @vite-ignore */ new URL(u, import.meta.url).href);
    (listed ? load('../run/run.js').catch(() => load('./run.js')) : load('./run.js'))
      .then((m) => {
        if (S.dead || S.run) return;
        const c = Object.create(ctx); c.hud = api;
        useRun((m.createRun || m.default)(c), true);
      }).catch((e) => console.warn('[hud] run', e));
  }
  function tickRun() {
    const run = S.run; if (!run) return;
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (S.tick || now)) / 1000)); S.tick = now;
    // Started on the first simulated frame, after the client has swapped in the chosen car.
    if (S.pending) {
      const c = safe(() => ctx.drive.state.car);
      if (typeof c === 'string' && c !== S.car && ctx.drive.setCar && (S.pendT = (S.pendT || 0) + dt) < 8) return;
      S.pendT = 0; S.pending = false; safe(() => { const p = run.restart ? run.restart() : run.start(); if (p && p.catch) p.catch((e) => console.warn('[hud] run', e)); }); }
    root.classList.toggle('running', !!run.active);
    if (S.hosted) try { run.update(dt); } catch (e) { console.warn('[hud] run', e); safe(() => run.dispose()); S.run = null; S.route = null; }
  }
  function ask(why) {
    if (S.screen !== 'drive') return;
    if (L.pause && L.pause.size) emit('pause', why); else api.pause();
  }

  // ---------- layout
  function size() {
    const px = Math.round((cv.clientWidth || 112) * Math.min(2, W.devicePixelRatio || 1));
    if (cv.width !== px) { cv.width = cv.height = px; S.drawn = 0; }
  }
  function layout() {
    const w = W.innerWidth, h = W.innerHeight, b = !S.upright && ctx.rotate !== false && h > w * 1.05 && w < 700;
    if (b !== S.blocked) { S.blocked = b; rot.hidden = !b; emit('rotate', b); if (b) ask('rotate'); }
    if (S.screen === 'drive') size();
  }
  listen(W, 'resize', layout); listen(W, 'orientationchange', () => setTimeout(layout, 200));
  listen(D, 'visibilitychange', () => { if (D.hidden) ask('hidden'); });
  listen(W, 'pagehide', () => ask('hidden'));
  listen(W, 'keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (S.garage) { S.garage = null; paint(); } else if (S.screen === 'pause') finish('resume'); else ask('key'); }
    else if (e.code === 'Enter' && !S.garage && !S.blocked && !(e.target && e.target.closest && e.target.closest('#sfh button'))) { if (S.screen === 'menu') start(); else if (S.screen === 'pause') finish('resume'); }
  });

  // ---------- map
  async function setMap(m) {
    const gen = ++S.mapGen;
    try {
      if (typeof m === 'string') m = await (await fetch(url(m))).json();
      let out = null;
      if (m && (m.image || m.img || m.url)) {
        const src = m.image || m.img || m.url, bounds = m.bounds || safe(() => ctx.worldJson.bounds);
        const img = typeof src === 'string' ? await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = url(src); }) : src;
        if (bounds) out = { img, bounds };
      } else if (m) out = buildMap(m);
      if (!out) out = buildMap(await (await fetch(own('map.json'))).json());
      // A supplied graph is drawn over the bundled map's land and water, and borrows its place names.
      if (out && !out.game && !out.img) {
        const base = await fetch(own('map.json')).then((r) => r.json()).then(buildMap).catch(() => null);
        const c = out.chunks[0];
        if (base && c && c.bb[2] > base.bounds[0] && c.bb[0] < base.bounds[2] && c.bb[3] > base.bounds[1] && c.bb[1] < base.bounds[3]) {
          out.layers = base.layers; out.land = true; out.area = base.area;
          if (!out.grid.size) out.street = base.street;
        } else if (base && !(out.grid && out.grid.size)) out.names = base;
      }
      if (gen === S.mapGen) { S.map = out; S.drawn = S.named = 0; }
    } catch (e) {
      console.warn('[hud] map', e);
      if (m && gen === S.mapGen) return setMap(null);
    }
  }
  const usable = (m) => (typeof m === 'string' ? (/\.json(\?|$)/.test(m) ? m : null) : m && typeof m === 'object' && (Array.isArray(m) || m.roads || m.edges || m.lines || m.image || m.img) ? m : null);
  const pickMap = () => ctx.map || usable(safe(() => ctx.worldJson.minimap)) || usable(safe(() => ctx.worldJson.roads)) || usable(safe(() => ctx.worldJson.map)) || null;
  let mapSrc = pickMap(); setMap(mapSrc);

  function drawMap(x, z, hd, kmh) {
    const n = cv.width, k = n / 112, M = S.map, cx = n / 2, cy = n * 0.6, rad = (hd * Math.PI) / 180;
    const want = 0.36 - Math.min(1, kmh / 140) * 0.16; // css px per metre
    S.zoom += (want - S.zoom) * 0.05;
    const sc = S.zoom * k, R = (n * 0.75) / sc;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = M && (M.game || M.land) ? COL.sea : COL.land; g.fillRect(0, 0, n, n);
    if (M) {
      g.translate(cx, cy); g.rotate(-rad); g.scale(sc, sc); g.translate(-x, -z);
      const vis = (b) => b[2] > x - R && b[0] < x + R && b[3] > z - R && b[1] < z + R;
      if (M.img) { const b = M.bounds; g.drawImage(M.img, b[0], b[1], b[2] - b[0], b[3] - b[1]); }
      else {
        for (const l of M.layers) if (vis(l.bb)) { g.fillStyle = COL[l.k]; g.fill(l.p, 'evenodd'); }
        g.lineCap = g.lineJoin = 'round';
        for (const c of M.chunks) if (vis(c.bb)) { g.strokeStyle = COL.road[c.c]; g.lineWidth = Math.max(COL.w[c.c], (c.c < 4 ? 2.2 : 1.4) / S.zoom); g.stroke(c.p); }
      }
      if (S.route) {
        g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = 'rgba(10,11,13,.8)'; g.lineWidth = 7 / S.zoom; g.stroke(S.route.p);
        g.strokeStyle = '#ff5a45'; g.lineWidth = 4 / S.zoom; g.stroke(S.route.p);
        const q = S.route.gate;
        if (q) { g.beginPath(); g.arc(q.x, q.z, 5 / S.zoom, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.5 / S.zoom; g.stroke(); }
      }
    }
    g.setTransform(k, 0, 0, k, cx, cy);
    g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 7); g.lineTo(0, 4); g.lineTo(-6, 7); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(10,11,13,.9)'; g.stroke(); g.fillStyle = '#fff'; g.fill();
    // north mark on the rim
    const nx = cx - Math.sin(rad) * 47 * k, ny = n / 2 - Math.cos(rad) * 47 * k;
    g.setTransform(k, 0, 0, k, nx, ny);
    g.beginPath(); g.arc(0, 0, 7.5, 0, 7); g.fillStyle = 'rgba(10,11,13,.85)'; g.fill();
    g.fillStyle = '#ff7a66'; g.font = '700 10px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, 0.5);
  }

  let toastT = 0;
  const api = {
    get screen() { return S.screen; }, get paused() { return S.screen === 'pause'; }, get sound() { return S.sound; },
    get car() { return S.car; }, get blocked() { return S.blocked; }, root,
    on,
    attach(f) {
      Object.assign(ctx, f || {});
      const m = pickMap(); if (m && m !== mapSrc) { mapSrc = m; setMap(m); }
      if (f && f.drive && !S.sound) applySound();
      hostRun();
      paint(); return api;
    },
    setMap(m) { mapSrc = m; return setMap(m); },
    setRoute(r) {
      const f = r && flat(r.pts || r);
      if (!f || f.length < 4) S.route = null;
      else { const p = S.route && S.route.src === r.pts ? S.route.p : new Path2D(); if (!S.route || S.route.src !== r.pts) trace(p, f); S.route = { p, src: r.pts, gate: r.gate }; }
      S.drawn = 0;
    },
    get run() { return S.run || null; },
    loading(f, t) {
      if (S.screen !== 'loading') { if (S.wait) { const w = S.wait; S.wait = null; w.done({ action: 'resume', car: S.car, sound: S.sound, cancelled: true }); } go('loading'); }
      if (S.err) { S.err = false; S.frac = 0; }
      $('h1', load).textContent = 'Heading to the Marina'; $('.k', load).textContent = 'Free roam';
      lmsg.hidden = retry.hidden = true; $('.bar', load).hidden = $('.lrow', load).hidden = false;
      S.frac = Math.max(0, Math.min(1, +f || 0));
      lbar.style.transform = `scaleX(${S.frac})`; text(lpct, Math.round(S.frac * 100) + '%'); text(ltxt, t || 'Loading');
    },
    error(t) {
      if (S.screen !== 'loading') api.loading(0);
      S.err = true; $('h1', load).textContent = "Couldn't start"; $('.k', load).textContent = 'Something went wrong';
      lmsg.textContent = String((t && t.message) || t || 'Check your connection and try again.');
      lmsg.hidden = retry.hidden = false; $('.bar', load).hidden = $('.lrow', load).hidden = true;
    },
    menu(opts) { return open('menu', opts); },
    pause(opts) { return S.screen === 'pause' && S.wait ? S.wait.p : open('pause', opts); },
    resume() { finish('resume'); },
    show() { if (!S.wait) go('drive'); },
    hide() { if (S.wait) { const w = S.wait; S.wait = null; w.done({ action: 'resume', car: S.car, sound: S.sound, cancelled: true }); } go('hidden'); },
    toast(t, sub, sec = 2.5) {
      toastEl.firstChild.textContent = t || ''; toastEl.lastChild.textContent = sub || ''; toastEl.lastChild.hidden = !sub;
      toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.hidden = true), sec * 1000);
    },
    update(s) {
      if (S.screen !== 'drive') return;
      tickRun();
      s = s || safe(() => ctx.drive.state); if (!s) return;
      const raw = Number.isFinite(s.kmh) ? s.kmh : (s.speed || 0) * 3.6, kmh = Math.abs(raw), metric = ctx.units === 'kmh' || ctx.units === 'km/h';
      const v = String(Math.round(metric ? kmh : kmh / 1.609344));
      if (v !== S.last.v) { S.last.v = v; vEl.textContent = v; mEl.style.transform = `scaleX(${Math.min(1, kmh / 200).toFixed(3)})`; }
      text(uEl, metric ? 'km/h' : 'mph');
      const back = (s.speed ?? raw) < -0.3;
      text(gEl, s.gear != null ? String(s.gear === -1 ? 'R' : s.gear === 0 ? 'N' : s.gear) : back ? 'R' : 'D');
      if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) return;
      const now = performance.now();
      if (now - S.drawn < 33) return;
      S.drawn = now;
      const noPb = !(ctx.pauseButton ?? !W.__sfTouch); if (pb.hidden !== noPb) pb.hidden = noPb;
      const hd = (ctx.headingUnit || safe(() => ctx.worldJson.headingUnits)) === 'rad' ? ((s.heading || 0) * 180) / Math.PI : s.heading || 0;
      drawMap(s.x, s.z, hd, kmh);
      if (now - S.named > 400) {
        S.named = now;
        const M = S.map && (S.map.names || S.map);
        let st = s.street ?? (M && M.street ? M.street(s.x, s.z) : ''), ar = s.area ?? (M && M.area ? M.area(s.x, s.z) : '');
        if (st && st.length > 16) st = st.replace(/ Boulevard$/, ' Blvd').replace(/ Street$/, ' St').replace(/ Avenue$/, ' Ave').replace(/ Drive$/, ' Dr').replace(/ Road$/, ' Rd').replace(/ Parkway$/, ' Pkwy');
        if (st || now - (S.stAt || 0) > 3000) { if (st) S.stAt = now; text(stEl, st || ar); }
        S.area = ar; text(arEl, stEl.textContent === ar ? '' : ar);
      }
    },
    dispose() { S.dead = true; if (S.run && S.hosted) safe(() => S.run.dispose()); S.mapGen++; clearTimeout(toastT); offs.forEach((f) => f()); if (S.wait) S.wait.done({ action: 'resume', car: S.car, sound: S.sound, cancelled: true }); root.remove(); style.remove(); },
  };
  paint(); layout(); hostRun();
  return api;
}
export default createHud;
