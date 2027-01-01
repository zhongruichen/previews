import * as THREE from '../vendor/three.js';
import { World, createLoader, fetchBuf } from './world.js';
import { createLook, createSun, createBlobShadow, sunDirFrom } from './look.js';
import { createHud } from './hud.js';
import { createTouch } from './touch.js';
import { createAudio } from './audio.js';
import { pickTier, recall, createGovernor, looksCapped, LADDER } from './quality.js';
import { foldCar, trim, warm } from './shaders.js';
import { budgetFor, limitAddonTextures, shrinkNow, cullCasters, TEX_EDGE } from './budget.js';
import { createTextures } from './textures.js';

const L = window.__lite, C = window.__liteCfg || {};
L.booted = true;
const q = new URLSearchParams(location.search);
const cover = document.getElementById('lite-cover');
const canvas = document.getElementById('c');
const abs = (p) => new URL(p, document.baseURI).href;
const stats = Object.assign(L.stats, { fps: 0, frameMs: 0, scale: 1, pixelRatio: 1, calls: 0, tris: 0, geometries: 0, textures: 0, tiles: 0, tileMB: 0, queue: 0, loaded: 0, unloaded: 0, bytes: 0, errors: 0, addons: {}, loadS: 0, phases: {}, level: 0, programs: 0 });
const mark = (k) => { if (!(k in stats.phases)) stats.phases[k] = Math.round(performance.now()); };
mark('boot');
const state = L.state;

const audio = createAudio();
const has = (n) => (C.addons || []).includes(n) && q.get(n) !== '0' && q.get('addons') !== '0' && !(q.get('nohud') === '1' && (n === 'hud' || n === 'run'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);
const safe = (f, d) => { try { return f(); } catch (e) { console.warn(e); return d; } };

class Fail extends Error { constructor(why, msg, cause) { super(why); this.why = why; this.msg = msg; this.cause = cause; } }
const step = (why, p, msg) => Promise.resolve().then(() => (typeof p === 'function' ? p() : p)).catch((e) => { throw e instanceof Fail ? e : new Fail(why, msg, e); });

// ---- add-ons
const addons = {}, mods = {}, joining = new Set();
const STREAMED = ['props', 'city', 'life'];
const COLLIDERS = ['traffic', ...STREAMED];
const fetchAddon = (name) => {
  if (!mods[name]) { mods[name] = import(abs(`${name}/${name}.js`)); mods[name].catch(() => {}); }
  return mods[name];
};
async function loadAddon(name, ctx, ms = 15000) {
  if (!has(name)) return null;
  stats.addons[name] = 'loading';
  const before = ctx.scene ? new Set(ctx.scene.children) : null;
  let late = false;
  try {
    const job = (async () => {
      const m = await fetchAddon(name);
      const f = m['create' + name[0].toUpperCase() + name.slice(1)] || m.default;
      if (typeof f !== 'function') throw new Error('no factory');
      const c = Object.assign(Object.create(ctx), { base: abs(name + '/'), worldBase: abs('world/') });
      if (ctx.loadTexture) c.loadTexture = (url, o) => ctx.loadTexture(url, Object.assign({ base: c.base }, o));
      const a = await f(c);
      if (!a) throw new Error('empty');
      if (late) { safe(() => a.dispose && a.dispose()); return null; }
      return a;
    })();
    const a = await timeout(job, ms, name);
    addons[name] = a; stats.addons[name] = 'on'; mark(name);
    return a;
  } catch (e) {
    late = true;
    console.warn(name + ' skipped:', e);
    stats.addons[name] = 'failed';
    if (name === 'look' && before) for (const c of [...ctx.scene.children]) if (!before.has(c) && (c.isLight || /^(look|sky|water)/i.test(c.name || ''))) ctx.scene.remove(c);
    return null;
  }
}
function dropAddon(name, e) {
  console.warn(name + ' disabled:', e);
  const a = addons[name]; delete addons[name];
  stats.addons[name] = 'failed'; stats.errors++;
  if (a && a.dispose) safe(() => a.dispose());
}
function call(name, fn, ...args) {
  const a = addons[name];
  if (!a || typeof a[fn] !== 'function' || joining.has(name)) return undefined;
  try { return a[fn](...args); } catch (e) { dropAddon(name, e); return undefined; }
}

// ---- quality
const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
let lostBefore = 0;
try { lostBefore = +(sessionStorage.getItem('sflite.lost') || 0); } catch (e) { /* private */ }
// Comparison shots: ?spot=x,z,heading,y (or a spot id) and ?nohud=1 load everything and hold quality fixed.
const nohud = q.get('nohud') === '1';
const shotMode = nohud || q.has('spot');
const autoStart = shotMode || q.get('auto') === '1';
const saved = recall();
function gpuName() {
  if (!/Android/.test(ua) || q.get('q')) return '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return '';
    const e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
    return n;
  } catch (e) { return ''; }
}
const quality = pickTier({ forced: q.get('q') || (shotMode ? 'high' : ''), lost: lostBefore, ua, mem: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0, gpu: gpuName(), saved });
stats.quality = quality;
const B = budgetFor(quality);
if (q.get('tex') !== 'full') limitAddonTextures(B);
const touchDevice = !nohud && (q.get('touch') === '1' || (q.get('touch') !== '0' && (matchMedia('(pointer:coarse)').matches || /Mobi|Android|iPhone|iPad/.test(ua) || ios)));

