// Irregular stratified voxel asteroids & pre-fractured multi-chunk hero targets.
// Uses the exact same 1-voxel grid as every ship, boat, and interior!
// Hero targets split along diagonal stepped fault planes into mating solid chunks that glow molten amber on impact.

import { VoxelGrid, PAL } from './voxel.js';
import { fbm3, createRng, v3norm } from './math.js';

function rockMaterial(x, y, z, distRatio, faultDist, seed) {
  if (faultDist < 3.6) return PAL.ROCK_FAULT_HOT;
  if (faultDist < 6.5) return PAL.ROCK_FAULT;
  const strata = Math.sin(y * 0.12 + x * 0.04 + fbm3(x * 0.03, y * 0.03, z * 0.03, 2, seed) * 3.0);
  if (distRatio > 0.84 && strata > 0.25) return PAL.ROCK_LIGHT;
  if (strata > 0.45) return PAL.ROCK_OCHRE;
  if (strata > 0.05) return PAL.ROCK_DUST;
  if (strata > -0.35) return PAL.ROCK_MID;
  return PAL.ROCK_DEEP;
}

// Build a single sculpted irregular craggy asteroid (with optional through-canyon tunnel!)
export function buildAmbientAsteroid(rx, ry, rz, seed, carveTunnel = false) {
  const g = new VoxelGrid();
  const maxR = Math.max(rx, ry, rz);
  for (let z = -rz; z <= rz; z++) {
    for (let y = -ry; y <= ry; y++) {
      for (let x = -rx; x <= rx; x++) {
        const nx = x / rx, ny = y / ry, nz = z / rz;
        let d = Math.hypot(nx, ny, nz);
        if (d > 1.32) continue;
        // Multi-scale angular ridge noise + flattened fracture facets!
        const n = fbm3(x * 0.045 + 11.2, y * 0.048 - 7.1, z * 0.045 + 3.4, 3, seed);
        const ridge = Math.abs(n - 0.5) * 1.45;
        const stepBias = Math.floor((ny * 0.5 + 0.5) * 5.0) * 0.025;
        const thresh = 0.72 + (0.5 - ridge) * 0.52 + stepBias;
        if (d > thresh) continue;
        // Optional dramatic natural arch / cleft tunnel
        if (carveTunnel && Math.hypot(x * 0.85, y * 1.2 + Math.sin(z * 0.05) * 4) < maxR * 0.24) continue;
        // Hollow interior core (only keep outer shell of 4 voxels for huge asteroids!)
        if (d < thresh - 0.24 && maxR > 36) continue;
        g._setRaw(x, y, z, rockMaterial(x, y, z, d / thresh, 99, seed));
      }
    }
  }
  return { mesh: g.buildMesh() };
}

