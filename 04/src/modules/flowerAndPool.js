import * as THREE from 'three';
import { STUDIO, POOL } from '../core/layout.js';
import { PALETTE, GLOBAL_UNIFORMS, createToonMaterial, getSharedMaterials } from '../core/materials.js';
import { getTexture } from '../core/textures.js';
import { createPRNG, hash1D, waveHeight, clamp } from '../core/events.js';
import { makeMesh, createTaperedTube, mergeGeometriesSafe } from '../core/geometry.js';
import { batchStaticSubtreeMultiMat } from '../core/batching.js';
import { createJellyWaterMaterial, createWaterCrossSectionMaterial } from '../render/SpecialShaders.js';

const TWO_PI = Math.PI * 2;
const SLICE_MIN = POOL.sliceAngleCenter - POOL.sliceHalfSpan;
const SLICE_MAX = POOL.sliceAngleCenter + POOL.sliceHalfSpan;
const FRONT_DZ = POOL.frontCutZ - POOL.z; // 3.30m
const FLUTE_COUNT = 36;
const STREAM_INLET_ANGLE = Math.atan2(6.10 - POOL.z, 0.40 - POOL.x); // ≈ -1.4735 rad (275.6°)
const STREAM_INLET_HALF_SPAN = 0.14;
const SLICE_EFFECTIVE_PULL = 0.28;
const SLICE_INNER_R = POOL.innerRadius - 0.30; // 3.78m
const SLICE_OUTER_R = POOL.outerRadius - 0.30; // 4.15m

function wrappedAngleDiff(a, b) {
  let d = (a - b) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  return d;
}

function crustTopYAt(theta, enableInletNotch = false) {
  if (!enableInletNotch) return POOL.crustTopY;
  const dist = Math.abs(wrappedAngleDiff(theta, STREAM_INLET_ANGLE));
  if (dist >= STREAM_INLET_HALF_SPAN) return POOL.crustTopY;
  const u = dist / STREAM_INLET_HALF_SPAN;
  const blend = 1.0 - (u * u * (3.0 - 2.0 * u));
  const notchY = POOL.waterY - 0.04;
  return POOL.crustTopY + (notchY - POOL.crustTopY) * blend;
}

function flutedOuterRadius(theta, baseOuterR = POOL.outerRadius) {
  return baseOuterR + 0.11 * Math.sin(theta * FLUTE_COUNT);
}

function clipRadiusFront(r, theta, frontDZ = FRONT_DZ) {
  const s = Math.sin(theta);
  if (s > 0.001) {
    return Math.min(r, frontDZ / s);
  }
  return r;
}

/**
 * 构建带纹理的池边速写本画页（左页庭院水池水彩草图，右页色标与速写笔记）
 */
function createSketchbookTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // 温润水彩纸底色
  ctx.fillStyle = '#faf3e3';
  ctx.fillRect(0, 0, 512, 256);
  // 中缝折痕阴影
  const foldGrad = ctx.createLinearGradient(246, 0, 266, 0);
  foldGrad.addColorStop(0, 'rgba(90,70,50,0)');
  foldGrad.addColorStop(0.5, 'rgba(70,55,40,0.28)');
  foldGrad.addColorStop(1, 'rgba(90,70,50,0)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(246, 0, 20, 256);

  // 左页：水果塔水池与红枫水彩草图
  ctx.fillStyle = '#a8d5f2';
  ctx.fillRect(18, 18, 214, 96);
  ctx.fillStyle = '#7ba656';
  ctx.fillRect(18, 110, 214, 126);
  // 塔皮圆环与果冻蓝水面
  ctx.fillStyle = '#4cc4ed';
  ctx.beginPath();
  ctx.ellipse(126, 174, 72, 38, 0, 0, TWO_PI);
  ctx.fill();
  ctx.strokeStyle = '#df9e48';
  ctx.lineWidth = 8;
  ctx.stroke();
  // 青柠片点缀
  ctx.fillStyle = '#9ede48';
  for (const [lx, ly, lr] of [[98, 168, 11], [138, 162, 13], [156, 180, 9]]) {
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, TWO_PI);
    ctx.fill();
  }
  // 银杏与红枫团块
  ctx.fillStyle = '#f2c138';
  ctx.beginPath();
  ctx.arc(72, 74, 34, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#d94528';
  ctx.beginPath();
  ctx.arc(182, 82, 28, 0, TWO_PI);
  ctx.fill();
  // 铅笔线框
  ctx.strokeStyle = 'rgba(75,68,62,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 18, 214, 218);

  // 右页：色卡试色块 + 铅笔线稿与笔记
  const swatches = ['#3daee2', '#e2a64f', '#8cd038', '#d43b28', '#f2be2a', '#6b56cc'];
  swatches.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.fillRect(280 + idx * 34, 28, 26, 20);
  });
  ctx.strokeStyle = '#4d4640';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(295, 140);
  ctx.lineTo(355, 140);
  ctx.moveTo(310, 140);
  ctx.lineTo(310, 210);
  ctx.moveTo(340, 140);
  ctx.lineTo(340, 210);
  ctx.moveTo(290, 155);
  ctx.lineTo(360, 155);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(110,105,98,0.4)';
  ctx.lineWidth = 1.5;
  for (let y = 78; y <= 114; y += 16) {
    ctx.beginPath();
    ctx.moveTo(280, y);
    ctx.lineTo(486, y);
    ctx.stroke();
  }
  for (let y = 160; y <= 216; y += 18) {
    ctx.beginPath();
    ctx.moveTo(382, y);
    ctx.lineTo(486, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
 * PART 1: 檐廊花摊（Engawa Flower Stall）
 * ========================================================================== */

/**
 * 构建镀锌铁皮桶（LatheGeometry 带加强筋、卷边与双侧提耳）
 */
function createTinBucket(radiusBottom, radiusTop, height, tinMat, darkWaterMat) {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(radiusBottom, 0.0),
    new THREE.Vector2(radiusBottom + (radiusTop - radiusBottom) * 0.28, height * 0.28),
    new THREE.Vector2(radiusBottom + (radiusTop - radiusBottom) * 0.30 + 0.009, height * 0.31),
    new THREE.Vector2(radiusBottom + (radiusTop - radiusBottom) * 0.34, height * 0.34),
    new THREE.Vector2(radiusBottom + (radiusTop - radiusBottom) * 0.66, height * 0.66),
    new THREE.Vector2(radiusBottom + (radiusTop - radiusBottom) * 0.69 + 0.009, height * 0.69),
    new THREE.Vector2(radiusBottom + (radiusTop - radiusBottom) * 0.72, height * 0.72),
    new THREE.Vector2(radiusTop, height * 0.96),
    new THREE.Vector2(radiusTop + 0.011, height),
    new THREE.Vector2(radiusTop - 0.006, height),
    new THREE.Vector2(radiusTop - 0.01, height * 0.92),
  ];
  const bodyGeom = new THREE.LatheGeometry(pts, 20);
  const bodyMesh = makeMesh(bodyGeom, tinMat, { outline: true, outlineScale: 1.024 });
  g.add(bodyMesh);

  // 桶内水面
  const waterDisc = makeMesh(
    new THREE.CircleGeometry(radiusTop * 0.9, 16),
    darkWaterMat,
    { position: [0, height * 0.72, 0], rotation: [-Math.PI / 2, 0, 0], castShadow: false }
  );
  g.add(waterDisc);

  // 双侧提耳与铆钉片（合并为单一静态配件网格以削减 Draw Calls）
  const accParts = [];
  for (const dir of [-1, 1]) {
    const lugG = new THREE.BoxGeometry(0.016, 0.032, 0.034);
    lugG.translate(dir * (radiusTop + 0.002), height * 0.84, 0);
    accParts.push(lugG);

    const earG = new THREE.TorusGeometry(0.032, 0.005, 6, 12, Math.PI);
    earG.rotateZ(Math.PI * 0.78);
    earG.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    earG.translate(dir * (radiusTop + 0.01), height * 0.85, 0);
    accParts.push(earG);
  }
  g.add(makeMesh(mergeGeometriesSafe(accParts), tinMat, { castShadow: false }));
  accParts.forEach((p) => p.dispose());
  return g;
}

/**
 * 构建条板木箱
 */
function createSlattedCrate(w, h, d, woodMat, darkWoodMat) {
  const g = new THREE.Group();
  const postSize = 0.032;
  const darkParts = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.BoxGeometry(postSize, h, postSize);
      p.translate(sx * (w / 2 - postSize / 2), h / 2, sz * (d / 2 - postSize / 2));
      darkParts.push(p);
    }
  }
  // 底板
  const bot = new THREE.BoxGeometry(w - 0.02, 0.018, d - 0.02);
  bot.translate(0, 0.016, 0);
  darkParts.push(bot);
  g.add(makeMesh(mergeGeometriesSafe(darkParts), darkWoodMat));
  darkParts.forEach((p) => p.dispose());

  // 3 层条板（同材质合批为 1 个网格）
  const slatH = (h - 0.05) / 3.4;
  const slatParts = [];
  for (let i = 0; i < 3; i++) {
    const sy = 0.045 + i * ((h - 0.08) / 2);
    const f1 = new THREE.BoxGeometry(w, slatH, 0.015);
    f1.translate(0, sy, d / 2 - 0.008);
    slatParts.push(f1);
    const f2 = new THREE.BoxGeometry(w, slatH, 0.015);
    f2.translate(0, sy, -d / 2 + 0.008);
    slatParts.push(f2);
    const s1 = new THREE.BoxGeometry(0.015, slatH, d - 0.02);
    s1.translate(w / 2 - 0.008, sy, 0);
    slatParts.push(s1);
    const s2 = new THREE.BoxGeometry(0.015, slatH, d - 0.02);
    s2.translate(-w / 2 + 0.008, sy, 0);
    slatParts.push(s2);
  }
  g.add(makeMesh(mergeGeometriesSafe(slatParts), woodMat));
  slatParts.forEach((p) => p.dispose());
  return g;
}

/**
 * 构建 7 种可辨识鲜切花头部几何（合并同色几何，兼顾轮廓精度与低 Draw Call）
 */
function createFlowerHeadGeometry(species) {
  const primaryParts = [];
  const centerParts = [];

  if (species === 'rose') {
    // 玫瑰：深红螺旋杯状瓣（3 层交错上翘花瓣 + 内芯花苞）
    const bud = new THREE.ConeGeometry(0.018, 0.036, 7);
    bud.rotateX(Math.PI);
    bud.translate(0, 0.02, 0);
    primaryParts.push(bud);
    const layers = [
      { n: 5, r: 0.020, tilt: 0.35, sy: 0.034, sx: 0.022, y: 0.018 },
      { n: 6, r: 0.031, tilt: 0.62, sy: 0.038, sx: 0.028, y: 0.015 },
      { n: 7, r: 0.041, tilt: 0.92, sy: 0.036, sx: 0.032, y: 0.010 },
    ];
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * TWO_PI + li * 0.52;
        const p = new THREE.SphereGeometry(1, 6, 5);
        p.scale(L.sx, L.sy, 0.007);
        p.rotateX(L.tilt);
        p.rotateY(a);
        p.translate(Math.sin(a) * L.r, L.y, Math.cos(a) * L.r);
        primaryParts.push(p);
      }
    }
  } else if (species === 'ranunculus') {
    // 花毛茛：亮橙多层紧凑球瓣
    const core = new THREE.SphereGeometry(0.022, 8, 6);
    core.translate(0, 0.022, 0);
    centerParts.push(core);
    const rings = [
      { n: 6, r: 0.018, tilt: 0.25, rad: 0.020, y: 0.024 },
      { n: 8, r: 0.029, tilt: 0.55, rad: 0.023, y: 0.020 },
      { n: 9, r: 0.038, tilt: 0.88, rad: 0.024, y: 0.015 },
      { n: 9, r: 0.044, tilt: 1.18, rad: 0.022, y: 0.009 },
    ];
    for (let ri = 0; ri < rings.length; ri++) {
      const R = rings[ri];
      for (let i = 0; i < R.n; i++) {
        const a = (i / R.n) * TWO_PI + ri * 0.37;
        const p = new THREE.SphereGeometry(1, 6, 5);
        p.scale(R.rad, R.rad * 1.08, 0.006);
        p.rotateX(R.tilt);
        p.rotateY(a);
        p.translate(Math.sin(a) * R.r, R.y, Math.cos(a) * R.r);
        primaryParts.push(p);
      }
    }
  } else if (species === 'anemone') {
    // 银莲花：蓝紫 6 宽瓣 + 乌黑大花心
    const darkCenter = new THREE.SphereGeometry(0.022, 10, 8);
    darkCenter.scale(1, 0.72, 1);
    darkCenter.translate(0, 0.016, 0);
    centerParts.push(darkCenter);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TWO_PI;
      const st = new THREE.SphereGeometry(0.0045, 5, 4);
      st.translate(Math.cos(a) * 0.025, 0.017, Math.sin(a) * 0.025);
      centerParts.push(st);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TWO_PI;
      const p = new THREE.SphereGeometry(1, 8, 6);
      p.scale(0.029, 0.006, 0.036);
      p.rotateX(-0.22);
      p.rotateY(a);
      p.translate(Math.sin(a) * 0.038, 0.014 + (i % 2) * 0.003, Math.cos(a) * 0.038);
      primaryParts.push(p);
    }
  } else if (species === 'dahlia') {
    // 大丽花：酒红/焦橙放射尖瓣（3 层放射状锥尖瓣）
    const core = new THREE.SphereGeometry(0.016, 8, 6);
    core.translate(0, 0.022, 0);
    centerParts.push(core);
    const tiers = [
      { n: 8, r: 0.020, tilt: 0.52, len: 0.036, wid: 0.011, y: 0.024 },
      { n: 12, r: 0.032, tilt: 1.02, len: 0.044, wid: 0.012, y: 0.016 },
      { n: 14, r: 0.042, tilt: 1.38, len: 0.048, wid: 0.012, y: 0.008 },
    ];
    for (let ti = 0; ti < tiers.length; ti++) {
      const T = tiers[ti];
      for (let i = 0; i < T.n; i++) {
        const a = (i / T.n) * TWO_PI + ti * 0.26;
        const cone = new THREE.ConeGeometry(T.wid, T.len, 5);
        cone.scale(1, 1, 0.55);
        cone.rotateX(T.tilt);
        cone.rotateY(a);
        cone.translate(Math.sin(a) * T.r, T.y, Math.cos(a) * T.r);
        primaryParts.push(cone);
      }
    }
  } else if (species === 'cosmos') {
    // 波斯菊：橙红/浅紫 8 宽瓣 + 金黄大花心
    const disc = new THREE.CylinderGeometry(0.018, 0.016, 0.012, 10);
    disc.translate(0, 0.010, 0);
    centerParts.push(disc);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TWO_PI;
      const p = new THREE.BoxGeometry(0.022, 0.004, 0.042);
      p.translate(0, 0, 0.036);
      p.rotateX(-0.14);
      p.rotateY(a);
      p.translate(0, 0.010, 0);
      primaryParts.push(p);
    }
  } else if (species === 'chrysanthemum') {
    // 菊花：金橙/紫红蓬松细瓣
    const core = new THREE.SphereGeometry(0.018, 7, 5);
    core.translate(0, 0.022, 0);
    centerParts.push(core);
    const tiers = [
      { n: 10, r: 0.014, tilt: 0.35, len: 0.032, y: 0.026 },
      { n: 14, r: 0.025, tilt: 0.78, len: 0.038, y: 0.020 },
      { n: 16, r: 0.036, tilt: 1.18, len: 0.042, y: 0.012 },
    ];
    for (let ti = 0; ti < tiers.length; ti++) {
      const T = tiers[ti];
      for (let i = 0; i < T.n; i++) {
        const a = (i / T.n) * TWO_PI + ti * 0.21;
        const p = new THREE.CapsuleGeometry(0.0055, T.len * 0.6, 3, 5);
        p.rotateX(T.tilt);
        p.rotateY(a);
        p.translate(Math.sin(a) * T.r, T.y, Math.cos(a) * T.r);
        primaryParts.push(p);
      }
    }
  } else if (species === 'lavender') {
    // 薰衣草：蓝紫修长穗状花序
    for (let tier = 0; tier < 7; tier++) {
      const y = 0.01 + tier * 0.024;
      const scale = 1.0 - tier * 0.085;
      const count = tier < 5 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TWO_PI + tier * 0.75;
        const fl = new THREE.SphereGeometry(0.009 * scale, 5, 4);
        fl.scale(0.85, 1.45, 0.85);
        fl.translate(Math.cos(a) * 0.011 * scale, y, Math.sin(a) * 0.011 * scale);
        primaryParts.push(fl);
      }
    }
  }

  const petalGeom = mergeGeometriesSafe(primaryParts);
  const centerGeom = centerParts.length > 0 ? mergeGeometriesSafe(centerParts) : null;
  primaryParts.forEach((p) => p.dispose());
  centerParts.forEach((p) => p.dispose());
  return { petalGeom, centerGeom };
}

