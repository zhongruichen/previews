// Built-in 10:30 morning look, used when the look add-on is absent or fails.
import * as THREE from '../vendor/three.js';

// Sun over San Francisco, 2026-09-22 10:30 PDT (the game's default date): elevation 38.6, azimuth 127.9.
export const SUN_DIR = [0.6199, 0.6232, 0.4768];
export const SEA_LEVEL = 0.969;

const vec = (v) => (Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : v && typeof v.x === 'number' ? new THREE.Vector3(v.x, v.y, v.z) : null);
const col = (v, d) => {
  if (v == null) return new THREE.Color(d);
  if (Array.isArray(v)) { const s = Math.max(...v) > 1 ? 1 / 255 : 1; return new THREE.Color(v[0] * s, v[1] * s, v[2] * s); }
  try { return new THREE.Color(v); } catch (e) { return new THREE.Color(d); }
};

// world.json's sunDir is only a suggestion from the baker; the true morning sun wins unless sky.sunFixed.
export function sunDirFrom(sky = {}) {
  const d = (sky.sunFixed && vec(sky.sunDir)) || vec(SUN_DIR);
  return d.normalize();
}

export function seaLevel(json = {}) {
  const w = json.water ?? (json.sky && json.sky.water);
  if (w === false) return null;
  if (typeof w === 'number') return w;
  const v = (w && (w.level ?? w.y)) ?? json.seaLevel ?? json.waterLevel ?? (json.sky && json.sky.seaLevel);
  return typeof v === 'number' ? v : SEA_LEVEL;
}

export function createSun(scene, sky) {
  const sun = new THREE.DirectionalLight(0xfff1de, 2.6);
  sun.name = 'sun';
  const dir = sunDirFrom(sky);
  sun.userData.dir = dir;
  sun.position.copy(dir).multiplyScalar(500);
  scene.add(sun, sun.target);
  return sun;
}

const SKY_GLSL = `
uniform vec3 uZenith, uHorizon, uSun, uSunCol;
vec3 skyCol(vec3 d){
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.75, h), 0.6));
  float s = max(dot(d, uSun), 0.0);
  c += uSunCol * (pow(s, 8.0) * 0.10 + pow(s, 64.0) * 0.18);
  return c;
}`;

