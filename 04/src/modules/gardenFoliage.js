import * as THREE from 'three';
import {
  GARDEN,
  PLATEAU,
  SHRINE,
  POOL,
} from '../core/layout.js';
import {
  PALETTE,
  GLOBAL_UNIFORMS,
  createToonMaterial,
  getSharedMaterials,
} from '../core/materials.js';
import {
  makeMesh,
  createTaperedTube,
  mergeGeometriesSafe,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry,
} from '../core/geometry.js';
import {
  createPRNG,
  hash1D,
  clamp,
  smoothstep,
  TOUR_DURATION,
} from '../core/events.js';
import { createSteamMaterial } from '../render/SpecialShaders.js';
import { batchStaticSubtreeMultiMat } from '../core/batching.js';

// 与 events.js 中一致的风波参数，用于确定性计算风车累积转角（兼容 realtime 与 export 任意跳转）
const WIND_DIR_X = -0.88 / Math.hypot(0.88, 0.47);
const WIND_DIR_Z = -0.47 / Math.hypot(0.88, 0.47);
const WIND_ORIGIN_X = 11.5;
const WIND_ORIGIN_Z = 11.8;
const WIND_SPEED = 2.6;

/**
 * 计算某世界坐标 (x, z) 在时刻 t 之前由主/次阵风累积的风车附加转角（确定性解析近似）
 */
function gustCumulativeAngle(x, z, t) {
  const tm = ((t % TOUR_DURATION) + TOUR_DURATION) % TOUR_DURATION;
  const cycles = Math.floor(t / TOUR_DURATION);
  const proj = (x - WIND_ORIGIN_X) * WIND_DIR_X + (z - WIND_ORIGIN_Z) * WIND_DIR_Z;
  const gustIntegral = (tStart, peakScale) => {
    const tau = tm - (tStart + proj / WIND_SPEED);
    if (tau <= 0) return 0;
    return smoothstep(0.0, 5.2, tau) * 26.0 * peakScale;
  };
  const perCycleTotal = 26.0 * (1.0 + 0.55);
  return cycles * perCycleTotal + gustIntegral(9.0, 1.0) + gustIntegral(76.0, 0.55);
}

/** 创建林间暖白半透薄雾着色器（三渲二柔和概括雾带） */
function createForestMistMaterial(baseOpacity = 0.19, speed = 0.14) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunVis: GLOBAL_UNIFORMS.uSunVis,
      uColor: { value: new THREE.Color(0xf9f2e6) },
      uOpacity: { value: baseOpacity },
      uSpeed: { value: speed },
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
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSpeed;
      varying vec2 vUv;
      void main() {
        float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float edgeY = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.20, vUv.y);
        float w1 = sin(vUv.x * 7.5 + uTime * uSpeed + sin(vUv.y * 4.0) * 0.8) * 0.5 + 0.5;
        float w2 = cos(vUv.x * 4.2 - uTime * uSpeed * 0.7 + vUv.y * 3.1) * 0.5 + 0.5;
        float band = smoothstep(0.22, 0.76, w1 * 0.6 + w2 * 0.4);
        float alpha = edgeX * edgeY * (0.45 + 0.55 * band) * uOpacity * (0.75 + 0.25 * uSunVis);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/** 自包含 Canvas2D：羽状芒草暖米白渐层贴图 */
function createMiscanthusPlumeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0.0, '#d8c59e');
  grad.addColorStop(0.32, '#ebe0c9');
  grad.addColorStop(0.72, '#f7f1e4');
  grad.addColorStop(1.0, '#fffdf7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  // 细微纵向羽丝肌理
  ctx.strokeStyle = 'rgba(255, 252, 244, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 4; i < 64; i += 5) {
    ctx.beginPath();
    ctx.moveTo(i, 124);
    ctx.quadraticCurveTo(i + ((i % 2 === 0) ? 2 : -2), 64, i, 4);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 自包含 Canvas2D：地藏旁折叠凳写生本水彩页（甜品水池 + 小拱桥水彩写生） */
function createPoolsideWatercolorPageTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // 暖米白水彩纸底色
  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(0, 0, 512, 320);

  // 淡铅笔纸纹与装订边距
  ctx.strokeStyle = 'rgba(130, 112, 92, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, 232, 292);
  ctx.strokeRect(266, 14, 232, 292);

  // --- 左页：甜品水池水彩写生 ---
  // 天空与池畔暖色水彩底晕
  const bgL = ctx.createRadialGradient(130, 152, 18, 130, 152, 115);
  bgL.addColorStop(0, 'rgba(142, 206, 212, 0.35)');
  bgL.addColorStop(0.7, 'rgba(232, 208, 168, 0.25)');
  bgL.addColorStop(1, 'rgba(248, 242, 228, 0.0)');
  ctx.fillStyle = bgL;
  ctx.fillRect(20, 26, 220, 266);

  // 焦糖派皮外圈
  ctx.save();
  ctx.translate(130, 158);
  ctx.beginPath();
  ctx.ellipse(0, 0, 84, 72, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(205, 146, 82, 0.72)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(148, 92, 44, 0.65)';
  ctx.stroke();

  // 透亮水池水面
  const waterGrad = ctx.createRadialGradient(-14, -14, 8, 0, 0, 74);
  waterGrad.addColorStop(0, '#9be0df');
  waterGrad.addColorStop(0.6, '#58b4be');
  waterGrad.addColorStop(1, '#3b8da0');
  ctx.beginPath();
  ctx.ellipse(0, 0, 70, 58, 0, 0, Math.PI * 2);
  ctx.fillStyle = waterGrad;
  ctx.fill();

  // 5 片青柠踏石
  const limes = [[-40, -16, 11], [-18, -28, 12], [6, -30, 11], [28, -22, 12], [44, -8, 10]];
  for (const [lx, ly, lr] of limes) {
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fillStyle = '#79be4c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx, ly, lr * 0.74, 0, Math.PI * 2);
    ctx.fillStyle = '#cfe88b';
    ctx.fill();
  }

  // 水面锦鲤与红叶点缀 + 涟漪
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(-8, 14, 20, 12, 0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e55432';
  ctx.beginPath();
  ctx.ellipse(16, 18, 9, 4, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2b82e';
  ctx.beginPath();
  ctx.ellipse(-22, 24, 7, 3.5, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 左页下方淡墨写生注记线
  ctx.strokeStyle = 'rgba(72, 58, 48, 0.45)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(34, 256 + i * 12);
    ctx.lineTo(148 + (i === 1 ? 36 : i === 2 ? -28 : 0), 256 + i * 12);
    ctx.stroke();
  }

  // --- 右页：小拱桥、溪流与秋日芒草水彩写生 ---
  const skyR = ctx.createLinearGradient(272, 26, 272, 140);
  skyR.addColorStop(0, 'rgba(166, 204, 232, 0.45)');
  skyR.addColorStop(1, 'rgba(248, 234, 206, 0.15)');
  ctx.fillStyle = skyR;
  ctx.fillRect(272, 26, 220, 120);

  // 远景银杏金黄水彩晕染
  ctx.fillStyle = 'rgba(242, 186, 54, 0.52)';
  ctx.beginPath();
  ctx.arc(325, 86, 36, 0, Math.PI * 2);
  ctx.arc(360, 78, 30, 0, Math.PI * 2);
  ctx.fill();

  // 浅蓝弯曲溪流
  ctx.fillStyle = 'rgba(92, 178, 198, 0.65)';
  ctx.beginPath();
  ctx.moveTo(368, 108);
  ctx.quadraticCurveTo(385, 168, 336, 226);
  ctx.quadraticCurveTo(312, 256, 326, 290);
  ctx.lineTo(410, 290);
  ctx.quadraticCurveTo(400, 242, 422, 186);
  ctx.quadraticCurveTo(432, 140, 402, 108);
  ctx.closePath();
  ctx.fill();

  // 暖木色小拱桥
  ctx.strokeStyle = '#8b4e2b';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(306, 194);
  ctx.quadraticCurveTo(384, 148, 460, 196);
  ctx.stroke();

  // 拱桥朱褐栏杆与立柱
  ctx.strokeStyle = '#a8442a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(310, 174);
  ctx.quadraticCurveTo(384, 128, 456, 176);
  ctx.stroke();
  for (let p = 0; p < 5; p++) {
    const u = p / 4;
    const px = 312 + u * 142;
    const py = 192 - Math.sin(u * Math.PI) * 24;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - 21);
    ctx.stroke();
  }

  // 岸边红枫与彼岸花点彩 + 弯弧芒草
  ctx.fillStyle = 'rgba(218, 62, 42, 0.72)';
  for (const [fx, fy, fr] of [[300, 232, 9], [316, 244, 7], [446, 238, 10], [462, 226, 7]]) {
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(138, 146, 94, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(458, 276);
  ctx.quadraticCurveTo(466, 224, 484, 196);
  ctx.stroke();

  // 右上角小小朱红落款印章
  ctx.fillStyle = '#c83e2b';
  ctx.fillRect(462, 30, 18, 18);
  ctx.strokeStyle = '#f8f2e4';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(465, 33, 12, 12);

  // 中央书脊折痕阴影
  const crease = ctx.createLinearGradient(242, 0, 270, 0);
  crease.addColorStop(0.0, 'rgba(60, 44, 30, 0.0)');
  crease.addColorStop(0.45, 'rgba(60, 44, 30, 0.24)');
  crease.addColorStop(0.55, 'rgba(60, 44, 30, 0.28)');
  crease.addColorStop(1.0, 'rgba(60, 44, 30, 0.0)');
  ctx.fillStyle = crease;
  ctx.fillRect(242, 0, 28, 320);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 几何体合批辅助：按位姿变换后推入几何体数组 */
function pushTransformedGeom(arr, geom, { position = null, rotation = null, scale = null } = {}) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = position ? new THREE.Vector3(position[0], position[1], position[2]) : new THREE.Vector3();
  const e = rotation ? new THREE.Euler(rotation[0], rotation[1], rotation[2]) : new THREE.Euler();
  q.setFromEuler(e);
  const s = scale
    ? (typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(scale[0], scale[1], scale[2]))
    : new THREE.Vector3(1, 1, 1);
  m.compose(p, q, s);
  geom.applyMatrix4(m);
  arr.push(geom);
}

/** 合批数组并释放源几何体 */
function makeMergedMesh(geoms, material, opts = {}) {
  const merged = mergeGeometriesSafe(geoms);
  for (let i = 0; i < geoms.length; i++) geoms[i].dispose();
  return makeMesh(merged, material, opts);
}

/** 构造模块专用材质集 */
function createLocalMaterials(shared) {
  return {
    ...shared,
    barkGinkgo: createToonMaterial({ color: 0x5c4b3c, rimStrength: 0.24 }),
    barkMaple: createToonMaterial({ color: 0x4b362b, rimStrength: 0.22 }),
    barkPine: createToonMaterial({ color: 0x5e3e30, rimStrength: 0.24 }),
    barkCedar: createToonMaterial({ color: 0x533829, rimStrength: 0.20 }),
    ginkgoLeaf: createToonMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      subsurface: 0.65,
      rimStrength: 0.46,
    }),
    mapleLeaf: createToonMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      subsurface: 0.65,
      rimStrength: 0.46,
    }),
    pineNeedles: createToonMaterial({
      color: 0xffffff,
      subsurface: 0.22,
      rimStrength: 0.34,
    }),
    bambooLeaf: createToonMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      subsurface: 0.50,
      rimStrength: 0.38,
    }),
    cedarFoliage: createToonMaterial({
      color: 0xffffff,
      subsurface: 0.18,
      rimStrength: 0.28,
    }),
    persimmonFruit: createToonMaterial({
      color: PALETTE.persimmon,
      subsurface: 0.38,
      rimStrength: 0.52,
    }),
    calyxGreen: createToonMaterial({ color: 0x3b622e, rimStrength: 0.25 }),
    spiderLily: createToonMaterial({
      color: PALETTE.spiderLily,
      side: THREE.DoubleSide,
      subsurface: 0.55,
      rimStrength: 0.45,
    }),
    stemGreen: createToonMaterial({ color: 0x4a7538, rimStrength: 0.25 }),
    camelliaLeaf: createToonMaterial({ color: 0x2c5636, rimStrength: 0.38 }),
    camelliaPink: createToonMaterial({
      color: 0xf07d9b,
      subsurface: 0.45,
      rimStrength: 0.42,
    }),
    nandinaBerry: createToonMaterial({
      color: 0xd92624,
      subsurface: 0.35,
      rimStrength: 0.48,
    }),
    miscanthusBlade: createToonMaterial({
      color: 0x7c8a52,
      side: THREE.DoubleSide,
      subsurface: 0.35,
      rimStrength: 0.38,
    }),
    miscanthusPlume: createToonMaterial({
      color: 0xffffff,
      map: createMiscanthusPlumeTexture(),
      side: THREE.DoubleSide,
      subsurface: 0.78,
      rimStrength: 0.72,
    }),
    pinwheelBlade: createToonMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      subsurface: 0.45,
      rimStrength: 0.42,
    }),
    shimenawa: createToonMaterial({ color: 0xcab274, rimStrength: 0.30 }),
    shideWhite: createToonMaterial({
      color: 0xfbf8f0,
      side: THREE.DoubleSide,
      rimStrength: 0.35,
    }),
    terracotta: createToonMaterial({ color: 0xb85e3c, rimStrength: 0.32 }),
    ceramicIndigo: createToonMaterial({ color: 0x2d435e, rimStrength: 0.50 }),
    ceramicCream: createToonMaterial({ color: 0xe8dfd0, rimStrength: 0.44 }),
    soilDark: createToonMaterial({ color: 0x3e2d21, rimStrength: 0.14 }),
    blackRope: createToonMaterial({ color: 0x2a2422, rimStrength: 0.18 }),
    kraftPaper: createToonMaterial({
      color: 0xc99c63,
      side: THREE.DoubleSide,
      rimStrength: 0.28,
    }),
    bikeFrame: createToonMaterial({ color: 0x4d736a, rimStrength: 0.52 }),
    bikeTire: createToonMaterial({ color: 0x2a292d, rimStrength: 0.22 }),
    leatherBrown: createToonMaterial({ color: 0x6b3e26, rimStrength: 0.32 }),
    wellWater: createToonMaterial({
      color: 0x2c5c6e,
      transparent: true,
      opacity: 0.82,
      rimStrength: 0.6,
    }),
    vatWater: createToonMaterial({
      color: 0x3f8a96,
      transparent: true,
      opacity: 0.72,
      rimStrength: 0.65,
    }),
    goldfishRed: createToonMaterial({
      color: 0xf24e24,
      emissive: 0x4a1204,
      emissiveIntensity: 0.22,
      rimStrength: 0.55,
    }),
    goldfishGold: createToonMaterial({
      color: 0xf6a92e,
      emissive: 0x3c2005,
      emissiveIntensity: 0.18,
      rimStrength: 0.55,
    }),
    chrysYellow: createToonMaterial({ color: 0xf4c430, subsurface: 0.42, rimStrength: 0.42 }),
    chrysWhite: createToonMaterial({ color: 0xfaf5e8, subsurface: 0.42, rimStrength: 0.44 }),
    chrysPurple: createToonMaterial({ color: 0x9b58b5, subsurface: 0.42, rimStrength: 0.42 }),
    dangoPink: createToonMaterial({ color: 0xf497a9, rimStrength: 0.40 }),
    dangoWhite: createToonMaterial({ color: 0xfaf4e8, rimStrength: 0.40 }),
    dangoGreen: createToonMaterial({ color: 0x78a856, rimStrength: 0.40 }),
    lacquerRed: createToonMaterial({ color: 0x7b221e, rimStrength: 0.50 }),
    teaAmber: createToonMaterial({ color: 0x8e6b30, rimStrength: 0.55 }),
    emberGlow: createToonMaterial({
      color: 0xff5a1f,
      emissive: 0xff3b0a,
      emissiveIntensity: 1.25,
      rimStrength: 0.3,
    }),
    sweetPotatoSkin: createToonMaterial({ color: 0x6d2b3e, rimStrength: 0.28 }),
    sweetPotatoFlesh: createToonMaterial({
      color: 0xf6be38,
      emissive: 0x4a2a04,
      emissiveIntensity: 0.2,
      rimStrength: 0.45,
    }),
    orangeFruit: createToonMaterial({ color: 0xf2851d, rimStrength: 0.48 }),
    pinwheelRed: createToonMaterial({ color: 0xe03228, side: THREE.DoubleSide, subsurface: 0.45, rimStrength: 0.42 }),
    pinwheelOrange: createToonMaterial({ color: 0xf27824, side: THREE.DoubleSide, subsurface: 0.45, rimStrength: 0.42 }),
    pinwheelYellow: createToonMaterial({ color: 0xf7cc2e, side: THREE.DoubleSide, subsurface: 0.45, rimStrength: 0.42 }),
    pinwheelWhite: createToonMaterial({ color: 0xfaf4e6, side: THREE.DoubleSide, subsurface: 0.45, rimStrength: 0.42 }),
    yarnColors: [
      createToonMaterial({ color: 0xc92528, rimStrength: 0.32 }),
      createToonMaterial({ color: 0xe29f2d, rimStrength: 0.32 }),
      createToonMaterial({ color: 0xd95932, rimStrength: 0.32 }),
      createToonMaterial({ color: 0xf0e4ce, rimStrength: 0.32 }),
      createToonMaterial({ color: 0xb63642, rimStrength: 0.32 }),
    ],
  };
}

// ============================================================================
// 一、庭院四大生活小景
// ============================================================================