/**
 * 构建一整束鲜切花（合并同材质几何以降低 Draw Call，整体挂在可随风轻晃的 pivot 上）
 */
function buildBouquet({
  species,
  count,
  spreadRadius,
  minHeight,
  maxHeight,
  petalMat,
  altPetalMat = null,
  centerMat = null,
  stemMat,
  leafMat,
  seed,
}) {
  const rand = createPRNG(seed);
  const pivot = new THREE.Group();
  const baseHead = createFlowerHeadGeometry(species);

  const petalGeomsA = [];
  const petalGeomsB = [];
  const centerGeoms = [];
  const stemGeoms = [];
  const leafGeoms = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TWO_PI + (rand() - 0.5) * 0.55;
    const radFrac = Math.sqrt((i + 0.4) / count);
    const topR = radFrac * spreadRadius * (0.78 + rand() * 0.42);
    const botR = topR * 0.26;
    const h = minHeight + rand() * (maxHeight - minHeight);

    const bx = Math.cos(angle) * botR;
    const bz = Math.sin(angle) * botR;
    const tx = Math.cos(angle) * topR;
    const tz = Math.sin(angle) * topR;

    const stemDir = new THREE.Vector3(tx - bx, h, tz - bz);
    const stemLen = stemDir.length();
    const stemQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      stemDir.clone().normalize()
    );
    const stemMat4 = new THREE.Matrix4().compose(
      new THREE.Vector3((bx + tx) * 0.5, h * 0.5, (bz + tz) * 0.5),
      stemQuat,
      new THREE.Vector3(1, 1, 1)
    );
    const st = new THREE.CylinderGeometry(0.0045, 0.0055, stemLen, 5);
    st.applyMatrix4(stemMat4);
    stemGeoms.push(st);

    // 1~2 片绿叶附着在茎中段
    for (let li = 0; li < 2; li++) {
      const frac = 0.36 + li * 0.25 + rand() * 0.1;
      const lx = bx + (tx - bx) * frac;
      const ly = h * frac;
      const lz = bz + (tz - bz) * frac;
      const lf = new THREE.SphereGeometry(0.026, 5, 4);
      lf.scale(0.55, 0.14, 1.55);
      lf.rotateX(0.45);
      lf.rotateY(angle + li * 2.1 + (rand() - 0.5) * 0.6);
      lf.translate(lx, ly, lz);
      leafGeoms.push(lf);
    }

    // 花头
    const headScale = 0.86 + rand() * 0.32;
    const headMat4 = new THREE.Matrix4().compose(
      new THREE.Vector3(tx, h, tz),
      stemQuat,
      new THREE.Vector3(headScale, headScale, headScale)
    );
    const pClone = baseHead.petalGeom.clone();
    pClone.applyMatrix4(headMat4);
    if (altPetalMat && i % 2 === 1) {
      petalGeomsB.push(pClone);
    } else {
      petalGeomsA.push(pClone);
    }
    if (baseHead.centerGeom && centerMat) {
      const cClone = baseHead.centerGeom.clone();
      cClone.applyMatrix4(headMat4);
      centerGeoms.push(cClone);
    }
  }

  baseHead.petalGeom.dispose();
  if (baseHead.centerGeom) baseHead.centerGeom.dispose();

  if (stemGeoms.length > 0) {
    pivot.add(makeMesh(mergeGeometriesSafe(stemGeoms), stemMat, { castShadow: false }));
    stemGeoms.forEach((g) => g.dispose());
  }
  if (leafGeoms.length > 0) {
    pivot.add(makeMesh(mergeGeometriesSafe(leafGeoms), leafMat, { castShadow: false }));
    leafGeoms.forEach((g) => g.dispose());
  }
  if (petalGeomsA.length > 0) {
    pivot.add(makeMesh(mergeGeometriesSafe(petalGeomsA), petalMat, { castShadow: false }));
    petalGeomsA.forEach((g) => g.dispose());
  }
  if (petalGeomsB.length > 0 && altPetalMat) {
    pivot.add(makeMesh(mergeGeometriesSafe(petalGeomsB), altPetalMat, { castShadow: false }));
    petalGeomsB.forEach((g) => g.dispose());
  }
  if (centerGeoms.length > 0 && centerMat) {
    pivot.add(makeMesh(mergeGeometriesSafe(centerGeoms), centerMat, { castShadow: false }));
    centerGeoms.forEach((g) => g.dispose());
  }

  return pivot;
}

/**
 * 构建整个檐廊花摊（桌子、铁皮桶、木箱、7 种鲜切花、工具、干花、木牌与玻璃倒影）
 */
