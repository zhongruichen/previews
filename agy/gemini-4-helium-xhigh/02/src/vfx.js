// Dynamic deterministic VFX geometry builder:
//   - Volumetric Beams (Spinal Cannon multi-shell core + outer helix + traveling rings)
//   - Engine Propulsion Plumes (all 35 warships + 10 flying boats!)
//   - Pulse Turret Energy Bolts & muzzle star flashes
//   - Close Escort Rapid-Fire CIWS dashed tracer streams & alternating muzzle pops
//   - Missile exhaust flares & analytical curved ribbon smoke trails (linger post-impact!)
//   - Impact flares, molten contact shock rings, dust puffs & sparks
//   - Bridge 3D holographic fleet projection & floating display panels
//   - Space dust / parallax speed streaks moving past the advancing fleet

import {
  TAU, clamp, lerp, smoothstep, v3add, v3sub, v3scale, v3cross, v3norm, v3len,
  mat4Beam, mat4FromForward, createRng,
} from './math.js';
import { evalMissilePoint } from './scene_data.js';

export class BeamBatch {
  constructor(maxCount = 1200) {
    this.max = maxCount;
    this.matrices = new Float32Array(maxCount * 16);
    this.colors = new Float32Array(maxCount * 4);
    this.params = new Float32Array(maxCount * 4);
    this.count = 0;
    this._tmpMat = new Float32Array(16);
  }
  reset() { this.count = 0; }
  add(p0, p1, radius, rgb, intensity, mode, phase = 0) {
    if (this.count >= this.max) return;
    const len = v3len(v3sub(p1, p0));
    if (len < 0.1) return;
    mat4Beam(p0, p1, radius, this._tmpMat);
    const i = this.count;
    this.matrices.set(this._tmpMat, i * 16);
    this.colors[i * 4 + 0] = rgb[0];
    this.colors[i * 4 + 1] = rgb[1];
    this.colors[i * 4 + 2] = rgb[2];
    this.colors[i * 4 + 3] = 1.0;
    this.params[i * 4 + 0] = intensity;
    this.params[i * 4 + 1] = mode;
    this.params[i * 4 + 2] = phase;
    this.params[i * 4 + 3] = len;
    this.count++;
  }
  finish() {
    return {
      matrices: this.matrices.subarray(0, this.count * 16),
      colors: this.colors.subarray(0, this.count * 4),
      params: this.params.subarray(0, this.count * 4),
      count: this.count,
    };
  }
}

export class ParticleBatch {
  constructor(maxVerts = 24000) {
    this.maxVerts = maxVerts;
    this.data = new Float32Array(maxVerts * 10); // pos(3), uv(2), color(4), mode(1)
    this.vCount = 0;
  }
  reset() { this.vCount = 0; }

  _vert(px, py, pz, u, v, r, g, b, a, mode) {
    if (this.vCount >= this.maxVerts) return;
    const o = this.vCount * 10;
    this.data[o] = px; this.data[o + 1] = py; this.data[o + 2] = pz;
    this.data[o + 3] = u; this.data[o + 4] = v;
    this.data[o + 5] = r; this.data[o + 6] = g; this.data[o + 7] = b; this.data[o + 8] = a;
    this.data[o + 9] = mode;
    this.vCount++;
  }

  addBillboard(center, size, camRight, camUp, col, alpha, mode = 0) {
    if (this.vCount + 6 > this.maxVerts || alpha <= 0.004) return;
    const rx = camRight[0] * size, ry = camRight[1] * size, rz = camRight[2] * size;
    const ux = camUp[0] * size, uy = camUp[1] * size, uz = camUp[2] * size;
    const cx = center[0], cy = center[1], cz = center[2];
    const p00 = [cx - rx - ux, cy - ry - uy, cz - rz - uz];
    const p10 = [cx + rx - ux, cy + ry - uy, cz + rz - uz];
    const p11 = [cx + rx + ux, cy + ry + uy, cz + rz + uz];
    const p01 = [cx - rx + ux, cy - ry + uy, cz - rz + uz];
    this._vert(p00[0], p00[1], p00[2], 0, 0, col[0], col[1], col[2], alpha, mode);
    this._vert(p10[0], p10[1], p10[2], 1, 0, col[0], col[1], col[2], alpha, mode);
    this._vert(p11[0], p11[1], p11[2], 1, 1, col[0], col[1], col[2], alpha, mode);
    this._vert(p00[0], p00[1], p00[2], 0, 0, col[0], col[1], col[2], alpha, mode);
    this._vert(p11[0], p11[1], p11[2], 1, 1, col[0], col[1], col[2], alpha, mode);
    this._vert(p01[0], p01[1], p01[2], 0, 1, col[0], col[1], col[2], alpha, mode);
  }