/** 1. 庭门与竹篱（GARDEN.gateGroup）：切妻瓦木门、竹篱、红邮筒、旧自行车、石井 */
function buildGateGroup(parent, mats) {
  const grp = new THREE.Group();
  grp.name = 'courtyard_gate_group';
  parent.add(grp);

  // --- 1A. 带切妻瓦小屋顶的微敞木庭门 ---
  const gatePos = GARDEN.gateGroup.gate;
  const gate = new THREE.Group();
  gate.position.set(gatePos.x, gatePos.y, gatePos.z);
  grp.add(gate);

  const span = 1.56;
  const postH = 2.12;
  for (const sx of [-1, 1]) {
    // 柱础石
    gate.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 8), mats.stoneDark, {
      position: [sx * span * 0.5, 0.07, 0],
    }));
    // 主木柱
    gate.add(makeMesh(new THREE.BoxGeometry(0.13, postH, 0.13), mats.darkWood, {
      position: [sx * span * 0.5, postH * 0.5 + 0.08, 0],
      outline: true,
      outlineScale: 1.03,
    }));
    // 辅助侧柱（支撑挑檐）
    gate.add(makeMesh(new THREE.BoxGeometry(0.08, 1.85, 0.08), mats.darkWood, {
      position: [sx * (span * 0.5 + 0.28), 0.96, 0],
    }));
    // 斜撑肘木
    gate.add(makeMesh(new THREE.BoxGeometry(0.08, 0.09, 0.62), mats.warmWood, {
      position: [sx * span * 0.5, postH - 0.06, 0],
    }));
  }
  // 冠木横梁与细格栏间
  gate.add(makeMesh(new THREE.BoxGeometry(span + 0.88, 0.14, 0.16), mats.darkWood, {
    position: [0, postH + 0.08, 0],
    outline: true,
    outlineScale: 1.025,
  }));
  gate.add(makeMesh(new THREE.BoxGeometry(span + 0.12, 0.09, 0.10), mats.warmWood, {
    position: [0, postH - 0.26, 0],
  }));
  const gateWarmWoodGeoms = [];
  for (let i = -4; i <= 4; i++) {
    pushTransformedGeom(gateWarmWoodGeoms, new THREE.BoxGeometry(0.03, 0.26, 0.03), {
      position: [i * 0.15, postH - 0.10, 0],
    });
  }

  // 切妻瓦小屋顶（双坡 + 合批 26 条瓦楞 + 合批 22 根椽木 + 屋脊鬼瓦）
  const roofW = 2.48;
  const slopeLen = 0.84;
  const slopeAngle = 0.44;
  const ridgeY = postH + 0.52;
  const gateRoofTileGeoms = [];
  const slopeMat = new THREE.Matrix4();
  const slopePos = new THREE.Vector3(0, ridgeY, 0);
  const slopeQuat = new THREE.Quaternion();
  const slopeScale = new THREE.Vector3(1, 1, 1);

  for (const sz of [-1, 1]) {
    const slopeGrp = new THREE.Group();
    slopeGrp.position.set(0, ridgeY, 0);
    slopeGrp.rotation.x = sz * slopeAngle;
    // 瓦面板（保留独立以维持描边）
    slopeGrp.add(makeMesh(new THREE.BoxGeometry(roofW, 0.06, slopeLen), mats.roofTile, {
      position: [0, -0.02, sz * slopeLen * 0.48],
      outline: true,
      outlineScale: 1.02,
    }));
    gate.add(slopeGrp);

    slopeQuat.setFromEuler(new THREE.Euler(sz * slopeAngle, 0, 0));
    slopeMat.compose(slopePos, slopeQuat, slopeScale);

    // 瓦楞条（26 条合批为单 Mesh）
    for (let k = -6; k <= 6; k++) {
      const g = new THREE.CylinderGeometry(0.024, 0.024, slopeLen, 6);
      g.rotateX(Math.PI * 0.5);
      g.translate(k * 0.19, 0.025, sz * slopeLen * 0.48);
      g.applyMatrix4(slopeMat);
      gateRoofTileGeoms.push(g);
    }
    // 檐下椽木（22 根合批为单 Mesh）
    for (let k = -5; k <= 5; k++) {
      const g = new THREE.BoxGeometry(0.035, 0.04, slopeLen * 0.95);
      g.translate(k * 0.22, -0.065, sz * slopeLen * 0.46);
      g.applyMatrix4(slopeMat);
      gateWarmWoodGeoms.push(g);
    }
  }
  // 屋脊与两端鬼瓦并入瓦楞合批
  pushTransformedGeom(gateRoofTileGeoms, new THREE.BoxGeometry(roofW + 0.12, 0.11, 0.14), {
    position: [0, ridgeY + 0.04, 0],
  });
  for (const sx of [-1, 1]) {
    pushTransformedGeom(gateRoofTileGeoms, new THREE.BoxGeometry(0.09, 0.17, 0.18), {
      position: [sx * (roofW * 0.5 + 0.04), ridgeY + 0.07, 0],
    });
  }
  gate.add(makeMergedMesh(gateRoofTileGeoms, mats.roofTile));
  gate.add(makeMergedMesh(gateWarmWoodGeoms, mats.warmWood, { castShadow: false }));

  // 两扇微敞木格子门
  const doorW = span * 0.46;
  const doorH = 1.48;
  const makeDoorLeaf = (sideSign, openAngle) => {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * (span * 0.5 - 0.07), 0.10, 0);
    pivot.rotation.y = openAngle;
    const cx = -sideSign * doorW * 0.5;
    // 外框
    pivot.add(makeMesh(new THREE.BoxGeometry(doorW, 0.07, 0.05), mats.warmWood, { position: [cx, doorH - 0.035, 0] }));
    pivot.add(makeMesh(new THREE.BoxGeometry(doorW, 0.07, 0.05), mats.warmWood, { position: [cx, 0.035, 0] }));
    pivot.add(makeMesh(new THREE.BoxGeometry(0.06, doorH, 0.05), mats.warmWood, { position: [-sideSign * 0.03, doorH * 0.5, 0] }));
    pivot.add(makeMesh(new THREE.BoxGeometry(0.06, doorH, 0.05), mats.warmWood, { position: [-sideSign * (doorW - 0.03), doorH * 0.5, 0] }));
    // 下半实木腰板
    pivot.add(makeMesh(new THREE.BoxGeometry(doorW - 0.08, 0.56, 0.03), mats.darkWood, { position: [cx, 0.32, 0] }));
    // 上半竖格栅
    for (let s = 1; s <= 4; s++) {
      pivot.add(makeMesh(new THREE.BoxGeometry(0.025, 0.84, 0.03), mats.warmWood, {
        position: [-sideSign * (s * (doorW / 5)), 1.02, 0],
      }));
    }
    return pivot;
  };
  gate.add(makeDoorLeaf(-1, 0.34));
  gate.add(makeDoorLeaf(1, -0.62));

  // --- 1B. 竹竿绑绳竹篱（左右两翼 + 左侧转角，立柱/横竹/棕榈绳结跨段合批） ---
  const fenceRailGeoms = [];
  const fencePostGeoms = [];
  const fenceRopeGeoms = [];
  const runMat = new THREE.Matrix4();
  const runQuat = new THREE.Quaternion();
  const runScale = new THREE.Vector3(1, 1, 1);

  const buildBambooFenceRun = (x0, z0, x1, z1, height = 1.18) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(-dz, dx);
    const run = new THREE.Group();
    run.position.set(x0, 0, z0);
    run.rotation.y = angle;

    const caneCount = Math.max(4, Math.floor(len / 0.085));
    const caneGeom = new THREE.CylinderGeometry(0.028, 0.032, height, 6);
    const canes = new THREE.InstancedMesh(caneGeom, mats.bambooDry, caneCount);
    canes.castShadow = true;
    canes.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < caneCount; i++) {
      const u = (i + 0.5) / caneCount;
      const hJitter = 0.96 + hash1D(i, Math.round(x0 * 10)) * 0.08;
      dummy.position.set(u * len, height * 0.5 * hJitter, (hash1D(i, 77) - 0.5) * 0.012);
      dummy.rotation.set((hash1D(i, 19) - 0.5) * 0.03, 0, (hash1D(i, 31) - 0.5) * 0.03);
      dummy.scale.set(1, hJitter, 1);
      dummy.updateMatrix();
      canes.setMatrixAt(i, dummy.matrix);
    }
    canes.instanceMatrix.needsUpdate = true;
    run.add(canes);
    grp.add(run);

    runQuat.setFromEuler(new THREE.Euler(0, angle, 0));
    runMat.compose(new THREE.Vector3(x0, 0, z0), runQuat, runScale);

    // 上中下三道横压竹押縁合批
    for (const ry of [0.24, 0.68, height - 0.08]) {
      for (const sz of [0.04, -0.04]) {
        const g = new THREE.CylinderGeometry(0.032, 0.032, len, 7);
        g.rotateZ(Math.PI * 0.5);
        g.translate(len * 0.5, ry, sz);
        g.applyMatrix4(runMat);
        fenceRailGeoms.push(g);
      }
    }
    // 木支柱与黑棕榈绳十字绑结合批
    const postSpan = 1.15;
    const postCount = Math.max(2, Math.round(len / postSpan) + 1);
    for (let p = 0; p < postCount; p++) {
      const px = (p / (postCount - 1)) * len;
      const pg = new THREE.CylinderGeometry(0.042, 0.046, height + 0.08, 7);
      pg.translate(px, (height + 0.08) * 0.5, 0);
      pg.applyMatrix4(runMat);
      fencePostGeoms.push(pg);
      for (const ry of [0.24, 0.68, height - 0.08]) {
        const rg = new THREE.TorusGeometry(0.056, 0.012, 5, 10);
        rg.rotateY(Math.PI * 0.25);
        rg.rotateX(Math.PI * 0.25);
        rg.translate(px, ry, 0);
        rg.applyMatrix4(runMat);
        fenceRopeGeoms.push(rg);
      }
    }
  };

  buildBambooFenceRun(-13.15, 12.40, -10.85, 12.40, 1.16);
  buildBambooFenceRun(-9.15, 12.40, -5.65, 12.40, 1.16);
  buildBambooFenceRun(-13.15, 12.40, -13.15, 9.65, 1.12);
  grp.add(makeMergedMesh(fenceRailGeoms, mats.bamboo));
  grp.add(makeMergedMesh(fencePostGeoms, mats.darkWood));
  grp.add(makeMergedMesh(fenceRopeGeoms, mats.blackRope, { castShadow: false }));

  // --- 1C. 昭和复古红色老邮筒（GARDEN.gateGroup.mailbox） ---
  const mbPos = GARDEN.gateGroup.mailbox;
  const mailbox = new THREE.Group();
  mailbox.position.set(mbPos.x, mbPos.y, mbPos.z);
  grp.add(mailbox);
  // 石座与黑铁柱脚
  mailbox.add(makeMesh(new THREE.CylinderGeometry(0.22, 0.25, 0.14, 12), mats.stoneDark, { position: [0, 0.07, 0] }));
  mailbox.add(makeMesh(new THREE.CylinderGeometry(0.085, 0.10, 0.54, 12), mats.bikeTire, { position: [0, 0.40, 0] }));
  // 朱红圆筒机身与圆顶帽
  mailbox.add(makeMesh(new THREE.CylinderGeometry(0.19, 0.19, 0.66, 16), mats.vermilion, {
    position: [0, 0.98, 0],
    outline: true,
    outlineScale: 1.035,
  }));
  mailbox.add(makeMesh(new THREE.CylinderGeometry(0.21, 0.21, 0.045, 16), mats.vermilion, { position: [0, 1.32, 0] }));
  mailbox.add(makeMesh(new THREE.SphereGeometry(0.195, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.vermilion, {
    position: [0, 1.33, 0],
    outline: true,
    outlineScale: 1.035,
  }));
  // 投信口遮雨檐与白底时刻牌
  mailbox.add(makeMesh(new THREE.BoxGeometry(0.20, 0.045, 0.07), mats.vermilion, { position: [0, 1.19, 0.19] }));
  mailbox.add(makeMesh(new THREE.BoxGeometry(0.16, 0.025, 0.02), mats.bikeTire, { position: [0, 1.16, 0.192] }));
  mailbox.add(makeMesh(new THREE.BoxGeometry(0.13, 0.16, 0.016), mats.ceramicCream, { position: [0, 0.90, 0.192] }));
  // 正面 〒 标记
  mailbox.add(makeMesh(new THREE.BoxGeometry(0.11, 0.018, 0.015), mats.whiteCeramic, { position: [0, 1.08, 0.192] }));
  mailbox.add(makeMesh(new THREE.BoxGeometry(0.10, 0.016, 0.015), mats.whiteCeramic, { position: [0, 1.045, 0.192] }));
  mailbox.add(makeMesh(new THREE.BoxGeometry(0.018, 0.06, 0.015), mats.whiteCeramic, { position: [0, 1.015, 0.192] }));

  // --- 1D. 篱边旧自行车 + 车筐牛皮纸包鲜花（GARDEN.gateGroup.bicycle） ---
  const bikePos = GARDEN.gateGroup.bicycle;
  const bike = new THREE.Group();
  bike.position.set(bikePos.x, bikePos.y, bikePos.z);
  bike.rotation.set(0.14, 0.16, 0); // 微微斜靠在竹篱边
  grp.add(bike);

  const wheelR = 0.30;
  const wheelSpan = 0.98;
  const buildWheel = (wx) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wheelR, 0);
    wg.add(makeMesh(new THREE.TorusGeometry(wheelR, 0.024, 8, 22), mats.bikeTire, { outline: true, outlineScale: 1.04 }));
    wg.add(makeMesh(new THREE.TorusGeometry(wheelR - 0.024, 0.011, 6, 20), mats.silver));
    wg.add(makeMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.06, 8), mats.silver, { rotation: [Math.PI * 0.5, 0, 0] }));
    const spokeGeoms = [];
    for (let s = 0; s < 6; s++) {
      pushTransformedGeom(spokeGeoms, new THREE.CylinderGeometry(0.004, 0.004, wheelR * 1.9, 4), {
        rotation: [0, 0, (s / 6) * Math.PI],
      });
    }
    wg.add(makeMergedMesh(spokeGeoms, mats.silver, { castShadow: false }));
    return wg;
  };
  bike.add(buildWheel(-wheelSpan * 0.5));
  bike.add(buildWheel(wheelSpan * 0.5));

  // 车架钢管（经典复古女士通勤车架）
  const addTube = (p0, p1, r = 0.016, mat = mats.bikeFrame) => {
    const geom = createTaperedTube([p0, p1], r, r, 4, 6);
    bike.add(makeMesh(geom, mat));
  };
  const bb = [-0.06, 0.28, 0];
  const seatTop = [-0.20, 0.72, 0];
  const headBot = [0.34, 0.62, 0];
  const headTop = [0.30, 0.80, 0];
  const rearHub = [-wheelSpan * 0.5, wheelR, 0];
  const frontHub = [wheelSpan * 0.5, wheelR, 0];
  addTube(bb, seatTop, 0.018);
  addTube(bb, headBot, 0.018);
  addTube([-0.14, 0.54, 0], headTop, 0.015);
  addTube(rearHub, bb, 0.013);
  addTube(rearHub, seatTop, 0.013);
  addTube(headBot, headTop, 0.019);
  addTube(headBot, [frontHub[0], frontHub[1], 0.035], 0.013);
  addTube(headBot, [frontHub[0], frontHub[1], -0.035], 0.013);
  // 车座与车把
  addTube(seatTop, [-0.22, 0.82, 0], 0.012, mats.silver);
  bike.add(makeMesh(new THREE.BoxGeometry(0.22, 0.055, 0.13), mats.leatherBrown, { position: [-0.23, 0.84, 0] }));
  addTube(headTop, [0.27, 0.95, 0], 0.013, mats.silver);
  bike.add(makeMesh(createTaperedTube([[0.22, 0.94, -0.24], [0.27, 0.95, 0], [0.22, 0.94, 0.24]], 0.012, 0.012, 10, 6), mats.silver));
  for (const sz of [-1, 1]) {
    bike.add(makeMesh(new THREE.CylinderGeometry(0.017, 0.017, 0.09, 6), mats.leatherBrown, {
      position: [0.21, 0.94, sz * 0.22],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
  }
  // 后货架与前车灯
  bike.add(makeMesh(new THREE.BoxGeometry(0.36, 0.025, 0.14), mats.silver, { position: [-0.46, 0.65, 0] }));
  bike.add(makeMesh(new THREE.CylinderGeometry(0.03, 0.022, 0.07, 8), mats.silver, {
    position: [0.40, 0.66, 0],
    rotation: [0, 0, Math.PI * 0.5],
  }));
  // 前车筐 + 牛皮纸包鲜花
  const basket = new THREE.Group();
  basket.position.set(0.45, 0.78, 0);
  bike.add(basket);
  basket.add(makeMesh(new THREE.BoxGeometry(0.24, 0.20, 0.28), mats.warmWood, {
    outline: true,
    outlineScale: 1.03,
  }));
  // 牛皮纸圆锥花束包
  const bouquet = new THREE.Group();
  bouquet.position.set(0.02, 0.14, 0);
  bouquet.rotation.set(0.18, 0.12, -0.26);
  basket.add(bouquet);
  bouquet.add(makeMesh(new THREE.ConeGeometry(0.12, 0.26, 9, 1, true), mats.kraftPaper, {
    position: [0, 0.04, 0],
    rotation: [Math.PI, 0, 0],
  }));
  bouquet.add(makeMesh(new THREE.TorusGeometry(0.045, 0.01, 5, 10), mats.crimsonCloth, {
    position: [0, -0.02, 0],
    rotation: [Math.PI * 0.5, 0, 0],
  }));
  const bouquetFlowers = [
    [0, 0.19, 0, 0.042, mats.camelliaPink],
    [0.055, 0.17, 0.04, 0.036, mats.chrysYellow],
    [-0.05, 0.18, 0.035, 0.035, mats.chrysWhite],
    [0.03, 0.16, -0.055, 0.034, mats.chrysPurple],
    [-0.045, 0.15, -0.045, 0.036, mats.pinwheelOrange],
    [0.07, 0.14, -0.01, 0.030, mats.camelliaLeaf],
    [-0.07, 0.14, 0.01, 0.030, mats.camelliaLeaf],
  ];
  for (const [fx, fy, fz, fr, fmat] of bouquetFlowers) {
    bouquet.add(makeMesh(new THREE.DodecahedronGeometry(fr, 0), fmat, { position: [fx, fy, fz], castShadow: false }));
  }

  // --- 1E. 门内左侧带半开木盖、人字辘轳架与木桶的石井（GARDEN.gateGroup.well） ---
  const wellPos = GARDEN.gateGroup.well;
  const well = new THREE.Group();
  well.position.set(wellPos.x, wellPos.y, wellPos.z);
  grp.add(well);

  // 井台石座
  well.add(makeMesh(new THREE.CylinderGeometry(0.76, 0.80, 0.08, 12), mats.stoneDark, { position: [0, 0.04, 0] }));
  // 石砌井圈（空心圆环墙）
  const wallShape = new THREE.Shape();
  wallShape.absarc(0, 0, 0.56, 0, Math.PI * 2, false);
  const holePath = new THREE.Path();
  holePath.absarc(0, 0, 0.42, 0, Math.PI * 2, true);
  wallShape.holes.push(holePath);
  const wellWallGeom = new THREE.ExtrudeGeometry(wallShape, { depth: 0.68, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 16 });
  wellWallGeom.rotateX(-Math.PI * 0.5);
  well.add(makeMesh(wellWallGeom, mats.stone, { position: [0, 0.07, 0], outline: true, outlineScale: 1.02 }));
  // 井内深色水面
  well.add(makeMesh(new THREE.CircleGeometry(0.41, 16), mats.wellWater, {
    position: [0, 0.34, 0],
    rotation: [-Math.PI * 0.5, 0, 0],
    castShadow: false,
  }));
  // 半开木盖（遮住井口左半）
  for (let p = 0; p < 4; p++) {
    const px = -0.34 + p * 0.115;
    const halfLen = Math.sqrt(Math.max(0.05, 0.54 * 0.54 - px * px));
    well.add(makeMesh(new THREE.BoxGeometry(0.105, 0.032, halfLen * 1.92), mats.warmWood, {
      position: [px, 0.785, 0],
    }));
  }
  well.add(makeMesh(new THREE.BoxGeometry(0.44, 0.035, 0.06), mats.darkWood, { position: [-0.18, 0.815, 0.22] }));
  well.add(makeMesh(new THREE.BoxGeometry(0.44, 0.035, 0.06), mats.darkWood, { position: [-0.18, 0.815, -0.22] }));

  // 人字辘轳架
  for (const sx of [-1, 1]) {
    well.add(makeMesh(new THREE.BoxGeometry(0.065, 1.38, 0.065), mats.darkWood, {
      position: [sx * 0.54, 1.12, 0.24],
      rotation: [-0.21, 0, 0],
    }));
    well.add(makeMesh(new THREE.BoxGeometry(0.065, 1.38, 0.065), mats.darkWood, {
      position: [sx * 0.54, 1.12, -0.24],
      rotation: [0.21, 0, 0],
    }));
  }
  // 顶梁与小木遮雨顶
  well.add(makeMesh(new THREE.BoxGeometry(1.36, 0.08, 0.09), mats.darkWood, { position: [0, 1.76, 0] }));
  for (const sz of [-1, 1]) {
    well.add(makeMesh(new THREE.BoxGeometry(1.42, 0.04, 0.44), mats.darkWood, {
      position: [0, 1.88, sz * 0.18],
      rotation: [sz * 0.36, 0, 0],
    }));
  }
  // 辘轳卷轴、摇柄与麻绳
  well.add(makeMesh(new THREE.CylinderGeometry(0.065, 0.065, 1.08, 10), mats.warmWood, {
    position: [0, 1.46, 0],
    rotation: [0, 0, Math.PI * 0.5],
  }));
  well.add(makeMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10), mats.shimenawa, {
    position: [0.14, 1.46, 0],
    rotation: [0, 0, Math.PI * 0.5],
  }));
  well.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 6), mats.shimenawa, {
    position: [0.16, 0.94, 0.03],
  }));
  // 摇柄
  well.add(makeMesh(new THREE.BoxGeometry(0.03, 0.18, 0.03), mats.darkWood, { position: [0.60, 1.54, 0] }));
  well.add(makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), mats.warmWood, {
    position: [0.68, 1.62, 0],
    rotation: [0, 0, Math.PI * 0.5],
  }));
  // 井边木桶
  const bucket = new THREE.Group();
  bucket.position.set(0.66, 0.08, 0.44);
  well.add(bucket);
  bucket.add(makeMesh(new THREE.CylinderGeometry(0.16, 0.13, 0.28, 12), mats.warmWood, {
    position: [0, 0.14, 0],
    outline: true,
    outlineScale: 1.04,
  }));
  for (const hy of [0.07, 0.21]) {
    bucket.add(makeMesh(new THREE.TorusGeometry(0.146, 0.008, 5, 14), mats.bikeTire, {
      position: [0, hy, 0],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
  }
  bucket.add(makeMesh(new THREE.CircleGeometry(0.145, 12), mats.vatWater, {
    position: [0, 0.255, 0],
    rotation: [-Math.PI * 0.5, 0, 0],
  }));
  bucket.add(makeMesh(new THREE.TorusGeometry(0.155, 0.009, 5, 12, Math.PI), mats.darkWood, {
    position: [0, 0.26, 0],
  }));
}

/** 2. 盆景架与菊花台（GARDEN.bonsaiGroup）：三层盆景架、金鱼大陶缸、黄白紫菊花台 */
function buildBonsaiGroup(parent, mats, anims) {
  const grp = new THREE.Group();
  grp.name = 'courtyard_bonsai_group';
  parent.add(grp);

  // --- 2A. 三层阶梯木架 + 微缩松/枫盆景与苔球 ---
  const rackPos = GARDEN.bonsaiGroup.bonsaiRack;
  const rack = new THREE.Group();
  rack.position.set(rackPos.x, rackPos.y, rackPos.z);
  rack.rotation.y = 0.14;
  grp.add(rack);

  const rackW = 1.62;
  const tiers = [
    { y: 0.28, z: 0.30, d: 0.28 },
    { y: 0.56, z: 0.00, d: 0.28 },
    { y: 0.84, z: -0.30, d: 0.28 },
  ];
  for (const t of tiers) {
    rack.add(makeMesh(new THREE.BoxGeometry(rackW, 0.04, t.d), mats.warmWood, {
      position: [0, t.y, t.z],
      outline: true,
      outlineScale: 1.02,
    }));
  }
  for (const sx of [-1, 1]) {
    const x = sx * (rackW * 0.44);
    rack.add(makeMesh(new THREE.BoxGeometry(0.055, 0.86, 0.055), mats.darkWood, { position: [x, 0.43, -0.30] }));
    rack.add(makeMesh(new THREE.BoxGeometry(0.055, 0.58, 0.055), mats.darkWood, { position: [x, 0.29, 0.00] }));
    rack.add(makeMesh(new THREE.BoxGeometry(0.055, 0.30, 0.055), mats.darkWood, { position: [x, 0.15, 0.30] }));
    rack.add(makeMesh(new THREE.BoxGeometry(0.04, 0.05, 0.72), mats.darkWood, { position: [x, 0.14, 0] }));
  }

  // 辅助构建微缩松盆景（小盆栽统一关闭 castShadow 并合批松针）
  const miniPinePadMat = createToonMaterial({ color: 0x2c5a42, rimStrength: 0.36 });
  const addMiniPineBonsai = (x, y, z, scale = 1.0) => {
    const b = new THREE.Group();
    b.position.set(x, y, z);
    b.scale.setScalar(scale);
    b.add(makeMesh(new THREE.BoxGeometry(0.28, 0.09, 0.20), mats.ceramicIndigo, {
      position: [0, 0.045, 0],
      castShadow: false,
      outline: true,
      outlineScale: 1.04,
    }));
    b.add(makeMesh(new THREE.BoxGeometry(0.24, 0.02, 0.16), mats.moss, { position: [0, 0.092, 0], castShadow: false }));
    const trunk = createTaperedTube([
      [0, 0.09, 0], [-0.04, 0.18, 0.02], [0.05, 0.28, -0.02], [0.01, 0.36, 0.01],
    ], 0.026, 0.010, 8, 6);
    b.add(makeMesh(trunk, mats.barkPine, { castShadow: false }));
    const padGeoms = [];
    for (const [px, py, pz, rx, ry, rz] of [
      [-0.08, 0.24, 0.02, 0.11, 0.04, 0.08],
      [0.09, 0.30, -0.02, 0.12, 0.045, 0.09],
      [0.01, 0.38, 0.01, 0.13, 0.05, 0.10],
    ]) {
      pushTransformedGeom(padGeoms, new THREE.SphereGeometry(1, 9, 6), {
        position: [px, py, pz],
        scale: [rx, ry, rz],
      });
    }
    b.add(makeMergedMesh(padGeoms, miniPinePadMat, { castShadow: false }));
    rack.add(b);
  };

  // 辅助构建微缩枫盆景（18 片枫叶合批为单 Mesh，关闭 castShadow）
  const miniMapleLeafGeom = createMapleLeafGeometry(0.085);
  const addMiniMapleBonsai = (x, y, z, colorHex = PALETTE.mapleDeep, scale = 1.0) => {
    const b = new THREE.Group();
    b.position.set(x, y, z);
    b.scale.setScalar(scale);
    b.add(makeMesh(new THREE.CylinderGeometry(0.12, 0.09, 0.09, 10), mats.ceramicCream, {
      position: [0, 0.045, 0],
      castShadow: false,
      outline: true,
      outlineScale: 1.04,
    }));
    b.add(makeMesh(new THREE.CylinderGeometry(0.10, 0.10, 0.02, 10), mats.moss, { position: [0, 0.092, 0], castShadow: false }));
    const trunk = createTaperedTube([
      [0, 0.09, 0], [0.03, 0.19, 0.01], [-0.03, 0.31, -0.01], [0.02, 0.40, 0],
    ], 0.020, 0.008, 8, 6);
    b.add(makeMesh(trunk, mats.barkMaple, { castShadow: false }));
    const leafMat = createToonMaterial({ color: colorHex, side: THREE.DoubleSide, subsurface: 0.65, rimStrength: 0.44 });
    const leafGeoms = [];
    for (let k = 0; k < 18; k++) {
      const a = hash1D(k, Math.round(x * 100)) * Math.PI * 2;
      const r = 0.04 + hash1D(k, 13) * 0.12;
      const ly = 0.25 + hash1D(k, 29) * 0.18;
      pushTransformedGeom(leafGeoms, miniMapleLeafGeom.clone(), {
        position: [Math.cos(a) * r, ly, Math.sin(a) * r],
        rotation: [(hash1D(k, 41) - 0.5) * 0.8, a, (hash1D(k, 53) - 0.5) * 0.8],
      });
    }
    b.add(makeMergedMesh(leafGeoms, leafMat, { castShadow: false }));
    rack.add(b);
  };

  // 辅助构建苔球（Kokedama，蕨枝合批并关闭 castShadow）
  const addKokedama = (x, y, z) => {
    const k = new THREE.Group();
    k.position.set(x, y, z);
    k.add(makeMesh(new THREE.CylinderGeometry(0.10, 0.11, 0.018, 10), mats.stoneDark, { position: [0, 0.009, 0], castShadow: false }));
    k.add(makeMesh(new THREE.SphereGeometry(0.082, 10, 8), mats.moss, {
      position: [0, 0.088, 0],
      scale: [1.05, 0.92, 1.05],
      castShadow: false,
      outline: true,
      outlineScale: 1.04,
    }));
    const fernGeoms = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      pushTransformedGeom(fernGeoms, new THREE.ConeGeometry(0.024, 0.16, 4), {
        position: [Math.cos(a) * 0.03, 0.21, Math.sin(a) * 0.03],
        rotation: [Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35],
      });
    }
    k.add(makeMergedMesh(fernGeoms, mats.stemGreen, { castShadow: false }));
    rack.add(k);
  };

  // 上层：松 + 枫 + 松
  addMiniPineBonsai(-0.52, 0.86, -0.30, 1.02);
  addMiniMapleBonsai(0.02, 0.86, -0.30, PALETTE.mapleDeep, 1.05);
  addMiniPineBonsai(0.54, 0.86, -0.30, 0.92);
  // 中层：枫 + 苔球 + 苔球 + 枫
  addMiniMapleBonsai(-0.56, 0.58, 0.00, PALETTE.mapleOrange, 0.90);
  addKokedama(-0.14, 0.58, 0.00);
  addKokedama(0.20, 0.58, 0.00);
  addMiniMapleBonsai(0.56, 0.58, 0.00, PALETTE.mapleBright, 0.88);
  // 下层：苔球 + 小花盆
  addKokedama(-0.46, 0.30, 0.30);
  addMiniPineBonsai(0.04, 0.30, 0.30, 0.82);
  addKokedama(0.50, 0.30, 0.30);

  // 架脚边：陶花盆与园艺小铲
  rack.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 10), mats.terracotta, {
    position: [0.64, 0.08, 0.52],
    outline: true,
    outlineScale: 1.04,
  }));
  rack.add(makeMesh(new THREE.CylinderGeometry(0.095, 0.07, 0.14, 10), mats.terracotta, {
    position: [0.85, 0.08, 0.42],
    rotation: [0.2, 0.4, Math.PI * 0.46],
  }));
  // 园艺小铲
  const trowel = new THREE.Group();
  trowel.position.set(0.42, 0.025, 0.56);
  trowel.rotation.set(0, 0.65, 0);
  trowel.add(makeMesh(new THREE.CylinderGeometry(0.015, 0.018, 0.14, 6), mats.warmWood, { rotation: [0, 0, Math.PI * 0.5] }));
  trowel.add(makeMesh(new THREE.ConeGeometry(0.036, 0.13, 5), mats.silver, {
    position: [0.13, 0, 0],
    rotation: [0, 0, -Math.PI * 0.5],
    scale: [1, 1, 0.45],
  }));
  rack.add(trowel);

  // --- 2B. 大陶缸（GARDEN.bonsaiGroup.goldfishVat）：3 条游动金鱼 + 漂浮落叶 ---
  const vatPos = GARDEN.bonsaiGroup.goldfishVat;
  const vat = new THREE.Group();
  vat.position.set(vatPos.x, vatPos.y, vatPos.z);
  grp.add(vat);

  const vatProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.38, 0.14),
    new THREE.Vector2(0.43, 0.32),
    new THREE.Vector2(0.40, 0.48),
    new THREE.Vector2(0.44, 0.53),
    new THREE.Vector2(0.38, 0.53),
    new THREE.Vector2(0.36, 0.46),
  ];
  vat.add(makeMesh(new THREE.LatheGeometry(vatProfile, 18), mats.ceramicIndigo, {
    outline: true,
    outlineScale: 1.028,
  }));
  vat.add(makeMesh(new THREE.CircleGeometry(0.37, 18), mats.vatWater, {
    position: [0, 0.455, 0],
    rotation: [-Math.PI * 0.5, 0, 0],
    castShadow: false,
  }));

  // 3 条游动金鱼
  const fishBodyGeom = new THREE.SphereGeometry(0.032, 8, 6);
  fishBodyGeom.scale(1.65, 0.85, 0.72);
  const fishTailGeom = new THREE.ConeGeometry(0.028, 0.065, 4);
  fishTailGeom.rotateZ(-Math.PI * 0.5);
  fishTailGeom.translate(-0.045, 0, 0);

  for (let f = 0; f < 3; f++) {
    const fMat = f === 1 ? mats.goldfishGold : mats.goldfishRed;
    const fish = new THREE.Group();
    fish.add(makeMesh(fishBodyGeom, fMat, { castShadow: false }));
    const tail = makeMesh(fishTailGeom, fMat, { position: [-0.035, 0, 0], castShadow: false });
    fish.add(tail);
    vat.add(fish);
    anims.goldfish.push({
      group: fish,
      tail,
      radius: 0.13 + f * 0.065,
      speed: 0.58 - f * 0.12,
      phase: f * 2.15,
      yBase: 0.37 + f * 0.025,
      dir: f === 1 ? -1 : 1,
    });
  }

  // 缸面漂浮落叶
  const vatLeafG = createGinkgoLeafGeometry(0.075);
  const vatLeafM = createMapleLeafGeometry(0.085);
  for (let i = 0; i < 4; i++) {
    const isMaple = i % 2 === 0;
    const mat = createToonMaterial({
      color: isMaple ? PALETTE.mapleOrange : PALETTE.ginkgoGold,
      side: THREE.DoubleSide,
      subsurface: 0.5,
    });
    const leaf = makeMesh(isMaple ? vatLeafM : vatLeafG, mat, { castShadow: false });
    vat.add(leaf);
    anims.vatLeaves.push({
      mesh: leaf,
      angle: i * 1.62,
      radius: 0.12 + (i % 3) * 0.075,
      speed: 0.10 + i * 0.025,
    });
  }

  // --- 2C. 菊花台（GARDEN.bonsaiGroup.chrysanthemumStand）：黄、白、紫按色排开硕大盆栽菊花 ---
  const standPos = GARDEN.bonsaiGroup.chrysanthemumStand;
  const stand = new THREE.Group();
  stand.position.set(standPos.x, standPos.y, standPos.z);
  stand.rotation.y = -0.15;
  grp.add(stand);

  const standW = 1.86;
  // 低木台（两级低阶）
  stand.add(makeMesh(new THREE.BoxGeometry(standW, 0.05, 0.42), mats.warmWood, { position: [0, 0.18, 0.22] }));
  stand.add(makeMesh(new THREE.BoxGeometry(standW, 0.05, 0.42), mats.warmWood, { position: [0, 0.36, -0.22] }));
  for (const sx of [-0.78, 0, 0.78]) {
    stand.add(makeMesh(new THREE.BoxGeometry(0.07, 0.18, 0.38), mats.darkWood, { position: [sx, 0.09, 0.22] }));
    stand.add(makeMesh(new THREE.BoxGeometry(0.07, 0.36, 0.38), mats.darkWood, { position: [sx, 0.18, -0.22] }));
  }

  // 硕大重瓣菊花头几何体合批辅助（9 盆菊花全量按材质合批，削减 250+ Draw Calls）
  const pushChrysFlowerHead = (arr, cx, cy, cz, radius) => {
    pushTransformedGeom(arr, new THREE.DodecahedronGeometry(radius, 1), {
      position: [cx, cy, cz],
      scale: [1.0, 0.78, 1.0],
    });
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      pushTransformedGeom(arr, new THREE.SphereGeometry(radius * 0.38, 6, 5), {
        position: [cx + Math.cos(a) * radius * 0.72, cy - radius * 0.12, cz + Math.sin(a) * radius * 0.72],
        scale: [1.2, 0.55, 0.75],
        rotation: [0, -a, 0],
      });
    }
  };

  // 黄、白、紫三色分区，每色 3 盆（前排 1 + 后排 2，共 9 盆）
  const colorZones = [
    { xBase: -0.58, mat: mats.chrysYellow, geoms: [] },
    { xBase: 0.00, mat: mats.chrysWhite, geoms: [] },
    { xBase: 0.58, mat: mats.chrysPurple, geoms: [] },
  ];
  const potSlots = [
    { dx: -0.14, y: 0.385, z: -0.22, h: 0.44, r: 0.105 },
    { dx: 0.14, y: 0.385, z: -0.22, h: 0.40, r: 0.098 },
    { dx: 0.00, y: 0.205, z: 0.22, h: 0.36, r: 0.108 },
  ];
  const chrysPotGeoms = [];
  const chrysSoilGeoms = [];
  const chrysStemGeoms = [];
  const chrysStakeGeoms = [];
  const chrysLeafGeoms = [];

  for (let c = 0; c < colorZones.length; c++) {
    const zone = colorZones[c];
    for (let s = 0; s < potSlots.length; s++) {
      const slot = potSlots[s];
      const px = zone.xBase + slot.dx;
      const py = slot.y;
      const pz = slot.z;

      pushTransformedGeom(chrysPotGeoms, new THREE.CylinderGeometry(0.11, 0.085, 0.16, 10), {
        position: [px, py + 0.08, pz],
      });
      pushTransformedGeom(chrysSoilGeoms, new THREE.CylinderGeometry(0.098, 0.098, 0.02, 10), {
        position: [px, py + 0.155, pz],
      });
      pushTransformedGeom(chrysStemGeoms, new THREE.CylinderGeometry(0.012, 0.015, slot.h, 6), {
        position: [px, py + 0.16 + slot.h * 0.5, pz],
      });
      pushTransformedGeom(chrysStakeGeoms, new THREE.CylinderGeometry(0.007, 0.007, slot.h + 0.05, 5), {
        position: [px - 0.022, py + 0.16 + slot.h * 0.5, pz - 0.015],
      });
      for (let lf = 0; lf < 4; lf++) {
        const la = (lf / 4) * Math.PI * 2 + c * 0.6;
        pushTransformedGeom(chrysLeafGeoms, new THREE.SphereGeometry(0.065, 6, 5), {
          position: [px + Math.cos(la) * 0.065, py + 0.24 + (lf % 2) * 0.07, pz + Math.sin(la) * 0.065],
          scale: [1.3, 0.45, 0.85],
          rotation: [0, -la, 0],
        });
      }
      // 顶层硕大主花朵 + 1 朵侧花
      pushChrysFlowerHead(zone.geoms, px, py + 0.16 + slot.h + 0.02, pz, slot.r);
      pushChrysFlowerHead(
        zone.geoms,
        px + 0.075 * (s % 2 === 0 ? 1 : -1),
        py + 0.16 + slot.h * 0.72,
        pz + 0.055,
        slot.r * 0.68
      );
    }
  }
  stand.add(makeMergedMesh(chrysPotGeoms, mats.terracotta, { castShadow: false }));
  stand.add(makeMergedMesh(chrysSoilGeoms, mats.soilDark, { castShadow: false }));
  stand.add(makeMergedMesh(chrysStemGeoms, mats.stemGreen, { castShadow: false }));
  stand.add(makeMergedMesh(chrysStakeGeoms, mats.bambooDry, { castShadow: false }));
  stand.add(makeMergedMesh(chrysLeafGeoms, mats.camelliaLeaf, { castShadow: false }));
  for (const zone of colorZones) {
    stand.add(makeMergedMesh(zone.geoms, zone.mat, { castShadow: false }));
  }
}