// Pre-fractured multi-chunk hero asteroid: splits into N exact mating voxel slabs along diagonal fault planes!
// Each chunk stores its local voxel mesh centered at (0,0,0) around original asteroid origin + fracture separation dir & spin axis!
export function buildFracturedAsteroid(rx, ry, rz, seed, chunkPlanes, carveNotch = false) {
  const numChunks = chunkPlanes.length;
  const grids = chunkPlanes.map(() => new VoxelGrid());
  const comSum = chunkPlanes.map(() => [0, 0, 0, 0]); // x, y, z, count

  // Helper: nearest chunk Voronoi-weighted by plane seeds
  const classify = (x, y, z) => {
    let best = 0, second = 1;
    let dBest = 1e9, dSecond = 1e9;
    // Slight wavy perturbation so fracture seams are jagged voxel steps, not razor-straight cuts!
    const j = (fbm3(x * 0.09, y * 0.09, z * 0.09, 2, seed + 55) - 0.5) * 18.0;
    for (let i = 0; i < numChunks; i++) {
      const c = chunkPlanes[i].seedPt;
      const dx = x - c[0], dy = y - c[1], dz = z - c[2];
      const d = Math.hypot(dx, dy, dz) + j * chunkPlanes[i].weight;
      if (d < dBest) { dSecond = dBest; second = best; dBest = d; best = i; }
      else if (d < dSecond) { dSecond = d; second = i; }
    }
    return { best, faultDist: (dSecond - dBest) * 0.5 };
  };

  for (let z = -rz; z <= rz; z += 1) {
    for (let y = -ry; y <= ry; y += 1) {
      for (let x = -rx; x <= rx; x += 1) {
        const nx = x / rx, ny = y / ry, nz = z / rz;
        const d = Math.hypot(nx, ny, nz);
        if (d > 1.28) continue;
        const n = fbm3(x * 0.036 + 5.1, y * 0.042 + 12.7, z * 0.036 - 8.3, 3, seed);
        const ridge = Math.abs(n - 0.5) * 1.4;
        const strataBump = (Math.floor((ny + 1.2) * 3.2) % 2) * 0.04;
        const thresh = 0.78 + (0.5 - ridge) * 0.48 + strataBump;
        if (d > thresh) continue;
        // Dramatic natural cleft / arch notch on hero rocks
        if (carveNotch && Math.hypot(x - 10, y + 6) < Math.min(rx, ry) * 0.25 && z > -rz * 0.3) continue;

        const { best, faultDist } = classify(x, y, z);
        // Hollow out ONLY deep solid interior far from both exterior skin AND fracture plane!
        if (d < thresh - 0.14 && faultDist > 7.5) continue;

        const mat = rockMaterial(x, y, z, d / thresh, faultDist, seed);
        grids[best]._setRaw(x, y, z, mat);
        comSum[best][0] += x;
        comSum[best][1] += y;
        comSum[best][2] += z;
        comSum[best][3] += 1;
      }
    }
  }

  // Re-center each chunk at its own center-of-mass so tumbling looks physically solid & dramatic!
  const chunks = [];
  for (let i = 0; i < numChunks; i++) {
    const cnt = Math.max(1, comSum[i][3]);
    const cx = Math.round(comSum[i][0] / cnt);
    const cy = Math.round(comSum[i][1] / cnt);
    const cz = Math.round(comSum[i][2] / cnt);
    const built = grids[i].buildMesh();
    if (!built.opaque) continue;
    // Shift vertices so local origin is chunk COM
    const pos = built.opaque.positions;
    for (let v = 0; v < pos.length; v += 3) {
      pos[v] -= cx;
      pos[v + 1] -= cy;
      pos[v + 2] -= cz;
    }
    const dir = v3norm([cx + chunkPlanes[i].bias[0], cy + chunkPlanes[i].bias[1], cz + chunkPlanes[i].bias[2]]);
    chunks.push({
      mesh: built,
      restOffset: [cx, cy, cz],
      driftDir: dir,
      speed: chunkPlanes[i].speed,
      spinAxis: v3norm(chunkPlanes[i].spinAxis),
      spinRate: chunkPlanes[i].spinRate,
      delay: chunkPlanes[i].delay || 0,
    });
  }
  return chunks;
}

// Small jagged voxel debris piece (shared 1-voxel grid!) for飛散 fragments!
export function buildDebrisChunk(radius, seed) {
  const g = new VoxelGrid();
  const rng = createRng(seed);
  const r = Math.ceil(radius);
  for (let z = -r; z <= r; z++) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x / radius, y / (radius * 0.8), z / (radius * 1.1));
        const n = fbm3(x * 0.4, y * 0.4, z * 0.4, 2, seed);
        if (d < 0.72 + n * 0.5) {
          const m = rng() < 0.14 ? PAL.ROCK_FAULT_HOT : (rng() < 0.4 ? PAL.ROCK_DEEP : PAL.ROCK_DUST);
          g._setRaw(x, y, z, m);
        }
      }
    }
  }
  return { mesh: g.buildMesh() };
}