  // Oriented rectangular quad (for UI panels, holographic lines, speed streaks)
  addQuad(p00, p10, p11, p01, col, alpha, mode = 2) {
    if (this.vCount + 6 > this.maxVerts || alpha <= 0.004) return;
    this._vert(p00[0], p00[1], p00[2], 0, 0, col[0], col[1], col[2], alpha, mode);
    this._vert(p10[0], p10[1], p10[2], 1, 0, col[0], col[1], col[2], alpha, mode);
    this._vert(p11[0], p11[1], p11[2], 1, 1, col[0], col[1], col[2], alpha, mode);
    this._vert(p00[0], p00[1], p00[2], 0, 0, col[0], col[1], col[2], alpha, mode);
    this._vert(p11[0], p11[1], p11[2], 1, 1, col[0], col[1], col[2], alpha, mode);
    this._vert(p01[0], p01[1], p01[2], 0, 1, col[0], col[1], col[2], alpha, mode);
  }

  // Camera-facing line segment / ribbon segment
  addLine(p0, p1, halfWidth, camPos, col0, alpha0, col1 = col0, alpha1 = alpha0, mode = 2) {
    if (this.vCount + 6 > this.maxVerts || (alpha0 <= 0.003 && alpha1 <= 0.003)) return;
    const dir = v3sub(p1, p0);
    const mid = v3scale(v3add(p0, p1), 0.5);
    const toCam = v3sub(camPos, mid);
    const side = v3norm(v3cross(dir, toCam));
    const hw = halfWidth;
    const a = [p0[0] - side[0] * hw, p0[1] - side[1] * hw, p0[2] - side[2] * hw];
    const b = [p0[0] + side[0] * hw, p0[1] + side[1] * hw, p0[2] + side[2] * hw];
    const c = [p1[0] + side[0] * hw, p1[1] + side[1] * hw, p1[2] + side[2] * hw];
    const d = [p1[0] - side[0] * hw, p1[1] - side[1] * hw, p1[2] - side[2] * hw];
    this._vert(a[0], a[1], a[2], 0, 0, col0[0], col0[1], col0[2], alpha0, mode);
    this._vert(b[0], b[1], b[2], 0, 1, col0[0], col0[1], col0[2], alpha0, mode);
    this._vert(c[0], c[1], c[2], 1, 1, col1[0], col1[1], col1[2], alpha1, mode);
    this._vert(a[0], a[1], a[2], 0, 0, col0[0], col0[1], col0[2], alpha0, mode);
    this._vert(c[0], c[1], c[2], 1, 1, col1[0], col1[1], col1[2], alpha1, mode);
    this._vert(d[0], d[1], d[2], 1, 0, col1[0], col1[1], col1[2], alpha1, mode);
  }

  finish() {
    return {
      data: this.data.subarray(0, this.vCount * 10),
      vertexCount: this.vCount,
    };
  }
}

// Pre-generate deterministic space dust motes for crisp parallax & acceleration streaks
export function createSpaceDust(count = 420) {
  const rng = createRng(88421);
  const dust = [];
  for (let i = 0; i < count; i++) {
    dust.push({
      x: (rng() - 0.5) * 2600,
      y: (rng() - 0.5) * 1200,
      z0: rng() * 3400,
      speedMul: 0.75 + rng() * 0.55,
      size: 0.7 + rng() * 1.9,
      warm: rng() < 0.32,
    });
  }
  return dust;
}

