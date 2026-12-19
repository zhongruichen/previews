// Master deterministic 76-second fleet choreography, formation layout, weapon timelines,
// asteroid drift/fracture kinematics, boat flight splines, and shield/propulsion waves.
// ZERO accumulated state: every value is a pure function of global t in [0, DURATION).

import {
  TAU, clamp, lerp, smoothstep, smootherstep, easeInOutCubic, easeOutCubic,
  createRng, evalSpline, evalTimedScalar, v3add, v3sub, v3scale, v3norm, v3lerp,
} from './math.js';

export const DURATION = 76.0;

// Integer-second export runs so both 3 fps and 60 fps have exact integer frame counts!
export const EXPORT_RUNS = [
  { id: 'opening',        start:  0, end: 11 }, // 11s -> 33 @3fps, 660 @60fps
  { id: 'flagship_sweep', start: 11, end: 21 }, // 10s -> 30, 600
  { id: 'hangar',         start: 21, end: 28 }, //  7s -> 21, 420
  { id: 'bridge',         start: 28, end: 35 }, //  7s -> 21, 420
  { id: 'reactor',        start: 35, end: 43 }, //  8s -> 24, 480
  { id: 'corridor',       start: 43, end: 49 }, //  6s -> 18, 360
  { id: 'battle',         start: 49, end: 64 }, // 15s -> 45, 900
  { id: 'shields_exit',   start: 64, end: 76 }, // 12s -> 36, 720
];

// Sun key light (upper-left-forward-starboard illuminating terraced armor clearly!)
export const SUN_DIR = v3norm([-0.64, 0.44, 0.63]);

