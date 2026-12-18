import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLOBAL_UNIFORMS, createSkyDome, createGodRays } from './toon.js';
import { createTextures } from './textures.js';
import { buildBase } from './buildBase.js';
import { buildPond } from './buildPond.js';
import { buildCourtyard } from './buildCourtyard.js';
import { buildAtelier } from './buildAtelier.js';
import { buildAtelierInterior } from './buildAtelierInterior.js';
import { buildFlowerStall } from './buildFlowerStall.js';
import { buildShrine } from './buildShrine.js';
import { buildFoliage } from './buildFoliage.js';
import { buildCreatures } from './buildCreatures.js';
import { createAnimationController } from './animation.js';
import { createViewpointManager } from './viewpoints.js';
import { setupVideoExport } from './videoExport.js';

const canvas = document.getElementById('scene-canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc2dcf0);
// Very gentle distant atmospheric haze (only softens far sky edge, keeping miniature diorama crisp!)
scene.fog = new THREE.FogExp2(0xf2e3cc, 0.0042);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.15, 260);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.screenSpacePanning = true;
controls.panSpeed = 0.72;
controls.rotateSpeed = 0.75;
controls.zoomSpeed = 0.9;

// -----------------------------------------------------------------------------
// Late-Afternoon Autumn Anime Lighting Rig (warm golden slant + cool blue-violet fill)
// -----------------------------------------------------------------------------
const hemiLight = new THREE.HemisphereLight(0xc2e2ff, 0x8a7060, 0.98);
scene.add(hemiLight);

const ambientLight = new THREE.AmbientLight(0xd8e0fa, 0.34);
scene.add(ambientLight);

// Primary warm golden diagonal afternoon sun aligned with GLOBAL_UNIFORMS.uSunDir
const sunLight = new THREE.DirectionalLight(0xffe2a8, 2.65);
sunLight.position.copy(GLOBAL_UNIFORMS.uSunDir.value).multiplyScalar(36);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 6;
sunLight.shadow.camera.far = 84;
const sc = 17.5;
sunLight.shadow.camera.left = -sc;
sunLight.shadow.camera.right = sc;
sunLight.shadow.camera.top = sc;
sunLight.shadow.camera.bottom = -sc;
sunLight.shadow.bias = -0.0006;
sunLight.shadow.normalBias = 0.032;
scene.add(sunLight);

// Soft warm-sky front bounce light (no shadow) so front-facing atelier interior,
// flower stall, vermilion torii & cutaway strata read vibrantly like anime background art!
const frontFill = new THREE.DirectionalLight(0xffe8cc, 0.78);
frontFill.position.set(10, 14, 24);
scene.add(frontFill);

// Subtle cool lavender-blue side bounce to enrich warm-vs-cool separation
const sideBounce = new THREE.DirectionalLight(0xadc8f5, 0.38);
sideBounce.position.set(-18, 10, 8);
scene.add(sideBounce);

// -----------------------------------------------------------------------------
// Assemble the Complete Miniature Diorama
// -----------------------------------------------------------------------------
const textures = createTextures();

scene.add(createSkyDome());
const godRays = createGodRays();
scene.add(godRays.group);

const base = buildBase(textures);
const pond = buildPond(textures);
const courtyard = buildCourtyard(textures);
const atelier = buildAtelier(textures);
const interior = buildAtelierInterior(textures);
const flowerStall = buildFlowerStall(textures);
const shrine = buildShrine(textures);
const foliage = buildFoliage(textures);
const creatures = buildCreatures(pond.limePads, shrine.lanternPerches);

scene.add(
  base,
  pond.group,
  courtyard.group,
  atelier.group,
  interior.group,
  flowerStall.group,
  shrine.group,
  foliage.group,
  creatures.group
);

const anim = createAnimationController(scene, {
  pond,
  courtyard,
  atelier,
  interior,
  flowerStall,
  shrine,
  foliage,
  creatures,
  sunLight,
}, textures);

const viewpoints = createViewpointManager(camera, controls);

function renderOnce() {
  renderer.render(scene, camera);
}

const exportCtrl = setupVideoExport(renderer, scene, camera, controls, viewpoints, anim, renderOnce);

// Handle viewport resizes (supports up to 3840x2160)
window.addEventListener('resize', () => {
  if (exportCtrl.isActive()) return;
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
});

// Optional URL params for deterministic jump/inspection (e.g. ?vp=orrery&t=12&ui=0)
const params = new URLSearchParams(window.location.search);
if (params.get('ui') === '0') {
  document.body.classList.add('export-mode');
}
if (params.has('vp')) {
  const rawVp = params.get('vp');
  const num = Number(rawVp);
  viewpoints.goTo(Number.isFinite(num) && rawVp !== '' ? num : rawVp, true);
}

const fixedTime = params.has('t') ? Number(params.get('t')) : null;
let simTime = Number.isFinite(fixedTime) ? fixedTime : 3.2; // lively default moment!
let lastNow = performance.now();

// Render first frame immediately so there is never a blank flash
anim.update(simTime, camera.position, false);
renderOnce();

// Signal readiness for any automated verifier
window.__SCENE_READY__ = true;
window.__setViewpoint = (id) => {
  viewpoints.goTo(id, true);
  anim.update(simTime, camera.position, false);
  renderOnce();
};
window.__setTime = (t, render = true) => {
  simTime = t;
  anim.update(simTime, camera.position, false);
  if (render) renderOnce();
};

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastNow) * 0.001);
  lastNow = now;
  if (exportCtrl.isActive() || window.__PAUSE_LOOP__) return;

  if (!Number.isFinite(fixedTime)) {
    simTime += dt;
  }
  viewpoints.update(dt);
  controls.update();
  anim.update(simTime, camera.position, false);
  renderOnce();
}
requestAnimationFrame(tick);
