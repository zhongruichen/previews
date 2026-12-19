// Core deterministic math, PRNG, interpolation, and spline utilities.

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function invLerp(a, b, x) { return a === b ? 0 : clamp((x - a) / (b - a), 0, 1); }
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export function smootherstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
export function easeInOutCubic(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
export function easeOutCubic(t) {
  t = clamp(t, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}
export function easeInCubic(t) {
  t = clamp(t, 0, 1);
  return t * t * t;
}
export function easeOutExpo(t) {
  t = clamp(t, 0, 1);
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

// Deterministic mulberry32 PRNG
export function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast deterministic integer hash 3D -> [0, 1)
export function hash3(x, y, z, seed = 1337) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth value noise 3D for asteroids and hull weathering
export function noise3(x, y, z, seed = 42) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const c000 = hash3(xi, yi, zi, seed);
  const c100 = hash3(xi + 1, yi, zi, seed);
  const c010 = hash3(xi, yi + 1, zi, seed);
  const c110 = hash3(xi + 1, yi + 1, zi, seed);
  const c001 = hash3(xi, yi, zi + 1, seed);
  const c101 = hash3(xi + 1, yi, zi + 1, seed);
  const c011 = hash3(xi, yi + 1, zi + 1, seed);
  const c111 = hash3(xi + 1, yi + 1, zi + 1, seed);
  const x00 = lerp(c000, c100, u), x10 = lerp(c010, c110, u);
  const x01 = lerp(c001, c101, u), x11 = lerp(c011, c111, u);
  const y0 = lerp(x00, x10, v), y1 = lerp(x01, x11, v);
  return lerp(y0, y1, w);
}

export function fbm3(x, y, z, octaves = 4, seed = 42) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

// Vec3 helpers (arrays [x,y,z])
export function v3(x = 0, y = 0, z = 0) { return [x, y, z]; }
export function v3add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function v3sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function v3scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
export function v3addScaled(a, b, s) { return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]; }
export function v3dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function v3cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function v3len(a) { return Math.hypot(a[0], a[1], a[2]); }
export function v3dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
export function v3norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1];
}
export function v3lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// Catmull-Rom interpolation (open or closed)
export function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f0 = -0.5 * t3 + t2 - 0.5 * t;
  const f1 = 1.5 * t3 - 2.5 * t2 + 1.0;
  const f2 = -1.5 * t3 + 2.0 * t2 + 0.5 * t;
  const f3 = 0.5 * t3 - 0.5 * t2;
  return [
    p0[0] * f0 + p1[0] * f1 + p2[0] * f2 + p3[0] * f3,
    p0[1] * f0 + p1[1] * f1 + p2[1] * f2 + p3[1] * f3,
    p0[2] * f0 + p1[2] * f1 + p2[2] * f2 + p3[2] * f3,
  ];
}

export function evalSpline(pts, u, closed = false) {
  const n = pts.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return pts[0].slice();
  if (closed) {
    const f = ((u % 1) + 1) % 1 * n;
    const i1 = Math.floor(f) % n;
    const t = f - Math.floor(f);
    const i0 = (i1 - 1 + n) % n;
    const i2 = (i1 + 1) % n;
    const i3 = (i1 + 2) % n;
    return catmullRom(pts[i0], pts[i1], pts[i2], pts[i3], t);
  }
  const f = clamp(u, 0, 1) * (n - 1);
  const i1 = Math.min(n - 2, Math.floor(f));
  const t = f - i1;
  const i0 = Math.max(0, i1 - 1);
  const i2 = Math.min(n - 1, i1 + 1);
  const i3 = Math.min(n - 1, i1 + 2);
  return catmullRom(pts[i0], pts[i1], pts[i2], pts[i3], t);
}

// Evaluate piecewise timed spline: keys = [{ t, v: [x,y,z] }, ...] sorted by t
export function evalTimedVec3(keys, t) {
  if (t <= keys[0].t) return keys[0].v.slice();
  const last = keys.length - 1;
  if (t >= keys[last].t) return keys[last].v.slice();
  let i = 0;
  while (i < last - 1 && keys[i + 1].t < t) i++;
  const k1 = keys[i], k2 = keys[i + 1];
  const k0 = i > 0 ? keys[i - 1] : k1;
  const k3 = i + 2 <= last ? keys[i + 2] : k2;
  const u = (t - k1.t) / (k2.t - k1.t);
  return catmullRom(k0.v, k1.v, k2.v, k3.v, u);
}

export function evalTimedScalar(keys, t) {
  if (t <= keys[0].t) return keys[0].v;
  const last = keys.length - 1;
  if (t >= keys[last].t) return keys[last].v;
  let i = 0;
  while (i < last - 1 && keys[i + 1].t < t) i++;
  const k1 = keys[i], k2 = keys[i + 1];
  const u = smoothstep(k1.t, k2.t, t);
  return lerp(k1.v, k2.v, u);
}