// ---- touch
let touch = null;
if (touchDevice) {
  touch = window.__sfTouch && window.__sfTouch.input && window.__sfTouch.on && window.__sfTouch.show ? window.__sfTouch : null;
  if (touch) { try { touch.show(false); if (touch.mount) touch.mount(document.body); touch.show(false); } catch (e) { console.warn(e); touch = null; } }
  if (!touch && q.get('sftouch') !== '0') { touch = createTouch(); touch.mount(document.body); }
} else if (window.__sfTouch) {
  // Keep the desktop page free of touch controls.
  safe(() => window.__sfTouch.show(false));
  delete window.__sfTouch;
}
const showTouch = (on) => { if (touch) safe(() => touch.show(on)); };

// ---- hud
let hud;
const ctx = { THREE, quality, headingUnit: 'deg', pauseButton: !touch, touch: false };
function useBuiltinHud() {
  hud = createHud(Object.assign({}, ctx));
  wireHud();
}
let onPauseAsk = () => {};
function wireHud() {
  if (!hud.on) return;
  safe(() => hud.on('pause', () => onPauseAsk()));
  safe(() => hud.on('sound', (on) => audio.setMuted(!on)));
}
function hudCall(fn, ...a) {
  if (typeof hud[fn] !== 'function') return undefined;
  try { return hud[fn](...a); } catch (e) {
    if (hud.builtin) throw e;
    fallbackHud(e);
    return typeof hud[fn] === 'function' ? hud[fn](...a) : undefined;
  }
}
function fallbackHud(e) {
  dropAddon('hud', e);
  useBuiltinHud();
  if (state.phase === 'play') hud.show();
}
const progress = (f, t) => { state.progress = f; hudCall('loading', Math.max(f, progress.f || 0), t); progress.f = Math.max(f, progress.f || 0); };

// ---- keyboard and gamepad
const keys = new Set();
const input = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
let kSteer = 0;
const K = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], hb: ['Space'] };
const held = (k) => K[k].some((c) => keys.has(c));
function readInput(dt) {
  const t = (touch && touch.input) || idle;
  const target = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
  const rate = (target === 0 || target * kSteer < 0 ? 6 : 3.5) * dt;
  kSteer += Math.max(-rate, Math.min(rate, target - kSteer));
  let th = Math.max(+t.throttle || 0, held('up') ? 1 : 0), br = Math.max(+t.brake || 0, held('down') ? 1 : 0);
  let hb = Math.max(+t.handbrake || 0, held('hb') ? 1 : 0), st = (+t.steer || 0) + kSteer;
  const pads = navigator.getGamepads ? safe(() => navigator.getGamepads(), []) : [];
  for (const p of pads || []) {
    if (!p || !p.connected || p.mapping !== 'standard') continue;
    const ax = p.axes[0] || 0, b = (i) => (p.buttons[i] ? p.buttons[i].value : 0);
    if (Math.abs(ax) > 0.12) st += ax;
    th = Math.max(th, b(7)); br = Math.max(br, b(6)); hb = Math.max(hb, b(0));
  }
  if (L.input) { th = L.input.throttle || 0; br = L.input.brake || 0; st = L.input.steer || 0; hb = L.input.handbrake || 0; }
  input.throttle = th; input.brake = br; input.handbrake = hb; input.steer = Math.max(-1, Math.min(1, st));
  return input;
}

// ---- resolution
function createScaler(renderer, onResize) {
  const dpr = window.devicePixelRatio || 1;
  const fixed = +q.get('pr') || 0;
  const [cap, px] = { low: [1.25, 0.8e6], mid: [1.75, 1.4e6], high: [2, 2e6] }[quality] || [1.75, 1.4e6];
  let k = 1;
  const apply = () => {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    // Bound the pixel count so tablets don't render far more than phones.
    const max = Math.max(0.75, Math.min(dpr, cap, Math.sqrt(px / (w * h))));
    const scale = fixed || Math.max(Math.min(max, 0.6), max * k);
    renderer.setPixelRatio(scale); renderer.setSize(w, h, false);
    stats.pixelRatio = +scale.toFixed(2); stats.scale = +(scale / max).toFixed(2);
    onResize(w, h);
  };
  apply();
  return { apply, fixed: !!fixed, set(v) { if (v !== k) { k = v; apply(); } } };
}

// Frame cadence while nothing is drawn yet, to spot a 30 Hz cap such as iOS Low Power Mode.
const idleFrames = [];
(function probe(prev) {
  if (idleFrames.length > 40 || L.ready) return;
  requestAnimationFrame((t) => { if (prev) idleFrames.push((t - prev) / 1000); probe(t); });
})(0);

