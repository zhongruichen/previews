// SF Racing lite timed run: checkpoint gates, countdown, timer, best time, direction arrow, finish card.
// API in README.md.

const BUILTIN = {"id":"marina-gate","name":"Marina to Golden Gate","par":180,"pts":[[1249,3.2,-2441.8],[1216.5,3.1,-2436.8],[1183.9,3.1,-2431.8],[1151.3,3.1,-2426.8],[1119.6,3.2,-2421.8],[1088.4,3.2,-2416.6],[1055,3,-2411],[1021.6,3,-2405.4],[988.2,2.9,-2399.8],[954.7,2.9,-2394.2],[920.5,2.8,-2388.5],[886.7,2.9,-2382.8],[853.2,3,-2377.2],[819.7,3.1,-2371.6],[786.3,3.1,-2366],[752.9,3.1,-2360.4],[719.5,3.1,-2354.8],[686.1,3.2,-2349.2],[652.7,3.3,-2343.7],[654.3,3.4,-2334.3],[634.5,3.3,-2331],[624.6,3.3,-2329.3],[609.8,3.3,-2322.8],[598,3.4,-2315.4],[590,3.4,-2308.6],[586.6,3.4,-2312.3],[575.9,3.4,-2307.1],[569.9,3.4,-2303.2],[554.8,3.4,-2287.9],[549.9,3.4,-2283.2],[537.7,3.3,-2273.1],[528,3.3,-2266.2],[518,3.3,-2259.9],[507.5,3.3,-2254.4],[493.1,3.2,-2248],[482.7,3.2,-2244.2],[451.6,3.2,-2233.1],[441.2,3.3,-2229.4],[421.7,3.3,-2221.5],[412,3.4,-2217.6],[392.1,3.5,-2208.1],[362.3,3.5,-2193.9],[348.5,3.4,-2186.4],[340.2,3.3,-2181.2],[331.8,3.2,-2175.9],[313.2,3.1,-2169.3],[302,3.1,-2166],[290.3,3.3,-2164.4],[282.5,3.3,-2164.5],[274.6,3.5,-2164.6],[264.2,3.7,-2166.5],[256.7,3.8,-2167.6],[237.8,4.6,-2169.8],[230.2,5,-2170.2],[222.6,5.5,-2170.5],[207.4,6.2,-2170.3],[191.8,6.7,-2168.8],[182.2,6.8,-2167.3],[172.5,6.7,-2165.8],[157.1,6.2,-2162.7],[128.4,5,-2156.3],[99.9,4.2,-2149.8],[65.5,3.4,-2142],[58,3.3,-2139.7],[47.1,3.2,-2135.3],[35.7,3.2,-2133.3],[1.5,3.1,-2127.3],[-32.8,3.1,-2121.2],[-67,3.1,-2115.2],[-96.5,3.2,-2109.6],[-129.7,3.4,-2102.6],[-141.4,3.4,-2100.1],[-164.7,3.5,-2094.5],[-180.1,3.6,-2090.3],[-191.4,3.7,-2086.3],[-225.3,3.9,-2074.2],[-258.9,4.3,-2062],[-290,4.8,-2050.5],[-319.8,5.5,-2039.3],[-351.4,6.4,-2027.4],[-383.9,7.4,-2015.1],[-416.4,8.5,-2002.9],[-449,9.7,-1990.6],[-479.8,10.6,-1979.4],[-489.8,11,-1975.9],[-507.5,11.6,-1970.6],[-516.4,11.9,-1968],[-534.5,12.5,-1963.8],[-543.5,12.8,-1961.7],[-561.8,13.4,-1958.4],[-570.9,13.8,-1956.8],[-589.3,14.4,-1954.7],[-598.5,14.8,-1953.6],[-619.1,15.6,-1953.4],[-650.1,16.8,-1953.1],[-673.9,17.7,-1954],[-681.8,18.1,-1954.7],[-689.8,18.4,-1955.4],[-710.7,19.2,-1958.3],[-721.2,19.6,-1959.7],[-732.9,20.1,-1961.8],[-744.5,20.6,-1964.4],[-779.4,22,-1972.2],[-814.3,23.4,-1979.9],[-825.9,23.9,-1982.5],[-848.9,24.7,-1988.3],[-883.4,25.9,-1997],[-917.9,27.5,-2005.7],[-950.4,28.9,-2014],[-982.9,30.4,-2022.3],[-1015.5,31.8,-2030.5],[-1046.9,33.2,-2038.5],[-1077.9,34.4,-2046.4],[-1111.4,35.6,-2054.8],[-1146.1,36.8,-2063.6],[-1173,37.9,-2070.6],[-1196.1,39,-2077],[-1206.5,39.4,-2080.3],[-1237.9,41,-2090.2],[-1268.8,42.6,-2101.4],[-1279.1,43.1,-2105.2],[-1301.2,44.4,-2114.3],[-1323.3,45.5,-2123.5],[-1331.5,46.1,-2127.4],[-1357,47.5,-2139.8],[-1383.6,48.9,-2153.2],[-1407.6,50.2,-2166.1],[-1423.4,51,-2175],[-1432.7,51.4,-2180.7],[-1460.7,52.5,-2197.8],[-1480.6,53.3,-2210.9],[-1490.5,53.7,-2217.7],[-1500.3,54.1,-2224.5],[-1516.4,54.6,-2236.3],[-1532.4,55.1,-2248],[-1541.8,55.3,-2255.4],[-1569.7,55.7,-2277.9],[-1596.7,56.1,-2301.4],[-1605.8,56.2,-2309.3],[-1617.4,56.3,-2320.2],[-1625.6,56.3,-2328.6],[-1636.4,56.2,-2340.4],[-1644.1,56.2,-2349.5],[-1656.3,56,-2365.3],[-1668.5,55.8,-2381],[-1676.1,55.7,-2389.8],[-1699.1,55.5,-2416.3],[-1722,55.5,-2442.8],[-1737.2,55,-2460.6],[-1742.3,54.8,-2467.1],[-1752.5,54.7,-2480],[-1759.1,54.7,-2489.2],[-1778.7,54.9,-2516.7],[-1785.3,54.9,-2525.9],[-1797.3,55.1,-2540.7],[-1809.3,55.2,-2555.4],[-1816.6,55.2,-2562.9],[-1838.4,55,-2585.3],[-1862,55,-2607.1],[-1869.9,55.1,-2614.3],[-1886.5,55.5,-2628.1],[-1894.9,55.8,-2634.9],[-1906.9,56.3,-2645.6],[-1917.9,56.8,-2656.8],[-1925,57.1,-2666.5],[-1932.1,57.4,-2676.1],[-1942.3,58,-2691.7],[-1947.4,58.3,-2699.5],[-1957.4,58.9,-2716.8],[-1966.2,59.5,-2734.7],[-1970.8,59.9,-2745.8],[-1975.3,60.3,-2756.9],[-1981.5,60.9,-2775.8],[-1984.6,61.3,-2787.4],[-1987.2,61.6,-2799.1],[-1990.3,62.1,-2818.8],[-1991.5,62.5,-2830.7],[-1995.1,63.3,-2866.5],[-1998.6,64.3,-2902.2],[-2002.2,65.4,-2938],[-2005.7,66.5,-2973.8],[-2009.2,67.5,-3009.5],[-2012.7,68.5,-3045.3],[-2016.3,69.5,-3081.1],[-2019.8,70.5,-3116.8],[-2023.3,71.4,-3152.6],[-2026.8,72.2,-3188.3],[-2030.3,73,-3224.1],[-2033.8,73.8,-3259.8],[-2037.3,74.5,-3295.6],[-2040.8,75.2,-3330.8],[-2044.2,75.8,-3366],[-2047.7,76.4,-3401.3],[-2051.2,77,-3436.5],[-2054.6,77.6,-3471.7],[-2058.1,78.1,-3506.9],[-2061.5,78.7,-3542.2],[-2064.9,79.1,-3576],[-2068.1,79.5,-3609.1],[-2071.4,79.9,-3642.2],[-2074.8,80.3,-3676],[-2078.1,80.6,-3710.3],[-2081.5,80.9,-3744.6],[-2084.9,81.1,-3779],[-2088.2,81.3,-3813.5],[-2091.6,81.4,-3847.9],[-2095.1,81.5,-3883.7],[-2098.7,81.5,-3919.4],[-2102.2,81.6,-3955.2],[-2105.5,81.6,-3988.6],[-2108.7,81.5,-4021.9],[-2112,81.4,-4055.3],[-2115.4,81.3,-4090.3],[-2119,81.1,-4126],[-2122.5,80.9,-4161.8],[-2125.8,80.6,-4194.9],[-2129,80.4,-4228],[-2132.3,80,-4261.1]],"widths":[11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,11,8,8,8,8,8,11,11,11,11,11,11,8,8,8,8,8,8,8,8,8,9,11,13,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,16,18,18,18,18,18,18,18,18,18,17,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15]};
const D2R = Math.PI / 180;
const safe = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch (_) { return d; } };
const store = {
  get: (k) => safe(() => JSON.parse(localStorage.getItem('sflite.run.' + k)), null),
  set: (k, v) => safe(() => localStorage.setItem('sflite.run.' + k, JSON.stringify(v))),
};
export function fmtTime(t) {
  if (!(t >= 0)) return '-:--.-';
  const d = Math.floor(t * 10 + 1e-6), m = Math.floor(d / 600), s = (d % 600) / 10;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
const headingOf = (dx, dz) => ((Math.atan2(dx, -dz) / D2R) + 360) % 360;
const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

// ---------- route geometry
function pt(p) {
  if (Array.isArray(p)) return p.length > 2 ? [+p[0], +p[1], +p[2]] : [+p[0], NaN, +p[1]];
  return p ? [+p.x, p.y == null ? NaN : +p.y, +p.z] : [NaN, NaN, NaN];
}
function makeRoute(r, i) {
  if (!r || !Array.isArray(r.pts)) return null;
  let src = r.pts;
  if (typeof src[0] === 'number') { const o = []; for (let k = 0; k + 2 < src.length; k += 3) o.push([src[k], src[k + 1], src[k + 2]]); src = o; }
  const P = [], Wd = [];
  src.forEach((q, k) => {
    const p = pt(q); if (!isFinite(p[0]) || !isFinite(p[2])) return;
    const l = P[P.length - 1]; if (l && Math.hypot(p[0] - l[0], p[2] - l[2]) < 0.5) return;
    P.push(p); Wd.push((r.widths && r.widths[k]) || r.width || 12);
  });
  if (P.length < 2) return null;
  const S = [0];
  for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2]));
  const length = S[S.length - 1];
  if (length < 50) return null;
  const seg = (s) => { let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } return a; };
  const at = (s) => {
    s = Math.max(0, Math.min(length, s));
    const k = seg(s), t = (s - S[k]) / (S[k + 1] - S[k] || 1), a = P[k], b = P[k + 1];
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, w: Wd[k], s };
  };
  const pose = (s) => { const p = at(s), a = at(s - 6), b = at(s + 6); p.heading = headingOf(b.x - a.x, b.z - a.z); return p; };
  // Nearest point on the route between distances s0 and s1.
  const project = (x, z, y, s0 = 0, s1 = length) => {
    let best = { d: Infinity, s: s0 };
    for (let k = seg(Math.max(0, s0)); k < P.length - 1 && S[k] <= s1; k++) {
      const a = P[k], b = P[k + 1], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l2));
      let d = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z);
      const dy = Math.abs(a[1] + (b[1] - a[1]) * t - y); if (dy > 6) d += dy * 2;
      if (d < best.d) best = { d, s: S[k] + t * (S[k + 1] - S[k]) };
    }
    return best;
  };
  let gs = [];
  if (Array.isArray(r.gates) && r.gates.length) {
    let from = 0;
    for (const g of r.gates) { const p = pt(g); const q = project(p[0], p[2], p[1], from, length); if (q.d < 200 && q.s > from + 10) { gs.push(q.s); from = q.s; } }
    if (!gs.length || length - gs[gs.length - 1] > 30) gs.push(length); else gs[gs.length - 1] = length;
  } else {
    const n = Math.max(1, Math.round(length / 450));
    for (let k = 1; k <= n; k++) {
      let s = (length * k) / n;
      // Prefer a straight stretch near the even spacing.
      if (k < n) {
        let pick = s, cost = Infinity;
        for (let o = -80; o <= 80; o += 10) { const c = Math.abs(wrap(pose(s + o + 25).heading - pose(s + o - 25).heading)) + Math.abs(o) * 0.1; if (c < cost) { cost = c; pick = s + o; } }
        s = pick;
      }
      gs.push(s);
    }
  }
  let par = +r.par; if (par > 1000) par /= 1000;
  if (!(par > 0)) par = Math.round(length / 25);
  const id = String(r.id || 'route' + i);
  return { id, name: String(r.name || 'Timed run'), pts: P, par, length, gates: gs.map(pose), at, pose, project, key: id + '.' + Math.round(length) };
}

