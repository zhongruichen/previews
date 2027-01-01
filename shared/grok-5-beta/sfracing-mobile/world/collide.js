// Runtime ground + wall queries for the lite world. No dependencies.
// const col = createCollision(worldJson, baseUrl); await col.load('4_-10'); col.groundAt(x,z,yHint); col.collide(x,y,z,r);

const STEP_UP = 1.2; // a surface up to this far above yHint still counts as ground
const CELL = 16;

export function parseCollision(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x314c4f43) throw new Error('bad collision file');
  const n = dv.getUint32(4, true), nDeck = dv.getUint32(8, true), nWall = dv.getUint32(12, true);
  const x0 = dv.getFloat32(16, true), z0 = dv.getFloat32(20, true), size = dv.getFloat32(24, true);
  const hmin = dv.getFloat32(28, true), hscale = dv.getFloat32(32, true);
  let o = 40;
  const q = new Uint16Array(buf, o, n * n); o += (n * n * 2 + 3) & ~3;
  const H = new Float32Array(n * n); for (let i = 0; i < H.length; i++) H[i] = hmin + q[i] * hscale;
  const deck = new Float32Array(buf, o, nDeck * 9); o += nDeck * 36;
  const walls = new Float32Array(buf, o, nWall * 6);
  const G = Math.ceil(size / CELL);
  const grid = (count, box) => {
    const cells = Array.from({ length: G * G }, () => []);
    const cl = (v) => Math.max(0, Math.min(G - 1, Math.floor(v / CELL)));
    for (let k = 0; k < count; k++) {
      const [ax, az, bx, bz] = box(k);
      for (let j = cl(az - z0); j <= cl(bz - z0); j++) for (let i = cl(ax - x0); i <= cl(bx - x0); i++) cells[j * G + i].push(k);
    }
    return cells;
  };
  const dg = grid(nDeck, (k) => { const d = k * 9; return [Math.min(deck[d], deck[d + 3], deck[d + 6]), Math.min(deck[d + 2], deck[d + 5], deck[d + 8]), Math.max(deck[d], deck[d + 3], deck[d + 6]), Math.max(deck[d + 2], deck[d + 5], deck[d + 8])]; });
  const wg = grid(nWall, (k) => { const w = k * 6; return [Math.min(walls[w], walls[w + 2]), Math.min(walls[w + 1], walls[w + 3]), Math.max(walls[w], walls[w + 2]), Math.max(walls[w + 1], walls[w + 3])]; });
  return { n, x0, z0, size, H, deck, walls, G, dg, wg };
}

function sample(t, x, z, yHint, out) {
  const { n, H, size } = t, cell = size / (n - 1);
  const fx = Math.max(0, Math.min(n - 1, (x - t.x0) / cell)), fz = Math.max(0, Math.min(n - 1, (z - t.z0) / cell));
  const i = Math.min(n - 2, fx | 0), j = Math.min(n - 2, fz | 0), u = fx - i, v = fz - j, k = j * n + i;
  const a = H[k], b = H[k + 1], c = H[k + n], d = H[k + n + 1];
  let y, gx, gz;
  if (u + v <= 1) { gx = (b - a) / cell; gz = (c - a) / cell; y = a + (b - a) * u + (c - a) * v; }
  else { gx = (d - c) / cell; gz = (d - b) / cell; y = d + (c - d) * (1 - u) + (b - d) * (1 - v); }
  const has = yHint !== undefined && yHint !== null && isFinite(yHint);
  // score: lower is better. With a hint, surfaces near the hint win and stepping down is preferred over stepping up.
  const score = (h) => (has ? (h > yHint ? (h - yHint) * (h - yHint > STEP_UP ? 4 : 1.5) : yHint - h) : -h);
  let best = y, bs = score(y);
  const G = t.G, ci = Math.max(0, Math.min(G - 1, ((x - t.x0) / CELL) | 0)), cj = Math.max(0, Math.min(G - 1, ((z - t.z0) / CELL) | 0));
  const list = t.dg[cj * G + ci], D = t.deck;
  for (let m = 0; m < list.length; m++) {
    const p = list[m] * 9;
    const ax = D[p], ay = D[p + 1], az = D[p + 2], ux = D[p + 3] - ax, uy = D[p + 4] - ay, uz = D[p + 5] - az, vx = D[p + 6] - ax, vy = D[p + 7] - ay, vz = D[p + 8] - az;
    const den = ux * vz - uz * vx; if (Math.abs(den) < 1e-9) continue;
    const px = x - ax, pz = z - az, s = (px * vz - pz * vx) / den, r = (ux * pz - uz * px) / den;
    if (s < -1e-4 || r < -1e-4 || s + r > 1.0001) continue;
    const h = ay + s * uy + r * vy;
    // a deck within a few decimetres of the heightfield replaces it
    const sc = Math.abs(h - y) < 0.6 && has ? Math.min(score(h), score(y)) - 0.01 : score(h) - (has ? 0.05 : 0);
    if (sc < bs) { bs = sc; best = h; gx = (uy * vz - uz * vy) / den; gz = (ux * vy - uy * vx) / den; }
  }
  const l = 1 / Math.hypot(gx, 1, gz);
  out.y = best; out.nx = -gx * l; out.ny = l; out.nz = -gz * l;
  return out;
}

