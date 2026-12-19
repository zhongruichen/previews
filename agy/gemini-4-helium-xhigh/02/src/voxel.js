// Sparse chunked 1-voxel-grid builder + greedy mesher with baked 4-corner AO
// Palette indices:
//   0 = empty
//   Each entry in palette: { r, g, b, mat, emis, alpha }
//   mat IDs (0..12):
//     0: main armor ceramic-titanium (wide soft satin)
//     1: dark slate structural subframe (matte-low reflectance)
//     2: brushed gunmetal alloy (sharp metallic specular)
//     3: accent painted vermilion-oxide
//     4: emissive solar amber (HDR glow)
//     5: emissive glacial cyan-teal (HDR glow)
//     6: translucent armored glass / viewport
//     7: asteroid basalt / ochre strata
//     8: scorch/fault molten rock face (animated glow on impact)
//     9: spinal cannon charge slot (animated Z sweep)
//    10: engine inner throat (animated flare on boost)
//    11: dynamic conduit pulse strip (reactor & corridor)
//    12: translucent glowing energy block (reactor & corridor crystal)

export const CHUNK_SHIFT = 4;
export const CHUNK_SIZE = 16;
export const CHUNK_MASK = 15;

// Shared master fleet material palette (index 1..63)
export const PAL = {
  EMPTY: 0,
  // Main Armor (warm alabaster / pearl-titanium family)
  HULL_LIGHT: 1,
  HULL_MAIN: 2,
  HULL_MID: 3,
  HULL_COOL: 4,
  HULL_WEAR: 5,
  // Dark Slate Substructure
  DARK_DEEP: 6,
  DARK_FRAME: 7,
  DARK_MID: 8,
  // Brushed Metallic Trim
  METAL_DARK: 9,
  METAL_TRIM: 10,
  METAL_BRIGHT: 11,
  // Vermilion Identity Accent
  ACCENT_RED: 12,
  ACCENT_RUST: 13,
  ACCENT_LIGHT: 14,
  // Emissives
  AMBER_DIM: 15,
  AMBER_MID: 16,
  AMBER_HOT: 17,
  CYAN_DIM: 18,
  CYAN_MID: 19,
  CYAN_HOT: 20,
  // Translucent Glass & Energy
  GLASS_DARK: 21,
  GLASS_BLUE: 22,
  ENERGY_GLASS_AMBER: 23,
  ENERGY_GLASS_CYAN: 24,
  // Dynamic Shader Materials
  CANNON_SLOT: 25,
  ENGINE_CORE: 26,
  ENGINE_RIM: 27,
  CONDUIT_AMBER: 28,
  CONDUIT_CYAN: 29,
  // Asteroid Basalt & Strata
  ROCK_DEEP: 30,
  ROCK_MID: 31,
  ROCK_DUST: 32,
  ROCK_LIGHT: 33,
  ROCK_OCHRE: 34,
  ROCK_FAULT: 35,
  ROCK_FAULT_HOT: 36,
  // Extra hull panels for subtle mid-scale breakup
  HULL_DARK_PANEL: 37,
  HULL_CREAM: 38,
  WHITE_HOT: 39,
};

// [r, g, b, matId, emis(0..255), isTransparent(0/1)]
export const PALETTE_DEF = new Array(64).fill([0, 0, 0, 0, 0, 0]);
const setP = (id, r, g, b, mat, emis = 0, trans = 0) => {
  PALETTE_DEF[id] = [r, g, b, mat, emis, trans];
};
// Unified fleet palette: cool pearl-ivory-steel primary, deep indigo-slate secondary, muted vermilion band, solar amber glow, glacial cyan holo/shield
setP(PAL.HULL_LIGHT, 206, 212, 222, 0, 0);
setP(PAL.HULL_MAIN,  176, 184, 198, 0, 0);
setP(PAL.HULL_MID,   146, 156, 173, 0, 0);
setP(PAL.HULL_COOL,  124, 136, 156, 0, 0);
setP(PAL.HULL_WEAR,  158, 162, 169, 0, 0);
setP(PAL.HULL_DARK_PANEL, 102, 113, 132, 0, 0);
setP(PAL.HULL_CREAM, 212, 206, 194, 0, 0);

