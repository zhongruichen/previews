// Master layout constants, color palette, deterministic RNG & terrain queries
export const BASE_SIZE = 24;
export const BASE_HALF = BASE_SIZE / 2; // 12
export const Y_BOTTOM = -3.8;
export const Y_GROUND = 0.0;
export const Y_ATELIER = 1.65; // ~half story above courtyard
export const Y_SHRINE = 3.45;  // ~one full story above courtyard

// Atelier (straddling left col, back & mid rows; total incl. engawa ~ 7.8 x 7.9)
export const ATELIER = {
  xMin: -10.4,
  xMax: -4.0,
  zMin: -7.4,
  zMax: -1.0,
  cx: -7.2,
  cz: -4.2,
  width: 6.4,
  depth: 6.4,
  floorY: Y_ATELIER,
  eaveY: Y_ATELIER + 3.05,  // 4.70
  ridgeY: Y_ATELIER + 4.95, // 6.60
  engawaFrontZ: 0.55,
  engawaRightX: -2.6,
  stepX: -6.75,
  stepWidth: 1.9,
  orreryX: -6.85,
  orreryZ: -4.05,
  skylightX: -6.85,
  skylightZ: -5.25,
};

// Shrine high terrace (back-center & back-right)
export const TERRACE = {
  xBaseMin: -1.55,
  xTopMin: -0.95,
  zBaseMax: -3.75,
  zTopMax: -4.35,
  y: Y_SHRINE,
  sandoX: 7.6,
  stairsZStart: 3.1,
  stairsZEnd: -4.05,
  stairsWidth: 2.55,
  toriiZ: 9.35,
  hallZ: -8.65,
  chozuyaX: 2.95,
  chozuyaZ: -5.25,
  ginkgoX: -0.15,
  ginkgoZ: -5.15,
  inariX: 10.65,
  inariZ: -10.55,
};

// Giant fruit-tart dessert pond (sliced cleanly at front edge Z = +12)
export const POND = {
  cx: 0.0,
  cz: 9.55,
  outerR: 4.0,   // diameter 8.0 = BASE_SIZE / 3
  innerR: 3.44,
  waterY: -0.04,
  bottomY: -1.52,
  rimTopY: 0.40,
  // Cut tart slice centered on east-back rim, pulled outward on silver cake server
  sliceAngle: -0.26, // radians from +X toward +Z (pointing roughly +3.85, -1.03 -> z=8.52)
  sliceHalfArc: 0.25,
  slicePull: 0.62,
};

// Stream centerline points from waterfall splash pool to pond back rim
export const STREAM_PTS = [
  [2.15, -3.15],
  [1.90, -1.65],
  [1.45, -0.10],
  [0.95,  1.45], // vermilion arched bridge crosses here
  [0.58,  3.15],
  [0.42,  4.65],
  [0.32,  5.95], // enters pond through notched crust
];

export const BRIDGE = {
  x: 0.95,
  z: 1.45,
  angle: 0.28, // perpendicular to stream flow
  length: 2.25,
  width: 1.12,
  archH: 0.62,
};

// Unified Japanese anime autumn palette
export const PALETTE = {
  ink: 0x31202c,          // warm sepia-plum outline ink (never harsh pure black)
  inkSoft: 0x4b3540,
  shadowTint: 0x4c4f7a,   // cool blue-violet shadow bias
  sunWarm: 0xffe4b0,
  rimWarm: 0xffd28a,

  vermilion: 0xcf4126,
  vermilionDeep: 0x9e2c18,
  vermilionBright: 0xe34e2f,
  redFelt: 0xc92c28,

  woodDark: 0x4e3529,
  woodMid: 0x744d38,
  woodWarm: 0x9b6b49,
  woodEngawa: 0xa7744c,
  woodLight: 0xcfa577,

  plaster: 0xf4ecdd,
  washi: 0xfff8e7,
  tatami: 0xb8b272,
  tatamiHeri: 0x354354,
  roofTile: 0x3c4352,
  roofTileHi: 0x566073,

  stone: 0x8f8c86,
  stoneLight: 0xaba79f,
  stoneDark: 0x62615f,
  gravel: 0xd2cbc0,
  whiteSand: 0xf0eadf,
  atelierGravel: 0xbab3a6,

  mossBase: 0x6e8c45,
  mossBright: 0x89a854,
  mossDeep: 0x4c6831,

  mapleRed: 0xc93524,
  mapleCrimson: 0x9e1f1c,
  mapleOrange: 0xe66524,
  mapleGold: 0xf29330,
  ginkgoGold: 0xf2be2c,
  ginkgoBright: 0xffda4e,
  ginkgoAmber: 0xd9901c,
  pineGreen: 0x2f593b,
  cedarGreen: 0x294836,
  bambooGreen: 0x628c42,
  bambooLight: 0x82ab55,

  brass: 0xd8a84a,
  brassBright: 0xf2cb6d,
  orreryBlue: 0x6bd4ff,
  orreryGold: 0xffe494,

  pondWater: 0x32a8d9,
  pondDeep: 0x16689e,
  tartCrust: 0xdba052,
  tartBrown: 0xb5722c,
  limeGreen: 0x7bc936,
  limeRind: 0x3e8c27,
  starfruit: 0xf5cf42,
  blueberry: 0x2b3668,
  mint: 0x3f9c54,

  soilTop: 0x594230,
  soilMid: 0x7c583c,
  soilGravel: 0x8b7b6b,
  soilRock: 0x635d59,
};