export function createCollision(world, base = '') {
  const T = world.tile, tiles = new Map(), pending = new Map();
  const keyAt = (x, z) => Math.floor(x / T) + '_' + Math.floor(z / T);
  const api = {
    tiles,
    keyAt,
    has: (x, z) => tiles.has(keyAt(x, z)),
    add(key, buf) { const t = parseCollision(buf); tiles.set(key, t); return t; },
    load(key) {
      if (tiles.has(key)) return Promise.resolve(tiles.get(key));
      if (pending.has(key)) return pending.get(key);
      const e = world.tiles[key]; if (!e) return Promise.resolve(null);
      const p = fetch(base + e.col).then((r) => { if (!r.ok) throw new Error(e.col + ' ' + r.status); return r.arrayBuffer(); })
        .then((b) => { pending.delete(key); return api.add(key, b); }, (err) => { pending.delete(key); throw err; });
      pending.set(key, p); return p;
    },
    unload(key) { tiles.delete(key); },
    groundAt(x, z, yHint) {
      const t = tiles.get(keyAt(x, z));
      return t ? sample(t, x, z, yHint, { y: 0, nx: 0, ny: 1, nz: 0 }) : null;
    },
    // Returns null when nothing is touched, else the pushed-out position and the push normal.
    collide(x, y, z, r) {
      let hit = false, nx = 0, nz = 0;
      const i0 = Math.floor((x - r) / T), i1 = Math.floor((x + r) / T), j0 = Math.floor((z - r) / T), j1 = Math.floor((z + r) / T);
      for (let pass = 0; pass < 2; pass++) {
        let any = false;
        for (let tj = j0; tj <= j1; tj++) for (let ti = i0; ti <= i1; ti++) {
          const t = tiles.get(ti + '_' + tj); if (!t) continue;
          const G = t.G, W = t.walls, cl = (v) => Math.max(0, Math.min(G - 1, Math.floor(v / CELL)));
          const a0 = cl(x - r - t.x0), a1 = cl(x + r - t.x0), b0 = cl(z - r - t.z0), b1 = cl(z + r - t.z0);
          for (let cj = b0; cj <= b1; cj++) for (let ci = a0; ci <= a1; ci++) {
            const list = t.wg[cj * G + ci];
            for (let m = 0; m < list.length; m++) {
              const w = list[m] * 6;
              if (y + 1.2 < W[w + 4] || y > W[w + 5]) continue;
              const ax = W[w], az = W[w + 1], ex = W[w + 2] - ax, ez = W[w + 3] - az, L = ex * ex + ez * ez;
              let s = L > 0 ? ((x - ax) * ex + (z - az) * ez) / L : 0; s = s < 0 ? 0 : s > 1 ? 1 : s;
              let dx = x - (ax + ex * s), dz = z - (az + ez * s); const d2 = dx * dx + dz * dz;
              if (d2 >= r * r) continue;
              let d = Math.sqrt(d2);
              if (d < 1e-5) { const l = Math.sqrt(L) || 1; dx = -ez / l; dz = ex / l; d = 0; } else { dx /= d; dz /= d; }
              x += dx * (r - d); z += dz * (r - d); nx += dx; nz += dz; hit = any = true;
            }
          }
        }
        if (!any) break;
      }
      if (!hit) return null;
      const l = Math.hypot(nx, nz) || 1;
      return { x, z, hit: true, nx: nx / l, nz: nz / l };
    },
  };
  return api;
}

