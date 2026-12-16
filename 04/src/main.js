import * as THREE from 'three';
import { SimulationClock, cloudCenterAt, clamp } from './core/events.js';
import {
  GLOBAL_UNIFORMS,
  updateGlobalUniforms,
  markMaterialsTexturesNeedsUpdate,
  disposeMaterials,
} from './core/materials.js';
import { markAllTexturesNeedsUpdate, disposeTextures } from './core/textures.js';
import { disposeGeometryResources } from './core/geometry.js';
import { createSkyDomeMaterial } from './render/SpecialShaders.js';
import { PostPipeline } from './render/PostPipeline.js';
import { POOL, STUDIO } from './core/layout.js';

import { createTerrainBaseModule } from './modules/terrainBase.js';
import { createStudioArchModule } from './modules/studioArch.js';
import { createStudioInteriorModule } from './modules/studioInterior.js';
import { createFlowerAndPoolModule } from './modules/flowerAndPool.js';
import { createShrineModule } from './modules/shrine.js';
import { createGardenFoliageModule } from './modules/gardenFoliage.js';
import { createAtmosphereLifeModule } from './modules/atmosphereLife.js';
import { createCameraController } from './camera/viewpoints.js';
import { installVideoExport } from './camera/videoExport.js';
import { createAudioEngine } from './core/audioEngine.js';

const canvas = document.getElementById('scene-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec6e8);
scene.fog = new THREE.FogExp2(0xdce6f0, 0.0055);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.2, 220);
camera.position.set(0, 18.5, 31.5);

// 1. 秋日晴朗午后 / 逢魔黄昏 / 蓝调观星夜三段天空穹顶
const skyDomeMaterial = createSkyDomeMaterial();
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 20), skyDomeMaterial);
skyDome.name = 'skyDome';
scene.add(skyDome);

// 2. 光照层次：偏西暖金斜阳 + 冷蓝天光/暖地反光 + 室内观星球冷蓝/淡金点光
const sunLight = new THREE.DirectionalLight(0xffe0a8, 2.35);
sunLight.position.set(-16, 21.5, -27);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 4;
sunLight.shadow.camera.far = 75;
sunLight.shadow.camera.left = -19.5;
sunLight.shadow.camera.right = 19.5;
sunLight.shadow.camera.top = 19.5;
sunLight.shadow.camera.bottom = -19.5;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.045;
scene.add(sunLight);
GLOBAL_UNIFORMS.uSunDir.value.copy(sunLight.position).normalize();

const hemiLight = new THREE.HemisphereLight(0xa4c8f2, 0x5c537a, 0.88);
scene.add(hemiLight);

// 柔和正面补光（让剖面与画室前侧读得清，不破坏冷暖主关系）
const fillLight = new THREE.DirectionalLight(0xdbe8ff, 0.38);
fillLight.position.set(14, 12, 22);
scene.add(fillLight);

// 观星球冷蓝-淡金主点光（照亮画室内部榻榻米与物件）
const orreryLight = new THREE.PointLight(0x7cc8ff, 2.2, 8.5, 1.5);
orreryLight.position.set(STUDIO.orrery.x, STUDIO.orrery.y + 0.15, STUDIO.orrery.z);
scene.add(orreryLight);

// 画室纸灯笼与行灯暖光
const studioLanternLight = new THREE.PointLight(0xffbe6b, 1.15, 7.2, 1.7);
studioLanternLight.position.set(-7.4, 3.0, -3.6);
scene.add(studioLanternLight);