export function emitSpaceDust(dust, addBatch, camPos, fleetTravelZ, speed, t) {
  const span = 3400;
  for (const m of dust) {
    // Wrap dust smoothly around camera zone so near-camera particles constantly stream aft!
    let dz = ((m.z0 - fleetTravelZ * m.speedMul) % span + span) % span - span * 0.35;
    const pz = camPos[2] + dz;
    const px = m.x + Math.sin(m.z0 * 0.01) * 40;
    const py = m.y;
    const dist = Math.hypot(px - camPos[0], py - camPos[1], dz);
    if (dist > 1750 || dist < 16) continue;
    const fade = smoothstep(1750, 900, dist) * smoothstep(16, 48, dist);
    // Stretch streaks noticeably during high-speed acceleration!
    const streakLen = (6.0 + speed * 22.0) * (0.6 + m.size * 0.45);
    const col = m.warm ? [0.95, 0.78, 0.56] : [0.68, 0.82, 0.98];
    addBatch.addLine([px, py, pz], [px, py, pz + streakLen], m.size * 0.42, camPos, col, fade * 0.36, col, 0.02, 2);
  }
}

// Emit Bridge 3D holographic miniature fleet projection + floating tactical display panels!
export function emitBridgeHologram(addBatch, alphaBatch, holoOrigin, consolePanels, camPos, camRight, camUp, t, layout) {
  const ox = holoOrigin[0], oy = holoOrigin[1], oz = holoOrigin[2];
  const scale = 0.024; // miniaturized holographic table projection
  const cyan = [0.22, 0.84, 1.0];
  const cyanHot = [0.65, 0.98, 1.0];
  const amber = [1.0, 0.66, 0.24];

  // Rotating holographic perimeter grid rings
  for (let rIdx = 0; rIdx < 2; rIdx++) {
    const rad = rIdx === 0 ? 15.5 : 10.5;
    const ry = oy - 3.5 + rIdx * 2.2;
    const segs = 28;
    const rot = t * (rIdx === 0 ? 0.22 : -0.35);
    for (let i = 0; i < segs; i++) {
      if (i % 7 === 0 && rIdx === 1) continue;
      const a0 = rot + (i / segs) * TAU;
      const a1 = rot + ((i + 0.8) / segs) * TAU;
      addBatch.addLine(
        [ox + Math.cos(a0) * rad, ry, oz + Math.sin(a0) * rad],
        [ox + Math.cos(a1) * rad, ry, oz + Math.sin(a1) * rad],
        0.16, camPos, cyan, 0.55
      );
    }
  }

  // Flagship holographic core wireframe icon & glowing axis line!
  const fsLen = 5.6, fsW = 1.6;
  addBatch.addLine([ox, oy, oz - fsLen], [ox, oy, oz + fsLen], 0.34, camPos, amber, 0.95);
  addBatch.addLine([ox - fsW, oy, oz - 1.5], [ox, oy, oz + fsLen], 0.18, camPos, cyanHot, 0.85);
  addBatch.addLine([ox + fsW, oy, oz - 1.5], [ox, oy, oz + fsLen], 0.18, camPos, cyanHot, 0.85);
  addBatch.addBillboard([ox, oy, oz], 2.2, camRight, camUp, amber, 0.75, 0);

  // Escort holographic blips drifting smoothly with subtle vector trails
  const drawBlip = (p, col, sz) => {
    const hx = ox + p[0] * scale;
    const hy = oy + p[1] * scale * 1.4;
    const hz = oz + p[2] * scale;
    if (Math.hypot(hx - ox, hz - oz) > 22) return;
    addBatch.addBillboard([hx, hy, hz], sz, camRight, camUp, col, 0.82, 0);
    addBatch.addLine([hx, hy, hz], [hx, hy, hz - 2.1], 0.08, camPos, col, 0.45, col, 0.0, 2);
  };
  for (const s of layout.closeEscorts) drawBlip(s.basePos, cyan, 0.55);
  for (const s of layout.forwardEscorts) drawBlip(s.basePos, cyanHot, 0.52);

  // Scanning sweeping pulse bar moving forward over the holo table
  const scanZ = oz - 14 + ((t * 6.5) % 28);
  addBatch.addLine([ox - 13, oy - 1, scanZ], [ox + 13, oy - 1, scanZ], 0.22, camPos, cyanHot, 0.48);

  // Floating suspended luminous display panes along flanking tiered consoles!
  for (const pan of consolePanels) {
    const [px, py, pz] = pan.pos;
    const [pw, ph] = pan.size;
    const hw = pw * 0.5, hh = ph * 0.5;
    const col = Math.abs(pan.side) < 0.1 ? [0.22, 0.85, 1.0] : (pz % 28 === 0 ? [1.0, 0.65, 0.28] : [0.28, 0.78, 0.98]);
    let p00, p10, p11, p01;
    if (Math.abs(pan.side) < 0.2) {
      // Forward overhead panoramic display arc
      p00 = [px - hw, py - hh, pz];
      p10 = [px + hw, py - hh, pz];
      p11 = [px + hw, py + hh, pz];
      p01 = [px - hw, py + hh, pz];
    } else if (Math.abs(pan.side) < 0.9) {
      // Slight inward yaw
      const ang = pan.side * 0.55;
      const cx = Math.cos(ang), cz = Math.sin(ang);
      p00 = [px - hw * cx, py - hh, pz + hw * cz];
      p10 = [px + hw * cx, py - hh, pz - hw * cz];
      p11 = [px + hw * cx, py + hh, pz - hw * cz];
      p01 = [px - hw * cx, py + hh, pz + hw * cz];
    } else {
      // Side tier pane angled toward central dais
      p00 = [px, py - hh, pz - hw];
      p10 = [px, py - hh, pz + hw];
      p11 = [px, py + hh, pz + hw];
      p01 = [px, py + hh, pz - hw];
    }
    const flicker = 0.72 + 0.08 * Math.sin(t * 2.5 + pz * 0.3);
    addBatch.addQuad(p00, p10, p11, p01, col, flicker * 0.62, 4);
  }
}