// ---------- DOM
const CSS = `
#sfr{position:fixed;inset:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);z-index:90;pointer-events:none;color:#f2f1ee;font:500 16px/1.25 "SFH",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;font-variant-numeric:tabular-nums}
#sfr *{box-sizing:border-box;margin:0;padding:0}#sfr [hidden]{display:none!important}
#sfr .top{position:absolute;left:var(--x,50%);top:var(--y,10px);display:flex;align-items:stretch;background:rgba(10,11,13,.66);border-radius:4px;overflow:hidden}
#sfr .nav{width:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:5px 0 4px;background:#e8432e}
#sfr .nav svg{width:28px;height:28px;transition:transform .12s linear}
#sfr .nav span{font-size:12px;font-weight:600;white-space:nowrap}
#sfr .nav.off{background:#c98a00}
#sfr .clk{padding:5px 12px 7px;min-width:118px}
#sfr .clk b{display:block;font-size:28px;line-height:1;font-weight:700;font-style:italic}
#sfr .clk div{display:flex;justify-content:space-between;gap:10px;margin-top:3px;font-size:12px;font-weight:600;color:#c9c9c6;letter-spacing:.04em;white-space:nowrap}
#sfr .clk i{position:absolute;left:58px;right:0;bottom:0;height:3px;background:#e8432e;transform-origin:0 50%;transform:scaleX(0)}
#sfr .split{position:absolute;left:var(--cx,50%);top:var(--y2,74px);transform:translateX(-50%);padding:2px 10px;border-radius:3px;background:rgba(10,11,13,.7);font-size:15px;font-weight:600;white-space:nowrap}
#sfr .up{color:#6fdc9a}#sfr .dn{color:#ff8a78}
#sfr .count{position:absolute;left:0;right:0;top:19%;text-align:center;font-size:84px;line-height:1;font-weight:700;font-style:italic;text-shadow:0 4px 24px rgba(0,0,0,.6)}
#sfr .count.go{color:#6fdc9a}#sfr .count.pop{animation:sfrpop .5s ease-out}
#sfr .count small{display:block;font-size:20px;font-style:normal;font-weight:600;letter-spacing:.1em;text-transform:uppercase}
#sfr .count.wait{font-size:24px;font-style:normal;font-weight:600}
@keyframes sfrpop{from{transform:scale(1.6);opacity:0}to{transform:scale(1);opacity:1}}
#sfr button{font:inherit;color:#fff;cursor:pointer;pointer-events:auto;touch-action:manipulation;-webkit-appearance:none;appearance:none;outline:0}
#sfr button:active{filter:brightness(1.25)}
#sfr .back{position:absolute;left:var(--cx,50%);top:var(--y3,104px);transform:translateX(-50%);min-height:44px;padding:0 18px;border:0;border-radius:4px;background:#c98a00;font-size:16px;font-weight:600;white-space:nowrap}
#sfr .fin{position:fixed;inset:0;display:grid;place-items:center;background:rgba(10,11,13,.6);pointer-events:auto;touch-action:none;animation:sfrin .3s ease}
#sfr.carded{z-index:110}body:has(#sfr.carded:not([hidden])) #sfh .drive{visibility:hidden}
@keyframes sfrin{from{opacity:0}}
#sfr .card{width:min(340px,90vw);padding:18px 20px;border-radius:4px;border-top:3px solid #e8432e;background:rgba(16,18,21,.96);text-align:center}
#sfr .card .k{font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#d6d5d1}
#sfr .card .t{font-size:54px;line-height:1.1;font-weight:700;font-style:italic;margin:4px 0}
#sfr .medal{display:inline-block;padding:2px 10px;border-radius:2px;font-size:13px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#111;background:#888}
#sfr .medal.gold{background:#f2c94c}#sfr .medal.silver{background:#cfd6de}#sfr .medal.bronze{background:#d39a6a}
#sfr .rec{margin-left:8px;font-size:14px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#6fdc9a}
#sfr .facts{display:flex;justify-content:space-around;margin:12px 0 6px}#sfr .facts span{display:block;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#9a9ca1}#sfr .facts b{font-size:19px;font-weight:600}
#sfr .card button{display:block;width:100%;min-height:46px;margin-top:8px;border:1px solid rgba(255,255,255,.28);border-radius:4px;background:none;font-size:17px;font-weight:600}
#sfr .card button.p{background:#e8432e;border-color:#e8432e;text-transform:uppercase;letter-spacing:.08em}
#sfr.small .nav{width:48px;padding:3px 0}#sfr.small .nav svg{width:22px;height:22px}#sfr.small .nav span{font-size:11px}
#sfr.small .clk{padding:4px 9px 6px;min-width:104px}#sfr.small .clk b{font-size:23px}#sfr.small .clk div{font-size:11px;gap:8px;margin-top:2px}#sfr.small .clk i{left:48px}
#sfr.small .split{font-size:13px}#sfr.small .count{font-size:64px;top:22%}#sfr.small .count small{font-size:15px}#sfr.small .count.wait{font-size:20px}
#sfr.docked .split,#sfr.docked .back{left:auto;right:var(--rx);transform:none}
#sfr.docked .back{top:var(--y2)}#sfr.big .top{transform-origin:0 0;transform:scale(1.25)}#sfr.big .split{font-size:18px}
@media (max-height:340px){#sfr .card{padding:10px 16px}#sfr .card .t{font-size:40px}#sfr .facts{margin:6px 0 2px}#sfr .card button{min-height:42px;margin-top:6px}}`;
const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 2l8 9h-5v11H9V11H4z" fill="#fff"/></svg>';

