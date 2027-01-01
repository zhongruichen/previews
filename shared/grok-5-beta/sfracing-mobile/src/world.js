// Tile streaming for the baked world described in world/FORMAT.md.
import * as THREE from '../vendor/three.js';
import { budgetFor, shrink, upgrade, texBytes, worldClass } from './budget.js';

export async function fetchBuf(url, onBytes) {
  let err;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(url);
      if (r.ok) { const b = await r.arrayBuffer(); if (onBytes) onBytes(b.byteLength); return b; }
      err = new Error('http ' + r.status + ' ' + url); err.status = r.status;
      if (r.status < 500) break;
    } catch (e) { err = e; }
    await new Promise((res) => setTimeout(res, 400 * (a + 1)));
  }
  throw err;
}

function glbExtensions(buf) {
  try {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546c67) return [];
    return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, dv.getUint32(12, true)))).extensionsUsed || [];
  } catch (e) { return []; }
}

const mats = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);

export function createLoader(renderer, vendorBase, limits = {}, textures = null) {
  const loader = new THREE.GLTFLoader();
  loader.setMeshoptDecoder(THREE.MeshoptDecoder);
  if (textures) loader.setKTX2Loader(textures.ktx2);
  const shared = new Map();
  let nextFar = false;
  // Images outside the GLB (the city atlas) load once and are shared by every tile.
  loader.register((parser) => {
    const orig = parser.loadTextureImage.bind(parser);
    const kind = /\/far\/$/.test(parser.options.path) ? 'far' : 'tile';
    const far = nextFar;
    const fit = (t, mp) => (t && mp ? shrink(t, mp).catch(() => t) : t);
    parser.loadTextureImage = (ti, si, l) => {
      const src = parser.json.images && parser.json.images[si];
      if (!src || !src.uri || src.uri.startsWith('data:')) {
        if (kind === 'tile' && far && limits.terrainFar && src && src.bufferView !== undefined) {
          // Distant ground starts at half size and sharpens when the car comes near.
          return orig(ti, si, l).then(async (t) => {
            const im = t && t.image;
            if (!im || t.isCompressedTexture || im.width * im.height <= limits.terrainFar * 1.05e6) return t;
            const bytes = (await parser.getDependency('bufferView', src.bufferView)).slice(0);
            await fit(t, limits.terrainFar);
            Object.defineProperty(t.userData, 'upgrade', { configurable: true, value: () => upgrade(t, new Blob([bytes], { type: src.mimeType || 'image/jpeg' })) });
            return t;
          });
        }
        const mp = kind === 'far' ? limits.far : limits.terrain;
        return mp ? orig(ti, si, l).then((t) => fit(t, mp)) : orig(ti, si, l);
      }
      const k = new URL(src.uri, parser.options.path).href;
      if (!shared.has(k)) {
        shared.set(k, orig(ti, si, l).then((t) => fit(t, limits[worldClass(k, kind)])).then((t) => {
          if (t) { t.userData.shared = true; t.anisotropy = 4; } else shared.delete(k);
          return t;
        }));
      }
      return shared.get(k);
    };
    return { name: 'LITE_shared_textures' };
  });
  let draco, ktx2 = textures && textures.ktx2;
  return {
    loader, shared, textures,
    parse(buf, dir, far = false) {
      const ext = glbExtensions(buf);
      if (!draco && ext.includes('KHR_draco_mesh_compression')) loader.setDRACOLoader((draco = new THREE.DRACOLoader().setDecoderPath(vendorBase + 'draco/')));
      if (!ktx2 && ext.includes('KHR_texture_basisu')) loader.setKTX2Loader((ktx2 = new THREE.KTX2Loader().setTranscoderPath(vendorBase + 'basis/').detectSupport(renderer)));
      nextFar = far; // GLTFLoader builds its parser, and runs the plugin above, before returning.
      const p = loader.parseAsync(buf, dir); nextFar = false;
      return p;
    },
  };
}

function geoBytes(g) {
  let b = g.index ? g.index.array.byteLength : 0;
  const seen = new Set();
  for (const k in g.attributes) {
    const a = g.attributes[k], arr = a.isInterleavedBufferAttribute ? a.data.array : a.array;
    if (arr && !seen.has(arr.buffer)) { seen.add(arr.buffer); b += arr.buffer.byteLength; }
  }
  return b;
}
const isShared = (t) => t.userData && t.userData.shared;