// ---- FLEET COMPOSITION: 1 Flagship + 16 Close Escorts + 18 Forward Escorts = 35 Warships ----
export function createFleetLayout() {
  const rng = createRng(202604);

  // Close Escorts ("铁幕", 168v): compact flanking/rear/vertical layered guard screen
  const closePos = [
    // Close inner ring framing flagship flanks & edge foreground passes
    [-295,  -26,  110], [ 315,   38,   80],
    [-380,   84, -180], [ 370,  -64, -160],
    [-265, -132, -290], [ 280,  148, -240],
    [-510,  -45, -360], [ 520,   68, -420],
    // Aft multi-tiered escort columns extending deep into distance
    [-310,   42, -620], [ 330,  -38, -660],
    [-580,  155, -720], [ 590, -142, -760],
    [-210, -175, -840], [ 235,  178, -890],
    [-460,   -8, -980], [ 470,   24, -1040],
  ];
  const closeEscorts = closePos.map((p, i) => ({
    id: i,
    kind: 'close',
    basePos: p,
    spreadOffset: [
      Math.sign(p[0]) * (48 + rng() * 35),
      (p[1] >= 0 ? 1 : -1) * (18 + rng() * 20),
      -15 + rng() * 30,
    ],
    phase: rng() * TAU,
    bobAmp: [4 + rng() * 5, 3 + rng() * 4, 5 + rng() * 6],
    shieldDelay: Math.hypot(p[0], p[1], p[2]) * 0.0014 + rng() * 0.25,
    seed: 100 + i * 17,
  }));

  // Forward Escorts ("长戟", 204v): wide forward/outer vanguard chevron (clear firing lane x in [-220..220]!)
  const forwardPos = [
    // Near outer vanguard wings (clearly readable beside flagship!)
    [-395,   28,  410], [ 385,  -22,  390],
    [-520,  112,  520], [ 535,   96,  540],
    [-465, -118,  560], [ 475, -104,  580],
    // Mid forward sweeping arms
    [-690,  -18,  680], [ 710,   44,  700],
    [-350,  168,  720], [ 360, -158,  740],
    [-830,  128,  820], [ 840, -118,  860],
    // Far sweeping perimeter & flanking picket layer
    [-610, -172,  890], [ 625,  176,  910],
    [-960,  -46,  980], [ 975,   52, 1020],
    [-780,   64, -220], [ 790,  -78, -280],
  ];
  const forwardEscorts = forwardPos.map((p, i) => ({
    id: i,
    kind: 'forward',
    basePos: p,
    spreadOffset: [
      Math.sign(p[0]) * (65 + rng() * 45),
      (p[1] >= 0 ? 1 : -1) * (20 + rng() * 25),
      -30 + rng() * 40,
    ],
    phase: rng() * TAU,
    bobAmp: [5 + rng() * 6, 4 + rng() * 5, 7 + rng() * 8],
    shieldDelay: 0.35 + Math.hypot(p[0], p[1], p[2]) * 0.00145 + rng() * 0.25,
    seed: 500 + i * 23,
  }));

  // 10 Active Flying Dart Boats (26v): cyclic splines emerging from hangar, orbiting hull armor/turrets/nozzles, returning via rear gate!
  const hangarOutSpline = [
    [-99, -12, -140], [-99, -10,   20], [-99,  -8,  155], [-108, -6, 260],
    [-162, 18,  410], [-148, 62,  320], [-192, 58,  120], [-228, 12, -140],
    [-196, -34, -440], [-152, -26, -590], [-118, -14, -390], [-99, -12, -240],
  ];
  const bowScoutSpline = [
    [-112, -12,  -40], [-102,  -8,  175], [-138,  16,  330], [-106,  38,  530],
    [ -18,  56,  625], [  98,  34,  540], [ 162,  14,  340], [ 210, -28,   80],
    [ 195, -52, -220], [  72, -88, -320], [-125, -62, -290], [-112, -18, -210],
  ];
  const bellyRunSpline = [
    [-178, -68,  260], [-148, -74,   40], [-110, -82, -180], [-142, -52, -460],
    [ -60, -28, -620], [  86, -42, -580], [ 188,  -8, -360], [ 232,  54,  -60],
    [ 180,  86,  240], [  12,  92,  350], [-164,  52,  380], [-212, -18,  340],
  ];
  const returnLaneSpline = [
    [-218,  32,  210], [-198,  12,  -10], [-168,  -4, -220], [-132,  -8, -310],
    [ -99, -10, -200], [ -99, -12,  -20], [ -99, -10,  160], [-124,  28,  280],
    [-168,  72,  190], [-235,  64,   20], [-260,  38,  110],
  ];

  const boatDefs = [
    { spline: hangarOutSpline,  offset: 0.00, laps: 3 },
    { spline: hangarOutSpline,  offset: 0.34, laps: 3 },
    { spline: hangarOutSpline,  offset: 0.67, laps: 3 },
    { spline: bowScoutSpline,   offset: 0.12, laps: 2 },
    { spline: bowScoutSpline,   offset: 0.52, laps: 2 },
    { spline: bowScoutSpline,   offset: 0.82, laps: 2 },
    { spline: bellyRunSpline,   offset: 0.05, laps: 3 },
    { spline: bellyRunSpline,   offset: 0.45, laps: 3 },
    { spline: returnLaneSpline, offset: 0.18, laps: 3 },
    { spline: returnLaneSpline, offset: 0.62, laps: 3 },
  ];

  // Ambient flanking asteroids relative to cluster center
  const ambRocks = [
    { pos: [-490,  120,  210], scale: 1.0, kind: 0, spin: [0.04, 0.07, 0.02] },
    { pos: [ 510,  135,  320], scale: 1.15, kind: 1, spin: [-0.03, 0.05, 0.04] },
    { pos: [-370, -145,  340], scale: 0.9, kind: 2, spin: [0.05, -0.04, 0.03] },
    { pos: [ 415, -165,  460], scale: 0.85, kind: 0, spin: [-0.06, -0.02, 0.05] },
    { pos: [-165,  195,  520], scale: 1.25, kind: 1, spin: [0.02, 0.06, -0.03] },
    { pos: [ 195, -185,  580], scale: 0.78, kind: 2, spin: [0.06, 0.03, 0.04] },
    { pos: [-610,  -42,  480], scale: 1.05, kind: 1, spin: [-0.04, 0.04, 0.02] },
    { pos: [ 625,   45,  560], scale: 1.1, kind: 0, spin: [0.03, -0.05, 0.03] },
    // 4 CIWS-targeted smaller rocks near flanks!
    { pos: [-265,  -78, -220], scale: 0.56, kind: 2, spin: [0.09, 0.05, -0.04], ciwsTarget: true },
    { pos: [ 275,   82, -210], scale: 0.52, kind: 2, spin: [-0.07, 0.08, 0.05], ciwsTarget: true },
    { pos: [-345,   48, -110], scale: 0.48, kind: 2, spin: [0.06, -0.09, 0.04], ciwsTarget: true },
    { pos: [ 340,  -64, -140], scale: 0.54, kind: 2, spin: [-0.08, -0.04, 0.07], ciwsTarget: true },
    // Far depth scatter
    { pos: [-190,  -95,  820], scale: 1.35, kind: 0, spin: [0.02, 0.03, -0.01] },
    { pos: [ 310,  210,  900], scale: 1.2, kind: 1, spin: [-0.02, 0.02, 0.03] },
    { pos: [-510,  220,  940], scale: 0.95, kind: 2, spin: [0.03, -0.02, 0.02] },
    { pos: [  65,  140, 1060], scale: 1.4, kind: 1, spin: [0.01, 0.03, 0.02] },
  ];

  // Pre-build deterministic flying small debris templates for explosions around Heroes A, B, C, and CIWS targets
  const debrisPool = [];
  const makeDebrisBurst = (origin, impactT, count, minSpd, maxSpd, seedBase, sizeRange) => {
    const r = createRng(seedBase);
    for (let i = 0; i < count; i++) {
      const th = r() * TAU;
      const ph = Math.acos(2 * r() - 1);
      const dir = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
      debrisPool.push({
        originOffset: [origin[0] + dir[0] * (12 + r() * 34), origin[1] + dir[1] * (10 + r() * 28), origin[2] + dir[2] * (12 + r() * 30)],
        dir,
        speed: lerp(minSpd, maxSpd, r()),
        impactT: impactT + r() * 0.45,
        spinAxis: [r() - 0.5, r() - 0.5, r() - 0.5],
        spinRate: 0.6 + r() * 2.8,
        scale: lerp(sizeRange[0], sizeRange[1], r()),
        variant: i % 3,
      });
    }
  };
  // Hero A (Beam split debris)
  makeDebrisBurst([-10, 16, 0], 54.7, 52, 16, 62, 9101, [0.85, 1.35]);
  // Hero B (Pulse chipped debris)
  makeDebrisBurst([-265, 54, -140], 53.6, 42, 14, 52, 9202, [0.75, 1.25]);
  // Hero C (Missile delayed rupture debris!)
  makeDebrisBurst([245, -24, 60], 61.15, 68, 22, 82, 9303, [0.9, 1.45]);
  // CIWS spark chips on small flanking rocks
  makeDebrisBurst([-265, -78, -220], 55.8, 16, 12, 34, 9404, [0.45, 0.8]);
  makeDebrisBurst([ 275,  82, -210], 56.4, 16, 12, 34, 9505, [0.45, 0.8]);
  makeDebrisBurst([-345,  48, -110], 57.2, 14, 12, 30, 9606, [0.45, 0.8]);
  makeDebrisBurst([ 340, -64, -140], 57.8, 14, 12, 30, 9707, [0.45, 0.8]);

  return {
    closeEscorts,
    forwardEscorts,
    boatDefs,
    ambRocks,
    debrisPool,
    // Relative anchor positions of the 3 hero target asteroids inside the cluster!
    heroes: {
      A: { pos: [ -10,  16,    0], impactBeamStart: 53.6, splitT: 54.85, scorchEnd: 69.0 },
      B: { pos: [-265,  54, -140], impactStart: 53.3, splitT: 54.1, scorchEnd: 67.0 },
      C: { pos: [ 245, -24,   60], impactStart: 59.2, splitT: 61.1, scorchEnd: 71.0 },
    },
  };
}