/** 3. 红毡长凳、朱红大伞与煨红薯落叶堆（GARDEN.benchGroup） */
function buildBenchGroup(parent, mats, anims) {
  const grp = new THREE.Group();
  grp.name = 'courtyard_bench_group';
  parent.add(grp);

  // --- 3A. 红毡长凳 + 三色团子盘 + 2 只冒热气茶杯 ---
  const bPos = GARDEN.benchGroup.bench;
  const bench = new THREE.Group();
  bench.position.set(bPos.x, bPos.y, bPos.z);
  bench.rotation.y = 0.08;
  grp.add(bench);

  const bw = 1.66;
  const bd = 0.62;
  const bh = 0.43;
  // 木腿与横撑
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      bench.add(makeMesh(new THREE.BoxGeometry(0.065, bh - 0.03, 0.065), mats.darkWood, {
        position: [sx * (bw * 0.42), (bh - 0.03) * 0.5, sz * (bd * 0.38)],
      }));
    }
    bench.add(makeMesh(new THREE.BoxGeometry(0.05, 0.05, bd * 0.78), mats.darkWood, {
      position: [sx * (bw * 0.42), 0.14, 0],
    }));
  }
  bench.add(makeMesh(new THREE.BoxGeometry(bw * 0.86, 0.05, 0.05), mats.darkWood, { position: [0, 0.14, 0] }));
  bench.add(makeMesh(new THREE.BoxGeometry(bw, 0.05, bd), mats.warmWood, { position: [0, bh - 0.025, 0] }));

  // 正红毡布（覆盖凳面并垂落前后沿）
  bench.add(makeMesh(new THREE.BoxGeometry(bw + 0.04, 0.024, bd + 0.04), mats.crimsonCloth, {
    position: [0, bh + 0.012, 0],
    outline: true,
    outlineScale: 1.015,
  }));
  for (const sz of [-1, 1]) {
    bench.add(makeMesh(new THREE.BoxGeometry(bw + 0.04, 0.18, 0.022), mats.crimsonCloth, {
      position: [0, bh - 0.08, sz * (bd * 0.5 + 0.015)],
    }));
  }

  // 漆器托盘 + 三色团子盘 + 2 只冒热气茶杯
  const tray = new THREE.Group();
  tray.position.set(0.24, bh + 0.032, 0.04);
  tray.rotation.y = -0.18;
  bench.add(tray);
  tray.add(makeMesh(new THREE.BoxGeometry(0.46, 0.022, 0.30), mats.lacquerRed, { position: [0, 0.011, 0] }));

  // 三色团子盘
  tray.add(makeMesh(new THREE.CylinderGeometry(0.10, 0.07, 0.02, 12), mats.whiteCeramic, { position: [-0.10, 0.03, 0.02] }));
  const dangoMats = [mats.dangoPink, mats.dangoWhite, mats.dangoGreen];
  for (let sk = 0; sk < 2; sk++) {
    const skewer = new THREE.Group();
    skewer.position.set(-0.10 + sk * 0.02, 0.058 + sk * 0.014, -0.01 + sk * 0.055);
    skewer.rotation.y = 0.25 - sk * 0.35;
    skewer.add(makeMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 5), mats.bambooDry, {
      rotation: [0, 0, Math.PI * 0.5],
    }));
    for (let d = 0; d < 3; d++) {
      skewer.add(makeMesh(new THREE.SphereGeometry(0.022, 8, 6), dangoMats[d], {
        position: [-0.044 + d * 0.044, 0, 0],
      }));
    }
    tray.add(skewer);
  }

  // 2 只冒热气茶杯
  const steamRibbonGeom = new THREE.PlaneGeometry(0.11, 0.36, 2, 10);
  steamRibbonGeom.translate(0, 0.18, 0);
  const teaSteamMat = createSteamMaterial(0xfaf6ee, 0.48);
  anims.teaSteamMats.push(teaSteamMat);

  for (const [cx, cz, mat] of [[0.11, -0.055, mats.ceramicCream], [0.14, 0.065, mats.ceramicIndigo]]) {
    tray.add(makeMesh(new THREE.CylinderGeometry(0.034, 0.026, 0.068, 10), mat, { position: [cx, 0.056, cz] }));
    tray.add(makeMesh(new THREE.CircleGeometry(0.030, 10), mats.teaAmber, {
      position: [cx, 0.088, cz],
      rotation: [-Math.PI * 0.5, 0, 0],
      castShadow: false,
    }));
    const s1 = new THREE.Mesh(steamRibbonGeom, teaSteamMat);
    s1.position.set(cx, 0.095, cz);
    tray.add(s1);
    const s2 = new THREE.Mesh(steamRibbonGeom, teaSteamMat);
    s2.position.set(cx, 0.095, cz);
    s2.rotation.y = Math.PI * 0.5;
    tray.add(s2);
  }

  // --- 3B. 高柄朱红大伞（野点伞，GARDEN.benchGroup.umbrella） ---
  const uPos = GARDEN.benchGroup.umbrella;
  const umbrella = new THREE.Group();
  umbrella.position.set(uPos.x, uPos.y, uPos.z);
  umbrella.rotation.set(0.06, 0, -0.07); // 微倾遮护长凳
  grp.add(umbrella);

  // 石铁底座与竹伞杆
  umbrella.add(makeMesh(new THREE.CylinderGeometry(0.20, 0.24, 0.16, 10), mats.stoneDark, { position: [0, 0.08, 0] }));
  umbrella.add(makeMesh(new THREE.CylinderGeometry(0.032, 0.038, 2.55, 8), mats.darkWood, { position: [0, 1.35, 0] }));

  // 伞面（24 棱浅锥 + 白色装饰环带 + 伞骨 + 顶帽）
  const canopyY = 2.48;
  const canopyR = 1.30;
  umbrella.add(makeMesh(new THREE.ConeGeometry(canopyR, 0.38, 24, 1, true), mats.crimsonCloth, {
    position: [0, canopyY, 0],
    outline: true,
    outlineScale: 1.018,
  }));
  // 伞缘淡金/白色蛇目装饰圈
  umbrella.add(makeMesh(new THREE.TorusGeometry(canopyR * 0.78, 0.018, 6, 24), mats.ceramicCream, {
    position: [0, canopyY - 0.10, 0],
    rotation: [Math.PI * 0.5, 0, 0],
    castShadow: false,
  }));
  // 伞顶黑木帽
  umbrella.add(makeMesh(new THREE.CylinderGeometry(0.06, 0.11, 0.08, 12), mats.darkWood, { position: [0, canopyY + 0.20, 0] }));
  // 伞下木辘轳与 12 根竹伞骨
  umbrella.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 10), mats.warmWood, { position: [0, canopyY - 0.34, 0] }));
  const ribGeoms = [];
  for (let r = 0; r < 12; r++) {
    const a = (r / 12) * Math.PI * 2;
    ribGeoms.push(createTaperedTube([
      [0, canopyY - 0.34, 0],
      [Math.cos(a) * canopyR * 0.62, canopyY - 0.11, Math.sin(a) * canopyR * 0.62],
    ], 0.010, 0.008, 3, 4));
  }
  umbrella.add(makeMergedMesh(ribGeoms, mats.bambooDry, { castShadow: false }));

  // --- 3C. 煨红薯落叶堆 + 青烟 + 竹扫帚（GARDEN.benchGroup.leafPile） ---
  const lpPos = GARDEN.benchGroup.leafPile;
  const leafPile = new THREE.Group();
  leafPile.position.set(lpPos.x, lpPos.y, lpPos.z);
  grp.add(leafPile);

  // 落叶堆芯体（柔和暖褐金底丘）
  const pileCoreMat = createToonMaterial({ color: 0xb06a24, rimStrength: 0.25 });
  leafPile.add(makeMesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), pileCoreMat, {
    scale: [1.12, 0.78, 1.05],
  }));

  // 表面覆满实例化银杏与枫叶
  const pileLeafCount = 130;
  const pileGinkgo = new THREE.InstancedMesh(createGinkgoLeafGeometry(0.16), mats.ginkgoLeaf, pileLeafCount);
  pileGinkgo.castShadow = false;
  const pileMaple = new THREE.InstancedMesh(createMapleLeafGeometry(0.16), mats.mapleLeaf, 75);
  pileMaple.castShadow = false;
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const rand = createPRNG(8601);

  for (let i = 0; i < pileLeafCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = rand() * Math.PI * 0.46;
    const r = 0.64 * (0.94 + rand() * 0.14);
    const x = Math.sin(phi) * Math.cos(theta) * r * 1.12;
    const y = Math.cos(phi) * r * 0.78 + 0.02;
    const z = Math.sin(phi) * Math.sin(theta) * r * 1.05;
    // 前下方留一小口露出炭火与烤红薯
    const lz = (z > 0.36 && y < 0.26 && Math.abs(x) < 0.26) ? -Math.abs(z) : z;
    dummy.position.set(x, y, lz);
    dummy.rotation.set((rand() - 0.5) * 1.2, rand() * Math.PI * 2, (rand() - 0.5) * 1.2);
    const sc = 0.8 + rand() * 0.55;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    pileGinkgo.setMatrixAt(i, dummy.matrix);
    tmpCol.setHex(rand() > 0.35 ? PALETTE.ginkgoGold : PALETTE.ginkgoBright);
    pileGinkgo.setColorAt(i, tmpCol);
  }
  pileGinkgo.instanceMatrix.needsUpdate = true;
  if (pileGinkgo.instanceColor) pileGinkgo.instanceColor.needsUpdate = true;
  leafPile.add(pileGinkgo);

  for (let i = 0; i < 75; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = rand() * Math.PI * 0.48;
    const r = 0.65 * (0.95 + rand() * 0.14);
    const x = Math.sin(phi) * Math.cos(theta) * r * 1.12;
    const y = Math.cos(phi) * r * 0.78 + 0.03;
    const z = Math.sin(phi) * Math.sin(theta) * r * 1.05;
    const lz = (z > 0.36 && y < 0.26 && Math.abs(x) < 0.26) ? -Math.abs(z) : z;
    dummy.position.set(x, y, lz);
    dummy.rotation.set((rand() - 0.5) * 1.2, rand() * Math.PI * 2, (rand() - 0.5) * 1.2);
    dummy.scale.setScalar(0.8 + rand() * 0.5);
    dummy.updateMatrix();
    pileMaple.setMatrixAt(i, dummy.matrix);
    tmpCol.setHex(rand() > 0.5 ? PALETTE.mapleOrange : PALETTE.mapleDeep);
    pileMaple.setColorAt(i, tmpCol);
  }
  pileMaple.instanceMatrix.needsUpdate = true;
  if (pileMaple.instanceColor) pileMaple.instanceColor.needsUpdate = true;
  leafPile.add(pileMaple);

  // 堆底微红炭火与烤红薯
  const emberGeoms = [];
  for (let e = 0; e < 7; e++) {
    const ex = (e - 3) * 0.065;
    const ez = 0.44 + (e % 2) * 0.08;
    pushTransformedGeom(emberGeoms, new THREE.DodecahedronGeometry(0.045, 0), {
      position: [ex, 0.04 + (e % 3) * 0.015, ez],
    });
  }
  leafPile.add(makeMergedMesh(emberGeoms, mats.emberGlow, { castShadow: false }));
  anims.emberMat = mats.emberGlow;

  // 3 根煨烤红薯（其中一根掰开露出金黄薯肉）
  for (const [px, py, pz, ry, split] of [
    [-0.12, 0.08, 0.52, 0.35, false],
    [0.08, 0.075, 0.56, -0.42, true],
    [0.20, 0.09, 0.46, 0.80, false],
  ]) {
    const sp = new THREE.Group();
    sp.position.set(px, py, pz);
    sp.rotation.y = ry;
    sp.add(makeMesh(new THREE.SphereGeometry(0.048, 8, 6), mats.sweetPotatoSkin, {
      scale: [2.1, 0.85, 0.9],
    }));
    if (split) {
      sp.add(makeMesh(new THREE.SphereGeometry(0.040, 8, 6), mats.sweetPotatoFlesh, {
        position: [0.055, 0.01, 0],
        scale: [0.95, 0.82, 0.85],
      }));
    }
    leafPile.add(sp);
  }

  // 顶部升起的一缕随阵风吹斜的青烟（严格使用 createSteamMaterial(0xc8d2dc, 0.45)）
  const smokeMat = createSteamMaterial(0xc8d2dc, 0.45);
  const smokeGeom = new THREE.PlaneGeometry(0.42, 1.95, 4, 16);
  smokeGeom.translate(0, 0.975, 0);
  const smoke1 = new THREE.Mesh(smokeGeom, smokeMat);
  smoke1.position.set(0, 0.46, 0.08);
  leafPile.add(smoke1);
  const smoke2 = new THREE.Mesh(smokeGeom, smokeMat);
  smoke2.position.set(0, 0.46, 0.08);
  smoke2.rotation.y = Math.PI * 0.5;
  leafPile.add(smoke2);
  anims.leafSmokeMat = smokeMat;
  anims.leafSmokePos = { x: lpPos.x, z: lpPos.z };

  // 旁靠竹扫帚
  const broom = new THREE.Group();
  broom.position.set(0.68, 0, -0.35);
  broom.rotation.set(-0.24, 0.35, 0.16);
  leafPile.add(broom);
  broom.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.020, 1.55, 6), mats.bambooDry, { position: [0, 0.92, 0] }));
  broom.add(makeMesh(new THREE.ConeGeometry(0.20, 0.48, 8), mats.darkWood, {
    position: [0, 0.24, 0],
    scale: [1.15, 1, 0.32],
  }));
  broom.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.075, 0.08, 8), mats.blackRope, { position: [0, 0.44, 0] }));
}