setP(PAL.DARK_DEEP,   24,  29,  39, 1, 0);
setP(PAL.DARK_FRAME,  38,  46,  61, 1, 0);
setP(PAL.DARK_MID,    58,  68,  87, 1, 0);

setP(PAL.METAL_DARK,  66,  75,  90, 2, 0);
setP(PAL.METAL_TRIM,  112, 124, 142, 2, 0);
setP(PAL.METAL_BRIGHT,168, 178, 194, 2, 0);

setP(PAL.ACCENT_RED,  188,  78,  48, 3, 0);
setP(PAL.ACCENT_RUST, 142,  58,  38, 3, 0);
setP(PAL.ACCENT_LIGHT,218, 106,  62, 3, 0);

setP(PAL.AMBER_DIM,   196, 108,  38, 4, 100);
setP(PAL.AMBER_MID,   255, 162,  58, 4, 190);
setP(PAL.AMBER_HOT,   255, 224, 138, 4, 255);

setP(PAL.CYAN_DIM,     54, 142, 174, 5, 105);
setP(PAL.CYAN_MID,     74, 210, 240, 5, 190);
setP(PAL.CYAN_HOT,    172, 246, 255, 5, 255);

setP(PAL.GLASS_DARK,   34,  58,  78, 6, 10, 1);
setP(PAL.GLASS_BLUE,   78, 162, 194, 6, 40, 1);
setP(PAL.ENERGY_GLASS_AMBER, 255, 162, 62, 12, 210, 1);
setP(PAL.ENERGY_GLASS_CYAN,  86, 218, 250, 12, 200, 1);

setP(PAL.CANNON_SLOT, 255, 178,  74, 9, 120);
setP(PAL.ENGINE_CORE, 255, 212, 118, 10, 240);
setP(PAL.ENGINE_RIM,  248, 124,  42, 10, 155);
setP(PAL.CONDUIT_AMBER,255,168,  60, 11, 185);
setP(PAL.CONDUIT_CYAN,  76, 216, 248, 11, 160);

setP(PAL.ROCK_DEEP,    62,  58,  60, 7, 0);
setP(PAL.ROCK_MID,    106,  97,  89, 7, 0);
setP(PAL.ROCK_DUST,   142, 128, 112, 7, 0);
setP(PAL.ROCK_LIGHT,  168, 154, 134, 7, 0);
setP(PAL.ROCK_OCHRE,  156, 118,  88, 7, 0);
setP(PAL.ROCK_FAULT,  102,  76,  64, 8, 15);
setP(PAL.ROCK_FAULT_HOT,148,88,  52, 8, 60);
setP(PAL.WHITE_HOT,   255, 245, 224, 4, 255);

const IS_OPAQUE = new Uint8Array(64);
const IS_TRANS = new Uint8Array(64);
for (let i = 1; i < 64; i++) {
  IS_TRANS[i] = PALETTE_DEF[i][5] ? 1 : 0;
  IS_OPAQUE[i] = PALETTE_DEF[i][5] ? 0 : 1;
}

function chunkKey(cx, cy, cz) {
  // Offset by +512 so coords [-8192..8191] stay unsigned 10-bit each
  return ((cx + 512) & 1023) | (((cy + 512) & 1023) << 10) | (((cz + 512) & 1023) << 20);
}

export class VoxelGrid {
  constructor() {
    this.chunks = new Map();
    this.minX = 1e9; this.maxX = -1e9;
    this.minY = 1e9; this.maxY = -1e9;
    this.minZ = 1e9; this.maxZ = -1e9;
    this.count = 0;
    this.mirrorX = false;
  }