// ── C1: 三段氛围预设与平滑插值状态（午后 / 黄昏 / 观星夜） ──────────────
const MOOD_ORDER = Object.freeze(['afternoon', 'dusk', 'night']);
const MOOD_PRESETS = Object.freeze({
  afternoon: {
    sunPos: new THREE.Vector3(-16.0, 21.5, -27.0),
    sunColor: new THREE.Color(0xffe0a8),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color(0xa4c8f2),
    hemiGround: new THREE.Color(0x5c537a),
    hemiIntensity: 0.88,
    fillColor: new THREE.Color(0xdbe8ff),
    fillIntensity: 0.38,
    fogColor: new THREE.Color(0xdce6f0),
    bgColor: new THREE.Color(0x9ec6e8),
    shadowTint: new THREE.Color(0x4a4d82),
    rimColor: new THREE.Color(0xffd68a),
    waterMoodTint: new THREE.Color(1.0, 1.0, 1.0),
    exposure: 1.06,
  },
  dusk: {
    sunPos: new THREE.Vector3(-26.0, 9.2, -19.0),
    sunColor: new THREE.Color(0xff9254),
    sunIntensity: 1.85,
    hemiSky: new THREE.Color(0xc9809c),
    hemiGround: new THREE.Color(0x4d385a),
    hemiIntensity: 0.78,
    fillColor: new THREE.Color(0xe6a8a0),
    fillIntensity: 0.32,
    fogColor: new THREE.Color(0xc7897e),
    bgColor: new THREE.Color(0x885c78),
    shadowTint: new THREE.Color(0x4e3768),
    rimColor: new THREE.Color(0xff9e5c),
    waterMoodTint: new THREE.Color(1.02, 0.82, 0.72),
    exposure: 1.03,
  },
  night: {
    sunPos: new THREE.Vector3(14.0, 23.0, -22.0),
    sunColor: new THREE.Color(0x88aae8),
    sunIntensity: 0.62,
    hemiSky: new THREE.Color(0x3a5288),
    hemiGround: new THREE.Color(0x1f2442),
    hemiIntensity: 0.56,
    fillColor: new THREE.Color(0x5e78b4),
    fillIntensity: 0.24,
    fogColor: new THREE.Color(0x1c2846),
    bgColor: new THREE.Color(0x101830),
    shadowTint: new THREE.Color(0x283462),
    rimColor: new THREE.Color(0x9ac4ff),
    waterMoodTint: new THREE.Color(0.19, 0.27, 0.44),
    exposure: 1.00,
  },
});

let currentMood = 'afternoon';
const moodWeights = { afternoon: 1.0, dusk: 0.0, night: 0.0 };
const moodListeners = new Set();

function onMoodChange(listener) {
  if (typeof listener !== 'function') return () => {};
  moodListeners.add(listener);
  return () => moodListeners.delete(listener);
}

function getMood() {
  return clock.mode === 'export' ? 'afternoon' : currentMood;
}

function setMood(mode, immediate = false) {
  if (!MOOD_ORDER.includes(mode)) return false;
  if (clock.mode === 'export') return false;
  currentMood = mode;
  if (immediate) {
    moodWeights.afternoon = mode === 'afternoon' ? 1.0 : 0.0;
    moodWeights.dusk = mode === 'dusk' ? 1.0 : 0.0;
    moodWeights.night = mode === 'night' ? 1.0 : 0.0;
  }
  for (const fn of moodListeners) {
    try {
      fn(currentMood);
    } catch {
      // 忽略单个监听回调异常，确保主循环稳定
    }
  }
  window.dispatchEvent(new CustomEvent('scene-mood-change', { detail: { mode: currentMood } }));
  return true;
}

// ── C2: 点击与秋风微互动脉冲总线（浑天仪 / 坐垫橘猫 / 神社摇铃 / 秋风） ──
const INTERACTION_DURATIONS = Object.freeze({
  orrery: 3.5,
  cat: 3.5,
  shrineBell: 3.5,
  gust: 4.5,
});
const INTERACTION_KEYS = Object.freeze(['orrery', 'cat', 'shrineBell', 'gust']);
const interactionState = {
  orrery: INTERACTION_DURATIONS.orrery + 1,
  cat: INTERACTION_DURATIONS.cat + 1,
  shrineBell: INTERACTION_DURATIONS.shrineBell + 1,
  gust: INTERACTION_DURATIONS.gust + 1,
};

// 离线程序化 Web Audio 声景（默认静音，首次用户手势时创建 AudioContext）
const audioEngine = createAudioEngine();