// Deterministic PRNG (mulberry32)
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Distance from (x, z) to stream polyline, plus progress t in [0, 1]
export function streamInfo(x, z) {
  let bestD2 = Infinity;
  let bestT = 0;
  const n = STREAM_PTS.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = STREAM_PTS[i];
    const [bx, bz] = STREAM_PTS[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const u = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1);
    const px = ax + u * dx;
    const pz = az + u * dz;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestT = (i + u) / n;
    }
  }
  const dist = Math.sqrt(bestD2);
  // Slight splash pool widening at start
  const halfW = lerp(0.88, 0.56, smoothstep(0.0, 0.22, bestT))
    + 0.08 * Math.sin(bestT * 10.0);
  return { dist, halfW, t: bestT };
}

// Sample a point and tangent along the stream for t in [0, 1]
export function sampleStream(t) {
  const ct = clamp(t, 0, 1);
  const n = STREAM_PTS.length - 1;
  const f = ct * n;
  const i = Math.min(Math.floor(f), n - 1);
  const u = f - i;
  const [ax, az] = STREAM_PTS[i];
  const [bx, bz] = STREAM_PTS[i + 1];
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  return { x: ax + u * dx, z: az + u * dz, tx: dx / len, tz: dz / len };
}

export function isInsideKaresansui(x, z) {
  return x >= -8.0 && x <= -4.4 && z >= 6.2 && z <= 10.25;
}

export function isInsideAtelierPad(x, z) {
  return x >= -11.0 && x <= -2.1 && z >= -8.0 && z <= 1.1;
}

export function isOnSando(x, z) {
  return Math.abs(x - TERRACE.sandoX) <= 2.15 && z >= 2.8 && z <= 11.95;
}

export function pondDist(x, z) {
  return Math.hypot(x - POND.cx, z - POND.cz);
}

// Gentle deterministic courtyard moss elevation (returns Y in courtyard zone)
export function getCourtyardY(x, z) {
  // Keep pond interior deep
  const pd = pondDist(x, z);
  if (pd < POND.outerR - 0.15) {
    return POND.bottomY - 0.25;
  }

  // Smooth fade-in of pond cavity rim
  let y = 0.0;

  // Flat zones for architecture, paths, karesansui, sando, pond collar
  const flatPond = smoothstep(POND.outerR - 0.15, POND.outerR + 0.9, pd);
  const flatSando = smoothstep(1.9, 3.2, Math.abs(x - TERRACE.sandoX));
  const flatGatePath = z > 4.2 ? smoothstep(0.95, 2.0, Math.abs(x + 9.45)) : 1.0;
  const flatKare = (x > -8.6 && x < -3.8 && z > 5.6 && z < 10.9)
    ? smoothstep(0.0, 0.7, Math.max(Math.abs(x + 6.2) - 1.85, Math.abs(z - 8.22) - 2.05))
    : 1.0;
  const flatAtelier = (x < -1.2 && z < 2.2 && z > -8.8)
    ? smoothstep(0.0, 0.95, Math.max(x + 2.15, z - 1.25))
    : 1.0;
  const flatBench = smoothstep(1.1, 2.2, Math.hypot(x + 0.65, z + 2.45));
  const flatEdge = smoothstep(0.0, 1.1, BASE_HALF - Math.max(Math.abs(x), Math.abs(z)));
  const flatMask = flatPond * flatSando * flatGatePath * flatKare * flatAtelier * flatBench * flatEdge;

  // Undulating soft anime moss mounds
  const wave =
    Math.sin(x * 0.48 + 0.7) * Math.cos(z * 0.44 - 0.4) * 0.14 +
    Math.sin(x * 0.92 - z * 0.76) * 0.055 +
    0.10;
  y += Math.max(0, wave) * flatMask;

  // Extra soft mound in mid-center-left moss lawn (largest breathing space)
  const dLawn = Math.hypot((x + 1.55) / 2.2, (z - 0.45) / 1.9);
  y += (1 - smoothstep(0.0, 1.0, dLawn)) * 0.16 * flatPond * flatAtelier;

  // Carve stream bed cleanly
  const si = streamInfo(x, z);
  if (si.dist < si.halfW + 0.55) {
    const carve = 1 - smoothstep(si.halfW * 0.48, si.halfW + 0.45, si.dist);
    const bedY = lerp(-0.38, -0.26, si.t);
    y = lerp(y, bedY, carve);
  }

  // Slight recess right around pond rim so tart crust sits flush & cozy
  if (pd < POND.outerR + 0.25) {
    const rimBlend = 1 - smoothstep(POND.outerR - 0.12, POND.outerR + 0.25, pd);
    y = lerp(y, -0.04, rimBlend);
  }

  return y;
}

export function getStreamWaterY(t) {
  return lerp(-0.08, -0.03, clamp(t, 0, 1));
}