// ---------- 3D gates
function makeGates(THREE, scene) {
  const group = new THREE.Group(); group.name = 'run-gates'; group.visible = false; scene.add(group);
  const box = new THREE.BoxGeometry(1, 1, 1), beam = new THREE.CylinderGeometry(0.7, 1.1, 1, 10, 1, true);
  const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false, ...o });
  const checker = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 16, j * 16, 16, 16); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glow = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), l = g.createLinearGradient(0, 64, 0, 0);
    l.addColorStop(0, 'rgba(255,255,255,.9)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 4, 64);
    return new THREE.CanvasTexture(c);
  })();
  const curtain = new THREE.PlaneGeometry(1, 1);
  const one = () => {
    const o = new THREE.Group(), post = basic(0xff4a30), bar = basic(0xff4a30), fin = basic(0xffffff, { map: checker });
    const veil = basic(0xff4a30, { map: glow, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    const sky = basic(0xff4a30, { map: glow, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const add = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = false; o.add(x); return x; };
    const G = { o, post, bar, veil, sky, fin, l: add(box, post), r: add(box, post), top: add(box, bar), line: add(box, bar), v: add(curtain, veil), bl: add(beam, sky), br: add(beam, sky) };
    G.v.renderOrder = G.bl.renderOrder = G.br.renderOrder = 5;
    group.add(o); return G;
  };
  const set = (G, g, last, main) => {
    G.o.visible = !!g; if (!g) return;
    const w = g.w + 2, h = 6.5, t = main ? 0.7 : 0.5, c = last ? 0xffffff : main ? 0xff4a30 : 0xffb347;
    G.o.position.set(g.x, isFinite(g.y) ? g.y : 0, g.z); G.o.rotation.y = -g.heading * D2R;
    G.post.color.setHex(c); G.bar.color.setHex(c); G.veil.color.setHex(c); G.sky.color.setHex(c);
    G.l.position.set(-w / 2, h / 2 - 1, 0); G.r.position.set(w / 2, h / 2 - 1, 0); G.l.scale.set(t, h + 2, t); G.r.scale.set(t, h + 2, t);
    G.top.material = last ? G.fin : G.bar; G.top.position.set(0, h, 0); G.top.scale.set(w + t, last ? 1.6 : 0.8, t);
    G.line.material = last ? G.fin : G.bar; G.line.position.set(0, 0.08, 0); G.line.scale.set(w, 0.06, last ? 2 : 0.8);
    G.v.position.set(0, h / 2, 0); G.v.scale.set(w, h, 1); G.v.visible = main;
    for (const [b, s] of [[G.bl, -1], [G.br, 1]]) { b.visible = main; b.position.set((s * w) / 2, h + 30, 0); b.scale.set(1, 60, 1); }
  };
  const A = one(), B = one();
  return {
    group,
    show(R, i) { group.visible = !!R; if (!R) return; set(A, R.gates[i], i === R.gates.length - 1, true); set(B, R.gates[i + 1], i + 1 === R.gates.length - 1, false); },
    pulse(t) { A.veil.opacity = 0.28 + 0.12 * Math.sin(t * 5); },
    dispose() { scene.remove(group); for (const G of [A, B]) for (const k of ['post', 'bar', 'veil', 'sky', 'fin']) G[k].dispose(); [box, beam, curtain, checker, glow].forEach((x) => x.dispose()); },
  };
}

export function createRun(ctx) {
  const { THREE, scene, drive, world } = ctx, wj = ctx.worldJson || (world && (world.worldJson || world.json)) || {};
  let src = ctx.routes || wj.route || wj.routes;
  src = Array.isArray(src) ? src : src ? [src] : [];
  let routes = src.map((r, i) => safe(() => makeRoute(r, i), null)).filter(Boolean);
  if (!routes.length && BUILTIN) {
    const b = wj.bounds, inside = (p) => !b || (p[0] > b[0] && p[0] < b[2] && p[2] > b[1] && p[2] < b[3]);
    const r = makeRoute(BUILTIN, 0);
    if (r && inside(r.pts[0]) && inside(r.pts[r.pts.length - 1])) routes = [r];
  }
  const rec = (R) => { const v = store.get(R.key); return v && v.t > 0 ? v : null; };
  for (const R of routes) Object.defineProperty(R, 'best', { get: () => (rec(R) || {}).t || null, enumerable: true });
  const find = (id) => (id && typeof id === 'object' ? routes.find((r) => r === id || r.id === id.id) : routes.find((r) => r.id === id)) || routes[0];

  const L = {}, emit = (e, d) => { for (const f of [...(L[e] || [])]) try { f(d); } catch (err) { console.error('[run]', err); } };
  const S = { phase: 'idle', R: null, t: 0, cd: 0, i: 0, s: 0, off: 0, offT: 0, splits: [], prev: null, gen: 0, px: 0, pz: 0, clock: 0, msg: 0, shown: '', sim: 0, gated: false };

  // ---------- DOM
  const D = document, el = (tag, cls, html, p) => { const e = D.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (p) p.appendChild(e); return e; };
  const style = el('style', '', '', D.head); style.textContent = CSS;
  const root = el('div', '', `<div class="top"><div class="nav">${ARROW}<span></span></div><div class="clk"><b></b><div><span></span><span></span></div></div><i></i></div><div class="split"></div><div class="count"></div><button class="back" type="button">Back to route</button><div class="fin"><div class="card"></div></div>`, ctx.parent || D.body);
  root.id = 'sfr'; root.hidden = true;
  const $ = (s) => root.querySelector(s);
  const top = $('.top'), nav = $('.nav'), arrow = $('.nav svg'), distEl = $('.nav span'), clk = $('.clk b'), [cpEl, bestEl] = root.querySelectorAll('.clk div span'), barEl = $('.top i'), split = $('.split'), count = $('.count'), back = $('.back'), fin = $('.fin'), card = $('.card');
  split.hidden = count.hidden = back.hidden = fin.hidden = true;
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup']) root.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const metric = ctx.units === 'kmh' || ctx.units === 'km/h';
  const fmtD = (m) => (metric ? (m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km') : m < 300 ? Math.round((m * 3.281) / 10) * 10 + ' ft' : (m / 1609.34).toFixed(1) + ' mi');
  const say = (t, cls, sec = 1.6) => { split.textContent = t; split.className = 'split ' + (cls || ''); split.hidden = false; S.msg = sec; };
  const big = (t, cls, sub) => {
    if (S.shown === t) return; S.shown = t; count.hidden = !t; if (!t) return;
    count.className = 'count ' + (cls || ''); count.textContent = t;
    if (sub) el('small', '', '', count).textContent = sub;
    if (cls !== 'wait') { void count.offsetWidth; count.classList.add('pop'); }
  };

  const gates = THREE && scene ? makeGates(THREE, scene) : null;
  const hud = () => ctx.hud || safe(() => window.__lite.hud, null);
  const offs = [];
  // Centre the timer between the HUD's left cluster and the touch buttons; dock it under those buttons when it doesn't fit.
  const rect = (sel) => { const e = D.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
  function fit() {
    if (root.hidden || top.hidden) return;
    const o = root.getBoundingClientRect(), W = o.width, H = o.height, gap = 12;
    root.classList.toggle('small', W < 760 || H < 350); root.classList.toggle('big', W >= 1100 && H >= 700);
    const z = root.classList.contains('big') ? 1.25 : 1;
    const left = rect('#sfh .mm'), bar = rect('#sft .bar') || rect('#lt .bar') || rect('#sfh .pb');
    const w = top.offsetWidth * z, h = top.offsetHeight * z;
    let l = left ? left.right - o.left : 0;
    const r = bar ? bar.left - o.left : W - 12;
    let x, y = 10, dock = false;
    if (r - l >= w + gap * 2) x = Math.max(l + gap, Math.min(r - gap - w, (W - w) / 2));
    else if (bar) { dock = true; x = bar.right - o.left - w; y = bar.bottom - o.top + 8; }
    else { x = (W - w) / 2; y = left ? left.bottom - o.top + 8 : 10; }
    const key = [x, y, w, h, dock].map((v) => Math.round(v)).join();
    if (key === S.fitKey) return; S.fitKey = key;
    root.classList.toggle('docked', dock);
    const set = (k, v) => root.style.setProperty(k, v + 'px');
    top.style.left = x + 'px'; top.style.top = y + 'px';
    split.style.left = dock ? '' : x + w / 2 + 'px'; split.style.top = y + h + 6 + 'px';
    if (dock) split.style.right = W - x - w + 'px'; else split.style.right = '';
    set('--cx', x + w / 2); set('--y3', y + h + 38); set('--rx', W - x - w); set('--y2', y + h + 6);
  }
  addEventListener('resize', fit); offs.push(() => removeEventListener('resize', fit));
  const vis = (name) => { root.hidden = S.phase === 'idle' || (name && name !== 'drive'); if (!root.hidden) fit(); };
  const h0 = hud(); if (h0 && h0.on) offs.push(h0.on('screen', vis));

  // ---------- holding the car
  const holding = () => S.phase === 'loading' || S.phase === 'countdown' || S.phase === 'finished';
  const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: 0 }, STOP = { throttle: 0, brake: 0.7, steer: 0, handbrake: 0 };
  let undo = null;
  const gate = ctx.gateInput !== false;
  if (drive && typeof drive.update === 'function') {
    const up = drive.update, rs = drive.reset;
    // Watches the car's clock; holds the car when asked to, and brakes it behind the finish card.
    const wUp = function (dt, input) {
      S.sim += dt > 0 ? Math.min(dt, 0.1) : 0; S.seen = true;
      if (S.phase === 'finished') return up.call(this, dt, drive.state.speed > 1 ? STOP : IDLE);
      return up.call(this, dt, gate && holding() ? IDLE : input);
    };
    // A reset asked for during the run returns to the route, facing the right way.
    const wRs = function (x, ...a) {
      if ((x === undefined || x === null) && S.phase === 'racing') { const p = safePose(); return rs.call(this, p.x, p.z, p.heading, yOf(p)); }
      if ((x === undefined || x === null) && holding()) return drive.state;
      return rs.call(this, x, ...a);
    };
    safe(() => { drive.update = wUp; S.gated = drive.update === wUp; if (gate && typeof rs === 'function') drive.reset = wRs; });
    undo = () => { if (drive.update === wUp) drive.update = up; if (drive.reset === wRs) drive.reset = rs; };
  }
  const yOf = (p) => (isFinite(p.y) ? p.y : undefined);
  function safePose() {
    const R = S.R, lo = S.i ? R.gates[S.i - 1].s : 0, hi = R.gates[S.i].s - 15;
    return R.pose(Math.max(lo, Math.min(hi, S.s - 5)));
  }
  async function place(p) {
    if (ctx.place) { await ctx.place(p.x, p.z, p.heading, yOf(p)); return; }
    if (world && world.load) await Promise.race([Promise.resolve(safe(() => world.load(p.x, p.z, 120))), new Promise((r) => setTimeout(r, 15000))]).catch(() => {});
    await drive.reset(p.x, p.z, p.heading, yOf(p));
    safe(() => drive.update(1 / 60, IDLE));
  }
  function snap(g) {
    if (g.fit || !world || !world.groundAt) return;
    const gr = safe(() => world.groundAt(g.x, g.z, isFinite(g.y) ? g.y + 1 : undefined), null);
    if (!gr) return;
    if (!isFinite(g.y) || Math.abs(gr.y - g.y) < 4) g.y = gr.y;
    g.fit = true;
  }
  function showGates() { if (!gates) return; const R = S.R; for (const g of [R.gates[S.i], R.gates[S.i + 1]]) if (g) snap(g); gates.show(R, S.i); }

  function clear() {
    S.phase = 'idle'; S.gen++; root.hidden = true; root.classList.remove('carded'); fin.hidden = split.hidden = back.hidden = true; big('');
    if (gates) gates.show(null);
    safe(() => hud().setRoute(null));
  }
  async function start(id) {
    const R = find(id); if (!R || !drive) return false;
    const gen = ++S.gen;
    Object.assign(S, { phase: 'loading', R, t: 0, cd: 3, i: 0, s: 0, off: 0, offT: 0, splits: [], prev: rec(R), msg: 0 });
    fin.hidden = split.hidden = back.hidden = true; top.hidden = true; root.hidden = false; root.classList.remove('carded');
    if (gates) gates.show(null);
    big('Getting to the start', 'wait');
    emit('start', { id: R.id });
    try { await place(R.pose(0)); } catch (e) { console.warn('[run]', e); if (gen === S.gen) api.stop(); return false; }
    if (gen !== S.gen) return false;
    S.phase = 'countdown'; top.hidden = false; S.sim = 0;
    S.px = drive.state.x; S.pz = drive.state.z;
    text(bestEl, S.prev ? 'BEST ' + fmtTime(S.prev.t) : 'PAR ' + fmtTime(R.par));
    showGates(); route(); draw(); fit();
    return true;
  }
  function route() { safe(() => hud().setRoute({ pts: S.R.pts, gate: S.R.gates[S.i] })); }

  function pass() {
    const R = S.R; S.splits.push(+S.t.toFixed(2));
    const was = S.prev && S.prev.s && S.prev.s.length === R.gates.length ? S.prev.s[S.i] : null;
    S.i++;
    if (S.i >= R.gates.length) return finish();
    if (was != null) { const d = S.t - was; say((d <= 0 ? '−' : '+') + Math.abs(d).toFixed(1) + ' s', d <= 0 ? 'up' : 'dn'); }
    else say(S.i === R.gates.length - 1 ? 'Final stretch' : `Checkpoint ${S.i}/${R.gates.length}`);
    emit('checkpoint', { i: S.i, n: R.gates.length, time: S.t });
    showGates(); route();
  }
  function finish() {
    const R = S.R, time = +S.t.toFixed(2), prevBest = S.prev ? S.prev.t : null, record = prevBest == null || time < prevBest;
    if (record) store.set(R.key, { t: time, s: S.splits, car: drive.state.car });
    const medal = time <= R.par ? 'gold' : time <= R.par * 1.15 ? 'silver' : time <= R.par * 1.35 ? 'bronze' : '';
    const res = { id: R.id, time, best: record ? time : prevBest, prevBest, record, medal, par: R.par };
    S.phase = 'finished'; S.result = res; S.finT = 1.2;
    if (gates) gates.show(null);
    safe(() => hud().setRoute(null));
    top.hidden = split.hidden = back.hidden = true; big('FINISH', 'go');
    card.innerHTML = '<div class="k"></div><div class="t"></div><div class="tags"></div><div class="facts"><div><span>Best</span><b></b></div><div><span>Gold</span><b></b></div></div>';
    card.querySelector('.k').textContent = R.name; card.querySelector('.t').textContent = fmtTime(time);
    const tags = card.querySelector('.tags');
    if (medal) el('span', 'medal ' + medal, medal, tags);
    if (record) el('span', 'rec', prevBest == null ? 'First finish' : 'New best −' + (prevBest - time).toFixed(1) + ' s', tags);
    else el('span', 'rec dn', '+' + (time - prevBest).toFixed(1) + ' s off best', tags).style.color = '#ff8a78';
    const f = card.querySelectorAll('.facts b'); f[0].textContent = fmtTime(res.best); f[1].textContent = fmtTime(R.par);
    const b = (cls, t, id, fn) => { const x = el('button', cls, t, card); x.type = 'button'; x.dataset.run = id; x.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); };
    b('p', 'Race again', 'again', () => start(R.id));
    b('', 'Keep driving', 'done', () => api.stop());
    emit('finish', res);
  }

  function draw() {
    const R = S.R, c = drive.state, g = R.gates[S.i];
    text(clk, fmtTime(S.t)); text(cpEl, `${Math.min(S.i + 1, R.gates.length)}/${R.gates.length}`);
    barEl.style.transform = `scaleX(${(S.s / R.length).toFixed(3)})`;
    const off = S.off > 45;
    const look = off ? R.at(S.s + 20) : R.at(Math.min(g.s, S.s + 35 + Math.min(60, Math.abs(c.speed || 0) * 1.5)));
    const rel = wrap(headingOf(look.x - c.x, look.z - c.z) - (c.heading || 0));
    arrow.style.transform = `rotate(${Math.round(rel)}deg)`;
    nav.classList.toggle('off', off || Math.abs(rel) > 120);
    text(distEl, fmtD(off ? S.off : Math.max(0, g.s - S.s)));
    back.hidden = !(S.phase === 'racing' && S.offT > 2.5);
    if (!back.hidden && root.classList.contains('docked')) split.hidden = true;
    if (!(S.fitT > S.clock)) { S.fitT = S.clock + 0.5; fit(); }
  }

  function update(dt) {
    // Follow the car's own clock, so stalls and loading pauses don't count.
    if (S.gated && S.seen && ctx.simClock !== false) { dt = S.sim; S.sim = 0; }
    if (S.phase === 'idle' || S.phase === 'loading' || !(dt > 0)) return;
    S.clock += dt;
    if (gates) gates.pulse(S.clock);
    if (S.msg > 0 && (S.msg -= dt) <= 0) { split.hidden = true; if (S.phase === 'racing') big(''); }
    if (S.phase === 'finished') { if (S.finT > 0 && (S.finT -= dt) <= 0) { big(''); fin.hidden = false; root.classList.add('carded'); } return; }
    if (S.phase === 'countdown') {
      S.cd -= dt;
      if (S.cd > 0) { big(String(Math.ceil(S.cd)), '', S.R.name); draw(); return; }
      S.phase = 'racing'; big('GO', 'go'); S.msg = 1; emit('go', { id: S.R.id });
      S.px = drive.state.x; S.pz = drive.state.z; return;
    }
    const R = S.R, c = drive.state;
    S.t += dt;
    const lo = S.i ? R.gates[S.i - 1].s : 0, g = R.gates[S.i];
    let q = R.project(c.x, c.z, c.y, Math.max(0, S.s - 150), Math.min(R.length, Math.max(S.s, lo) + 400));
    if (q.d > 60) { const w = R.project(c.x, c.z, c.y, lo, g.s + 100); if (w.d < q.d) q = w; }
    S.off = q.d; if (q.d < 60) S.s = q.s;
    S.offT = q.d > 45 ? S.offT + dt : 0;
    if (!g.fit && g.s - S.s < 250) { snap(g); if (g.fit) showGates(); }
    // Crossing the gate line, with some slack to the sides for wide roads and parallel lanes.
    const a = g.heading * D2R, fx = Math.sin(a), fz = -Math.cos(a), reach = Math.max(28, g.w / 2 + 16);
    const along = (c.x - g.x) * fx + (c.z - g.z) * fz, side = Math.abs((c.x - g.x) * -fz + (c.z - g.z) * fx);
    const before = (S.px - g.x) * fx + (S.pz - g.z) * fz, level = !isFinite(g.y) || !isFinite(c.y) || Math.abs(c.y - g.y) < 10;
    const jump = Math.hypot(c.x - S.px, c.z - S.pz) > 60;
    S.px = c.x; S.pz = c.z;
    if (level && !jump && side < reach && along >= -2 && (before < 4 || along < 12)) { S.s = Math.max(S.s, g.s); pass(); }
    else if (!jump && q.d < 25 && q.s > g.s + 25) pass();
    if (S.phase === 'racing') draw();
  }
  back.addEventListener('click', (e) => { e.stopPropagation(); api.recover(); });

  const api = {
    routes,
    get active() { return S.phase !== 'idle'; },
    get phase() { return S.phase; },
    get hold() { return holding(); },
    get state() { return { route: S.R && S.phase !== 'idle' ? S.R.id : null, time: S.t, gate: S.i, gates: S.R ? S.R.gates.length : 0, progress: S.R ? S.s / S.R.length : 0, offRoute: S.off > 45, result: S.phase === 'finished' ? S.result : null }; },
    start, update,
    restart: () => start(S.R && S.R.id),
    stop() { if (S.phase === 'idle') return; const id = S.R && S.R.id; clear(); emit('stop', { id }); },
    async recover() {
      if (S.phase === 'finished') return drive.reset();
      if (S.phase !== 'racing' || S.moving) return;
      const p = safePose(); S.moving = true; S.off = S.offT = 0; back.hidden = true;
      try { if (ctx.place) await ctx.place(p.x, p.z, p.heading, yOf(p)); else await drive.reset(p.x, p.z, p.heading, yOf(p)); } finally { S.moving = false; }
      S.px = drive.state.x; S.pz = drive.state.z; S.off = S.offT = 0;
    },
    best: (id) => { const R = find(id); return R ? R.best : null; },
    on(e, f) { (L[e] ||= new Set()).add(f); return () => L[e].delete(f); },
    dispose() { api.stop(); if (undo) undo(); offs.forEach((f) => safe(f)); if (gates) gates.dispose(); root.remove(); style.remove(); },
  };
  return api;
}
export default createRun;