function buildFlowerStall(mats) {
  const stallGroup = new THREE.Group();
  stallGroup.name = 'EngawaFlowerStall';

  const baseY = STUDIO.flowerStall.y; // 1.20
  const swayBouquets = [];
  const driedBundles = [];

  // 花卉材质池（红、橙、蓝紫为主，启用背光透射 subsurface）
  const flowerMats = {
    stem: createToonMaterial({ color: 0x3b6e35, rimStrength: 0.25 }),
    leaf: createToonMaterial({ color: 0x4b873d, rimStrength: 0.32, subsurface: 0.45 }),
    darkWater: createToonMaterial({ color: 0x263f4d, rimStrength: 0.1 }),
    rose: createToonMaterial({ color: 0xc21e30, rimStrength: 0.42, subsurface: 0.55 }),
    roseLight: createToonMaterial({ color: 0xde3545, rimStrength: 0.42, subsurface: 0.55 }),
    ranunculus: createToonMaterial({ color: 0xf77b24, rimStrength: 0.45, subsurface: 0.6 }),
    ranunculusCore: createToonMaterial({ color: 0xffb338, rimStrength: 0.35 }),
    anemone: createToonMaterial({ color: 0x5c52d8, rimStrength: 0.45, subsurface: 0.55 }),
    anemoneAlt: createToonMaterial({ color: 0x7c6cf2, rimStrength: 0.45, subsurface: 0.55 }),
    anemoneBlack: createToonMaterial({ color: 0x161420, rimStrength: 0.15 }),
    dahliaWine: createToonMaterial({ color: 0x8f1934, rimStrength: 0.4, subsurface: 0.5 }),
    dahliaOrange: createToonMaterial({ color: 0xe35622, rimStrength: 0.42, subsurface: 0.55 }),
    cosmosOrange: createToonMaterial({ color: 0xf25b30, rimStrength: 0.42, subsurface: 0.6 }),
    cosmosLilac: createToonMaterial({ color: 0xc77de8, rimStrength: 0.42, subsurface: 0.6 }),
    goldCenter: createToonMaterial({ color: 0xf7ca34, rimStrength: 0.35 }),
    chrysGold: createToonMaterial({ color: 0xf29f24, rimStrength: 0.42, subsurface: 0.55 }),
    chrysMagenta: createToonMaterial({ color: 0xb83068, rimStrength: 0.42, subsurface: 0.55 }),
    lavender: createToonMaterial({ color: 0x6f58d4, rimStrength: 0.45, subsurface: 0.5 }),
    lavenderLight: createToonMaterial({ color: 0x907ce8, rimStrength: 0.45, subsurface: 0.5 }),
    kraftPaper: createToonMaterial({ color: 0xc99a64, rimStrength: 0.25, side: THREE.DoubleSide }),
    twine: createToonMaterial({ color: 0xb89662, rimStrength: 0.2 }),
    shearHandle: createToonMaterial({ color: 0xa82a2a, rimStrength: 0.3 }),
  };

  // 1. 旧木抽屉桌（位于 x=-10.95, z=-0.24，高 0.74m）
  const tableX = -10.95;
  const tableZ = -0.24;
  const tableW = 1.72;
  const tableD = 0.60;
  const tableH = 0.74;
  const tableGroup = new THREE.Group();
  tableGroup.position.set(tableX, baseY, tableZ);

  tableGroup.add(makeMesh(new THREE.BoxGeometry(tableW, 0.044, tableD), mats.warmWood, {
    position: [0, tableH - 0.022, 0],
    outline: true,
    outlineScale: 1.012,
  }));
  const tableDarkParts = [];
  const apronG = new THREE.BoxGeometry(tableW - 0.08, 0.14, tableD - 0.08);
  apronG.translate(0, tableH - 0.11, -0.01);
  tableDarkParts.push(apronG);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lg = new THREE.BoxGeometry(0.055, tableH - 0.04, 0.055);
      lg.translate(sx * (tableW / 2 - 0.065), (tableH - 0.04) / 2, sz * (tableD / 2 - 0.065));
      tableDarkParts.push(lg);
    }
  }
  tableGroup.add(makeMesh(mergeGeometriesSafe(tableDarkParts), mats.darkWood));
  tableDarkParts.forEach((p) => p.dispose());
  tableGroup.add(makeMesh(new THREE.BoxGeometry(tableW - 0.14, 0.024, tableD - 0.14), mats.warmWood, {
    position: [0, 0.17, 0],
  }));

  // 左侧闭合抽屉
  tableGroup.add(makeMesh(new THREE.BoxGeometry(0.72, 0.115, 0.025), mats.warmWood, {
    position: [-0.40, tableH - 0.11, tableD / 2 - 0.032],
  }));
  tableGroup.add(makeMesh(new THREE.TorusGeometry(0.024, 0.005, 6, 10, Math.PI), mats.brass, {
    position: [-0.40, tableH - 0.105, tableD / 2 - 0.015],
    rotation: [Math.PI, 0, 0],
  }));

  // 右侧微拉开抽屉（拉出 +0.15m，内放麻绳卷与丝带）
  const openDrawer = new THREE.Group();
  openDrawer.position.set(0.40, tableH - 0.11, tableD / 2 - 0.032 + 0.15);
  openDrawer.add(makeMesh(new THREE.BoxGeometry(0.72, 0.115, 0.025), mats.warmWood, { position: [0, 0, 0] }));
  openDrawer.add(makeMesh(new THREE.BoxGeometry(0.68, 0.095, 0.24), mats.darkWood, { position: [0, -0.008, -0.125] }));
  openDrawer.add(makeMesh(new THREE.TorusGeometry(0.024, 0.005, 6, 10, Math.PI), mats.brass, {
    position: [0, 0.005, 0.018],
    rotation: [Math.PI, 0, 0],
  }));
  openDrawer.add(makeMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 12), flowerMats.roseLight, {
    position: [-0.14, 0.02, -0.07],
    rotation: [0, 0, Math.PI / 2],
  }));
  openDrawer.add(makeMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.055, 12), flowerMats.twine, {
    position: [0.12, 0.018, -0.08],
  }));
  tableGroup.add(openDrawer);
  stallGroup.add(tableGroup);

  // 2. 两只条板木箱（错落置于左前地板与右前）
  const crateLeft = createSlattedCrate(0.46, 0.28, 0.36, mats.warmWood, mats.darkWood);
  crateLeft.position.set(-12.02, baseY, 0.02);
  crateLeft.rotation.y = 0.14;
  stallGroup.add(crateLeft);

  const crateRight = createSlattedCrate(0.50, 0.26, 0.36, mats.warmWood, mats.darkWood);
  crateRight.position.set(-10.35, baseY, 0.34);
  crateRight.rotation.y = -0.18;
  stallGroup.add(crateRight);

  // 3. 6 只高矮镀锌铁皮桶 + 7 种鲜切花束
  const topY = baseY + tableH;
  const bucketSpecs = [
    {
      // 1. 玫瑰（桌后左，高桶）
      pos: [-11.55, topY, -0.34],
      rBot: 0.095, rTop: 0.125, h: 0.36,
      species: 'rose', count: 13, spread: 0.18, minH: 0.22, maxH: 0.38,
      petalMat: flowerMats.rose, altPetalMat: flowerMats.roseLight, centerMat: null,
      seed: 1011,
    },
    {
      // 2. 花毛茛（桌中左，中桶）
      pos: [-11.18, topY, -0.30],
      rBot: 0.088, rTop: 0.115, h: 0.30,
      species: 'ranunculus', count: 14, spread: 0.17, minH: 0.18, maxH: 0.34,
      petalMat: flowerMats.ranunculus, altPetalMat: null, centerMat: flowerMats.ranunculusCore,
      seed: 1022,
    },
    {
      // 3. 薰衣草（桌后右，修长高桶）
      pos: [-10.42, topY, -0.35],
      rBot: 0.088, rTop: 0.118, h: 0.39,
      species: 'lavender', count: 22, spread: 0.18, minH: 0.26, maxH: 0.46,
      petalMat: flowerMats.lavender, altPetalMat: flowerMats.lavenderLight, centerMat: null,
      seed: 1033,
    },
    {
      // 4. 银莲花（桌前左，矮宽桶）
      pos: [-11.42, topY, -0.06],
      rBot: 0.092, rTop: 0.122, h: 0.23,
      species: 'anemone', count: 13, spread: 0.17, minH: 0.15, maxH: 0.28,
      petalMat: flowerMats.anemone, altPetalMat: flowerMats.anemoneAlt, centerMat: flowerMats.anemoneBlack,
      seed: 1044,
    },
    {
      // 5. 大丽花（右侧地面，高大铁皮桶）
      pos: [-9.86, baseY, 0.02],
      rBot: 0.115, rTop: 0.152, h: 0.45,
      species: 'dahlia', count: 15, spread: 0.22, minH: 0.28, maxH: 0.48,
      petalMat: flowerMats.dahliaWine, altPetalMat: flowerMats.dahliaOrange, centerMat: flowerMats.goldCenter,
      seed: 1055,
    },
    {
      // 6. 波斯菊（左侧条板木箱上，中高桶）
      pos: [-12.02, baseY + 0.28, 0.02],
      rBot: 0.10, rTop: 0.132, h: 0.34,
      species: 'cosmos', count: 16, spread: 0.22, minH: 0.24, maxH: 0.44,
      petalMat: flowerMats.cosmosOrange, altPetalMat: flowerMats.cosmosLilac, centerMat: flowerMats.goldCenter,
      seed: 1066,
    },
  ];

  for (let i = 0; i < bucketSpecs.length; i++) {
    const sp = bucketSpecs[i];
    const bucket = createTinBucket(sp.rBot, sp.rTop, sp.h, mats.tin, flowerMats.darkWater);
    bucket.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    stallGroup.add(bucket);

    const bouquet = buildBouquet({
      species: sp.species,
      count: sp.count,
      spreadRadius: sp.spread,
      minHeight: sp.minH,
      maxHeight: sp.maxH,
      petalMat: sp.petalMat,
      altPetalMat: sp.altPetalMat,
      centerMat: sp.centerMat,
      stemMat: flowerMats.stem,
      leafMat: flowerMats.leaf,
      seed: sp.seed,
    });
    bouquet.position.set(sp.pos[0], sp.pos[1] + sp.h * 0.72, sp.pos[2]);
    stallGroup.add(bouquet);
    swayBouquets.push({ obj: bouquet, phase: i * 1.13, amp: 0.045 + (i % 3) * 0.012 });
  }

  // 7. 菊花（金橙/紫红蓬松细瓣）成束插于右前条板木箱的牛皮纸裹筒内
  const chrysWrap = makeMesh(
    new THREE.CylinderGeometry(0.14, 0.09, 0.24, 12, 1, true),
    flowerMats.kraftPaper,
    { position: [-10.35, baseY + 0.18, 0.34] }
  );
  stallGroup.add(chrysWrap);
  const chrysBouquet = buildBouquet({
    species: 'chrysanthemum',
    count: 16,
    spreadRadius: 0.21,
    minHeight: 0.20,
    maxHeight: 0.36,
    petalMat: flowerMats.chrysGold,
    altPetalMat: flowerMats.chrysMagenta,
    centerMat: flowerMats.goldCenter,
    stemMat: flowerMats.stem,
    leafMat: flowerMats.leaf,
    seed: 1077,
  });
  chrysBouquet.position.set(-10.35, baseY + 0.24, 0.34);
  stallGroup.add(chrysBouquet);
  swayBouquets.push({ obj: chrysBouquet, phase: 6.4, amp: 0.048 });

  // 桌下隔板上的牛皮纸卷
  stallGroup.add(makeMesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.42, 12),
    flowerMats.kraftPaper,
    { position: [-11.22, baseY + 0.23, -0.22], rotation: [0, 0.22, Math.PI / 2] }
  ));

  // 4. 桌上工具：长嘴喷壶、花剪、麻绳卷、牛皮纸卷
  const canGroup = new THREE.Group();
  canGroup.position.set(-10.22, topY, -0.02);
  canGroup.rotation.y = -0.58;
  canGroup.add(makeMesh(new THREE.CylinderGeometry(0.072, 0.085, 0.20, 16), mats.tin, {
    position: [0, 0.10, 0],
    outline: true,
    outlineScale: 1.03,
  }));
  const canTinParts = [];
  const lidG = new THREE.CylinderGeometry(0.073, 0.073, 0.012, 14, 1, false, 0, Math.PI * 1.15);
  lidG.translate(0, 0.20, 0);
  canTinParts.push(lidG);
  canTinParts.push(createTaperedTube(
    [[0.07, 0.05, 0], [0.18, 0.13, 0], [0.27, 0.23, 0]],
    0.018, 0.008, 12, 8
  ));
  canTinParts.push(createTaperedTube(
    [[-0.07, 0.18, 0], [-0.145, 0.15, 0], [-0.14, 0.06, 0], [-0.075, 0.04, 0]],
    0.009, 0.009, 12, 6
  ));
  canGroup.add(makeMesh(mergeGeometriesSafe(canTinParts), mats.tin));
  canTinParts.forEach((p) => p.dispose());
  canGroup.add(makeMesh(new THREE.ConeGeometry(0.028, 0.036, 10), mats.brass, {
    position: [0.285, 0.245, 0],
    rotation: [0, 0, -Math.PI * 0.72],
    castShadow: false,
  }));
  stallGroup.add(canGroup);

  const shearGroup = new THREE.Group();
  shearGroup.position.set(-10.76, topY + 0.008, -0.01);
  shearGroup.rotation.y = 0.42;
  const shearBladeParts = [];
  const shearHandleParts = [];
  for (const dir of [-1, 1]) {
    const bG = new THREE.BoxGeometry(0.095, 0.005, 0.014);
    bG.rotateY(dir * 0.18);
    bG.translate(0.035, 0.003 * dir, dir * 0.008);
    shearBladeParts.push(bG);
    const hG = new THREE.TorusGeometry(0.022, 0.005, 6, 12);
    hG.rotateX(Math.PI / 2);
    hG.translate(-0.045, 0, dir * 0.024);
    shearHandleParts.push(hG);
  }
  shearGroup.add(makeMesh(mergeGeometriesSafe(shearBladeParts), mats.silver, { castShadow: false }));
  shearGroup.add(makeMesh(mergeGeometriesSafe(shearHandleParts), flowerMats.shearHandle, { castShadow: false }));
  shearBladeParts.forEach((p) => p.dispose());
  shearHandleParts.forEach((p) => p.dispose());
  stallGroup.add(shearGroup);

  const twineGroup = new THREE.Group();
  twineGroup.position.set(-10.96, topY + 0.042, 0.01);
  twineGroup.add(makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.084, 14), flowerMats.twine));
  twineGroup.add(makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 10), mats.darkWood));
  twineGroup.add(makeMesh(
    createTaperedTube([[0.04, -0.03, 0], [0.09, -0.038, 0.04], [0.15, -0.038, 0.02]], 0.003, 0.003, 8, 5),
    flowerMats.twine,
    { castShadow: false }
  ));
  stallGroup.add(twineGroup);

  for (let ri = 0; ri < 2; ri++) {
    stallGroup.add(makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.36, 12), flowerMats.kraftPaper, {
      position: [-10.75 + ri * 0.06, topY + 0.036, -0.22 + ri * 0.06],
      rotation: [0, 0.15 - ri * 0.12, Math.PI / 2],
    }));
  }

  // 5. 地板洒落彩色花瓣与剪下的枝叶（InstancedMesh）
  const petalGeom = new THREE.CircleGeometry(0.022, 6);
  petalGeom.scale(1.3, 0.85, 1);
  petalGeom.rotateX(-Math.PI / 2);
  const petalInstMat = createToonMaterial({ color: 0xffffff, rimStrength: 0.25, side: THREE.DoubleSide });
  const petalCount = 46;
  const petalInst = new THREE.InstancedMesh(petalGeom, petalInstMat, petalCount);
  petalInst.castShadow = false;
  petalInst.receiveShadow = true;
  const petalColors = [0xc21e30, 0xf77b24, 0x6f58d4, 0xf29f24, 0xc77de8, 0x4b873d];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const prng = createPRNG(3041);
  for (let i = 0; i < petalCount; i++) {
    const px = -12.15 + prng() * 2.55;
    const pz = -0.45 + prng() * 0.92;
    dummy.position.set(px, baseY + 0.004 + (i % 3) * 0.001, pz);
    dummy.rotation.set((prng() - 0.5) * 0.15, prng() * TWO_PI, (prng() - 0.5) * 0.15);
    const s = 0.65 + prng() * 0.85;
    dummy.scale.set(s, 1, s * (0.8 + prng() * 0.5));
    dummy.updateMatrix();
    petalInst.setMatrixAt(i, dummy.matrix);
    col.setHex(petalColors[i % petalColors.length]);
    petalInst.setColorAt(i, col);
  }
  petalInst.instanceMatrix.needsUpdate = true;
  if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
  stallGroup.add(petalInst);

  const floorStemParts = [];
  for (let ti = 0; ti < 4; ti++) {
    const fg = new THREE.CylinderGeometry(0.004, 0.005, 0.16, 5);
    fg.rotateZ(0.4 + ti * 0.9);
    fg.rotateX(Math.PI / 2);
    fg.translate(-11.65 + ti * 0.52, baseY + 0.006, 0.22 + (ti % 2) * 0.14);
    floorStemParts.push(fg);
  }
  stallGroup.add(makeMesh(mergeGeometriesSafe(floorStemParts), flowerMats.stem, { castShadow: false }));
  floorStemParts.forEach((p) => p.dispose());

  // 6. 屋檐下倒挂 3 束干花（紧扣正面挑檐桁条下方 y = 3.84, z = 0.78，同材质合批且关闭阴影投射）
  const driedColors = [
    [0x9e6378, 0x87729c],
    [0xc98a42, 0xa8603a],
    [0x7a6a9c, 0xb89660],
  ];
  const driedStemMat = createToonMaterial({ color: 0x7b6a48, rimStrength: 0.2 });
  for (let di = 0; di < 3; di++) {
    const pivot = new THREE.Group();
    pivot.position.set(-11.72 + di * 0.78, 3.84, 0.78);
    const twineParts = [];
    const cordG = new THREE.CylinderGeometry(0.004, 0.004, 0.26, 6);
    cordG.translate(0, -0.13, 0);
    twineParts.push(cordG);
    const knotG = new THREE.TorusGeometry(0.032, 0.008, 6, 10);
    knotG.rotateX(Math.PI / 2);
    knotG.translate(0, -0.28, 0);
    twineParts.push(knotG);
    pivot.add(makeMesh(mergeGeometriesSafe(twineParts), flowerMats.twine, { castShadow: false }));
    twineParts.forEach((p) => p.dispose());

    pivot.add(makeMesh(new THREE.ConeGeometry(0.055, 0.26, 8), driedStemMat, {
      position: [0, -0.34, 0],
      castShadow: false,
    }));
    const matA = createToonMaterial({ color: driedColors[di][0], rimStrength: 0.3 });
    const matB = createToonMaterial({ color: driedColors[di][1], rimStrength: 0.3 });
    const headPartsA = [];
    const headPartsB = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TWO_PI;
      const r = (k % 3) * 0.032 + 0.025;
      const hy = -0.44 - (k % 3) * 0.045;
      const hg = new THREE.DodecahedronGeometry(0.034, 0);
      hg.scale(1, 1.25, 1);
      hg.translate(Math.cos(a) * r, hy, Math.sin(a) * r);
      if (k % 2 === 0) headPartsA.push(hg);
      else headPartsB.push(hg);
    }
    pivot.add(makeMesh(mergeGeometriesSafe(headPartsA), matA, { castShadow: false }));
    pivot.add(makeMesh(mergeGeometriesSafe(headPartsB), matB, { castShadow: false }));
    headPartsA.forEach((p) => p.dispose());
    headPartsB.forEach((p) => p.dispose());

    stallGroup.add(pivot);
    driedBundles.push({ obj: pivot, phase: di * 1.7 + 0.5 });
  }

  // 7. 桌前手写小木牌（A 字支架 + getTexture('flowerSign')）
  const signGroup = new THREE.Group();
  signGroup.position.set(-10.82, baseY, 0.36);
  signGroup.rotation.y = 0.14;
  const boardH = 0.42;
  const boardW = 0.34;
  const frontPanel = new THREE.Group();
  frontPanel.position.set(0, boardH * 0.52, 0.04);
  frontPanel.rotation.x = -0.18;
  frontPanel.add(makeMesh(new THREE.BoxGeometry(boardW + 0.04, boardH + 0.04, 0.024), mats.darkWood, {
    outline: true,
    outlineScale: 1.025,
  }));
  const signMat = createToonMaterial({ map: getTexture('flowerSign'), rimStrength: 0.2 });
  frontPanel.add(makeMesh(new THREE.PlaneGeometry(boardW, boardH), signMat, {
    position: [0, 0, 0.014],
    castShadow: false,
  }));
  signGroup.add(frontPanel);
  for (const sx of [-0.14, 0.14]) {
    signGroup.add(makeMesh(new THREE.BoxGeometry(0.024, boardH + 0.05, 0.024), mats.darkWood, {
      position: [sx, boardH * 0.48 + 0.025, -0.06],
      rotation: [0.22, 0, 0],
    }));
  }
  stallGroup.add(signGroup);

  // 8. 闭合拉门室外玻璃面正前方（z = -0.768，仅朝 +Z 室外可见）柔焦花影，严格约束在 X∈[-12.50,-9.68], Y∈[1.84,3.24]
  const reflGroup = new THREE.Group();
  reflGroup.position.set(0, 0, -0.768);
  const reflBlobs = [
    { x: -11.55, y: 2.48, rx: 0.24, ry: 0.22, col: 0xc21e30 },
    { x: -11.18, y: 2.38, rx: 0.22, ry: 0.18, col: 0xf77b24 },
    { x: -11.42, y: 2.26, rx: 0.20, ry: 0.16, col: 0x6256e0 },
    { x: -10.42, y: 2.54, rx: 0.22, ry: 0.28, col: 0x7a66e0 },
    { x: -12.02, y: 2.08, rx: 0.23, ry: 0.20, col: 0xf26835 },
    { x: -9.96, y: 2.08, rx: 0.22, ry: 0.20, col: 0xa62438 },
    { x: -10.95, y: 2.18, rx: 0.85, ry: 0.16, col: 0x3b7038 },
  ];
  const reflPivots = [];
  for (let i = 0; i < reflBlobs.length; i++) {
    const rb = reflBlobs[i];
    const rMat = new THREE.MeshBasicMaterial({
      color: rb.col,
      transparent: true,
      opacity: i === reflBlobs.length - 1 ? 0.14 : 0.22,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const p = new THREE.Group();
    p.position.set(rb.x, rb.y - rb.ry * 0.6, 0);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 14), rMat);
    disc.scale.set(rb.rx, rb.ry, 1);
    disc.position.y = rb.ry * 0.6;
    p.add(disc);
    reflGroup.add(p);
    reflPivots.push({ obj: p, phase: i * 1.13 });
  }
  stallGroup.add(reflGroup);

  return { stallGroup, swayBouquets, driedBundles, reflPivots };
}