// ---- GLOBAL TIMELINE ENVELOPES (smooth, periodic at t=0 == t=76!) ----

// Fleet forward drift speed (for star-dust streaks, nebula motion, and asteroid belt scroll)
export function getFleetSpeed(t) {
  // Smooth continuous acceleration curve matching t=76 -> t=0 seamlessly!
  const endAccel = smoothstep(69.2, 74.2, t) * 1.45;
  const startSettle = (1 - smoothstep(0.0, 5.2, t)) * 1.45;
  const battleSlow = smoothstep(48.0, 52.0, t) * (1 - smoothstep(63.0, 68.0, t)) * 0.35;
  // Slightly faster in final 70..76s and opening 0..4s; calm steady 1.0 cruise in middle
  const boost = Math.max(endAccel, startSettle);
  return 1.0 + boost - battleSlow;
}

// Integrated relative cluster Z coordinate (ClusterCurrent goes +2150 -> +1180 battle -> -1550 behind camera at t=76!)
const CLUSTER_Z_KEYS = [
  { t:  0, v:  2150 },
  { t: 15, v:  1840 },
  { t: 30, v:  1560 },
  { t: 48, v:  1240 },
  { t: 54, v:  1170 },
  { t: 61, v:  1095 },
  { t: 65, v:  1020 },
  { t: 70, v:   380 },
  { t: 73, v:  -480 },
  { t: 76, v: -1550 },
];
export function getClusterZ(t) {
  return evalTimedScalar(CLUSTER_Z_KEYS, t);
}
// Next intact cluster scrolling cleanly from +3700 -> +2150 (exact match to ClusterCurrent at t=0!)
export function getNextClusterZ(t) {
  return getClusterZ(t) + 3700;
}