async function boot() {
  const t0 = performance.now();
  const worldBase = abs('world/');
  const jsonP = fetchBuf(worldBase + 'world.json').then((b) => JSON.parse(new TextDecoder().decode(b)));
  jsonP.catch(() => {});
  const driveP = import(abs('drive/drive.js'));
  driveP.catch(() => {});
  const colP = import(worldBase + (C.collide || 'collide.js'));
  colP.catch(() => {});
  for (const n of ['look', 'run']) if (has(n)) fetchAddon(n);

  hud = await loadAddon('hud', ctx, 6000);
  if (hud && ['loading', 'menu', 'update', 'pause'].every((f) => typeof hud[f] === 'function')) wireHud();
  else { if (hud) dropAddon('hud', new Error('incomplete hud')); useBuiltinHud(); }
  progress(0.03, 'Starting');
  cover.hidden = true;
  mark('hud');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: q.has('aa') ? q.get('aa') === '1' : quality !== 'low', powerPreference: 'high-performance', stencil: false });
    // Reading back every shader log stalls the pipeline on phones.
    renderer.debug.checkShaderErrors = q.has('debug');
  } catch (e) { throw new Fail('webgl', 'This browser could not start 3D graphics (WebGL 2).', e); }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 30000);
  let dirty = true;
  const scaler = createScaler(renderer, (w, h) => { camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; });
  addEventListener('resize', () => scaler.apply());
  addEventListener('orientationchange', () => setTimeout(() => scaler.apply(), 250));

  // ---- context loss
  let lost = false, lostT = 0, onRestore = () => {};
  const lostCover = (msg, btn) => {
    cover.hidden = false; cover.innerHTML = '<b><i>SF</i> RACING</b><div></div>';
    cover.children[1].textContent = msg;
    if (btn) { const b = document.createElement('button'); b.textContent = 'Reload'; b.onclick = () => location.reload(); cover.appendChild(b); }
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true; state.lost = true; stats.lost = (stats.lost || 0) + 1;
    L.beacon('lost');
    try { sessionStorage.setItem('sflite.lost', String(lostBefore + 1)); } catch (err) { /* private */ }
    showTouch(false); audio.hold(true); keys.clear();
    lostCover('Restoring graphics…');
    clearTimeout(lostT);
    lostT = setTimeout(() => lostCover('Graphics stopped. Reload to keep driving.', true), 5000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(lostT); lost = false; state.lost = false; cover.hidden = true;
    safe(() => onRestore());
    scaler.apply(); dirty = true;
    if (state.phase === 'play') { audio.hold(false); onPauseAsk(); }
  });

  progress(0.08, 'Loading the map');
  const json = await step('world', jsonP);
  const mod = await step('collide', (json.collide || 'collide.js') === (C.collide || 'collide.js') ? colP : import(new URL(json.collide || 'collide.js', worldBase).href));
  mark('json');
  let spawn = Object.assign({ x: 1249, y: 3.6, z: -2442, heading: 260.5 }, json.spawn);
  const sp = q.get('spawn') && (json.spawns || []).find((s) => s.id === q.get('spawn'));
  if (sp) spawn = Object.assign({}, sp);
  const at = q.get('spot') || q.get('pos');
  if (at) {
    const named = (C.spots || []).concat(json.spawns || []).find((s) => s.id === at);
    const [x, z, h, y] = at.split(',').map((v) => (v.trim() === '' ? NaN : Number(v)));
    if (named) spawn = Object.assign({}, named);
    else if (isFinite(x) && isFinite(z)) spawn = { x, z, heading: h || 0, y: isFinite(y) ? y : undefined };
  }

  const textures = createTextures(renderer, abs('vendor/'), { aniso: quality === 'low' ? 2 : 4 });
  const loader = createLoader(renderer, abs('vendor/'), q.get('tex') === 'full' ? {} : B.tex, textures);
  const world = new World({ json, base: worldBase, scene, loader, stats, quality, mod });
  if (+q.get('radius')) world.radius = world.maxRadius = world.baseRadius = +q.get('radius');
  const sun = createSun(scene, json.sky || {});
  const sunDir = sunDirFrom(json.sky || {});

  const api = {
    groundAt: (x, z, y) => world.col.groundAt(x, z, y),
    collide(x, y, z, r) {
      let c = world.col.collide(x, y, z, r);
      for (const n of COLLIDERS) {
        const o = call(n, 'collide', c ? c.x : x, y, c ? c.z : z, r);
        if (o && o.hit !== false) c = c ? Object.assign({}, o, world.col.collide(o.x, y, o.z, r) || {}) : o;
      }
      return c;
    },
    collideStatic: (x, y, z, r) => world.col.collide(x, y, z, r),
    has: (x, z) => (world.col.has ? world.col.has(x, z) : !!world.col.groundAt(x, z)),
    spawn, spawns: json.spawns || [], bounds: json.bounds, json, worldJson: json, base: worldBase,
    waterLevel: (json.water && json.water.level) ?? 0.969,
    load: (x, z, r = 150) => world.preload(x, z, r, null, true),
    tiles: world.root, far: world.far,
  };
  // Add-ons query the static world only, so traffic never collides with itself.
  let rung = LADDER[0];
  // Add-ons query the static world only, so traffic never collides with itself.
  // `tiles` reports no shadow receivers once shadows are switched off, so add-ons fall back to blob shadows.
  const tilesView = { isObject3D: true, traverse(f) { if (rung.shadow === 2 || !adaptive) world.root.traverse(f); }, get children() { return world.root.children; } };
  const staticApi = Object.assign({}, api, { collide: api.collideStatic });
  const adaptive = !scaler.fixed && !shotMode && q.get('adapt') !== '0';
  Object.assign(ctx, { renderer, scene, camera, sun, sunDir, world: staticApi, worldJson: json, loader: loader.loader, gltfLoader: loader.loader, drawDistance: world.baseRadius, lookAdaptive: false,
    ktx2: textures.ktx2, loadTexture: textures.loadTexture, texBudget: TEX_EDGE[quality] || 2048 });
  if (B.traffic) ctx.trafficCount = B.traffic;
  if (B.life) ctx.lifeCount = B.life;
  hudCall('attach', { worldJson: json, renderer, scene, camera, world: staticApi });

  // ---- look
  camera.position.set(spawn.x, (spawn.y || 0) + 3, spawn.z); camera.updateMatrixWorld();
  const shadowMode = q.get('shadows') || 'auto';
  if (shadowMode === '0' || shadowMode === 'blob') ctx.lookShadows = false;
  world.receiveShadow = shadowMode === 'map';
  world.fast = shotMode;
  let look = null;
  const builtinLook = () => {
    scene.fog = null; scene.background = null; scene.environment = null;
    if (!sun.parent) scene.add(sun, sun.target);
    sun.target.position.set(0, 0, 0); sun.position.copy(sunDir).multiplyScalar(500);
    look = ctx.look = createLook(ctx);
  };
  const fold = q.get('fold') !== '0';
  const lookFailed = (e) => { dropAddon('look', e); builtinLook(); world.reapply(); };
  world.apply = (o, kind) => {
    if (look.applyTo) {
      try { look.applyTo(o, kind); } catch (e) {
        if (look.builtin) throw e;
        lookFailed(e); look.applyTo(o, kind);
      }
    }
    if (fold) safe(() => trim(o));
  };
  const dress = (o, kind) => {
    if (!o) return;
    // Fold first: the look wraps whatever shader patch the car materials carry.
    if (fold && kind === 'car') safe(() => foldCar(o));
    if (!look.builtin && look.applyTo) safe(() => look.applyTo(o, kind));
    if (fold && kind !== 'car') safe(() => trim(o));
  };
  const trimLook = () => {
    if (B.shadow && sun.castShadow && sun.shadow.mapSize.x > B.shadow) {
      const k = sun.shadow.mapSize.x / B.shadow;
      sun.shadow.mapSize.set(B.shadow, B.shadow);
      sun.shadow.normalBias *= Math.min(k, 1.6);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      renderer.shadowMap.needsUpdate = true;
    }
    if (B.tex.sky && q.get('tex') !== 'full' && look.sky) safe(() => look.sky.traverse((o) => {
      const u = o.material && o.material.uniforms;
      if (u) for (const n in u) if (u[n].value && u[n].value.isTexture) shrinkNow(u[n].value, B.tex.sky);
    }));
  };
  // Downloads start together; tiles wait for the look only before their materials are set up.
  world.gate = loadAddon('look', ctx).then((l) => { look = l; if (!look) builtinLook(); ctx.look = look; trimLook(); world.gate = null; });

  // ---- world + car
  let pf = 0, pt = 0, pc = 0;
  const tick = () => progress(0.12 + 0.68 * (pf * 0.25 + pt * 0.55 + pc * 0.2), 'Loading the city');
  tick();
  const lastCar = safe(() => localStorage.getItem('sflite.car'));
  const carP = step('drive', async () => {
    const dm = await driveP;
    const ids = Array.isArray(dm.cars) ? dm.cars : [];
    const car = q.get('car') || (ids.includes(lastCar) ? lastCar : undefined);
    const d = await (dm.createDrive || dm.default)({ THREE, scene, camera, world: api, base: abs('drive/'), renderer, spawn, quality, worldJson: json, car });
    if (!d || !d.update || !d.state) throw new Fail('drive');
    pc = 1; tick(); mark('drive');
    return [dm, d];
  });
  carP.catch(() => {});
  world.eye = [spawn.x, spawn.z];
  const first = shotMode ? null : world.firstTiles(spawn.x, spawn.z, spawn.heading, quality === 'low' ? 100 : 160);
  await Promise.all([
    world.gate,
    world.loadFar((f) => { pf = f; tick(); }),
    world.preload(spawn.x, spawn.z, Math.min(world.radius, 700), (f) => { pt = f; tick(); }, false, first),
  ]);
  mark('world');
  const home = world.tileAt(spawn.x, spawn.z);
  if (!home || home.state !== 'live') throw new Fail('tiles', "The city couldn't be downloaded. Check your connection and try again.");
  const g = world.col.groundAt(spawn.x, spawn.z, spawn.y);
  if (g) spawn.y = g.y;

  progress(0.82, 'Getting your car');
  const [dm, drive] = await carP;
  if (drive.object && !drive.object.parent) scene.add(drive.object);
  const S = () => drive.state;
  const place = async (x, z, h, y) => {
    await world.preload(x, z, 120, null, true);
    await drive.reset(x, z, h, y);
    settle();
  };
  await step('drive', () => drive.reset(spawn.x, spawn.z, spawn.heading, spawn.y));
  audio.attach(drive.audio);

  let blob = null;
  // The real car carries its own contact shadow.
  const ownShadow = () => shadowMode === 'auto' && (C.drive === 'real' || (renderer.shadowMap.enabled && sun.castShadow));
  const setupShadow = () => {
    if (blob) { blob.dispose(); blob = null; }
    if (shadowMode === 'map') {
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
      sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 300 });
      sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
      if (drive.object) drive.object.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    } else if (shadowMode !== '0' && !ownShadow()) { blob = createBlobShadow(scene, api, sunDir); blob.fit(drive.object); }
  };
  const carChanged = () => {
    if (drive.object && !drive.object.parent) scene.add(drive.object);
    dress(drive.object, 'car');
    setupShadow(); dirty = true;
  };
  function settle() { safe(() => drive.update(1 / 60, idle)); dirty = true; }
  settle();
  carChanged();

  // Reflection maps rendered on the GPU do not survive a lost context, so the look is rebuilt.
  onRestore = async () => {
    if (look.builtin) { look.dispose(); look = ctx.look = createLook(ctx); return; }
    const old = look; delete addons.look;
    look = { update() {}, applyTo() {} };
    safe(() => old.dispose());
    const n = await loadAddon('look', ctx);
    if (n) { look = ctx.look = n; trimLook(); world.reapply(); dress(drive.object, 'car'); dressAll(); } else { builtinLook(); world.reapply(); }
    applyRung(rung);
    dirty = true;
  };

  ctx.drive = drive;
  const carPos = new THREE.Vector3(S().x, S().y, S().z);
  const dressed = [];
  const dressAll = () => { for (const [o, k] of dressed) dress(o, k); };
  const cars = drive.cars || drive.carIds || dm.cars || dm.CARS;
  const carList = Array.isArray(cars) ? cars : cars && typeof cars === 'object' ? Object.keys(cars) : null;
  const curCar = () => { const c = drive.car ?? drive.carId ?? S().car ?? S().carId; return c && typeof c === 'object' ? c.id : c; };
  const hudCars = !drive.setCar ? [curCar() || 'roadster26'] : carList && carList.length ? carList : undefined;
  // ---- timed run. The client owns it when run/ is shipped; otherwise the HUD may host its own copy.
  const rawUpdate = drive.update;
  const run = await loadAddon('run', Object.assign(Object.create(ctx), { hud, place }), 8000);
  const selfGated = drive.update !== rawUpdate;
  const extra = run ? { run } : q.get('run') === '0' ? { run: false } : {};
  hudCall('attach', Object.assign({ drive, cars: hudCars, place }, extra));
  const runHosted = () => !!run && !hud.builtin && safe(() => hud.run) === run;
  const theRun = () => addons.run || safe(() => hud.run) || null;
  const startRun = (id) => { if (addons.run) Promise.resolve().then(() => addons.run && addons.run.start(id)).catch((e) => console.warn(e)); };

  // ---- streamed add-ons and traffic. They load alongside shader warm-up and join when ready.
  let gov = null;
  const join = async (name, kind) => {
    if (!has(name)) return null;
    joining.add(name);
    const known = new Set(scene.children);
    const c2 = name === 'props' && adaptive ? Object.assign(Object.create(ctx), { world: Object.assign({}, staticApi, { tiles: tilesView }) }) : ctx;
    const a = await loadAddon(name, c2, shotMode ? 90000 : 45000);
    if (!a) { joining.delete(name); return null; }
    const o = a.object || a.group || a.root || a.mesh;
    const roots = o && o.isObject3D ? [o] : [];
    for (const c of scene.children) if (!known.has(c) && !roots.includes(c) && c.name && c.name.includes(name)) roots.push(c);
    try {
      if (name === 'traffic') a.update && a.update(0.016); else a.update && a.update(0.016, carPos);
    } catch (e) { joining.delete(name); dropAddon(name, e); return null; }
    if (o && o.isObject3D) { dressed.push([o, kind]); dress(o, kind); }
    // People are small and many; their contact shadows carry them on mid.
    if (name === 'life' && quality === 'mid' && o && o.traverse) o.traverse((c) => { if (c.isMesh) { c.userData.castShadow = false; c.castShadow = false; } });
    if (fold) for (const c of roots) safe(() => trim(c));
    if (warmed) {
      // Link their programs out of sight so joining doesn't freeze the road.
      const vis = roots.map((c) => c.visible);
      const job = Promise.all(roots.map((c) => warm(renderer, c, camera, scene, { budget: 4000, hidden: true })));
      roots.forEach((c) => (c.visible = false));
      await job.catch(() => {});
      roots.forEach((c, i) => (c.visible = vis[i]));
    }
    joining.delete(name);
    if (name === 'traffic' && a.roads) safe(() => { const p = hudCall('setMap', a.roads); if (p && p.catch) p.catch(() => {}); });
    applyRung(rung);
    if (gov) gov.settle(1);
    dirty = true;
    return a;
  };
  let warmed = false;

  // ---- adaptive quality
  const culled = new Set();
  // When the bake left buildings out for the city add-on to supply, that add-on is part of the world.
  const needCity = Array.isArray(json.cityDropped) && json.cityDropped.length > 0 && has('city');
  const cityK = needCity ? Math.max(B.city, quality === 'low' ? 0.6 : 1) : B.city;
  function applyRung(st) {
    rung = st;
    if (addons.city && addons.city.setDetail && (cityK < 1 || adaptive)) safe(() => addons.city.setDetail(Math.max(0.4, cityK * st.reach)));
    if (!adaptive) return;
    scaler.set(st.res);
    world.setReach(st.reach);
    if (look.setShadows && look.shadowLevel !== st.shadow && !(ctx.lookShadows === false)) safe(() => look.setShadows(st.shadow));
    stats.shadows = look.shadowLevel ?? 0;
    for (const n of COLLIDERS) {
      const a = addons[n];
      if (n !== 'city' && a && typeof a.setDetail === 'function') safe(() => a.setDetail(st.reach));
    }
    if (st.reach >= 1 && !B.cells) { for (const o of culled) o.visible = true; culled.clear(); }
  }
  // On lower rungs, hide far cells of streamed add-ons that don't scale themselves.
  const cullV = new THREE.Vector3();
  function cull() {
    if (B.cells && renderer.shadowMap.enabled && sun.castShadow) {
      const c = sun.shadow.camera, reach = (c.right || 40) * 1.2 + 10;
      cullCasters(world.far, sun.target.position.x, sun.target.position.z, reach);
      if (addons.city && addons.city.object) cullCasters(addons.city.object, sun.target.position.x, sun.target.position.z, reach);
    }
    const k = adaptive ? rung.reach : 1;
    if (k >= 1 && !B.cells) return;
    const lim = B.cells ? B.cells * (0.4 + 0.6 * k) : 120 + 420 * k * k;
    for (const n of STREAMED) {
      const a = addons[n], root = a && !a.setDetail && a.object;
      if (!root || !root.children) continue;
      for (const o of root.children) {
        if (!o.isMesh || o.isInstancedMesh || !o.frustumCulled) continue;
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        const bs = g.boundingSphere; if (!bs || bs.radius > 400) continue;
        cullV.copy(bs.center).applyMatrix4(o.matrixWorld);
        const far = Math.hypot(cullV.x - carPos.x, cullV.z - carPos.z) - bs.radius > lim;
        if (far && o.visible) { o.visible = false; culled.add(o); }
        else if (!far && culled.has(o)) { o.visible = true; culled.delete(o); }
      }
    }
    if (culled.size > 2000) for (const o of culled) if (!o.parent) culled.delete(o);
  }

  progress(0.86, 'Almost there');
  const cityP = join('city', 'city');
  const extras = Promise.all([cityP, ...STREAMED.filter((n) => n !== 'city').map((n) => join(n, 'prop')), join('traffic', 'traffic')]);
  L.extras = extras;

  // ---- first frame
  const frameWorld = (dt) => {
    const s = S();
    carPos.set(s.x, s.y, s.z);
    world.updateFar(camera.position.x, camera.position.z);
    if (look.update) {
      try { look.update(dt); } catch (e) {
        if (look.builtin) throw e;
        lookFailed(e);
      }
    }
    if (shadowMode === 'map') { sun.target.position.copy(carPos); sun.position.copy(carPos).addScaledVector(sunDir, 150); }
    if (blob) { if (drive.object) drive.object.updateMatrixWorld(); blob.update(drive.object, s); }
  };
  frameWorld(0);
  if (adaptive) {
    const start = saved && saved.tier === quality ? saved.level || 0 : 0;
    gov = createGovernor({ tier: quality, start, persist: !q.get('q') && !lostBefore, capped: looksCapped(idleFrames.slice(-20)), apply: (st, l) => { stats.level = l; applyRung(st); } });
    stats.level = gov.level;
    applyRung(gov.step());
  }
  const warmP = warm(renderer, scene, camera, scene, { budget: 10000 }).catch(() => {}).then(() => mark('compile'));
  // Give the extras a moment; whatever is late joins behind the menu or on the road.
  await Promise.race([extras, sleep(shotMode ? 90000 : q.has('wait') ? +q.get('wait') : 1500)]);
  if (needCity) await Promise.race([cityP, sleep(6000)]);
  await warmP;
  progress(0.96, 'Almost there');
  frameWorld(0);
  for (const n of STREAMED) call(n, 'update', 0.016, carPos);
  call('traffic', 'update', 0.016);
  renderer.render(scene, camera);
  warmed = true;
  mark('frame');
  stats.programs = renderer.info.programs.length;

  // ---- controls
  let busy = false, paused = false;
  const guard = async (f) => { if (busy) return; busy = true; try { await f(); } catch (e) { console.warn(e); stats.errors++; } busy = false; dirty = true; };
  const reset = () => {
    const r = theRun();
    if (r && r.active && r.recover && !selfGated) return Promise.resolve().then(() => r.recover()).catch((e) => console.warn(e));
    return guard(async () => { await drive.reset(); settle(); });
  };
  const nextCam = () => { safe(() => drive.nextCamera && drive.nextCamera()); dirty = true; };
  const setCar = (id) => (id && drive.setCar && id !== curCar() ? guard(async () => { await drive.setCar(id); audio.attach(drive.audio); settle(); carChanged(); if (gov) gov.settle(1); }) : null);

  async function pause() {
    if (state.phase !== 'play' || paused) return;
    paused = true; state.phase = 'paused'; showTouch(false); keys.clear(); kSteer = 0; audio.hold(true);
    let r;
    try { r = await hud.pause(); } catch (e) { if (!hud.builtin) { fallbackHud(e); r = await hud.pause(); } }
    r = typeof r === 'string' ? { action: r } : r || {};
    if (typeof r.sound === 'boolean') audio.setMuted(!r.sound);
    if (r.action === 'reset') await reset();
    else if (r.action === 'home' || r.action === 'restart') await guard(() => place(spawn.x, spawn.z, spawn.heading, spawn.y));
    else if (r.action === 'car') await setCar(r.car);
    if (addons.run && !runHosted()) {
      if (r.mode === 'run') startRun();
      else if (r.mode === 'quit') call('run', 'stop');
    }
    paused = false;
    if (state.phase !== 'paused') return;
    state.phase = 'play'; last = performance.now(); if (gov) gov.settle();
    if (!lost) { audio.hold(false); showTouch(true); }
  }
  onPauseAsk = pause;
  if (touch) { touch.on('camera', nextCam); touch.on('reset', reset); touch.on('pause', pause); }
  addEventListener('keydown', (e) => {
    if (state.phase !== 'play') return;
    keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyC' || e.code === 'KeyV') nextCam();
    if (e.code === 'KeyR') reset();
    if (!hud.on && (e.code === 'Escape' || e.code === 'KeyP')) pause();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { keys.clear(); pause(); audio.sync(); } else { last = performance.now(); audio.sync(); }
  });

  // ---- loop
  let last = performance.now(), fAcc = 0, fN = 0, played = 0, playedF = 0, safeT = 0, airT = 0, safePose = null, waiting = 0;
  const dbg = q.get('debug') ? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'lite-dbg' })) : null;
  let errRun = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    if (lost || document.hidden) return;
    const dt = Math.min(raw, 0.1);
    try {
      const s = S();
      const live = state.phase === 'play' && !hud.paused && !hud.blocked;
      if (state.phase === 'play' && touch && typeof touch.visible === 'boolean' && touch.visible !== live) showTouch(live);
      if (state.phase === 'play') audio.hold(!live);
      const hr = ((s.heading || 0) * Math.PI) / 180, ahead = Math.min(250, Math.max(0, (s.speed || 0) * 4));
      world.update(s.x, s.z, s.x + Math.sin(hr) * ahead, s.z - Math.cos(hr) * ahead, Math.sin(hr), -Math.cos(hr));
      if (live && !busy) {
        if (world.pending(s.x, s.z, 6)) {
          waiting += raw;
          if (waiting > 0.5 && !state.waiting) { state.waiting = true; hudCall('toast', 'Loading the road ahead'); }
        } else {
          waiting = 0; state.waiting = false;
          const inp = readInput(dt);
          drive.update(dt, !selfGated && addons.run && addons.run.hold ? idle : inp);
          call('traffic', 'update', dt);
          // Fell out of the world: go back to the last good spot.
          const n = S(), gr = api.groundAt(n.x, n.z, n.y + 0.5);
          if (!isFinite(n.x + n.y + n.z) || (gr && n.y < gr.y - 8)) { airT = 99; }
          else if (!gr) airT += dt; else airT = 0;
          if (airT > 2.5) { airT = 0; const p = safePose || spawn; guard(() => place(p.x, p.z, p.heading, p.y)); }
          else if (gr && (safeT += dt) > 2 && Math.abs(n.y - gr.y) < 1.5) { safeT = 0; safePose = { x: n.x, y: n.y, z: n.z, heading: n.heading }; }
        }
        played += Math.min(raw, 1); playedF++;
        if (played >= 30) L.beacon('play', Math.round(playedF / played));
        if (gov && !state.waiting) { gov.sample(raw); stats.capped = gov.capped; }
      }
      if (live) { call('run', 'update', dt); hudCall('update', S()); }
      const due = live ? !(gov && gov.probing) : dirty || ((stats.queue || state.phase === 'menu') && now - (frame.idle || 0) > 250) || now - (frame.idle || 0) > 1000;
      if (due) {
        const gap = (now - (frame.idle || now)) / 1000;
        frame.idle = now; dirty = false;
        frameWorld(live ? dt : 0);
        for (const n of STREAMED) call(n, 'update', live ? dt : Math.min(gap, 1), carPos);
        if ((frame.n = (frame.n || 0) + 1) % 10 === 0) cull();
        renderer.render(scene, camera);
        const i = renderer.info;
        stats.calls = i.render.calls; stats.tris = i.render.triangles; stats.geometries = i.memory.geometries; stats.textures = i.memory.textures;
      }
      const n = S();
      state.x = n.x; state.y = n.y; state.z = n.z; state.heading = n.heading; state.speed = n.speed; state.kmh = n.kmh;
      fAcc += raw; fN++;
      if (fAcc >= 1) {
        stats.fps = +(fN / fAcc).toFixed(1); stats.frameMs = +((fAcc / fN) * 1000).toFixed(1); fAcc = 0; fN = 0;
        stats.audio = audio.state; stats.programs = renderer.info.programs.length;
        if (performance.memory) stats.heapMB = Math.round(performance.memory.usedJSHeapSize / 1e6);
        if (dbg) dbg.textContent = `${stats.fps}fps ${quality}/${stats.level}${stats.capped ? 'c' : ''} pr${stats.pixelRatio} ${stats.calls}dc ${Math.round(stats.tris / 1000)}k ${stats.tiles}t ${stats.tileMB}MB ${Math.round(n.x)},${Math.round(n.z)}`;
      }
      errRun = 0;
    } catch (e) {
      stats.errors++;
      if (errRun++ === 0) console.error(e);
      if (errRun > 30) { state.phase = 'failed'; showTouch(false); fail('runtime', e); throw e; }
    }
  }

  Object.assign(L, { drive, world: api, streamer: world, renderer, scene, camera, addons, THREE, teleport: place, pause, reset, governor: gov });
  Object.defineProperty(L, 'hud', { get: () => hud, configurable: true });

  stats.loadS = +(performance.now() / 1000).toFixed(1);
  stats.bootS = +((performance.now() - t0) / 1000).toFixed(1);
  progress(1, 'Ready');
  state.phase = 'menu';
  L.ready = true;
  L.beacon('ready', Math.max(1, Math.round(performance.now() / 1000)));
  requestAnimationFrame((t) => { last = t; frame(t); });

  let r = {};
  const onStart = () => { audio.setMuted(hud.sound === false); audio.unlock(); };
  if (nohud) {
    hudCall('hide');
    const st = document.createElement('style'); st.textContent = 'body>*:not(#c):not(#lite-cover):not(#lite-dbg){display:none!important}'; document.head.appendChild(st);
  } else if (autoStart) hudCall('show');
  else {
    const opts = { onStart, cars: hudCars };
    try { r = (await hud.menu(opts)) || {}; } catch (e) { if (hud.builtin) throw e; fallbackHud(e); r = await hud.menu(opts); }
  }
  if (typeof r.sound === 'boolean') audio.setMuted(!r.sound);
  if (r.car) await setCar(r.car);
  state.phase = 'play'; last = performance.now(); dirty = true;
  showTouch(true);
  hudCall('update', S());
  const mode = q.get('run') || (runHosted() ? null : r.mode);
  if (mode && mode !== '0' && addons.run && !addons.run.active) startRun(mode === 'run' || mode === '1' ? undefined : mode);
  // `settled` turns true once every add-on and nearby tile is in, for screenshot scripts.
  L.settled = false;
  extras.then(async () => {
    for (let i = 0, calm = 0; i < 300 && calm < 5; i++) { await sleep(200); calm = stats.queue ? 0 : calm + 1; }
    await Promise.all(Object.values(addons).map((a) => a && a.ready && a.ready.then && Promise.race([a.ready, sleep(20000)]).catch(() => {})));
    L.settled = true; mark('settled');
  });
}

function fail(why, e, msg) {
  console.error('lite failed:', why, e);
  if (hud && typeof hud.error === 'function' && why !== 'webgl') {
    try {
      L.beacon('fail', why); L.ready = false; state.phase = 'failed'; state.error = why;
      cover.hidden = true;
      hud.error(msg || "The game couldn't load. Check your connection and try again.");
      return;
    } catch (err) { /* use the plain cover */ }
  }
  L.fail(why, msg);
}

// Unexpected boot errors carry a few words of their cause in the beacon.
const bootWhy = (e) => ('boot_' + String((e && e.message) || e || '').replace(/webgl|runtime/gi, 'gl').replace(/[^A-Za-z0-9]+/g, '_')).slice(0, 40);
boot().catch((e) => fail((e && e.why) || bootWhy(e), (e && e.cause) || e, e && e.msg));