  _getOrCreateChunk(cx, cy, cz) {
    const k = chunkKey(cx, cy, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE);
      this.chunks.set(k, c);
    }
    return c;
  }

  _setRaw(x, y, z, v) {
    x |= 0; y |= 0; z |= 0;
    const cx = x >> CHUNK_SHIFT, cy = y >> CHUNK_SHIFT, cz = z >> CHUNK_SHIFT;
    const lx = x & CHUNK_MASK, ly = y & CHUNK_MASK, lz = z & CHUNK_MASK;
    if (v === 0) {
      const c = this.chunks.get(chunkKey(cx, cy, cz));
      if (!c) return;
      const idx = lx | (lz << 4) | (ly << 8);
      if (c[idx] !== 0) { c[idx] = 0; this.count--; }
      return;
    }
    const c = this._getOrCreateChunk(cx, cy, cz);
    const idx = lx | (lz << 4) | (ly << 8);
    if (c[idx] === 0) this.count++;
    c[idx] = v;
    if (x < this.minX) this.minX = x; if (x > this.maxX) this.maxX = x;
    if (y < this.minY) this.minY = y; if (y > this.maxY) this.maxY = y;
    if (z < this.minZ) this.minZ = z; if (z > this.maxZ) this.maxZ = z;
  }

  set(x, y, z, v) {
    this._setRaw(x, y, z, v);
    if (this.mirrorX && x !== 0) this._setRaw(-x - 1, y, z, v); // even symmetric center
  }

  // Symmetric set around x=0 (center is 0, mirrors x <-> -x)
  setSym(x, y, z, v) {
    this._setRaw(x, y, z, v);
    if (x !== 0) this._setRaw(-x, y, z, v);
  }

  get(x, y, z) {
    x |= 0; y |= 0; z |= 0;
    const c = this.chunks.get(chunkKey(x >> CHUNK_SHIFT, y >> CHUNK_SHIFT, z >> CHUNK_SHIFT));
    if (!c) return 0;
    return c[(x & CHUNK_MASK) | ((z & CHUNK_MASK) << 4) | ((y & CHUNK_MASK) << 8)];
  }

  isOpaque(x, y, z) {
    return IS_OPAQUE[this.get(x, y, z)];
  }

  box(x0, y0, z0, x1, y1, z1, v, sym = false) {
    const ax = Math.min(x0, x1) | 0, bx = Math.max(x0, x1) | 0;
    const ay = Math.min(y0, y1) | 0, by = Math.max(y0, y1) | 0;
    const az = Math.min(z0, z1) | 0, bz = Math.max(z0, z1) | 0;
    if (v === 0 && !sym) {
      for (let y = ay; y <= by; y++) {
        for (let z = az; z <= bz; z++) {
          for (let x = ax; x <= bx; x++) this._setRaw(x, y, z, 0);
        }
      }
      return;
    }
    for (let y = ay; y <= by; y++) {
      for (let z = az; z <= bz; z++) {
        for (let x = ax; x <= bx; x++) {
          if (sym) this.setSym(x, y, z, v);
          else this._setRaw(x, y, z, v);
        }
      }
    }
  }

  // Hollow box shell (huge speed & RAM win for flagship/interiors!)
  hollowBox(x0, y0, z0, x1, y1, z1, v, t = 1, sym = false) {
    const ax = Math.min(x0, x1) | 0, bx = Math.max(x0, x1) | 0;
    const ay = Math.min(y0, y1) | 0, by = Math.max(y0, y1) | 0;
    const az = Math.min(z0, z1) | 0, bz = Math.max(z0, z1) | 0;
    for (let y = ay; y <= by; y++) {
      const yEdge = y < ay + t || y > by - t;
      for (let z = az; z <= bz; z++) {
        const zEdge = z < az + t || z > bz - t;
        for (let x = ax; x <= bx; x++) {
          if (yEdge || zEdge || x < ax + t || x > bx - t) {
            if (sym) this.setSym(x, y, z, v);
            else this._setRaw(x, y, z, v);
          }
        }
      }
    }
  }

  // Only paint existing non-empty voxels inside box (great for accent bands, hull paneling!)
  paintBox(x0, y0, z0, x1, y1, z1, v, sym = false, filterMat = null) {
    const ax = Math.min(x0, x1) | 0, bx = Math.max(x0, x1) | 0;
    const ay = Math.min(y0, y1) | 0, by = Math.max(y0, y1) | 0;
    const az = Math.min(z0, z1) | 0, bz = Math.max(z0, z1) | 0;
    for (let y = ay; y <= by; y++) {
      for (let z = az; z <= bz; z++) {
        for (let x = ax; x <= bx; x++) {
          const cur = this.get(x, y, z);
          if (cur !== 0 && (filterMat === null || cur === filterMat)) {
            if (sym) this.setSym(x, y, z, v);
            else this._setRaw(x, y, z, v);
          }
        }
      }
    }
  }

  // Cylinder along any axis 'x' | 'y' | 'z', optional hollow inner radius
  cylinder(cx, cy, cz, rOuter, rInner, halfLen, axis, v, sym = false) {
    const ro2 = rOuter * rOuter, ri2 = rInner * rInner;
    const hl = Math.ceil(halfLen), r = Math.ceil(rOuter);
    for (let l = -hl; l <= hl; l++) {
      for (let a = -r; a <= r; a++) {
        for (let b = -r; b <= r; b++) {
          const d2 = a * a + b * b;
          if (d2 <= ro2 && d2 >= ri2) {
            let x = cx, y = cy, z = cz;
            if (axis === 'z') { x += a; y += b; z += l; }
            else if (axis === 'y') { x += a; y += l; z += b; }
            else { x += l; y += a; z += b; }
            if (sym) this.setSym(x, y, z, v);
            else this._setRaw(x, y, z, v);
          }
        }
      }
    }
  }

  // Stepped bevel beam between two 3D points
  beam(x0, y0, z0, x1, y1, z1, radius, v, sym = false) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) * 1.4));
    const r = Math.max(0, Math.floor(radius));
    const r2 = radius * radius;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const px = Math.round(x0 + dx * f);
      const py = Math.round(y0 + dy * f);
      const pz = Math.round(z0 + dz * f);
      if (r === 0) {
        if (sym) this.setSym(px, py, pz, v);
        else this._setRaw(px, py, pz, v);
      } else {
        for (let oy = -r; oy <= r; oy++) {
          for (let oz = -r; oz <= r; oz++) {
            for (let ox = -r; ox <= r; ox++) {
              if (ox * ox + oy * oy + oz * oz <= r2 + 0.35) {
                if (sym) this.setSym(px + ox, py + oy, pz + oz, v);
                else this._setRaw(px + ox, py + oy, pz + oz, v);
              }
            }
          }
        }
      }
    }
  }

  // Fast hull slice helper: fills a rounded-octagonal / chamfered cross-section shell in XY plane at z
  sliceOct(z, xInner, xOuter, yBot, yTop, chamfer, v, thick = 1, fillMode = 'shell') {
    const bx = Math.round(xOuter), ax = Math.round(xInner);
    const yt = Math.round(yTop), yb = Math.round(yBot);
    const ch = Math.max(0, chamfer);
    for (let y = yb; y <= yt; y++) {
      const distYTop = yt - y, distYBot = y - yb;
      const yCh = Math.min(distYTop, distYBot);
      const maxXAtY = yCh < ch ? bx - (ch - yCh) : bx;
      if (maxXAtY < ax) continue;
      if (fillMode === 'solid') {
        for (let x = ax; x <= maxXAtY; x++) this.setSym(x, y, z, v);
      } else {
        const yEdge = distYTop < thick || distYBot < thick;
        for (let x = ax; x <= maxXAtY; x++) {
          const xOuterEdge = x > maxXAtY - thick;
          const xInnerEdge = ax > 0 && x < ax + thick;
          if (yEdge || xOuterEdge || xInnerEdge) this.setSym(x, y, z, v);
        }
      }
    }
  }

  // Compile into compact opaque & transparent GPU buffers using per-chunk greedy meshing + 4-corner AO
  buildMesh() {
    const opaqueOut = new MeshBuilder();
    const transOut = new MeshBuilder();
    const S = CHUNK_SIZE;

    // 6 face directions: [axis u, v, d, sign, normal]
    const dirs = [
      { d: 0, u: 2, v: 1, s:  1, n: [ 1,  0,  0] }, // +X
      { d: 0, u: 2, v: 1, s: -1, n: [-1,  0,  0] }, // -X
      { d: 1, u: 0, v: 2, s:  1, n: [ 0,  1,  0] }, // +Y
      { d: 1, u: 0, v: 2, s: -1, n: [ 0, -1,  0] }, // -Y
      { d: 2, u: 0, v: 1, s:  1, n: [ 0,  0,  1] }, // +Z
      { d: 2, u: 0, v: 1, s: -1, n: [ 0,  0, -1] }, // -Z
    ];

    const mask = new Int32Array(S * S);
    const coord = [0, 0, 0];
    const nCoord = [0, 0, 0];
    const pMin = [0, 0, 0];

    const getAt = (x, y, z) => {
      const c = this.chunks.get(chunkKey(x >> CHUNK_SHIFT, y >> CHUNK_SHIFT, z >> CHUNK_SHIFT));
      if (!c) return 0;
      return c[(x & CHUNK_MASK) | ((z & CHUNK_MASK) << 4) | ((y & CHUNK_MASK) << 8)];
    };

    const occl = (x, y, z) => IS_OPAQUE[getAt(x, y, z)];

    // Compute 4-corner vertex AO (0..3, 3 = fully bright)
    const calcAO = (bx, by, bz, d, u, v, s, du, dv) => {
      const c = [bx, by, bz];
      c[d] += s;
      const side1 = occl(c[0] + (u === 0 ? du : 0), c[1] + (u === 1 ? du : 0), c[2] + (u === 2 ? du : 0));
      const side2 = occl(c[0] + (v === 0 ? dv : 0), c[1] + (v === 1 ? dv : 0), c[2] + (v === 2 ? dv : 0));
      if (side1 && side2) return 0;
      const corner = occl(
        c[0] + (u === 0 ? du : 0) + (v === 0 ? dv : 0),
        c[1] + (u === 1 ? du : 0) + (v === 1 ? dv : 0),
        c[2] + (u === 2 ? du : 0) + (v === 2 ? dv : 0)
      );
      return 3 - (side1 + side2 + corner);
    };

    for (const [k, chunk] of this.chunks.entries()) {
      // Unpack chunk origin
      const cx = (k & 1023) - 512;
      const cy = ((k >>> 10) & 1023) - 512;
      const cz = ((k >>> 20) & 1023) - 512;
      const ox = cx << CHUNK_SHIFT, oy = cy << CHUNK_SHIFT, oz = cz << CHUNK_SHIFT;

      // Quick empty check
      let any = false;
      for (let i = 0; i < 4096; i++) { if (chunk[i]) { any = true; break; } }
      if (!any) continue;

      for (let f = 0; f < 6; f++) {
        const { d, u, v, s, n } = dirs[f];
        const base = [ox, oy, oz];

        for (let slice = 0; slice < S; slice++) {
          let nonEmpty = 0;
          mask.fill(0);

          for (let j = 0; j < S; j++) {
            for (let i = 0; i < S; i++) {
              coord[d] = base[d] + slice;
              coord[u] = base[u] + i;
              coord[v] = base[v] + j;
              const val = chunk[(coord[0] & 15) | ((coord[2] & 15) << 4) | ((coord[1] & 15) << 8)];
              if (!val) continue;

              nCoord[0] = coord[0] + n[0];
              nCoord[1] = coord[1] + n[1];
              nCoord[2] = coord[2] + n[2];
              const nb = getAt(nCoord[0], nCoord[1], nCoord[2]);

              const isTr = IS_TRANS[val];
              const hidden = isTr ? (nb !== 0 && (IS_OPAQUE[nb] || nb === val)) : IS_OPAQUE[nb];
              if (hidden) continue;

              // Encode voxel ID + 4 corner AO bits into 32-bit mask key (only merge exact AO match!)
              let aoBits = 0xFF; // transparent faces stay unoccluded full bright
              if (!isTr) {
                const a00 = calcAO(coord[0], coord[1], coord[2], d, u, v, s, -1, -1);
                const a10 = calcAO(coord[0], coord[1], coord[2], d, u, v, s,  1, -1);
                const a01 = calcAO(coord[0], coord[1], coord[2], d, u, v, s, -1,  1);
                const a11 = calcAO(coord[0], coord[1], coord[2], d, u, v, s,  1,  1);
                aoBits = a00 | (a10 << 2) | (a01 << 4) | (a11 << 6);
              }
              mask[i + j * S] = val | (aoBits << 8);
              nonEmpty++;
            }
          }

          if (!nonEmpty) continue;

          // 2D greedy merge across slice
          for (let j = 0; j < S; j++) {
            for (let i = 0; i < S; ) {
              const key = mask[i + j * S];
              if (key === 0) { i++; continue; }

              let w = 1;
              while (i + w < S && mask[i + w + j * S] === key) w++;

              let h = 1;
              outer: while (j + h < S) {
                for (let x = 0; x < w; x++) {
                  if (mask[i + x + (j + h) * S] !== key) break outer;
                }
                h++;
              }

              // Clear merged region
              for (let y = 0; y < h; y++) {
                for (let x = 0; x < w; x++) mask[i + x + (j + y) * S] = 0;
              }

              const val = key & 0xFF;
              const aoBits = (key >>> 8) & 0xFF;
              const pdef = PALETTE_DEF[val];
              const isTr = pdef[5];
              const a00 = isTr ? 1.0 : [0.34, 0.58, 0.80, 1.0][aoBits & 3];
              const a10 = isTr ? 1.0 : [0.34, 0.58, 0.80, 1.0][(aoBits >>> 2) & 3];
              const a01 = isTr ? 1.0 : [0.34, 0.58, 0.80, 1.0][(aoBits >>> 4) & 3];
              const a11 = isTr ? 1.0 : [0.34, 0.58, 0.80, 1.0][(aoBits >>> 6) & 3];

              pMin[d] = base[d] + slice + (s > 0 ? 1 : 0);
              pMin[u] = base[u] + i;
              pMin[v] = base[v] + j;

              const q00 = [pMin[0], pMin[1], pMin[2]];
              const q10 = [pMin[0], pMin[1], pMin[2]]; q10[u] += w;
              const q01 = [pMin[0], pMin[1], pMin[2]]; q01[v] += h;
              const q11 = [pMin[0], pMin[1], pMin[2]]; q11[u] += w; q11[v] += h;

              // Guarantee CCW outward winding!
              const e1 = [q10[0] - q00[0], q10[1] - q00[1], q10[2] - q00[2]];
              const e2 = [q01[0] - q00[0], q01[1] - q00[1], q01[2] - q00[2]];
              const cxN = e1[1] * e2[2] - e1[2] * e2[1];
              const cyN = e1[2] * e2[0] - e1[0] * e2[2];
              const czN = e1[0] * e2[1] - e1[1] * e2[0];
              const flipWinding = (cxN * n[0] + cyN * n[1] + czN * n[2]) < 0;

              const mb = isTr ? transOut : opaqueOut;
              mb.addQuad(
                q00, q10, q11, q01,
                n,
                a00, a10, a11, a01,
                pdef[0], pdef[1], pdef[2],
                pdef[3], pdef[4],
                flipWinding
              );

              i += w;
            }
          }
        }
      }
    }

    return {
      opaque: opaqueOut.finish(),
      transparent: transOut.finish(),
      bounds: {
        min: [this.minX, this.minY, this.minZ],
        max: [this.maxX, this.maxY, this.maxZ],
      },
      voxelCount: this.count,
    };
  }
}