// Hide the low-detail stand-in of every loaded tile inside a far gltf.scene.
// Stand-ins are either whole nodes (userData.lod = "i_j") or index ranges of one merged mesh
// (userData.lodRanges = { "i_j": [firstIndex, count] }). Returns { setLoaded(key, bool) }.
export function bindFar(scene) {
  const nodes = new Map(), batches = [], distant = [];
  let host = null;
  scene.traverse((o) => {
    const u = o.userData || {};
    if (u.distant && o.geometry) distant.push(o); else if (o.isMesh && !host) host = o;
    if (u.lod) { if (!nodes.has(u.lod)) nodes.set(u.lod, []); nodes.get(u.lod).push(o); }
    if (u.lodRanges && o.geometry && o.geometry.index) {
      const ix = o.geometry.index;
      batches.push({ r: u.lodRanges, ix, src: ix.array.slice() });
    }
  });
  // Thickened bridge cables and truss that only show from far away. Driven automatically while the host mesh renders.
  const update = (x, z) => {
    for (const o of distant) {
      const { beyond, axis: [ax, az, bx, bz] } = o.userData.distant, ex = bx - ax, ez = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
      o.visible = Math.hypot(x - ax - ex * t, z - az - ez * t) > beyond;
    }
  };
  if (host && distant.length) {
    for (const o of distant) { o.renderOrder = 1; o.frustumCulled = false; }
    host.onBeforeRender = (r, s, cam) => { const e = cam.matrixWorld.elements; update(e[12], e[14]); };
  }
  const tick = (x, z) => {
    update(x, z);
    const host = scene.parent && scene.parent.parent; if (!host) return;
    const tiles = host.children.find((c) => c.name === 'tiles'); if (!tiles) return;
    let L = tileLods.get(tiles); if (!L) tileLods.set(tiles, (L = createTileLod()));
    L.update(tiles, x, z);
  };
  // fallback for hosts that bind but never call update
  let driven = false;
  if (host) { const prev = host.onBeforeRender; host.onBeforeRender = function (r, s, cam, ...rest) { prev.call(this, r, s, cam, ...rest); if (!driven && cam.isPerspectiveCamera) { const e = cam.matrixWorld.elements; tick(e[12], e[14]); } }; }
  return {
    update(x, z) { driven = true; tick(x, z); },
    setLoaded(key, on) {
      const l = nodes.get(key); if (l) for (const o of l) o.visible = !on;
      for (const b of batches) {
        const r = b.r[key]; if (!r) continue;
        const a = b.ix.array, s = r[0], e = s + r[1];
        if (on) a.fill(b.src[s], s, e); else a.set(b.src.subarray(s, e), s);
        b.ix.needsUpdate = true;
      }
    },
  };
}

// Distance LOD inside tiles. A mesh with userData.lodFar = [start, count] keeps its full triangles in
// indices [0, start) and a coarser set after them. Only geometry.drawRange changes, so add-ons may swap in
// an edited copy of the index buffer of the same length. bindFar drives this for tiles under a sibling group
// named "tiles"; other hosts can call createTileLod().update(root, x, z) themselves.
export function createTileLod(dist = 200, size = 256) {
  const seen = new WeakMap(); let lx = 1e9, lz = 1e9, ln = -1;
  const api = {
    dist,
    update(root, x, z) {
      const kids = root.children, moved = Math.hypot(x - lx, z - lz) > 8;
      if (!moved && kids.length === ln && kids.every((k) => seen.has(k))) return;
      lx = x; lz = z; ln = kids.length;
      for (const t of kids) {
        let e = seen.get(t);
        if (!e) {
          e = { list: [], far: null };
          t.traverse((o) => { const r = o.userData && o.userData.lodFar; if (r && o.geometry) e.list.push(o); });
          const key = t.userData && t.userData.tile;
          if (key) { const [i, j] = key.split('_').map(Number); e.x0 = i * size; e.z0 = j * size; }
          seen.set(t, e);
        }
        if (!e.list.length || e.x0 === undefined) continue;
        const d = Math.hypot(Math.max(e.x0 - x, 0, x - e.x0 - size), Math.max(e.z0 - z, 0, z - e.z0 - size));
        const far = e.far ? d > api.dist - 30 : d > api.dist;
        if (far === e.far) continue;
        e.far = far;
        for (const o of e.list) { const [s, n] = o.userData.lodFar; if (!o.geometry.index || o.geometry.index.count < s + n) continue; if (far) o.geometry.setDrawRange(s, n); else o.geometry.setDrawRange(0, s); }
      }
    },
  };
  return api;
}
const tileLods = new WeakMap();