/** 辅助创建 4 弯折风车叶单几何体（供 20 支风车共享 1 个 InstancedMesh） */
function createPinwheelWheelGeometry(radius = 0.112) {
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.lineTo(radius * 0.95, radius * 0.18);
  bladeShape.quadraticCurveTo(radius * 0.85, radius * 0.85, radius * 0.16, radius * 0.62);
  bladeShape.closePath();
  const baseBlade = new THREE.ShapeGeometry(bladeShape, 3);
  const geoms = [];
  for (let b = 0; b < 4; b++) {
    const g = baseBlade.clone();
    g.rotateY(0.26); // 折叶迎风角
    g.rotateZ((b / 4) * Math.PI * 2);
    geoms.push(g);
  }
  baseBlade.dispose();
  const merged = mergeGeometriesSafe(geoms);
  geoms.forEach((g) => g.dispose());
  return merged;
}

/** 4. 风车架与小石像（GARDEN.pinwheelGroup）：20 支实例化风车 + 5 尊小石像 + 地藏旁折叠凳水彩写生页 */
function buildPinwheelGroup(parent, mats, anims) {
  const grp = new THREE.Group();
  grp.name = 'courtyard_pinwheel_group';
  parent.add(grp);

  // --- 4A. 三层风车木架（静态木架合批 + 20 支风车叶片单 InstancedMesh） ---
  const rPos = GARDEN.pinwheelGroup.rack;
  const rack = new THREE.Group();
  rack.position.set(rPos.x, rPos.y, rPos.z);
  rack.rotation.y = -0.42;
  grp.add(rack);

  const rackW = 1.72;
  const rackH = 1.54;
  const rackDarkGeoms = [];
  const rackWarmGeoms = [];
  // 两侧立柱与脚撑合批
  for (const sx of [-1, 1]) {
    pushTransformedGeom(rackDarkGeoms, new THREE.BoxGeometry(0.07, rackH, 0.07), {
      position: [sx * (rackW * 0.48), rackH * 0.5, 0],
    });
    pushTransformedGeom(rackDarkGeoms, new THREE.BoxGeometry(0.07, 0.07, 0.56), {
      position: [sx * (rackW * 0.48), 0.035, 0],
    });
  }
  // 小木挡雨顶盖合批
  for (const sz of [-1, 1]) {
    pushTransformedGeom(rackDarkGeoms, new THREE.BoxGeometry(rackW + 0.24, 0.04, 0.24), {
      position: [0, rackH + 0.05, sz * 0.09],
      rotation: [sz * 0.34, 0, 0],
    });
  }

  const rowYs = [0.58, 0.94, 1.30];
  const cols = 6;
  for (let row = 0; row < 3; row++) {
    pushTransformedGeom(rackWarmGeoms, new THREE.BoxGeometry(rackW, 0.065, 0.075), {
      position: [0, rowYs[row], 0],
    });
  }
  rack.add(makeMergedMesh(rackDarkGeoms, mats.darkWood, { outline: true, outlineScale: 1.02 }));
  rack.add(makeMergedMesh(rackWarmGeoms, mats.warmWood, { castShadow: false }));

  // 20 支风车（18 支架上 + 2 支地藏旁）：叶片统一 1 个 InstancedMesh，竹柄/铜钉合批为静态 Mesh
  const pwColorHex = [0xe03228, 0xf27824, 0xf7cc2e, 0xfaf4e6];
  const TOTAL_PW = 20;
  const pwWheelGeom = createPinwheelWheelGeometry(0.112);
  const pwWheelInst = new THREE.InstancedMesh(pwWheelGeom, mats.pinwheelBlade, TOTAL_PW);
  pwWheelInst.castShadow = false;
  pwWheelInst.receiveShadow = true;
  pwWheelInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  grp.add(pwWheelInst);

  const stickGeoms = [];
  const pinGeoms = [];
  const colTmp = new THREE.Color();
  const worldPos = new THREE.Vector3();
  const rackQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.42, 0));
  const rackMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(rPos.x, rPos.y, rPos.z),
    rackQuat,
    new THREE.Vector3(1, 1, 1)
  );
  const stickTiltMat = new THREE.Matrix4();

  for (let row = 0; row < 3; row++) {
    const ry = rowYs[row];
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const lx = -rackW * 0.40 + (col / (cols - 1)) * (rackW * 0.80);

      // 竹柄微向前倾并变换到 grp 局部（世界）坐标合批
      stickTiltMat.compose(
        new THREE.Vector3(lx, ry + 0.03, 0.03),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      const sg = new THREE.CylinderGeometry(0.008, 0.009, 0.22, 5);
      sg.translate(0, 0.11, 0);
      sg.applyMatrix4(stickTiltMat);
      sg.applyMatrix4(rackMatrix);
      stickGeoms.push(sg);

      // 风车轮盘中心在世界坐标中的位置
      worldPos.set(0, 0.20, 0.02).applyMatrix4(stickTiltMat).applyMatrix4(rackMatrix);
      const pg = new THREE.SphereGeometry(0.016, 6, 5);
      pg.translate(0, 0.20, 0.032);
      pg.applyMatrix4(stickTiltMat);
      pg.applyMatrix4(rackMatrix);
      pinGeoms.push(pg);

      colTmp.setHex(pwColorHex[(col + row * 2) % pwColorHex.length]);
      pwWheelInst.setColorAt(idx, colTmp);

      anims.pinwheels.push({
        idx,
        wx: worldPos.x,
        wy: worldPos.y,
        wz: worldPos.z,
        rotX: 0.22,
        rotY: -0.42,
        scale: 1.0,
        phase: hash1D(idx, 401) * Math.PI * 2,
        idleSpeed: 0.7 + hash1D(idx, 409) * 0.9,
        pauseFreq: 0.28 + hash1D(idx, 419) * 0.22,
      });
    }
  }

  // --- 4B. 路边一排 5 尊戴红围兜与针织毛线帽的小石像（细小装饰关闭 castShadow 并合批） ---
  const jStart = GARDEN.pinwheelGroup.jizoStart;
  const jizoBaseGeoms = [];
  const jizoBibGeoms = [];
  const jizoPomGeoms = [];
  const jizoOrangeGeoms = [];
  const jizoCalyxGeoms = [];
  const jizoBrassGeoms = [];
  const jizoSilverGeoms = [];
  const jMat = new THREE.Matrix4();

  for (let i = 0; i < 5; i++) {
    const jx = jStart.x + i * 0.16;
    const jz = jStart.z + i * 0.42;
    const rotY = -0.35 + (hash1D(i, 701) - 0.5) * 0.16;
    const scale = 0.92 + (i % 3) * 0.06;
    const jizo = new THREE.Group();
    jizo.position.set(jx, jStart.y, jz);
    jizo.rotation.y = rotY;
    jizo.scale.setScalar(scale);
    grp.add(jizo);

    jMat.compose(
      new THREE.Vector3(jx, jStart.y, jz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(scale, scale, scale)
    );

    // 苔石座合批
    const bg = new THREE.CylinderGeometry(0.15, 0.17, 0.08, 8);
    bg.translate(0, 0.04, 0);
    bg.applyMatrix4(jMat);
    jizoBaseGeoms.push(bg);

    // 圆润坐姿石身与石佛头（保留主体描边）
    jizo.add(makeMesh(new THREE.CylinderGeometry(0.095, 0.135, 0.24, 10), mats.stone, {
      position: [0, 0.20, 0],
      outline: true,
      outlineScale: 1.04,
    }));
    jizo.add(makeMesh(new THREE.SphereGeometry(0.045, 7, 6), mats.stone, { position: [0, 0.22, 0.10], castShadow: false }));
    jizo.add(makeMesh(new THREE.SphereGeometry(0.085, 10, 8), mats.stone, {
      position: [0, 0.37, 0],
      outline: true,
      outlineScale: 1.045,
    }));

    // 鲜红围兜合批（castShadow: false）
    const bibG = new THREE.ConeGeometry(0.118, 0.16, 10, 1, true, -Math.PI * 0.45, Math.PI * 0.9);
    bibG.translate(0, 0.23, 0.02);
    bibG.applyMatrix4(jMat);
    jizoBibGeoms.push(bibG);

    // 针织毛线帽（翻边 + 帽顶合批为单 Mesh，castShadow: false）
    const hatMat = mats.yarnColors[i % mats.yarnColors.length];
    const hatGeoms = [];
    pushTransformedGeom(hatGeoms, new THREE.SphereGeometry(0.090, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), {
      position: [0, 0.385, -0.005],
      rotation: [-0.14, 0, 0],
    });
    pushTransformedGeom(hatGeoms, new THREE.TorusGeometry(0.084, 0.018, 6, 12), {
      position: [0, 0.39, -0.005],
      rotation: [Math.PI * 0.5 - 0.14, 0, 0],
    });
    jizo.add(makeMergedMesh(hatGeoms, hatMat, { castShadow: false }));

    // 毛球合批
    const pomG = new THREE.SphereGeometry(0.026, 7, 6);
    pomG.translate(0, 0.49, -0.025);
    pomG.applyMatrix4(jMat);
    jizoPomGeoms.push(pomG);

    // 脚边供品：硬币与橘子合批（castShadow: false）
    if (i % 2 === 0) {
      const c1 = new THREE.CylinderGeometry(0.018, 0.018, 0.006, 8);
      c1.translate(-0.06, 0.084, 0.14);
      c1.applyMatrix4(jMat);
      jizoBrassGeoms.push(c1);
      const c2 = new THREE.CylinderGeometry(0.016, 0.016, 0.006, 8);
      c2.translate(-0.03, 0.084, 0.155);
      c2.applyMatrix4(jMat);
      jizoSilverGeoms.push(c2);
    }
    if (i === 1 || i === 3 || i === 4) {
      const og = new THREE.SphereGeometry(0.036, 8, 6);
      og.scale(1.08, 0.86, 1.08);
      og.translate(0.06, 0.11, 0.135);
      og.applyMatrix4(jMat);
      jizoOrangeGeoms.push(og);
      const cg = new THREE.CylinderGeometry(0.008, 0.010, 0.008, 5);
      cg.translate(0.06, 0.142, 0.135);
      cg.applyMatrix4(jMat);
      jizoCalyxGeoms.push(cg);
    }
  }
  grp.add(makeMergedMesh(jizoBaseGeoms, mats.stoneDark, { castShadow: false }));
  grp.add(makeMergedMesh(jizoBibGeoms, mats.crimsonCloth, { castShadow: false }));
  grp.add(makeMergedMesh(jizoPomGeoms, mats.ceramicCream, { castShadow: false }));
  grp.add(makeMergedMesh(jizoOrangeGeoms, mats.orangeFruit, { castShadow: false }));
  grp.add(makeMergedMesh(jizoCalyxGeoms, mats.calyxGreen, { castShadow: false }));
  grp.add(makeMergedMesh(jizoBrassGeoms, mats.brass, { castShadow: false }));
  grp.add(makeMergedMesh(jizoSilverGeoms, mats.silver, { castShadow: false }));

  // 小石像脚边插 2 支迷你小风车（并入同一 InstancedMesh 与竹柄/铜钉合批）
  const miniSpecs = [
    [jStart.x - 0.18, jStart.z + 0.25, 0],
    [jStart.x + 0.52, jStart.z + 1.45, 2],
  ];
  for (let m = 0; m < miniSpecs.length; m++) {
    const [mx, mz, matIdx] = miniSpecs[m];
    const idx = 18 + m;
    const miniMat = new THREE.Matrix4().compose(
      new THREE.Vector3(mx, 0, mz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.35, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    const sg = new THREE.CylinderGeometry(0.006, 0.007, 0.42, 5);
    sg.translate(0, 0.21, 0);
    sg.applyMatrix4(miniMat);
    stickGeoms.push(sg);

    worldPos.set(0, 0.40, 0.018).applyMatrix4(miniMat);
    const pg = new THREE.SphereGeometry(0.011, 6, 5);
    pg.translate(0, 0.40, 0.026);
    pg.applyMatrix4(miniMat);
    pinGeoms.push(pg);

    colTmp.setHex(pwColorHex[matIdx]);
    pwWheelInst.setColorAt(idx, colTmp);

    anims.pinwheels.push({
      idx,
      wx: worldPos.x,
      wy: worldPos.y,
      wz: worldPos.z,
      rotX: 0,
      rotY: -0.35,
      scale: 0.072 / 0.112,
      phase: matIdx * 1.3,
      idleSpeed: 1.05,
      pauseFreq: 0.35,
    });
  }
  if (pwWheelInst.instanceColor) pwWheelInst.instanceColor.needsUpdate = true;
  grp.add(makeMergedMesh(stickGeoms, mats.bambooDry, { castShadow: false }));
  grp.add(makeMergedMesh(pinGeoms, mats.brass, { castShadow: false }));
  anims.pinwheelInst = pwWheelInst;

  // --- 4C. 地藏旁折叠凳写生本水彩页（清晰甜品水池与小桥水彩速写画页） ---
  const stoolPageGrp = new THREE.Group();
  stoolPageGrp.position.set(POOL.stool.x, POOL.stool.y, POOL.stool.z);
  stoolPageGrp.rotation.y = -0.62;
  const pageMat = createToonMaterial({
    map: createPoolsideWatercolorPageTexture(),
    rimStrength: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const pageHolder = new THREE.Group();
  pageHolder.position.set(-0.02, 0.491, 0.0);
  pageHolder.rotation.y = 0.16;
  pageHolder.add(makeMesh(new THREE.PlaneGeometry(0.356, 0.220), pageMat, {
    rotation: [-Math.PI * 0.5, 0, 0],
    castShadow: false,
    receiveShadow: true,
  }));
  stoolPageGrp.add(pageHolder);
  grp.add(stoolPageGrp);
}

// ============================================================================
// 二、全场景植物群落（全面 InstancedMesh 化）
// ============================================================================

/** 1. 御神木银杏古树（GARDEN.ginkgo）+ 盘根 + 注连绳纸垂 + 石头小祠 + 银杏叶毯 */
function buildSacredGinkgo(parent, mats, anims) {
  const gPos = GARDEN.ginkgo;
  const ginkgo = new THREE.Group();
  ginkgo.name = 'sacred_ginkgo_tree';
  ginkgo.position.set(gPos.x, gPos.y, gPos.z);
  parent.add(ginkgo);

  // --- 粗壮分叉古树干 ---
  const mainTrunk = createTaperedTube([
    [0, -0.15, 0],
    [0.08, 1.25, -0.05],
    [-0.06, 2.65, 0.06],
    [0.04, 4.10, -0.04],
    [0.0, 5.40, 0.0],
  ], 0.72, 0.38, 16, 10, 0.35);
  ginkgo.add(makeMesh(mainTrunk, mats.barkGinkgo, { outline: true, outlineScale: 1.02 }));

  // 主要大枝杈（局部 y 最高约 7.8 -> 世界 y 约 10.6，配合叶簇达 11.60 全场最高）
  const branchDefs = [
    [[0.02, 3.6, 0.0], [-1.25, 5.1, 0.95], [-2.55, 6.2, 1.65]],
    [[0.02, 3.8, -0.05], [1.45, 5.2, 1.05], [2.65, 6.3, 1.45]],
    [[0.0, 4.0, -0.05], [-1.35, 5.6, -1.25], [-2.40, 6.7, -2.05]],
    [[0.02, 4.1, -0.05], [1.40, 5.7, -1.20], [2.55, 6.8, -1.85]],
    [[0.0, 4.8, 0.0], [-0.45, 6.3, 0.35], [-0.75, 7.6, 0.55]],
    [[0.0, 4.9, 0.0], [0.55, 6.4, -0.30], [0.85, 7.75, -0.45]],
    [[0.0, 3.3, 0.05], [0.15, 4.4, 1.55], [0.25, 5.2, 2.55]],
  ];
  for (const pts of branchDefs) {
    const bGeom = createTaperedTube(pts, 0.28, 0.085, 12, 7);
    ginkgo.add(makeMesh(bGeom, mats.barkGinkgo));
  }

  // --- 高台表面隆起盘根（垂落石垣盘根已由 terrainBase.js 贴壁构建，此处仅保留高台表面盘根） ---
  const rootDefs = [
    // 高台表面隆起盘根
    [[0.46, 0.38, -0.10], [1.15, 0.08, -0.25], [1.85, -0.02, -0.35]],
    [[0.22, 0.36, -0.46], [0.55, 0.08, -1.15], [0.85, -0.02, -1.75]],
    [[-0.25, 0.36, -0.48], [-0.55, 0.08, -1.25], [-0.82, -0.02, -1.90]],
  ];
  for (const rPts of rootDefs) {
    const rGeom = createTaperedTube(rPts, 0.22, 0.065, 12, 7);
    ginkgo.add(makeMesh(rGeom, mats.barkGinkgo));
  }

  // --- 树干粗大注连绳与白色纸垂 ---
  const ropeY = 1.55;
  const ropePts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = 0.66 + Math.sin(a * 3) * 0.015;
    ropePts.push([Math.cos(a) * rad, ropeY + Math.cos(a - Math.PI * 0.5) * 0.06, Math.sin(a) * rad]);
  }
  const shimeGeom = createTaperedTube(ropePts, 0.095, 0.095, 28, 8, 2.5);
  ginkgo.add(makeMesh(shimeGeom, mats.shimenawa, { outline: true, outlineScale: 1.03 }));
  // 前方粗结
  ginkgo.add(makeMesh(new THREE.SphereGeometry(0.13, 8, 6), mats.shimenawa, {
    position: [0, ropeY + 0.03, 0.68],
    scale: [1.35, 0.9, 0.85],
  }));

  // 4 条折纸白色纸垂（在 update 中随风轻摆）
  const buildShideGeom = () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.04, 0);
    sh.lineTo(0.04, 0);
    sh.lineTo(0.04, -0.10);
    sh.lineTo(0.09, -0.10);
    sh.lineTo(0.09, -0.22);
    sh.lineTo(0.01, -0.22);
    sh.lineTo(0.01, -0.34);
    sh.lineTo(-0.06, -0.34);
    sh.lineTo(-0.06, -0.20);
    sh.lineTo(-0.01, -0.20);
    sh.lineTo(-0.01, -0.10);
    sh.lineTo(-0.04, -0.10);
    sh.closePath();
    return new THREE.ShapeGeometry(sh);
  };
  const shideGeom = buildShideGeom();
  for (const ang of [-0.65, -0.22, 0.22, 0.65]) {
    const pivot = new THREE.Group();
    pivot.position.set(Math.sin(ang) * 0.72, ropeY - 0.03, Math.cos(ang) * 0.72);
    pivot.rotation.y = ang;
    pivot.add(makeMesh(shideGeom, mats.shideWhite, { castShadow: false }));
    ginkgo.add(pivot);
    anims.shides.push({ pivot, baseRotY: ang, phase: ang * 2.5 });
  }

  // --- 树根旁的石头小祠（GARDEN.stoneHokora） ---
  const hPos = GARDEN.stoneHokora;
  const hokora = new THREE.Group();
  hokora.position.set(hPos.x, hPos.y, hPos.z);
  hokora.rotation.y = 0.28;
  parent.add(hokora);

  hokora.add(makeMesh(new THREE.BoxGeometry(0.62, 0.10, 0.54), mats.stoneDark, { position: [0, 0.05, 0] }));
  hokora.add(makeMesh(new THREE.BoxGeometry(0.46, 0.50, 0.38), mats.stone, {
    position: [0, 0.35, 0],
    outline: true,
    outlineScale: 1.03,
  }));
  // 龛洞与小木门
  hokora.add(makeMesh(new THREE.BoxGeometry(0.24, 0.30, 0.04), mats.darkWood, { position: [0, 0.34, 0.18] }));
  // 切妻石屋顶
  for (const sx of [-1, 1]) {
    hokora.add(makeMesh(new THREE.BoxGeometry(0.42, 0.075, 0.56), mats.stone, {
      position: [sx * 0.18, 0.68, 0],
      rotation: [0, 0, -sx * 0.45],
      outline: true,
      outlineScale: 1.025,
    }));
  }
  hokora.add(makeMesh(new THREE.BoxGeometry(0.12, 0.09, 0.58), mats.stoneDark, { position: [0, 0.77, 0] }));
  // 供奉小碟
  hokora.add(makeMesh(new THREE.CylinderGeometry(0.05, 0.04, 0.025, 8), mats.whiteCeramic, { position: [0, 0.112, 0.24] }));

  // --- 密集扇形金黄银杏叶簇树冠（InstancedMesh） ---
  const canopyGrp = new THREE.Group();
  ginkgo.add(canopyGrp);
  anims.ginkgoCanopy = canopyGrp;

  const rand = createPRNG(9501);
  // 18 个分层云团簇心（确保总冠幅 Ø~8.1m，顶峰 y = 2.80 + 8.80 = 11.60）
  const clusters = [
    [0.0, 8.15, 0.0, 1.35],
    [-1.25, 7.65, 0.75, 1.35],
    [1.30, 7.60, 0.65, 1.35],
    [-1.15, 7.55, -1.05, 1.30],
    [1.20, 7.50, -0.95, 1.30],
    [-2.55, 6.45, 1.35, 1.45],
    [2.65, 6.40, 1.25, 1.45],
    [-2.45, 6.75, -1.75, 1.40],
    [2.50, 6.70, -1.65, 1.40],
    [0.10, 6.95, 1.95, 1.42],
    [-0.15, 6.85, -2.20, 1.38],
    [-2.85, 5.75, -0.15, 1.25],
    [2.90, 5.70, -0.10, 1.25],
    [-1.45, 5.65, 2.25, 1.25],
    [1.55, 5.60, 2.15, 1.25],
    [0.25, 5.25, 2.75, 1.10],
    [-1.45, 5.95, -2.35, 1.15],
    [1.45, 5.90, -2.30, 1.15],
  ];

  // 内核深暖叶影团块（半径再缩小 35% 并调深叶影色，彻底避免穿帮）
  const coreGeom = new THREE.IcosahedronGeometry(1, 1);
  const coreMat = createToonMaterial({ color: 0xa66a14, subsurface: 0.22, rimStrength: 0.14 });
  const cores = new THREE.InstancedMesh(coreGeom, coreMat, clusters.length);
  cores.castShadow = true;
  cores.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < clusters.length; i++) {
    const [cx, cy, cz, cr] = clusters[i];
    dummy.position.set(cx, cy - 0.16, cz);
    dummy.rotation.set(rand(), rand(), rand());
    dummy.scale.set(cr * 0.32, cr * 0.23, cr * 0.32);
    dummy.updateMatrix();
    cores.setMatrixAt(i, dummy.matrix);
  }
  cores.instanceMatrix.needsUpdate = true;
  canopyGrp.add(cores);

  // 3250 片清晰扇形银杏叶（含中央区域补增 600 片蓬松叶簇，完全包裹隐藏内球）
  const ginkgoBaseLeafCount = 2650;
  const ginkgoCenterExtraCount = 600;
  const ginkgoLeafCount = ginkgoBaseLeafCount + ginkgoCenterExtraCount;
  const ginkgoLeafMesh = new THREE.InstancedMesh(createGinkgoLeafGeometry(0.38), mats.ginkgoLeaf, ginkgoLeafCount);
  ginkgoLeafMesh.castShadow = true;
  ginkgoLeafMesh.receiveShadow = true;
  const col = new THREE.Color();

  for (let i = 0; i < ginkgoLeafCount; i++) {
    const isCenterExtra = i >= ginkgoBaseLeafCount;
    const c = isCenterExtra ? clusters[i % 7] : clusters[i % clusters.length];
    const [cx, cy, cz, cr] = c;
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const rad = isCenterExtra
      ? cr * (0.16 + 0.56 * Math.cbrt(rand()))
      : cr * (0.42 + 0.60 * Math.cbrt(rand()));
    const lx = cx + Math.sin(phi) * Math.cos(theta) * rad;
    const ly = cy + Math.cos(phi) * rad * (isCenterExtra ? 0.72 : 0.68);
    const lz = cz + Math.sin(phi) * Math.sin(theta) * rad;

    dummy.position.set(lx, Math.min(ly, 8.78), lz);
    dummy.rotation.set((rand() - 0.5) * 1.4, rand() * Math.PI * 2, (rand() - 0.5) * 1.4);
    dummy.scale.setScalar(isCenterExtra ? 0.92 + rand() * 0.68 : 0.82 + rand() * 0.66);
    dummy.updateMatrix();
    ginkgoLeafMesh.setMatrixAt(i, dummy.matrix);

    // 顶部受光亮金，底部暖琥珀金
    const hNorm = clamp((ly - 4.8) / 4.0, 0, 1);
    if (hNorm > 0.62 && rand() > 0.3) col.setHex(PALETTE.ginkgoBright);
    else if (hNorm > 0.25) col.setHex(PALETTE.ginkgoGold);
    else col.setHex(0xdca01c);
    col.offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.06);
    ginkgoLeafMesh.setColorAt(i, col);
  }
  ginkgoLeafMesh.instanceMatrix.needsUpdate = true;
  if (ginkgoLeafMesh.instanceColor) ginkgoLeafMesh.instanceColor.needsUpdate = true;
  canopyGrp.add(ginkgoLeafMesh);

  // --- 树下与石垣顶厚金黄银杏叶毯（900 片实例化银杏叶） ---
  const carpetCount = 900;
  const carpetMesh = new THREE.InstancedMesh(createGinkgoLeafGeometry(0.18), mats.ginkgoLeaf, carpetCount);
  carpetMesh.receiveShadow = true;
  carpetMesh.castShadow = false;
  let cIdx = 0;
  for (let i = 0; i < carpetCount; i++) {
    const onPlateau = i < 420;
    let wx, wz, wy;
    if (onPlateau) {
      const a = rand() * Math.PI * 2;
      const r = 0.55 + Math.pow(rand(), 0.7) * 3.1;
      wx = clamp(gPos.x + Math.cos(a) * r, PLATEAU.minX + 0.12, 1.2);
      wz = clamp(gPos.z + Math.sin(a) * r, -8.2, PLATEAU.maxZ - 0.10);
      wy = PLATEAU.y + 0.022 + rand() * 0.015;
    } else {
      // 庭院银杏树下、红毡长凳与大伞周围
      const a = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 0.72) * 3.0;
      wx = clamp(-1.35 + Math.cos(a) * r, -3.7, 1.35);
      wz = clamp(-3.65 + Math.sin(a) * r * 0.78, -4.85, -1.65);
      wy = 0.045 + rand() * 0.014;
    }
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
    dummy.scale.setScalar(0.75 + rand() * 0.65);
    dummy.updateMatrix();
    carpetMesh.setMatrixAt(cIdx, dummy.matrix);
    col.setHex(rand() > 0.35 ? PALETTE.ginkgoGold : PALETTE.ginkgoBright);
    col.offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.05);
    carpetMesh.setColorAt(cIdx, col);
    cIdx++;
  }
  carpetMesh.instanceMatrix.needsUpdate = true;
  if (carpetMesh.instanceColor) carpetMesh.instanceColor.needsUpdate = true;
  parent.add(carpetMesh);
}