class MeshBuilder {
  constructor() {
    this.pos = [];
    this.norm = [];
    this.colAO = []; // r, g, b, aoByte
    this.meta = [];  // matId, emisByte
    this.idx = [];
    this.vCount = 0;
  }

  addQuad(p0, p1, p2, p3, n, a0, a1, a2, a3, r, g, b, mat, emis, flipWinding) {
    const base = this.vCount;
    const pts = [p0, p1, p2, p3];
    const aos = [a0, a1, a2, a3];
    const nx = n[0] * 127, ny = n[1] * 127, nz = n[2] * 127;

    for (let i = 0; i < 4; i++) {
      this.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      this.norm.push(nx, ny, nz);
      this.colAO.push(r, g, b, Math.round(aos[i] * 255));
      this.meta.push(mat, emis);
    }

    // Flip diagonal to avoid AO interpolation crease anisotropy
    const diagFlip = (a0 + a2) < (a1 + a3);
    if (!flipWinding) {
      if (diagFlip) this.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base + 0);
      else          this.idx.push(base + 0, base + 1, base + 2, base + 0, base + 2, base + 3);
    } else {
      if (diagFlip) this.idx.push(base + 1, base + 3, base + 2, base + 1, base + 0, base + 3);
      else          this.idx.push(base + 0, base + 2, base + 1, base + 0, base + 3, base + 2);
    }
    this.vCount += 4;
  }

  finish() {
    if (this.vCount === 0) return null;
    return {
      positions: new Float32Array(this.pos),
      normals: new Int8Array(this.norm),
      colorAO: new Uint8Array(this.colAO),
      meta: new Uint8Array(this.meta),
      indices: new Uint32Array(this.idx),
      vertexCount: this.vCount,
      indexCount: this.idx.length,
    };
  }
}