function noiseTexture() {
  const N = 128, data = new Uint8Array(N * N * 4), h = new Float32Array(N * N);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const waves = [];
  for (let i = 0; i < 18; i++) waves.push([Math.round((rnd() - 0.5) * 18), Math.round(2 + rnd() * 12), rnd() * 6.28, 0.4 + rnd()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const [a, b, p, w] of waves) v += Math.sin(((a * x + b * y) / N) * 6.2832 + p) * w;
    h[y * N + x] = v;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (i, j) => h[((j + N) % N) * N + ((i + N) % N)];
    const dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1), k = (y * N + x) * 4;
    data[k] = 128 + Math.max(-127, Math.min(127, dx * 40));
    data[k + 1] = 128 + Math.max(-127, Math.min(127, dy * 40));
    data[k + 2] = 128; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function createLook({ renderer, scene, camera, sun, worldJson }) {
  const sky = worldJson.sky || {};
  const fogCfg = sky.fog && typeof sky.fog === 'object' ? sky.fog : {};
  const dir = sun.userData.dir || sunDirFrom(sky);
  const horizon = col(sky.horizon ?? sky.horizonColor, 0xc3d3e2);
  const fogCol = col(fogCfg.color ?? sky.fogColor ?? (typeof sky.fog === 'string' ? sky.fog : null), horizon);
  const zenith = col(sky.zenith ?? sky.top ?? sky.skyColor ?? sky.color, 0x5f8cc4);
  const sunCol = col((sky.sun && sky.sun.color) ?? sky.sunColor, 0xfff0dc);
  const far = fogCfg.far ?? sky.fogFar ?? 9000, near = fogCfg.near ?? sky.fogNear ?? 400;

  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = sky.exposure ?? 1.0;
  sun.color.copy(sunCol);
  sun.intensity = (sky.sun && sky.sun.intensity) ?? sky.sunIntensity ?? 2.7;
  const hemi = new THREE.HemisphereLight(col(sky.ambient ?? sky.hemiSky, 0xc4d8f2), col(sky.ground ?? sky.hemiGround, 0x8a8478), sky.ambientIntensity ?? 1.9);
  scene.add(hemi);
  scene.fog = new THREE.Fog(fogCol, near, far);
  scene.background = fogCol.clone();

  const U = { uZenith: { value: zenith }, uHorizon: { value: horizon }, uSun: { value: dir }, uSunCol: { value: sunCol } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: SKY_GLSL + `varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec3 c = skyCol(d);
        c += uSunCol * smoothstep(0.9993, 0.9997, dot(d, uSun)) * 4.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.name = 'sky'; dome.frustumCulled = false; dome.renderOrder = -100;
  scene.add(dome);

  // A small environment map so car paint has something to reflect.
  let env = null;
  try {
    const es = new THREE.Scene();
    const ed = new THREE.Mesh(dome.geometry, new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SKY_GLSL + 'varying vec3 vD; void main(){ vec3 d = normalize(vD); gl_FragColor = vec4(mix(vec3(0.22,0.21,0.2), skyCol(d), smoothstep(-0.08, 0.02, d.y)), 1.0); }',
    }));
    ed.scale.setScalar(10); es.add(ed);
    const pm = new THREE.PMREMGenerator(renderer);
    env = pm.fromScene(es, 0.02, 0.1, 100);
    pm.dispose(); ed.material.dispose();
    scene.environment = env.texture;
    scene.environmentIntensity = 0.8;
  } catch (e) { console.warn('env skipped', e); }

  let water = null, noise = null;
  const level = seaLevel(worldJson);
  const time = { value: 0 };
  if (level !== null) {
    noise = noiseTexture();
    const wcfg = worldJson.water && typeof worldJson.water === 'object' ? worldJson.water : {};
    water = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: Object.assign({ uT: time, uN: { value: noise }, uBody: { value: col(wcfg.color, 0x1d4656) }, uFog: { value: new THREE.Vector2(near, far) }, uFogCol: { value: fogCol } }, U),
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: SKY_GLSL + `uniform float uT; uniform sampler2D uN; uniform vec3 uBody; uniform vec2 uFog; uniform vec3 uFogCol; varying vec3 vW;
        void main(){
          vec3 v = cameraPosition - vW; float dist = length(v); v /= dist;
          vec2 a = texture2D(uN, vW.xz * 0.045 + vec2(uT*0.012, uT*0.02)).xy - 0.5;
          vec2 b = texture2D(uN, vW.xz * 0.011 + vec2(-uT*0.006, uT*0.004)).xy - 0.5;
          float k = mix(0.55, 0.12, smoothstep(30.0, 1500.0, dist));
          vec3 n = normalize(vec3((a.x+b.x)*k, 1.0, (a.y+b.y)*k));
          vec3 r = reflect(-v, n); r.y = abs(r.y);
          float f = 0.03 + 0.8 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
          vec3 c = mix(uBody * (0.85 + 0.5*(a.x+b.y)), skyCol(r), f);
          c += uSunCol * pow(max(dot(r, uSun), 0.0), 300.0) * 3.0;
          c = mix(c, uFogCol, smoothstep(uFog.x, uFog.y, dist));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    water.name = 'water'; water.position.y = level; water.frustumCulled = false;
    scene.add(water);
  }

  const cache = new Map();
  function cheap(m, kind, hasColor) {
    if (!m || m.userData.lite) return m;
    let o = m;
    if (m.isMeshStandardMaterial) {
      o = new THREE.MeshLambertMaterial({
        name: m.name, color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side,
        transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, depthWrite: m.depthWrite,
        emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
        aoMap: m.aoMap, aoMapIntensity: m.aoMapIntensity, flatShading: m.flatShading,
        polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits,
      });
      o.userData = Object.assign({}, m.userData);
      m.dispose();
    }
    if (hasColor) o.vertexColors = true;
    if (kind === 'far' && o.userData.standin) { o.polygonOffset = true; o.polygonOffsetFactor = 2; o.polygonOffsetUnits = 8; }
    o.userData.lite = true;
    return o;
  }

  return {
    builtin: true,
    update(dt) {
      time.value = (time.value + dt) % 1000;
      if (water) { water.position.x = Math.round(camera.position.x / 100) * 100; water.position.z = Math.round(camera.position.z / 100) * 100; }
    },
    applyTo(obj, kind) {
      if (kind === 'car') return;
      cache.clear();
      obj.traverse((o) => {
        if (!o.isMesh) return;
        const hc = !!o.geometry.attributes.color;
        const f = (m) => { if (!cache.has(m)) { if (o.userData.lodRanges || o.userData.lod) m.userData.standin = true; cache.set(m, cheap(m, kind, hc)); } return cache.get(m); };
        o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material);
      });
      cache.clear();
    },
    dispose() {
      scene.remove(hemi, dome); dome.geometry.dispose(); dome.material.dispose();
      if (water) { scene.remove(water); water.geometry.dispose(); water.material.dispose(); noise.dispose(); }
      if (env) { env.dispose(); scene.environment = null; }
      scene.fog = null; scene.background = null;
    },
  };
}

/** Soft contact shadow under the car, stretched away from the sun. */
export function createBlobShadow(scene, world, sunDir) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const dx = Math.max(0, Math.abs(x - 31.5) / 31.5 - 0.45) / 0.55, dy = Math.max(0, Math.abs(y - 31.5) / 31.5 - 0.55) / 0.45;
    const a = Math.max(0, 1 - Math.hypot(dx, dy));
    img.data[(y * 64 + x) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a));
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
  mesh.name = 'carShadow'; mesh.renderOrder = 2; mesh.matrixAutoUpdate = false;
  scene.add(mesh);
  let w = 2.0, l = 4.6, cx = 0, cz = 0;
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3();
  const box = new THREE.Box3(), inv = new THREE.Matrix4(), tmp = new THREE.Box3(), M = new THREE.Matrix4();
  return {
    mesh,
    fit(obj) {
      if (!obj) return;
      obj.updateMatrixWorld(true);
      inv.copy(obj.matrixWorld).invert(); box.makeEmpty();
      obj.traverse((o) => {
        if (!o.isMesh || !o.visible || (o.material && o.material.transparent && o.material.depthWrite === false)) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        box.union(tmp.copy(o.geometry.boundingBox).applyMatrix4(M.multiplyMatrices(inv, o.matrixWorld)));
      });
      if (box.isEmpty()) return;
      const s = box.getSize(P), ctr = box.getCenter(new THREE.Vector3());
      if (s.x > 0.8 && s.x < 12 && s.z > 0.8 && s.z < 12) { w = s.x; l = s.z; cx = ctr.x; cz = ctr.z; }
    },
    update(obj, st) {
      if (!obj) { mesh.visible = false; return; }
      const e = obj.matrixWorld.elements;
      P.set(cx, 0, cz).applyMatrix4(obj.matrixWorld);
      const gr = world.groundAt(P.x, P.z, st.y + 0.5);
      if (!gr) { mesh.visible = false; return; }
      const lift = Math.max(0, st.y - gr.y);
      mesh.visible = lift < 8;
      mat.opacity = 0.62 * Math.max(0, 1 - lift / 8);
      Y.set(gr.nx, gr.ny, gr.nz);
      Z.set(e[8], e[9], e[10]); Z.addScaledVector(Y, -Z.dot(Y)).normalize();
      X.crossVectors(Y, Z);
      const off = 0.55 / Math.max(0.3, sunDir.y);
      mesh.matrix.makeBasis(X.multiplyScalar(w * 1.45), Y, Z.multiplyScalar(l * 1.25));
      mesh.matrix.setPosition(P.x - sunDir.x * off, gr.y + 0.04, P.z - sunDir.z * off);
      mesh.matrixWorldNeedsUpdate = true;
    },
    dispose() { scene.remove(mesh); mesh.geometry.dispose(); mat.dispose(); tex.dispose(); },
  };
}