export function disposeTree(root) {
  const geos = new Set(), ms = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    for (const m of mats(o)) ms.add(m);
    if (o.isInstancedMesh) o.dispose();
  });
  for (const g of geos) g.dispose();
  for (const m of ms) {
    let own = false;
    for (const k in m) {
      const t = m[k];
      if (t && t.isTexture && !isShared(t) && t.userData.own) {
        own = true; t.userData.gone = true; t.dispose();
        if (t.image && typeof t.image.close === 'function') t.image.close();
      }
    }
    // Materials cached by the look add-on are shared between tiles unless they hold this tile's texture.
    if (own || !(m.userData && (m.userData.look || m.userData.shared))) m.dispose();
  }
  if (root.userData.orig) { for (const [, m] of root.userData.orig) for (const x of [].concat(m)) x.dispose(); root.userData.orig = null; }
  root.removeFromParent();
}

// Small tile detail that disappears with distance.
const SHARP = 200;
const DETAIL = /^(markings|fences|lamps)/;

export class World {
  constructor({ json, base, scene, loader, stats, quality, mod }) {
    Object.assign(this, { json, base, scene, loader, stats, quality, mod });
    this.size = json.tile || 256;
    this.col = mod.createCollision(json, base);
    this.root = new THREE.Group(); this.root.name = 'tiles';
    this.far = new THREE.Group(); this.far.name = 'far';
    scene.add(this.far, this.root);
    this.tiles = new Map();
    this.farBinds = [];
    this.inflight = 0;
    this.ready = [];
    this.apply = null;
    this.atlas = null;
    const B = (this.budget = budgetFor(quality));
    this.baseRadius = this.maxRadius = this.radius = B.radius;
    this.maxBytes = B.tileMB * 1e6;
    this.detail = B.detail;
    for (const [key, meta] of Object.entries(json.tiles || {})) {
      const [i, j] = key.split('_').map(Number);
      this.tiles.set(key, { key, i, j, meta, x0: i * this.size, z0: j * this.size, state: 'idle', bytes: 0, retry: 0, fails: 0 });
    }
  }

  url(f) { return new URL(f, this.base).href; }
  async glb(f, far) {
    const u = this.url(f);
    const buf = await fetchBuf(u, (n) => { this.stats.bytes += n; });
    return this.loader.parse(buf, u.slice(0, u.lastIndexOf('/') + 1), far);
  }