/* ============================================================================
 * PART 2: 甜点水池（Fruit-Tart Dessert Pond）
 * ========================================================================== */

/**
 * 构建波浪花边塔皮池岸 + 池底（支持主池裁切前缘 z <= 13.50 或独立切角扇形）
 */
function buildTartCrustGeometry({
  thetaStart,
  thetaEnd,
  angularSegs,
  clipFront,
  includeWalls = true,
  rInner = POOL.innerRadius,
  rOuterBase = POOL.outerRadius,
  frontDZ = FRONT_DZ,
  enableInletNotch = false,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  const pushQuad = (a, b, c, d, ua, ub, uc, ud) => {
    const base = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1], ud[0], ud[1]);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const pushTri = (a, b, c, ua, ub, uc) => {
    const base = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    indices.push(base, base + 1, base + 2);
  };

  const yFloor = POOL.floorY;
  const yBot = POOL.crustBottomY;

  for (let i = 0; i < angularSegs; i++) {
    const u0 = i / angularSegs;
    const u1 = (i + 1) / angularSegs;
    const t0 = thetaStart + (thetaEnd - thetaStart) * u0;
    const t1 = thetaStart + (thetaEnd - thetaStart) * u1;

    const c0 = Math.cos(t0), s0 = Math.sin(t0);
    const c1 = Math.cos(t1), s1 = Math.sin(t1);

    const rawOut0 = flutedOuterRadius(t0, rOuterBase);
    const rawOut1 = flutedOuterRadius(t1, rOuterBase);

    const rIn0 = clipFront ? clipRadiusFront(rInner, t0, frontDZ) : rInner;
    const rIn1 = clipFront ? clipRadiusFront(rInner, t1, frontDZ) : rInner;
    const rOut0 = clipFront ? clipRadiusFront(rawOut0, t0, frontDZ) : rawOut0;
    const rOut1 = clipFront ? clipRadiusFront(rawOut1, t1, frontDZ) : rawOut1;

    const yTop0 = crustTopYAt(t0, enableInletNotch);
    const yTop1 = crustTopYAt(t1, enableInletNotch);

    // 1. 池底顶面（法线 +Y）
    const pCenterFloor = [0, yFloor, 0];
    const pInFloor0 = [rIn0 * c0, yFloor, rIn0 * s0];
    const pInFloor1 = [rIn1 * c1, yFloor, rIn1 * s1];
    pushTri(pCenterFloor, pInFloor1, pInFloor0, [0.5, 0.5], [0.5 + 0.5 * c1, 0.5 + 0.5 * s1], [0.5 + 0.5 * c0, 0.5 + 0.5 * s0]);

    // 2. 塔皮底面（法线 -Y）
    const pCenterBot = [0, yBot, 0];
    const pOutBot0 = [rOut0 * c0, yBot, rOut0 * s0];
    const pOutBot1 = [rOut1 * c1, yBot, rOut1 * s1];
    pushTri(pCenterBot, pOutBot0, pOutBot1, [0.5, 0.5], [0.5 + 0.5 * c0, 0.5 + 0.5 * s0], [0.5 + 0.5 * c1, 0.5 + 0.5 * s1]);

    // 3. 池壁（仅当 rOut > rIn 时存在）
    if (includeWalls && (rOut0 > rIn0 + 0.004 || rOut1 > rIn1 + 0.004)) {
      const pOutTop0 = [rOut0 * c0, yTop0, rOut0 * s0];
      const pOutTop1 = [rOut1 * c1, yTop1, rOut1 * s1];
      const pInTop0 = [rIn0 * c0, yTop0, rIn0 * s0];
      const pInTop1 = [rIn1 * c1, yTop1, rIn1 * s1];

      // 顶部波浪花边环面（法线 +Y）
      pushQuad(pInTop0, pInTop1, pOutTop1, pOutTop0, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
      // 外侧波浪塔皮壁（法线向外；前缘裁切段由 buildTartCutFacesGeometry 独占封口，彻底杜绝共面 Z-fighting）
      const outClipped0 = clipFront && rawOut0 > rOut0 + 1e-4;
      const outClipped1 = clipFront && rawOut1 > rOut1 + 1e-4;
      if (!(outClipped0 && outClipped1)) {
        pushQuad(pOutBot0, pOutTop0, pOutTop1, pOutBot1, [u0, 0], [u0, 1], [u1, 1], [u1, 0]);
      }
      // 内侧池壁（法线向内）
      pushQuad(pInFloor0, pInFloor1, pInTop1, pInTop0, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建波浪塔皮顶部焦糖烤色饰边（紧贴外缘顶角，呈现烘烤深浅层次）
 */
function buildToastedRimGeometry({
  thetaStart,
  thetaEnd,
  angularSegs,
  clipFront,
  rInner = POOL.innerRadius,
  rOuterBase = POOL.outerRadius,
  frontDZ = FRONT_DZ,
  enableInletNotch = false,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < angularSegs; i++) {
    const u0 = i / angularSegs;
    const u1 = (i + 1) / angularSegs;
    const t0 = thetaStart + (thetaEnd - thetaStart) * u0;
    const t1 = thetaStart + (thetaEnd - thetaStart) * u1;

    const rIn0 = clipFront ? clipRadiusFront(rInner, t0, frontDZ) : rInner;
    const rIn1 = clipFront ? clipRadiusFront(rInner, t1, frontDZ) : rInner;
    const rawOut0 = flutedOuterRadius(t0, rOuterBase);
    const rawOut1 = flutedOuterRadius(t1, rOuterBase);
    const rOut0 = clipFront ? clipRadiusFront(rawOut0, t0, frontDZ) : rawOut0;
    const rOut1 = clipFront ? clipRadiusFront(rawOut1, t1, frontDZ) : rawOut1;
    if (rOut0 <= rIn0 + 0.06 || rOut1 <= rIn1 + 0.06) continue;

    const yTop0 = crustTopYAt(t0, enableInletNotch) + 0.004;
    const yTop1 = crustTopYAt(t1, enableInletNotch) + 0.004;
    const yLow0 = crustTopYAt(t0, enableInletNotch) - 0.07;
    const yLow1 = crustTopYAt(t1, enableInletNotch) - 0.07;

    const c0 = Math.cos(t0), s0 = Math.sin(t0);
    const c1 = Math.cos(t1), s1 = Math.sin(t1);
    const outClipped0 = clipFront && rawOut0 > rOut0 + 1e-4;
    const outClipped1 = clipFront && rawOut1 > rOut1 + 1e-4;
    const rMid0 = Math.max(rIn0 + 0.01, rOut0 - 0.12);
    const rMid1 = Math.max(rIn1 + 0.01, rOut1 - 0.12);
    const rLip0 = outClipped0 ? rOut0 : rOut0 + 0.004;
    const rLip1 = outClipped1 ? rOut1 : rOut1 + 0.004;

    const base = positions.length / 3;
    // 顶部焦糖色外缘带 + 外侧顶部烤色檐（前缘裁切段不生成外垂檐，避免与断面共面闪烁）
    positions.push(
      rMid0 * c0, yTop0, rMid0 * s0,
      rMid1 * c1, yTop1, rMid1 * s1,
      rLip1 * c1, yTop1, rLip1 * s1,
      rLip0 * c0, yTop0, rLip0 * s0,
      rLip0 * c0, yLow0, rLip0 * s0,
      rLip1 * c1, yLow1, rLip1 * s1
    );
    uvs.push(u0, 0, u1, 0, u1, 1, u0, 1, u0, 0, u1, 0);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    if (!(outClipped0 && outClipped1)) {
      indices.push(base + 4, base + 3, base + 2, base + 4, base + 2, base + 5);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建塔皮断面封口（前缘 z=13.50 断面 + 切角径向断面）
 */
function buildTartCutFacesGeometry({
  isSlice,
  rInner = POOL.innerRadius,
  rOuterBase = POOL.outerRadius,
  frontDZ = FRONT_DZ,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  const pushQuad = (a, b, c, d) => {
    const base = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const addRadialCut = (theta, flipNormal, clipFront = false) => {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const rIn = clipFront ? clipRadiusFront(rInner, theta, frontDZ) : rInner;
    const rawOut = flutedOuterRadius(theta, rOuterBase);
    const rOut = clipFront ? clipRadiusFront(rawOut, theta, frontDZ) : rawOut;
    const b0 = [0, POOL.crustBottomY, 0];
    const b1 = [rOut * c, POOL.crustBottomY, rOut * s];
    const b2 = [rOut * c, POOL.floorY, rOut * s];
    const b3 = [0, POOL.floorY, 0];
    if (flipNormal) pushQuad(b0, b3, b2, b1);
    else pushQuad(b0, b1, b2, b3);

    if (rOut > rIn + 0.004) {
      const w0 = [rIn * c, POOL.floorY, rIn * s];
      const w1 = [rOut * c, POOL.floorY, rOut * s];
      const w2 = [rOut * c, POOL.crustTopY, rOut * s];
      const w3 = [rIn * c, POOL.crustTopY, rIn * s];
      if (flipNormal) pushQuad(w0, w3, w2, w1);
      else pushQuad(w0, w1, w2, w3);
    }
  };

  if (isSlice) {
    addRadialCut(SLICE_MIN, false, true);
    addRadialCut(SLICE_MAX, true, true);
    // 切角块前缘 z = frontDZ 裁切封口（精准匹配波浪外缘，且随 sliceFrontDZ 与土层断面法向错开 +0.010m，零 Z-fighting）
    const rOutMax = clipRadiusFront(flutedOuterRadius(SLICE_MAX, rOuterBase), SLICE_MAX, frontDZ);
    const xSliceFrontL = rOutMax * Math.cos(SLICE_MAX);
    let xSliceFrontR = xSliceFrontL;
    const scanSteps = 64;
    for (let si = 0; si <= scanSteps; si++) {
      const th = SLICE_MAX - (SLICE_MAX - SLICE_MIN) * (si / scanSteps);
      const rawR = flutedOuterRadius(th, rOuterBase);
      const clipR = clipRadiusFront(rawR, th, frontDZ);
      if (rawR > clipR + 1e-4) {
        xSliceFrontR = Math.max(xSliceFrontR, clipR * Math.cos(th));
      }
    }
    if (xSliceFrontR > xSliceFrontL + 0.015) {
      pushQuad(
        [xSliceFrontL, POOL.crustBottomY, frontDZ],
        [xSliceFrontR, POOL.crustBottomY, frontDZ],
        [xSliceFrontR, POOL.crustTopY, frontDZ],
        [xSliceFrontL, POOL.crustTopY, frontDZ]
      );
    }
  } else {
    addRadialCut(SLICE_MIN, true, false);

    const cMax = Math.cos(SLICE_MAX);
    const sMax = Math.sin(SLICE_MAX);
    const rInMax = clipRadiusFront(POOL.innerRadius, SLICE_MAX, FRONT_DZ);
    pushQuad(
      [0, POOL.crustBottomY, 0],
      [rInMax * cMax, POOL.crustBottomY, rInMax * sMax],
      [rInMax * cMax, POOL.floorY, rInMax * sMax],
      [0, POOL.floorY, 0]
    );

    const xOuterLeft = -Math.sqrt(Math.max(0, POOL.outerRadius * POOL.outerRadius - FRONT_DZ * FRONT_DZ));
    const xInnerLeft = -Math.sqrt(Math.max(0, POOL.innerRadius * POOL.innerRadius - FRONT_DZ * FRONT_DZ));
    const xInnerRight = rInMax * Math.cos(SLICE_MAX);
    const zFrontCut = FRONT_DZ + 0.008;

    // 前缘池底塔皮断面（相对土层断面法向微错开 +8mm 消除接缝闪烁）
    pushQuad(
      [xOuterLeft, POOL.crustBottomY, zFrontCut],
      [xInnerRight, POOL.crustBottomY, zFrontCut],
      [xInnerRight, POOL.floorY, zFrontCut],
      [xOuterLeft, POOL.floorY, zFrontCut]
    );
    // 前缘左侧池壁塔皮断面
    pushQuad(
      [xOuterLeft, POOL.floorY, zFrontCut],
      [xInnerLeft, POOL.floorY, zFrontCut],
      [xInnerLeft, POOL.crustTopY, zFrontCut],
      [xOuterLeft, POOL.crustTopY, zFrontCut]
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建高细分果冻池水顶面网格（自动裁切前缘 z <= 13.50 与切角扇形）
 */
function buildWaterSurfaceGeometry({
  thetaStart,
  thetaEnd,
  radialSegs,
  angularSegs,
  clipFront,
  rInner = POOL.innerRadius,
  frontDZ = FRONT_DZ,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const vr = ir / radialSegs;
    for (let ia = 0; ia <= angularSegs; ia++) {
      const va = ia / angularSegs;
      const theta = thetaStart + (thetaEnd - thetaStart) * va;
      const rMax = clipFront ? clipRadiusFront(rInner, theta, frontDZ) : rInner;
      const r = vr * rMax;
      positions.push(r * Math.cos(theta), POOL.waterY, r * Math.sin(theta));
      uvs.push(va, vr);
    }
  }

  const stride = angularSegs + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let ia = 0; ia < angularSegs; ia++) {
      const a = ir * stride + ia;
      const b = (ir + 1) * stride + ia;
      const c = (ir + 1) * stride + (ia + 1);
      const d = ir * stride + (ia + 1);
      indices.push(a, d, c);
      indices.push(a, c, b);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建垂直水断面矩形条带（uv.y=1 顶缘与水面 waveHeight 严格同步无缝闭合）
 */
function buildWaterVerticalWall(x0, z0, x1, z1, segs = 32) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = x0 + (x1 - x0) * u;
    const z = z0 + (z1 - z0) * u;
    positions.push(x, POOL.floorY, z);
    uvs.push(u, 0.0);
    positions.push(x, POOL.waterY, z);
    uvs.push(u, 1.0);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, d);
    indices.push(a, d, b);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 创建 5 角星形杨桃片几何体
 */
function createStarfruitGeometry(outerR = 0.24, thickness = 0.042) {
  const shape = new THREE.Shape();
  const points = 5;
  const innerR = outerR * 0.44;
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TWO_PI - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, -thickness * 0.5, 0);
  return geom;
}

/**
 * 创建薄荷叶簇几何（3 片对生叶）
 */
function createMintSprig(mintMat, darkMintMat) {
  const g = new THREE.Group();
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.055, 0.04, 0.045, 0.11);
  leafShape.quadraticCurveTo(0.015, 0.16, 0, 0.18);
  leafShape.quadraticCurveTo(-0.015, 0.16, -0.045, 0.11);
  leafShape.quadraticCurveTo(-0.055, 0.04, 0, 0);
  const leafGeom = new THREE.ShapeGeometry(leafShape, 4);
  leafGeom.rotateX(-Math.PI / 2);

  const darkLeafParts = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TWO_PI + 0.3;
    const s = i === 2 ? 0.78 : 1.0;
    if (i === 0) {
      g.add(makeMesh(leafGeom, mintMat, {
        rotation: [0.12, a, 0.08],
        scale: s,
        castShadow: false,
      }));
    } else {
      const lg = leafGeom.clone();
      const m4 = new THREE.Matrix4().compose(
        new THREE.Vector3(0, 0, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, a, 0.08)),
        new THREE.Vector3(s, s, s)
      );
      lg.applyMatrix4(m4);
      darkLeafParts.push(lg);
    }
  }
  g.add(makeMesh(mergeGeometriesSafe(darkLeafParts), darkMintMat, { castShadow: false }));
  darkLeafParts.forEach((p) => p.dispose());
  return g;
}

/**
 * 创建拉丝不锈钢银质感贴图（供银色蛋糕铲使用）
 */
function createBrushedSilverTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0.0, '#dce5ee');
  grad.addColorStop(0.28, '#f5f9fc');
  grad.addColorStop(0.52, '#c8d3df');
  grad.addColorStop(0.76, '#eef4fa');
  grad.addColorStop(1.0, '#cfd9e4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  // 细密确定性拉丝纹
  for (let i = 0; i < 96; i++) {
    const y = (i / 96) * 128;
    const alpha = 0.04 + hash1D(i, 601) * 0.09;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha.toFixed(3)})` : `rgba(85,100,118,${alpha.toFixed(3)})`;
    ctx.fillRect(0, y, 256, 1.1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 沿 3D 样条扫描精致矩形薄片截面（用于蛋糕铲扁平优雅的银色铲颈）
 */
function createFlatRibbonAlongCurve(curve, widthStart, widthEnd, thickStart, thickEnd, tubularSegs = 28) {
  const positions = [];
  const uvs = [];
  const indices = [];

  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const side = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const refUp = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);

  // 4 个截面角点（矩形薄片）：(-w,-t), (+w,-t), (+w,+t), (-w,+t)
  const corners = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];

  const ringPts = [];
  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    curve.getPointAt(u, P);
    curve.getTangentAt(u, T).normalize();
    const up = Math.abs(T.dot(refUp)) > 0.92 ? altUp : refUp;
    side.crossVectors(up, T).normalize();
    norm.crossVectors(T, side).normalize();

    const w = widthStart + (widthEnd - widthStart) * u;
    const t = thickStart + (thickEnd - thickStart) * u;
    const ring = [];
    for (let c = 0; c < 4; c++) {
      const vx = P.x + side.x * (corners[c][0] * w) + norm.x * (corners[c][1] * t);
      const vy = P.y + side.y * (corners[c][0] * w) + norm.y * (corners[c][1] * t);
      const vz = P.z + side.z * (corners[c][0] * w) + norm.z * (corners[c][1] * t);
      ring.push([vx, vy, vz]);
    }
    ringPts.push({ u, ring });
  }

  const pushQuad = (a, b, c, d, u0, u1) => {
    const base = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(u0, 0, u1, 0, u1, 1, u0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let i = 0; i < tubularSegs; i++) {
    const r0 = ringPts[i];
    const r1 = ringPts[i + 1];
    for (let f = 0; f < 4; f++) {
      const fn = (f + 1) % 4;
      pushQuad(r0.ring[f], r1.ring[f], r1.ring[fn], r0.ring[fn], r0.u, r1.u);
    }
  }
  // 首尾端面封口
  const first = ringPts[0].ring;
  pushQuad(first[0], first[3], first[2], first[1], 0, 1);
  const last = ringPts[tubularSegs].ring;
  pushQuad(last[0], last[1], last[2], last[3], 0, 1);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 创建银色蛋糕铲（收齐在派皮底面内的三角形铲面 + 精致扁平拉丝银拱形铲颈 + 优雅长柄）
 */
function buildSilverCakeServer() {
  const serverGroup = new THREE.Group();
  serverGroup.name = 'SilverCakeServer';

  const brushedTex = createBrushedSilverTexture();
  const brushedSilverMat = new THREE.MeshPhongMaterial({
    color: 0xe6eef6,
    map: brushedTex,
    specular: 0xffffff,
    shininess: 115,
    emissive: 0x26313e,
    emissiveIntensity: 0.22,
  });

  // 1. 三角形铲面（精准收齐在切角水果塔底面轮廓之内并与 POOL.crustBottomY 齐平，严禁从前缘 z=13.50 穿出）
  const bladeY = POOL.crustBottomY - 0.004; // -1.754，顶面紧贴 POOL.crustBottomY
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.68, 0.0);
  bladeShape.lineTo(3.72, 0.60);
  bladeShape.quadraticCurveTo(4.56, 0.02, 4.18, -0.66);
  bladeShape.closePath();

  const bladeGeom = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.020,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  bladeGeom.rotateX(Math.PI / 2);
  serverGroup.add(makeMesh(bladeGeom, brushedSilverMat, {
    position: [0, bladeY, 0],
    rotation: [0, -POOL.sliceAngleCenter, 0],
    castShadow: false,
    receiveShadow: true,
  }));

  // 2. 精致扁平矩形薄片拱形铲颈（优雅贴外缘向上拱起，告别粗圆双色管）
  const c41 = Math.cos(POOL.sliceAngleCenter);
  const s41 = Math.sin(POOL.sliceAngleCenter);
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.36 * c41, bladeY - 0.004, 4.36 * s41),
    new THREE.Vector3(4.70 * c41, -1.56, 4.70 * s41),
    new THREE.Vector3(4.86 * c41, -0.72, 4.86 * s41),
    new THREE.Vector3(4.96 * c41, 0.14, 4.96 * s41),
    new THREE.Vector3(4.32, 0.42, 3.04),
    new THREE.Vector3(4.84, 0.36, 2.66),
  ]);
  const neckGeom = createFlatRibbonAlongCurve(neckCurve, 0.088, 0.056, 0.016, 0.018, 30);
  serverGroup.add(makeMesh(neckGeom, brushedSilverMat, {
    castShadow: true,
    receiveShadow: true,
  }));

  // 3. 优雅扁平渐宽银柄（搭在右前岸边，与铲颈无缝衔接）
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4.84, 0.36, 2.66),
    new THREE.Vector3(5.42, 0.27, 2.48),
    new THREE.Vector3(6.02, 0.17, 2.32),
    new THREE.Vector3(6.58, 0.11, 2.18),
  ]);
  const handleGeom = createFlatRibbonAlongCurve(handleCurve, 0.068, 0.135, 0.022, 0.026, 20);

  // 颈柄衔接浮雕护手环 + 圆润柄尾（合批）
  const collarG = new THREE.TorusGeometry(0.044, 0.012, 8, 14);
  collarG.rotateY(Math.PI * 0.44);
  collarG.translate(4.84, 0.36, 2.66);

  const finialG = new THREE.SphereGeometry(0.075, 12, 8);
  finialG.scale(1.15, 0.24, 0.92);
  finialG.translate(6.58, 0.11, 2.18);

  const handleMerged = mergeGeometriesSafe([handleGeom, collarG, finialG]);
  handleGeom.dispose();
  collarG.dispose();
  finialG.dispose();
  serverGroup.add(makeMesh(handleMerged, brushedSilverMat, {
    castShadow: true,
    receiveShadow: true,
  }));

  return { serverGroup, brushedSilverMat };
}

/**
 * 创建池边矮型雪见石灯笼（Yukimi-gata）
 */
function buildDwarfYukimiLantern(mats) {
  const g = new THREE.Group();
  g.position.set(POOL.dwarfLantern.x, POOL.dwarfLantern.y, POOL.dwarfLantern.z);

  const legParts = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TWO_PI + 0.3;
    const legCurve = [
      [Math.cos(a) * 0.28, 0.0, Math.sin(a) * 0.28],
      [Math.cos(a) * 0.22, 0.22, Math.sin(a) * 0.22],
      [Math.cos(a) * 0.12, 0.38, Math.sin(a) * 0.12],
    ];
    legParts.push(createTaperedTube(legCurve, 0.068, 0.052, 8, 6));
  }
  g.add(makeMesh(mergeGeometriesSafe(legParts), mats.stone));
  legParts.forEach((p) => p.dispose());

  g.add(makeMesh(new THREE.CylinderGeometry(0.32, 0.24, 0.10, 6), mats.stone, {
    position: [0, 0.42, 0],
    outline: true,
    outlineScale: 1.025,
  }));
  const lanternGlowMat = createToonMaterial({
    color: PALETTE.lanternWarm,
    emissive: 0xffb84d,
    emissiveIntensity: 0.72,
    rimStrength: 0.15,
  });
  g.add(makeMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 6), lanternGlowMat, {
    position: [0, 0.59, 0],
    castShadow: false,
  }));
  const stoneDarkParts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TWO_PI;
    const postG = new THREE.BoxGeometry(0.036, 0.26, 0.036);
    postG.translate(Math.cos(a) * 0.18, 0.59, Math.sin(a) * 0.18);
    stoneDarkParts.push(postG);
  }
  const finialG = new THREE.SphereGeometry(0.075, 8, 6);
  finialG.scale(1, 1.25, 1);
  finialG.translate(0, 0.99, 0);
  stoneDarkParts.push(finialG);
  g.add(makeMesh(mergeGeometriesSafe(stoneDarkParts), mats.stoneDark));
  stoneDarkParts.forEach((p) => p.dispose());

  g.add(makeMesh(new THREE.ConeGeometry(0.56, 0.24, 6), mats.stone, {
    position: [0, 0.84, 0],
    outline: true,
    outlineScale: 1.02,
  }));
  g.add(makeMesh(new THREE.SphereGeometry(0.11, 7, 5), mats.moss, {
    position: [0.18, 0.86, 0.12],
    scale: [1.3, 0.35, 1.1],
    castShadow: false,
  }));

  return { lanternGroup: g, lanternGlowMat };
}

/**
 * 创建池边折叠小凳 + 摊开的庭院水彩速写本 + 铅笔
 */
function buildPoolsideStool(mats) {
  const g = new THREE.Group();
  g.position.set(POOL.stool.x, POOL.stool.y, POOL.stool.z);
  g.rotation.y = -0.62;

  const stoolDarkParts = [];
  for (const sx of [-0.19, 0.19]) {
    for (const rotX of [0.56, -0.56]) {
      const lg = new THREE.BoxGeometry(0.036, 0.56, 0.036);
      lg.rotateX(rotX);
      lg.translate(sx, 0.23, 0);
      stoolDarkParts.push(lg);
    }
  }
  const barG = new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8);
  barG.rotateZ(Math.PI / 2);
  barG.translate(0, 0.23, 0);
  stoolDarkParts.push(barG);
  g.add(makeMesh(mergeGeometriesSafe(stoolDarkParts), mats.darkWood));
  stoolDarkParts.forEach((p) => p.dispose());

  const stoolSeatParts = [];
  for (let i = 0; i < 4; i++) {
    const sg = new THREE.BoxGeometry(0.46, 0.022, 0.066);
    sg.translate(0, 0.455, -0.114 + i * 0.076);
    stoolSeatParts.push(sg);
  }
  g.add(makeMesh(mergeGeometriesSafe(stoolSeatParts), mats.warmWood));
  stoolSeatParts.forEach((p) => p.dispose());

  const bookGroup = new THREE.Group();
  bookGroup.position.set(-0.02, 0.472, 0.0);
  bookGroup.rotation.y = 0.16;
  const coverMat = createToonMaterial({ color: 0x3b4860, rimStrength: 0.25 });
  bookGroup.add(makeMesh(new THREE.BoxGeometry(0.38, 0.012, 0.24), coverMat));
  const sketchMat = createToonMaterial({ map: createSketchbookTexture(), rimStrength: 0.18 });
  bookGroup.add(makeMesh(new THREE.BoxGeometry(0.36, 0.014, 0.224), sketchMat, {
    position: [0, 0.010, 0],
  }));
  g.add(bookGroup);

  const pencilColors = [0x3d4248, 0xd43b28, 0x3a6cc4];
  const woodTipMat = createToonMaterial({ color: 0xe6c38e, rimStrength: 0.2 });
  for (let i = 0; i < 3; i++) {
    const pGroup = new THREE.Group();
    const pMat = createToonMaterial({ color: pencilColors[i], rimStrength: 0.3 });
    pGroup.add(makeMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 6), pMat, {
      rotation: [0, 0, Math.PI / 2],
    }));
    pGroup.add(makeMesh(new THREE.ConeGeometry(0.0055, 0.022, 6), woodTipMat, {
      position: [0.091, 0, 0],
      rotation: [0, 0, -Math.PI / 2],
    }));
    pGroup.position.set(0.09 + i * 0.02, 0.488, 0.06 + i * 0.028);
    pGroup.rotation.y = -0.35 + i * 0.28;
    g.add(pGroup);
  }
  g.add(makeMesh(new THREE.BoxGeometry(0.042, 0.014, 0.024), mats.whiteCeramic, {
    position: [0.16, 0.474, -0.07],
    rotation: [0, 0.4, 0],
  }));

  return g;
}

/**
 * 构建整个甜点水池（水果塔皮、果冻水面与无缝断面、银色蛋糕铲与抽出切角、果片与青柠飞石、池边静物）
 */
function buildDessertPool(mats, ctx) {
  const poolRoot = new THREE.Group();
  poolRoot.name = 'FruitTartDessertPool';

  const poolCenterGroup = new THREE.Group();
  poolCenterGroup.position.set(POOL.x, 0, POOL.z);
  poolRoot.add(poolCenterGroup);

  const crustCutMat = createToonMaterial({
    color: 0xf0c26b,
    rimStrength: 0.28,
    causticsWeight: 0.55,
    side: THREE.DoubleSide,
  });

  // 1. 主水果塔波浪塔皮、烤色外檐与池底（裁切前缘 z <= 13.50 及切角 [28°, 54°]，北岸含溪流汇入豁口）
  poolCenterGroup.add(makeMesh(
    buildTartCrustGeometry({
      thetaStart: SLICE_MAX,
      thetaEnd: SLICE_MIN + TWO_PI,
      angularSegs: 144,
      clipFront: true,
      includeWalls: true,
      enableInletNotch: true,
    }),
    mats.tartCrust,
    { castShadow: true, receiveShadow: true, outline: true, outlineScale: 1.006 }
  ));
  poolCenterGroup.add(makeMesh(
    buildToastedRimGeometry({
      thetaStart: SLICE_MAX,
      thetaEnd: SLICE_MIN + TWO_PI,
      angularSegs: 144,
      clipFront: true,
      enableInletNotch: true,
    }),
    mats.tartToasted,
    { castShadow: false, receiveShadow: true }
  ));
  poolCenterGroup.add(makeMesh(buildTartCutFacesGeometry({ isSlice: false }), crustCutMat, {
    receiveShadow: true,
  }));

  // 1b. 北岸溪流汇入豁口两侧湿润河石 + 入水水花泡沫环
  const wetStoneMat = createToonMaterial({ color: 0x525d64, rimStrength: 0.45 });
  const inletRockOffsets = [
    { dTheta: -0.17, r: 4.34, scale: [0.34, 0.20, 0.28], rot: [0.08, 0.42, -0.06] },
    { dTheta: 0.17, r: 4.34, scale: [0.30, 0.18, 0.25], rot: [-0.06, 1.15, 0.08] },
  ];
  for (const ir of inletRockOffsets) {
    const ang = STREAM_INLET_ANGLE + ir.dTheta;
    poolCenterGroup.add(makeMesh(new THREE.DodecahedronGeometry(1.0, 1), wetStoneMat, {
      position: [ir.r * Math.cos(ang), 0.07, ir.r * Math.sin(ang)],
      scale: ir.scale,
      rotation: ir.rot,
      outline: true,
      outlineScale: 1.022,
    }));
  }
  const inletFoamMat = new THREE.MeshBasicMaterial({
    color: 0xf4fcff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const inletFoamGroup = new THREE.Group();
  inletFoamGroup.position.set(
    (POOL.innerRadius - 0.18) * Math.cos(STREAM_INLET_ANGLE),
    POOL.waterY + 0.014,
    (POOL.innerRadius - 0.18) * Math.sin(STREAM_INLET_ANGLE)
  );
  inletFoamGroup.add(makeMesh(new THREE.RingGeometry(0.24, 0.34, 24), inletFoamMat, {
    rotation: [-Math.PI / 2, 0, 0],
    castShadow: false,
  }));
  inletFoamGroup.add(makeMesh(new THREE.RingGeometry(0.08, 0.16, 20), inletFoamMat, {
    rotation: [-Math.PI / 2, 0, 0],
    position: [0.02, 0.002, -0.06],
    castShadow: false,
  }));
  inletFoamGroup.renderOrder = 4;
  poolCenterGroup.add(inletFoamGroup);

  // 2. 果冻蓝池水顶面 & 涟漪 Hook 注册（支持无状态 setRipples 与兼容 triggerRipple）
  const waterMat = createJellyWaterMaterial();
  const waterCrossMat = createWaterCrossSectionMaterial();

  let rippleCursor = 0;
  if (ctx && ctx.sharedHooks) {
    ctx.sharedHooks.waterMaterial = waterMat;
    ctx.sharedHooks.triggerRipple = (x, z, t) => {
      const arr = waterMat.uniforms.uRipples.value;
      arr[rippleCursor].set(x, z, t, 1.0);
      rippleCursor = (rippleCursor + 1) % arr.length;
    };
    ctx.sharedHooks.setRipples = (list) => {
      const arr = waterMat.uniforms.uRipples.value;
      const count = Array.isArray(list) ? list.length : 0;
      for (let i = 0; i < arr.length; i++) {
        if (i < count && list[i]) {
          const item = list[i];
          const rx = Array.isArray(item) ? item[0] : item.x;
          const rz = Array.isArray(item) ? item[1] : item.z;
          const rt = Array.isArray(item) ? item[2] : (item.t ?? item.startTime ?? -99);
          const ra = Array.isArray(item) ? (item[3] ?? 1.0) : (item.amp ?? item.strength ?? 1.0);
          arr[i].set(rx, rz, rt, ra);
        } else {
          arr[i].set(0, 0, -99, 0);
        }
      }
    };
  }

  const mainWaterMesh = new THREE.Mesh(
    buildWaterSurfaceGeometry({
      thetaStart: SLICE_MAX,
      thetaEnd: SLICE_MIN + TWO_PI,
      radialSegs: 26,
      angularSegs: 96,
      clipFront: true,
    }),
    waterMat
  );
  mainWaterMesh.renderOrder = 2;
  poolCenterGroup.add(mainWaterMesh);

  // 前缘 z=13.50 垂直水断面 & 切口双侧径向水断面
  const rInMaxMain = clipRadiusFront(POOL.innerRadius, SLICE_MAX, FRONT_DZ);
  const xInnerLeft = -Math.sqrt(Math.max(0, POOL.innerRadius * POOL.innerRadius - FRONT_DZ * FRONT_DZ));
  const xInnerRight = rInMaxMain * Math.cos(SLICE_MAX);
  const frontWaterWall = new THREE.Mesh(
    buildWaterVerticalWall(xInnerLeft, FRONT_DZ, xInnerRight, FRONT_DZ, 36),
    waterCrossMat
  );
  frontWaterWall.renderOrder = 3;
  poolCenterGroup.add(frontWaterWall);

  const radialWallMin = new THREE.Mesh(
    buildWaterVerticalWall(0, 0, POOL.innerRadius * Math.cos(SLICE_MIN), POOL.innerRadius * Math.sin(SLICE_MIN), 24),
    waterCrossMat
  );
  radialWallMin.renderOrder = 3;
  poolCenterGroup.add(radialWallMin);

  const radialWallMax = new THREE.Mesh(
    buildWaterVerticalWall(0, 0, rInMaxMain * Math.cos(SLICE_MAX), rInMaxMain * Math.sin(SLICE_MAX), 24),
    waterCrossMat
  );
  radialWallMax.renderOrder = 3;
  poolCenterGroup.add(radialWallMax);

  // 3. 独立被切下的 26° 水果塔切角（收紧半径与前缘 z <= 13.50 边界，底部对齐 POOL.crustBottomY，消除水面双层折痕）
  const sliceGroup = new THREE.Group();
  sliceGroup.name = 'PulledTartSlice';
  const pullX = Math.cos(POOL.sliceAngleCenter) * SLICE_EFFECTIVE_PULL;
  const pullZ = Math.sin(POOL.sliceAngleCenter) * SLICE_EFFECTIVE_PULL;
  // 相对底座前缘土层断面（z=13.50）法向微错开 +10mm，彻底消除右侧切角派皮与土层共面 Z-fighting
  const sliceFrontDZ = FRONT_DZ - pullZ + 0.010;
  sliceGroup.position.set(pullX, 0.0, pullZ);

  sliceGroup.add(makeMesh(
    buildTartCrustGeometry({
      thetaStart: SLICE_MIN,
      thetaEnd: SLICE_MAX,
      angularSegs: 16,
      clipFront: true,
      includeWalls: true,
      rInner: SLICE_INNER_R,
      rOuterBase: SLICE_OUTER_R,
      frontDZ: sliceFrontDZ,
    }),
    mats.tartCrust,
    { outline: true, outlineScale: 1.01 }
  ));
  sliceGroup.add(makeMesh(
    buildToastedRimGeometry({
      thetaStart: SLICE_MIN,
      thetaEnd: SLICE_MAX,
      angularSegs: 16,
      clipFront: true,
      rInner: SLICE_INNER_R,
      rOuterBase: SLICE_OUTER_R,
      frontDZ: sliceFrontDZ,
    }),
    mats.tartToasted,
    { castShadow: false }
  ));
  sliceGroup.add(makeMesh(
    buildTartCutFacesGeometry({
      isSlice: true,
      rInner: SLICE_INNER_R,
      rOuterBase: SLICE_OUTER_R,
      frontDZ: sliceFrontDZ,
    }),
    crustCutMat
  ));

  const sliceWaterTop = new THREE.Mesh(
    buildWaterSurfaceGeometry({
      thetaStart: SLICE_MIN,
      thetaEnd: SLICE_MAX,
      radialSegs: 14,
      angularSegs: 16,
      clipFront: true,
      rInner: SLICE_INNER_R,
      frontDZ: sliceFrontDZ,
    }),
    waterMat
  );
  sliceWaterTop.renderOrder = 2;
  sliceGroup.add(sliceWaterTop);

  const rSliceInMin = clipRadiusFront(SLICE_INNER_R, SLICE_MIN, sliceFrontDZ);
  const rSliceInMax = clipRadiusFront(SLICE_INNER_R, SLICE_MAX, sliceFrontDZ);
  const sliceWallMin = new THREE.Mesh(
    buildWaterVerticalWall(0, 0, rSliceInMin * Math.cos(SLICE_MIN), rSliceInMin * Math.sin(SLICE_MIN), 18),
    waterCrossMat
  );
  sliceWallMin.renderOrder = 3;
  sliceGroup.add(sliceWallMin);

  const sliceWallMax = new THREE.Mesh(
    buildWaterVerticalWall(0, 0, rSliceInMax * Math.cos(SLICE_MAX), rSliceInMax * Math.sin(SLICE_MAX), 18),
    waterCrossMat
  );
  sliceWallMax.renderOrder = 3;
  sliceGroup.add(sliceWallMax);

  poolCenterGroup.add(sliceGroup);

  // 4. 底部托着的银色蛋糕铲
  const { serverGroup, brushedSilverMat } = buildSilverCakeServer();
  poolCenterGroup.add(serverGroup);

  // 5. 塔皮岸边青苔上的金黄酥屑（InstancedMesh）
  const crumbGeom = new THREE.DodecahedronGeometry(0.055, 0);
  const crumbMat = createToonMaterial({ color: 0xffffff, rimStrength: 0.25 });
  const crumbCount = 140;
  const crumbInst = new THREE.InstancedMesh(crumbGeom, crumbMat, crumbCount);
  crumbInst.castShadow = false;
  crumbInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const crumbColors = [0xe8b054, 0xd48f38, 0xf2c872, 0xb96c2a];
  let ci = 0;
  for (let i = 0; i < 240 && ci < crumbCount; i++) {
    const t = SLICE_MAX + 0.08 + hash1D(i, 41) * (TWO_PI - (SLICE_MAX - SLICE_MIN) - 0.16);
    const r = POOL.outerRadius + 0.14 + hash1D(i, 42) * 0.72;
    const x = r * Math.cos(t);
    const z = r * Math.sin(t);
    if (z > FRONT_DZ - 0.12) continue;
    dummy.position.set(x, 0.03 + hash1D(i, 43) * 0.03, z);
    dummy.rotation.set(hash1D(i, 44) * Math.PI, hash1D(i, 45) * TWO_PI, hash1D(i, 46) * Math.PI);
    dummy.scale.set(
      0.55 + hash1D(i, 47) * 1.15,
      0.45 + hash1D(i, 48) * 0.75,
      0.55 + hash1D(i, 49) * 1.15
    );
    dummy.updateMatrix();
    crumbInst.setMatrixAt(ci, dummy.matrix);
    cTmp.setHex(crumbColors[ci % crumbColors.length]);
    crumbInst.setColorAt(ci, cTmp);
    ci++;
  }
  crumbInst.count = ci;
  crumbInst.instanceMatrix.needsUpdate = true;
  if (crumbInst.instanceColor) crumbInst.instanceColor.needsUpdate = true;
  poolCenterGroup.add(crumbInst);

  // 6. 池中果片（青柠片、5 角星形杨桃片、薄荷叶、蓝莓）
  const limeFaceMat = createToonMaterial({
    map: getTexture('limeSlice'),
    rimStrength: 0.32,
    subsurface: 0.35,
  });
  const limePeelMat = createToonMaterial({ color: 0x3f8c34, rimStrength: 0.28 });
  const limeMats = [limePeelMat, limeFaceMat, limeFaceMat];

  const starfruitMat = createToonMaterial({
    color: PALETTE.starfruit,
    rimStrength: 0.38,
    subsurface: 0.45,
  });
  const mintMat = createToonMaterial({
    color: 0x43b55e,
    rimStrength: 0.35,
    subsurface: 0.45,
    side: THREE.DoubleSide,
  });
  const darkMintMat = createToonMaterial({
    color: 0x2f8f47,
    rimStrength: 0.3,
    subsurface: 0.35,
    side: THREE.DoubleSide,
  });
  const blueberryMat = createToonMaterial({ color: PALETTE.blueberry, rimStrength: 0.48 });

  const floatingFruits = [];

  // 6a. 水面漂浮青柠片（外缘距内壁留 >= 0.20m 安全边距，且不横跨切角径向缝隙）
  const floatingLimes = [
    { x: -2.45, z: 10.65, r: 0.46, rotY: 0.4 },
    { x: -1.15, z: 9.45, r: 0.38, rotY: 1.2 },
    { x: 0.45, z: 9.25, r: 0.44, rotY: 2.1 },
    { x: 1.85, z: 9.65, r: 0.35, rotY: 0.8 },
    { x: -0.65, z: 11.45, r: 0.48, rotY: 1.9 },
    { x: 0.20, z: 11.45, r: 0.34, rotY: 2.7 },
    { x: -1.85, z: 12.15, r: 0.32, rotY: 0.2 },
    { x: 0.25, z: 12.65, r: 0.36, rotY: 1.5 },
    { x: 2.65, z: 10.55, r: 0.30, rotY: 2.4 },
    { x: -3.15, z: 9.35, r: 0.33, rotY: 0.9 },
  ];
  for (let i = 0; i < floatingLimes.length; i++) {
    const fl = floatingLimes[i];
    const m = makeMesh(new THREE.CylinderGeometry(fl.r, fl.r, 0.044, 20), limeMats, {
      position: [fl.x, POOL.waterY + 0.008, fl.z],
      rotation: [0, fl.rotY, 0],
      castShadow: false,
    });
    poolRoot.add(m);
    floatingFruits.push({ obj: m, x: fl.x, z: fl.z, baseOffset: 0.008, phase: i * 0.95, tiltAmp: 0.045 });
  }

  // 6b. 水下悬浮青柠片（近前缘断面清晰可见，避开切角径向缝隙）
  const submergedLimes = [
    { x: -1.60, y: -0.58, z: 12.85, r: 0.36, rot: [0.42, 0.5, 0.25] },
    { x: -0.35, y: -0.96, z: 12.75, r: 0.42, rot: [-0.35, 1.1, 0.38] },
    { x: 0.85, y: -0.64, z: 12.90, r: 0.34, rot: [0.48, 2.0, -0.22] },
    { x: 0.60, y: -1.14, z: 12.35, r: 0.38, rot: [0.28, 0.3, -0.45] },
    { x: -1.10, y: -1.18, z: 11.40, r: 0.40, rot: [-0.22, 1.6, 0.18] },
    { x: -0.35, y: -0.82, z: 10.15, r: 0.35, rot: [0.18, 0.9, -0.30] },
  ];
  for (const sl of submergedLimes) {
    poolRoot.add(makeMesh(new THREE.CylinderGeometry(sl.r, sl.r, 0.046, 18), limeMats, {
      position: [sl.x, sl.y, sl.z],
      rotation: sl.rot,
      castShadow: false,
    }));
  }

  // 6c. 5 角星形杨桃片（水面 5 片 + 水下 4 片）
  const starGeom = createStarfruitGeometry(0.24, 0.04);
  const floatingStars = [
    { x: -1.65, z: 10.10, s: 1.05, rotY: 0.4 },
    { x: -0.35, z: 10.45, s: 0.95, rotY: 1.3 },
    { x: 1.75, z: 10.45, s: 1.05, rotY: 2.2 },
    { x: -0.95, z: 12.55, s: 0.88, rotY: 0.9 },
    { x: 1.25, z: 8.65, s: 0.92, rotY: 1.8 },
  ];
  for (let i = 0; i < floatingStars.length; i++) {
    const fs = floatingStars[i];
    const m = makeMesh(starGeom, starfruitMat, {
      position: [fs.x, POOL.waterY + 0.012, fs.z],
      rotation: [0, fs.rotY, 0],
      scale: fs.s,
      castShadow: false,
    });
    poolRoot.add(m);
    floatingFruits.push({ obj: m, x: fs.x, z: fs.z, baseOffset: 0.012, phase: i * 1.4 + 2.0, tiltAmp: 0.055 });
  }

  const submergedStars = [
    { x: -1.05, y: -0.78, z: 13.02, s: 0.95, rot: [0.55, 0.4, 0.2] },
    { x: 0.48, y: -1.16, z: 12.95, s: 1.05, rot: [-0.42, 1.3, 0.35] },
    { x: 0.98, y: -0.52, z: 12.70, s: 0.88, rot: [0.32, 2.1, -0.4] },
    { x: -0.25, y: -0.62, z: 11.70, s: 0.92, rot: [0.22, 0.8, 0.18] },
  ];
  for (const ss of submergedStars) {
    poolRoot.add(makeMesh(starGeom, starfruitMat, {
      position: [ss.x, ss.y, ss.z],
      rotation: ss.rot,
      scale: ss.s,
      castShadow: false,
    }));
  }

  // 6d. 薄荷叶簇（水面 7 簇 + 水下 3 簇）
  const mintPositions = [
    [-2.05, POOL.waterY + 0.016, 10.40, true],
    [-0.35, POOL.waterY + 0.016, 9.65, true],
    [1.15, POOL.waterY + 0.016, 9.35, true],
    [-0.25, POOL.waterY + 0.016, 11.85, true],
    [0.55, POOL.waterY + 0.016, 11.85, true],
    [-1.40, POOL.waterY + 0.016, 12.25, true],
    [2.35, POOL.waterY + 0.016, 10.25, true],
    [-0.70, -0.68, 12.98, false],
    [0.95, -1.02, 12.88, false],
    [-1.85, -0.95, 12.70, false],
  ];
  mintPositions.forEach(([mx, my, mz, isFloat], idx) => {
    const sprig = createMintSprig(mintMat, darkMintMat);
    sprig.position.set(mx, my, mz);
    sprig.rotation.y = idx * 1.1;
    if (!isFloat) {
      sprig.rotation.x = 0.45;
      sprig.rotation.z = -0.3;
    }
    poolRoot.add(sprig);
    if (isFloat) {
      floatingFruits.push({ obj: sprig, x: mx, z: mz, baseOffset: 0.016, phase: idx * 1.25 + 4.1, tiltAmp: 0.06 });
    }
  });

  // 6e. 蓝莓（InstancedMesh：水面点缀 + 水下悬浮）
  const berryGeom = new THREE.SphereGeometry(0.068, 10, 8);
  berryGeom.scale(1.0, 0.86, 1.0);
  const berryPositions = [
    [-2.15, POOL.waterY - 0.01, 10.95], [-1.98, POOL.waterY - 0.01, 11.08],
    [-0.82, POOL.waterY - 0.01, 9.85], [0.68, POOL.waterY - 0.01, 9.60],
    [1.42, POOL.waterY - 0.01, 10.15], [0.15, POOL.waterY - 0.01, 12.15],
    [-1.18, POOL.waterY - 0.01, 11.88], [1.75, POOL.waterY - 0.01, 10.75],
    [-2.05, -0.46, 12.92], [-1.88, -0.58, 13.05], [-1.35, -1.05, 12.98],
    [-0.68, -0.44, 13.08], [-0.52, -0.82, 12.88], [-0.08, -1.26, 13.02],
    [0.25, -0.54, 13.10], [0.62, -0.92, 12.94], [1.15, -0.42, 13.04],
    [1.32, -0.78, 12.86], [0.85, -1.08, 12.78], [1.05, -0.62, 12.95],
    [-0.95, -1.35, 12.25], [0.45, -1.38, 11.95], [1.10, -1.36, 12.30],
  ];
  const berryInst = new THREE.InstancedMesh(berryGeom, blueberryMat, berryPositions.length);
  berryInst.castShadow = false;
  berryInst.receiveShadow = false;
  berryPositions.forEach(([bx, by, bz], idx) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(hash1D(idx, 71), hash1D(idx, 72) * TWO_PI, hash1D(idx, 73));
    dummy.scale.setScalar(0.85 + hash1D(idx, 74) * 0.35);
    dummy.updateMatrix();
    berryInst.setMatrixAt(idx, dummy.matrix);
  });
  berryInst.instanceMatrix.needsUpdate = true;
  poolRoot.add(berryInst);

  // 6f. 切角水果塔内嵌青柠、杨桃、薄荷与蓝莓
  const c41 = Math.cos(POOL.sliceAngleCenter);
  const s41 = Math.sin(POOL.sliceAngleCenter);
  sliceGroup.add(makeMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.044, 18), limeMats, {
    position: [2.45 * c41, POOL.waterY + 0.01, 2.45 * s41],
    castShadow: false,
  }));
  sliceGroup.add(makeMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.044, 18), limeMats, {
    position: [3.15 * c41, -0.78, 3.15 * s41],
    rotation: [0.42, 0.7, 0.25],
    castShadow: false,
  }));
  sliceGroup.add(makeMesh(starGeom, starfruitMat, {
    position: [1.55 * c41, -0.52, 1.55 * s41],
    rotation: [0.3, 0.6, -0.2],
    scale: 0.9,
    castShadow: false,
  }));
  const sliceMint = createMintSprig(mintMat, darkMintMat);
  sliceMint.position.set(2.15 * c41, POOL.waterY + 0.02, 2.15 * s41);
  sliceGroup.add(sliceMint);

  const sliceBerryParts = [];
  for (let bi = 0; bi < 6; bi++) {
    const r = 1.15 + bi * 0.44;
    const a = POOL.sliceAngleCenter + ((bi % 3) - 1) * 0.08;
    const by = bi % 2 === 0 ? -0.42 - bi * 0.12 : -0.95 + (bi % 3) * 0.14;
    const bg = berryGeom.clone();
    bg.translate(r * Math.cos(a), by, r * Math.sin(a));
    sliceBerryParts.push(bg);
  }
  sliceGroup.add(makeMesh(mergeGeometriesSafe(sliceBerryParts), blueberryMat, { castShadow: false }));
  sliceBerryParts.forEach((p) => p.dispose());

  // 6g. 柚子汽水果冻剖面：确定性缓慢上升微气泡（单组 InstancedMesh，28 粒，simCtx.t 闭式驱动）与微细果肉悬浮
  const bubbleCount = 28;
  const bubbleGeom = new THREE.SphereGeometry(0.030, 8, 6);
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: 0xebfcff,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const bubbleInst = new THREE.InstancedMesh(bubbleGeom, bubbleMat, bubbleCount);
  bubbleInst.castShadow = false;
  bubbleInst.receiveShadow = false;
  bubbleInst.frustumCulled = false;
  bubbleInst.renderOrder = 2;
  const bubbleSeeds = [];
  for (let i = 0; i < bubbleCount; i++) {
    let bx, bz;
    if (i < 18) {
      // 约 2/3 集中在前缘剖面后方，令 02_cross-section.png 呈现晶莹汽水气泡纵深
      bx = -2.28 + hash1D(i, 401) * 4.35;
      bz = 12.18 + hash1D(i, 402) * 1.12;
    } else if (i < 24) {
      // 池中段悬浮气泡
      const ang = Math.PI * 0.52 + hash1D(i, 403) * Math.PI * 1.25;
      const rad = 0.8 + hash1D(i, 404) * 2.55;
      bx = POOL.x + Math.cos(ang) * rad;
      bz = Math.min(POOL.frontCutZ - 0.25, POOL.z + Math.sin(ang) * rad);
    } else {
      // 切角块内部微气泡
      const r = 1.1 + hash1D(i, 405) * 2.15;
      const a = POOL.sliceAngleCenter + (hash1D(i, 406) - 0.5) * 0.26;
      bx = POOL.x + pullX + Math.cos(a) * r;
      bz = Math.min(POOL.frontCutZ - 0.16, POOL.z + pullZ + Math.sin(a) * r);
    }
    bubbleSeeds.push({
      x: bx,
      z: bz,
      phase: hash1D(i, 407),
      speed: 0.065 + hash1D(i, 408) * 0.065,
      wobbleAmp: 0.022 + hash1D(i, 409) * 0.032,
      wobbleFreq: 1.25 + hash1D(i, 410) * 1.05,
      scale: 0.52 + hash1D(i, 411) * 0.92,
    });
  }
  poolRoot.add(bubbleInst);

  // 微妙柚子果肉悬浮颗粒（单组 InstancedMesh，22 粒，增强果冻剖面通透层次）
  const pulpCount = 22;
  const pulpGeom = new THREE.OctahedronGeometry(0.026, 0);
  pulpGeom.scale(1.85, 0.42, 0.72);
  const pulpMat = new THREE.MeshBasicMaterial({
    color: 0xe6f79c,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const pulpInst = new THREE.InstancedMesh(pulpGeom, pulpMat, pulpCount);
  pulpInst.castShadow = false;
  pulpInst.receiveShadow = false;
  pulpInst.frustumCulled = false;
  pulpInst.renderOrder = 2;
  const pulpSeeds = [];
  for (let i = 0; i < pulpCount; i++) {
    const px = -2.30 + hash1D(i, 431) * 4.45;
    const py = POOL.floorY + 0.16 + hash1D(i, 432) * (POOL.waterY - POOL.floorY - 0.34);
    const pz = 12.10 + hash1D(i, 433) * 1.18;
    const rx = hash1D(i, 434) * Math.PI;
    const ry = hash1D(i, 435) * TWO_PI;
    const rz = hash1D(i, 436) * Math.PI;
    const sc = 0.65 + hash1D(i, 437) * 0.75;
    pulpSeeds.push({ x: px, y: py, z: pz, rx, ry, rz, sc, phase: hash1D(i, 438) * TWO_PI });
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    pulpInst.setMatrixAt(i, dummy.matrix);
  }
  pulpInst.instanceMatrix.needsUpdate = true;
  poolRoot.add(pulpInst);

  // 7. 5 片较厚青柠飞石（沿 POOL.limeSteppingStones 跨过水池后部）
  for (let i = 0; i < POOL.limeSteppingStones.length; i++) {
    const st = POOL.limeSteppingStones[i];
    poolRoot.add(makeMesh(new THREE.CylinderGeometry(st.r, st.r * 1.04, 0.16, 22), limeMats, {
      position: [st.x, POOL.waterY + 0.01, st.z],
      rotation: [0, i * 0.65, 0],
      castShadow: true,
      receiveShadow: true,
      outline: true,
      outlineScale: 1.018,
    }));
  }

  // 8. 池边日式庭院静物：矮型雪见石灯笼、庭石、芒草丛、折叠小凳 + 速写本
  const { lanternGroup, lanternGlowMat } = buildDwarfYukimiLantern(mats);
  poolRoot.add(lanternGroup);

  const rocks = [
    { pos: [-4.68, 0.16, 7.82], scale: [0.46, 0.28, 0.38], rot: [0.1, 0.5, 0.08] },
    { pos: [-4.86, 0.10, 8.65], scale: [0.34, 0.20, 0.30], rot: [0.05, 1.2, -0.06] },
    { pos: [4.28, 0.15, 7.05], scale: [0.44, 0.26, 0.36], rot: [-0.08, 0.8, 0.12] },
    { pos: [4.78, 0.09, 7.25], scale: [0.28, 0.18, 0.26], rot: [0.04, 2.1, 0.04] },
  ];
  for (let i = 0; i < rocks.length; i++) {
    const rk = rocks[i];
    poolRoot.add(makeMesh(new THREE.DodecahedronGeometry(1.0, 1), i % 2 === 0 ? mats.stone : mats.stoneDark, {
      position: rk.pos,
      scale: rk.scale,
      rotation: rk.rot,
      outline: true,
      outlineScale: 1.022,
    }));
  }

  // 池边芒草丛（左移留足净距，避免大风伏倒时擦入塔皮）
  const pampasGroup = new THREE.Group();
  pampasGroup.position.set(-4.85, 0.0, 9.25);
  const grassMat = createToonMaterial({ color: 0x6f8742, rimStrength: 0.35, subsurface: 0.4 });
  const plumeMat = createToonMaterial({ color: 0xf6efe0, rimStrength: 0.72, subsurface: 0.65 });
  const pampasStalks = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TWO_PI;
    const r = 0.06 + hash1D(i, 91) * 0.22;
    const h = 0.72 + hash1D(i, 92) * 0.45;
    const stalk = new THREE.Group();
    stalk.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    const leanX = Math.cos(a) * 0.16;
    const leanZ = Math.sin(a) * 0.16;
    const curve = [
      [0, 0, 0],
      [leanX * 0.5, h * 0.55, leanZ * 0.5],
      [leanX * 1.4, h, leanZ * 1.4],
    ];
    stalk.add(makeMesh(createTaperedTube(curve, 0.011, 0.004, 8, 5), grassMat, { castShadow: false }));
    if (i % 2 === 0) {
      stalk.add(makeMesh(new THREE.ConeGeometry(0.036, 0.24, 6), plumeMat, {
        position: [leanX * 1.55, h + 0.06, leanZ * 1.55],
        rotation: [leanZ * 1.4, 0, -leanX * 1.4],
        castShadow: false,
      }));
    }
    pampasGroup.add(stalk);
    pampasStalks.push({ obj: stalk, phase: i * 0.7 });
  }
  poolRoot.add(pampasGroup);

  poolRoot.add(buildPoolsideStool(mats));

  return {
    poolRoot,
    floatingFruits,
    lanternGlowMat,
    brushedSilverMat,
    pampasStalks,
    waterMat,
    inletFoamMat,
    inletFoamGroup,
    bubbleMat,
    bubbleInst,
    bubbleSeeds,
    pulpMat,
    pulpInst,
    pulpSeeds,
  };
}


/* ============================================================================
 * 模块主入口
 * ========================================================================== */

export function createFlowerAndPoolModule(ctx) {
  const group = new THREE.Group();
  group.name = 'FlowerAndPoolModule';

  const mats = getSharedMaterials();

  const { stallGroup, swayBouquets, driedBundles, reflPivots } = buildFlowerStall(mats);
  const {
    poolRoot,
    floatingFruits,
    lanternGlowMat,
    brushedSilverMat,
    pampasStalks,
    waterMat,
    inletFoamMat,
    inletFoamGroup,
    bubbleMat,
    bubbleInst,
    bubbleSeeds,
    pulpMat,
    pulpInst,
    pulpSeeds,
  } = buildDessertPool(mats, ctx);
  const jellyDummy = new THREE.Object3D();
  const inletFoamBaseColor = inletFoamMat ? inletFoamMat.color.clone() : null;
  const bubbleBaseColor = bubbleMat ? bubbleMat.color.clone() : null;
  const pulpBaseColor = pulpMat ? pulpMat.color.clone() : null;
  const brushedSilverBaseColor = brushedSilverMat ? brushedSilverMat.color.clone() : null;

  group.add(stallGroup);
  group.add(poolRoot);

  // 合批所有静态非动画网格与静态描边（严格排除摇曳花束、干花、倒影、漂浮果片、芒草、泡沫、气泡、果肉与水体）
  const excludedStaticRoots = new Set();
  for (let i = 0; i < swayBouquets.length; i++) excludedStaticRoots.add(swayBouquets[i].obj);
  for (let i = 0; i < driedBundles.length; i++) excludedStaticRoots.add(driedBundles[i].obj);
  for (let i = 0; i < reflPivots.length; i++) excludedStaticRoots.add(reflPivots[i].obj);
  for (let i = 0; i < floatingFruits.length; i++) excludedStaticRoots.add(floatingFruits[i].obj);
  for (let i = 0; i < pampasStalks.length; i++) excludedStaticRoots.add(pampasStalks[i].obj);
  if (inletFoamGroup) excludedStaticRoots.add(inletFoamGroup);
  if (bubbleInst) excludedStaticRoots.add(bubbleInst);
  if (pulpInst) excludedStaticRoots.add(pulpInst);
  batchStaticSubtreeMultiMat(group, excludedStaticRoots, 'FlowerPool');

  function update(simCtx) {
    const t = simCtx.t;

    // 1. 檐廊花摊：7 种鲜切花束、干花与格子玻璃倒影响应阵风同步摇晃
    const wStall = simCtx.windAt(STUDIO.flowerStall.x, STUDIO.flowerStall.z);
    const gustAmt = wStall.strength;

    for (let i = 0; i < swayBouquets.length; i++) {
      const b = swayBouquets[i];
      const swayX = Math.sin(t * 2.1 + b.phase) * b.amp * (0.4 + gustAmt * 1.4) + wStall.vz * 0.065;
      const swayZ = Math.cos(t * 1.85 + b.phase * 1.2) * b.amp * (0.4 + gustAmt * 1.4) - wStall.vx * 0.065;
      b.obj.rotation.x = swayX;
      b.obj.rotation.z = swayZ;
    }

    for (let i = 0; i < reflPivots.length; i++) {
      const rp = reflPivots[i];
      rp.obj.rotation.z = Math.cos(t * 1.85 + rp.phase * 1.2) * 0.04 * (0.4 + gustAmt * 1.4) - wStall.vx * 0.055;
    }

    for (let i = 0; i < driedBundles.length; i++) {
      const db = driedBundles[i];
      db.obj.rotation.z = Math.sin(t * 1.65 + db.phase) * (0.04 + gustAmt * 0.09) - wStall.vx * 0.08;
      db.obj.rotation.x = Math.cos(t * 1.35 + db.phase) * (0.03 + gustAmt * 0.06) + wStall.vz * 0.06;
    }

    // 2. 甜点水池：阵风细纹 uniform 更新 + 漂浮果片起伏 + 入水泡沫/气泡氛围染色
    if (waterMat && waterMat.uniforms && waterMat.uniforms.uWindGust) {
      waterMat.uniforms.uWindGust.value = simCtx.windAt(POOL.x, POOL.z).gust;
    }
    const waterMoodTint = GLOBAL_UNIFORMS.uWaterMoodTint && GLOBAL_UNIFORMS.uWaterMoodTint.value;
    if (waterMoodTint) {
      if (inletFoamMat && inletFoamBaseColor) inletFoamMat.color.copy(inletFoamBaseColor).multiply(waterMoodTint);
      if (bubbleMat && bubbleBaseColor) bubbleMat.color.copy(bubbleBaseColor).multiply(waterMoodTint);
      if (pulpMat && pulpBaseColor) pulpMat.color.copy(pulpBaseColor).multiply(waterMoodTint);
    }
    if (inletFoamGroup) {
      const foamPulse = 0.94 + 0.08 * Math.sin(t * 3.4);
      inletFoamGroup.scale.set(foamPulse, 1.0, foamPulse);
    }
    for (let i = 0; i < floatingFruits.length; i++) {
      const f = floatingFruits[i];
      const wh = waveHeight(f.x, f.z, t);
      f.obj.position.y = wh + f.baseOffset;
      f.obj.rotation.x = Math.sin(t * 1.45 + f.phase) * f.tiltAmp;
      f.obj.rotation.z = Math.cos(t * 1.25 + f.phase * 0.8) * f.tiltAmp;
    }

    // 3. 池边芒草随阵风伏倒摇曳
    const wPool = simCtx.windAt(-4.85, 9.25);
    for (let i = 0; i < pampasStalks.length; i++) {
      const ps = pampasStalks[i];
      const bend = 0.08 + wPool.strength * 0.28 + Math.sin(t * 2.4 + ps.phase) * (0.04 + wPool.gust * 0.12);
      ps.obj.rotation.z = -wPool.vx * bend * 0.9;
      ps.obj.rotation.x = wPool.vz * bend * 0.9;
    }

    // 3b. 果冻水体内部确定性缓慢上升微气泡与悬浮果肉（纯 simCtx.t 闭式驱动）
    if (bubbleInst && bubbleSeeds.length > 0) {
      const yMin = POOL.floorY + 0.08;
      const ySpan = (POOL.waterY - 0.10) - yMin;
      for (let i = 0; i < bubbleSeeds.length; i++) {
        const b = bubbleSeeds[i];
        const rawProg = (b.phase + t * b.speed) % 1.0;
        const progress = rawProg < 0 ? rawProg + 1.0 : rawProg;
        const by = yMin + progress * ySpan;
        const bx = b.x + Math.sin(t * b.wobbleFreq + b.phase * TWO_PI) * b.wobbleAmp;
        const bz = b.z + Math.cos(t * b.wobbleFreq * 0.85 + b.phase * 9.1) * b.wobbleAmp * 0.6;
        const edgeFade = Math.sin(progress * Math.PI);
        const s = b.scale * (0.42 + 0.58 * Math.pow(Math.max(0, edgeFade), 0.35));
        jellyDummy.position.set(bx, by, bz);
        jellyDummy.rotation.set(0, 0, 0);
        jellyDummy.scale.setScalar(s);
        jellyDummy.updateMatrix();
        bubbleInst.setMatrixAt(i, jellyDummy.matrix);
      }
      bubbleInst.instanceMatrix.needsUpdate = true;
    }
    if (pulpInst && pulpSeeds.length > 0) {
      for (let i = 0; i < pulpSeeds.length; i++) {
        const p = pulpSeeds[i];
        jellyDummy.position.set(
          p.x + Math.sin(t * 0.55 + p.phase) * 0.024,
          p.y + Math.cos(t * 0.72 + p.phase * 1.3) * 0.018,
          p.z
        );
        jellyDummy.rotation.set(p.rx + Math.sin(t * 0.4 + p.phase) * 0.14, p.ry + t * 0.12, p.rz);
        jellyDummy.scale.setScalar(p.sc);
        jellyDummy.updateMatrix();
        pulpInst.setMatrixAt(i, jellyDummy.matrix);
      }
      pulpInst.instanceMatrix.needsUpdate = true;
    }

    // 4. 局部云影遮日及黄昏/观星夜模式时，池边矮石灯笼灯芯暖黄自发光柔和增强（默认午后保持原样）
    const lanternCloud = simCtx.cloudShadowAt ? simCtx.cloudShadowAt(-4.15, 7.05) : simCtx.centerCloud;
    const duskAmt = clamp(simCtx.mood?.dusk ?? 0, 0, 1);
    const nightAmt = clamp(simCtx.mood?.night ?? 0, 0, 1);
    const baseEmissive = clamp(0.68 + lanternCloud * 0.55, 0.5, 1.4);
    const moodBoost = duskAmt * 0.65 + nightAmt * 1.15;
    const candleBreath = (duskAmt > 0 || nightAmt > 0)
      ? (0.08 * Math.sin(t * 2.6) + 0.04 * Math.sin(t * 5.1)) * Math.max(duskAmt, nightAmt)
      : 0.0;
    lanternGlowMat.emissiveIntensity = clamp(baseEmissive + moodBoost + candleBreath, 0.5, 2.8);

    // 5. 黄昏/观星夜平滑压低银色蛋糕铲自发光与高光，消除夜景右下角银柄过亮细线（午后保持原样）
    if (brushedSilverMat) {
      brushedSilverMat.emissiveIntensity = 0.22 * Math.max(0, 1 - duskAmt * 0.45 - nightAmt * 0.92);
      const silverDim = 1 - duskAmt * 0.16 - nightAmt * 0.62;
      if (brushedSilverBaseColor) {
        brushedSilverMat.color.copy(brushedSilverBaseColor).multiplyScalar(silverDim);
      }
      brushedSilverMat.specular.setRGB(
        1 - nightAmt * 0.72,
        1 - nightAmt * 0.66,
        1 - nightAmt * 0.58
      );
    }
  }

  return { group, update };
}
