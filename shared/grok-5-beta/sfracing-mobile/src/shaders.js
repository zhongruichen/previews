// Fewer shader programs and non-blocking warm-up. Phones, iPhones above all, spend a long time linking each variant.
import * as THREE from '../vendor/three.js';

const own = (m) => Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
const each = (root, f) => root.traverse((o) => { if (o.material && o.geometry) for (const m of [].concat(o.material)) if (m) f(m, o); });
const done = new WeakSet();

let white;
function whiteTex() {
  if (!white) {
    white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    white.colorSpace = THREE.SRGBColorSpace; white.needsUpdate = true; white.userData.shared = true;
  }
  return white;
}

// Shared depth materials for opaque casters. three otherwise copies each caster's map into another variant.
const depths = {};
const FLIP = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
function shareDepth(o, m) {
  if (!o.isMesh || o.customDepthMaterial || Array.isArray(o.material) || m.alphaTest > 0 || m.alphaMap || m.displacementMap || m.alphaToCoverage || o.isSkinnedMesh) return;
  if (own(m) && !m.userData.look && !m.userData.liteFold) return;
  const side = m.shadowSide ?? FLIP[m.side];
  if (!depths[side]) { depths[side] = new THREE.MeshDepthMaterial(); depths[side].shadowSide = side; }
  o.customDepthMaterial = depths[side];
}

function probe(m, lib) {
  const L = THREE.ShaderLib[lib];
  const s = { uniforms: {}, vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, defines: {}, shaderType: L.name };
  m.onBeforeCompile(s, null);
  return s;
}

const NUM = /(?<![\w.])-?\d+\.\d+(?![\w.])/g;

/**
 * Lifts numeric literals that follow `anchor` into a uniform, so materials whose patches differ only in those numbers share a program.
 * Returns false and leaves the material alone when the patch has another shape.
 */
function lift(m, lib, anchor, count, tag) {
  let s;
  try { s = probe(m, lib); } catch (e) { return false; }
  const L = THREE.ShaderLib[lib];
  if (s.vertexShader !== L.vertexShader) return false;
  const i = s.fragmentShader.indexOf(anchor);
  if (i < 0) return false;
  const j = i + anchor.length;
  const tail = s.fragmentShader.slice(j, j + 200);
  const end = tail.indexOf('#include');
  const seg = end < 0 ? tail : tail.slice(0, end);
  const nums = seg.match(NUM);
  if (!nums || nums.length !== count) return false;
  let k = 0;
  const body = seg.replace(NUM, () => `uLiteK.${'xyzw'[k++]}`);
  const frag = (s.fragmentShader.slice(0, j) + body + s.fragmentShader.slice(j + seg.length)).replace('#include <common>', '#include <common>\nuniform vec4 uLiteK;');
  const v = new THREE.Vector4(1, 1, 1, 1);
  nums.forEach((n, q) => v.setComponent(q, +n));
  const key = tag + ':' + hash(frag);
  const extra = s.uniforms;
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, extra); sh.uniforms.uLiteK = { value: v }; sh.fragmentShader = frag; };
  m.customProgramCacheKey = () => key;
  return true;
}
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

const PLAIN_END = '#include <lights_fragment_end>';
const PLAIN_FRAG = THREE.ShaderLib.standard.fragmentShader
  .replace(PLAIN_END, `${PLAIN_END}\n      reflectedLight.indirectSpecular *= uLiteK.x; reflectedLight.directSpecular *= uLiteK.y; reflectedLight.directDiffuse *= uLiteK.z;`)
  .replace('#include <common>', '#include <common>\nuniform vec4 uLiteK;');