function triggerInteraction(kind) {
  if (clock.mode === 'export' || document.documentElement.dataset.exportMode === 'true') {
    return false;
  }
  if (Object.prototype.hasOwnProperty.call(INTERACTION_DURATIONS, kind)) {
    interactionState[kind] = 0.0;
    audioEngine.triggerSfx(kind);
    return true;
  }
  return false;
}

function evalInteractionPulse(elapsed, duration) {
  if (elapsed < 0 || elapsed >= duration) return 0.0;
  const attack = clamp(elapsed / 0.18, 0.0, 1.0);
  const decay = Math.pow(clamp(1.0 - elapsed / duration, 0.0, 1.0), 2.0);
  return attack * decay;
}

function advanceInteractions(dt) {
  if (dt <= 0) return;
  for (const key of INTERACTION_KEYS) {
    const dur = INTERACTION_DURATIONS[key];
    if (interactionState[key] < dur) {
      interactionState[key] = Math.min(dur + 1, interactionState[key] + dt);
    }
  }
}

// 3. 后处理管线与确定性时钟
const pipeline = new PostPipeline(renderer, scene, camera);
const clock = new SimulationClock();
const sharedHooks = {
  waterMaterial: null,
  triggerRipple: null,
};

// 4. 装配 7 大场景模块 + 相机/UI/视频导出模块
const moduleCtx = {
  scene,
  camera,
  renderer,
  sharedHooks,
  setMood,
  getMood,
  onMoodChange,
  triggerInteraction,
};
const modules = [
  createTerrainBaseModule(moduleCtx),
  createStudioArchModule(moduleCtx),
  createStudioInteriorModule(moduleCtx),
  createFlowerAndPoolModule(moduleCtx),
  createShrineModule(moduleCtx),
  createGardenFoliageModule(moduleCtx),
  createAtmosphereLifeModule(moduleCtx),
];

for (const mod of modules) {
  if (mod && mod.group) scene.add(mod.group);
}

function toggleAudio() {
  if (clock.mode === 'export' || document.documentElement.dataset.exportMode === 'true') {
    return false;
  }
  const next = audioEngine.toggle();
  if (cameraController && typeof cameraController.setAudioUI === 'function') {
    cameraController.setAudioUI(next);
  }
  return next;
}

const cameraController = createCameraController({
  camera,
  domElement: canvas,
  uiContainer: document.getElementById('viewpoint-ui'),
  clock,
  setMood,
  getMood,
  onMoodChange,
  onTriggerGust: () => triggerInteraction('gust'),
  onToggleAudio: toggleAudio,
  isAudioEnabled: () => audioEngine.isEnabled(),
});

// 轻量 Raycaster 非穿透点击微互动与悬停光标检测（区分拖拽与单击：位移 < 6px 且未点到 UI）
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let pointerDownInfo = null;
let lastHoverCheckMs = 0;
const HOVER_THROTTLE_MS = 60;

function isEffectivelyVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

function findInteractiveKind(obj) {
  let cur = obj;
  while (cur) {
    const tag = cur.userData && (cur.userData.interactiveType || cur.userData.interactive);
    if (tag === 'orrery' || tag === 'cat' || tag === 'shrineBell') {
      return tag;
    }
    cur = cur.parent;
  }
  return null;
}

function isNonBlockingTransparent(obj) {
  if (obj.isPoints || obj.isLine || obj.isSprite) return true;
  const mat = obj.material;
  if (!mat) return true;
  const mats = Array.isArray(mat) ? mat : [mat];
  return mats.every((m) => {
    if (!m) return true;
    if (m.transparent && typeof m.opacity === 'number' && m.opacity < 0.2) return true;
    if (m.transparent && m.depthWrite === false && m.blending === THREE.AdditiveBlending) return true;
    return false;
  });
}