// Column-major 4x4 matrix utilities
export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function mat4Multiply(a, b, out = new Float32Array(16)) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  for (let c = 0; c < 4; c++) {
    const o = c * 4;
    const b0 = b[o], b1 = b[o + 1], b2 = b[o + 2], b3 = b[o + 3];
    out[o]     = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[o + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[o + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[o + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

export function mat4Perspective(fovRad, aspect, near, far, out = new Float32Array(16)) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4Ortho(l, r, b, t, n, f, out = new Float32Array(16)) {
  out.fill(0);
  out[0] = 2 / (r - l);
  out[5] = 2 / (t - b);
  out[10] = -2 / (f - n);
  out[12] = -(r + l) / (r - l);
  out[13] = -(t + b) / (t - b);
  out[14] = -(f + n) / (f - n);
  out[15] = 1;
  return out;
}

export function mat4LookAt(eye, target, up, out = new Float32Array(16)) {
  const z = v3norm(v3sub(eye, target));
  let x = v3cross(up, z);
  if (v3len(x) < 1e-6) x = v3cross([0, 0, 1], z);
  x = v3norm(x);
  const y = v3cross(z, x);
  out[0] = x[0]; out[1] = y[0]; out[2] = z[0]; out[3] = 0;
  out[4] = x[1]; out[5] = y[1]; out[6] = z[1]; out[7] = 0;
  out[8] = x[2]; out[9] = y[2]; out[10] = z[2]; out[11] = 0;
  out[12] = -v3dot(x, eye);
  out[13] = -v3dot(y, eye);
  out[14] = -v3dot(z, eye);
  out[15] = 1;
  return out;
}

// Transform matrix from position, yaw (Y), pitch (X), roll (Z), uniform or vec3 scale
export function mat4FromTRS(pos, yaw = 0, pitch = 0, roll = 0, scale = 1, out = new Float32Array(16)) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const sx = Array.isArray(scale) ? scale[0] : scale;
  const syS = Array.isArray(scale) ? scale[1] : scale;
  const sz = Array.isArray(scale) ? scale[2] : scale;
  // R = Ry(yaw) * Rx(pitch) * Rz(roll)
  out[0] = (cy * cr + sy * sp * sr) * sx;
  out[1] = (cp * sr) * sx;
  out[2] = (-sy * cr + cy * sp * sr) * sx;
  out[3] = 0;

  out[4] = (-cy * sr + sy * sp * cr) * syS;
  out[5] = (cp * cr) * syS;
  out[6] = (sy * sr + cy * sp * cr) * syS;
  out[7] = 0;

  out[8] = (sy * cp) * sz;
  out[9] = (-sp) * sz;
  out[10] = (cy * cp) * sz;
  out[11] = 0;

  out[12] = pos[0];
  out[13] = pos[1];
  out[14] = pos[2];
  out[15] = 1;
  return out;
}

// Matrix orienting local +Z along forward dir, with local +Y close to upRef
export function mat4FromForward(pos, forward, upRef = [0, 1, 0], scale = 1, out = new Float32Array(16)) {
  const z = v3norm(forward);
  let x = v3cross(upRef, z);
  if (v3len(x) < 1e-5) x = v3cross([1, 0, 0], z);
  x = v3norm(x);
  const y = v3cross(z, x);
  const sx = Array.isArray(scale) ? scale[0] : scale;
  const sy = Array.isArray(scale) ? scale[1] : scale;
  const sz = Array.isArray(scale) ? scale[2] : scale;
  out[0] = x[0] * sx; out[1] = x[1] * sx; out[2] = x[2] * sx; out[3] = 0;
  out[4] = y[0] * sy; out[5] = y[1] * sy; out[6] = y[2] * sy; out[7] = 0;
  out[8] = z[0] * sz; out[9] = z[1] * sz; out[10] = z[2] * sz; out[11] = 0;
  out[12] = pos[0]; out[13] = pos[1]; out[14] = pos[2]; out[15] = 1;
  return out;
}

export function mat4FromAxisAngle(pos, axis, angle, scale = 1, out = new Float32Array(16)) {
  const [x, y, z] = v3norm(axis);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  out[0] = (t * x * x + c) * scale;
  out[1] = (t * x * y + s * z) * scale;
  out[2] = (t * x * z - s * y) * scale;
  out[3] = 0;
  out[4] = (t * x * y - s * z) * scale;
  out[5] = (t * y * y + c) * scale;
  out[6] = (t * y * z + s * x) * scale;
  out[7] = 0;
  out[8] = (t * x * z + s * y) * scale;
  out[9] = (t * y * z - s * x) * scale;
  out[10] = (t * z * z + c) * scale;
  out[11] = 0;
  out[12] = pos[0];
  out[13] = pos[1];
  out[14] = pos[2];
  out[15] = 1;
  return out;
}

export function mat4TransformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

export function mat4TransformDir(m, d) {
  return [
    m[0] * d[0] + m[4] * d[1] + m[8] * d[2],
    m[1] * d[0] + m[5] * d[1] + m[9] * d[2],
    m[2] * d[0] + m[6] * d[1] + m[10] * d[2],
  ];
}

// Compute ray-aligned orthonormal matrix from p0 to p1, local +Z runs 0..len
export function mat4Beam(p0, p1, radius, out = new Float32Array(16)) {
  const diff = v3sub(p1, p0);
  const len = v3len(diff);
  const z = len > 1e-5 ? v3scale(diff, 1 / len) : [0, 0, 1];
  let ref = Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const x = v3norm(v3cross(ref, z));
  const y = v3cross(z, x);
  out[0] = x[0] * radius; out[1] = x[1] * radius; out[2] = x[2] * radius; out[3] = 0;
  out[4] = y[0] * radius; out[5] = y[1] * radius; out[6] = y[2] * radius; out[7] = 0;
  out[8] = z[0] * len;    out[9] = z[1] * len;    out[10] = z[2] * len;   out[11] = 0;
  out[12] = p0[0]; out[13] = p0[1]; out[14] = p0[2]; out[15] = 1;
  return out;
}