/** 2. 6 棵框景枫树（GARDEN.maples，高 4.0-4.3m，5 裂掌状红/橙红枫叶簇，subsurface: 0.65） */
function buildFramingMaples(parent, mats, anims) {
  const maplesGrp = new THREE.Group();
  maplesGrp.name = 'framing_maples';
  parent.add(maplesGrp);

  const rand = createPRNG(8802);
  const leavesPerTree = 380;
  const totalLeaves = GARDEN.maples.length * leavesPerTree;
  const mapleLeaves = new THREE.InstancedMesh(createMapleLeafGeometry(0.28), mats.mapleLeaf, totalLeaves);
  mapleLeaves.castShadow = true;
  mapleLeaves.receiveShadow = true;

  const fallenPerTree = 36;
  const fallenMapleLeaves = new THREE.InstancedMesh(
    createMapleLeafGeometry(0.16),
    mats.mapleLeaf,
    GARDEN.maples.length * fallenPerTree
  );
  fallenMapleLeaves.receiveShadow = true;
  fallenMapleLeaves.castShadow = false;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let leafIdx = 0;
  let fallenIdx = 0;

  for (let t = 0; t < GARDEN.maples.length; t++) {
    const m = GARDEN.maples[t];
    const sc = m.scale;
    const tree = new THREE.Group();
    tree.position.set(m.x, m.y, m.z);
    maplesGrp.add(tree);

    // 曲折深褐枝干（总高 ~4.1m * sc）
    const leanX = (hash1D(t, 11) - 0.5) * 0.55;
    const leanZ = (hash1D(t, 23) - 0.5) * 0.55;
    const trunkPts = [
      [0, -0.05, 0],
      [leanX * 0.35, 0.95 * sc, leanZ * 0.35],
      [leanX * 0.85, 1.95 * sc, leanZ * 0.70],
      [leanX * 0.55, 2.85 * sc, leanZ * 0.45],
    ];
    tree.add(makeMesh(createTaperedTube(trunkPts, 0.145 * sc, 0.065 * sc, 10, 7), mats.barkMaple, {
      outline: true,
      outlineScale: 1.03,
    }));

    // 5 根舒展红枫主枝 + 枝梢叶云簇心
    const cloudCenters = [];
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2 + hash1D(t * 7 + b, 37) * 0.55;
      const startY = (1.65 + (b % 3) * 0.42) * sc;
      const reach = (1.15 + hash1D(t * 7 + b, 43) * 0.55) * sc;
      const endY = (2.85 + hash1D(t * 7 + b, 59) * 0.95) * sc;
      const midX = leanX * 0.6 + Math.cos(ang) * reach * 0.55;
      const midZ = leanZ * 0.5 + Math.sin(ang) * reach * 0.55;
      const endX = leanX * 0.5 + Math.cos(ang) * reach;
      const endZ = leanZ * 0.4 + Math.sin(ang) * reach;
      tree.add(makeMesh(createTaperedTube([
        [leanX * 0.6, startY, leanZ * 0.5],
        [midX, (startY + endY) * 0.55, midZ],
        [endX, endY, endZ],
      ], 0.065 * sc, 0.022 * sc, 7, 5), mats.barkMaple));
      cloudCenters.push([m.x + endX, m.y + endY + 0.15, m.z + endZ, 0.78 * sc]);
    }
    // 顶部主冠簇
    cloudCenters.push([m.x + leanX * 0.4, m.y + 3.65 * sc, m.z + leanZ * 0.3, 0.88 * sc]);

    // 填充 5 裂掌状枫叶实例
    const paletteHex = [PALETTE.mapleDeep, PALETTE.mapleOrange, PALETTE.mapleBright, 0xc9221d];
    for (let k = 0; k < leavesPerTree; k++) {
      const cc = cloudCenters[k % cloudCenters.length];
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const rad = cc[3] * (0.35 + 0.70 * Math.cbrt(rand()));
      const lx = cc[0] + Math.sin(phi) * Math.cos(theta) * rad;
      const ly = cc[1] + Math.cos(phi) * rad * 0.56;
      const lz = cc[2] + Math.sin(phi) * Math.sin(theta) * rad;

      dummy.position.set(lx, ly, lz);
      dummy.rotation.set((rand() - 0.5) * 1.3, rand() * Math.PI * 2, (rand() - 0.5) * 1.3);
      dummy.scale.setScalar((0.72 + rand() * 0.62) * sc);
      dummy.updateMatrix();
      mapleLeaves.setMatrixAt(leafIdx, dummy.matrix);

      col.setHex(paletteHex[Math.floor(rand() * paletteHex.length)]);
      col.offsetHSL(m.hueShift + (rand() - 0.5) * 0.025, 0, (rand() - 0.5) * 0.07);
      mapleLeaves.setColorAt(leafIdx, col);
      leafIdx++;
    }

    // 树下散落红枫叶
    for (let f = 0; f < fallenPerTree; f++) {
      const a = rand() * Math.PI * 2;
      const r = 0.25 + rand() * 1.35;
      const fx = clamp(m.x + Math.cos(a) * r, -13.2, 13.2);
      const fz = clamp(m.z + Math.sin(a) * r, -13.2, 13.2);
      dummy.position.set(fx, m.y + 0.038 + rand() * 0.01, fz);
      dummy.rotation.set((rand() - 0.5) * 0.15, rand() * Math.PI * 2, (rand() - 0.5) * 0.15);
      dummy.scale.setScalar(0.75 + rand() * 0.5);
      dummy.updateMatrix();
      fallenMapleLeaves.setMatrixAt(fallenIdx, dummy.matrix);
      col.setHex(rand() > 0.45 ? PALETTE.mapleDeep : PALETTE.mapleOrange);
      fallenMapleLeaves.setColorAt(fallenIdx, col);
      fallenIdx++;
    }
  }

  mapleLeaves.instanceMatrix.needsUpdate = true;
  if (mapleLeaves.instanceColor) mapleLeaves.instanceColor.needsUpdate = true;
  maplesGrp.add(mapleLeaves);

  fallenMapleLeaves.instanceMatrix.needsUpdate = true;
  if (fallenMapleLeaves.instanceColor) fallenMapleLeaves.instanceColor.needsUpdate = true;
  maplesGrp.add(fallenMapleLeaves);

  anims.mapleLeaves = mapleLeaves;
}