// 一次性构建局部 Raycast 目标表：交互网格 + 粗粒度不透明建筑/地形遮挡体（跳过 InstancedMesh/粒子/描边/小物件）
const raycastTargets = [];
{
  scene.updateMatrixWorld(true);
  const tmpScale = new THREE.Vector3();
  scene.traverse((obj) => {
    if (!obj || !obj.isMesh || obj === skyDome) return;
    if (obj.isInstancedMesh || obj.isPoints || obj.isLine || obj.isSprite) return;
    if (obj.userData && obj.userData.isOutline) return;

    if (findInteractiveKind(obj)) {
      raycastTargets.push(obj);
      return;
    }

    if (isNonBlockingTransparent(obj)) return;
    const geom = obj.geometry;
    if (!geom) return;
    if (!geom.boundingSphere) geom.computeBoundingSphere();
    if (!geom.boundingSphere) return;
    obj.getWorldScale(tmpScale);
    const maxScale = Math.max(Math.abs(tmpScale.x), Math.abs(tmpScale.y), Math.abs(tmpScale.z));
    if (geom.boundingSphere.radius * maxScale < 0.45) return;

    raycastTargets.push(obj);
  });
}

function pickInteractiveTarget(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(raycastTargets, false);
  for (let i = 0; i < hits.length; i++) {
    const obj = hits[i].object;
    if (!obj || obj === skyDome || !isEffectivelyVisible(obj)) continue;
    if (obj.userData && obj.userData.isOutline) continue;

    const kind = findInteractiveKind(obj);
    if (kind) return kind;

    if (isNonBlockingTransparent(obj)) continue;

    // 命中首个不透明非交互遮挡体即停止，防止穿透墙体/屋顶
    break;
  }
  return null;
}

function handlePointerDown(e) {
  if (clock.mode === 'export') return;
  if (e.button !== 0) return;
  if (e.target && typeof e.target.closest === 'function' && e.target.closest('#viewpoint-ui')) {
    pointerDownInfo = null;
    return;
  }
  pointerDownInfo = { id: e.pointerId, x: e.clientX, y: e.clientY };
}

function handlePointerUp(e) {
  if (!pointerDownInfo || e.pointerId !== pointerDownInfo.id) return;
  const dx = e.clientX - pointerDownInfo.x;
  const dy = e.clientY - pointerDownInfo.y;
  pointerDownInfo = null;

  if (clock.mode === 'export') return;
  if (document.documentElement.dataset.exportMode === 'true') return;
  if (Math.hypot(dx, dy) >= 6) return;

  const kind = pickInteractiveTarget(e.clientX, e.clientY);
  if (kind) {
    triggerInteraction(kind);
  }
}

function handlePointerMove(e) {
  if (clock.mode === 'export' || document.documentElement.dataset.exportMode === 'true') {
    if (canvas.style.cursor) canvas.style.cursor = '';
    return;
  }
  if (pointerDownInfo || e.buttons !== 0) {
    if (canvas.style.cursor) canvas.style.cursor = '';
    return;
  }
  const now = performance.now();
  if (now - lastHoverCheckMs < HOVER_THROTTLE_MS) return;
  lastHoverCheckMs = now;

  const kind = pickInteractiveTarget(e.clientX, e.clientY);
  canvas.style.cursor = kind ? 'pointer' : '';
}

canvas.addEventListener('pointerdown', handlePointerDown);
canvas.addEventListener('pointerup', handlePointerUp);
canvas.addEventListener('pointermove', handlePointerMove);

// 复用的光照插值临时向量（零每帧分配）
const tmpVec = new THREE.Vector3();

function blendColor3(out, cA, cD, cN, wA, wD, wN) {
  out.setRGB(
    cA.r * wA + cD.r * wD + cN.r * wN,
    cA.g * wA + cD.g * wD + cN.g * wN,
    cA.b * wA + cD.b * wD + cN.b * wN
  );
  return out;
}