const PLAIN_KEY = 'lite-car:' + hash(PLAIN_FRAG);
const EXTRA_MAPS = ['normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'clearcoatMap'];

/** Folds the car's PBR materials into one standard and one clearcoat program. */
// Cars that finish their own materials (an `occ` attribute or custom patches) are left exactly as built.
const finished = (root) => {
  let f = false;
  each(root, (m, o) => {
    if (o.geometry.attributes.occ || m.userData.noFold || m.userData.lookKeep) f = true;
    else if (m.isMeshStandardMaterial && own(m) && !m.userData.liteFold && !m.userData.look && !/^soft[\d.]+$/.test(m.customProgramCacheKey())) f = true;
  });
  return f;
};

export function foldCar(root) {
  if (!root || finished(root)) return;
  const users = new Map();
  each(root, (m, o) => { if (!users.has(m)) users.set(m, []); users.get(m).push(o); });
  for (const [m, objs] of users) {
    if (done.has(m)) continue;
    done.add(m);
    if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true;
    if (!m.isMeshStandardMaterial || m.userData.look || m.transparent || m.alphaTest > 0 || m.flatShading || EXTRA_MAPS.some((k) => m[k])) continue;
    if (objs.some((o) => o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.normal)) continue;
    if (own(m)) {
      if (!lift(m, 'standard', PLAIN_END, 3, 'lite-car')) continue;
    } else {
      const v = new THREE.Vector4(1, 1, 1, 1);
      m.onBeforeCompile = (sh) => { sh.uniforms.uLiteK = { value: v }; sh.fragmentShader = PLAIN_FRAG; };
      m.customProgramCacheKey = () => PLAIN_KEY;
    }
    for (const o of objs) {
      const g = o.geometry, n = g.attributes.position.count;
      if (!m.vertexColors || !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    m.vertexColors = true;
    if (!m.map) m.map = whiteTex();
    m.userData.liteFold = true;
    m.needsUpdate = true;
  }
  each(root, (m, o) => shareDepth(o, m));
}

/** Trims variants of world, prop and traffic materials without changing how they look. */
export function trim(root) {
  if (!root) return;
  each(root, (m, o) => {
    if (o.geometry.attributes.occ || m.userData.noFold) return;
    if (!done.has(m)) {
      done.add(m);
      if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true;
      if (m.userData.look && own(m) && m.isMeshLambertMaterial) {
        // Kinds that compile to the same source share one program.
        try { const s = probe(m, 'lambert'); const key = 'lite-w:' + hash(s.vertexShader + s.fragmentShader); m.customProgramCacheKey = () => key; } catch (e) { /* keep its key */ }
      }
    }
    shareDepth(o, m);
  });
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const sig = (o, m) => {
  const a = o.geometry.attributes;
  return [m.type, m.customProgramCacheKey(), !!m.map, m.vertexColors, a.color && a.color.itemSize, !!a.normal, m.transparent, m.side, m.alphaTest > 0, m.flatShading, m.fog, m.toneMapped, !!o.isInstancedMesh, !!o.instanceColor, !!o.isPoints, m.isShaderMaterial ? m.id : '', m.clearcoat > 0].join();
};

/**
 * Compiles the programs `root` needs. With parallel compilation every link starts at once and is awaited off the main thread;
 * without it one variant is finished per task, so the page keeps answering touches.
 */
export async function warm(renderer, root, camera, scene, { budget = 8000, hurry = () => false, hidden = false } = {}) {
  const t0 = performance.now();
  const seen = new Set(), reps = [];
  root.traverse((o) => {
    if (!o.material || !o.geometry || Array.isArray(o.material)) return;
    if (!hidden) for (let p = o; p && p !== root.parent; p = p.parent) if (!p.visible) return;
    const k = sig(o, o.material);
    if (seen.has(k)) return;
    seen.add(k); reps.push(o);
  });
  const group = { traverse: (f) => reps.forEach(f), traverseVisible() {} };
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  if (parallel) {
    const mats = [...renderer.compile(group, camera, scene)];
    const ready = (m) => { const p = renderer.properties.get(m).currentProgram; return !p || p.isReady(); };
    while (!mats.every(ready) && performance.now() - t0 < budget && !renderer.getContext().isContextLost()) await new Promise((r) => setTimeout(r, 16));
    return;
  }
  let slice = performance.now();
  for (const o of reps) {
    if (performance.now() - t0 > budget || hurry() || renderer.getContext().isContextLost()) return;
    const one = { traverse: (f) => f(o), traverseVisible() {} };
    renderer.compile(one, camera, scene);
    const p = renderer.properties.get(o.material).currentProgram;
    if (p) p.getUniforms();
    if (performance.now() - slice > 30) { await tick(); slice = performance.now(); }
  }
}
