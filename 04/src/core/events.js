import * as THREE from 'three';
import { PATHS, POOL, STUDIO } from './layout.js';

export const TOUR_DURATION = 90.0;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

/** 确定性 32 位哈希 [0, 1) */
export function hash1D(index, salt = 0) {
  let h = (Math.imul(index | 0, 374761393) + Math.imul(salt | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Mulberry32 确定性伪随机数生成器 */
export function createPRNG(seed = 20261215) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 阵风波前模型（从鸟居 +X/+Z 吹向画室 -X/-Z）
 * 90s 主循环内两次阵风：tStart = 9.0s（主阵风，配合 S02-S04 银杏叶雨）与 76.0s（轻拂，含跨周期残尾平滑回绕）
 */
const WIND_DIR = new THREE.Vector2(-0.88, -0.47).normalize();
const WIND_ORIGIN = new THREE.Vector2(11.5, 11.8);
const WIND_SPEED = 2.6;

function singleGust(projDist, t, tStart, peakScale = 1.0) {
  const tau = t - (tStart + projDist / WIND_SPEED);
  if (tau <= 0 || tau > 9.5) return 0;
  const tp = 1.4;
  const r = tau / tp;
  return Math.pow(r, 1.8) * Math.exp(1.8 * (1.0 - r)) * peakScale;
}

export function windAt(x, z, t) {
  const tm = ((t % TOUR_DURATION) + TOUR_DURATION) % TOUR_DURATION;
  const proj = (x - WIND_ORIGIN.x) * WIND_DIR.x + (z - WIND_ORIGIN.y) * WIND_DIR.y;
  const gust = Math.max(
    singleGust(proj, tm, 9.0, 1.0),
    singleGust(proj, tm, 76.0, 0.55),
    singleGust(proj, tm + TOUR_DURATION, 76.0, 0.55)
  );
  const breeze = 0.14 + 0.06 * Math.sin(t * 0.7 + proj * 0.25);
  const strength = clamp(breeze + gust * 0.86, 0, 1.2);
  return {
    gust: clamp(gust, 0, 1),
    strength,
    vx: WIND_DIR.x * strength,
    vz: WIND_DIR.y * strength,
  };
}

/**
 * 薄云掠过底座：主暗场窗口在 t ∈ [58.0, 70.5]（峰顶 63.5s 精确罩住画室，配合观星球共面高光）
 */
export function cloudCenterAt(t) {
  const tm = ((t % TOUR_DURATION) + TOUR_DURATION) % TOUR_DURATION;
  // 云团中心在 55s -> 73s 从 (+14, +4) 匀速移过画室 (-9.6, -3.4) 至 (-28, -11)
  const u = (tm - 63.5) / 7.5; // u=0 时精确落在画室中心
  const cx = STUDIO.orrery.x - u * 18.0;
  const cz = STUDIO.orrery.z - u * 7.2;
  return { x: cx, z: cz, radiusX: 11.5, radiusZ: 9.5 };
}

export function cloudShadowAt(x, z, t) {
  const c = cloudCenterAt(t);
  const dx = (x - c.x) / c.radiusX;
  const dz = (z - c.z) / c.radiusZ;
  const d = Math.sqrt(dx * dx + dz * dz);
  return 1.0 - smoothstep(0.45, 1.15, d);
}

/**
 * 观星球共面爆发（周期 30s，对齐 t0 = 63.5s）
 */
export function orrerySyzygy(t) {
  const period = 30.0;
  const t0 = 63.5;
  let dt = ((t - t0) % period + period) % period;
  if (dt > period * 0.5) dt -= period;
  const pulse = Math.exp(-Math.pow(dt / 0.95, 2.0));
  const ringExpand = dt >= 0 && dt < 3.4 ? dt / 3.4 : -1;
  return {
    pulse,
    ringExpand,
    angles: [
      (2 * Math.PI / period) * 1 * (t - t0),
      (2 * Math.PI / period) * -2 * (t - t0),
      (2 * Math.PI / period) * 3 * (t - t0),
      (2 * Math.PI / period) * -4 * (t - t0),
    ],
  };
}

/**
 * 甜点水池水面高度函数（顶面网格、前缘水断面、果片共享此解析函数确保零裂缝）
 */
export function waveHeight(x, z, t) {
  const w1 = Math.sin(x * 1.35 + t * 1.33) * 0.006;
  const w2 = Math.cos(z * 1.65 - t * 2.02) * 0.005;
  const w3 = Math.sin((x + z) * 0.9 + t * 0.85) * 0.004;
  return POOL.waterY + w1 + w2 + w3;
}

/**
 * 竹筒水器（鹿威し）确定性周期函数（周期 14.5s，对齐 26.5s 翻倒敲石）
 */
export function shishiOdoshiState(t) {
  const T = 14.5;
  // 让 u=0.76 (翻倒) 对齐 t=26.5s -> phaseOffset
  const phase = (((t - 26.5 + 0.76 * T) % T) + T) % T;
  const u = phase / T;
  const theta0 = -0.22;
  const thetaTip = 0.58;
  let angle = theta0;
  let pouring = 0;
  let knock = 0;

  if (u < 0.72) {
    angle = theta0 + 0.18 * Math.pow(u / 0.72, 2.4);
  } else if (u < 0.80) {
    const s = smoothstep(0.72, 0.80, u);
    angle = (theta0 + 0.18) + (thetaTip - theta0 - 0.18) * s;
    pouring = Math.sin(s * Math.PI);
  } else if (u < 0.865) {
    const r = (u - 0.80) / 0.065;
    angle = thetaTip - (thetaTip - theta0) * (r * r);
  } else {
    const du = u - 0.865;
    angle = theta0 + 0.09 * Math.exp(-28.0 * du) * Math.sin(75.0 * du);
    knock = Math.exp(-35.0 * du);
  }
  return { angle, pouring, knock, u };
}

/** 共享溪流样条 */
export const STREAM_CURVE = new THREE.CatmullRomCurve3(
  PATHS.stream.slice(1).map(([x, y, z]) => new THREE.Vector3(x, y, z))
);

/**
 * 确定性主时钟与每帧共享 SimContext
 */
export class SimulationClock {
  constructor() {
    this.t = 0;
    this.dt = 0;
    this.mode = 'realtime'; // 'realtime' | 'export'
    this.cameraPos = new THREE.Vector3(0, 18.5, 31.5);
    this.cameraTarget = new THREE.Vector3(0, 1.8, 0.5);
    this.activeViewId = 'overview';
    this.tourCue = null;
  }

  advanceRealtime(rawDt) {
    if (this.mode !== 'realtime') return;
    this.dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.t += this.dt;
  }

  setExportTime(t, tourCue = null) {
    this.mode = 'export';
    this.dt = 0;
    this.t = t;
    this.tourCue = tourCue;
  }

  getContext() {
    const t = this.t;
    const studioCloud = cloudShadowAt(STUDIO.orrery.x, STUDIO.orrery.z, t);
    const centerCloud = cloudShadowAt(0, 2, t);
    const orrery = orrerySyzygy(t);
    return {
      t,
      dt: this.dt,
      mode: this.mode,
      cameraPos: this.cameraPos,
      cameraTarget: this.cameraTarget,
      activeViewId: this.activeViewId,
      isExporting: this.mode === 'export',
      windAt: (x, z) => windAt(x, z, t),
      cloudShadowAt: (x, z) => cloudShadowAt(x, z, t),
      studioCloud,
      centerCloud,
      sunVisibility: 1.0 - centerCloud * 0.62,
      orrery,
      tourCue: this.tourCue,
    };
  }
}