function applyMoodLighting(wA, wD, wN, simCtx) {
  const A = MOOD_PRESETS.afternoon;
  const D = MOOD_PRESETS.dusk;
  const N = MOOD_PRESETS.night;

  // 太阳方向 / 颜色 / 强度
  tmpVec.set(
    A.sunPos.x * wA + D.sunPos.x * wD + N.sunPos.x * wN,
    A.sunPos.y * wA + D.sunPos.y * wD + N.sunPos.y * wN,
    A.sunPos.z * wA + D.sunPos.z * wD + N.sunPos.z * wN
  );
  sunLight.position.copy(tmpVec);
  GLOBAL_UNIFORMS.uSunDir.value.copy(tmpVec).normalize();

  blendColor3(sunLight.color, A.sunColor, D.sunColor, N.sunColor, wA, wD, wN);
  const baseSunInt = A.sunIntensity * wA + D.sunIntensity * wD + N.sunIntensity * wN;
  sunLight.intensity = baseSunInt * simCtx.sunVisibility;

  // 半球光与正面补光
  blendColor3(hemiLight.color, A.hemiSky, D.hemiSky, N.hemiSky, wA, wD, wN);
  blendColor3(hemiLight.groundColor, A.hemiGround, D.hemiGround, N.hemiGround, wA, wD, wN);
  hemiLight.intensity = A.hemiIntensity * wA + D.hemiIntensity * wD + N.hemiIntensity * wN;

  blendColor3(fillLight.color, A.fillColor, D.fillColor, N.fillColor, wA, wD, wN);
  fillLight.intensity = A.fillIntensity * wA + D.fillIntensity * wD + N.fillIntensity * wN;

  // 雾效、背景色与曝光
  blendColor3(scene.fog.color, A.fogColor, D.fogColor, N.fogColor, wA, wD, wN);
  blendColor3(scene.background, A.bgColor, D.bgColor, N.bgColor, wA, wD, wN);
  renderer.toneMappingExposure = A.exposure * wA + D.exposure * wD + N.exposure * wN;

  // 全局卡通阴影染色、逆光亮边颜色与池水氛围染色
  blendColor3(GLOBAL_UNIFORMS.uShadowTint.value, A.shadowTint, D.shadowTint, N.shadowTint, wA, wD, wN);
  blendColor3(GLOBAL_UNIFORMS.uRimColor.value, A.rimColor, D.rimColor, N.rimColor, wA, wD, wN);
  blendColor3(
    GLOBAL_UNIFORMS.uWaterMoodTint.value,
    A.waterMoodTint,
    D.waterMoodTint,
    N.waterMoodTint,
    wA,
    wD,
    wN
  );

  // 天空穹顶三段融合权重
  if (skyDomeMaterial.uniforms && skyDomeMaterial.uniforms.uMoodBlend) {
    skyDomeMaterial.uniforms.uMoodBlend.value.set(wA, wD, wN);
  }

  // 室内观星球与纸灯笼暖光（黄昏/观星夜柔和增强，互动脉冲联动）
  const interactOrrery = simCtx.interactions ? simCtx.interactions.orreryPulse : 0;
  const moodOrreryBoost = wD * 0.65 + wN * 1.35;
  const moodLanternBoost = wD * 0.55 + wN * 1.15;
  orreryLight.intensity = (2.1 + simCtx.studioCloud * 1.45 + moodOrreryBoost)
    + (simCtx.orrery.pulse + interactOrrery * 0.85) * 2.4;
  studioLanternLight.intensity = 1.05 + simCtx.studioCloud * 0.95 + moodLanternBoost;
}