/** 3. 特色乔灌草：斜探水池古松、挂果柿子树、60 株彼岸花、山茶与南天竹、逆光伏倒芒草 */
function buildSpecialtyFlora(parent, mats, anims) {
  const grp = new THREE.Group();
  grp.name = 'specialty_flora';
  parent.add(grp);
  const rand = createPRNG(8803);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // --- 3A. 斜探水池的遒劲古松（GARDEN.leaningPine: (-4.60, 0, +6.60)） ---
  const pinePos = GARDEN.leaningPine;
  const pine = new THREE.Group();
  pine.position.set(pinePos.x, pinePos.y, pinePos.z);
  grp.add(pine);

  // S 形遒劲主干斜探向水池上方 (+X, +Z)
  const pineTrunk = createTaperedTube([
    [0, -0.05, 0],
    [0.25, 0.72, 0.18],
    [0.85, 1.48, 0.45],
    [1.62, 1.98, 0.96],
    [2.38, 2.28, 1.48],
  ], 0.22, 0.068, 16, 8, 0.4);
  pine.add(makeMesh(pineTrunk, mats.barkPine, { outline: true, outlineScale: 1.03 }));

  // 遒劲支干
  const pineBranches = [
    [[0.45, 0.95, 0.25], [-0.42, 1.55, -0.28], [-0.95, 1.72, -0.52]],
    [[1.05, 1.62, 0.58], [0.65, 2.38, 0.25], [0.32, 2.68, 0.05]],
    [[1.55, 1.92, 0.92], [2.15, 2.48, 0.45], [2.62, 2.62, 0.25]],
    [[1.92, 2.10, 1.18], [1.45, 2.55, 1.75], [1.22, 2.62, 2.15]],
  ];
  for (const pts of pineBranches) {
    pine.add(makeMesh(createTaperedTube(pts, 0.095, 0.032, 10, 6), mats.barkPine));
  }

  // 层叠深青松针云片（玉造/云片质感）
  const padCenters = [
    [-0.95, 1.78, -0.52, 0.68, 0.22],
    [0.32, 2.75, 0.05, 0.85, 0.26],
    [2.62, 2.68, 0.25, 0.74, 0.23],
    [1.22, 2.68, 2.15, 0.70, 0.22],
    [2.45, 2.38, 1.52, 0.82, 0.25],
    [1.45, 2.22, 0.88, 0.65, 0.22],
  ];
  const padSpheres = [];
  for (const [px, py, pz, pr, ph] of padCenters) {
    // 每朵松针云片由 1 个主扁球 + 6 个环绕簇球组成
    padSpheres.push([px, py, pz, pr, ph, pr * 0.88, 0x284e3c]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + rand() * 0.4;
      padSpheres.push([
        px + Math.cos(a) * pr * 0.56,
        py - 0.03 + (k % 2) * 0.05,
        pz + Math.sin(a) * pr * 0.48,
        pr * 0.48,
        ph * 0.82,
        pr * 0.44,
        k % 2 === 0 ? 0x326249 : 0x1e3c2e,
      ]);
    }
  }
  const pineCloudMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), mats.pineNeedles, padSpheres.length);
  pineCloudMesh.castShadow = true;
  pineCloudMesh.receiveShadow = true;
  for (let i = 0; i < padSpheres.length; i++) {
    const [x, y, z, sx, sy, sz, hex] = padSpheres[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    pineCloudMesh.setMatrixAt(i, dummy.matrix);
    col.setHex(hex);
    pineCloudMesh.setColorAt(i, col);
  }
  pineCloudMesh.instanceMatrix.needsUpdate = true;
  if (pineCloudMesh.instanceColor) pineCloudMesh.instanceColor.needsUpdate = true;
  pine.add(pineCloudMesh);

  // --- 3B. 落叶挂果柿子树（GARDEN.persimmonTree: (-4.60, 0, -8.80)，枯枝挂满 38 颗橙色带绿蒂柿子） ---
  const perPos = GARDEN.persimmonTree;
  const persimmon = new THREE.Group();
  persimmon.position.set(perPos.x, perPos.y, perPos.z);
  grp.add(persimmon);

  persimmon.add(makeMesh(createTaperedTube([
    [0, -0.05, 0],
    [0.08, 1.15, -0.06],
    [-0.12, 2.25, 0.08],
    [0.05, 3.25, -0.04],
  ], 0.16, 0.06, 10, 7), mats.barkMaple, { outline: true, outlineScale: 1.03 }));

  const fruitAnchors = [];
  const mainPersBranches = 6;
  for (let b = 0; b < mainPersBranches; b++) {
    const ang = (b / mainPersBranches) * Math.PI * 2 + 0.35;
    const baseH = 1.95 + (b % 3) * 0.45;
    const r1 = 0.72 + hash1D(b, 601) * 0.25;
    const r2 = 1.38 + hash1D(b, 607) * 0.38;
    const h1 = baseH + 0.65;
    const h2 = baseH + 1.15 + hash1D(b, 613) * 0.45;
    const p0 = [0, baseH, 0];
    const p1 = [Math.cos(ang) * r1, h1, Math.sin(ang) * r1];
    const p2 = [Math.cos(ang) * r2, h2, Math.sin(ang) * r2];
    persimmon.add(makeMesh(createTaperedTube([p0, p1, p2], 0.065, 0.018, 8, 5), mats.barkMaple));

    // 每根主枝再分 2 根小枯枝，并沿枝梢收集柿子挂点
    for (const sgn of [-1, 1]) {
      const subAng = ang + sgn * 0.48;
      const sp = [
        p1[0] + Math.cos(subAng) * 0.68,
        p1[1] + 0.42 + hash1D(b * 3 + sgn, 619) * 0.35,
        p1[2] + Math.sin(subAng) * 0.68,
      ];
      persimmon.add(makeMesh(createTaperedTube([p1, sp], 0.028, 0.010, 5, 4), mats.barkMaple));
      fruitAnchors.push(sp, [(p1[0] + sp[0]) * 0.5, (p1[1] + sp[1]) * 0.5 - 0.04, (p1[2] + sp[2]) * 0.5]);
    }
    fruitAnchors.push(p2, [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5 - 0.05, (p1[2] + p2[2]) * 0.5]);
  }

  // 严格 38 颗橙色带绿蒂柿子（InstancedMesh）
  const fruitCount = 38;
  const fruitGeom = new THREE.SphereGeometry(0.062, 9, 7);
  fruitGeom.scale(1.08, 0.86, 1.08);
  const fruitInst = new THREE.InstancedMesh(fruitGeom, mats.persimmonFruit, fruitCount);
  fruitInst.castShadow = true;

  const calyxGeom = new THREE.ConeGeometry(0.038, 0.024, 4);
  const calyxInst = new THREE.InstancedMesh(calyxGeom, mats.calyxGreen, fruitCount);
  calyxInst.castShadow = false;

  for (let i = 0; i < fruitCount; i++) {
    const a = fruitAnchors[i % fruitAnchors.length];
    const ox = (hash1D(i, 631) - 0.5) * 0.24;
    const oy = -0.05 - hash1D(i, 641) * 0.08;
    const oz = (hash1D(i, 647) - 0.5) * 0.24;
    const sc = 0.85 + hash1D(i, 653) * 0.32;
    dummy.position.set(a[0] + ox, a[1] + oy, a[2] + oz);
    dummy.rotation.set(0, hash1D(i, 659) * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    fruitInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(a[0] + ox, a[1] + oy + 0.052 * sc, a[2] + oz);
    dummy.updateMatrix();
    calyxInst.setMatrixAt(i, dummy.matrix);
  }
  fruitInst.instanceMatrix.needsUpdate = true;
  calyxInst.instanceMatrix.needsUpdate = true;
  persimmon.add(fruitInst);
  persimmon.add(calyxInst);

  // --- 3C. 石阶两侧与溪岸的艳红彼岸花（60 株实例化伞形红花） ---
  const lilyCount = 60;
  // 构建单株伞形彼岸花冠（放射状细长花瓣）
  const petalGeoms = [];
  for (let p = 0; p < 10; p++) {
    const ang = (p / 10) * Math.PI * 2;
    const pg = new THREE.ConeGeometry(0.014, 0.13, 3);
    pg.rotateZ(-Math.PI * 0.38);
    pg.rotateY(ang);
    pg.translate(Math.cos(ang) * 0.045, 0.02, Math.sin(ang) * 0.045);
    petalGeoms.push(pg);
  }
  const lilyHeadGeom = mergeGeometriesSafe(petalGeoms);
  petalGeoms.forEach((g) => g.dispose());
  const lilyStemGeom = new THREE.CylinderGeometry(0.006, 0.008, 0.42, 5);
  lilyStemGeom.translate(0, 0.21, 0);

  const lilyHeads = new THREE.InstancedMesh(lilyHeadGeom, mats.spiderLily, lilyCount);
  const lilyStems = new THREE.InstancedMesh(lilyStemGeom, mats.stemGreen, lilyCount);
  lilyHeads.castShadow = false;
  lilyStems.castShadow = false;

  for (let i = 0; i < lilyCount; i++) {
    let lx, lz, ly;
    if (i < 36) {
      // 石阶两侧石护坡外脚成簇排开（左侧 X ∈ [6.65, 7.10]，右侧 X ∈ [10.90, 11.35]，严格贴合庭院地面）
      const side = i % 2 === 0 ? -1 : 1;
      const u = hash1D(i, 709);
      lz = SHRINE.steps.zBottom - u * (SHRINE.steps.zBottom - SHRINE.steps.zTop - 0.3);
      lx = SHRINE.steps.x + side * (1.90 + hash1D(i, 719) * 0.45);
      ly = 0.0;
    } else {
      // 溪岸两侧（避开拱桥 z=2.4 与木板桥 z=4.55）
      const k = i - 36;
      const side = k % 2 === 0 ? -1 : 1;
      const zones = [-3.6, -2.5, -0.3, 0.8, 3.4, 5.2];
      const baseZ = zones[k % zones.length];
      lz = baseZ + (hash1D(i, 727) - 0.5) * 0.75;
      const streamX = 2.45 - clamp((lz + 4.5) / 10.5, 0, 1) * 1.65;
      lx = streamX + side * (0.68 + hash1D(i, 733) * 0.45);
      ly = 0.02;
    }
    const sc = 0.78 + hash1D(i, 739) * 0.45;
    const tiltX = (hash1D(i, 743) - 0.5) * 0.22;
    const tiltZ = (hash1D(i, 751) - 0.5) * 0.22;
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(tiltX, hash1D(i, 757) * Math.PI * 2, tiltZ);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    lilyStems.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx + tiltZ * 0.16, ly + 0.41 * sc, lz - tiltX * 0.16);
    dummy.updateMatrix();
    lilyHeads.setMatrixAt(i, dummy.matrix);
  }
  lilyStems.instanceMatrix.needsUpdate = true;
  lilyHeads.instanceMatrix.needsUpdate = true;
  grp.add(lilyStems);
  grp.add(lilyHeads);

  // --- 3D. 竹篱边粉花山茶与红果南天竹（按材质合批，花叶红果关闭 castShadow） ---
  const shrubLeafGeoms = [];
  const camelliaPinkGeoms = [];
  const camelliaStamenGeoms = [];
  const nandinaStemGeoms = [];
  const nandinaBerryGeoms = [];
  const shrubMat = new THREE.Matrix4();

  const addCamelliaBush = (x, z, sc = 1.0) => {
    shrubMat.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(sc, sc, sc));
    for (const [bx, by, bz, br] of [
      [0, 0.42, 0, 0.42],
      [-0.26, 0.34, 0.14, 0.32],
      [0.24, 0.38, -0.10, 0.34],
      [0.08, 0.64, 0.04, 0.30],
    ]) {
      const g = new THREE.DodecahedronGeometry(br, 1);
      g.translate(bx, by, bz);
      g.applyMatrix4(shrubMat);
      shrubLeafGeoms.push(g);
    }
    for (let f = 0; f < 8; f++) {
      const a = (f / 8) * Math.PI * 2 + 0.3;
      const fr = 0.30 + (f % 2) * 0.12;
      const fy = 0.38 + (f % 3) * 0.14;
      const fg = new THREE.DodecahedronGeometry(0.055, 0);
      fg.scale(1.1, 0.65, 1.1);
      fg.translate(Math.cos(a) * fr, fy, Math.sin(a) * fr);
      fg.applyMatrix4(shrubMat);
      camelliaPinkGeoms.push(fg);

      const sg = new THREE.SphereGeometry(0.020, 6, 5);
      sg.translate(Math.cos(a) * (fr + 0.02), fy + 0.025, Math.sin(a) * (fr + 0.02));
      sg.applyMatrix4(shrubMat);
      camelliaStamenGeoms.push(sg);
    }
  };
  addCamelliaBush(-12.45, 11.45, 1.05);
  addCamelliaBush(-6.45, 11.95, 0.92);

  const addNandina = (x, z, sc = 1.0) => {
    shrubMat.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(sc, sc, sc));
    for (let c = 0; c < 6; c++) {
      const a = (c / 6) * Math.PI * 2;
      const h = 0.72 + (c % 3) * 0.22;
      const st = new THREE.CylinderGeometry(0.010, 0.014, h, 5);
      const sm = new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * 0.12, h * 0.5, Math.sin(a) * 0.12),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14)),
        new THREE.Vector3(1, 1, 1)
      );
      st.applyMatrix4(sm);
      st.applyMatrix4(shrubMat);
      nandinaStemGeoms.push(st);

      const lg = new THREE.DodecahedronGeometry(0.16, 0);
      lg.scale(1.2, 0.48, 1.2);
      lg.translate(Math.cos(a) * 0.18, h * 0.85, Math.sin(a) * 0.18);
      lg.applyMatrix4(shrubMat);
      shrubLeafGeoms.push(lg);

      if (c % 2 === 0) {
        for (let b = 0; b < 5; b++) {
          const bg = new THREE.SphereGeometry(0.022, 6, 5);
          bg.translate(
            Math.cos(a) * 0.22 + (b - 2) * 0.018,
            h * 0.96 - b * 0.026,
            Math.sin(a) * 0.22 + (b % 2) * 0.02
          );
          bg.applyMatrix4(shrubMat);
          nandinaBerryGeoms.push(bg);
        }
      }
    }
  };
  addNandina(-12.55, 9.95, 1.0);
  addNandina(-7.15, 11.98, 0.95);
  grp.add(makeMergedMesh(shrubLeafGeoms, mats.camelliaLeaf, { castShadow: false }));
  grp.add(makeMergedMesh(camelliaPinkGeoms, mats.camelliaPink, { castShadow: false }));
  grp.add(makeMergedMesh(camelliaStamenGeoms, mats.chrysYellow, { castShadow: false }));
  grp.add(makeMergedMesh(nandinaStemGeoms, mats.barkMaple, { castShadow: false }));
  grp.add(makeMergedMesh(nandinaBerryGeoms, mats.nandinaBerry, { castShadow: false }));

  // --- 3E. 池边与坡脚的逆光羽状弧形芒草（多段轻微下垂弧线 + 暖米白渐层，随阵风成片伏倒） ---
  const miscanthusClumps = [
    { x: -3.95, z: 6.10, count: 16 },
    { x: -4.85, z: 9.25, count: 15 },
    { x: 6.85, z: 7.65, count: 14 }, // 移至风车架与小地藏后侧，避免遮挡 5 尊小地藏正面
    { x: 3.65, z: 6.35, count: 14 },
    { x: 4.15, z: -4.75, count: 16 },
    { x: -3.25, z: -4.65, count: 15 },
  ];
  const totalStalks = miscanthusClumps.reduce((acc, c) => acc + c.count, 0);

  // 优雅弧形草茎 + 基部 2 片垂弯草叶
  const stalkParts = [
    createTaperedTube([
      [0, 0, 0],
      [0.015, 0.36, 0.008],
      [0.065, 0.72, 0.018],
      [0.145, 1.00, 0.025],
    ], 0.010, 0.0045, 7, 4),
    createTaperedTube([
      [0, 0.12, 0],
      [-0.08, 0.42, 0.04],
      [-0.22, 0.56, 0.09],
      [-0.32, 0.48, 0.12],
    ], 0.011, 0.002, 6, 3),
    createTaperedTube([
      [0, 0.18, 0],
      [0.07, 0.46, -0.05],
      [0.18, 0.62, -0.10],
      [0.27, 0.55, -0.14],
    ], 0.010, 0.002, 6, 3),
  ];
  const stalkGeom = mergeGeometriesSafe(stalkParts);
  stalkParts.forEach((g) => g.dispose());

  // 优雅下垂弧形羽状芒草穗（多段轻微下垂弧线 + 扇形柔和羽丝）
  const plumeAxis = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.145, 1.00, 0.025),
    new THREE.Vector3(0.22, 1.14, 0.036),
    new THREE.Vector3(0.32, 1.24, 0.045),
    new THREE.Vector3(0.43, 1.26, 0.052),
    new THREE.Vector3(0.51, 1.20, 0.056),
  ]);
  const plumeParts = [
    createTaperedTube(plumeAxis, 0.014, 0.003, 8, 4),
  ];
  const plumePoint = new THREE.Vector3();
  const plumeTan = new THREE.Vector3();
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, 0);
  featherShape.quadraticCurveTo(0.016, 0.055, 0.004, 0.135);
  featherShape.quadraticCurveTo(-0.012, 0.06, 0, 0);
  const baseFeather = new THREE.ShapeGeometry(featherShape, 3);

  const layers = 7;
  for (let lv = 0; lv < layers; lv++) {
    const u = 0.08 + (lv / (layers - 1)) * 0.86;
    plumeAxis.getPointAt(u, plumePoint);
    plumeAxis.getTangentAt(u, plumeTan);
    const envelope = Math.sin(u * Math.PI * 0.92) * 0.95 + 0.28;
    const fronds = lv === layers - 1 ? 2 : 3;
    for (let f = 0; f < fronds; f++) {
      const spread = (f - (fronds - 1) * 0.5) * 0.52;
      const fg = baseFeather.clone();
      // 让 UV.y 对应穗的上下渐层，呈现基部暖麦金 -> 顶部柔米白
      const uvAttr = fg.attributes.uv;
      for (let vi = 0; vi < uvAttr.count; vi++) {
        uvAttr.setY(vi, clamp(u * 0.72 + uvAttr.getY(vi) * 2.2, 0, 1));
      }
      fg.scale(0.85 * envelope, 0.92 * envelope, 1.0);
      fg.rotateZ(-0.52 - u * 0.78 + spread * 0.32);
      fg.rotateY(spread * 0.95);
      fg.rotateX(spread * 0.35);
      fg.translate(plumePoint.x, plumePoint.y, plumePoint.z);
      plumeParts.push(fg);
    }
  }
  baseFeather.dispose();
  const plumeGeom = mergeGeometriesSafe(plumeParts);
  plumeParts.forEach((g) => g.dispose());

  const stalkInst = new THREE.InstancedMesh(stalkGeom, mats.miscanthusBlade, totalStalks);
  const plumeInst = new THREE.InstancedMesh(plumeGeom, mats.miscanthusPlume, totalStalks);
  stalkInst.castShadow = false;
  plumeInst.castShadow = false;

  const stalkData = [];
  let sIdx = 0;
  for (const cl of miscanthusClumps) {
    for (let k = 0; k < cl.count; k++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * 0.42;
      const sx = cl.x + Math.cos(a) * r;
      const sz = cl.z + Math.sin(a) * r;
      const sc = 0.78 + rand() * 0.48;
      stalkData.push({
        idx: sIdx,
        x: sx,
        z: sz,
        scale: sc,
        baseTiltX: (rand() - 0.5) * 0.34,
        baseTiltZ: (rand() - 0.5) * 0.34,
        yaw: rand() * Math.PI * 2,
        phase: rand() * Math.PI * 2,
      });
      sIdx++;
    }
  }
  const plumeTints = [0xfffbf2, 0xf7eee0, 0xf2e4cc, 0xfff8ea];
  for (let i = 0; i < totalStalks; i++) {
    col.setHex(plumeTints[i % plumeTints.length]);
    plumeInst.setColorAt(i, col);
  }
  if (plumeInst.instanceColor) plumeInst.instanceColor.needsUpdate = true;
  grp.add(stalkInst);
  grp.add(plumeInst);
  anims.miscanthus = { stalkInst, plumeInst, stalks: stalkData };
}