// Emit subtle warm atmospheric volumetric shafts & glowing energy halos in Reactor Core Atrium!
export function emitReactorVfx(addBatch, camPos, camRight, camUp, t) {
  const breath = 0.8 + 0.25 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 5.7);
  // Central glowing incandescent core column aura (subtle so dark exo-cage reads crisply!)
  addBatch.addBillboard([0, 0, 0], 56 * breath, camRight, camUp, [1.0, 0.56, 0.16], 0.24, 0);
  addBatch.addBillboard([0, -58, 0], 46 * breath, camRight, camUp, [1.0, 0.48, 0.12], 0.18, 0);
  addBatch.addBillboard([0,  58, 0], 46 * breath, camRight, camUp, [1.0, 0.60, 0.20], 0.18, 0);
  // Traveling glowing plasma rings pulsing up/down core void
  for (let i = 0; i < 3; i++) {
    const ry = -95 + ((t * 36 + i * 64) % 190);
    const rad = 36 + Math.sin(ry * 0.03) * 8;
    const fade = Math.sin(clamp((ry + 95) / 190, 0, 1) * Math.PI);
    const segs = 24;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * TAU;
      const a1 = ((s + 1) / segs) * TAU;
      addBatch.addLine(
        [Math.cos(a0) * rad, ry, Math.sin(a0) * rad],
        [Math.cos(a1) * rad, ry, Math.sin(a1) * rad],
        1.1, camPos, [1.0, 0.78, 0.34], fade * 0.7
      );
    }
  }
}

// Emit subtle energy glare at Ordnance Corridor discharge aperture
export function emitCorridorVfx(addBatch, camPos, camRight, camUp, t) {
  const pulse = 0.85 + 0.15 * Math.sin(t * 7.5);
  addBatch.addBillboard([0, 0, 178], 58 * pulse, camRight, camUp, [1.0, 0.66, 0.22], 0.85, 0);
  addBatch.addBillboard([0, 0, 176], 34 * pulse, camRight, camUp, [1.0, 0.92, 0.68], 0.92, 3);
}