function updateScene(simCtx) {
  const isExport = simCtx.mode === 'export' || clock.mode === 'export';
  audioEngine.setExporting(isExport);

  let wA = 1.0;
  let wD = 0.0;
  let wN = 0.0;
  let effectiveMode = 'afternoon';
  let interactions = { orreryPulse: 0, catPulse: 0, bellPulse: 0, gustPulse: 0 };

  if (!isExport) {
    const alpha = simCtx.dt > 0 ? 1.0 - Math.exp(-simCtx.dt * 2.4) : 0.0;
    const tA = currentMood === 'afternoon' ? 1.0 : 0.0;
    const tD = currentMood === 'dusk' ? 1.0 : 0.0;
    const tN = currentMood === 'night' ? 1.0 : 0.0;
    moodWeights.afternoon += (tA - moodWeights.afternoon) * alpha;
    moodWeights.dusk += (tD - moodWeights.dusk) * alpha;
    moodWeights.night += (tN - moodWeights.night) * alpha;
    const sum = Math.max(1e-5, moodWeights.afternoon + moodWeights.dusk + moodWeights.night);
    wA = moodWeights.afternoon / sum;
    wD = moodWeights.dusk / sum;
    wN = moodWeights.night / sum;
    effectiveMode = currentMood;

    advanceInteractions(simCtx.dt);
    interactions = {
      orreryPulse: evalInteractionPulse(interactionState.orrery, INTERACTION_DURATIONS.orrery),
      catPulse: evalInteractionPulse(interactionState.cat, INTERACTION_DURATIONS.cat),
      bellPulse: evalInteractionPulse(interactionState.shrineBell, INTERACTION_DURATIONS.shrineBell),
      gustPulse: evalInteractionPulse(interactionState.gust, INTERACTION_DURATIONS.gust),
    };

    if (interactions.gustPulse > 0.001 && typeof simCtx.windAt === 'function') {
      const baseWindAt = simCtx.windAt;
      const gPulse = interactions.gustPulse;
      simCtx.windAt = (x, z) => {
        const w = baseWindAt(x, z);
        const nextGust = Math.min(1.0, w.gust + gPulse * 0.85);
        const nextStrength = Math.min(1.5, (w.strength ?? 0.5) + gPulse * 0.9);
        const scale = w.strength > 1e-5 ? nextStrength / w.strength : 1.0;
        return {
          ...w,
          gust: nextGust,
          strength: nextStrength,
          vx: w.vx !== undefined ? w.vx * scale : w.vx,
          vz: w.vz !== undefined ? w.vz * scale : w.vz,
        };
      };
    }
  }

  simCtx.isExporting = isExport;
  simCtx.mood = { mode: effectiveMode, afternoon: wA, dusk: wD, night: wN };
  simCtx.interactions = interactions;

  const cloudC = cloudCenterAt(simCtx.t);
  updateGlobalUniforms(simCtx, cloudC);
  applyMoodLighting(wA, wD, wN, simCtx);

  // 驱动甜点水池阵风细纹 uniform
  if (sharedHooks.waterMaterial && sharedHooks.waterMaterial.uniforms && sharedHooks.waterMaterial.uniforms.uWindGust) {
    sharedHooks.waterMaterial.uniforms.uWindGust.value = simCtx.windAt(POOL.x, POOL.z).gust;
  }

  for (const mod of modules) {
    if (mod && typeof mod.update === 'function') {
      mod.update(simCtx);
    }
  }

  if (!isExport) {
    audioEngine.update(simCtx);
  }
}

function renderFrame() {
  if (contextLost) return;
  pipeline.render();
}

// 5. 安装 window.videoExport 确定性逐帧导出接口
installVideoExport({
  clock,
  camera,
  renderer,
  scene,
  pipeline,
  cameraController,
  updateScene,
  renderFrame,
});

// 6. 窗口大小监听、WebGL Context Lost/Restored 恢复与资源释放
let rafId = null;
let contextLost = false;
let lastPerf = performance.now();

function scheduleNextFrame() {
  if (contextLost || rafId !== null) return;
  rafId = requestAnimationFrame(animate);
}

function handleWindowResize() {
  if (clock.mode === 'export' || contextLost) return;
  pipeline.resize(window.innerWidth, window.innerHeight, false);
}

function handleWebGLContextLost(e) {
  e.preventDefault();
  contextLost = true;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function handleWebGLContextRestored() {
  contextLost = false;
  markAllTexturesNeedsUpdate();
  markMaterialsTexturesNeedsUpdate();
  scene.traverse((obj) => {
    if (!obj || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.map) mat.map.needsUpdate = true;
      if (mat.emissiveMap) mat.emissiveMap.needsUpdate = true;
      if (mat.alphaMap) mat.alphaMap.needsUpdate = true;
      if (mat.gradientMap) mat.gradientMap.needsUpdate = true;
      mat.needsUpdate = true;
    }
  });
  pipeline.rebuildAfterContextRestore(window.innerWidth || 1920, window.innerHeight || 1080, clock.mode === 'export');
  lastPerf = performance.now();
  if (clock.mode !== 'export') {
    updateScene(clock.getContext());
    renderFrame();
  }
  scheduleNextFrame();
}

