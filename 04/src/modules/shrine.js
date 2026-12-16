import * as THREE from 'three';
import { SHRINE, PLATEAU } from '../core/layout.js';
import { PALETTE, createToonMaterial, getSharedMaterials } from '../core/materials.js';
import { getTexture } from '../core/textures.js';
import { hash1D, createPRNG, clamp, lerp } from '../core/events.js';
import {
  makeMesh,
  getOutlineMaterial,
  mergeGeometriesSafe,
  createTaperedTube,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry,
} from '../core/geometry.js';

/**
 * 静态几何合批器：按 (material, castShadow, receiveShadow) 自动将同材质静件合并为单个 Draw Call，
 * 同时在局部空间正确生成描边网格并合批，消除描边偏移并大幅削减 Draw Calls。
 */
function createStaticBatcher() {
  const buckets = new Map();
  const sourceGeoms = new Set();
  const tmpMat = new THREE.Matrix4();
  const tmpCombinedParent = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const outlineMat = getOutlineMaterial(0x2b2234);

  function pushToBucket(material, geom, castShadow, receiveShadow, isOutline = false) {
    const key = `${material.uuid}_${castShadow ? 1 : 0}_${receiveShadow ? 1 : 0}_${isOutline ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material, castShadow, receiveShadow, isOutline, geoms: [] };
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
  } = {}) {
    sourceGeoms.add(geometry);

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
    pushToBucket(material, g, castShadow, receiveShadow, false);

    if (outline) {
      const og = geometry.clone();
      og.scale(outlineScale, outlineScale, outlineScale);
      og.applyMatrix4(tmpMat);
      pushToBucket(outlineMat, og, false, false, true);
    }
  }

  function scope(groupMatrix) {
    return {
      add(geometry, material, opts = {}) {
        if (groupMatrix) {
          if (opts.parentMatrix) {
            tmpCombinedParent.multiplyMatrices(groupMatrix, opts.parentMatrix);
            add(geometry, material, { ...opts, parentMatrix: tmpCombinedParent });
          } else {
            add(geometry, material, { ...opts, parentMatrix: groupMatrix });
          }
        } else {
          add(geometry, material, opts);
        }
      },
    };
  }

  function flush(targetGroup, namePrefix = 'ShrineBatch') {
    let idx = 0;
    for (const bucket of buckets.values()) {
      if (bucket.geoms.length === 0) continue;
      const merged = mergeGeometriesSafe(bucket.geoms);
      for (let i = 0; i < bucket.geoms.length; i++) {
        bucket.geoms[i].dispose();
      }
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.name = bucket.isOutline ? `${namePrefix}_Outline` : `${namePrefix}_${idx++}`;
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      if (bucket.isOutline) {
        mesh.userData.isOutline = true;
      }
      targetGroup.add(mesh);
    }
    buckets.clear();
    for (const geom of sourceGeoms) {
      geom.dispose();
    }
    sourceGeoms.clear();
  }

  return { add, scope, flush };
}

/**
 * 自包含 Canvas2D：绘制稻荷小祠赭黄织布竖排书法帜旗（交替书写「奉納」/「稲荷大明神」+ 朱红印章）
 */
function createInariBannerTexture(chars, seedOffset = 0) {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = createPRNG(20260921 + seedOffset * 97);

  // 1. 温暖赭黄和风麻布底色（微带上下自然染晕）
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#dfc07c');
  bg.addColorStop(0.32, '#edd59c');
  bg.addColorStop(0.75, '#e6c988');
  bg.addColorStop(1, '#d4af68');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 2. 细腻经纬织布肌理
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(148, 108, 48, 0.075)' : 'rgba(255, 246, 220, 0.065)';
    ctx.fillRect(0, y, w, 1.5);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(138, 98, 42, 0.055)' : 'rgba(255, 244, 212, 0.045)';
    ctx.fillRect(x, 0, 1.5, h);
  }
  for (let i = 0; i < 420; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(155, 114, 52, 0.06)' : 'rgba(252, 242, 214, 0.07)';
    ctx.fillRect(sx, sy, 2 + rand() * 5, 1.5);
  }

  // 3. 朱红传统旗边饰条（左杆缘宽边 + 右/底细镶边）与细金内线
  ctx.fillStyle = '#c43226';
  ctx.fillRect(0, 0, 18, h);
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(w - 10, 0, 10, h);
  ctx.fillRect(0, h - 14, w, 14);

  // 杆侧白布挂耳细节
  ctx.fillStyle = '#f6eedc';
  for (let ty = 44; ty < h - 40; ty += 96) {
    ctx.fillRect(2, ty, 12, 20);
  }

  // 典雅内框细线
  ctx.strokeStyle = 'rgba(182, 50, 36, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(26, 24, w - 44, h - 46);

  // 4. 顶部稻荷宝珠小纹章
  const crestX = w * 0.52;
  const crestY = 58;
  ctx.save();
  ctx.strokeStyle = '#b93124';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(crestX, crestY, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c9382a';
  ctx.beginPath();
  ctx.moveTo(crestX, crestY - 10);
  ctx.quadraticCurveTo(crestX + 10, crestY + 1, crestX, crestY + 10);
  ctx.quadraticCurveTo(crestX - 10, crestY + 1, crestX, crestY - 10);
  ctx.fill();
  ctx.restore();

  // 5. 竖排毛笔书法（浓墨主笔 + 飞白枯笔层次）
  const isShort = chars.length <= 2;
  const fontSize = isShort ? 92 : 58;
  const startY = isShort ? 175 : 124;
  const stepY = isShort ? 132 : 66;
  const textX = w * 0.53;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px "Noto Serif CJK JP", "Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", serif`;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cy = startY + i * stepY;
    const jitterX = (rand() - 0.5) * 3.0;

    // 淡墨晕边（模拟宣纸/麻布微洇）
    ctx.fillStyle = 'rgba(32, 24, 18, 0.22)';
    ctx.fillText(ch, textX + jitterX + 1.5, cy + 1.5);

    // 浓墨主字
    ctx.fillStyle = '#1b1613';
    ctx.fillText(ch, textX + jitterX, cy);

    // 轻微笔锋加厚
    ctx.strokeStyle = 'rgba(24, 19, 16, 0.45)';
    ctx.lineWidth = isShort ? 2.2 : 1.4;
    ctx.strokeText(ch, textX + jitterX - 0.6, cy + 0.5);
  }

  // 6. 细微朱红印章（落款于书法左下方）
  const sealX = isShort ? 56 : 50;
  const sealY = isShort ? 378 : 426;
  const sealS = 32;
  ctx.save();
  ctx.translate(sealX, sealY);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(196, 40, 32, 0.88)';
  ctx.fillRect(-sealS * 0.5, -sealS * 0.5, sealS, sealS);
  // 印章内框与白文篆意笔画
  ctx.strokeStyle = '#f2dfb4';
  ctx.lineWidth = 2;
  ctx.strokeRect(-sealS * 0.5 + 3.5, -sealS * 0.5 + 3.5, sealS - 7, sealS - 7);
  ctx.beginPath();
  ctx.moveTo(-4, -9);
  ctx.lineTo(-4, 9);
  ctx.moveTo(4, -9);
  ctx.lineTo(4, 9);
  ctx.moveTo(-8, -2);
  ctx.lineTo(8, -2);
  ctx.moveTo(-8, 4);
  ctx.lineTo(4, 4);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 构建折纸闪电状纸垂（Shide）几何体（以顶部挂点为原点，向下垂落）
 */
function createShideGeometry(scale = 1.0) {
  const s = new THREE.Shape();
  const w = 0.055 * scale;
  const h = 0.065 * scale;
  s.moveTo(-w * 0.45, 0);
  s.lineTo(w * 0.45, 0);
  s.lineTo(w * 0.65, -h);
  s.lineTo(w * 0.15, -h * 1.05);
  s.lineTo(w * 0.85, -h * 2.1);
  s.lineTo(w * 0.25, -h * 2.15);
  s.lineTo(w * 0.72, -h * 3.25);
  s.lineTo(-w * 0.12, -h * 3.15);
  s.lineTo(w * 0.18, -h * 2.25);
  s.lineTo(-w * 0.48, -h * 2.2);
  s.lineTo(-w * 0.08, -h * 1.15);
  s.lineTo(-w * 0.65, -h * 1.1);
  s.closePath();
  const geom = new THREE.ShapeGeometry(s, 1);
  return geom;
}

/**
 * 构建注连绳（中粗两头细、带自然下垂弧度与螺旋绞绳起伏）
 */
function createShimenawaGeometry(span, sag, maxRadius, minRadius, segments = 24, radialSegs = 8) {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const x = (u - 0.5) * span;
    const y = -Math.sin(u * Math.PI) * sag;
    pts.push(new THREE.Vector3(x, y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(segments, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, P);
    const bulge = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.72);
    const baseR = lerp(minRadius, maxRadius, bulge);
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const vr = j / radialSegs;
      const theta = vr * Math.PI * 2;
      const twistWave = 1.0 + 0.14 * Math.sin(theta * 2.0 + u * Math.PI * 10.0);
      const r = baseR * twistWave;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      N.x = cos * normal.x + sin * binormal.x;
      N.y = cos * normal.y + sin * binormal.y;
      N.z = cos * normal.z + sin * binormal.z;
      N.normalize();

      v.copy(P).addScaledVector(N, r);
      positions.push(v.x, v.y, v.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(vr, u);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建上翘笠木（Kasagi）/ 岛木（Shimaki）几何体：沿 X 方向两端优美上扬
 */
function createCurvedKasagiGeometry(width, height, depth, lift, segments = 20) {
  const geom = new THREE.BoxGeometry(width, height, depth, segments, 1, 1);
  const pos = geom.attributes.position;
  const halfW = width * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.abs(x) / halfW;
    const curveY = Math.pow(u, 2.4) * lift;
    const topExpand = y > 0 ? 1.0 + u * 0.045 : 1.0 - u * 0.035;
    pos.setX(i, x * topExpand);
    pos.setY(i, y + curveY);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建带中央踩踏微凹的石阶几何体
 */
function createWornStepGeometry(width, height, depth) {
  const geom = new THREE.BoxGeometry(width, height, depth, 14, 1, 3);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0) {
      const nx = x / (width * 0.5);
      const dip = Math.exp(-nx * nx * 3.4) * 0.026;
      const frontWear = z > depth * 0.2 ? 0.008 : 0.0;
      pos.setY(i, y - dip - frontWear);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建弧形流造/切妻屋顶单侧曲面（沿 Z 为坡向，沿 X 为屋脊向）
 */
function createCurvedRoofSlope(width, slopeLen, dropY, sag, thickness = 0.09, segX = 8, segZ = 12) {
  const geom = new THREE.BoxGeometry(width, thickness, slopeLen, segX, 1, segZ);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = Math.max(0, Math.min(1, (z + slopeLen * 0.5) / slopeLen));
    const curveY = -u * dropY - Math.sin(u * Math.PI) * sag;
    const nx = Math.abs(x) / (width * 0.5);
    const cornerLift = Math.pow(nx, 2.6) * Math.pow(u, 1.8) * 0.14;
    pos.setY(i, y + curveY + cornerLift);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * 构建五角屋顶形绘马几何体
 */
function createEmaGeometry(w = 0.22, h = 0.16, d = 0.018) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.5, -h * 0.5);
  s.lineTo(w * 0.5, -h * 0.5);
  s.lineTo(w * 0.5, h * 0.2);
  s.lineTo(0, h * 0.5);
  s.lineTo(-w * 0.5, h * 0.2);
  s.closePath();
  const geom = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  geom.translate(0, 0, -d * 0.5);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + w * 0.5) / w;
    const v = (pos.getY(i) + h * 0.5) / h;
    uv.setXY(i, clamp(u, 0, 1), clamp(v, 0, 1));
  }
  return geom;
}

/**
 * 构建模块主入口：神社建筑群、参道石阶与稻荷小祠
 */
export function createShrineModule() {
  const root = new THREE.Group();
  root.name = 'ShrineModule';
  const staticBatch = createStaticBatcher();

  const shared = getSharedMaterials();

  // 稻荷小祠书法帜旗纹理（交替「奉納」/「稲荷大明神」配朱红印章）
  const inariTexHono = createInariBannerTexture('奉納', 0);
  const inariTexMyojin = createInariBannerTexture('稲荷大明神', 1);

  // 专属三渲二材质
  const mats = {
    vermilion: shared.vermilion,
    vermilionAged: shared.vermilionAged,
    toriiBlack: createToonMaterial({ color: 0x222027, rimStrength: 0.28 }),
    rope: createToonMaterial({ color: 0xc9b078, rimStrength: 0.25 }),
    ropeDark: createToonMaterial({ color: 0x9c8252, rimStrength: 0.2 }),
    shidePaper: createToonMaterial({
      color: 0xfaf6ec,
      side: THREE.DoubleSide,
      rimStrength: 0.3,
      subsurface: 0.22,
    }),
    plaqueFace: createToonMaterial({ map: getTexture('toriiPlaque'), rimStrength: 0.25 }),
    stonePillarFace: createToonMaterial({ map: getTexture('stonePillarText'), rimStrength: 0.22 }),
    stoneLight: createToonMaterial({ color: 0xadaaa2, rimStrength: 0.26 }),
    stoneMossy: createToonMaterial({ color: 0x878d7c, rimStrength: 0.24 }),
    stoneWet: createToonMaterial({ color: 0x626568, rimStrength: 0.38 }),
    lanternGlow: createToonMaterial({
      color: 0xffe49e,
      emissive: 0xffb347,
      emissiveIntensity: 0.65,
      rimStrength: 0.15,
    }),
    paperLanternRed: createToonMaterial({
      color: 0xe24234,
      emissive: 0xff7c38,
      emissiveIntensity: 0.35,
      rimStrength: 0.3,
    }),
    paperLanternWhite: createToonMaterial({
      color: 0xfbf4e4,
      emissive: 0xffcf7a,
      emissiveIntensity: 0.42,
      rimStrength: 0.25,
    }),
    clearWater: createToonMaterial({
      color: 0x5cc5e8,
      transparent: true,
      opacity: 0.78,
      rimStrength: 0.55,
      causticsWeight: 0.5,
      side: THREE.DoubleSide,
    }),
    waterFoam: createToonMaterial({
      color: 0xeef9ff,
      transparent: true,
      opacity: 0.76,
      rimStrength: 0.2,
      side: THREE.DoubleSide,
    }),
    mirrorSilver: createToonMaterial({
      color: 0xf2f7ff,
      emissive: 0x9ec0e6,
      emissiveIntensity: 0.32,
      rimStrength: 0.92,
    }),
    goldAccent: createToonMaterial({
      color: 0xe6bc55,
      emissive: 0x4a340b,
      emissiveIntensity: 0.18,
      rimStrength: 0.72,
    }),
    emaFace: createToonMaterial({
      map: getTexture('emaStar'),
      rimStrength: 0.26,
    }),
    sakeBarrelSide: createToonMaterial({
      map: getTexture('sakeBarrel'),
      rimStrength: 0.28,
    }),
    sakeWoodTop: createToonMaterial({ color: 0xd9c39b, rimStrength: 0.22 }),
    redCord: createToonMaterial({ color: 0xcf2b28, rimStrength: 0.28 }),
    whiteCord: createToonMaterial({ color: 0xf5efe2, rimStrength: 0.22 }),
    inariFlagHono: createToonMaterial({
      color: 0xffffff,
      map: inariTexHono,
      emissive: 0xffd296,
      emissiveIntensity: 0.0,
      side: THREE.DoubleSide,
      rimStrength: 0.32,
      subsurface: 0.34,
    }),
    inariFlagMyojin: createToonMaterial({
      color: 0xffffff,
      map: inariTexMyojin,
      emissive: 0xffd296,
      emissiveIntensity: 0.0,
      side: THREE.DoubleSide,
      rimStrength: 0.32,
      subsurface: 0.34,
    }),
    offeringOrange: createToonMaterial({ color: 0xf07824, rimStrength: 0.42 }),
    offeringTofu: createToonMaterial({ color: 0xd99b43, rimStrength: 0.3 }),
    flowerInstMat: createToonMaterial({
      color: 0xffffff,
      rimStrength: 0.4,
      subsurface: 0.3,
    }),
    mapleRed: createToonMaterial({
      color: PALETTE.mapleDeep,
      side: THREE.DoubleSide,
      rimStrength: 0.42,
      subsurface: 0.32,
    }),
    mapleOrange: createToonMaterial({
      color: PALETTE.mapleOrange,
      side: THREE.DoubleSide,
      rimStrength: 0.42,
      subsurface: 0.32,
    }),
    ginkgoGold: createToonMaterial({
      color: PALETTE.ginkgoGold,
      side: THREE.DoubleSide,
      rimStrength: 0.45,
      subsurface: 0.32,
    }),
    bellMote: new THREE.MeshBasicMaterial({
      color: 0xffe596,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };

  // 动态对象注册表（在 update(simCtx) 中统一驱动）
  const animatedShides = [];
  const animatedLanterns = [];
  const animatedEmaItems = [];
  let emaPlaqueInst = null;
  let emaCordInst = null;
  const animatedOmikujiItems = [];
  let omikujiInst = null;
  const animatedFlags = [];
  const animatedFlowerItems = [];
  let flowerPetalsInst = null;
  let flowerCentersInst = null;
  const ripples = [];
  let bellRopePivot = null;
  let bellMotesInst = null;
  const bellMoteData = [];
  let waterStreamMesh = null;
  let overflowStreamMesh = null;
  mats.inariFlagHono.emissiveMap = inariTexHono;
  mats.inariFlagMyojin.emissiveMap = inariTexMyojin;

  let hondenInnerLight = null;
  let inariFillLight = null;

  // 收集落叶与青苔实例变换矩阵（用于 InstancedMesh）
  const mapleRedTransforms = [];
  const mapleOrangeTransforms = [];
  const ginkgoTransforms = [];
  const mossTransforms = [];

  const dummy = new THREE.Object3D();
  const childDummy = new THREE.Object3D();
  const tmpParentMat = new THREE.Matrix4();
  const tmpChildMat = new THREE.Matrix4();

  function addLeafInstance(type, x, y, z, scale = 1.0, rotY = 0, tiltX = 0, tiltZ = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tiltX, rotY, tiltZ);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    const m = dummy.matrix.clone();
    if (type === 0) mapleRedTransforms.push(m);
    else if (type === 1) mapleOrangeTransforms.push(m);
    else ginkgoTransforms.push(m);
  }

  function addMossClump(x, y, z, sx, sy, sz, rotY = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mossTransforms.push(dummy.matrix.clone());
  }

  // =========================================================================
  // 1. 朱红大鸟居 + 社名石柱 + 14 级参道石阶 + 3 对石灯笼 + 7 盏纸提灯
  // =========================================================================

  /** 1.1 朱红明神鸟居 */
  function buildMainTorii() {
    const cfg = SHRINE.torii;
    const g = new THREE.Group();
    g.name = 'MainTorii';
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.updateMatrix();

    const batch = staticBatch.scope(g.matrix);
    const halfSpan = cfg.pillarSpan * 0.5;
    const pillarH = 4.25;
    const tilt = 0.032;

    const nemakiBaseGeom = new THREE.CylinderGeometry(0.30, 0.38, 0.34, 14);
    const nemakiCollarGeom = new THREE.CylinderGeometry(0.245, 0.27, 0.42, 14);
    const pillarGeom = new THREE.CylinderGeometry(0.185, 0.215, pillarH, 16);
    const agedRingGeom = new THREE.CylinderGeometry(0.208, 0.214, 0.85, 16);
    const daiwaGeom = new THREE.CylinderGeometry(0.22, 0.21, 0.14, 14);
    const wedgeGeom = new THREE.BoxGeometry(0.14, 0.28, 0.34);

    for (const side of [-1, 1]) {
      const px = side * halfSpan;
      batch.add(nemakiBaseGeom, mats.toriiBlack, { position: [px, 0.17, 0], outline: true, outlineScale: 1.03 });
      batch.add(nemakiCollarGeom, mats.toriiBlack, { position: [px - side * 0.015, 0.52, 0] });
      batch.add(pillarGeom, mats.vermilion, {
        position: [px - side * 0.065, pillarH * 0.5 + 0.2, 0],
        rotation: [0, 0, side * tilt],
        outline: true,
        outlineScale: 1.028,
      });
      batch.add(agedRingGeom, mats.vermilionAged, {
        position: [px - side * 0.03, 1.15, 0],
        rotation: [0, 0, side * tilt],
      });
      batch.add(daiwaGeom, mats.toriiBlack, { position: [px - side * 0.13, 4.30, 0] });
      batch.add(wedgeGeom, mats.toriiBlack, { position: [px - side * 0.105, 3.55, 0] });
    }

    batch.add(new THREE.BoxGeometry(4.56, 0.22, 0.18), mats.vermilion, {
      position: [0, 3.55, 0],
      outline: true,
      outlineScale: 1.024,
    });
    batch.add(createCurvedKasagiGeometry(4.82, 0.16, 0.26, 0.26, 20), mats.vermilion, {
      position: [0, 4.38, 0],
      outline: true,
      outlineScale: 1.022,
    });
    batch.add(createCurvedKasagiGeometry(cfg.width, 0.20, 0.38, 0.32, 22), mats.toriiBlack, {
      position: [0, 4.54, 0],
      outline: true,
      outlineScale: 1.022,
    });
    batch.add(new THREE.BoxGeometry(0.22, 0.78, 0.18), mats.vermilion, { position: [0, 3.96, 0] });

    // 黑底金字匾额
    const plaqueMat = new THREE.Matrix4().compose(
      new THREE.Vector3(0, 3.96, 0.15),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    batch.add(new THREE.BoxGeometry(0.62, 0.90, 0.08), mats.toriiBlack, {
      parentMatrix: plaqueMat,
      outline: true,
      outlineScale: 1.03,
    });
    batch.add(new THREE.PlaneGeometry(0.54, 0.82), mats.plaqueFace, {
      position: [0, 0, 0.043],
      parentMatrix: plaqueMat,
      castShadow: false,
    });

    // 贯木下挂注连绳
    const shimeSpan = cfg.pillarSpan - 0.34;
    const shimeSag = 0.24;
    batch.add(createShimenawaGeometry(shimeSpan, shimeSag, 0.095, 0.038, 24, 8), mats.rope, {
      position: [0, 3.40, 0.08],
      outline: true,
      outlineScale: 1.035,
    });


    // 4 张折纸纸垂（随阵风摆动，细小纸件关闭 castShadow）
    const shideGeom = createShideGeometry(1.18);
    const shideUs = [0.22, 0.40, 0.60, 0.78];
    shideUs.forEach((u, idx) => {
      const sx = (u - 0.5) * shimeSpan;
      const sy = 3.40 - Math.sin(u * Math.PI) * shimeSag - 0.06;
      const pivot = new THREE.Group();
      pivot.position.set(sx, sy, 0.10);
      const mesh = makeMesh(shideGeom, mats.shidePaper, { castShadow: false });
      pivot.add(mesh);
      g.add(pivot);
      animatedShides.push({
        pivot,
        wx: cfg.x + sx,
        wz: cfg.z,
        phase: idx * 1.15 + 0.3,
        amp: 1.0,
      });
    });

    for (const side of [-1, 1]) {
      addMossClump(cfg.x + side * halfSpan + side * 0.24, 0.05, cfg.z + 0.18, 0.22, 0.08, 0.18, side * 0.5);
      addLeafInstance(0, cfg.x + side * 1.5, 4.74, cfg.z, 1.0, side * 0.8, 0.1, side * 0.15);
    }

    root.add(g);
  }

  /** 1.2 社名石柱 */
  function buildStonePillar() {
    const cfg = SHRINE.stonePillar;
    const pillarMat = new THREE.Matrix4().makeTranslation(cfg.x, cfg.y, cfg.z);
    const batch = staticBatch.scope(pillarMat);
    batch.add(new THREE.BoxGeometry(0.76, 0.18, 0.76), shared.stoneDark, { position: [0, 0.09, 0] });
    batch.add(new THREE.BoxGeometry(0.56, 0.16, 0.56), shared.stone, { position: [0, 0.26, 0] });
    batch.add(new THREE.BoxGeometry(0.38, 2.08, 0.38), mats.stoneLight, {
      position: [0, 1.38, 0],
      outline: true,
      outlineScale: 1.028,
    });

    const chamferGeom = new THREE.BoxGeometry(0.05, 2.06, 0.05);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        batch.add(chamferGeom, shared.stone, {
          position: [sx * 0.175, 1.38, sz * 0.175],
          rotation: [0, Math.PI / 4, 0],
        });
      }
    }

    batch.add(new THREE.ConeGeometry(0.28, 0.16, 4), mats.stoneLight, {
      position: [0, 2.50, 0],
      rotation: [0, Math.PI / 4, 0],
      outline: true,
      outlineScale: 1.03,
    });
    batch.add(new THREE.PlaneGeometry(0.33, 1.78), mats.stonePillarFace, {
      position: [0, 1.40, 0.193],
      castShadow: false,
    });

    addMossClump(cfg.x - 0.25, 0.08, cfg.z + 0.26, 0.20, 0.08, 0.16, 0.4);
    addMossClump(cfg.x + 0.22, 0.18, cfg.z - 0.22, 0.16, 0.07, 0.14, 1.2);
  }

  /** 1.3 14 级石阶参道 + 中段缓步平台 + 两侧砌石护坡（合批静态构件） */
  function buildStoneSteps() {
    const cfg = SHRINE.steps;
    const batch = staticBatch;
    const treadH = 0.075;
    const treadD = 0.54;
    const stepGeomLower = createWornStepGeometry(cfg.width, treadH, treadD);
    const stepH = 0.20;
    const stepD = 0.50;
    const riserH = stepH + 0.04;
    const riserD = stepD - 0.04;
    const riserGeom = new THREE.BoxGeometry(cfg.width - 0.06, riserH, riserD);

    // 底部实心斜坡防透空衬底
    batch.add(new THREE.BoxGeometry(cfg.width - 0.14, 0.55, 3.6), shared.stoneDark, {
      position: [cfg.x, 0.10, 1.85],
      rotation: [0.38, 0, 0],
      castShadow: false,
    });
    batch.add(new THREE.BoxGeometry(cfg.width - 0.14, 0.55, 3.8), shared.stoneDark, {
      position: [cfg.x, 1.42, -3.05],
      rotation: [0.38, 0, 0],
      castShadow: false,
    });

    // 下 7 级石阶
    for (let i = 0; i < 7; i++) {
      const topY = (i + 1) * stepH;
      const cz = cfg.zBottom - (i + 0.5) * stepD;
      const mat = i % 2 === 0 ? shared.stone : mats.stoneLight;
      batch.add(stepGeomLower, mat, { position: [cfg.x, topY - treadH * 0.5, cz] });
      batch.add(riserGeom, shared.stoneDark, {
        position: [cfg.x, topY - 0.06 - riserH * 0.5, cz],
        castShadow: false,
      });

      for (const side of [-1, 1]) {
        if (hash1D(i * 7 + (side > 0 ? 1 : 0), 11) > 0.35) {
          addMossClump(
            cfg.x + side * (cfg.width * 0.5 - 0.16),
            topY + 0.01,
            cz + (hash1D(i, 19) - 0.5) * 0.25,
            0.18 + hash1D(i, 23) * 0.12,
            0.055,
            0.14 + hash1D(i, 29) * 0.1,
            hash1D(i, 31) * Math.PI
          );
        }
        const leafCount = 1 + Math.floor(hash1D(i * 3 + side, 41) * 2);
        for (let k = 0; k < leafCount; k++) {
          const lx = cfg.x + side * (0.45 + hash1D(i * 11 + k, 43) * 0.85);
          const lz = cz + (hash1D(i * 13 + k, 47) - 0.5) * 0.36;
          addLeafInstance(
            (i + k) % 3,
            lx,
            topY + 0.012,
            lz,
            0.85 + hash1D(i + k, 53) * 0.45,
            hash1D(i * 5 + k, 59) * Math.PI * 2
          );
        }
      }
    }

    // 中段缓步平台
    const midDepth = cfg.zMidStart - cfg.zMidEnd;
    const midCenterZ = (cfg.zMidStart + cfg.zMidEnd) * 0.5;
    batch.add(new THREE.BoxGeometry(cfg.width, cfg.midY, midDepth), shared.stone, {
      position: [cfg.x, cfg.midY * 0.5, midCenterZ],
    });
    const slabGeom = new THREE.BoxGeometry(cfg.width - 0.14, 0.05, 0.40);
    for (let p = 0; p < 3; p++) {
      batch.add(slabGeom, p === 1 ? mats.stoneLight : shared.stone, {
        position: [cfg.x, cfg.midY + 0.01, cfg.zMidStart - 0.25 - p * 0.45],
        castShadow: false,
      });
    }

    // 上 7 级石阶
    for (let i = 0; i < 7; i++) {
      const topY = cfg.midY + (i + 1) * stepH;
      const cz = cfg.zMidEnd - (i + 0.5) * stepD;
      const mat = i % 2 === 0 ? mats.stoneLight : shared.stone;
      batch.add(stepGeomLower, mat, { position: [cfg.x, topY - treadH * 0.5, cz] });
      batch.add(riserGeom, shared.stoneDark, {
        position: [cfg.x, topY - 0.06 - riserH * 0.5, cz],
        castShadow: false,
      });

      for (const side of [-1, 1]) {
        if (hash1D(i * 9 + (side > 0 ? 2 : 0), 61) > 0.32) {
          addMossClump(
            cfg.x + side * (cfg.width * 0.5 - 0.15),
            topY + 0.01,
            cz + (hash1D(i, 67) - 0.5) * 0.24,
            0.16 + hash1D(i, 71) * 0.12,
            0.055,
            0.14 + hash1D(i, 73) * 0.1,
            hash1D(i, 79) * Math.PI
          );
        }
        const leafCount = 1 + Math.floor(hash1D(i * 5 + side, 83) * 2);
        for (let k = 0; k < leafCount; k++) {
          const lx = cfg.x + side * (0.4 + hash1D(i * 7 + k, 89) * 0.9);
          const lz = cz + (hash1D(i * 11 + k, 97) - 0.5) * 0.34;
          addLeafInstance(
            (i + k + 1) % 3,
            lx,
            topY + 0.012,
            lz,
            0.8 + hash1D(i + k, 101) * 0.45,
            hash1D(i * 3 + k, 103) * Math.PI * 2
          );
        }
      }
    }

    // 顶段过渡压顶石
    batch.add(new THREE.BoxGeometry(cfg.width + 0.12, 0.16, 0.52), mats.stoneLight, {
      position: [cfg.x, cfg.topY - 0.07, -5.04],
    });

    // 两侧砌石护坡
    const wallSegments = 10;
    const zTotalStart = cfg.zBottom + 0.15;
    const zTotalEnd = -5.20;
    const segLen = (zTotalStart - zTotalEnd) / wallSegments;
    const copingGeom = new THREE.BoxGeometry(0.46, 0.10, segLen + 0.06);
    const unitWallGeom = new THREE.BoxGeometry(0.40, 1.0, segLen + 0.04);

    for (const side of [-1, 1]) {
      const wx = cfg.x + side * (cfg.width * 0.5 + 0.20);
      for (let s = 0; s < wallSegments; s++) {
        const cz = zTotalStart - (s + 0.5) * segLen;
        const frac = (s + 0.7) / wallSegments;
        const wallH = clamp(0.42 + frac * 2.75, 0.45, 3.12);
        batch.add(unitWallGeom, s % 2 === 0 ? shared.stoneDark : mats.stoneMossy, {
          position: [wx, wallH * 0.5, cz],
          scale: [1, wallH, 1],
        });
        batch.add(copingGeom, shared.stone, { position: [wx, wallH + 0.04, cz] });

        if (s % 2 === 0) {
          addMossClump(wx + side * 0.06, wallH + 0.10, cz, 0.22, 0.06, 0.28, s * 0.7);
        }
      }
    }


  }

  /** 1.4 3 对石灯笼（合批静件 + 共享自发光灯芯） */
  function buildStoneLanterns() {
    const batch = staticBatch;

    const baseGeom = new THREE.CylinderGeometry(0.32, 0.38, 0.16, 6);
    const lotusGeom = new THREE.CylinderGeometry(0.22, 0.30, 0.14, 6);
    const shaftGeom = new THREE.CylinderGeometry(0.115, 0.135, 0.72, 10);
    const midGeom = new THREE.CylinderGeometry(0.30, 0.18, 0.16, 6);
    const postGeom = new THREE.BoxGeometry(0.055, 0.34, 0.055);
    const glowGeom = new THREE.BoxGeometry(0.18, 0.24, 0.18);
    const roofGeom = new THREE.ConeGeometry(0.46, 0.28, 6);
    const jewelBallGeom = new THREE.SphereGeometry(0.08, 8, 6);
    const jewelTipGeom = new THREE.ConeGeometry(0.05, 0.10, 6);
    const plinthCapGeom = new THREE.BoxGeometry(1.00, 0.10, 1.00);
    const unitPlinthGeom = new THREE.BoxGeometry(0.92, 1.0, 0.92);

    function addSingleLantern(x, y, z, idx) {
      const pm = new THREE.Matrix4().makeTranslation(x, y, z);

      if (y > 0.1) {
        const plinthH = y + 0.05;
        batch.add(unitPlinthGeom, shared.stoneDark, {
          position: [0, -plinthH * 0.5 + 0.02, 0],
          scale: [1, plinthH, 1],
          parentMatrix: pm,
        });
        batch.add(plinthCapGeom, shared.stone, { position: [0, -0.02, 0], parentMatrix: pm });
      }

      batch.add(baseGeom, shared.stoneDark, { position: [0, 0.08, 0], parentMatrix: pm });
      batch.add(lotusGeom, shared.stone, { position: [0, 0.23, 0], parentMatrix: pm });
      batch.add(shaftGeom, mats.stoneLight, {
        position: [0, 0.66, 0],
        outline: true,
        outlineScale: 1.035,
        parentMatrix: pm,
      });
      batch.add(midGeom, shared.stone, { position: [0, 1.10, 0], parentMatrix: pm });

      const fireY = 1.35;
      for (let c = 0; c < 4; c++) {
        const a = (c * Math.PI) / 2 + Math.PI / 4;
        batch.add(postGeom, shared.stone, {
          position: [Math.cos(a) * 0.17, fireY, Math.sin(a) * 0.17],
          castShadow: false,
          parentMatrix: pm,
        });
      }
      batch.add(glowGeom, mats.lanternGlow, {
        position: [0, fireY, 0],
        castShadow: false,
        receiveShadow: false,
        parentMatrix: pm,
      });

      batch.add(roofGeom, shared.stoneDark, {
        position: [0, 1.66, 0],
        outline: true,
        outlineScale: 1.03,
        parentMatrix: pm,
      });
      batch.add(jewelBallGeom, shared.stone, { position: [0, 1.84, 0], castShadow: false, parentMatrix: pm });
      batch.add(jewelTipGeom, shared.stone, { position: [0, 1.92, 0], castShadow: false, parentMatrix: pm });

      addMossClump(x + 0.12, y + 1.66, z - 0.08, 0.18, 0.06, 0.16, idx * 1.3);
      addLeafInstance(idx % 3, x - 0.14, y + 1.65, z + 0.12, 0.9, idx * 2.1, 0.25, -0.2);
      addLeafInstance((idx + 1) % 3, x + 0.08, y + 1.68, z + 0.15, 0.85, idx * 1.4, 0.2, 0.18);
    }

    SHRINE.lanternPairs.forEach((pair, idx) => {
      addSingleLantern(pair.xL, pair.y, pair.z, idx * 2);
      addSingleLantern(pair.xR, pair.y, pair.z, idx * 2 + 1);
    });


  }

  /** 1.5 参道上方横拉悬链线与 7 盏红白纸提灯 */
  function buildPaperLanternString() {
    const g = new THREE.Group();
    g.name = 'PaperLanternString';
    const batch = staticBatch;

    const stringZ = 1.95;
    const xL = 6.55;
    const xR = 11.45;
    const topY = 4.25;

    const poleGeom = new THREE.CylinderGeometry(0.065, 0.085, topY, 10);
    const capTopGeom = new THREE.CylinderGeometry(0.09, 0.09, 0.12, 10);
    for (const px of [xL, xR]) {
      batch.add(poleGeom, shared.darkWood, {
        position: [px, topY * 0.5, stringZ],
        outline: true,
        outlineScale: 1.04,
      });
      batch.add(capTopGeom, mats.vermilion, { position: [px, topY + 0.05, stringZ] });
    }

    const sag = 0.52;
    const ropePts = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const x = lerp(xL, xR, u);
      const y = topY - 0.10 - Math.sin(u * Math.PI) * sag;
      ropePts.push(new THREE.Vector3(x, y, stringZ));
    }
    batch.add(createTaperedTube(ropePts, 0.018, 0.018, 24, 6), mats.toriiBlack, { castShadow: false });

    // 7 盏红白纸提灯（每盏内部静件按材质合并，降低每盏 Draw Call）
    const count = 7;
    const bodyGeom = new THREE.SphereGeometry(0.17, 12, 10);
    bodyGeom.scale(1.0, 1.28, 1.0);
    const bandGeom = new THREE.CylinderGeometry(0.168, 0.168, 0.13, 12, 1, true);
    const blackParts = [
      new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5).translate(0, -0.07, 0),
      new THREE.CylinderGeometry(0.09, 0.11, 0.04, 10).translate(0, -0.14, 0),
      new THREE.CylinderGeometry(0.09, 0.11, 0.04, 10).translate(0, -0.54, 0),
    ];
    const mergedBlackCapsGeom = mergeGeometriesSafe(blackParts);
    blackParts.forEach((p) => p.dispose());
    const tasselGeom = new THREE.ConeGeometry(0.025, 0.10, 6);

    for (let i = 0; i < count; i++) {
      const u = (i + 1) / (count + 1);
      const lx = lerp(xL, xR, u);
      const ly = topY - 0.10 - Math.sin(u * Math.PI) * sag;

      const pivot = new THREE.Group();
      pivot.position.set(lx, ly, stringZ);

      const isRedPrimary = i % 2 === 0;
      const mainMat = isRedPrimary ? mats.paperLanternRed : mats.paperLanternWhite;
      const bandMat = isRedPrimary ? mats.paperLanternWhite : mats.paperLanternRed;

      const body = makeMesh(bodyGeom, mainMat, {
        position: [0, -0.34, 0],
        outline: true,
        outlineScale: 1.04,
      });
      const band = makeMesh(bandGeom, bandMat, {
        position: [0, -0.34, 0],
        castShadow: false,
      });
      const caps = makeMesh(mergedBlackCapsGeom, mats.toriiBlack, { castShadow: false });
      const tassel = makeMesh(tasselGeom, mats.redCord, {
        position: [0, -0.61, 0],
        castShadow: false,
      });

      pivot.add(body, band, caps, tassel);
      g.add(pivot);

      animatedLanterns.push({
        pivot,
        wx: lx,
        wz: stringZ,
        phase: i * 0.85,
      });
    }

    root.add(g);
  }

  // =========================================================================
  // 2. 手水舍 (+3.60, 2.80, -6.40) + 花手水 + 溢水石槽连接瀑布口 (+2.70, 2.80, -5.20)
  // =========================================================================

  function buildChozuya() {
    const cfg = SHRINE.chozuya;
    const g = new THREE.Group();
    g.name = 'Chozuya';
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.updateMatrix();

    const batch = staticBatch.scope(g.matrix);

    // 地面石板垫台
    batch.add(new THREE.BoxGeometry(2.35, 0.08, 1.85), shared.stone, { position: [0, 0.04, 0] });

    // 4 根木柱与础石
    const pxSpan = 0.88;
    const pzSpan = 0.64;
    const colH = 1.98;
    const footingGeom = new THREE.CylinderGeometry(0.11, 0.14, 0.12, 8);
    const colGeom = new THREE.BoxGeometry(0.13, colH, 0.13);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        batch.add(footingGeom, shared.stoneDark, { position: [sx * pxSpan, 0.12, sz * pzSpan] });
        batch.add(colGeom, shared.darkWood, {
          position: [sx * pxSpan, 0.16 + colH * 0.5, sz * pzSpan],
          outline: true,
          outlineScale: 1.035,
        });
      }
    }

    // 顶部四围木梁
    const beamXGeom = new THREE.BoxGeometry(2.05, 0.14, 0.14);
    const beamZGeom = new THREE.BoxGeometry(0.14, 0.14, 1.56);
    batch.add(beamXGeom, shared.darkWood, { position: [0, 2.08, pzSpan] });
    batch.add(beamXGeom, shared.darkWood, { position: [0, 2.08, -pzSpan] });
    batch.add(beamZGeom, shared.darkWood, { position: [pxSpan, 2.08, 0] });
    batch.add(beamZGeom, shared.darkWood, { position: [-pxSpan, 2.08, 0] });

    // 山墙三角形木封板
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-0.76, 0);
    gableShape.lineTo(0.76, 0);
    gableShape.lineTo(0, 0.56);
    gableShape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(gableShape, { depth: 0.08, bevelEnabled: false });
    gableGeom.rotateY(Math.PI / 2);
    batch.add(gableGeom, shared.warmWood, { position: [-pxSpan - 0.04, 2.12, 0] });
    batch.add(gableGeom, shared.warmWood, { position: [pxSpan - 0.04, 2.12, 0] });

    // 切妻灰瓦小屋顶
    const slopeGeom = createCurvedRoofSlope(2.68, 1.25, 0.56, 0.06, 0.08, 6, 8);
    batch.add(slopeGeom, shared.roofTile, {
      position: [0, 2.74, 0.58],
      outline: true,
      outlineScale: 1.022,
    });
    batch.add(slopeGeom, shared.roofTile, {
      position: [0, 2.74, -0.58],
      rotation: [0, Math.PI, 0],
      outline: true,
      outlineScale: 1.022,
    });
    batch.add(new THREE.BoxGeometry(2.74, 0.14, 0.18), shared.roofTile, { position: [0, 2.78, 0] });
    const endTileGeom = new THREE.BoxGeometry(0.12, 0.24, 0.22);
    for (const sx of [-1, 1]) {
      batch.add(endTileGeom, shared.stoneDark, { position: [sx * 1.36, 2.84, 0] });
    }

    // 凿石长方水盆
    const basinY = 0.24;
    const basinW = 1.24;
    const basinD = 0.74;
    const basinH = 0.56;
    const wallT = 0.11;

    const legGeom = new THREE.BoxGeometry(0.24, 0.20, 0.62);
    batch.add(legGeom, shared.stoneDark, { position: [-0.42, 0.16, 0] });
    batch.add(legGeom, shared.stoneDark, { position: [0.42, 0.16, 0] });
    batch.add(new THREE.BoxGeometry(basinW, 0.14, basinD), mats.stoneWet, { position: [0, basinY + 0.07, 0] });
    batch.add(new THREE.BoxGeometry(basinW, basinH, wallT), shared.stone, {
      position: [0, basinY + basinH * 0.5, basinD * 0.5 - wallT * 0.5],
      outline: true,
      outlineScale: 1.025,
    });
    batch.add(new THREE.BoxGeometry(basinW, basinH, wallT), shared.stone, {
      position: [0, basinY + basinH * 0.5, -basinD * 0.5 + wallT * 0.5],
    });
    batch.add(new THREE.BoxGeometry(wallT, basinH, basinD - wallT * 2), shared.stone, {
      position: [basinW * 0.5 - wallT * 0.5, basinY + basinH * 0.5, 0],
    });
    batch.add(new THREE.BoxGeometry(wallT, basinH - 0.06, basinD - wallT * 2), mats.stoneWet, {
      position: [-basinW * 0.5 + wallT * 0.5, basinY + (basinH - 0.06) * 0.5, 0],
    });

    const waterY = basinY + basinH - 0.06;

    // 青竹水管
    const pipeX = 0.76;
    batch.add(new THREE.CylinderGeometry(0.042, 0.048, 1.10, 10), shared.bamboo, {
      position: [pipeX, 0.62, 0],
      outline: true,
      outlineScale: 1.05,
    });
    batch.add(new THREE.CylinderGeometry(0.032, 0.038, 0.56, 10), shared.bamboo, {
      position: [pipeX - 0.25, 1.12, 0],
      rotation: [0, 0, Math.PI / 2 + 0.08],
      outline: true,
      outlineScale: 1.05,
    });
    batch.add(new THREE.TorusGeometry(0.04, 0.008, 6, 10), shared.bambooDry, {
      position: [pipeX - 0.16, 1.13, 0],
      rotation: [0, Math.PI / 2, 0],
      castShadow: false,
    });

    // 盆沿竹架横放 3 把木勺（柄杓）
    const rackBarGeom = new THREE.CylinderGeometry(0.018, 0.018, basinW + 0.12, 8);
    for (const bz of [-0.26, 0.26]) {
      batch.add(rackBarGeom, shared.bamboo, {
        position: [0, basinY + basinH + 0.02, bz],
        rotation: [0, 0, Math.PI / 2],
        castShadow: false,
      });
    }
    const ladleHandleGeom = new THREE.CylinderGeometry(0.011, 0.011, 0.58, 6);
    const ladleCupGeom = new THREE.CylinderGeometry(0.048, 0.044, 0.068, 10);
    const ladleXs = [-0.36, -0.06, 0.24];
    ladleXs.forEach((lx, idx) => {
      const lm = new THREE.Matrix4().compose(
        new THREE.Vector3(lx, basinY + basinH + 0.055, 0.02),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (idx - 1) * 0.06, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      batch.add(ladleHandleGeom, shared.bambooDry, {
        position: [0, 0, 0.08],
        rotation: [Math.PI / 2, 0, 0],
        castShadow: false,
        parentMatrix: lm,
      });
      batch.add(ladleCupGeom, shared.warmWood, {
        position: [0, 0.012, -0.22],
        outline: true,
        outlineScale: 1.05,
        castShadow: false,
        parentMatrix: lm,
      });
    });

    // 溢水口与凿石浅槽
    const startX = -0.62;
    const startZ = 0.16;
    const endX = PLATEAU.waterfallNotch.centerX - cfg.x;
    const endZ = -5.40 - cfg.z;
    const dx = endX - startX;
    const dz = endZ - startZ;
    const channelLen = Math.hypot(dx, dz);
    const channelAngle = Math.atan2(dx, dz);

    batch.add(new THREE.CylinderGeometry(0.024, 0.030, 0.16, 8), shared.bamboo, {
      position: [-basinW * 0.5 - 0.01, waterY - 0.008, startZ],
      rotation: [0, 0, Math.PI / 2 - 0.18],
      outline: true,
      outlineScale: 1.05,
      castShadow: false,
    });
    batch.add(new THREE.BoxGeometry(0.10, 0.06, 0.10), mats.stoneWet, {
      position: [-basinW * 0.5 + 0.02, waterY - 0.04, startZ],
      castShadow: false,
    });

    const channelMat = new THREE.Matrix4().compose(
      new THREE.Vector3((startX + endX) * 0.5, 0.04, (startZ + endZ) * 0.5),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, channelAngle, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    batch.add(new THREE.BoxGeometry(0.32, 0.07, channelLen + 0.04), mats.stoneWet, {
      position: [0, 0, 0],
      parentMatrix: channelMat,
    });
    const channelWallGeom = new THREE.BoxGeometry(0.07, 0.12, channelLen + 0.04);
    for (const sx of [-1, 1]) {
      batch.add(channelWallGeom, shared.stone, {
        position: [sx * 0.14, 0.045, 0],
        parentMatrix: channelMat,
      });
    }

    // 静态清透水面与竖直溢水柱并入静态合批（动态水流与涟漪单独保留）
    batch.add(
      new THREE.PlaneGeometry(basinW - wallT * 1.9, basinD - wallT * 1.9),
      mats.clearWater,
      { position: [0, waterY, 0], rotation: [-Math.PI / 2, 0, 0], castShadow: false }
    );

    const rippleRingGeom = new THREE.RingGeometry(0.04, 0.065, 18);
    for (let r = 0; r < 2; r++) {
      const ring = makeMesh(rippleRingGeom, mats.waterFoam, {
        position: [0.26, waterY + 0.008, 0],
        rotation: [-Math.PI / 2, 0, 0],
        castShadow: false,
      });
      g.add(ring);
      ripples.push({ mesh: ring, phase: r * 0.5 });
    }

    const streamH = 1.09 - waterY;
    waterStreamMesh = makeMesh(
      new THREE.CylinderGeometry(0.018, 0.026, streamH, 8, 6, true),
      mats.clearWater,
      { position: [0.26, waterY + streamH * 0.5, 0], castShadow: false }
    );
    g.add(waterStreamMesh);

    batch.add(
      new THREE.CylinderGeometry(0.02, 0.028, waterY - 0.08, 6),
      mats.clearWater,
      { position: [startX - 0.02, (waterY + 0.08) * 0.5, startZ], castShadow: false }
    );

    overflowStreamMesh = makeMesh(
      new THREE.PlaneGeometry(0.18, channelLen + 0.04).rotateX(-Math.PI / 2),
      mats.clearWater,
      {
        position: [(startX + endX) * 0.5, 0.095, (startZ + endZ) * 0.5],
        rotation: [0, channelAngle, 0],
        castShadow: false,
      }
    );
    g.add(overflowStreamMesh);

    // 花手水：18 朵花合并为 2 个 InstancedMesh（花瓣合批 5 瓣为一 + 花蕊），关闭 castShadow（削减 106 Draw Calls）
    const petalParts = [];
    const basePetal = new THREE.SphereGeometry(0.036, 7, 5);
    basePetal.scale(1.0, 0.45, 1.0);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const pg = basePetal.clone();
      pg.translate(Math.cos(a) * 0.028, 0, Math.sin(a) * 0.028);
      petalParts.push(pg);
    }
    basePetal.dispose();
    const mergedFlowerPetalGeom = mergeGeometriesSafe(petalParts);
    petalParts.forEach((p) => p.dispose());

    const centerGeom = new THREE.SphereGeometry(0.018, 6, 5);
    centerGeom.translate(0, 0.012, 0);

    const flowerPalette = [0xe6323e, 0xf57c2a, 0xf7cf3c, 0xf27ea6, 0xffffff];
    const flowerCoords = [
      [-0.38, -0.16], [-0.26, 0.14], [-0.14, -0.04], [-0.42, 0.06], [-0.04, 0.18],
      [0.06, -0.16], [0.14, 0.08], [-0.20, -0.19], [0.38, -0.14], [0.36, 0.15],
      [-0.34, 0.18], [-0.08, 0.05], [0.04, -0.05], [-0.28, -0.06], [0.22, 0.18],
      [0.44, 0.02], [-0.44, -0.08], [0.12, -0.18],
    ];

    flowerPetalsInst = new THREE.InstancedMesh(mergedFlowerPetalGeom, mats.flowerInstMat, flowerCoords.length);
    flowerCentersInst = new THREE.InstancedMesh(centerGeom, mats.ginkgoGold, flowerCoords.length);
    flowerPetalsInst.castShadow = false;
    flowerPetalsInst.receiveShadow = true;
    flowerCentersInst.castShadow = false;
    flowerCentersInst.receiveShadow = true;

    const cTmp = new THREE.Color();
    flowerCoords.forEach(([fx, fz], idx) => {
      const sc = 0.78 + hash1D(idx, 211) * 0.48;
      const baseY = waterY + 0.018;
      dummy.position.set(fx, baseY, fz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      flowerPetalsInst.setMatrixAt(idx, dummy.matrix);
      flowerCentersInst.setMatrixAt(idx, dummy.matrix);
      cTmp.setHex(flowerPalette[idx % flowerPalette.length]);
      flowerPetalsInst.setColorAt(idx, cTmp);

      animatedFlowerItems.push({
        fx,
        fz,
        baseY,
        sc,
        phase: idx * 0.77,
      });
    });
    flowerPetalsInst.instanceMatrix.needsUpdate = true;
    flowerPetalsInst.instanceColor.needsUpdate = true;
    flowerCentersInst.instanceMatrix.needsUpdate = true;
    g.add(flowerPetalsInst, flowerCentersInst);

    // 水面红枫叶
    for (let i = 0; i < 7; i++) {
      const fx = (hash1D(i, 223) - 0.5) * 0.88;
      const fz = (hash1D(i, 227) - 0.5) * 0.42;
      addLeafInstance(0, cfg.x + fx, cfg.y + waterY + 0.014, cfg.z + fz, 0.65, hash1D(i, 229) * Math.PI * 2);
    }

    addMossClump(cfg.x - 0.72, cfg.y + 0.06, cfg.z + 0.45, 0.24, 0.08, 0.22, 0.3);
    addMossClump(cfg.x + 0.78, cfg.y + 0.06, cfg.z - 0.42, 0.26, 0.08, 0.20, 1.1);
    addLeafInstance(0, cfg.x + 0.6, cfg.y + 2.55, cfg.z + 0.55, 1.0, 0.5, 0.35, 0);
    addLeafInstance(2, cfg.x - 0.5, cfg.y + 2.58, cfg.z + 0.48, 0.95, 1.8, 0.35, 0);

    root.add(g);
  }

  // =========================================================================
  // 3. 社殿 (+9.0, 2.80, -9.80) + 狛犬 + 绘马架 + 神签架 + 奉纳酒樽
  // =========================================================================

  /** 3.1 社殿主体（大规模合批静件 + 可交互摇铃绳 + 8 粒暖金祈愿光点） */
  function buildHonden() {
    const cfg = SHRINE.honden;
    const g = new THREE.Group();
    g.name = 'ShrineHonden';
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.updateMatrix();

    const batch = staticBatch.scope(g.matrix);
    const ridgeLocalY = cfg.ridgeY - cfg.y;
    const chigiTopLocalY = cfg.chigiTopY - cfg.y;

    // 1. 高台石砌基座 + 木质缘台
    const baseH = 0.56;
    batch.add(new THREE.BoxGeometry(4.56, baseH, 3.68), shared.stoneDark, { position: [0, baseH * 0.5, -0.10] });
    const deckY = baseH + 0.06;
    batch.add(new THREE.BoxGeometry(4.74, 0.12, 3.86), shared.warmWood, {
      position: [0, deckY - 0.04, -0.10],
      outline: true,
      outlineScale: 1.015,
    });

    // 高栏围栏
    const railH = 0.46;
    const railY = deckY + railH;
    const sideTopRailGeom = new THREE.BoxGeometry(0.08, 0.08, 3.74);
    const sideMidRailGeom = new THREE.BoxGeometry(0.06, 0.06, 3.74);
    const railPostGeom = new THREE.BoxGeometry(0.09, railH, 0.09);
    const frontTopRailGeom = new THREE.BoxGeometry(1.42, 0.08, 0.08);
    const frontMidRailGeom = new THREE.BoxGeometry(1.42, 0.06, 0.06);
    const giboBaseGeom = new THREE.CylinderGeometry(0.055, 0.065, 0.14, 10);
    const giboBallGeom = new THREE.SphereGeometry(0.05, 8, 6);

    for (const sx of [-1, 1]) {
      batch.add(sideTopRailGeom, mats.vermilion, { position: [sx * 2.28, railY, -0.10] });
      batch.add(sideMidRailGeom, shared.darkWood, { position: [sx * 2.28, deckY + 0.24, -0.10] });
      for (let rz = -1.90; rz <= 1.75; rz += 0.90) {
        batch.add(railPostGeom, mats.vermilion, { position: [sx * 2.28, deckY + railH * 0.5, rz] });
      }
      batch.add(frontTopRailGeom, mats.vermilion, { position: [sx * 1.58, railY, 1.74] });
      batch.add(frontMidRailGeom, shared.darkWood, { position: [sx * 1.58, deckY + 0.24, 1.74] });
      batch.add(giboBaseGeom, shared.brass, { position: [sx * 0.88, railY + 0.08, 1.74], castShadow: false });
      batch.add(giboBallGeom, shared.brass, { position: [sx * 0.88, railY + 0.17, 1.74], castShadow: false });
    }

    // 正面 4 级木阶
    const stepTreadGeom = new THREE.BoxGeometry(1.56, 0.12, 0.26);
    for (let i = 0; i < 4; i++) {
      const sy = (i + 1) * (deckY / 4);
      const sz = 2.66 - i * 0.24;
      batch.add(stepTreadGeom, shared.warmWood, { position: [0, sy - 0.06, sz] });
      batch.add(new THREE.BoxGeometry(1.52, sy, 0.24), shared.darkWood, {
        position: [0, sy * 0.5 - 0.04, sz - 0.02],
        castShadow: false,
      });
    }
    const stairHandrailGeom = new THREE.BoxGeometry(0.09, 0.12, 1.15);
    for (const sx of [-1, 1]) {
      batch.add(stairHandrailGeom, mats.vermilion, {
        position: [sx * 0.84, 0.52, 2.26],
        rotation: [0.54, 0, 0],
      });
    }

    // 2. 殿身结构
    const bodyW = 3.60;
    const bodyD = 2.70;
    const bodyH = 2.15;
    const bodyCenterZ = -0.30;
    const wallY = deckY + bodyH * 0.5;

    batch.add(new THREE.BoxGeometry(bodyW - 0.1, 0.06, bodyD - 0.1), shared.darkWood, {
      position: [0, deckY + 0.03, bodyCenterZ],
    });
    batch.add(new THREE.BoxGeometry(bodyW, bodyH, 0.14), shared.plaster, {
      position: [0, wallY, bodyCenterZ - bodyD * 0.5 + 0.07],
    });

    const sideWallGeom = new THREE.BoxGeometry(0.14, bodyH, bodyD);
    const sidePillarGeom = new THREE.CylinderGeometry(0.095, 0.105, bodyH + 0.12, 10);
    const frontPillarGeom = new THREE.CylinderGeometry(0.095, 0.108, bodyH - 0.10, 10);
    const frontBeamGeom = new THREE.BoxGeometry(0.14, 0.16, 0.90);
    for (const sx of [-1, 1]) {
      batch.add(sideWallGeom, shared.plaster, { position: [sx * (bodyW * 0.5 - 0.07), wallY, bodyCenterZ] });
      for (const pz of [-1.58, -0.30, 0.98]) {
        batch.add(sidePillarGeom, mats.vermilion, {
          position: [sx * (bodyW * 0.5 - 0.04), wallY, pz],
          outline: true,
          outlineScale: 1.03,
        });
      }
      batch.add(frontPillarGeom, mats.vermilion, {
        position: [sx * 1.72, deckY + (bodyH - 0.10) * 0.5, 1.72],
        outline: true,
        outlineScale: 1.03,
      });
      batch.add(frontBeamGeom, shared.darkWood, { position: [sx * 1.72, deckY + bodyH - 0.12, 1.35] });
    }

    const frontZ = bodyCenterZ + bodyD * 0.5 - 0.05;
    const frontWallSegGeom = new THREE.BoxGeometry(0.62, bodyH, 0.12);
    for (const sx of [-1, 1]) {
      batch.add(frontWallSegGeom, shared.plaster, { position: [sx * 1.48, wallY, frontZ] });
    }
    batch.add(new THREE.BoxGeometry(bodyW + 0.18, 0.24, 0.20), shared.darkWood, {
      position: [0, deckY + bodyH - 0.12, frontZ],
    });
    batch.add(new THREE.BoxGeometry(3.72, 0.18, 0.18), mats.vermilion, {
      position: [0, deckY + bodyH - 0.16, 1.72],
    });

    // 3. 格子门半开（门框与细格栅合批，细格条关闭 castShadow）
    const doorH = 1.78;
    const doorW = 0.62;
    const dTopGeom = new THREE.BoxGeometry(doorW, 0.06, 0.05);
    const dBotGeom = new THREE.BoxGeometry(doorW, 0.08, 0.05);
    const dSideGeom = new THREE.BoxGeometry(0.06, doorH, 0.05);
    const dWaistGeom = new THREE.BoxGeometry(doorW - 0.08, 0.52, 0.03);
    const dVertBarGeom = new THREE.BoxGeometry(0.025, 1.18, 0.03);
    const dHorizBarGeom = new THREE.BoxGeometry(doorW - 0.08, 0.025, 0.03);

    for (const sx of [-1, 1]) {
      const dm = new THREE.Matrix4().makeTranslation(sx * 0.96, deckY + doorH * 0.5 + 0.04, frontZ + 0.03);
      batch.add(dTopGeom, shared.darkWood, { position: [0, doorH * 0.5 - 0.03, 0], parentMatrix: dm });
      batch.add(dBotGeom, shared.darkWood, { position: [0, -doorH * 0.5 + 0.04, 0], parentMatrix: dm });
      batch.add(dSideGeom, shared.darkWood, { position: [-doorW * 0.5 + 0.03, 0, 0], parentMatrix: dm });
      batch.add(dSideGeom, shared.darkWood, { position: [doorW * 0.5 - 0.03, 0, 0], parentMatrix: dm });
      batch.add(dWaistGeom, shared.warmWood, { position: [0, -doorH * 0.5 + 0.30, 0], parentMatrix: dm });
      for (let gx = -0.18; gx <= 0.19; gx += 0.18) {
        batch.add(dVertBarGeom, shared.darkWood, { position: [gx, 0.25, 0], castShadow: false, parentMatrix: dm });
      }
      for (let gy = -0.20; gy <= 0.72; gy += 0.22) {
        batch.add(dHorizBarGeom, shared.darkWood, { position: [0, gy, 0], castShadow: false, parentMatrix: dm });
      }
    }

    // 4. 内殿阶梯神坛、亮银神镜、白纸御币、御神酒瓶与供果（供品果盘全关 castShadow 并合批）
    const am = new THREE.Matrix4().makeTranslation(0, deckY + 0.06, -0.58);
    batch.add(new THREE.BoxGeometry(1.70, 0.24, 1.25), shared.darkWood, { position: [0, 0.12, 0.08], parentMatrix: am });
    batch.add(new THREE.BoxGeometry(1.42, 0.26, 0.88), mats.vermilion, { position: [0, 0.37, -0.06], parentMatrix: am });
    batch.add(new THREE.BoxGeometry(1.06, 0.26, 0.52), shared.warmWood, { position: [0, 0.63, -0.22], parentMatrix: am });

    const mirrorBaseY = 0.76;
    batch.add(new THREE.BoxGeometry(0.32, 0.08, 0.14), shared.darkWood, {
      position: [0, mirrorBaseY + 0.04, -0.22],
      castShadow: false,
      parentMatrix: am,
    });
    batch.add(new THREE.CylinderGeometry(0.03, 0.04, 0.18, 8), shared.darkWood, {
      position: [0, mirrorBaseY + 0.15, -0.22],
      castShadow: false,
      parentMatrix: am,
    });
    batch.add(new THREE.TorusGeometry(0.25, 0.028, 10, 24), mats.goldAccent, {
      position: [0, mirrorBaseY + 0.42, -0.22],
      outline: true,
      outlineScale: 1.03,
      castShadow: false,
      parentMatrix: am,
    });
    batch.add(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 24), mats.mirrorSilver, {
      position: [0, mirrorBaseY + 0.42, -0.22],
      rotation: [Math.PI / 2, 0, 0],
      castShadow: false,
      parentMatrix: am,
    });

    const goheiShide = createShideGeometry(0.82);
    const goheiBaseGeom = new THREE.BoxGeometry(0.11, 0.07, 0.11);
    const goheiStickGeom = new THREE.CylinderGeometry(0.012, 0.015, 0.44, 6);
    for (const sx of [-1, 1]) {
      const gx = sx * 0.40;
      batch.add(goheiBaseGeom, shared.warmWood, { position: [gx, mirrorBaseY + 0.035, -0.18], castShadow: false, parentMatrix: am });
      batch.add(goheiStickGeom, shared.bambooDry, { position: [gx, mirrorBaseY + 0.25, -0.18], castShadow: false, parentMatrix: am });
      batch.add(goheiShide, mats.shidePaper, { position: [gx - 0.03, mirrorBaseY + 0.44, -0.17], rotation: [0, 0, 0.18], castShadow: false, parentMatrix: am });
      batch.add(goheiShide, mats.shidePaper, { position: [gx + 0.03, mirrorBaseY + 0.44, -0.17], rotation: [0, 0, -0.18], castShadow: false, parentMatrix: am });
    }

    const midTierY = 0.50;
    const bottleBodyGeom = new THREE.SphereGeometry(0.075, 10, 8);
    const bottleNeckGeom = new THREE.CylinderGeometry(0.024, 0.032, 0.12, 8);
    const bottlePaperGeom = new THREE.ConeGeometry(0.045, 0.09, 4);
    for (const sx of [-1, 1]) {
      const bx = sx * 0.46;
      batch.add(bottleBodyGeom, shared.whiteCeramic, {
        position: [bx, midTierY + 0.08, 0.12],
        scale: [1, 1.35, 1],
        castShadow: false,
        parentMatrix: am,
      });
      batch.add(bottleNeckGeom, shared.whiteCeramic, {
        position: [bx, midTierY + 0.20, 0.12],
        castShadow: false,
        parentMatrix: am,
      });
      batch.add(bottlePaperGeom, mats.goldAccent, {
        position: [bx, midTierY + 0.29, 0.12],
        rotation: [0, Math.PI / 4, Math.PI],
        castShadow: false,
        parentMatrix: am,
      });
    }
    // 三方托盘与供果（全关 castShadow）
    batch.add(new THREE.BoxGeometry(0.32, 0.05, 0.24), shared.warmWood, { position: [0, midTierY + 0.09, 0.16], castShadow: false, parentMatrix: am });
    batch.add(new THREE.BoxGeometry(0.16, 0.09, 0.16), shared.warmWood, { position: [0, midTierY + 0.045, 0.16], castShadow: false, parentMatrix: am });
    batch.add(new THREE.SphereGeometry(0.068, 10, 8), shared.whiteCeramic, {
      position: [-0.07, midTierY + 0.14, 0.16],
      scale: [1, 0.55, 1],
      castShadow: false,
      parentMatrix: am,
    });
    batch.add(new THREE.SphereGeometry(0.048, 10, 8), shared.whiteCeramic, {
      position: [-0.07, midTierY + 0.19, 0.16],
      scale: [1, 0.55, 1],
      castShadow: false,
      parentMatrix: am,
    });
    const orangeGeom = new THREE.SphereGeometry(0.042, 8, 6);
    batch.add(orangeGeom, mats.offeringOrange, { position: [0.06, midTierY + 0.15, 0.18], castShadow: false, parentMatrix: am });
    batch.add(orangeGeom, mats.offeringOrange, { position: [0.10, midTierY + 0.15, 0.12], scale: 0.95, castShadow: false, parentMatrix: am });
    batch.add(orangeGeom, mats.offeringOrange, { position: [0.07, midTierY + 0.20, 0.15], scale: 0.9, castShadow: false, parentMatrix: am });

    // 1 盏小半径暖黄内殿点光
    hondenInnerLight = new THREE.PointLight(0xffcf78, 1.9, 4.8, 1.55);
    hondenInnerLight.position.set(0, deckY + 1.55, 0.18);
    g.add(hondenInnerLight);

    // 5. 弧形流造屋顶、山墙、屋脊、千木、坚鱼木
    const roofW = cfg.width;
    batch.add(createCurvedRoofSlope(roofW, 2.95, 1.24, 0.24, 0.11, 10, 14), shared.roofTile, {
      position: [0, ridgeLocalY - 0.04, 1.08],
      outline: true,
      outlineScale: 1.018,
    });
    batch.add(createCurvedRoofSlope(roofW, 2.15, 1.05, 0.14, 0.11, 10, 10), shared.roofTile, {
      position: [0, ridgeLocalY - 0.04, -1.40],
      rotation: [0, Math.PI, 0],
      outline: true,
      outlineScale: 1.018,
    });

    const hGable = new THREE.Shape();
    hGable.moveTo(-1.45, 0);
    hGable.lineTo(1.55, 0);
    hGable.lineTo(0.0, 1.12);
    hGable.closePath();
    const hGableGeom = new THREE.ExtrudeGeometry(hGable, { depth: 0.14, bevelEnabled: false });
    hGableGeom.rotateY(Math.PI / 2);
    batch.add(hGableGeom, shared.plaster, { position: [-bodyW * 0.5, deckY + bodyH - 0.04, -0.35] });
    batch.add(hGableGeom, shared.plaster, { position: [bodyW * 0.5 - 0.14, deckY + bodyH - 0.04, -0.35] });

    batch.add(new THREE.BoxGeometry(roofW + 0.12, 0.24, 0.28), shared.roofTile, {
      position: [0, ridgeLocalY, -0.35],
      outline: true,
      outlineScale: 1.02,
    });
    const ridgeCapGeom = new THREE.BoxGeometry(0.14, 0.28, 0.32);
    for (const sx of [-1, 1]) {
      batch.add(ridgeCapGeom, mats.goldAccent, {
        position: [sx * (roofW * 0.5 + 0.04), ridgeLocalY + 0.02, -0.35],
      });
    }

    const chigiLen = 1.48;
    const chigiTilt = 0.56;
    const chigiGeom = new THREE.BoxGeometry(0.11, chigiLen, 0.16);
    const chigiTipGeom = new THREE.BoxGeometry(0.125, 0.18, 0.175);
    for (const sx of [-1, 1]) {
      const cx = sx * (bodyW * 0.5 - 0.18);
      for (const sz of [-1, 1]) {
        const cm = new THREE.Matrix4().compose(
          new THREE.Vector3(cx, chigiTopLocalY - 0.56, -0.35 + sz * 0.04),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(sz * chigiTilt, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        );
        batch.add(chigiGeom, shared.darkWood, { outline: true, outlineScale: 1.03, parentMatrix: cm });
        batch.add(chigiTipGeom, mats.goldAccent, { position: [0, chigiLen * 0.5 - 0.09, 0], parentMatrix: cm });
      }
    }

    const katsuogiGeom = new THREE.CylinderGeometry(0.10, 0.115, 0.72, 10);
    const katsuogiRingGeom = new THREE.CylinderGeometry(0.105, 0.105, 0.05, 10);
    for (const kx of [-1.05, 0.0, 1.05]) {
      batch.add(katsuogiGeom, shared.darkWood, {
        position: [kx, ridgeLocalY + 0.18, -0.35],
        rotation: [Math.PI / 2, 0, 0],
        outline: true,
        outlineScale: 1.035,
      });
      for (const kz of [-0.34, 0.34]) {
        batch.add(katsuogiRingGeom, mats.goldAccent, {
          position: [kx, ridgeLocalY + 0.18, -0.35 + kz],
          rotation: [Math.PI / 2, 0, 0],
          castShadow: false,
        });
      }
    }

    // 6. 正面檐下粗大注连绳
    const hShimeSpan = 3.20;
    const hShimeSag = 0.22;
    const hShimeY = deckY + bodyH - 0.34;
    const hShimeZ = 1.72;
    batch.add(createShimenawaGeometry(hShimeSpan, hShimeSag, 0.125, 0.048, 26, 8), mats.rope, {
      position: [0, hShimeY, hShimeZ],
      outline: true,
      outlineScale: 1.03,
    });

    // 木格赛钱箱（合批）
    const bm = new THREE.Matrix4().makeTranslation(0, deckY, 1.48);
    batch.add(new THREE.BoxGeometry(0.96, 0.56, 0.52), shared.warmWood, {
      position: [0, 0.28, 0],
      outline: true,
      outlineScale: 1.024,
      parentMatrix: bm,
    });
    const slatGeom = new THREE.BoxGeometry(0.88, 0.05, 0.045);
    for (let k = -3; k <= 3; k++) {
      batch.add(slatGeom, shared.darkWood, {
        position: [0, 0.58, k * 0.068],
        rotation: [0.35, 0, 0],
        castShadow: false,
        parentMatrix: bm,
      });
    }
    batch.add(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), mats.goldAccent, {
      position: [0, 0.30, 0.265],
      rotation: [Math.PI / 2, 0, 0],
      castShadow: false,
      parentMatrix: bm,
    });


    // 5 张白色纸垂（动态，关闭 castShadow）
    const hShideGeom = createShideGeometry(1.05);
    [0.18, 0.34, 0.50, 0.66, 0.82].forEach((u, idx) => {
      const sx = (u - 0.5) * hShimeSpan;
      const sy = hShimeY - Math.sin(u * Math.PI) * hShimeSag - 0.08;
      const pivot = new THREE.Group();
      pivot.position.set(sx, sy, hShimeZ + 0.04);
      pivot.add(makeMesh(hShideGeom, mats.shidePaper, { castShadow: false }));
      g.add(pivot);
      animatedShides.push({
        pivot,
        wx: cfg.x + sx,
        wz: cfg.z + hShimeZ,
        phase: idx * 0.9 + 2.1,
        amp: 0.85,
      });
    });

    // 黄铜铃铛（本坪铃）与红白绞花彩铃绳（打上 userData.interactive = 'shrineBell'）
    const bellPivotY = deckY + bodyH - 0.28;
    const bellPivotZ = 1.50;
    bellRopePivot = new THREE.Group();
    bellRopePivot.name = 'ShrineBellRope';
    bellRopePivot.position.set(0, bellPivotY, bellPivotZ);
    bellRopePivot.userData.interactive = 'shrineBell';

    const bellParts = [
      makeMesh(new THREE.SphereGeometry(0.145, 14, 12), shared.brass, {
        position: [0, -0.14, 0],
        outline: true,
        outlineScale: 1.035,
      }),
      makeMesh(new THREE.TorusGeometry(0.145, 0.018, 8, 16), mats.goldAccent, {
        position: [0, -0.14, 0],
        rotation: [Math.PI / 2, 0, 0],
        castShadow: false,
      }),
    ];

    const ropeLen = 1.18;
    for (let strand = 0; strand < 2; strand++) {
      const pts = [];
      for (let s = 0; s <= 18; s++) {
        const u = s / 18;
        const a = u * Math.PI * 6.0 + strand * Math.PI;
        const rad = 0.032 * (1.0 + 0.25 * Math.sin(u * Math.PI));
        pts.push(new THREE.Vector3(Math.cos(a) * rad, -0.28 - u * ropeLen, Math.sin(a) * rad));
      }
      const strandGeom = createTaperedTube(pts, 0.036, 0.030, 22, 6);
      bellParts.push(makeMesh(strandGeom, strand === 0 ? mats.redCord : mats.whiteCord));
    }
    bellParts.push(
      makeMesh(new THREE.SphereGeometry(0.068, 10, 8), mats.redCord, { position: [0, -1.48, 0] }),
      makeMesh(new THREE.CylinderGeometry(0.03, 0.055, 0.16, 8), mats.whiteCord, {
        position: [0, -1.60, 0],
        castShadow: false,
      })
    );

    // 不可见圆柱点击代理（覆盖铃铛与垂绳，避免注连绳遮挡且扩大点击热区）
    const bellHitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 1.68, 10),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    bellHitProxy.name = 'ShrineBellHitProxy';
    bellHitProxy.position.set(0, -0.84, 0);
    bellHitProxy.castShadow = false;
    bellHitProxy.receiveShadow = false;
    bellParts.push(bellHitProxy);

    bellRopePivot.userData.interactiveType = 'shrineBell';
    for (const part of bellParts) {
      part.userData.interactive = 'shrineBell';
      part.userData.interactiveType = 'shrineBell';
      part.traverse((child) => {
        child.userData.interactive = 'shrineBell';
        child.userData.interactiveType = 'shrineBell';
      });
      bellRopePivot.add(part);
    }
    g.add(bellRopePivot);

    // 摇铃祈愿光点（8 粒柔和暖金光点，InstancedMesh，bellPulse = 0 时完全静默不可见）
    const moteCount = 8;
    const moteGeom = new THREE.SphereGeometry(0.044, 8, 6);
    bellMotesInst = new THREE.InstancedMesh(moteGeom, mats.bellMote, moteCount);
    bellMotesInst.name = 'ShrineBellPrayerMotes';
    bellMotesInst.castShadow = false;
    bellMotesInst.receiveShadow = false;
    bellMotesInst.frustumCulled = false;
    bellMotesInst.visible = false;

    for (let i = 0; i < moteCount; i++) {
      bellMoteData.push({
        baseY: bellPivotY - 0.14,
        baseZ: bellPivotZ,
        angle0: (i / moteCount) * Math.PI * 2 + 0.35,
        rad0: 0.15 + hash1D(i, 911) * 0.13,
        stagger: hash1D(i, 919) * 0.18,
        riseH: 0.72 + hash1D(i, 929) * 0.46,
        scaleBase: 0.72 + hash1D(i, 937) * 0.52,
        spinDir: i % 2 === 0 ? 1 : -1,
      });
    }
    g.add(bellMotesInst);

    // 屋顶落叶
    addLeafInstance(0, cfg.x - 1.4, cfg.y + 3.25, cfg.z + 1.2, 1.1, 0.6, 0.4, 0);
    addLeafInstance(1, cfg.x + 1.6, cfg.y + 3.15, cfg.z + 1.4, 1.0, 2.2, 0.4, 0);
    addLeafInstance(2, cfg.x + 0.4, cfg.y + 3.45, cfg.z + 0.8, 1.0, 1.2, 0.35, 0);

    root.add(g);
  }

  /** 3.2 殿前一对卡通块面石雕狛犬（静态合批） */
  function buildKomainu() {
    const batch = staticBatch;

    const base1Geom = new THREE.BoxGeometry(0.76, 0.22, 0.86);
    const base2Geom = new THREE.BoxGeometry(0.62, 0.46, 0.72);
    const base3Geom = new THREE.BoxGeometry(0.70, 0.10, 0.80);
    const hindGeom = new THREE.BoxGeometry(0.38, 0.34, 0.42);
    const chestGeom = new THREE.DodecahedronGeometry(0.24, 0);
    const frontLegGeom = new THREE.CylinderGeometry(0.068, 0.075, 0.38, 8);
    const pawGeom = new THREE.BoxGeometry(0.11, 0.07, 0.14);
    const backLegGeom = new THREE.SphereGeometry(0.11, 8, 6);
    const headBoxGeom = new THREE.BoxGeometry(0.28, 0.26, 0.26);
    const snoutGeom = new THREE.BoxGeometry(0.18, 0.12, 0.14);
    const mouthGeom = new THREE.BoxGeometry(0.12, 0.05, 0.06);
    const maneGeom = new THREE.DodecahedronGeometry(0.085, 0);
    const earGeom = new THREE.ConeGeometry(0.055, 0.11, 5);
    const by = 0.77;
    const tailGeom = createTaperedTube(
      [
        new THREE.Vector3(0, by + 0.16, -0.24),
        new THREE.Vector3(0, by + 0.34, -0.34),
        new THREE.Vector3(0, by + 0.56, -0.28),
        new THREE.Vector3(0, by + 0.62, -0.18),
      ],
      0.065,
      0.095,
      12,
      7
    );

    SHRINE.komainu.forEach((cfg, idx) => {
      const km = new THREE.Matrix4().compose(
        new THREE.Vector3(cfg.x, cfg.y, cfg.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, cfg.rotY, 0)),
        new THREE.Vector3(1, 1, 1)
      );

      batch.add(base1Geom, shared.stoneDark, { position: [0, 0.11, 0], parentMatrix: km });
      batch.add(base2Geom, shared.stone, { position: [0, 0.45, 0], outline: true, outlineScale: 1.028, parentMatrix: km });
      batch.add(base3Geom, mats.stoneLight, { position: [0, 0.72, 0], parentMatrix: km });

      batch.add(hindGeom, mats.stoneLight, {
        position: [0, by + 0.20, -0.06],
        rotation: [-0.22, 0, 0],
        outline: true,
        outlineScale: 1.03,
        parentMatrix: km,
      });
      batch.add(chestGeom, mats.stoneLight, {
        position: [0, by + 0.38, 0.08],
        scale: [1.05, 1.1, 0.95],
        outline: true,
        outlineScale: 1.03,
        parentMatrix: km,
      });

      for (const sx of [-1, 1]) {
        batch.add(frontLegGeom, shared.stone, { position: [sx * 0.13, by + 0.19, 0.17], parentMatrix: km });
        batch.add(pawGeom, mats.stoneLight, { position: [sx * 0.13, by + 0.035, 0.22], castShadow: false, parentMatrix: km });
        batch.add(backLegGeom, shared.stone, {
          position: [sx * 0.17, by + 0.12, -0.10],
          scale: [0.85, 1.0, 1.3],
          parentMatrix: km,
        });
      }

      const hm = new THREE.Matrix4().makeTranslation(0, by + 0.60, 0.15).premultiply(km);
      batch.add(headBoxGeom, mats.stoneLight, { outline: true, outlineScale: 1.035, parentMatrix: hm });
      batch.add(snoutGeom, shared.stone, { position: [0, -0.03, 0.14], parentMatrix: hm });
      if (idx === 0) {
        batch.add(mouthGeom, shared.stoneDark, { position: [0, -0.06, 0.19], castShadow: false, parentMatrix: hm });
      }
      for (let m = 0; m < 6; m++) {
        const a = (m / 6) * Math.PI * 2;
        batch.add(maneGeom, shared.stone, {
          position: [Math.cos(a) * 0.16, Math.sin(a) * 0.12 - 0.04, -0.06],
          castShadow: false,
          parentMatrix: hm,
        });
      }
      for (const sx of [-1, 1]) {
        batch.add(earGeom, shared.stone, {
          position: [sx * 0.12, 0.15, -0.02],
          rotation: [0, 0, -sx * 0.35],
          castShadow: false,
          parentMatrix: hm,
        });
      }

      batch.add(tailGeom, shared.stone, { outline: true, outlineScale: 1.035, parentMatrix: km });

      addMossClump(cfg.x - 0.32, cfg.y + 0.06, cfg.z + 0.36, 0.22, 0.07, 0.20, idx * 1.1);
      addMossClump(cfg.x + 0.30, cfg.y + 0.06, cfg.z - 0.32, 0.20, 0.07, 0.18, idx * 2.3);
      addMossClump(cfg.x + (idx === 0 ? 0.22 : -0.22), cfg.y + 0.78, cfg.z + 0.25, 0.14, 0.04, 0.12, 0.5);
    });


  }

  /** 3.3 绘马架（28 块绘马与挂绳改为 InstancedMesh 且关闭 castShadow） */
  function buildEmaRack() {
    const cfg = SHRINE.emaRack;
    const g = new THREE.Group();
    g.name = 'EmaRack';
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.rotation.y = cfg.rotY;
    g.updateMatrix();

    const batch = staticBatch.scope(g.matrix);
    const rackW = 1.92;
    const rackH = 1.75;
    const postGeom = new THREE.BoxGeometry(0.10, rackH, 0.10);
    const footGeom = new THREE.BoxGeometry(0.10, 0.10, 0.58);
    for (const sx of [-1, 1]) {
      batch.add(postGeom, shared.darkWood, {
        position: [sx * (rackW * 0.5), rackH * 0.5, 0],
        outline: true,
        outlineScale: 1.035,
      });
      batch.add(footGeom, shared.darkWood, { position: [sx * (rackW * 0.5), 0.05, 0] });
    }
    const capSlope = createCurvedRoofSlope(rackW + 0.38, 0.44, 0.16, 0.02, 0.05, 4, 4);
    batch.add(capSlope, shared.roofTile, { position: [0, rackH + 0.14, 0.20], outline: true, outlineScale: 1.03 });
    batch.add(capSlope, shared.roofTile, { position: [0, rackH + 0.14, -0.20], rotation: [0, Math.PI, 0], outline: true, outlineScale: 1.03 });
    batch.add(new THREE.BoxGeometry(rackW + 0.42, 0.08, 0.10), shared.roofTile, { position: [0, rackH + 0.16, 0] });

    const rows = [
      { y: 1.44, count: 10 },
      { y: 1.08, count: 9 },
      { y: 0.72, count: 9 },
    ];
    const barGeom = new THREE.CylinderGeometry(0.022, 0.022, rackW, 8);
    for (const row of rows) {
      batch.add(barGeom, shared.warmWood, {
        position: [0, row.y, 0],
        rotation: [0, 0, Math.PI / 2],
        castShadow: false,
      });
    }

    // 28 块绘马木牌 + 28 条红挂绳实例化（2 Draw Calls，均关闭 castShadow）
    const totalEmas = 28;
    const emaGeom = createEmaGeometry(0.165, 0.125, 0.016);
    const cordGeom = new THREE.CylinderGeometry(0.005, 0.005, 0.075, 5);
    cordGeom.translate(0, -0.038, 0);

    emaPlaqueInst = new THREE.InstancedMesh(emaGeom, mats.emaFace, totalEmas);
    emaCordInst = new THREE.InstancedMesh(cordGeom, mats.redCord, totalEmas);
    emaPlaqueInst.castShadow = false;
    emaPlaqueInst.receiveShadow = true;
    emaCordInst.castShadow = false;
    emaCordInst.receiveShadow = false;

    const cosR = Math.cos(cfg.rotY);
    const sinR = Math.sin(cfg.rotY);
    let emaIndex = 0;

    for (const row of rows) {
      for (let i = 0; i < row.count; i++) {
        const u = (i + 0.5) / row.count;
        const ex = (u - 0.5) * (rackW - 0.18);
        const ez = (i % 2 === 0 ? 0.024 : -0.024) + (hash1D(emaIndex, 307) - 0.5) * 0.012;
        const localRotY = (hash1D(emaIndex, 311) - 0.5) * 0.28;
        const localRotZ = (hash1D(emaIndex, 313) - 0.5) * 0.10;
        const baseRotZ = (hash1D(emaIndex, 317) - 0.5) * 0.08;

        const wx = cfg.x + ex * cosR + ez * sinR;
        const wz = cfg.z - ex * sinR + ez * cosR;
        animatedEmaItems.push({
          ex,
          ey: row.y,
          ez,
          localRotY,
          localRotZ,
          baseRotZ,
          wx,
          wz,
          phase: emaIndex * 0.52,
        });

        dummy.position.set(ex, row.y, ez);
        dummy.rotation.set(0, 0, baseRotZ);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        emaCordInst.setMatrixAt(emaIndex, dummy.matrix);

        childDummy.position.set(0, -0.125, 0);
        childDummy.rotation.set(0, localRotY, localRotZ);
        childDummy.scale.setScalar(1);
        childDummy.updateMatrix();
        tmpChildMat.multiplyMatrices(dummy.matrix, childDummy.matrix);
        emaPlaqueInst.setMatrixAt(emaIndex, tmpChildMat);

        emaIndex++;
      }
    }
    emaCordInst.instanceMatrix.needsUpdate = true;
    emaPlaqueInst.instanceMatrix.needsUpdate = true;
    g.add(emaCordInst, emaPlaqueInst);

    root.add(g);
  }

  /** 3.4 神签绳架（36 枚折纸白色神签合并为单几何 InstancedMesh，关闭 castShadow，削减 113 Draw Calls） */
  function buildOmikujiRack() {
    const cfg = SHRINE.omikujiRack;
    const g = new THREE.Group();
    g.name = 'OmikujiRack';
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.rotation.y = cfg.rotY;
    g.updateMatrix();

    const batch = staticBatch.scope(g.matrix);
    const rackW = 1.48;
    const rackH = 1.38;
    const postGeom = new THREE.BoxGeometry(0.08, rackH, 0.08);
    const footGeom = new THREE.BoxGeometry(0.08, 0.08, 0.42);
    for (const sx of [-1, 1]) {
      batch.add(postGeom, shared.darkWood, {
        position: [sx * (rackW * 0.5), rackH * 0.5, 0],
        outline: true,
        outlineScale: 1.04,
      });
      batch.add(footGeom, shared.darkWood, { position: [sx * (rackW * 0.5), 0.04, 0] });
    }
    batch.add(new THREE.BoxGeometry(rackW + 0.16, 0.08, 0.10), shared.darkWood, { position: [0, rackH, 0] });

    const rowYs = [1.18, 0.96, 0.74, 0.52];
    const ropeGeom = new THREE.CylinderGeometry(0.008, 0.008, rackW, 6);
    for (const ry of rowYs) {
      batch.add(ropeGeom, mats.ropeDark, {
        position: [0, ry, 0],
        rotation: [0, 0, Math.PI / 2],
        castShadow: false,
      });
    }

    // 预合并单枚折纸神签（结 + 左签条 + 右签条）为 1 份几何体
    const omiParts = [];
    const knotG = new THREE.BoxGeometry(0.032, 0.026, 0.022);
    omiParts.push(knotG);

    const leftStrip = new THREE.BoxGeometry(0.022, 0.15, 0.008);
    leftStrip.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(-0.014, -0.072, 0.008),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0.15, -0.18)),
        new THREE.Vector3(1, 1, 1)
      )
    );
    omiParts.push(leftStrip);

    const rightStrip = new THREE.BoxGeometry(0.022, 0.15, 0.008);
    rightStrip.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(0.014, -0.068, -0.008),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, -0.12, 0.20)),
        new THREE.Vector3(1, 1, 1)
      )
    );
    omiParts.push(rightStrip);

    const omikujiSingleGeom = mergeGeometriesSafe(omiParts);
    omiParts.forEach((p) => p.dispose());

    omikujiInst = new THREE.InstancedMesh(omikujiSingleGeom, mats.shidePaper, 36);
    omikujiInst.castShadow = false;
    omikujiInst.receiveShadow = true;

    const cosR = Math.cos(cfg.rotY);
    const sinR = Math.sin(cfg.rotY);
    let idx = 0;

    for (const ry of rowYs) {
      for (let i = 0; i < 9; i++) {
        const u = (i + 0.5) / 9;
        const ox = (u - 0.5) * (rackW - 0.16) + (hash1D(idx, 401) - 0.5) * 0.04;
        dummy.position.set(ox, ry, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        omikujiInst.setMatrixAt(idx, dummy.matrix);

        animatedOmikujiItems.push({
          ox,
          ry,
          wx: cfg.x + ox * cosR,
          wz: cfg.z - ox * sinR,
          phase: idx * 0.63,
        });
        idx++;
      }
    }
    omikujiInst.instanceMatrix.needsUpdate = true;
    g.add(omikujiInst);

    root.add(g);
  }

  /** 3.5 奉纳酒樽（2 排 10 只彩纹酒樽静态合批，装饰箍关闭 castShadow） */
  function buildSakeBarrels() {
    const cfg = SHRINE.sakeBarrels;
    const barrelsMat = new THREE.Matrix4().compose(
      new THREE.Vector3(cfg.x, cfg.y, cfg.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, cfg.rotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    const batch = staticBatch.scope(barrelsMat);
    const barrelR = 0.21;
    const barrelH = 0.44;
    const spacing = 0.45;
    const countPerRow = 5;
    const rackW = countPerRow * spacing + 0.28;

    batch.add(new THREE.BoxGeometry(rackW, 0.16, 0.62), shared.darkWood, { position: [0, 0.08, 0] });
    const postGeom = new THREE.BoxGeometry(0.10, 1.48, 0.10);
    for (const sx of [-1, 1]) {
      batch.add(postGeom, shared.darkWood, { position: [sx * (rackW * 0.5 - 0.05), 0.80, -0.22] });
    }
    batch.add(new THREE.BoxGeometry(rackW + 0.18, 0.07, 0.78), shared.roofTile, {
      position: [0, 1.56, 0.02],
      rotation: [0.16, 0, 0],
      outline: true,
      outlineScale: 1.02,
    });

    const cylGeom = new THREE.CylinderGeometry(barrelR, barrelR, barrelH, 16, 1, true);
    const capGeom = new THREE.CircleGeometry(barrelR, 16);
    const hoopGeom = new THREE.TorusGeometry(barrelR + 0.008, 0.015, 6, 16);

    for (let row = 0; row < 2; row++) {
      const y = 0.16 + barrelH * 0.5 + row * (barrelH + 0.02);
      for (let i = 0; i < countPerRow; i++) {
        const bx = (i - (countPerRow - 1) * 0.5) * spacing;
        const bm = new THREE.Matrix4().compose(
          new THREE.Vector3(bx, y, 0.02),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI * 0.5, 0)),
          new THREE.Vector3(1, 1, 1)
        );
        batch.add(cylGeom, mats.sakeBarrelSide, { outline: true, outlineScale: 1.03, parentMatrix: bm });
        batch.add(capGeom, mats.sakeWoodTop, {
          position: [0, barrelH * 0.5, 0],
          rotation: [-Math.PI / 2, 0, 0],
          castShadow: false,
          parentMatrix: bm,
        });
        batch.add(capGeom, mats.sakeWoodTop, {
          position: [0, -barrelH * 0.5, 0],
          rotation: [Math.PI / 2, 0, 0],
          castShadow: false,
          parentMatrix: bm,
        });
        // 酒樽装饰箍关闭 castShadow
        batch.add(hoopGeom, mats.rope, {
          position: [0, barrelH * 0.34, 0],
          rotation: [Math.PI / 2, 0, 0],
          castShadow: false,
          parentMatrix: bm,
        });
        batch.add(hoopGeom, mats.rope, {
          position: [0, -barrelH * 0.34, 0],
          rotation: [Math.PI / 2, 0, 0],
          castShadow: false,
          parentMatrix: bm,
        });
      }
    }


  }

  // =========================================================================
  // 4. 稻荷小祠（右后角 +12.15, 2.80, -11.80）
  // =========================================================================

  /** 辅助：向静态合批器写入石雕灵狐 */
  function addFoxStatueToBatch(batch, x, y, z, rotY, isLeft) {
    const fm = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );

    batch.add(new THREE.BoxGeometry(0.40, 0.32, 0.44), shared.stoneDark, { position: [0, 0.16, 0], parentMatrix: fm });
    batch.add(new THREE.BoxGeometry(0.46, 0.08, 0.50), shared.stone, { position: [0, 0.34, 0], parentMatrix: fm });

    const fy = 0.38;
    batch.add(new THREE.CylinderGeometry(0.085, 0.13, 0.46, 10), mats.stoneLight, {
      position: [0, fy + 0.23, 0],
      outline: true,
      outlineScale: 1.035,
      parentMatrix: fm,
    });
    const legGeom = new THREE.CylinderGeometry(0.032, 0.036, 0.30, 7);
    for (const sx of [-1, 1]) {
      batch.add(legGeom, shared.stone, { position: [sx * 0.055, fy + 0.15, 0.09], parentMatrix: fm });
    }

    const hm = new THREE.Matrix4().makeTranslation(0, fy + 0.54, 0.04).premultiply(fm);
    batch.add(new THREE.SphereGeometry(0.10, 10, 8), mats.stoneLight, { outline: true, outlineScale: 1.04, parentMatrix: hm });
    batch.add(new THREE.ConeGeometry(0.055, 0.18, 8), mats.stoneLight, {
      position: [0, -0.02, 0.14],
      rotation: [Math.PI / 2, 0, 0],
      parentMatrix: hm,
    });
    const earGeom = new THREE.ConeGeometry(0.035, 0.14, 5);
    for (const sx of [-1, 1]) {
      batch.add(earGeom, shared.stone, {
        position: [sx * 0.065, 0.12, -0.02],
        rotation: [0, 0, -sx * 0.16],
        castShadow: false,
        parentMatrix: hm,
      });
    }
    if (isLeft) {
      batch.add(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), mats.goldAccent, {
        position: [0, -0.04, 0.20],
        rotation: [0, 0, Math.PI / 2],
        castShadow: false,
        parentMatrix: hm,
      });
    } else {
      batch.add(new THREE.SphereGeometry(0.038, 8, 6), mats.goldAccent, {
        position: [0, -0.04, 0.20],
        castShadow: false,
        parentMatrix: hm,
      });
    }

    // 红色布围兜（细小件关闭 castShadow）
    batch.add(new THREE.TorusGeometry(0.092, 0.016, 6, 12), shared.crimsonCloth, {
      position: [0, fy + 0.43, 0.02],
      rotation: [Math.PI / 2 + 0.15, 0, 0],
      castShadow: false,
      parentMatrix: fm,
    });
    const bibShape = new THREE.Shape();
    bibShape.moveTo(-0.09, 0);
    bibShape.lineTo(0.09, 0);
    bibShape.lineTo(0.0, -0.17);
    bibShape.closePath();
    batch.add(new THREE.ShapeGeometry(bibShape), shared.crimsonCloth, {
      position: [0, fy + 0.42, 0.115],
      rotation: [-0.22, 0, 0],
      castShadow: false,
      parentMatrix: fm,
    });

    const tailPts = [
      new THREE.Vector3(0, fy + 0.10, -0.10),
      new THREE.Vector3(0, fy + 0.26, -0.22),
      new THREE.Vector3(0, fy + 0.52, -0.18),
      new THREE.Vector3(0, fy + 0.64, -0.11),
    ];
    batch.add(createTaperedTube(tailPts, 0.055, 0.088, 12, 7), mats.stoneLight, {
      outline: true,
      outlineScale: 1.035,
      parentMatrix: fm,
    });
  }

  function buildInariSubShrine() {
    const cfg = SHRINE.inari;
    const g = new THREE.Group();
    g.name = 'InariSubShrine';
    const batch = staticBatch;

    // 1. 沿 toriiZs 排布 5 座缩小版朱红小鸟居 + 石板小径（全部静态合批）
    const miniKasagiGeom = createCurvedKasagiGeometry(1.42, 0.075, 0.13, 0.10, 12);
    const miniShimakiGeom = createCurvedKasagiGeometry(1.32, 0.06, 0.10, 0.08, 12);
    const miniSlabGeom = new THREE.BoxGeometry(0.95, 0.04, 0.56);
    const miniFootGeom = new THREE.CylinderGeometry(0.075, 0.095, 0.16, 8);
    const miniPillarGeom = new THREE.CylinderGeometry(0.056, 0.065, 1.56, 10);
    const miniNukiGeom = new THREE.BoxGeometry(1.22, 0.07, 0.06);
    const miniPlaqueGeom = new THREE.BoxGeometry(0.16, 0.24, 0.035);

    cfg.toriiZs.forEach((tz) => {
      const tm = new THREE.Matrix4().makeTranslation(cfg.toriiX, 2.80, tz);
      batch.add(miniSlabGeom, shared.stone, { position: [0, 0.02, 0], castShadow: false, parentMatrix: tm });
      for (const sx of [-1, 1]) {
        batch.add(miniFootGeom, mats.toriiBlack, { position: [sx * 0.44, 0.08, 0], parentMatrix: tm });
        batch.add(miniPillarGeom, mats.vermilion, {
          position: [sx * 0.44, 0.86, 0],
          rotation: [0, 0, sx * 0.025],
          outline: true,
          outlineScale: 1.04,
          parentMatrix: tm,
        });
      }
      batch.add(miniNukiGeom, mats.vermilion, { position: [0, 1.32, 0], parentMatrix: tm });
      batch.add(miniShimakiGeom, mats.vermilion, { position: [0, 1.60, 0], parentMatrix: tm });
      batch.add(miniKasagiGeom, mats.toriiBlack, {
        position: [0, 1.66, 0],
        outline: true,
        outlineScale: 1.03,
        parentMatrix: tm,
      });
      batch.add(miniPlaqueGeom, mats.toriiBlack, { position: [0, 1.46, 0.04], castShadow: false, parentMatrix: tm });
    });

    // 2. 小径两旁 8 面飘动书法帜旗（竖竹杆合批；旗面交替「奉納」与「稲荷大明神」+ 朱红印章）
    const flagZs = [-8.35, -9.05, -9.75, -10.42];
    const flagPoleGeom = new THREE.CylinderGeometry(0.015, 0.018, 1.38, 6);
    const flagArmGeom = new THREE.CylinderGeometry(0.010, 0.010, 0.34, 6);
    let flagIdx = 0;

    for (const fz of flagZs) {
      for (const side of [-1, 1]) {
        const fx = cfg.toriiX + side * 0.72;
        batch.add(flagPoleGeom, shared.bamboo, { position: [fx, 2.80 + 0.69, fz], castShadow: false });

        const armPivot = new THREE.Group();
        armPivot.position.set(fx, 2.80 + 1.32, fz);
        const baseYaw = 0;
        const armSign = side > 0 ? -1 : 1;
        armPivot.rotation.y = baseYaw;
        armPivot.add(makeMesh(flagArmGeom, shared.bamboo, {
          position: [armSign * 0.16, 0, 0],
          rotation: [0, 0, Math.PI / 2],
          castShadow: false,
        }));

        const clothGeom = new THREE.PlaneGeometry(0.30, 0.76, 6, 10);
        clothGeom.translate(armSign * 0.16, -0.39, 0);
        const basePos = new Float32Array(clothGeom.attributes.position.array);
        const flagMat = flagIdx % 2 === 0 ? mats.inariFlagHono : mats.inariFlagMyojin;
        const clothMesh = makeMesh(clothGeom, flagMat, { castShadow: false });
        armPivot.add(clothMesh);
        g.add(armPivot);

        animatedFlags.push({
          armPivot,
          geom: clothGeom,
          basePos,
          wx: fx,
          wz: fz,
          phase: flagIdx * 0.95,
          baseYaw,
        });
        flagIdx++;
      }
    }

    // 3. 精致稻荷小祠本体（静态合批）
    const sm = new THREE.Matrix4().makeTranslation(cfg.shrine.x, cfg.shrine.y, cfg.shrine.z);
    batch.add(new THREE.BoxGeometry(1.48, 0.24, 1.36), shared.stoneDark, { position: [0, 0.12, 0.04], parentMatrix: sm });
    batch.add(new THREE.BoxGeometry(1.24, 0.14, 0.42), shared.stone, { position: [0, 0.07, 0.86], parentMatrix: sm });
    batch.add(new THREE.BoxGeometry(1.16, 0.14, 0.30), mats.stoneLight, { position: [0, 0.20, 0.62], parentMatrix: sm });

    const sy = 0.24;
    batch.add(new THREE.BoxGeometry(1.04, 0.92, 0.88), shared.plaster, { position: [0, sy + 0.46, -0.06], parentMatrix: sm });
    const sColGeom = new THREE.CylinderGeometry(0.048, 0.052, 0.96, 8);
    for (const sx of [-1, 1]) {
      for (const sz of [-0.46, 0.34]) {
        batch.add(sColGeom, mats.vermilion, { position: [sx * 0.50, sy + 0.48, sz], parentMatrix: sm });
      }
    }
    batch.add(new THREE.BoxGeometry(0.48, 0.64, 0.06), shared.darkWood, { position: [0, sy + 0.38, 0.39], parentMatrix: sm });
    batch.add(createShimenawaGeometry(0.92, 0.08, 0.04, 0.018, 14, 6), mats.rope, {
      position: [0, sy + 0.82, 0.46],
      castShadow: false,
      parentMatrix: sm,
    });
    batch.add(new THREE.SphereGeometry(0.055, 8, 6), shared.brass, { position: [0, sy + 0.72, 0.46], castShadow: false, parentMatrix: sm });
    batch.add(new THREE.CylinderGeometry(0.018, 0.016, 0.38, 6), mats.redCord, { position: [0, sy + 0.50, 0.46], castShadow: false, parentMatrix: sm });

    batch.add(createCurvedRoofSlope(1.66, 1.15, 0.48, 0.09, 0.06, 6, 8), shared.roofTile, {
      position: [0, sy + 1.46, 0.38],
      outline: true,
      outlineScale: 1.03,
      parentMatrix: sm,
    });
    batch.add(createCurvedRoofSlope(1.66, 0.88, 0.42, 0.06, 0.06, 6, 6), shared.roofTile, {
      position: [0, sy + 1.46, -0.46],
      rotation: [0, Math.PI, 0],
      outline: true,
      outlineScale: 1.03,
      parentMatrix: sm,
    });
    batch.add(new THREE.BoxGeometry(1.70, 0.11, 0.14), shared.roofTile, { position: [0, sy + 1.48, -0.06], parentMatrix: sm });
    const miniChigiGeom = new THREE.BoxGeometry(0.05, 0.48, 0.07);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        batch.add(miniChigiGeom, shared.darkWood, {
          position: [sx * 0.48, sy + 1.56, -0.06],
          rotation: [sz * 0.55, 0, 0],
          castShadow: false,
          parentMatrix: sm,
        });
      }
    }

    // 4. 8 只迷你白瓷小狐狸像 + 迷你酒杯 + 供品果盘（全部静态合批且关闭 castShadow）
    const mfBodyG = new THREE.CylinderGeometry(0.024, 0.038, 0.11, 8);
    const mfHeadG = new THREE.SphereGeometry(0.030, 8, 6);
    const mfSnoutG = new THREE.ConeGeometry(0.015, 0.048, 6);
    const mfEarG = new THREE.ConeGeometry(0.012, 0.044, 4);
    const mfBibG = new THREE.ConeGeometry(0.026, 0.04, 4);
    const mfTailG = new THREE.ConeGeometry(0.020, 0.09, 6);

    const miniFoxPlacements = [
      [-0.44, 0.27, 0.56, 0.20, 0.95],
      [-0.24, 0.27, 0.60, 0.10, 1.08],
      [0.24, 0.27, 0.60, -0.10, 1.05],
      [0.44, 0.27, 0.56, -0.22, 0.92],
      [-0.48, 0.14, 0.84, 0.30, 0.88],
      [-0.28, 0.14, 0.88, 0.14, 0.82],
      [0.28, 0.14, 0.88, -0.12, 0.86],
      [0.48, 0.14, 0.84, -0.28, 0.90],
    ];
    for (const [mx, my, mz, ry, sc] of miniFoxPlacements) {
      const mfm = new THREE.Matrix4()
        .compose(
          new THREE.Vector3(mx, my, mz),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
          new THREE.Vector3(sc, sc, sc)
        )
        .premultiply(sm);
      batch.add(mfBodyG, shared.whiteCeramic, { position: [0, 0.055, 0], castShadow: false, parentMatrix: mfm });
      batch.add(mfHeadG, shared.whiteCeramic, { position: [0, 0.125, 0.01], castShadow: false, parentMatrix: mfm });
      batch.add(mfSnoutG, shared.whiteCeramic, { position: [0, 0.118, 0.042], rotation: [Math.PI / 2, 0, 0], castShadow: false, parentMatrix: mfm });
      for (const sx of [-1, 1]) {
        batch.add(mfEarG, shared.whiteCeramic, { position: [sx * 0.018, 0.16, 0.005], castShadow: false, parentMatrix: mfm });
      }
      batch.add(mfBibG, shared.crimsonCloth, { position: [0, 0.09, 0.028], rotation: [Math.PI, 0, 0], castShadow: false, parentMatrix: mfm });
      batch.add(mfTailG, shared.whiteCeramic, { position: [0, 0.075, -0.045], rotation: [-0.35, 0, 0], castShadow: false, parentMatrix: mfm });
    }

    const cupGeom = new THREE.CylinderGeometry(0.028, 0.018, 0.022, 8);
    for (const cx of [-0.11, -0.04, 0.04, 0.11]) {
      batch.add(cupGeom, shared.whiteCeramic, { position: [cx, 0.151, 0.88], castShadow: false, parentMatrix: sm });
    }
    batch.add(new THREE.BoxGeometry(0.24, 0.03, 0.16), shared.warmWood, { position: [0, 0.285, 0.60], castShadow: false, parentMatrix: sm });
    const tofuGeom = new THREE.ConeGeometry(0.045, 0.032, 3);
    batch.add(tofuGeom, mats.offeringTofu, { position: [-0.04, 0.315, 0.60], castShadow: false, parentMatrix: sm });
    batch.add(tofuGeom, mats.offeringTofu, { position: [0.02, 0.315, 0.58], rotation: [0, 0.8, 0], castShadow: false, parentMatrix: sm });
    batch.add(new THREE.SphereGeometry(0.026, 8, 6), mats.offeringOrange, { position: [0.07, 0.32, 0.62], castShadow: false, parentMatrix: sm });

    // 5. 小祠前一对石雕狐像
    cfg.foxes.forEach((fc, idx) => {
      addFoxStatueToBatch(batch, fc.x, fc.y, fc.z, idx === 0 ? 0.22 : -0.22, idx === 0);
      addMossClump(fc.x + (idx === 0 ? -0.22 : 0.22), fc.y + 0.05, fc.z + 0.16, 0.16, 0.06, 0.15, idx * 1.4);
    });

    // 6. 稻荷参道暖色灯笼补光（不投射阴影，柔和照亮小祠、狐像、小鸟居与书法帜旗）
    inariFillLight = new THREE.PointLight(0xffb860, 0.45, 7.5, 1.5);
    inariFillLight.position.set(cfg.shrine.x, cfg.shrine.y + 1.50, cfg.shrine.z + 1.45);
    inariFillLight.castShadow = false;
    g.add(inariFillLight);

    root.add(g);
  }

  // =========================================================================
  // 5. 批量实例化落叶与青苔（极大节省 Draw Calls，均关闭 castShadow）
  // =========================================================================
  function buildInstancedDecor() {
    if (mossTransforms.length > 0) {
      const mossGeom = new THREE.SphereGeometry(0.5, 7, 5);
      mossGeom.scale(1, 0.55, 1);
      const mossInst = new THREE.InstancedMesh(mossGeom, shared.moss, mossTransforms.length);
      mossTransforms.forEach((m, i) => mossInst.setMatrixAt(i, m));
      mossInst.instanceMatrix.needsUpdate = true;
      mossInst.castShadow = false;
      mossInst.receiveShadow = true;
      root.add(mossInst);
    }

    const mapleGeom = createMapleLeafGeometry(0.16);
    const ginkgoGeom = createGinkgoLeafGeometry(0.15);

    if (mapleRedTransforms.length > 0) {
      const im = new THREE.InstancedMesh(mapleGeom, mats.mapleRed, mapleRedTransforms.length);
      mapleRedTransforms.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = false;
      root.add(im);
    }
    if (mapleOrangeTransforms.length > 0) {
      const im = new THREE.InstancedMesh(mapleGeom, mats.mapleOrange, mapleOrangeTransforms.length);
      mapleOrangeTransforms.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = false;
      root.add(im);
    }
    if (ginkgoTransforms.length > 0) {
      const im = new THREE.InstancedMesh(ginkgoGeom, mats.ginkgoGold, ginkgoTransforms.length);
      ginkgoTransforms.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = false;
      root.add(im);
    }
  }

  // 构建所有子系统
  buildMainTorii();
  buildStonePillar();
  buildStoneSteps();
  buildStoneLanterns();
  buildPaperLanternString();
  buildChozuya();
  buildHonden();
  buildKomainu();
  buildEmaRack();
  buildOmikujiRack();
  buildSakeBarrels();
  buildInariSubShrine();
  staticBatch.flush(root, 'ShrineStatic');
  buildInstancedDecor();

  // =========================================================================
  // 6. 确定性每帧更新 update(simCtx)
  // =========================================================================
  function update(simCtx) {
    const t = simCtx.t;
    const isExport = simCtx.mode === 'export';
    const dusk = isExport ? 0 : clamp(simCtx.mood?.dusk || 0, 0, 1);
    const night = isExport ? 0 : clamp(simCtx.mood?.night || 0, 0, 1);
    const afternoon = isExport ? 1 : clamp(simCtx.mood?.afternoon ?? Math.max(0, 1 - dusk - night), 0, 1);
    const eveningMix = dusk + night;

    // 1. 鸟居与社殿纸垂：微风轻摇，阵风吹过时明显摆起
    for (let i = 0; i < animatedShides.length; i++) {
      const item = animatedShides[i];
      const w = simCtx.windAt(item.wx, item.wz);
      const sway = (0.06 + w.gust * 0.42) * Math.sin(t * (2.2 + w.gust * 2.5) + item.phase) * item.amp;
      const push = w.gust * 0.34 * item.amp;
      item.pivot.rotation.z = sway + push;
      item.pivot.rotation.x = Math.cos(t * 1.9 + item.phase) * (0.04 + w.gust * 0.22);
    }

    // 2. 参道 7 盏红白纸提灯：率先响应阵风摆动 + 云影与黄昏/夜景暖光点亮
    let lanternCloudMax = 0;
    for (let i = 0; i < animatedLanterns.length; i++) {
      const item = animatedLanterns[i];
      const w = simCtx.windAt(item.wx, item.wz);
      const c = simCtx.cloudShadowAt(item.wx, item.wz);
      if (c > lanternCloudMax) lanternCloudMax = c;
      const swingZ = (0.04 + w.gust * 0.32) * Math.sin(t * 2.1 + item.phase) + w.gust * 0.26;
      const swingX = (0.03 + w.gust * 0.16) * Math.cos(t * 1.7 + item.phase);
      item.pivot.rotation.z = swingZ;
      item.pivot.rotation.x = swingX;
    }

    const nightBreath = eveningMix > 0.001 ? 1.0 + Math.sin(t * 2.3) * 0.035 * clamp(eveningMix, 0, 1) : 1.0;
    mats.paperLanternRed.emissiveIntensity = (0.32 + lanternCloudMax * 0.65 + dusk * 0.62 + night * 1.18) * nightBreath;
    mats.paperLanternWhite.emissiveIntensity = (0.40 + lanternCloudMax * 0.72 + dusk * 0.68 + night * 1.25) * nightBreath;
    const shrineCloud = simCtx.cloudShadowAt(SHRINE.honden.x, SHRINE.honden.z);
    mats.lanternGlow.emissiveIntensity = (0.60 + Math.max(lanternCloudMax, shrineCloud) * 0.85 + dusk * 0.78 + night * 1.50) * nightBreath;
    mats.mirrorSilver.emissiveIntensity = 0.32 + dusk * 0.12 + night * 0.26;
    if (hondenInnerLight) {
      hondenInnerLight.intensity = (1.85 + shrineCloud * 1.15 + dusk * 0.95 + night * 1.95) * nightBreath;
    }
    if (inariFillLight) {
      const inariBase = afternoon * 0.45 + dusk * 1.4 + night * 2.2;
      const inariFlicker = 1.0 + Math.sin(t * 3.1 + 0.7) * 0.04;
      inariFillLight.intensity = inariBase * inariFlicker;
    }
    const flagEmissive = isExport ? 0.0 : dusk * 0.12 + night * 0.18;
    mats.inariFlagHono.emissiveIntensity = flagEmissive;
    mats.inariFlagMyojin.emissiveIntensity = flagEmissive;

    // 3. 社殿彩铃绳轻缓摇曳 + 点击摇铃阻尼钟摆与 8 粒暖金祈愿光点
    const bellPulse = clamp(simCtx.interactions?.bellPulse || 0, 0, 1);
    if (bellRopePivot) {
      const w = simCtx.windAt(SHRINE.honden.x, SHRINE.honden.z + 1.5);
      const baseZ = Math.sin(t * 1.35) * (0.025 + w.gust * 0.12) + w.gust * 0.08;
      const baseX = Math.cos(t * 1.1) * (0.018 + w.gust * 0.07);
      if (bellPulse > 0.001) {
        const progress = 1.0 - bellPulse;
        const swingX = Math.sin(progress * Math.PI * 6.5) * 0.36 * bellPulse;
        const swingZ = Math.cos(progress * Math.PI * 5.0) * 0.25 * bellPulse;
        bellRopePivot.rotation.x = baseX + swingX;
        bellRopePivot.rotation.z = baseZ + swingZ;
        bellRopePivot.rotation.y = Math.sin(progress * Math.PI * 9.0) * 0.14 * bellPulse;
      } else {
        bellRopePivot.rotation.x = baseX;
        bellRopePivot.rotation.z = baseZ;
        bellRopePivot.rotation.y = 0;
      }
    }

    if (bellMotesInst) {
      if (bellPulse > 0.001) {
        bellMotesInst.visible = true;
        const progress = 1.0 - bellPulse;
        mats.bellMote.opacity = clamp(bellPulse * 1.15, 0, 0.88);
        for (let i = 0; i < bellMoteData.length; i++) {
          const md = bellMoteData[i];
          const u = clamp((progress - md.stagger) / Math.max(0.25, 1.0 - md.stagger), 0, 1);
          const env = Math.sin(u * Math.PI) * clamp(bellPulse * 1.35, 0, 1);
          const ang = md.angle0 + u * 1.45 * md.spinDir;
          const r = md.rad0 + u * 0.28;
          const mx = Math.cos(ang) * r;
          const my = md.baseY + u * md.riseH + Math.sin(u * Math.PI * 2 + i) * 0.035;
          const mz = md.baseZ + Math.sin(ang) * r;
          dummy.position.set(mx, my, mz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(Math.max(0.0001, env * md.scaleBase));
          dummy.updateMatrix();
          bellMotesInst.setMatrixAt(i, dummy.matrix);
        }
        bellMotesInst.instanceMatrix.needsUpdate = true;
      } else if (bellMotesInst.visible) {
        bellMotesInst.visible = false;
        mats.bellMote.opacity = 0;
      }
    }

    // 4. 28 块绘马成排轻晃（InstancedMesh 批量更新）
    if (emaPlaqueInst && emaCordInst) {
      for (let i = 0; i < animatedEmaItems.length; i++) {
        const item = animatedEmaItems[i];
        const w = simCtx.windAt(item.wx, item.wz);
        const wave = Math.sin(t * (2.6 + w.gust * 3.2) + item.phase);
        const rotX = wave * (0.04 + w.gust * 0.34) + w.gust * 0.18;
        const rotZ = item.baseRotZ + Math.cos(t * 2.1 + item.phase) * (0.02 + w.gust * 0.12);

        dummy.position.set(item.ex, item.ey, item.ez);
        dummy.rotation.set(rotX, 0, rotZ);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        tmpParentMat.copy(dummy.matrix);
        emaCordInst.setMatrixAt(i, tmpParentMat);

        childDummy.position.set(0, -0.125, 0);
        childDummy.rotation.set(0, item.localRotY, item.localRotZ);
        childDummy.scale.setScalar(1);
        childDummy.updateMatrix();
        tmpChildMat.multiplyMatrices(tmpParentMat, childDummy.matrix);
        emaPlaqueInst.setMatrixAt(i, tmpChildMat);
      }
      emaCordInst.instanceMatrix.needsUpdate = true;
      emaPlaqueInst.instanceMatrix.needsUpdate = true;
    }

    // 5. 36 枚折纸白色神签微颤（InstancedMesh 批量更新）
    if (omikujiInst) {
      for (let i = 0; i < animatedOmikujiItems.length; i++) {
        const item = animatedOmikujiItems[i];
        const w = simCtx.windAt(item.wx, item.wz);
        const rotX = Math.sin(t * 3.4 + item.phase) * (0.05 + w.gust * 0.30) + w.gust * 0.16;
        dummy.position.set(item.ox, item.ry, 0);
        dummy.rotation.set(rotX, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        omikujiInst.setMatrixAt(i, dummy.matrix);
      }
      omikujiInst.instanceMatrix.needsUpdate = true;
    }

    // 6. 稻荷小径 8 面书法帜旗飘动（顶点波浪变形 + 绕杆偏转）
    for (let i = 0; i < animatedFlags.length; i++) {
      const f = animatedFlags[i];
      const w = simCtx.windAt(f.wx, f.wz);
      const strength = 0.25 + w.gust * 0.95;
      f.armPivot.rotation.y = f.baseYaw + Math.sin(t * 2.2 + f.phase) * 0.14 * strength;

      const pos = f.geom.attributes.position;
      const base = f.basePos;
      for (let v = 0; v < pos.count; v++) {
        const bx = base[v * 3];
        const by = base[v * 3 + 1];
        const dropFactor = clamp(-by / 0.76, 0, 1);
        const edgeDist = Math.abs(bx);
        const edgeFactor = clamp(edgeDist / 0.32, 0, 1);
        const amp = (0.025 + w.gust * 0.075) * (0.35 + dropFactor * 0.65) * (0.4 + edgeFactor * 0.6);
        const waveZ = Math.sin(t * (4.2 + w.gust * 3.5) - by * 7.5 + edgeDist * 5.0 + f.phase) * amp;
        pos.setZ(v, waveZ);
      }
      pos.needsUpdate = true;
    }

    // 7. 手水舍清水流动、水面涟漪与花手水微动（InstancedMesh 批量更新）
    if (waterStreamMesh) {
      const pulse = 1.0 + Math.sin(t * 11.0) * 0.08;
      waterStreamMesh.scale.set(pulse, 1.0, pulse);
    }
    if (overflowStreamMesh) {
      overflowStreamMesh.position.y = 0.095 + Math.sin(t * 6.0) * 0.003;
    }
    for (let i = 0; i < ripples.length; i++) {
      const r = ripples[i];
      const u = (t * 0.65 + r.phase) % 1.0;
      const sc = 0.6 + u * 3.8;
      r.mesh.scale.setScalar(sc);
      r.mesh.visible = u < 0.92;
    }
    if (flowerPetalsInst && flowerCentersInst) {
      for (let i = 0; i < animatedFlowerItems.length; i++) {
        const fl = animatedFlowerItems[i];
        dummy.position.set(fl.fx, fl.baseY + Math.sin(t * 1.8 + fl.phase) * 0.004, fl.fz);
        dummy.rotation.set(0, Math.sin(t * 0.6 + fl.phase) * 0.18, 0);
        dummy.scale.setScalar(fl.sc);
        dummy.updateMatrix();
        flowerPetalsInst.setMatrixAt(i, dummy.matrix);
        flowerCentersInst.setMatrixAt(i, dummy.matrix);
      }
      flowerPetalsInst.instanceMatrix.needsUpdate = true;
      flowerCentersInst.instanceMatrix.needsUpdate = true;
    }
  }

  return { group: root, update };
}
