import * as THREE from 'three';
import {
  BASE,
  PLATEAU,
  STUDIO,
  POOL,
  SHRINE,
  GARDEN,
  PATHS,
} from '../core/layout.js';
import {
  PALETTE,
  GLOBAL_UNIFORMS,
  createToonMaterial,
  getSharedMaterials,
} from '../core/materials.js';
import { getTexture } from '../core/textures.js';
import {
  createPRNG,
  hash1D,
  clamp,
  lerp,
  smoothstep,
  shishiOdoshiState,
  STREAM_CURVE,
} from '../core/events.js';
import {
  makeMesh,
  getOutlineMaterial,
  mergeGeometriesSafe,
  createTaperedTube,
  createMapleLeafGeometry,
} from '../core/geometry.js';

// ============================================================================
// 静态几何合批器：按 (material, castShadow, receiveShadow) 合并同材质静态件
// ============================================================================

function createStaticBatcher() {
  const buckets = new Map();
  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const outlineMat = getOutlineMaterial(0x2b2234);

  function pushToBucket(material, geom, castShadow, receiveShadow) {
    const key = `${material.uuid}_${castShadow ? 1 : 0}_${receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material, castShadow, receiveShadow, geoms: [] };
      buckets.set(key, bucket);
    }
    bucket.geoms.push(geom);
  }

  function add(geometry, material, {
    position = null,
    rotation = null,
    scale = null,
    castShadow = true,
    receiveShadow = true,
    outline = false,
    outlineScale = 1.028,
    parentMatrix = null,
    disposeSource = false,
  } = {}) {
    if (position) tmpPos.set(position[0], position[1], position[2]);
    else tmpPos.set(0, 0, 0);

    if (rotation) tmpEuler.set(rotation[0], rotation[1], rotation[2]);
    else tmpEuler.set(0, 0, 0);
    tmpQuat.setFromEuler(tmpEuler);

    if (scale === null || scale === undefined) tmpScale.set(1, 1, 1);
    else if (typeof scale === 'number') tmpScale.setScalar(scale);
    else tmpScale.set(scale[0], scale[1], scale[2]);

    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    if (parentMatrix) tmpMat.premultiply(parentMatrix);

    const g = geometry.clone();
    g.applyMatrix4(tmpMat);
    pushToBucket(material, g, castShadow, receiveShadow);

    if (outline) {
      const og = geometry.clone();
      og.scale(outlineScale, outlineScale, outlineScale);
      og.applyMatrix4(tmpMat);
      pushToBucket(outlineMat, og, false, false);
    }

    if (disposeSource) {
      geometry.dispose();
    }
  }

  function flush(targetGroup, namePrefix = 'TerrainBatch') {
    let idx = 0;
    for (const bucket of buckets.values()) {
      if (bucket.geoms.length === 0) continue;
      const merged = mergeGeometriesSafe(bucket.geoms);
      for (let i = 0; i < bucket.geoms.length; i++) {
        bucket.geoms[i].dispose();
      }
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.name = `${namePrefix}_${idx++}`;
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      targetGroup.add(mesh);
    }
    buckets.clear();
  }

  return { add, flush };
}

// ============================================================================
// 自包含 Canvas2D：画室架空屋下温暖细碎石 + 苔藓边缘过渡贴图、参道碎石贴图
// ============================================================================

function createStudioGravelTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = createPRNG(20260155);

  // 1. 温暖砂褐基底（替代冷硬素灰平板）
  ctx.fillStyle = '#c8baa2';
  ctx.fillRect(0, 0, w, h);

  // 2. 屋下柔和暖褐阴翳斑驳（模拟架空地板遮荫下的温润湿土碎石）
  const centerShade = ctx.createRadialGradient(w * 0.48, h * 0.48, w * 0.08, w * 0.48, h * 0.48, w * 0.46);
  centerShade.addColorStop(0, 'rgba(116, 98, 76, 0.24)');
  centerShade.addColorStop(0.62, 'rgba(136, 118, 94, 0.12)');
  centerShade.addColorStop(1, 'rgba(196, 182, 154, 0.0)');
  ctx.fillStyle = centerShade;
  ctx.fillRect(0, 0, w, h);

  // 柔和斑块层次
  for (let i = 0; i < 42; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const pr = 22 + rand() * 52;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, pr);
    const warm = rand() > 0.45;
    grad.addColorStop(0, warm ? 'rgba(154, 134, 104, 0.14)' : 'rgba(220, 208, 186, 0.14)');
    grad.addColorStop(1, 'rgba(200, 186, 162, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 细腻多色调和风砾石颗粒
  const pebbleColors = ['#dfd4bf', '#b3a38a', '#9c8f7a', '#d2c5ae', '#8d8372', '#ebe2d1'];
  for (let i = 0; i < 6800; i++) {
    const gx = rand() * w;
    const gy = rand() * h;
    const rx = 1.2 + rand() * 2.8;
    const ry = 0.9 + rand() * 2.1;
    ctx.fillStyle = pebbleColors[Math.floor(rand() * pebbleColors.length)];
    ctx.beginPath();
    ctx.ellipse(gx, gy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 四周柔和有机苔藓过渡边缘（无缝融入庭院青苔地）
  const edgeBand = 58;
  const mossPalette = ['rgba(104, 132, 62, 0.42)', 'rgba(84, 112, 52, 0.36)', 'rgba(126, 154, 76, 0.32)'];
  for (let i = 0; i < 360; i++) {
    const side = i % 4;
    const t = rand();
    const depth = Math.pow(rand(), 1.65) * edgeBand;
    let mx, my;
    if (side === 0) { mx = t * w; my = depth; }
    else if (side === 1) { mx = t * w; my = h - depth; }
    else if (side === 2) { mx = depth; my = t * h; }
    else { mx = w - depth; my = t * h; }

    const mr = 6 + (1.0 - depth / edgeBand) * 18 + rand() * 10;
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    mg.addColorStop(0, mossPalette[i % mossPalette.length]);
    mg.addColorStop(1, 'rgba(104, 132, 62, 0.0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 少量边缘深苔细点增加自然过渡层次
  for (let i = 0; i < 240; i++) {
    const side = i % 4;
    const t = rand();
    const depth = Math.pow(rand(), 2.0) * 32;
    const mx = side < 2 ? t * w : side === 2 ? depth : w - depth;
    const my = side >= 2 ? t * h : side === 0 ? depth : h - depth;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(76, 104, 46, 0.45)' : 'rgba(116, 144, 68, 0.38)';
    ctx.beginPath();
    ctx.arc(mx, my, 1.5 + rand() * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSandoGravelTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = createPRNG(20260177);

  ctx.fillStyle = '#c9c0b2';
  ctx.fillRect(0, 0, w, h);

  const cols = ['#dcd4c6', '#b5ac9d', '#9e9689', '#e5dfd2', '#a89f92'];
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
    ctx.fillRect(rand() * w, rand() * h, 1.5 + rand() * 2.5, 1.5 + rand() * 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 8);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 辅助采样：溪流距离、道路距离、土层起伏高度与庭院青苔丘高度
// ============================================================================

const STREAM_SAMPLES = [];
const STREAM_SAMPLE_COUNT = 72;
for (let i = 0; i <= STREAM_SAMPLE_COUNT; i++) {
  const u = i / STREAM_SAMPLE_COUNT;
  STREAM_SAMPLES.push({
    u,
    pt: STREAM_CURVE.getPointAt(u),
  });
}

function sampleStreamInfo(x, z) {
  let minD2 = Infinity;
  let bestU = 0;
  let bestY = -0.08;
  for (let i = 0; i < STREAM_SAMPLES.length; i++) {
    const s = STREAM_SAMPLES[i];
    const dx = x - s.pt.x;
    const dz = z - s.pt.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) {
      minD2 = d2;
      bestU = s.u;
      bestY = s.pt.y;
    }
  }
  return { dist: Math.sqrt(minD2), u: bestU, y: bestY };
}

function distToPolylineXZ(x, z, pts) {
  let minD2 = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][2];
    const bx = pts[i + 1][0], bz = pts[i + 1][2];
    const abx = bx - ax, abz = bz - az;
    const len2 = abx * abx + abz * abz;
    const t = len2 > 1e-6 ? clamp(((x - ax) * abx + (z - az) * abz) / len2, 0, 1) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = x - px, dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

/** 庭院地表高度函数（柔和青苔丘 + 溪床下凹 + 建筑/道路/枯山水/水池平整） */
function sampleCourtyardY(x, z) {
  const stream = sampleStreamInfo(x, z);
  const splashDist = Math.hypot(x - 2.70, z - (-4.65));
  const streamHalfW = lerp(0.56, 0.72, stream.u);
  const streamCarve = 1.0 - smoothstep(streamHalfW * 0.45, streamHalfW + 0.35, stream.dist);
  const splashCarve = 1.0 - smoothstep(0.45, 1.18, splashDist);
  const waterCarve = Math.max(streamCarve, splashCarve);
  const mouthDrop = smoothstep(0.76, 1.0, stream.u);
  if (waterCarve > 0.001) {
    const bedY = lerp(-0.32, -0.38, stream.u) - mouthDrop * 0.16;
    if (waterCarve > 0.65) {
      return bedY * waterCarve;
    }
  }

  let flat = 0.0;

  if (x > PLATEAU.minX - 1.2 && z < PLATEAU.maxZ + 1.2) {
    const fx = smoothstep(PLATEAU.minX - 1.2, PLATEAU.minX - 0.1, x);
    const fz = 1.0 - smoothstep(PLATEAU.maxZ + 0.1, PLATEAU.maxZ + 1.2, z);
    flat = Math.max(flat, fx * fz);
  }
  if (x < STUDIO.platform.maxX + 1.3 && z > STUDIO.platform.minZ - 1.0 && z < STUDIO.platform.maxZ + 1.4) {
    const fx = 1.0 - smoothstep(STUDIO.platform.maxX + 0.4, STUDIO.platform.maxX + 1.3, x);
    const fz1 = smoothstep(STUDIO.platform.minZ - 1.0, STUDIO.platform.minZ - 0.2, z);
    const fz2 = 1.0 - smoothstep(STUDIO.platform.maxZ + 0.5, STUDIO.platform.maxZ + 1.4, z);
    flat = Math.max(flat, fx * fz1 * fz2);
  }
  if (x > 6.6 && x < 11.4 && z > -5.5) {
    const fx = smoothstep(6.6, 7.3, x) * (1.0 - smoothstep(10.7, 11.4, x));
    flat = Math.max(flat, fx);
  }
  const ks = GARDEN.karesansui;
  const kx = Math.abs(x - ks.x) - ks.width * 0.5;
  const kz = Math.abs(z - ks.z) - ks.depth * 0.5;
  if (kx < 0.9 && kz < 0.9) {
    const f = (1.0 - smoothstep(0.05, 0.9, kx)) * (1.0 - smoothstep(0.05, 0.9, kz));
    flat = Math.max(flat, f);
  }
  const dMain = distToPolylineXZ(x, z, PATHS.gardenMain);
  const dBranch = distToPolylineXZ(x, z, PATHS.gardenBranch);
  flat = Math.max(flat, 1.0 - smoothstep(0.72, 1.45, Math.min(dMain, dBranch)));

  const poolDist = Math.hypot(x - POOL.x, z - POOL.z);
  flat = Math.max(flat, 1.0 - smoothstep(4.35, 5.45, poolDist));

  const flatSpots = [
    [GARDEN.gateGroup.gate.x, GARDEN.gateGroup.gate.z, 1.9],
    [GARDEN.gateGroup.well.x, GARDEN.gateGroup.well.z, 1.4],
    [GARDEN.benchGroup.bench.x, GARDEN.benchGroup.bench.z, 1.7],
    [GARDEN.bonsaiGroup.bonsaiRack.x, GARDEN.bonsaiGroup.bonsaiRack.z, 1.6],
    [GARDEN.pinwheelGroup.rack.x, GARDEN.pinwheelGroup.rack.z, 1.5],
    [GARDEN.streamFeatures.shishiOdoshi.x, GARDEN.streamFeatures.shishiOdoshi.z, 1.2],
    [GARDEN.streamFeatures.plankBridge.x, GARDEN.streamFeatures.plankBridge.z, 1.3],
  ];
  for (let i = 0; i < flatSpots.length; i++) {
    const [fx0, fz0, fr] = flatSpots[i];
    const d = Math.hypot(x - fx0, z - fz0);
    if (d < fr + 0.8) {
      flat = Math.max(flat, 1.0 - smoothstep(fr * 0.55, fr + 0.8, d));
    }
  }

  const h1 = Math.sin(x * 0.34 + 0.8) * Math.cos(z * 0.31 - 0.5) * 0.14;
  const h2 = Math.sin(x * 0.62 - z * 0.48 + 1.7) * 0.065;
  const h3 = Math.cos((x + z) * 0.25 - 0.9) * 0.055;
  const rawHill = Math.max(0.0, 0.11 + h1 + h2 + h3);

  const mossY = rawHill * (1.0 - clamp(flat, 0, 1));
  if (waterCarve > 0.001) {
    const bedY = lerp(-0.32, -0.38, stream.u) - mouthDrop * 0.16;
    return lerp(mossY, bedY, waterCarve);
  }
  return mossY;
}

/** 底座四壁各层自然起伏边界高度 */
function soilLayerBoundary(layerIdx, coord) {
  if (layerIdx === 0) {
    return BASE.LAYERS.HUMUS.bottom + Math.sin(coord * 0.55 + 0.7) * 0.055 + Math.cos(coord * 1.15 - 0.4) * 0.028;
  }
  if (layerIdx === 1) {
    return BASE.LAYERS.BROWN.bottom + Math.sin(coord * 0.42 - 1.1) * 0.11 + Math.cos(coord * 0.88 + 0.9) * 0.055;
  }
  return BASE.LAYERS.GRAVEL.bottom + Math.sin(coord * 0.36 + 2.1) * 0.13 + Math.cos(coord * 0.78 - 1.4) * 0.065;
}

/** 构造四层剖面侧壁几何体（支持前缘水池缺口精确留空） */
function buildSoilLayerStripGeometry({
  side,
  samples,
  getTopY,
  getBottomY,
  skipRange = null,
}) {
  const half = BASE.HALF;
  const positions = [];
  const uvs = [];
  const indices = [];
  let vertCount = 0;

  const isFront = side === 'front';
  const isBack = side === 'back';
  const isLeft = side === 'left';

  const coords = [];
  for (let i = 0; i <= samples; i++) {
    coords.push(lerp(-half, half, i / samples));
  }
  if (skipRange) {
    coords.push(skipRange.min, skipRange.max);
    coords.sort((a, b) => a - b);
  }
  const uniqueCoords = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    if (coords[i] - uniqueCoords[uniqueCoords.length - 1] > 1e-4) {
      uniqueCoords.push(coords[i]);
    }
  }

  for (let i = 0; i < uniqueCoords.length - 1; i++) {
    const s0 = uniqueCoords[i];
    const s1 = uniqueCoords[i + 1];
    const sMid = 0.5 * (s0 + s1);

    if (skipRange && sMid > skipRange.min && sMid < skipRange.max && skipRange.omitCompletely) {
      continue;
    }

    let t0 = getTopY(s0, sMid);
    let t1 = getTopY(s1, sMid);
    const b0 = getBottomY(s0, sMid);
    const b1 = getBottomY(s1, sMid);

    if (skipRange && sMid > skipRange.min && sMid < skipRange.max && skipRange.clampTopY !== undefined) {
      t0 = Math.min(t0, skipRange.clampTopY);
      t1 = Math.min(t1, skipRange.clampTopY);
    }
    if (t0 <= b0 + 1e-3 && t1 <= b1 + 1e-3) continue;

    const toPos = (s, y) => {
      if (isFront) return [s, y, half];
      if (isBack) return [-s, y, -half];
      if (isLeft) return [-half, y, s];
      return [half, y, -s];
    };

    const p00 = toPos(s0, b0);
    const p10 = toPos(s1, b1);
    const p11 = toPos(s1, t1);
    const p01 = toPos(s0, t0);

    const u0 = (s0 + half) / BASE.SIZE;
    const u1 = (s1 + half) / BASE.SIZE;

    positions.push(...p00, ...p10, ...p11, ...p01);
    uvs.push(u0, 0, u1, 0, u1, 1, u0, 1);

    indices.push(vertCount, vertCount + 1, vertCount + 2);
    indices.push(vertCount, vertCount + 2, vertCount + 3);
    vertCount += 4;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// ============================================================================
// 定制着色器：卡通流动小瀑布与清透溪水面
// ============================================================================

function createWaterfallShaderMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunVis: GLOBAL_UNIFORMS.uSunVis,
      uWaterMoodTint: GLOBAL_UNIFORMS.uWaterMoodTint || { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunVis;
      uniform vec3 uWaterMoodTint;
      varying vec2 vUv;
      void main() {
        float edgeMask = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float flow1 = sin(vUv.x * 18.0 + sin(vUv.y * 8.0 + uTime * 3.8) * 1.2);
        float flow2 = cos(vUv.x * 29.0 - vUv.y * 12.0 - uTime * 5.2);
        float streak = step(0.45, (flow1 * 0.5 + 0.5) * 0.65 + (flow2 * 0.5 + 0.5) * 0.35);

        vec3 waterDeep = vec3(0.32, 0.76, 0.94);
        vec3 waterLight = vec3(0.68, 0.93, 1.0);
        vec3 foamCol = vec3(0.96, 0.99, 1.0);

        vec3 col = mix(waterDeep, waterLight, streak);
        float topFoam = smoothstep(0.86, 0.98, vUv.y);
        float botFoam = smoothstep(0.20, 0.02, vUv.y + sin(vUv.x * 16.0 + uTime * 4.5) * 0.04);
        float foam = clamp(topFoam * 0.85 + botFoam * 0.95, 0.0, 1.0);
        col = mix(col, foamCol, foam);
        col *= mix(0.78, 1.05, uSunVis) * uWaterMoodTint;

        float alpha = edgeMask * mix(0.72, 0.95, foam);
        if (alpha < 0.05) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createStreamWaterShaderMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunVis: GLOBAL_UNIFORMS.uSunVis,
      uWaterMoodTint: GLOBAL_UNIFORMS.uWaterMoodTint || { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += sin(vUv.y * 22.0 - uTime * 3.1 + vUv.x * 6.0) * 0.005;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunVis;
      uniform vec3 uWaterMoodTint;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        float distEdge = abs(vUv.x - 0.5) * 2.0;
        float edgeFade = 1.0 - smoothstep(0.78, 1.0, distEdge);

        float s1 = sin(vUv.y * 28.0 - uTime * 2.8 + sin(vUv.x * 9.0) * 1.4);
        float s2 = cos(vUv.y * 19.0 - uTime * 2.1 - vUv.x * 11.0);
        float ripple = step(0.62, (s1 * s2) * 0.5 + 0.5);

        vec3 shallow = vec3(0.46, 0.85, 0.96);
        vec3 deep = vec3(0.22, 0.68, 0.90);
        vec3 col = mix(deep, shallow, smoothstep(0.25, 0.85, distEdge));
        col = mix(col, vec3(0.92, 0.99, 1.0), ripple * 0.55 * uSunVis);

        float bankFoam = smoothstep(0.72, 0.90, distEdge + sin(vUv.y * 32.0 - uTime * 2.4) * 0.06);
        col = mix(col, vec3(0.95, 0.99, 1.0), bankFoam * 0.65);
        col *= uWaterMoodTint;

        float alpha = edgeFade * mix(0.64, 0.85, bankFoam);
        if (alpha < 0.04) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// ============================================================================
// 主模块构建：createTerrainBaseModule
// ============================================================================

export function createTerrainBaseModule(_ctx) {
  const group = new THREE.Group();
  group.name = 'TerrainBaseModule';
  const shared = getSharedMaterials();

  // 专属三渲二材质
  const mossTerrainMat = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    rimStrength: 0.34,
    subsurface: 0.16,
  });
  const humusMat = createToonMaterial({ color: PALETTE.soilHumus, rimStrength: 0.14 });
  const brownSoilMat = createToonMaterial({ color: PALETTE.soilBrown, rimStrength: 0.16 });
  const gravelSoilMat = createToonMaterial({ color: PALETTE.soilGravel, rimStrength: 0.18 });
  const bedrockMat = createToonMaterial({ color: PALETTE.bedrock, rimStrength: 0.22 });
  const plinthMat = createToonMaterial({ color: 0x35241b, rimStrength: 0.24 });

  const instStoneMat = createToonMaterial({ color: 0xffffff, rimStrength: 0.26 });
  const instMossMat = createToonMaterial({ color: 0xffffff, rimStrength: 0.36, subsurface: 0.22 });
  const instFernMat = createToonMaterial({ color: 0xffffff, side: THREE.DoubleSide, rimStrength: 0.32, subsurface: 0.35 });
  const instPebbleMat = createToonMaterial({ color: 0xffffff, rimStrength: 0.22 });
  const studioGravelMat = createToonMaterial({
    color: 0xffffff,
    map: createStudioGravelTexture(),
    rimStrength: 0.15,
  });
  const gravelBedMat = createToonMaterial({
    color: 0xffffff,
    map: createSandoGravelTexture(),
    rimStrength: 0.18,
  });
  const wetRockMat = createToonMaterial({ color: 0x575b62, rimStrength: 0.42 });
  const rootBarkMat = createToonMaterial({ color: 0x614430, rimStrength: 0.26 });
  const potteryTerracottaMat = createToonMaterial({ color: 0xb65e3b, rimStrength: 0.28, side: THREE.DoubleSide });
  const potteryCeladonMat = createToonMaterial({ color: 0x869e8e, rimStrength: 0.32, side: THREE.DoubleSide });
  // 柔和古铜绿/褐土和谐色调（消除突兀青绿感）
  const verdigrisCoinMat = createToonMaterial({ color: 0x5d6e56, rimStrength: 0.22 });

  const waterfallMat = createWaterfallShaderMaterial();
  const streamWaterMat = createStreamWaterShaderMaterial();
  const foamMat = createToonMaterial({
    color: 0xf4fbff,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    rimStrength: 0.1,
  });

  // --------------------------------------------------------------------------
  // 1. 庭院顶部青苔丘地形（精确避开水池圆洞 (0, 10.2) 半径 4.35 与高台内部）
  // --------------------------------------------------------------------------
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'CourtyardTerrain';
  {
    const segs = 108;
    const step = BASE.SIZE / segs;
    const half = BASE.HALF;

    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];

    const cMossLight = new THREE.Color(PALETTE.mossLight);
    const cMossDeep = new THREE.Color(PALETTE.mossDeep);
    const cMossWarm = new THREE.Color(0x88ab49);
    const cBed = new THREE.Color(0x5b584d);
    const cTemp = new THREE.Color();

    const gridIdx = new Int32Array((segs + 1) * (segs + 1)).fill(-1);
    const gridY = new Float32Array((segs + 1) * (segs + 1));

    for (let iz = 0; iz <= segs; iz++) {
      const z = -half + iz * step;
      for (let ix = 0; ix <= segs; ix++) {
        const x = -half + ix * step;
        const y = sampleCourtyardY(x, z);
        gridY[iz * (segs + 1) + ix] = y;
      }
    }

    const ensureVert = (ix, iz) => {
      const k = iz * (segs + 1) + ix;
      if (gridIdx[k] !== -1) return gridIdx[k];
      const x = -half + ix * step;
      const z = -half + iz * step;
      const y = gridY[k];

      const idx = positions.length / 3;
      gridIdx[k] = idx;
      positions.push(x, y, z);
      uvs.push(ix / segs, iz / segs);

      const hillMix = clamp(y / 0.22, 0, 1);
      const patch = 0.5 + 0.5 * Math.sin(x * 0.45 + Math.cos(z * 0.52) * 1.3);
      cTemp.copy(cMossDeep).lerp(cMossLight, 0.38 + patch * 0.45);
      cTemp.lerp(cMossWarm, hillMix * 0.42);
      if (y < -0.05) {
        cTemp.lerp(cBed, clamp((-y - 0.05) / 0.22, 0, 1));
      }
      colors.push(cTemp.r, cTemp.g, cTemp.b);
      return idx;
    };

    const poolCutR = 4.35;
    for (let iz = 0; iz < segs; iz++) {
      const zMid = -half + (iz + 0.5) * step;
      for (let ix = 0; ix < segs; ix++) {
        const xMid = -half + (ix + 0.5) * step;

        const inFrontRightSeal = xMid >= 2.40 && zMid >= 13.15;
        if (!inFrontRightSeal && Math.hypot(xMid - POOL.x, zMid - POOL.z) < poolCutR) continue;
        if (xMid > PLATEAU.minX + 0.45 && zMid < PLATEAU.maxZ - 0.45) continue;

        const a = ensureVert(ix, iz);
        const b = ensureVert(ix + 1, iz);
        const c = ensureVert(ix + 1, iz + 1);
        const d = ensureVert(ix, iz + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    terrainGroup.add(makeMesh(geom, mossTerrainMat, { name: 'CourtyardMossSurface', castShadow: false, receiveShadow: true }));
  }
  group.add(terrainGroup);

  // --------------------------------------------------------------------------
  // 2. 四层自然起伏土层剖面、底部深胡桃木托边与地下埋藏细节（按同材质合批）
  // --------------------------------------------------------------------------
  const baseGroup = new THREE.Group();
  baseGroup.name = 'BaseCrossSection';
  {
    const baseBatch = createStaticBatcher();
    const wallSamples = 96;
    const sides = ['front', 'back', 'left', 'right'];

    const edgeTopHeight = (side, s) => {
      const half = BASE.HALF;
      if (side === 'front') return sampleCourtyardY(s, half);
      if (side === 'back') {
        const wx = -s;
        if (wx >= PLATEAU.minX - 0.05) return 0.0;
        return sampleCourtyardY(wx, -half);
      }
      if (side === 'left') return sampleCourtyardY(-half, s);
      const wz = -s;
      if (wz <= PLATEAU.maxZ + 0.05) return 0.0;
      return sampleCourtyardY(half, wz);
    };

    const frontPoolSkip = { min: -2.99, max: 2.40 };

    for (const side of sides) {
      const isFront = side === 'front';

      baseBatch.add(buildSoilLayerStripGeometry({
        side,
        samples: wallSamples,
        getTopY: (s) => edgeTopHeight(side, s),
        getBottomY: (s) => soilLayerBoundary(0, s + (side === 'left' ? 5.1 : side === 'right' ? 11.3 : 0)),
        skipRange: isFront ? { ...frontPoolSkip, omitCompletely: true } : null,
      }), humusMat, { disposeSource: true });

      baseBatch.add(buildSoilLayerStripGeometry({
        side,
        samples: wallSamples,
        getTopY: (s) => soilLayerBoundary(0, s + (side === 'left' ? 5.1 : side === 'right' ? 11.3 : 0)),
        getBottomY: (s) => soilLayerBoundary(1, s + (side === 'left' ? 3.7 : side === 'right' ? 9.4 : 0)),
        skipRange: isFront ? { ...frontPoolSkip, omitCompletely: true } : null,
      }), brownSoilMat, { disposeSource: true });

      baseBatch.add(buildSoilLayerStripGeometry({
        side,
        samples: wallSamples,
        getTopY: (s) => soilLayerBoundary(1, s + (side === 'left' ? 3.7 : side === 'right' ? 9.4 : 0)),
        getBottomY: (s) => soilLayerBoundary(2, s + (side === 'left' ? 7.2 : side === 'right' ? 14.1 : 0)),
        skipRange: isFront ? { ...frontPoolSkip, omitCompletely: false, clampTopY: -1.75 } : null,
      }), gravelSoilMat, { disposeSource: true });

      baseBatch.add(buildSoilLayerStripGeometry({
        side,
        samples: wallSamples,
        getTopY: (s) => soilLayerBoundary(2, s + (side === 'left' ? 7.2 : side === 'right' ? 14.1 : 0)),
        getBottomY: () => BASE.SOIL_BOTTOM,
        skipRange: null,
      }), bedrockMat, { disposeSource: true });

      if (side === 'back' || side === 'right') {
        const plateauSkip =
          side === 'back'
            ? { min: -(PLATEAU.minX - 0.05), max: BASE.HALF, omitCompletely: true }
            : { min: -BASE.HALF, max: -(PLATEAU.maxZ + 0.05), omitCompletely: true };
        const phase = side === 'right' ? 7.8 : 0.0;
        const midBackfillY = (s) =>
          1.25 + Math.sin((s + phase) * 0.44 + 1.1) * 0.08 + Math.cos((s + phase) * 0.92 - 0.5) * 0.04;
        const topBackfillY = (s) =>
          2.45 + Math.sin((s + phase) * 0.55 + 0.6) * 0.05 + Math.cos((s + phase) * 1.15 - 0.3) * 0.025;

        baseBatch.add(buildSoilLayerStripGeometry({
          side,
          samples: wallSamples,
          getTopY: midBackfillY,
          getBottomY: () => 0.0,
          skipRange: plateauSkip,
        }), gravelSoilMat, { disposeSource: true });

        baseBatch.add(buildSoilLayerStripGeometry({
          side,
          samples: wallSamples,
          getTopY: topBackfillY,
          getBottomY: midBackfillY,
          skipRange: plateauSkip,
        }), brownSoilMat, { disposeSource: true });

        baseBatch.add(buildSoilLayerStripGeometry({
          side,
          samples: wallSamples,
          getTopY: () => PLATEAU.y,
          getBottomY: topBackfillY,
          skipRange: plateauSkip,
        }), humusMat, { disposeSource: true });
      }
    }

    // 底部深胡桃木薄托边与上沿细收边
    baseBatch.add(new THREE.BoxGeometry(BASE.SIZE + 0.36, 0.25, BASE.SIZE + 0.36), plinthMat, {
      position: [0, -3.725, 0],
      disposeSource: true,
    });
    baseBatch.add(
      new THREE.BoxGeometry(BASE.SIZE + 0.14, 0.06, BASE.SIZE + 0.14),
      createToonMaterial({ color: 0x4b3326, rimStrength: 0.28 }),
      { position: [0, -3.59, 0], castShadow: false, disposeSource: true }
    );

    // 地下细节：半嵌 4 件旧陶片 + 3 枚外圆内方铜绿古钱（均关闭 castShadow 并合批）
    const shardGeom = new THREE.CylinderGeometry(0.28, 0.22, 0.24, 10, 1, true, 0, Math.PI * 0.52);
    shardGeom.center();
    const shardPlacements = [
      { pos: [-5.6, -1.05, BASE.HALF - 0.02], rot: [0.22, -Math.PI * 0.25, 0.35], mat: potteryTerracottaMat, scale: 1.05 },
      { pos: [5.4, -1.78, BASE.HALF - 0.02], rot: [-0.20, -Math.PI * 0.22, -0.38], mat: potteryCeladonMat, scale: 0.96 },
      { pos: [-BASE.HALF + 0.02, -1.25, 4.2], rot: [0.18, -Math.PI * 0.75 + 0.12, 0.32], mat: potteryTerracottaMat, scale: 1.0 },
      { pos: [BASE.HALF - 0.02, -1.92, 6.8], rot: [-0.24, Math.PI * 0.25 - 0.10, -0.28], mat: potteryCeladonMat, scale: 0.96 },
    ];
    for (const sp of shardPlacements) {
      baseBatch.add(shardGeom, sp.mat, {
        position: sp.pos,
        rotation: sp.rot,
        scale: sp.scale,
        castShadow: false,
        outline: true,
        outlineScale: 1.04,
      });
    }
    shardGeom.dispose();

    const coinShape = new THREE.Shape();
    coinShape.absarc(0, 0, 0.145, 0, Math.PI * 2, false);
    const coinHole = new THREE.Path();
    coinHole.moveTo(-0.044, -0.044);
    coinHole.lineTo(0.044, -0.044);
    coinHole.lineTo(0.044, 0.044);
    coinHole.lineTo(-0.044, 0.044);
    coinHole.closePath();
    coinShape.holes.push(coinHole);
    const coinGeom = new THREE.ExtrudeGeometry(coinShape, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
    coinGeom.center();

    const coinPlacements = [
      { pos: [-4.15, -1.62, BASE.HALF + 0.03], rot: [0.28, -0.35, 0.2] },
      { pos: [4.35, -0.96, BASE.HALF + 0.03], rot: [-0.22, 0.38, -0.18] },
      { pos: [BASE.HALF + 0.03, -1.22, 2.4], rot: [0.18, Math.PI * 0.5 + 0.25, 0.3] },
    ];
    for (const cp of coinPlacements) {
      baseBatch.add(coinGeom, verdigrisCoinMat, {
        position: cp.pos,
        rotation: cp.rot,
        castShadow: false,
        outline: true,
        outlineScale: 1.06,
      });
    }
    coinGeom.dispose();

    // 银杏主根与须根（合批）
    const rootCurves = [
      {
        r0: 0.24, r1: 0.055,
        pts: [
          [-2.05, 2.75, -5.25], [-2.18, 2.15, -5.05], [-2.02, 1.35, -4.92],
          [-2.28, 0.45, -4.75], [-2.55, 0.02, -4.25], [-2.92, -0.18, -3.55],
        ],
      },
      {
        r0: 0.20, r1: 0.045,
        pts: [
          [-1.85, 2.72, -5.28], [-1.45, 2.05, -5.06], [-0.95, 1.25, -4.94],
          [-0.62, 0.35, -4.76], [-0.28, -0.02, -4.25],
        ],
      },
      {
        r0: 0.22, r1: 0.05,
        pts: [
          [-2.35, 2.76, -5.45], [-2.98, 2.25, -5.32], [-3.18, 1.42, -5.58],
          [-3.34, 0.45, -5.92], [-3.55, 0.02, -6.45],
        ],
      },
      {
        r0: 0.085, r1: 0.022,
        pts: [[-2.08, 1.55, -4.95], [-1.65, 0.92, -4.88], [-1.38, 0.22, -4.68], [-1.25, -0.08, -4.12]],
      },
      {
        r0: 0.075, r1: 0.02,
        pts: [[-3.16, 1.48, -5.55], [-3.32, 0.88, -5.18], [-3.52, 0.18, -4.85], [-3.82, -0.05, -4.45]],
      },
      {
        r0: 0.055, r1: 0.015,
        pts: [[-BASE.HALF + 0.12, -0.45, -6.2], [-BASE.HALF + 0.06, -0.82, -5.65], [-BASE.HALF + 0.05, -1.28, -4.95]],
      },
      {
        r0: 0.045, r1: 0.014,
        pts: [[-BASE.HALF + 0.10, -0.62, -7.8], [-BASE.HALF + 0.06, -1.05, -7.35], [-BASE.HALF + 0.05, -1.55, -6.90]],
      },
      {
        r0: 0.058, r1: 0.016,
        pts: [[-2.05, -0.62, -BASE.HALF + 0.12], [-2.24, -1.08, -BASE.HALF - 0.04], [-2.48, -1.62, -BASE.HALF - 0.02]],
      },
      {
        r0: 0.048, r1: 0.014,
        pts: [[-2.38, -0.82, -BASE.HALF + 0.10], [-2.12, -1.32, -BASE.HALF - 0.04], [-1.92, -1.78, -BASE.HALF - 0.02]],
      },
    ];
    for (const rc of rootCurves) {
      const rGeom = createTaperedTube(rc.pts, rc.r0, rc.r1, 18, 7);
      baseBatch.add(rGeom, rootBarkMat, { outline: true, outlineScale: 1.03, disposeSource: true });
    }

    baseBatch.flush(baseGroup, 'BaseCrossSectionStatic');

    // 碎石层半嵌 InstancedMesh 碎石块（细小碎石关闭 castShadow）
    const gravelPositions = [];
    for (let i = 0; i < 280; i++) {
      const sideIdx = i % 4;
      const s = lerp(-BASE.HALF + 0.35, BASE.HALF - 0.35, hash1D(i, 11));
      const y = lerp(-2.48, -1.52, hash1D(i, 23));
      if (sideIdx === 0 && Math.abs(s) < 3.22 && y > -1.86) continue;
      gravelPositions.push({ sideIdx, s, y, idx: i });
    }
    const gravelStoneGeom = new THREE.DodecahedronGeometry(0.16, 0);
    const gravelInst = new THREE.InstancedMesh(gravelStoneGeom, instStoneMat, gravelPositions.length);
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const gravelPalette = [0x9f968a, 0x867d73, 0xaba295, 0x736c65, 0xb5aa99];
    gravelPositions.forEach((g, i) => {
      const sx = 0.65 + hash1D(g.idx, 31) * 1.1;
      const sy = 0.55 + hash1D(g.idx, 37) * 0.75;
      const sz = 0.55 + hash1D(g.idx, 41) * 0.85;
      if (g.sideIdx === 0) dummy.position.set(g.s, g.y, BASE.HALF + 0.02);
      else if (g.sideIdx === 1) dummy.position.set(g.s, g.y, -BASE.HALF - 0.02);
      else if (g.sideIdx === 2) dummy.position.set(-BASE.HALF - 0.02, g.y, g.s);
      else dummy.position.set(BASE.HALF + 0.02, g.y, g.s);
      dummy.rotation.set(hash1D(g.idx, 43) * 3.1, hash1D(g.idx, 47) * 3.1, hash1D(g.idx, 53) * 3.1);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      gravelInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(gravelPalette[g.idx % gravelPalette.length]);
      gravelInst.setColorAt(i, cTmp);
    });
    gravelInst.instanceMatrix.needsUpdate = true;
    gravelInst.instanceColor.needsUpdate = true;
    gravelInst.castShadow = false;
    gravelInst.receiveShadow = true;
    baseGroup.add(gravelInst);

    // 基底岩块层半嵌棱角岩块（InstancedMesh）
    const rockCount = 152;
    const bedrockGeom = new THREE.DodecahedronGeometry(0.42, 0);
    const bedrockInst = new THREE.InstancedMesh(bedrockGeom, instStoneMat, rockCount);
    const rockPalette = [0x61626c, 0x52545f, 0x6e6e78, 0x4a4c57];
    for (let i = 0; i < rockCount; i++) {
      const sideIdx = i % 4;
      const s = lerp(-BASE.HALF + 0.55, BASE.HALF - 0.55, hash1D(i, 71));
      const y = lerp(-3.46, -2.68, hash1D(i, 79));
      if (sideIdx === 0) dummy.position.set(s, y, BASE.HALF - 0.04);
      else if (sideIdx === 1) dummy.position.set(s, y, -BASE.HALF + 0.04);
      else if (sideIdx === 2) dummy.position.set(-BASE.HALF + 0.04, y, s);
      else dummy.position.set(BASE.HALF - 0.04, y, s);
      dummy.rotation.set(hash1D(i, 83) * 3.1, hash1D(i, 89) * 3.1, hash1D(i, 97) * 3.1);
      dummy.scale.set(
        0.95 + hash1D(i, 101) * 0.9,
        0.55 + hash1D(i, 103) * 0.65,
        0.55 + hash1D(i, 107) * 0.55
      );
      dummy.updateMatrix();
      bedrockInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(rockPalette[i % rockPalette.length]);
      bedrockInst.setColorAt(i, cTmp);
    }
    bedrockInst.instanceMatrix.needsUpdate = true;
    bedrockInst.instanceColor.needsUpdate = true;
    bedrockInst.castShadow = false;
    bedrockInst.receiveShadow = true;
    baseGroup.add(bedrockInst);
  }
  group.add(baseGroup);

  // --------------------------------------------------------------------------
  // 3. 后排中右石垣高台（y = +2.80，含瀑布凹口与石阶豁口、绒苔、羽状蕨与顶面铺装）
  // --------------------------------------------------------------------------
  const plateauGroup = new THREE.Group();
  plateauGroup.name = 'ShrineStonewallPlateau';
  {
    const pMinX = PLATEAU.minX;
    const pMaxX = PLATEAU.maxX;
    const pMinZ = PLATEAU.minZ;
    const pMaxZ = PLATEAU.maxZ;
    const pY = PLATEAU.y;
    const wf = PLATEAU.waterfallNotch;
    const st = PLATEAU.stairNotch;

    // 3.1 石垣内核实心体（4 块合批为 1 Draw Call）
    const coreMat = createToonMaterial({ color: 0x525259, rimStrength: 0.12 });
    const coreBatch = createStaticBatcher();
    coreBatch.add(new THREE.BoxGeometry(pMaxX - pMinX - 0.12, pY - 0.02, (pMaxZ - 0.55) - pMinZ), coreMat, {
      position: [(pMinX + pMaxX + 0.12) * 0.5, pY * 0.5, (pMinZ + pMaxZ - 0.55) * 0.5],
    });
    coreBatch.add(new THREE.BoxGeometry(wf.minX - pMinX, pY - 0.02, 0.56), coreMat, {
      position: [(pMinX + wf.minX) * 0.5 + 0.04, pY * 0.5, pMaxZ - 0.28],
    });
    coreBatch.add(new THREE.BoxGeometry(st.minX - wf.maxX, pY - 0.02, 0.56), coreMat, {
      position: [(wf.maxX + st.minX) * 0.5, pY * 0.5, pMaxZ - 0.28],
    });
    coreBatch.add(new THREE.BoxGeometry(pMaxX - st.maxX, pY - 0.02, 0.56), coreMat, {
      position: [(st.maxX + pMaxX) * 0.5, pY * 0.5, pMaxZ - 0.28],
    });
    coreBatch.flush(plateauGroup, 'PlateauCore');

    // 3.2 多层带收分石垣砌块（InstancedMesh）
    const courses = 7;
    const courseH = pY / courses;
    const stoneBlocks = [];

    const addWallSegmentBlocks = (axis, fixedCoord, start, end, dirSign) => {
      for (let row = 0; row < courses; row++) {
        const y0 = row * courseH;
        const yCenter = y0 + courseH * 0.5;
        const ratio = yCenter / pY;
        const batter = PLATEAU.footOffset * Math.pow(Math.max(0, 1.0 - ratio), 1.25);
        const stagger = (row % 2) * 0.34;
        let cur = start;
        let idxInRow = 0;
        while (cur < end - 0.05) {
          const seed = row * 131 + idxInRow * 17 + Math.round(start * 10);
          const w = Math.min(end - cur, (idxInRow === 0 && stagger > 0 ? 0.42 : 0.62 + hash1D(seed, 3) * 0.42));
          const cPos = cur + w * 0.5;
          const depth = 0.42 + hash1D(seed, 7) * 0.14;
          const hScale = courseH * (0.94 + hash1D(seed, 11) * 0.1);
          const offset = fixedCoord + dirSign * (batter - depth * 0.32);

          stoneBlocks.push({
            x: axis === 'x' ? cPos : offset,
            y: yCenter,
            z: axis === 'x' ? offset : cPos,
            sx: axis === 'x' ? w * 0.96 : depth,
            sy: hScale,
            sz: axis === 'x' ? depth : w * 0.96,
            ry: (hash1D(seed, 19) - 0.5) * 0.06,
            rx: (hash1D(seed, 23) - 0.5) * 0.05,
            seed,
          });
          cur += w;
          idxInRow++;
        }
      }
    };

    addWallSegmentBlocks('x', pMaxZ, pMinX - 0.18, wf.minX, +1);
    addWallSegmentBlocks('x', pMaxZ, wf.maxX, st.minX, +1);
    addWallSegmentBlocks('x', pMaxZ, st.maxX, pMaxX - 0.05, +1);
    addWallSegmentBlocks('z', pMinX, pMinZ + 0.05, pMaxZ + 0.15, -1);
    addWallSegmentBlocks('z', wf.minX, wf.z, pMaxZ, +1);
    addWallSegmentBlocks('z', wf.maxX, wf.z, pMaxZ, -1);
    addWallSegmentBlocks('z', st.minX + 0.12, pMaxZ - 0.55, pMaxZ + 0.25, +1);
    addWallSegmentBlocks('z', st.maxX - 0.12, pMaxZ - 0.55, pMaxZ + 0.25, -1);

    const blockGeom = new THREE.BoxGeometry(1, 1, 1);
    const blockInst = new THREE.InstancedMesh(blockGeom, instStoneMat, stoneBlocks.length);
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const wallPalette = [0x99958d, 0x868482, 0xa8a399, 0x76767a, 0x8d8e83];
    stoneBlocks.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, b.ry, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      blockInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(wallPalette[Math.abs(b.seed) % wallPalette.length]);
      blockInst.setColorAt(i, cTmp);
    });
    blockInst.instanceMatrix.needsUpdate = true;
    blockInst.instanceColor.needsUpdate = true;
    blockInst.castShadow = true;
    blockInst.receiveShadow = true;
    plateauGroup.add(blockInst);

    // 3.3 石缝绒苔与羽状蕨类（InstancedMesh，关闭 castShadow）
    const mossTufts = [];
    for (let i = 0; i < 86; i++) {
      const b = stoneBlocks[(i * 7) % stoneBlocks.length];
      mossTufts.push({
        x: b.x + (hash1D(i, 211) - 0.5) * b.sx * 0.65,
        y: b.y + b.sy * 0.45,
        z: b.z + (b.z > pMaxZ - 0.8 ? 0.18 : 0.0) + (b.x < pMinX + 0.5 ? -0.14 : 0.0),
        s: 0.11 + hash1D(i, 223) * 0.13,
      });
    }
    const mossBlobGeom = new THREE.SphereGeometry(1, 7, 5);
    const wallMossInst = new THREE.InstancedMesh(mossBlobGeom, instMossMat, mossTufts.length);
    mossTufts.forEach((m, i) => {
      dummy.position.set(m.x, m.y, m.z);
      dummy.rotation.set(0, hash1D(i, 227) * 6.28, 0);
      dummy.scale.set(m.s * 1.35, m.s * 0.55, m.s * 1.05);
      dummy.updateMatrix();
      wallMossInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(i % 2 === 0 ? PALETTE.mossLight : PALETTE.mossDeep);
      wallMossInst.setColorAt(i, cTmp);
    });
    wallMossInst.instanceMatrix.needsUpdate = true;
    wallMossInst.instanceColor.needsUpdate = true;
    wallMossInst.castShadow = false;
    wallMossInst.receiveShadow = true;
    plateauGroup.add(wallMossInst);

    const fernShape = new THREE.Shape();
    fernShape.moveTo(0, 0);
    fernShape.quadraticCurveTo(0.08, 0.14, 0.03, 0.28);
    fernShape.quadraticCurveTo(0.07, 0.36, 0.0, 0.48);
    fernShape.quadraticCurveTo(-0.07, 0.36, -0.03, 0.28);
    fernShape.quadraticCurveTo(-0.08, 0.14, 0, 0);
    const fernGeom = new THREE.ShapeGeometry(fernShape, 4);
    const fPos = fernGeom.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fy = fPos.getY(i);
      fPos.setZ(i, Math.pow(Math.max(0, fy / 0.48), 1.8) * 0.22);
    }
    fernGeom.computeVertexNormals();

    const fernClusters = [];
    for (let i = 0; i < 48; i++) {
      const nearWaterfall = i < 18;
      let fx, fy, fz, dirY;
      if (nearWaterfall) {
        fx = (i % 2 === 0 ? wf.minX - 0.08 : wf.maxX + 0.08) + (hash1D(i, 307) - 0.5) * 0.55;
        fy = 0.25 + hash1D(i, 311) * 2.15;
        fz = pMaxZ + 0.22 + (1 - fy / pY) * 0.25;
        dirY = (hash1D(i, 313) - 0.5) * 1.1;
      } else if (i < 34) {
        fx = lerp(pMinX + 0.2, wf.minX - 0.3, hash1D(i, 317));
        fy = 0.25 + hash1D(i, 331) * 2.25;
        fz = pMaxZ + 0.15 + (1 - fy / pY) * 0.28;
        dirY = (hash1D(i, 337) - 0.5) * 0.9;
      } else {
        fx = pMinX - 0.18 - (1 - hash1D(i, 347)) * 0.22;
        fy = 0.35 + hash1D(i, 349) * 2.1;
        fz = lerp(pMinZ + 1.0, pMaxZ - 0.3, hash1D(i, 353));
        dirY = -Math.PI * 0.5 + (hash1D(i, 359) - 0.5) * 0.8;
      }
      fernClusters.push({ fx, fy, fz, dirY, scale: 0.72 + hash1D(i, 367) * 0.55 });
    }
    const fernInst = new THREE.InstancedMesh(fernGeom, instFernMat, fernClusters.length * 3);
    let fi = 0;
    for (const fc of fernClusters) {
      for (let k = -1; k <= 1; k++) {
        dummy.position.set(fc.fx, fc.fy, fc.fz);
        dummy.rotation.set(0.42 + Math.abs(k) * 0.18, fc.dirY + k * 0.45, k * 0.15);
        dummy.scale.setScalar(fc.scale * (k === 0 ? 1.08 : 0.85));
        dummy.updateMatrix();
        fernInst.setMatrixAt(fi, dummy.matrix);
        cTmp.setHex(k === 0 ? 0x5c8b3c : 0x456e32);
        fernInst.setColorAt(fi, cTmp);
        fi++;
      }
    }
    fernInst.instanceMatrix.needsUpdate = true;
    fernInst.instanceColor.needsUpdate = true;
    fernInst.castShadow = false;
    plateauGroup.add(fernInst);

    // 3.4 高台顶面（y = +2.80）：青苔地 + 神社石板铺装
    const topShape = new THREE.Shape();
    topShape.moveTo(pMinX, -pMinZ);
    topShape.lineTo(pMaxX, -pMinZ);
    topShape.lineTo(pMaxX, -pMaxZ);
    topShape.lineTo(wf.maxX, -pMaxZ);
    topShape.lineTo(wf.maxX, -wf.z);
    topShape.lineTo(wf.minX, -wf.z);
    topShape.lineTo(wf.minX, -pMaxZ);
    topShape.lineTo(pMinX, -pMaxZ);
    topShape.closePath();

    const topGeom = new THREE.ShapeGeometry(topShape, 1);
    topGeom.rotateX(-Math.PI * 0.5);
    plateauGroup.add(makeMesh(topGeom, shared.moss, {
      position: [0, pY, 0],
      name: 'PlateauMossTop',
      castShadow: false,
      receiveShadow: true,
    }));

    const topSlabs = [];
    for (let z = -5.45; z >= -9.0; z -= 0.78) {
      topSlabs.push({ x: 8.35, z, w: 1.25, d: 0.68 });
      topSlabs.push({ x: 9.65, z, w: 1.25, d: 0.68 });
    }
    for (let x = 6.2; x <= 11.4; x += 0.95) {
      topSlabs.push({ x, z: -7.25, w: 0.86, d: 0.72 });
    }
    const chozuyaPts = [
      [7.4, -6.4], [6.4, -6.4], [5.4, -6.4], [4.5, -6.4], [3.6, -6.4],
      [6.4, -7.4], [5.8, -8.0],
    ];
    for (const [cx, cz] of chozuyaPts) {
      topSlabs.push({ x: cx, z: cz, w: 0.82, d: 0.68 });
    }
    for (let z = -7.6; z >= -11.4; z -= 0.68) {
      topSlabs.push({ x: 12.15, z, w: 0.74, d: 0.56 });
    }
    for (let x = pMinX + 0.4; x <= wf.minX - 0.3; x += 0.92) topSlabs.push({ x, z: pMaxZ - 0.22, w: 0.88, d: 0.46 });
    for (let x = wf.maxX + 0.4; x <= st.minX - 0.3; x += 0.92) topSlabs.push({ x, z: pMaxZ - 0.22, w: 0.88, d: 0.46 });
    for (let x = st.maxX + 0.4; x <= pMaxX - 0.4; x += 0.92) topSlabs.push({ x, z: pMaxZ - 0.22, w: 0.88, d: 0.46 });
    for (let z = pMinZ + 0.5; z <= pMaxZ - 0.4; z += 0.92) topSlabs.push({ x: pMinX + 0.22, z, w: 0.46, d: 0.88 });

    const slabGeom = new THREE.BoxGeometry(1, 0.07, 1);
    const slabInst = new THREE.InstancedMesh(slabGeom, instStoneMat, topSlabs.length);
    topSlabs.forEach((sl, i) => {
      dummy.position.set(sl.x, pY + 0.025, sl.z);
      dummy.rotation.set(0, (hash1D(i, 401) - 0.5) * 0.03, 0);
      dummy.scale.set(sl.w, 1, sl.d);
      dummy.updateMatrix();
      slabInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(i % 3 === 0 ? 0xa5a198 : i % 3 === 1 ? 0x95918a : 0xb0aba1);
      slabInst.setColorAt(i, cTmp);
    });
    slabInst.instanceMatrix.needsUpdate = true;
    slabInst.instanceColor.needsUpdate = true;
    slabInst.castShadow = false;
    slabInst.receiveShadow = true;
    plateauGroup.add(slabInst);
  }
  group.add(plateauGroup);

  // --------------------------------------------------------------------------
  // 4. 枯山水、苔地迷你蘑菇与画室温暖碎石苔缘底板（静件合批）
  // --------------------------------------------------------------------------
  const karesansuiGroup = new THREE.Group();
  karesansuiGroup.name = 'KaresansuiAndMossDetails';
  {
    const ksBatch = createStaticBatcher();
    const ks = GARDEN.karesansui;
    const sandMat = createToonMaterial({
      color: 0xffffff,
      map: getTexture('karesansui'),
      rimStrength: 0.22,
    });
    const sandGeom = new THREE.PlaneGeometry(ks.width, ks.depth);
    sandGeom.rotateX(-Math.PI * 0.5);
    karesansuiGroup.add(makeMesh(sandGeom, sandMat, {
      position: [ks.x, ks.y + 0.015, ks.z],
      name: 'KaresansuiSand',
      castShadow: false,
      receiveShadow: true,
    }));

    // 矮石缘围框（合批）
    const curbH = 0.13;
    const curbT = 0.14;
    const curbMat = shared.stoneDark;
    const hw = ks.width * 0.5 + curbT * 0.5;
    const hd = ks.depth * 0.5 + curbT * 0.5;
    ksBatch.add(new THREE.BoxGeometry(ks.width + curbT * 2, curbH, curbT), curbMat, { position: [ks.x, curbH * 0.5, ks.z - hd] });
    ksBatch.add(new THREE.BoxGeometry(ks.width + curbT * 2, curbH, curbT), curbMat, { position: [ks.x, curbH * 0.5, ks.z + hd] });
    ksBatch.add(new THREE.BoxGeometry(curbT, curbH, ks.depth), curbMat, { position: [ks.x - hw, curbH * 0.5, ks.z] });
    ksBatch.add(new THREE.BoxGeometry(curbT, curbH, ks.depth), curbMat, { position: [ks.x + hw, curbH * 0.5, ks.z] });

    // 5 块高低不一的苔石与青苔领圈（合批）
    const ksRocks = [
      { lx: (0.34 - 0.5) * ks.width, lz: (0.34 - 0.5) * ks.depth, sx: 0.42, sy: 0.62, sz: 0.36, ry: 0.4 },
      { lx: (0.68 - 0.5) * ks.width, lz: (0.66 - 0.5) * ks.depth, sx: 0.48, sy: 0.36, sz: 0.42, ry: 1.2 },
      { lx: (0.56 - 0.5) * ks.width, lz: (0.24 - 0.5) * ks.depth, sx: 0.30, sy: 0.28, sz: 0.26, ry: 2.1 },
      { lx: (0.34 - 0.5) * ks.width - 0.32, lz: (0.34 - 0.5) * ks.depth + 0.18, sx: 0.24, sy: 0.26, sz: 0.22, ry: 0.9 },
      { lx: (0.68 - 0.5) * ks.width + 0.30, lz: (0.66 - 0.5) * ks.depth - 0.16, sx: 0.22, sy: 0.19, sz: 0.20, ry: 1.8 },
    ];
    const rockUnitGeom = new THREE.DodecahedronGeometry(1, 1);
    const mossCollarGeom = new THREE.SphereGeometry(1, 8, 5);
    for (const rk of ksRocks) {
      const rx = ks.x + rk.lx;
      const rz = ks.z + rk.lz;
      ksBatch.add(rockUnitGeom, shared.stoneDark, {
        position: [rx, ks.y + rk.sy * 0.42, rz],
        rotation: [0.15, rk.ry, 0.1],
        scale: [rk.sx, rk.sy, rk.sz],
        outline: true,
        outlineScale: 1.035,
      });
      ksBatch.add(mossCollarGeom, shared.moss, {
        position: [rx, ks.y + 0.05, rz],
        scale: [rk.sx * 1.18, 0.08, rk.sz * 1.18],
        castShadow: false,
      });
    }

    // 砂面零星红枫叶（8 片合批，关闭 castShadow）
    const mapleLeafGeom = createMapleLeafGeometry(0.16);
    const mapleLeafMat = createToonMaterial({ color: PALETTE.mapleDeep, side: THREE.DoubleSide, rimStrength: 0.35 });
    const leafSpots = [
      [-0.95, 1.35, 0.4], [0.75, -0.45, 1.8], [-0.25, 0.55, 2.5], [1.05, 1.65, 0.9],
      [-1.15, -1.55, 3.1], [0.22, -1.75, 1.2], [-0.45, 1.85, 2.1], [0.95, 0.35, 4.2],
    ];
    for (const [lx, lz, ry] of leafSpots) {
      ksBatch.add(mapleLeafGeom, mapleLeafMat, {
        position: [ks.x + lx, ks.y + 0.028, ks.z + lz],
        rotation: [0, ry, 0],
        castShadow: false,
      });
    }

    // 斜靠枯山水边缘的竹耙（合批，细耙齿关闭 castShadow）
    const rm = new THREE.Matrix4().compose(
      new THREE.Vector3(ks.x + ks.width * 0.5 - 0.12, ks.y + 0.10, ks.z + 1.85),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.28, -0.55, -0.42)),
      new THREE.Vector3(1, 1, 1)
    );
    ksBatch.add(new THREE.CylinderGeometry(0.022, 0.025, 1.48, 8), shared.bambooDry, { position: [0, 0.72, 0], parentMatrix: rm });
    ksBatch.add(new THREE.BoxGeometry(0.46, 0.045, 0.045), shared.warmWood, { position: [0, 0.04, 0], castShadow: false, parentMatrix: rm });
    const toothGeom = new THREE.BoxGeometry(0.024, 0.095, 0.028);
    for (let t = -2; t <= 2; t++) {
      ksBatch.add(toothGeom, shared.warmWood, { position: [t * 0.095, -0.02, 0.015], castShadow: false, parentMatrix: rm });
    }

    // 画室架空柱下方温暖细碎石/苔藓边缘底板 + 柔和碎石/苔藓边框
    const sp = STUDIO.platform;
    const gravelPadW = (sp.maxX - sp.minX) + 1.35;
    const gravelPadD = (sp.maxZ - sp.minZ) + 1.35;
    const padCenterX = (sp.minX + sp.maxX) * 0.5 + 0.15;
    const padCenterZ = (sp.minZ + sp.maxZ) * 0.5 + 0.15;
    karesansuiGroup.add(makeMesh(
      new THREE.PlaneGeometry(gravelPadW, gravelPadD).rotateX(-Math.PI * 0.5),
      studioGravelMat,
      {
        position: [padCenterX, 0.014, padCenterZ],
        name: 'StudioWarmGravelPad',
        castShadow: false,
        receiveShadow: true,
      }
    ));

    // 画室砂砾带前缘与右缘矮石边（合批）
    ksBatch.add(new THREE.BoxGeometry(gravelPadW, 0.09, 0.12), shared.stoneDark, {
      position: [padCenterX, 0.045, sp.maxZ + 0.82],
    });
    ksBatch.add(new THREE.BoxGeometry(0.12, 0.09, gravelPadD), shared.stoneDark, {
      position: [sp.maxX + 0.82, 0.045, padCenterZ],
    });

    // 沿画室砂砾带前缘/右缘点缀细小圆润过渡苔团与细碎石（关闭 castShadow，进一步柔化硬边）
    const edgeMossGeom = new THREE.SphereGeometry(0.18, 7, 5);
    const edgePebbleGeom = new THREE.DodecahedronGeometry(0.085, 0);
    for (let i = 0; i < 14; i++) {
      const u = (i + 0.5) / 14;
      const fx = lerp(sp.minX - 0.35, sp.maxX + 0.65, u);
      const jitterZ = (hash1D(i, 811) - 0.5) * 0.18;
      if (i % 2 === 0) {
        ksBatch.add(edgeMossGeom, shared.moss, {
          position: [fx, 0.035, sp.maxZ + 0.72 + jitterZ],
          scale: [1.1 + hash1D(i, 821) * 0.7, 0.32, 0.85 + hash1D(i, 823) * 0.5],
          castShadow: false,
        });
      } else {
        ksBatch.add(edgePebbleGeom, shared.stone, {
          position: [fx, 0.03, sp.maxZ + 0.66 + jitterZ],
          rotation: [0.2, hash1D(i, 827) * 3.1, 0.1],
          scale: [1.1, 0.45, 0.9],
          castShadow: false,
        });
      }
    }
    for (let i = 0; i < 12; i++) {
      const u = (i + 0.5) / 12;
      const fz = lerp(sp.minZ - 0.35, sp.maxZ + 0.65, u);
      const jitterX = (hash1D(i, 839) - 0.5) * 0.18;
      if (i % 2 === 0) {
        ksBatch.add(edgeMossGeom, shared.moss, {
          position: [sp.maxX + 0.72 + jitterX, 0.035, fz],
          scale: [0.85 + hash1D(i, 853) * 0.5, 0.32, 1.1 + hash1D(i, 857) * 0.7],
          castShadow: false,
        });
      } else {
        ksBatch.add(edgePebbleGeom, shared.stone, {
          position: [sp.maxX + 0.66 + jitterX, 0.03, fz],
          rotation: [0.1, hash1D(i, 859) * 3.1, 0.2],
          scale: [0.9, 0.45, 1.1],
          castShadow: false,
        });
      }
    }

    ksBatch.flush(karesansuiGroup, 'KaresansuiStatic');

    // 青苔丘阴面迷你蘑菇（InstancedMesh，关闭 castShadow）
    const mushSpots = [
      [-3.4, -4.4], [-3.55, -4.2], [-3.25, -4.55], [-0.8, -4.45], [-0.65, -4.35],
      [-12.6, 2.8], [-12.4, 3.0], [-12.5, 5.4], [-12.3, 5.6], [-11.8, 10.6], [-11.6, 10.8],
      [-4.4, 5.2], [-4.25, 5.35], [-4.1, 9.8], [-3.9, 10.0],
      [4.2, -3.5], [4.4, -3.3], [4.3, 0.4], [4.5, 0.6],
      [11.8, 4.8], [12.0, 5.0], [11.9, 8.2], [12.1, 8.4], [12.3, 8.25],
      [11.6, 1.4], [11.8, 1.6], [6.2, -2.5], [6.4, -2.3],
      [-2.2, -8.5], [-2.0, -8.3], [0.8, -10.2], [1.0, -10.0],
    ];
    const stalkGeom = new THREE.CylinderGeometry(0.014, 0.022, 0.09, 6);
    const capGeom = new THREE.SphereGeometry(0.055, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const stalkMat = createToonMaterial({ color: 0xf4ebd8, rimStrength: 0.25 });
    const capMat = createToonMaterial({ color: 0xffffff, rimStrength: 0.35 });
    const stalkInst = new THREE.InstancedMesh(stalkGeom, stalkMat, mushSpots.length);
    const capInst = new THREE.InstancedMesh(capGeom, capMat, mushSpots.length);
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const capPalette = [0xc9643b, 0xd88844, 0xa84b36, 0xe2a858];
    mushSpots.forEach(([mx, mz], i) => {
      const my = (mx > PLATEAU.minX && mz < PLATEAU.maxZ) ? PLATEAU.y : sampleCourtyardY(mx, mz);
      const sc = 0.72 + hash1D(i, 503) * 0.65;
      const tiltX = (hash1D(i, 509) - 0.5) * 0.25;
      const tiltZ = (hash1D(i, 521) - 0.5) * 0.25;
      dummy.position.set(mx, my + 0.04 * sc, mz);
      dummy.rotation.set(tiltX, hash1D(i, 523) * 6.28, tiltZ);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      stalkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mx + tiltZ * 0.03, my + 0.082 * sc, mz + tiltX * 0.03);
      dummy.scale.set(sc * 1.1, sc * 0.85, sc * 1.1);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(capPalette[i % capPalette.length]);
      capInst.setColorAt(i, cTmp);
    });
    stalkInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    capInst.instanceColor.needsUpdate = true;
    stalkInst.castShadow = false;
    capInst.castShadow = false;
    karesansuiGroup.add(stalkInst, capInst);
  }
  group.add(karesansuiGroup);

  // --------------------------------------------------------------------------
  // 5. 两条主线道路：平地参道 + 庭院小径（主径与分岔飞石路）
  // --------------------------------------------------------------------------
  const pathsGroup = new THREE.Group();
  pathsGroup.name = 'PathsAndSando';
  {
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const pathBatch = createStaticBatcher();

    const sandoLen = 13.5 - 3.6;
    const sandoZCenter = (13.5 + 3.6) * 0.5;
    pathsGroup.add(makeMesh(
      new THREE.PlaneGeometry(3.35, sandoLen).rotateX(-Math.PI * 0.5),
      gravelBedMat,
      { position: [SHRINE.axisX, 0.016, sandoZCenter], castShadow: false, receiveShadow: true }
    ));

    // 参道两侧低矮石缘（合批）
    const sandoCurbGeom = new THREE.BoxGeometry(0.14, 0.10, sandoLen);
    pathBatch.add(sandoCurbGeom, shared.stoneDark, { position: [SHRINE.axisX - 1.70, 0.05, sandoZCenter] });
    pathBatch.add(sandoCurbGeom, shared.stoneDark, { position: [SHRINE.axisX + 1.70, 0.05, sandoZCenter] });

    // 檐廊正下方大踏脚石
    const es = STUDIO.engawaSteps.steppingStone;
    pathBatch.add(new THREE.CylinderGeometry(0.68, 0.74, 0.14, 10), shared.stone, {
      position: [es.x, 0.06, es.z],
      scale: [1.22, 1.0, 0.78],
      outline: true,
      outlineScale: 1.03,
    });
    pathBatch.flush(pathsGroup, 'PathsStatic');

    const sandoSlabs = [];
    for (let z = 13.1; z >= 3.85; z -= 0.92) {
      sandoSlabs.push({ x: SHRINE.axisX, z, w: 1.75, d: 0.80 });
    }
    const gateCurve = new THREE.CatmullRomCurve3(PATHS.gardenMain.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    for (let i = 0; i < 6; i++) {
      const u = i / 13.5;
      const pt = gateCurve.getPointAt(u);
      const tan = gateCurve.getTangentAt(u);
      sandoSlabs.push({ x: pt.x, z: pt.z, w: 1.18, d: 0.62, ry: Math.atan2(tan.x, tan.z) });
    }

    const slabGeom = new THREE.BoxGeometry(1, 0.075, 1);
    const sandoSlabInst = new THREE.InstancedMesh(slabGeom, instStoneMat, sandoSlabs.length);
    sandoSlabs.forEach((s, i) => {
      dummy.position.set(s.x, 0.032, s.z);
      dummy.rotation.set(0, s.ry || (hash1D(i, 601) - 0.5) * 0.025, 0);
      dummy.scale.set(s.w, 1, s.d);
      dummy.updateMatrix();
      sandoSlabInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(i % 2 === 0 ? 0xa5a098 : 0x97938c);
      sandoSlabInst.setColorAt(i, cTmp);
    });
    sandoSlabInst.instanceMatrix.needsUpdate = true;
    sandoSlabInst.instanceColor.needsUpdate = true;
    sandoSlabInst.castShadow = false;
    sandoSlabInst.receiveShadow = true;
    pathsGroup.add(sandoSlabInst);

    const steppingStones = [];
    for (let i = 6; i <= 12; i++) {
      const u = clamp(i / 13.0, 0, 0.94);
      const pt = gateCurve.getPointAt(u);
      steppingStones.push({
        x: pt.x + (i % 2 === 0 ? -0.10 : 0.10),
        z: pt.z,
        rx: 0.42 + hash1D(i, 613) * 0.14,
        rz: 0.34 + hash1D(i, 617) * 0.12,
        ry: hash1D(i, 619) * 3.14,
      });
    }

    const leftBranchPts = PATHS.gardenBranch.slice(0, 4).map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const leftBranchCurve = new THREE.CatmullRomCurve3(leftBranchPts);
    const leftCount = 13;
    for (let i = 0; i <= leftCount; i++) {
      const pt = leftBranchCurve.getPointAt(i / leftCount);
      steppingStones.push({
        x: pt.x + (i % 2 === 0 ? 0.06 : -0.06),
        z: pt.z + (i % 2 === 0 ? -0.05 : 0.05),
        rx: 0.36 + hash1D(i, 641) * 0.12,
        rz: 0.30 + hash1D(i, 643) * 0.11,
        ry: hash1D(i, 647) * 3.14,
      });
    }

    const rightBranchPts = PATHS.gardenBranch.slice(5).map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const rightBranchCurve = new THREE.CatmullRomCurve3(rightBranchPts);
    const rightCount = 10;
    for (let i = 0; i <= rightCount; i++) {
      const pt = rightBranchCurve.getPointAt(i / rightCount);
      steppingStones.push({
        x: pt.x + (i % 2 === 0 ? -0.05 : 0.05),
        z: pt.z + (i % 2 === 0 ? 0.05 : -0.05),
        rx: 0.36 + hash1D(i, 653) * 0.12,
        rz: 0.31 + hash1D(i, 659) * 0.10,
        ry: hash1D(i, 661) * 3.14,
      });
    }

    const extraStones = [
      [-3.55, 5.15, 0.38, 0.32],
      [-3.42, 6.05, 0.40, 0.34],
      [-3.30, 6.92, 0.42, 0.34],
      [-0.35, 4.45, 0.36, 0.30],
      [2.45, 4.70, 0.38, 0.32],
    ];
    for (let i = 0; i < extraStones.length; i++) {
      const [sx, sz, rx, rz] = extraStones[i];
      steppingStones.push({ x: sx, z: sz, rx, rz, ry: i * 0.85 });
    }

    const stepGeom = new THREE.CylinderGeometry(1, 1.08, 0.09, 8);
    const stepInst = new THREE.InstancedMesh(stepGeom, instStoneMat, steppingStones.length);
    steppingStones.forEach((st, i) => {
      const ty = Math.max(0.0, sampleCourtyardY(st.x, st.z));
      dummy.position.set(st.x, ty + 0.03, st.z);
      dummy.rotation.set(0, st.ry, 0);
      dummy.scale.set(st.rx, 1, st.rz);
      dummy.updateMatrix();
      stepInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(i % 3 === 0 ? 0x9c988f : i % 3 === 1 ? 0x8d8a83 : 0xa9a49a);
      stepInst.setColorAt(i, cTmp);
    });
    stepInst.instanceMatrix.needsUpdate = true;
    stepInst.instanceColor.needsUpdate = true;
    stepInst.castShadow = false;
    stepInst.receiveShadow = true;
    pathsGroup.add(stepInst);
  }
  group.add(pathsGroup);

  // --------------------------------------------------------------------------
  // 6. 水路：高台小瀑布、卵石溪床、清透溪水、可动竹筒水器、石手水钵与双桥
  // --------------------------------------------------------------------------
  const waterGroup = new THREE.Group();
  waterGroup.name = 'StreamWaterfallAndBridges';
  const waterStaticBatch = createStaticBatcher();
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // 6.1 高台瀑布叠石与卡通流动小瀑布
  const wf = PLATEAU.waterfallNotch;
  const splashRings = [];
  {
    const cascadeRocks = [
      { pos: [wf.centerX - 0.42, 2.55, wf.z + 0.18], scale: [0.32, 0.35, 0.32] },
      { pos: [wf.centerX + 0.42, 2.48, wf.z + 0.16], scale: [0.34, 0.38, 0.30] },
      { pos: [wf.centerX, 1.65, wf.z + 0.25], scale: [0.46, 0.28, 0.34] },
      { pos: [wf.centerX - 0.46, 1.05, wf.z + 0.32], scale: [0.36, 0.48, 0.36] },
      { pos: [wf.centerX + 0.46, 0.95, wf.z + 0.34], scale: [0.38, 0.45, 0.34] },
      { pos: [wf.centerX - 0.58, 0.12, -4.75], scale: [0.42, 0.30, 0.38] },
      { pos: [wf.centerX + 0.62, 0.10, -4.68], scale: [0.44, 0.28, 0.40] },
    ];
    const rGeom = new THREE.DodecahedronGeometry(1, 0);
    for (const cr of cascadeRocks) {
      waterStaticBatch.add(rGeom, wetRockMat, { position: cr.pos, scale: cr.scale });
    }

    const wfSegsY = 18;
    const wfSegsX = 8;
    const wfPos = [];
    const wfUv = [];
    const wfIdx = [];
    for (let iy = 0; iy <= wfSegsY; iy++) {
      const v = iy / wfSegsY;
      const y = lerp(-0.10, PLATEAU.y + 0.02, v);
      const z = lerp(-4.72, wf.z + 0.18, Math.pow(v, 0.62));
      const halfW = lerp(0.46, 0.32, v);
      for (let ix = 0; ix <= wfSegsX; ix++) {
        const u = ix / wfSegsX;
        const x = wf.centerX + (u - 0.5) * 2.0 * halfW;
        wfPos.push(x, y, z + Math.sin(u * Math.PI) * 0.08);
        wfUv.push(u, v);
      }
    }
    const stride = wfSegsX + 1;
    for (let iy = 0; iy < wfSegsY; iy++) {
      for (let ix = 0; ix < wfSegsX; ix++) {
        const a = iy * stride + ix;
        const b = a + 1;
        const c = a + stride + 1;
        const d = a + stride;
        wfIdx.push(a, b, c, a, c, d);
      }
    }
    const wfGeom = new THREE.BufferGeometry();
    wfGeom.setAttribute('position', new THREE.Float32BufferAttribute(wfPos, 3));
    wfGeom.setAttribute('uv', new THREE.Float32BufferAttribute(wfUv, 2));
    wfGeom.setIndex(wfIdx);
    wfGeom.computeVertexNormals();
    waterGroup.add(makeMesh(wfGeom, waterfallMat, { name: 'WaterfallCurtain', castShadow: false, receiveShadow: false }));

    const ringGeom = new THREE.RingGeometry(0.18, 0.42, 20);
    ringGeom.rotateX(-Math.PI * 0.5);
    for (let r = 0; r < 2; r++) {
      const ring = makeMesh(ringGeom, foamMat, {
        position: [wf.centerX, -0.02, -4.68],
        castShadow: false,
        receiveShadow: false,
      });
      splashRings.push(ring);
      waterGroup.add(ring);
    }
  }

  // 6.2 卵石溪床（InstancedMesh，关闭 castShadow）+ 两岸苔石与清透流动溪水面
  {
    const pebbleCount = 310;
    const pebbleGeom = new THREE.DodecahedronGeometry(0.11, 1);
    const pebbleInst = new THREE.InstancedMesh(pebbleGeom, instPebbleMat, pebbleCount);
    const pebblePalette = [0x868480, 0x6f7378, 0x9b9182, 0x5d6166, 0xa8a095];
    for (let i = 0; i < pebbleCount; i++) {
      const u = hash1D(i, 701);
      const pt = STREAM_CURVE.getPointAt(u);
      const tan = STREAM_CURVE.getTangentAt(u);
      const nx = -tan.z;
      const nz = tan.x;
      const spread = (hash1D(i, 709) - 0.5) * 1.15;
      const px = pt.x + nx * spread;
      const pz = pt.z + nz * spread;
      const py = sampleCourtyardY(px, pz) + 0.03;

      dummy.position.set(px, py, pz);
      dummy.rotation.set(hash1D(i, 719) * 3.1, hash1D(i, 727) * 3.1, hash1D(i, 733) * 3.1);
      dummy.scale.set(
        0.65 + hash1D(i, 739) * 0.95,
        0.38 + hash1D(i, 743) * 0.35,
        0.65 + hash1D(i, 751) * 0.85
      );
      dummy.updateMatrix();
      pebbleInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(pebblePalette[i % pebblePalette.length]);
      pebbleInst.setColorAt(i, cTmp);
    }
    pebbleInst.instanceMatrix.needsUpdate = true;
    pebbleInst.instanceColor.needsUpdate = true;
    pebbleInst.castShadow = false;
    pebbleInst.receiveShadow = true;
    waterGroup.add(pebbleInst);

    const bankRocks = [];
    for (let i = 0; i < 36; i++) {
      const u = (i + 0.5) / 36;
      const pt = STREAM_CURVE.getPointAt(u);
      if (Math.abs(pt.z - 2.40) < 0.85 || Math.abs(pt.z - 4.55) < 0.72) continue;
      if (pt.z > 5.45) continue;
      const tan = STREAM_CURVE.getTangentAt(u);
      const sideSign = i % 2 === 0 ? 1 : -1;
      if (sideSign < 0 && pt.z > -2.1 && pt.z < 0.1) continue;
      const dist = 0.68 + hash1D(i, 761) * 0.25;
      const rx = pt.x - tan.z * sideSign * dist;
      const rz = pt.z + tan.x * sideSign * dist;
      bankRocks.push({ x: rx, z: rz, s: 0.18 + hash1D(i, 769) * 0.18, idx: i });
    }
    const bankRockGeom = new THREE.DodecahedronGeometry(1, 0);
    const bankRockInst = new THREE.InstancedMesh(bankRockGeom, instStoneMat, bankRocks.length);
    bankRocks.forEach((br, i) => {
      dummy.position.set(br.x, 0.04, br.z);
      dummy.rotation.set(hash1D(br.idx, 773), hash1D(br.idx, 787), 0);
      dummy.scale.set(br.s * 1.25, br.s * 0.72, br.s * 1.05);
      dummy.updateMatrix();
      bankRockInst.setMatrixAt(i, dummy.matrix);
      cTmp.setHex(i % 2 === 0 ? 0x7b7d7c : 0x8d8a84);
      bankRockInst.setColorAt(i, cTmp);
    });
    bankRockInst.instanceMatrix.needsUpdate = true;
    bankRockInst.instanceColor.needsUpdate = true;
    bankRockInst.castShadow = false;
    bankRockInst.receiveShadow = true;
    waterGroup.add(bankRockInst);

    const streamSegs = 64;
    const swPos = [];
    const swUv = [];
    const swIdx = [];
    const poolJoinY = Math.min(POOL.waterY, -0.22);
    for (let i = 0; i <= streamSegs; i++) {
      const u = i / streamSegs;
      const pt = STREAM_CURVE.getPointAt(u);
      const tan = STREAM_CURVE.getTangentAt(u).normalize();
      const nx = -tan.z;
      const nz = tan.x;
      const splashBoost = Math.exp(-Math.pow(u / 0.08, 2)) * 0.34;
      const mouthBlend = smoothstep(0.76, 1.0, u);
      const mouthExtend = mouthBlend * 0.32;
      const halfW = lerp(0.48, 0.62, u) + splashBoost + mouthBlend * 0.14;
      const px = pt.x + tan.x * mouthExtend;
      const pz = pt.z + tan.z * mouthExtend;
      const py = lerp(pt.y, poolJoinY, mouthBlend);
      swPos.push(px - nx * halfW, py, pz - nz * halfW);
      swPos.push(px + nx * halfW, py, pz + nz * halfW);
      swUv.push(0, u * 4.5, 1, u * 4.5);
    }
    for (let i = 0; i < streamSegs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 3;
      const d = a + 2;
      swIdx.push(a, b, c, a, c, d);
    }
    const swGeom = new THREE.BufferGeometry();
    swGeom.setAttribute('position', new THREE.Float32BufferAttribute(swPos, 3));
    swGeom.setAttribute('uv', new THREE.Float32BufferAttribute(swUv, 2));
    swGeom.setIndex(swIdx);
    swGeom.computeVertexNormals();
    waterGroup.add(makeMesh(swGeom, streamWaterMat, { name: 'StreamWaterSurface', castShadow: false, receiveShadow: false }));
  }

  // 6.3 可动竹筒水器（鹿威し，静件合批，活动竹筒保持独立枢轴）
  const shishiPos = GARDEN.streamFeatures.shishiOdoshi;
  const shishiGroup = new THREE.Group();
  shishiGroup.name = 'ShishiOdoshi';
  shishiGroup.position.set(shishiPos.x, shishiPos.y, shishiPos.z);

  const shishiMat = new THREE.Matrix4().makeTranslation(shishiPos.x, shishiPos.y, shishiPos.z);
  const standGeom = new THREE.CylinderGeometry(0.032, 0.036, 0.62, 8);
  waterStaticBatch.add(standGeom, shared.bamboo, { position: [0, 0.31, -0.14], parentMatrix: shishiMat });
  waterStaticBatch.add(standGeom, shared.bamboo, { position: [0, 0.31, 0.14], parentMatrix: shishiMat });
  waterStaticBatch.add(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), shared.bambooDry, {
    position: [0, 0.50, 0],
    rotation: [Math.PI * 0.5, 0, 0],
    castShadow: false,
    parentMatrix: shishiMat,
  });
  waterStaticBatch.add(new THREE.DodecahedronGeometry(0.16, 0), shared.stoneDark, {
    position: [-0.36, 0.10, 0],
    scale: [1.1, 0.72, 0.95],
    parentMatrix: shishiMat,
  });
  waterStaticBatch.add(new THREE.CylinderGeometry(0.028, 0.032, 0.85, 8), shared.bamboo, {
    position: [0.56, 0.42, 0.20],
    rotation: [0, 0, 0.08],
    parentMatrix: shishiMat,
  });
  waterStaticBatch.add(new THREE.CylinderGeometry(0.026, 0.026, 0.46, 8), shared.bamboo, {
    position: [0.42, 0.78, 0.08],
    rotation: [0.32, 0, 1.38],
    parentMatrix: shishiMat,
  });

  const trickleMat = createToonMaterial({ color: 0x9ce8ff, transparent: true, opacity: 0.78, depthWrite: false, rimStrength: 0.2 });
  shishiGroup.add(makeMesh(new THREE.CylinderGeometry(0.010, 0.015, 0.28, 6), trickleMat, {
    position: [0.28, 0.63, 0.0],
    castShadow: false,
  }));

  const shishiPivot = new THREE.Group();
  shishiPivot.position.set(0, 0.50, 0);
  const bambooTube = makeMesh(new THREE.CylinderGeometry(0.052, 0.056, 0.78, 10), shared.bamboo, {
    position: [0.02, 0, 0],
    rotation: [0, 0, Math.PI * 0.5],
    outline: true,
    outlineScale: 1.04,
  });
  const nodeRingGeom = new THREE.TorusGeometry(0.055, 0.008, 6, 12);
  shishiPivot.add(
    bambooTube,
    makeMesh(nodeRingGeom, shared.bambooDry, { position: [-0.20, 0, 0], rotation: [0, Math.PI * 0.5, 0], castShadow: false }),
    makeMesh(nodeRingGeom, shared.bambooDry, { position: [0.14, 0, 0], rotation: [0, Math.PI * 0.5, 0], castShadow: false }),
    makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 8), createToonMaterial({ color: 0x3b4d2a }), {
      position: [0.40, 0.005, 0],
      rotation: [0, 0, Math.PI * 0.5],
      castShadow: false,
    })
  );
  shishiGroup.add(shishiPivot);

  const pourArcGeom = createTaperedTube(
    [
      [0.36, 0.34, 0.0],
      [0.52, 0.26, 0.0],
      [0.64, 0.11, 0.0],
      [0.70, -0.05, 0.0],
    ],
    0.036,
    0.018,
    12,
    6
  );
  const pourArcMat = createToonMaterial({ color: 0xbaf2ff, transparent: true, opacity: 0.0, depthWrite: false, rimStrength: 0.25 });
  const pourArcMesh = makeMesh(pourArcGeom, pourArcMat, { castShadow: false, receiveShadow: false });
  pourArcMesh.visible = false;
  shishiGroup.add(pourArcMesh);

  const shishiSplashRing = makeMesh(
    new THREE.RingGeometry(0.06, 0.14, 16).rotateX(-Math.PI * 0.5),
    foamMat.clone(),
    { position: [0.68, -0.04, 0], castShadow: false, receiveShadow: false }
  );
  shishiSplashRing.visible = false;
  shishiGroup.add(shishiSplashRing);
  waterGroup.add(shishiGroup);

  // 6.4 石手水钵（蹲踞 Tsukubai，合批至 waterStaticBatch）
  {
    const tk = GARDEN.streamFeatures.tsukubai;
    const tkMat = new THREE.Matrix4().makeTranslation(tk.x, tk.y, tk.z);
    waterStaticBatch.add(new THREE.CylinderGeometry(0.32, 0.26, 0.38, 10), shared.stone, {
      position: [0, 0.19, 0],
      outline: true,
      outlineScale: 1.03,
      parentMatrix: tkMat,
    });
    waterStaticBatch.add(
      new THREE.CircleGeometry(0.22, 14).rotateX(-Math.PI * 0.5),
      createToonMaterial({ color: 0x58bce0, rimStrength: 0.35 }),
      { position: [0, 0.382, 0], castShadow: false, parentMatrix: tkMat }
    );
    waterStaticBatch.add(new THREE.CylinderGeometry(0.012, 0.014, 0.54, 6), shared.bambooDry, {
      position: [0.02, 0.405, 0.02],
      rotation: [0, 0.35, Math.PI * 0.5],
      castShadow: false,
      parentMatrix: tkMat,
    });
    waterStaticBatch.add(new THREE.CylinderGeometry(0.048, 0.044, 0.075, 10), shared.bambooDry, {
      position: [-0.14, 0.43, -0.04],
      rotation: [0.1, 0, 0.15],
      castShadow: false,
      parentMatrix: tkMat,
    });
    waterStaticBatch.add(new THREE.DodecahedronGeometry(0.14, 0), shared.stoneDark, {
      position: [-0.36, 0.08, 0.24],
      scale: [1.1, 0.65, 1.0],
      parentMatrix: tkMat,
    });
    waterStaticBatch.add(new THREE.DodecahedronGeometry(0.12, 0), shared.stoneDark, {
      position: [0.34, 0.07, 0.26],
      scale: [1.0, 0.62, 1.1],
      parentMatrix: tkMat,
    });
  }

  // 6.5 朱红小拱桥（19 块桥板、静态栏杆、望柱与黄铜拟宝珠全部按同材质 mergeGeometriesSafe 合批）
  {
    const ab = GARDEN.streamFeatures.archedBridge;
    const bridgeMat = new THREE.Matrix4().makeTranslation(ab.x, ab.y, ab.z);

    const halfSpan = ab.span * 0.5;
    const halfW = ab.width * 0.5;
    const archY = (u) => ab.archHeight * (1.0 - u * u);
    const archSlope = (u) => Math.atan2(-2.0 * ab.archHeight * u, halfSpan);

    const pierGeom = new THREE.BoxGeometry(0.32, 0.28, ab.width + 0.18);
    for (const sgn of [-1, 1]) {
      waterStaticBatch.add(pierGeom, shared.stoneDark, {
        position: [sgn * (halfSpan - 0.06), 0.02, 0],
        parentMatrix: bridgeMat,
      });
    }

    // 19 块弧形桥面木板
    const plankCount = 19;
    const plankGeom = new THREE.BoxGeometry(0.155, 0.065, ab.width);
    for (let i = 0; i < plankCount; i++) {
      const u = lerp(-0.96, 0.96, i / (plankCount - 1));
      const px = u * halfSpan;
      const py = archY(u);
      const slope = archSlope(u);
      waterStaticBatch.add(plankGeom, shared.engawaWood, {
        position: [px, py, 0],
        rotation: [0, 0, slope],
        parentMatrix: bridgeMat,
      });
    }

    // 两侧弧形主梁、朱红栏杆、5 对望柱与黄铜拟宝珠（装饰件关闭 castShadow）
    const mainPostGeom = new THREE.BoxGeometry(0.085, 0.64, 0.085);
    const subPostGeom = new THREE.BoxGeometry(0.085, 0.56, 0.085);
    const giboBaseGeom = new THREE.CylinderGeometry(0.052, 0.056, 0.07, 10);
    const giboBallGeom = new THREE.SphereGeometry(0.052, 10, 8);
    const giboTipGeom = new THREE.ConeGeometry(0.032, 0.065, 8);

    for (const zSgn of [-1, 1]) {
      const rz = zSgn * (halfW - 0.05);
      const girderPts = [];
      const topRailPts = [];
      const midRailPts = [];
      for (let i = 0; i <= 14; i++) {
        const u = lerp(-1.02, 1.02, i / 14);
        const gx = u * halfSpan;
        const gy = archY(u);
        girderPts.push([gx, gy - 0.06, rz]);
        topRailPts.push([gx, gy + 0.56, rz]);
        midRailPts.push([gx, gy + 0.30, rz]);
      }
      waterStaticBatch.add(createTaperedTube(girderPts, 0.065, 0.065, 20, 6), shared.darkWood, { parentMatrix: bridgeMat });
      waterStaticBatch.add(createTaperedTube(topRailPts, 0.042, 0.042, 20, 8), shared.vermilion, {
        outline: true,
        outlineScale: 1.04,
        parentMatrix: bridgeMat,
      });
      waterStaticBatch.add(createTaperedTube(midRailPts, 0.026, 0.026, 20, 6), shared.vermilion, { parentMatrix: bridgeMat });

      const postUs = [-0.96, -0.48, 0.0, 0.48, 0.96];
      for (let p = 0; p < postUs.length; p++) {
        const u = postUs[p];
        const px = u * halfSpan;
        const py = archY(u);
        const isMainPost = p === 0 || p === 2 || p === 4;
        const postH = isMainPost ? 0.64 : 0.56;
        waterStaticBatch.add(isMainPost ? mainPostGeom : subPostGeom, shared.vermilion, {
          position: [px, py + postH * 0.5 - 0.02, rz],
          parentMatrix: bridgeMat,
        });

        if (isMainPost) {
          const giboY = py + postH;
          waterStaticBatch.add(giboBaseGeom, shared.brass, {
            position: [px, giboY + 0.02, rz],
            castShadow: false,
            parentMatrix: bridgeMat,
          });
          waterStaticBatch.add(giboBallGeom, shared.brass, {
            position: [px, giboY + 0.075, rz],
            castShadow: false,
            outline: true,
            outlineScale: 1.05,
            parentMatrix: bridgeMat,
          });
          waterStaticBatch.add(giboTipGeom, shared.brass, {
            position: [px, giboY + 0.135, rz],
            castShadow: false,
            parentMatrix: bridgeMat,
          });
        }
      }
    }
  }

  // 6.6 下游贴水曲折木板桥（八ツ橋，全部合批至 waterStaticBatch）
  {
    const pb = GARDEN.streamFeatures.plankBridge;
    const pbMat = new THREE.Matrix4().makeTranslation(pb.x, pb.y, pb.z);
    const sections = [
      { pos: [-0.52, 0.0, -0.14], rotY: 0.16, len: 1.38 },
      { pos: [0.56, 0.015, 0.16], rotY: -0.18, len: 1.42 },
    ];
    const crossGeom = new THREE.BoxGeometry(0.09, 0.07, 0.62);
    const pileGeom = new THREE.CylinderGeometry(0.042, 0.046, 0.45, 7);

    for (const sec of sections) {
      const sm = new THREE.Matrix4()
        .compose(
          new THREE.Vector3(sec.pos[0], sec.pos[1], sec.pos[2]),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sec.rotY, 0)),
          new THREE.Vector3(1, 1, 1)
        )
        .premultiply(pbMat);
      const secPlankGeom = new THREE.BoxGeometry(sec.len, 0.06, 0.18);
      for (let k = -1; k <= 1; k++) {
        waterStaticBatch.add(secPlankGeom, shared.warmWood, { position: [0, 0, k * 0.20], parentMatrix: sm });
      }
      for (const sx of [-sec.len * 0.36, sec.len * 0.36]) {
        waterStaticBatch.add(crossGeom, shared.darkWood, { position: [sx, -0.06, 0], parentMatrix: sm });
        waterStaticBatch.add(pileGeom, shared.darkWood, { position: [sx, -0.26, -0.22], castShadow: false, parentMatrix: sm });
        waterStaticBatch.add(pileGeom, shared.darkWood, { position: [sx, -0.26, 0.22], castShadow: false, parentMatrix: sm });
      }
    }
  }

  waterStaticBatch.flush(waterGroup, 'StreamBridgesStatic');
  group.add(waterGroup);

  // --------------------------------------------------------------------------
  // 每帧更新：驱动竹筒水器（鹿威し）周期运动与瀑布落水泡沫
  // --------------------------------------------------------------------------
  function update(simCtx) {
    const t = simCtx.t;

    const st = shishiOdoshiState(t);
    shishiPivot.rotation.z = -st.angle;

    if (st.pouring > 0.02) {
      pourArcMesh.visible = true;
      pourArcMat.opacity = clamp(st.pouring * 0.85, 0, 0.85);
      pourArcMesh.scale.set(1, 0.7 + st.pouring * 0.35, 1);

      shishiSplashRing.visible = true;
      const rs = 0.6 + st.pouring * 1.1;
      shishiSplashRing.scale.setScalar(rs);
      shishiSplashRing.material.opacity = st.pouring * 0.75;
    } else {
      pourArcMesh.visible = false;
      if (st.knock > 0.05) {
        shishiSplashRing.visible = true;
        shishiSplashRing.scale.setScalar(1.0 + (1.0 - st.knock) * 0.75);
        shishiSplashRing.material.opacity = st.knock * 0.6;
      } else {
        shishiSplashRing.visible = false;
      }
    }

    for (let i = 0; i < splashRings.length; i++) {
      const phase = ((t * 0.65 + i * 0.5) % 1.0 + 1.0) % 1.0;
      const sc = 0.55 + phase * 1.15;
      splashRings[i].scale.setScalar(sc);
    }
  }

  return { group, update };
}