window.addEventListener('resize', handleWindowResize);
canvas.addEventListener('webglcontextlost', handleWebGLContextLost);
canvas.addEventListener('webglcontextrestored', handleWebGLContextRestored);

const MATERIAL_TEXTURE_PROPS = [
  'map',
  'emissiveMap',
  'alphaMap',
  'roughnessMap',
  'metalnessMap',
  'normalMap',
  'bumpMap',
  'aoMap',
  'gradientMap',
];

function disposeAllResources() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  canvas.removeEventListener('pointerdown', handlePointerDown);
  canvas.removeEventListener('pointerup', handlePointerUp);
  canvas.removeEventListener('pointermove', handlePointerMove);
  window.removeEventListener('resize', handleWindowResize);
  canvas.removeEventListener('webglcontextlost', handleWebGLContextLost);
  canvas.removeEventListener('webglcontextrestored', handleWebGLContextRestored);
  canvas.style.cursor = '';

  moodListeners.clear();

  audioEngine.dispose();

  if (cameraController && typeof cameraController.dispose === 'function') {
    cameraController.dispose();
  }

  for (const mod of modules) {
    if (mod && typeof mod.dispose === 'function') {
      mod.dispose();
    }
  }

  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  scene.traverse((obj) => {
    if (!obj) return;
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      geometries.add(obj.geometry);
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        materials.add(mat);
        for (const prop of MATERIAL_TEXTURE_PROPS) {
          if (mat[prop] instanceof THREE.Texture) {
            textures.add(mat[prop]);
          }
        }
        if (mat.uniforms && typeof mat.uniforms === 'object') {
          for (const uniform of Object.values(mat.uniforms)) {
            if (!uniform || uniform.value == null) continue;
            if (uniform.value instanceof THREE.Texture) {
              textures.add(uniform.value);
            } else if (Array.isArray(uniform.value)) {
              for (const item of uniform.value) {
                if (item instanceof THREE.Texture) textures.add(item);
              }
            }
          }
        }
      }
    }
  });

  if (skyDomeMaterial) {
    materials.add(skyDomeMaterial);
  }

  for (const tex of textures) {
    if (typeof tex.dispose === 'function') tex.dispose();
  }
  for (const mat of materials) {
    if (typeof mat.dispose === 'function') mat.dispose();
  }
  for (const geo of geometries) {
    if (typeof geo.dispose === 'function') geo.dispose();
  }

  if (sunLight.shadow && sunLight.shadow.map && typeof sunLight.shadow.map.dispose === 'function') {
    sunLight.shadow.map.dispose();
    sunLight.shadow.map = null;
  }

  pipeline.dispose();
  disposeMaterials();
  if (typeof disposeTextures === 'function') {
    disposeTextures();
  }
  disposeGeometryResources();
  renderer.dispose();
}

// 7. 实时主循环
function animate(now) {
  rafId = null;
  if (contextLost) return;
  scheduleNextFrame();
  if (clock.mode === 'export') return;
  const rawDt = (now - lastPerf) / 1000;
  lastPerf = now;
  clock.advanceRealtime(rawDt);
  cameraController.update(clock.dt);
  const simCtx = clock.getContext();
  updateScene(simCtx);
  renderFrame();
}

// 初始帧渲染
updateScene(clock.getContext());
renderFrame();
scheduleNextFrame();

// 供验收脚本检查场景状态（无任何页面 UI 痕迹）
window.__SCENE_DEBUG__ = {
  getViewpoints: () => cameraController.getViewpoints(),
  setViewpoint: (id, immediate = true) => cameraController.goTo(id, immediate),
  setMood: (mode, immediate = false) => setMood(mode, immediate),
  getMood: () => getMood(),
  triggerInteraction: (kind) => triggerInteraction(kind),
  triggerGust: () => triggerInteraction('gust'),
  toggleAudio: () => toggleAudio(),
  isAudioEnabled: () => audioEngine.isEnabled(),
  dispose: () => disposeAllResources(),
  getStats: () => ({
    drawCalls: pipeline.lastSceneRenderStats.calls,
    triangles: pipeline.lastSceneRenderStats.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    activeViewId: clock.activeViewId,
    mood: getMood(),
  }),
};