// Global engine plume boost (1.0 normal, up to 2.55 full acceleration; EXACT match t=76 === t=0 = 1.55!)
export function getEngineBoost(t) {
  if (t < 4.8) return lerp(1.62, 1.0, smootherstep(0.0, 4.8, t));
  if (t < 67.2) return 1.0;
  if (t < 73.2) return lerp(1.0, 2.55, smootherstep(67.2, 72.4, t));
  return lerp(2.55, 1.62, smootherstep(73.2, 76.0, t));
}

// Escort formation lateral spread (widens before battle, tightens back for acceleration cruise!)
export function getFormationSpread(t) {
  const open = smoothstep(48.5, 53.0, t);
  const close = smoothstep(64.5, 71.5, t);
  return open * (1.0 - close);
}

// Shield state for any ship (delay 0 for Flagship, increasing outward for escorts!)
// Returns { alpha, wavePos } where wavePos sweeps 1.15 (bow) -> -0.15 (stern) in [0..1]
export function getShieldState(t, delay = 0) {
  // Opening whisper-thin lingering shimmer (dissolves cleanly from 0.10 at t=0 down to 0 by t=3.8!)
  if (t < 4.0) {
    const a = 0.10 * (1 - smootherstep(0.0, 3.8, t));
    return { alpha: a, wavePos: -0.25 };
  }
  const tOn = 64.2 + delay;
  if (t < tOn) return { alpha: 0, wavePos: 1.25 };
  const local = t - tOn;
  const wavePos = lerp(1.18, -0.22, clamp(local / 1.55, 0, 1));
  const rise = smoothstep(0.0, 0.45, local);
  // Hold crisp crystalline cyan shield through acceleration, then taper cleanly to EXACT 0.10 at t=76.0!
  const endTaper = lerp(0.68, 0.10, smootherstep(72.4, 76.0, t));
  const alpha = rise * endTaper;
  return { alpha, wavePos };
}