  async prepare(obj, kind) {
    const drop = [];
    let needAtlas = false;
    obj.traverse((o) => {
      const u = o.userData;
      if (u.hidden || u.collide === 'walls' || o.name === 'walls') { o.visible = false; drop.push(o); return; }
      o.updateMatrix(); o.matrixAutoUpdate = false;
      if (!o.isMesh) return;
      o.castShadow = false; o.receiveShadow = !!this.receiveShadow && kind === 'tile';
      for (const m of mats(o)) {
        if (m.name === 'markings' || o.name === 'markings') { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
        // Translucent fence fabric must not hide what stands behind it.
        if (m.transparent && m.name === 'fences') m.depthWrite = false;
        if (m.name === 'city') { if (m.map) { m.map.userData.shared = true; this.atlas = this.atlas || m.map; m.map = this.atlas; } else needAtlas = true; }
        else for (const k in m) { const t = m[k]; if (t && t.isTexture && !isShared(t)) { t.userData.own = true; if (k === 'map') t.anisotropy = 4; } }
      }
    });
    for (const o of drop) disposeTree(o);
    if (needAtlas && this.json.atlas) {
      if (!this.atlas) {
        this.atlasP = this.atlasP || this.loader.textures.loadTexture(this.url(this.json.atlas), { srgb: true }).catch(() => null);
        this.atlas = this.atlas || (await this.atlasP);
      }
      if (this.atlas) obj.traverse((o) => { for (const m of mats(o)) if (m.name === 'city' && !m.map) { m.map = this.atlas; m.needsUpdate = true; } });
    }
    obj.updateMatrixWorld(true);
    const orig = [];
    obj.traverse((o) => { if (o.isMesh) orig.push([o, o.material]); });
    Object.defineProperty(obj.userData, 'orig', { value: orig, writable: true, configurable: true });
    if (this.gate) await this.gate;
    if (this.apply) this.apply(obj, kind);
  }

  /** Run the material hook again on everything loaded, from the original materials. */
  reapply() {
    const one = (o, kind) => {
      for (const [m, mat] of o.userData.orig || []) { m.material = mat; m.castShadow = false; m.receiveShadow = !!this.receiveShadow && kind === 'tile'; }
      if (this.apply) this.apply(o, kind);
    };
    for (const o of this.far.children) one(o, 'far');
    for (const o of this.root.children) one(o, 'tile');
  }

  farList() { return (this.json.far || []).map((f) => (typeof f === 'string' ? f : f.file)).filter(Boolean); }
  async loadFar(onStep, list = this.farList()) {
    let done = 0;
    await Promise.all(list.map(async (file) => {
      try {
        const o = (await this.glb(file)).scene;
        o.name = file.replace(/^.*\//, '').replace(/\.glb$/, '');
        o.userData.file = file;
        await this.prepare(o, 'far');
        if (this.budget.dropFar) o.traverse((c) => { if (c.isMesh && this.budget.dropFar.test(c.name)) c.visible = false; });
        if (this.mod.bindFar) {
          const b = this.mod.bindFar(o);
          this.farBinds.push(b);
          for (const t of this.tiles.values()) if (t.state === 'live') b.setLoaded(t.key, true);
        }
        this.far.add(o);
      } catch (e) { console.warn('far skipped', file, e); this.stats.errors++; }
      if (onStep) onStep(++done / list.length);
    }));
  }

  updateFar(x, z) { for (const f of this.farBinds) if (f.update) f.update(x, z); }

  dist(t, x, z) {
    const dx = Math.max(t.x0 - x, 0, x - t.x0 - this.size), dz = Math.max(t.z0 - z, 0, z - t.z0 - this.size);
    return Math.hypot(dx, dz);
  }
  tileAt(x, z) { return this.tiles.get(Math.floor(x / this.size) + '_' + Math.floor(z / this.size)); }

  async loadCol(t) {
    if (!t.meta.col) return;
    for (let a = 0; ; a++) {
      try { await this.col.load(t.key); this.stats.bytes += t.meta.colBytes || 0; return; }
      catch (e) { if (a >= 2) throw e; await new Promise((r) => setTimeout(r, 400 * (a + 1))); }
    }
  }

  load(t) {
    if (t.p) return t.p;
    t.state = 'loading'; this.inflight++;
    const g = (t.meta.file ? this.glb(t.meta.file, !!this.eye && this.dist(t, this.eye[0], this.eye[1]) > SHARP) : Promise.resolve({ scene: new THREE.Group() })).then(async (gl) => {
      const o = gl.scene;
      o.name = 'tile_' + t.key; o.userData.tile = t.key;
      await this.prepare(o, 'tile');
      return o;
    });
    t.p = Promise.allSettled([g, this.loadCol(t)]).then(([a, b]) => {
      if (a.status === 'rejected' || b.status === 'rejected') {
        if (a.status === 'fulfilled') disposeTree(a.value);
        this.col.unload(t.key);
        return this.failed(t, a.reason || b.reason);
      }
      return new Promise((res) => {
        this.ready.push(() => { this.integrate(t, a.value); res(); });
        if (this.eager) this.pump(Infinity);
      });
    }).finally(() => { this.inflight--; t.p = null; });
    return t.p;
  }
  failed(t, e) {
    console.warn('tile failed', t.key, e);
    this.stats.errors++; t.fails++; t.state = 'idle'; t.retry = performance.now() + 3000 * t.fails;
  }

  integrate(t, obj) {
    // Geometry lives twice, in script memory and on the GPU.
    let b = (t.meta.colBytes || 0) * 2;
    const small = [], soft = [];
    obj.traverse((o) => {
      if (o.geometry) b += geoBytes(o.geometry) * 2;
      for (const m of mats(o)) for (const k of ['map', 'aoMap', 'lightMap', 'emissiveMap', 'normalMap']) if (m[k] && !isShared(m[k])) { b += texBytes(m[k]); if (m[k].userData.upgrade) soft.push(m[k]); }
      if (o.isMesh && (DETAIL.test(o.name) || (this.budget.sidewalk && o.name === 'sidewalk'))) small.push(o);
    });
    Object.assign(t, { obj, bytes: b, state: 'live', fails: 0, small, soft, near: true });
    if (this.eye) this.cullDetail(t);
    this.root.add(obj);
    for (const f of this.farBinds) f.setLoaded(t.key, true);
    this.stats.loaded++;
  }

  unload(t) {
    if (t.state !== 'live') return;
    this.col.unload(t.key);
    disposeTree(t.obj);
    t.obj = null; t.small = t.soft = null; t.bytes = 0; t.state = 'idle';
    for (const f of this.farBinds) f.setLoaded(t.key, false);
    this.stats.unloaded++;
  }

  pump(n = 1) { while (n-- > 0 && this.ready.length) this.ready.shift()(); }

  async preload(x, z, r, onStep, pin, only) {
    // Keep a destination resident until the car has been moved there.
    if (pin) this.pin = { x, z, until: performance.now() + 15000 };
    const list = only || [...this.tiles.values()].filter((t) => this.dist(t, x, z) <= r).sort((a, b) => this.dist(a, x, z) - this.dist(b, x, z));
    let done = 0, i = 0;
    this.eager = (this.eager || 0) + 1;
    this.pump(Infinity);
    const worker = async () => {
      while (i < list.length) {
        const t = list[i++];
        if (t.state !== 'live') await this.load(t);
        done++; if (onStep) onStep(done / list.length);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    this.eager--;
    return list;
  }

  /** Tiles needed before the first frame: around the car and further out ahead of it. The rest stream in behind the menu. */
  firstTiles(x, z, heading, r = 160) {
    const h = (heading * Math.PI) / 180, ax = x + Math.sin(h) * r * 1.2, az = z - Math.cos(h) * r * 1.2;
    const d = (t) => Math.min(this.dist(t, x, z), this.dist(t, ax, az) + 40);
    return [...this.tiles.values()].filter((t) => d(t) <= r).sort((a, b) => d(a) - d(b));
  }
  cullDetail(t) {
    const d = this.dist(t, this.eye[0], this.eye[1]), lim = this.detail;
    if (t.soft.length && d < SHARP) {
      for (const x of t.soft.splice(0)) { const was = texBytes(x); x.userData.upgrade().then(() => { if (t.obj) t.bytes += texBytes(x) - was; }, () => {}); }
    }
    const near = t.near ? d < lim + 40 : d < lim;
    if (near === t.near) return;
    t.near = near;
    for (const o of t.small) o.visible = near;
  }
  setReach(k) {
    this.detail = this.budget.detail * (0.5 + k / 2);
    this.maxRadius = Math.max(Math.min(this.baseRadius, 220), this.baseRadius * k);
    this.radius = Math.min(this.radius, this.maxRadius);
  }

  /** True while a tile near x, z exists but has not arrived. */
  pending(x, z, r = 4) {
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const t = this.tileAt(x + dx, z + dz);
      if (t && t.state !== 'live' && t.fails < 3) return true;
    }
    return false;
  }

  update(x, z, ax = x, az = z, fx = 0, fz = 0) {
    this.pump(this.fast ? 8 : this.ready.length > 3 ? 2 : 1);
    const now = performance.now();
    if (this.pin && now > this.pin.until) this.pin = null;
    const pin = this.pin, back = this.fast ? 1 : this.budget.back || 1;
    const moved = !this.eye || Math.hypot(x - this.eye[0], z - this.eye[1]) > 20 || this.eyeD !== this.detail;
    if (moved) { this.eye = [x, z]; this.eyeD = this.detail; }
    let live = 0, bytes = 0;
    const want = [], have = [];
    for (const t of this.tiles.values()) {
      let d = Math.min(this.dist(t, x, z), this.dist(t, ax, az));
      // Tiles behind the car count as further away.
      if (back < 1 && d > 120 && (fx || fz)) {
        const cx = t.x0 + this.size / 2 - x, cz = t.z0 + this.size / 2 - z, l = Math.hypot(cx, cz) || 1;
        const behind = Math.max(0, -(cx * fx + cz * fz) / l);
        d /= 1 - (1 - back) * behind;
      }
      if (pin) d = Math.min(d, this.dist(t, pin.x, pin.z) + Math.max(0, this.radius - 130));
      if (t.state === 'live') {
        if (d > this.radius + 100) this.unload(t);
        else { live++; bytes += t.bytes; have.push([d, t]); if (moved) this.cullDetail(t); }
      } else if (t.state === 'idle' && d <= this.radius && now >= t.retry && (t.fails < 5 || d < 50)) want.push([d, t]);
    }
    if (bytes > this.maxBytes) {
      have.sort((a, b) => b[0] - a[0]);
      for (const [d, t] of have) {
        if (bytes <= this.maxBytes || d < 150) break;
        bytes -= t.bytes; live--; this.unload(t);
        this.radius = Math.max(200, Math.min(this.radius, d - 1));
      }
    } else if (bytes < this.maxBytes * 0.7 && this.radius < this.maxRadius) this.radius = Math.min(this.maxRadius, this.radius + 2);
    want.sort((a, b) => a[0] - b[0]);
    for (const [, t] of want) { if (this.inflight >= (this.fast ? 8 : 4)) break; this.load(t); }
    this.stats.tiles = live; this.stats.tileMB = +(bytes / 1e6).toFixed(1); this.stats.queue = want.length + this.inflight;
  }
}