/** 4. 后缘背景林带（画室背后竹林、神社背后杉林）与 4 层林间暖白半透雾片 */
function buildBackdropForestAndMist(parent, mats, anims) {
  const grp = new THREE.Group();
  grp.name = 'backdrop_forest_mist';
  parent.add(grp);
  const rand = createPRNG(2701);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // --- 4A. 画室背后翠绿竹林（X ∈ [-13.1, -4.2], Z ∈ [-13.1, -10.2]，高度低于银杏树冠） ---
  const bambooCount = 46;
  const culmGeom = new THREE.CylinderGeometry(0.052, 0.068, 1.0, 6);
  culmGeom.translate(0, 0.5, 0);
  const culmInst = new THREE.InstancedMesh(culmGeom, mats.bamboo, bambooCount);
  culmInst.castShadow = true;
  culmInst.receiveShadow = true;

  // 竹节环与上部羽叶
  const bambooLeafClusterGeom = new THREE.ConeGeometry(0.52, 0.38, 6);
  const bambooLeaves = new THREE.InstancedMesh(bambooLeafClusterGeom, mats.bambooLeaf, bambooCount * 3);
  bambooLeaves.castShadow = false;

  const bambooGrp = new THREE.Group();
  bambooGrp.add(culmInst);
  bambooGrp.add(bambooLeaves);
  grp.add(bambooGrp);
  anims.bambooGrp = bambooGrp;

  let bLeafIdx = 0;
  for (let i = 0; i < bambooCount; i++) {
    const bx = -13.05 + rand() * 8.75;
    const bz = -13.05 + rand() * 2.75;
    const h = 5.2 + rand() * 2.6; // 最高 ~7.8m，明显低于银杏顶 11.6m
    const tiltX = (rand() - 0.5) * 0.08;
    const tiltZ = (rand() - 0.5) * 0.08;

    dummy.position.set(bx, 0, bz);
    dummy.rotation.set(tiltX, rand() * Math.PI * 2, tiltZ);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    culmInst.setMatrixAt(i, dummy.matrix);

    // 上部 3 层翠绿竹叶团
    for (let lv = 0; lv < 3; lv++) {
      const ly = h * (0.68 + lv * 0.14);
      dummy.position.set(
        bx + tiltZ * ly + (rand() - 0.5) * 0.35,
        ly,
        bz - tiltX * ly + (rand() - 0.5) * 0.35
      );
      dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
      const lsc = 0.85 + rand() * 0.55;
      dummy.scale.set(lsc, lsc * 0.72, lsc);
      dummy.updateMatrix();
      bambooLeaves.setMatrixAt(bLeafIdx, dummy.matrix);
      col.setHex(lv === 2 ? 0x76ad52 : 0x548840);
      col.offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.05);
      bambooLeaves.setColorAt(bLeafIdx, col);
      bLeafIdx++;
    }
  }
  culmInst.instanceMatrix.needsUpdate = true;
  bambooLeaves.instanceMatrix.needsUpdate = true;
  if (bambooLeaves.instanceColor) bambooLeaves.instanceColor.needsUpdate = true;

  // --- 4B. 神社背后深绿杉林（X ∈ [+0.5, +13.0], Z ∈ [-13.1, -12.0]，高台 y = 2.80，顶高 < 11.6m） ---
  const cedarCount = 18;
  const cedarTrunkGeom = new THREE.CylinderGeometry(0.08, 0.18, 1.0, 7);
  cedarTrunkGeom.translate(0, 0.5, 0);
  const cedarTrunks = new THREE.InstancedMesh(cedarTrunkGeom, mats.barkCedar, cedarCount);
  cedarTrunks.castShadow = true;

  const cedarConeGeom = new THREE.ConeGeometry(1.0, 1.65, 7);
  const cedarCrowns = new THREE.InstancedMesh(cedarConeGeom, mats.cedarFoliage, cedarCount * 4);
  cedarCrowns.castShadow = true;
  cedarCrowns.receiveShadow = true;

  let cCrownIdx = 0;
  for (let i = 0; i < cedarCount; i++) {
    const u = (i + 0.5) / cedarCount;
    const cx = 0.65 + u * 12.2 + (rand() - 0.5) * 0.35;
    // 避开本殿后墙/障子窗 (X ∈ [7.2, 10.8], Z ≥ -11.45) 与稻荷小祠 (12.15, -11.80)
    const maxZ = cx > 6.2 ? -12.88 : -12.05;
    const cz = -13.05 + rand() * (maxZ - (-13.05));
    const h = 4.6 + rand() * 2.1; // 顶部世界 y = 2.8 + (4.6..6.7) = 7.4..9.5m < 11.6m

    dummy.position.set(cx, PLATEAU.y, cz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(1, h * 0.78, 1);
    dummy.updateMatrix();
    cedarTrunks.setMatrixAt(i, dummy.matrix);

    // 4 层叠加深绿杉树冠
    for (let lv = 0; lv < 4; lv++) {
      const f = lv / 3;
      const rad = (1.18 - f * 0.56) * (0.85 + rand() * 0.25);
      const cy = PLATEAU.y + h * (0.34 + f * 0.56);
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(rad, (1.0 - f * 0.28) * 1.05, rad);
      dummy.updateMatrix();
      cedarCrowns.setMatrixAt(cCrownIdx, dummy.matrix);
      col.setHex(lv === 3 ? 0x35624a : lv >= 1 ? 0x284d3b : 0x1e3c2e);
      col.offsetHSL((rand() - 0.5) * 0.015, 0, (rand() - 0.5) * 0.04);
      cedarCrowns.setColorAt(cCrownIdx, col);
      cCrownIdx++;
    }
  }
  cedarTrunks.instanceMatrix.needsUpdate = true;
  cedarCrowns.instanceMatrix.needsUpdate = true;
  if (cedarCrowns.instanceColor) cedarCrowns.instanceColor.needsUpdate = true;
  grp.add(cedarTrunks);
  grp.add(cedarCrowns);

  // --- 4C. 林间穿插 4 层淡淡的暖白半透雾片 ---
  const mistSpecs = [
    { x: -8.6, y: 2.35, z: -10.85, w: 9.2, h: 3.1, op: 0.20, spd: 0.14 },
    { x: -8.8, y: 3.15, z: -12.35, w: 9.6, h: 3.4, op: 0.17, spd: -0.11 },
    { x: 6.8, y: 4.55, z: -12.15, w: 12.6, h: 3.0, op: 0.19, spd: 0.12 },
    { x: 6.6, y: 5.35, z: -12.85, w: 13.0, h: 3.3, op: 0.16, spd: -0.10 },
  ];
  for (const ms of mistSpecs) {
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(ms.w, ms.h),
      createForestMistMaterial(ms.op, ms.spd)
    );
    plane.position.set(ms.x, ms.y, ms.z);
    plane.renderOrder = 4;
    grp.add(plane);
  }
}


