// Adaptive quality. Steps down a ladder within a second or two when frames run slow, and remembers where it settled.

// res: share of the top pixel ratio. shadow: look's level (2 full, 1 car and movers, 0 off). reach: share of view distance.
export const LADDER = [
  { res: 1.0, shadow: 2, reach: 1 },
  { res: 0.85, shadow: 2, reach: 0.9 },
  { res: 0.75, shadow: 2, reach: 0.75 },
  { res: 0.7, shadow: 1, reach: 0.65 },
  { res: 0.62, shadow: 0, reach: 0.55 },
  { res: 0.52, shadow: 0, reach: 0.45 },
];
const KEY = 'sflite.perf';
const WEEK = 3 * 864e5;

export function recall() {
  try { const r = JSON.parse(localStorage.getItem(KEY)); if (r && Date.now() - r.t < WEEK) return r; } catch (e) { /* none */ }
  return null;
}
function remember(r) { try { localStorage.setItem(KEY, JSON.stringify({ ...r, t: Date.now() })); } catch (e) { /* private mode */ } }

/** Picks the starting tier. */
export function pickTier({ forced, lost, ua, mem, cores, gpu = '', saved }) {
  if (forced) return forced;
  if (lost || (mem && mem <= 3)) return 'low';
  if (saved && saved.tier === 'low') return 'low';
  if (mem && mem <= 4) return saved && saved.tier === 'mid' ? 'mid' : 'low';
  if (/Android/.test(ua)) {
    if (cores && cores <= 4) return 'low';
    const ad = /Adreno\D*(\d)(\d\d)/i.exec(gpu);
    if (ad && (+ad[1] < 6 || (+ad[1] === 6 && +ad[2] < 40))) return 'low';
    if (/Mali-(G3\d|G5[127]|T\d)|PowerVR|IMG/i.test(gpu)) return 'low';
  }
  // Home-button iPhones (8, SE) are the weakest still around.
  if (/iPhone/.test(ua) && typeof screen !== 'undefined' && Math.max(screen.width, screen.height) <= 736) return 'low';
  if (/iPhone|iPad|Android|Mobi/.test(ua) || (typeof navigator !== 'undefined' && /Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'mid';
  return 'high';
}

/** True when frame times sit on a steady 30 Hz, as iOS Low Power Mode and some Android savers impose. */
export function looksCapped(dts) {
  if (dts.length < 12) return false;
  let on = 0, fast = 0;
  for (const d of dts) { if (d > 0.0305 && d < 0.0365) on++; else if (d < 0.026) fast++; }
  return fast === 0 && on / dts.length >= 0.85;
}

export function createGovernor({ tier, start = 0, apply, capped = false, persist = true }) {
  const top = LADDER.length - 1;
  const G = { level: Math.max(0, Math.min(top, start)), capped, fps: 0, changes: 0, probing: false };
  let win = [], acc = 0, hold = 1.0, good = 0, bad = 0, wait = 6, sinceUp = 99, floor = 0, played = 0, fastSeen = 0, capRun = 0, probed = capped, probe = [];

  const set = (l) => {
    l = Math.max(floor, Math.min(top, l));
    if (l === G.level) return false;
    G.level = l; G.changes++; hold = 0.5; good = bad = 0; win = []; acc = 0;
    apply(LADDER[l], l);
    return true;
  };
  const save = () => {
    if (!persist) return;
    // A phone that needed the bottom rungs starts on the low tier next time; one with headroom there goes back up.
    if (tier !== 'low' && G.level >= 4) remember({ tier: tier === 'high' ? 'mid' : 'low', level: 1 });
    else if (tier === 'low' && G.level === 0 && played > 20) remember({ tier: 'mid', level: 2 });
    else remember({ tier, level: G.level });
  };
  G.step = () => LADDER[G.level];
  G.set = set;
  G.save = save;
  /** Ignore the next moments, after a load or a resume. */
  G.settle = (s = 0.8) => { hold = Math.max(hold, s); win = []; acc = 0; };

  G.sample = (dt) => {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.5);
    played += dt; sinceUp += dt;
    if (G.probing) {
      // The caller skips drawing while probing. Frames that stay at 30 Hz with no GPU work mean the display is capped.
      probe.push(dt);
      if (probe.length >= 10) {
        G.probing = false; probed = true;
        const p = probe.slice(3).sort((a, b) => a - b), med = p[p.length >> 1];
        G.capped = med > 0.03 && med < 0.037;
        G.settle(0.3);
      }
      return;
    }
    if (dt < 0.024 && ++fastSeen > 20) { G.capped = false; probed = true; }
    if (hold > 0) { hold -= dt; return; }
    win.push(dt); acc += dt;
    if (acc < 1 && !(acc > 0.6 && win.length < 12)) return;
    // Drop the single worst frame so one streaming hitch doesn't count.
    const s = win.slice().sort((a, b) => a - b);
    const body = s.length > 8 ? s.slice(0, -1) : s;
    const fps = body.length / body.reduce((a, b) => a + b, 0);
    const span = acc, steady = looksCapped(win);
    win = []; acc = 0; G.fps = fps;

    if (!probed && !G.capped) {
      capRun = steady ? capRun + 1 : 0;
      if (capRun >= 2) { G.probing = true; probe = []; return; }
      if (capRun === 1) return;
    }

    const slowAt = G.capped ? 25 : 34, badAt = G.capped ? 20 : 26, awfulAt = G.capped ? 14 : 18, fastAt = G.capped ? 29 : 52;
    if (fps < slowAt) {
      good = 0; bad += span;
      if (fps < badAt || bad >= 2.5) {
        if (sinceUp < 5) { floor = Math.min(top, G.level + 1); wait = Math.min(60, wait * 2); }
        let n = fps < awfulAt ? 3 : fps < badAt ? 2 : 1;
        if (set(G.level + n) || G.level === top) save();
      }
    } else if (fps >= fastAt) {
      bad = 0; good += span;
      if (good >= wait && G.level > floor) { sinceUp = 0; if (set(G.level - 1)) save(); }
      else if (good > 20) { good = -1e9; save(); }
    } else { bad = Math.max(0, bad - span * 0.5); good = 0; }
  };
  return G;
}