// Spinal Beam Main Cannon state (charge -> fire -> cut-off -> cool)
export function getBeamState(t) {
  // Charge sweep: 50.6 -> 53.45
  const charge = clamp((t - 50.6) / 2.75, 0, 1) * (1 - smoothstep(58.0, 59.5, t));
  const muzzleCharge = smoothstep(51.8, 53.4, t) * (1 - smoothstep(53.45, 53.65, t));
  // Active sustained beam: 53.45 -> 57.95 (cuts from muzzle outward!)
  const head = smoothstep(53.45, 53.65, t);
  const tail = smoothstep(57.75, 58.15, t);
  const active = clamp(head - tail, 0, 1);
  const pulse = 1.0 + 0.14 * Math.sin(t * 28.0) + 0.08 * Math.sin(t * 17.0);
  // Impact flare lingers slightly past cut
  const impactGlow = smoothstep(53.62, 53.95, t) * (1 - smoothstep(58.1, 59.6, t));
  return { charge, muzzleCharge, head, tail, active, pulse, impactGlow };
}

// Deterministic ship world transform (fleet-relative coords)
export function evalShipPose(ship, t) {
  const spread = getFormationSpread(t);
  const accelShift = smoothstep(69.5, 74.5, t) * (ship.kind === 'forward' ? 38 : 22);
  // Subtle organic fleet station-keeping sway (periodic over 76s using integer harmonics!)
  const ph = ship.phase;
  const w1 = TAU / DURATION;
  const bx = ship.basePos[0] + ship.spreadOffset[0] * spread + Math.sin(t * w1 * 2 + ph) * ship.bobAmp[0];
  const by = ship.basePos[1] + ship.spreadOffset[1] * spread + Math.cos(t * w1 * 3 + ph * 1.3) * ship.bobAmp[1];
  const bz = ship.basePos[2] + ship.spreadOffset[2] * spread + Math.sin(t * w1 * 2 + ph * 0.7) * ship.bobAmp[2] + accelShift * (ship.id % 3 === 0 ? 1.15 : 0.75);
  const yaw = Math.sin(t * w1 * 2 + ph) * 0.018 + (spread * Math.sign(ship.basePos[0]) * 0.06);
  const pitch = Math.cos(t * w1 * 3 + ph) * 0.012;
  const roll = Math.sin(t * w1 * 2 + ph + 1.0) * 0.025 + spread * Math.sign(ship.basePos[0]) * -0.05;
  return { pos: [bx, by, bz], yaw, pitch, roll };
}

// Deterministic boat world transform & tangent forward vector (exact periodic loop!)
export function evalBoatPose(boatDef, t) {
  const u = ((t / DURATION) * boatDef.laps + boatDef.offset) % 1;
  const eps = 0.004;
  const pos = evalSpline(boatDef.spline, u, true);
  const next = evalSpline(boatDef.spline, (u + eps) % 1, true);
  const prev = evalSpline(boatDef.spline, (u - eps + 1) % 1, true);
  const fwd = v3norm(v3sub(next, prev));
  // Bank into turns using curvature approximation
  const dirA = v3norm(v3sub(pos, prev));
  const dirB = v3norm(v3sub(next, pos));
  const turnX = dirB[0] - dirA[0];
  return { pos, fwd, bank: clamp(-turnX * 5.0, -0.55, 0.55) };
}

// Deterministic Pulse Volley shots (14 Flagship turrets staggered half-beat firing grouped bursts at Hero B!)
export function buildPulseVolleyEvents(pulsePads) {
  const events = [];
  const startT = 52.8;
  const shotsPerTurret = 6;
  const flightTime = 0.78;
  for (let i = 0; i < pulsePads.length; i++) {
    const pad = pulsePads[i];
    // Starboard & dorsal turrets dominate the clean sightline toward Hero B
    const stagger = (i % 2) * 0.14 + Math.floor(i / 2) * 0.09;
    for (let k = 0; k < shotsPerTurret; k++) {
      const fireT = startT + stagger + k * 0.92;
      const seed = (i * 31 + k * 17) % 11;
      // Aim across notched rim of Hero Asteroid B (relative to cluster)
      const targetOff = [
        -265 + ((seed - 5) * 9.5),
          54 + (((i * 7 + k * 13) % 9) - 4) * 9.0,
        -140 + (((i * 5 + k * 3) % 7) - 3) * 8.0,
      ];
      events.push({
        turretIdx: i,
        muzzleLocal: [pad.x, pad.y + 8, pad.z],
        targetClusterOff: targetOff,
        fireT,
        flightTime,
      });
    }
  }
  return events;
}