// ============================================================================
// 主导出函数
// ============================================================================

export function createGardenFoliageModule(ctx) {
  const group = new THREE.Group();
  group.name = 'garden_foliage_module';

  const shared = getSharedMaterials();
  const mats = createLocalMaterials(shared);

  const anims = {
    goldfish: [],
    vatLeaves: [],
    teaSteamMats: [],
    leafSmokeMat: null,
    leafSmokePos: { x: 0.45, z: -3.90 },
    emberMat: null,
    pinwheels: [],
    pinwheelInst: null,
    shides: [],
    ginkgoCanopy: null,
    mapleLeaves: null,
    miscanthus: null,
    bambooGrp: null,
  };

  // 一、庭院四大生活小景
  buildGateGroup(group, mats);
  buildBonsaiGroup(group, mats, anims);
  buildBenchGroup(group, mats, anims);
  buildPinwheelGroup(group, mats, anims);

  // 二、全场景植物群落
  buildSacredGinkgo(group, mats, anims);
  buildFramingMaples(group, mats, anims);
  buildSpecialtyFlora(group, mats, anims);
  buildBackdropForestAndMist(group, mats, anims);

  // 合批所有静态非动画网格与静态描边（严格排除金鱼、缸面落叶、纸垂、摇曳树冠、竹林、风车、芒草与半透雾/烟/水）
  const excludedStaticRoots = new Set();
  for (let i = 0; i < anims.goldfish.length; i++) excludedStaticRoots.add(anims.goldfish[i].group);
  for (let i = 0; i < anims.vatLeaves.length; i++) excludedStaticRoots.add(anims.vatLeaves[i].mesh);
  for (let i = 0; i < anims.shides.length; i++) excludedStaticRoots.add(anims.shides[i].pivot);
  if (anims.ginkgoCanopy) excludedStaticRoots.add(anims.ginkgoCanopy);
  if (anims.bambooGrp) excludedStaticRoots.add(anims.bambooGrp);
  if (anims.pinwheelInst) excludedStaticRoots.add(anims.pinwheelInst);
  if (anims.mapleLeaves) excludedStaticRoots.add(anims.mapleLeaves);
  if (anims.miscanthus) {
    excludedStaticRoots.add(anims.miscanthus.stalkInst);
    excludedStaticRoots.add(anims.miscanthus.plumeInst);
  }
  batchStaticSubtreeMultiMat(group, excludedStaticRoots, 'GardenFoliage');

  const tmpDummy = new THREE.Object3D();
  tmpDummy.rotation.order = 'XZY';

  function update(simCtx) {
    const t = simCtx.t;

    // 1. 20 支风车叶片单 InstancedMesh 每帧更新 20 个矩阵（平时时转时停，阵风波前依次加速）
    if (anims.pinwheelInst) {
      tmpDummy.rotation.order = 'YXZ';
      for (let i = 0; i < anims.pinwheels.length; i++) {
        const pw = anims.pinwheels[i];
        const w = simCtx.windAt(pw.wx, pw.wz);
        const idleAngle = pw.phase + t * pw.idleSpeed * 0.55
          + Math.sin(t * pw.pauseFreq + pw.phase) * (pw.idleSpeed / pw.pauseFreq) * 0.45;
        const gustAngle = gustCumulativeAngle(pw.wx, pw.wz, t);
        const swayZ = Math.sin(t * 5.2 + pw.phase) * w.gust * 0.055;
        tmpDummy.position.set(pw.wx, pw.wy, pw.wz);
        tmpDummy.rotation.set(pw.rotX, pw.rotY, -(idleAngle + gustAngle) + swayZ);
        tmpDummy.scale.setScalar(pw.scale);
        tmpDummy.updateMatrix();
        anims.pinwheelInst.setMatrixAt(pw.idx, tmpDummy.matrix);
      }
      anims.pinwheelInst.instanceMatrix.needsUpdate = true;
      tmpDummy.rotation.order = 'XZY';
    }

    // 2. 大陶缸内 3 条金鱼缓缓游动 + 落叶漂浮
    for (let i = 0; i < anims.goldfish.length; i++) {
      const gf = anims.goldfish[i];
      const ang = t * gf.speed * gf.dir + gf.phase;
      const r = gf.radius + Math.sin(t * 0.9 + gf.phase) * 0.025;
      const fx = Math.cos(ang) * r;
      const fz = Math.sin(ang) * r;
      gf.group.position.set(fx, gf.yBase + Math.sin(t * 1.4 + gf.phase) * 0.012, fz);
      gf.group.rotation.y = -ang + (gf.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
      gf.tail.rotation.y = Math.sin(t * 7.5 + gf.phase) * 0.32;
    }
    for (let i = 0; i < anims.vatLeaves.length; i++) {
      const vl = anims.vatLeaves[i];
      const a = vl.angle + t * vl.speed;
      vl.mesh.position.set(Math.cos(a) * vl.radius, 0.460 + Math.sin(t * 1.6 + i) * 0.003, Math.sin(a) * vl.radius);
      vl.mesh.rotation.y = a * 0.7;
    }

    // 3. 落叶堆青烟与茶杯热气随阵风吹斜 + 炭火微红呼吸
    if (anims.leafSmokeMat) {
      const sw = simCtx.windAt(anims.leafSmokePos.x, anims.leafSmokePos.z);
      anims.leafSmokeMat.uniforms.uWindTilt.value.set(sw.vx * 1.85, sw.vz * 1.85);
      for (const tm of anims.teaSteamMats) {
        tm.uniforms.uWindTilt.value.set(sw.vx * 0.55, sw.vz * 0.55);
      }
    }
    if (anims.emberMat) {
      anims.emberMat.emissiveIntensity = 1.05 + 0.35 * Math.sin(t * 3.1);
    }

    // 4. 池边与坡脚逆光芒草随阵风成片伏倒
    if (anims.miscanthus) {
      const { stalkInst, plumeInst, stalks } = anims.miscanthus;
      for (let i = 0; i < stalks.length; i++) {
        const s = stalks[i];
        const w = simCtx.windAt(s.x, s.z);
        const flutter = Math.sin(t * 2.6 + s.phase) * (0.06 + w.gust * 0.14);
        // 绕 Z 轴负转使茎向 +X 倾，绕 X 轴正转使茎向 +Z 倾
        const bendZ = s.baseTiltZ - w.vx * (0.35 + w.gust * 0.72) + flutter * 0.5;
        const bendX = s.baseTiltX + w.vz * (0.35 + w.gust * 0.72) + flutter * 0.5;
        tmpDummy.position.set(s.x, 0.0, s.z);
        tmpDummy.rotation.set(bendX, s.yaw, bendZ);
        tmpDummy.scale.setScalar(s.scale);
        tmpDummy.updateMatrix();
        stalkInst.setMatrixAt(s.idx, tmpDummy.matrix);
        plumeInst.setMatrixAt(s.idx, tmpDummy.matrix);
      }
      stalkInst.instanceMatrix.needsUpdate = true;
      plumeInst.instanceMatrix.needsUpdate = true;
    }

    // 5. 御神木纸垂、银杏树冠与后缘竹林微风轻晃
    const gWind = simCtx.windAt(GARDEN.ginkgo.x, GARDEN.ginkgo.z);
    for (let i = 0; i < anims.shides.length; i++) {
      const sh = anims.shides[i];
      sh.pivot.rotation.x = 0.08 + gWind.strength * 0.38 + Math.sin(t * 3.4 + sh.phase) * (0.06 + gWind.gust * 0.14);
      sh.pivot.rotation.z = Math.cos(t * 2.7 + sh.phase) * (0.05 + gWind.gust * 0.12);
    }
    if (anims.ginkgoCanopy) {
      anims.ginkgoCanopy.rotation.z = -gWind.vx * 0.022 + Math.sin(t * 1.1) * 0.008;
      anims.ginkgoCanopy.rotation.x = gWind.vz * 0.022 + Math.cos(t * 0.9) * 0.006;
    }
    if (anims.bambooGrp) {
      const bWind = simCtx.windAt(-8.5, -11.5);
      anims.bambooGrp.rotation.z = -bWind.vx * 0.025 + Math.sin(t * 1.35) * 0.007;
    }
  }

  return { group, update };
}