// Deterministic Missile Salvo Events (48 voxel missiles from forward escorts arcing smoothly to Hero C!)
export function buildMissileSalvoEvents(forwardEscorts, missileBays) {
  const events = [];
  // Select 8 well-positioned forward escorts on port/center-forward arc so trails read dramatically!
  const shooters = [1, 3, 5, 7, 9, 0, 2, 4];
  const rng = createRng(77421);
  let idx = 0;
  for (let s = 0; s < shooters.length; s++) {
    const ship = forwardEscorts[shooters[s]];
    // Launch 6 missiles staggered per selected ship = 48 missiles!
    for (let m = 0; m < 6; m++) {
      const bay = missileBays[(m * 2 + (s % 2)) % missileBays.length];
      const launchT = 55.6 + s * 0.24 + m * 0.28 + rng() * 0.08;
      const flightT = 2.6 + rng() * 0.55;
      const arcH = (m % 2 === 0 ? 1 : -1) * (65 + rng() * 95);
      const arcX = Math.sign(ship.basePos[0]) * (40 + rng() * 85);
      const hitOff = [
        245 + (rng() - 0.5) * 76,
        -24 + (rng() - 0.5) * 62,
         60 + (rng() - 0.5) * 64,
      ];
      events.push({
        id: idx++,
        shipIdx: shooters[s],
        bayOffset: bay.pos,
        launchT,
        flightT,
        arcOffset: [arcX, arcH, (rng() - 0.5) * 40],
        targetClusterOff: hitOff,
      });
    }
  }
  return events;
}

// Evaluate exact analytical missile curved trajectory at time t (returns pos & fwd!)
export function evalMissilePoint(ev, shipPos, clusterZ, t) {
  const age = t - ev.launchT;
  const start = v3add(shipPos, ev.bayOffset);
  const target = [ev.targetClusterOff[0], ev.targetClusterOff[1], clusterZ + ev.targetClusterOff[2]];
  // Phase 1 (0..0.32s): slow vertical ejection clearing wing launch bay!
  if (age <= 0.32) {
    const p = age / 0.32;
    const pos = [start[0], start[1] + 2 + p * 18, start[2] + p * 10];
    return { pos, fwd: [0, 0.85, 0.52], burning: age > 0.14 };
  }
  // Phase 2: Accelerating Bezier/arc boost straight to target rock!
  const u = clamp((age - 0.32) / (ev.flightT - 0.32), 0, 1);
  const ue = u * u * (0.45 + 0.55 * u); // accelerating rocket curve!
  const ejectEnd = [start[0], start[1] + 20, start[2] + 10];
  const mid = [
    lerp(ejectEnd[0], target[0], 0.42) + ev.arcOffset[0],
    lerp(ejectEnd[1], target[1], 0.42) + ev.arcOffset[1],
    lerp(ejectEnd[2], target[2], 0.42) + ev.arcOffset[2],
  ];
  const p0 = v3lerp(ejectEnd, mid, ue);
  const p1 = v3lerp(mid, target, ue);
  const pos = v3lerp(p0, p1, ue);
  // Derivative tangent
  const du = 0.015;
  const u2 = clamp(u + du, 0, 1);
  const ue2 = u2 * u2 * (0.45 + 0.55 * u2);
  const pNext = v3lerp(v3lerp(ejectEnd, mid, ue2), v3lerp(mid, target, ue2), ue2);
  const fwd = v3norm(v3sub(pNext, pos));
  return { pos, fwd, burning: true };
}
