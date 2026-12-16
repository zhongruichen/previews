import * as THREE from 'three';
import { STUDIO, POOL, SHRINE, GARDEN, sampleTerrainHeight } from '../core/layout.js';
import { PALETTE, GLOBAL_UNIFORMS, createToonMaterial } from '../core/materials.js';
import {
  clamp,
  lerp,
  smoothstep,
  hash1D,
  STREAM_CURVE,
  waveHeight,
  shishiOdoshiState,
  TOUR_DURATION,
} from '../core/events.js';
import {
  makeMesh,
  createTaperedTube,
  createMapleLeafGeometry,
  createGinkgoLeafGeometry,
} from '../core/geometry.js';
import { createGodRayMaterial } from '../render/SpecialShaders.js';

const UP = new THREE.Vector3(0, 1, 0);
const TWO_PI = Math.PI * 2;

function modPos(x, m) {
  return ((x % m) + m) % m;
}

function wrapAngle(a) {
  let r = (a + Math.PI) % TWO_PI;
  if (r < 0) r += TWO_PI;
  return r - Math.PI;
}

/** 自包含 Canvas2D：径向柔光微光浮尘贴图（彻底消除硬边方形感） */
function createSoftDustTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.26, 'rgba(255, 252, 238, 0.78)');
  grad.addColorStop(0.58, 'rgba(255, 244, 212, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 240, 200, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. 暖金色体积光柱（3 道，平行于 uSunDir，穿过银杏树冠后上方，严禁横穿画室正面）+ 80 粒浮尘
 */
function buildGodRaysAndDust(root) {
  const rayGroup = new THREE.Group();
  rayGroup.name = 'GodRaysAndDust';
  root.add(rayGroup);

  const sunDir = GLOBAL_UNIFORMS.uSunDir.value.clone().normalize();
  const rayQuat = new THREE.Quaternion().setFromUnitVectors(UP, sunDir);
  const rayRight = new THREE.Vector3().crossVectors(UP, sunDir).normalize();
  const rayForward = new THREE.Vector3().crossVectors(sunDir, rayRight).normalize();

  // 3 道光柱落点：中排苔地/溪水、水池后岸、右侧石阶（全部位于 x > -2.5，绝不横穿画室正面）
  const rayConfigs = [
    {
      name: 'GodRay_StreamMoss',
      target: new THREE.Vector3(2.15, 0.05, 1.75),
      length: 13.8,
      rTop: 0.72,
      rBot: 1.72,
      baseColor: new THREE.Color(0xffdfa2),
    },
    {
      name: 'GodRay_PoolBackShore',
      target: new THREE.Vector3(2.55, 0.02, 5.75),
      length: 14.5,
      rTop: 0.78,
      rBot: 1.92,
      baseColor: new THREE.Color(0xffdca0),
    },
    {
      name: 'GodRay_ShrineSteps',
      target: new THREE.Vector3(8.15, 1.05, 1.35),
      length: 13.6,
      rTop: 0.68,
      rBot: 1.58,
      baseColor: new THREE.Color(0xffe1a8),
    },
  ];

  const rays = rayConfigs.map((cfg) => {
    const geom = new THREE.CylinderGeometry(cfg.rTop, cfg.rBot, cfg.length, 24, 1, true);
    const mat = createGodRayMaterial();
    mat.uniforms.uColor.value.copy(cfg.baseColor);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = cfg.name;
    mesh.position.copy(cfg.target).addScaledVector(sunDir, cfg.length * 0.48);
    mesh.quaternion.copy(rayQuat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 6;
    rayGroup.add(mesh);
    return { mesh, mat, cfg };
  });

  // 80 粒径向柔光微尘光点（InstancedMesh，夜晚柔和转为星尘/秋夜萤火微光）
  const DUST_COUNT = 80;
  const dustGeom = new THREE.PlaneGeometry(0.115, 0.115);
  const dustMat = new THREE.MeshBasicMaterial({
    color: 0xffebb0,
    map: createSoftDustTexture(),
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dustMesh = new THREE.InstancedMesh(dustGeom, dustMat, DUST_COUNT);
  dustMesh.name = 'GodRayDustMotes';
  dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dustMesh.frustumCulled = false;
  dustMesh.renderOrder = 7;
  const dayDustColor = new THREE.Color(0xffebb0);
  const duskDustColor = new THREE.Color(0xffc982);
  const nightFireflyColor = new THREE.Color(0xffe680);
  const nightStardustColor = new THREE.Color(0xd8ecff);
  const duskRayTint = new THREE.Color(0xffb86c);
  const tmpDustCol = new THREE.Color();
  for (let i = 0; i < DUST_COUNT; i++) {
    tmpDustCol.setHex(i % 3 === 0 ? 0xfff8dc : i % 3 === 1 ? 0xffeeb8 : 0xfff2c8);
    dustMesh.setColorAt(i, tmpDustCol);
  }
  if (dustMesh.instanceColor) dustMesh.instanceColor.needsUpdate = true;
  rayGroup.add(dustMesh);

  const dustData = [];
  for (let i = 0; i < DUST_COUNT; i++) {
    const rayIdx = i < 28 ? 0 : i < 55 ? 1 : 2;
    dustData.push({
      rayIdx,
      u0: 0.08 + hash1D(i, 101) * 0.78,
      rNorm: 0.12 + Math.sqrt(hash1D(i, 102)) * 0.78,
      angle0: hash1D(i, 103) * TWO_PI,
      spiralSpeed: (0.22 + hash1D(i, 104) * 0.35) * (hash1D(i, 105) > 0.5 ? 1 : -1),
      driftSpeed: 0.014 + hash1D(i, 106) * 0.018,
      baseScale: 0.62 + hash1D(i, 107) * 0.95,
      twinklePhase: hash1D(i, 108) * TWO_PI,
      twinkleFreq: 1.4 + hash1D(i, 109) * 1.8,
    });
  }

  const dummy = new THREE.Object3D();
  const pos = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const closestPt = new THREE.Vector3();
  const viewDir = new THREE.Vector3();
  const BASE_RAY_INTENSITY = 0.60; // 降低约 40% 基础强度防止近景白雾过曝

  return {
    update(simCtx) {
      const t = simCtx.t;
      const camPos = simCtx.cameraPos;
      const camTarget = simCtx.cameraTarget;
      let angleFade = 1.0;
      if (camPos && camTarget) {
        viewDir.subVectors(camTarget, camPos);
        if (viewDir.lengthSq() > 1e-6) {
          viewDir.normalize();
          const sunAlign = Math.abs(viewDir.dot(sunDir));
          angleFade = 1.0 - 0.55 * smoothstep(0.45, 0.88, sunAlign);
        }
      }

      const night = clamp(simCtx.mood?.night ?? 0, 0, 1);
      const dusk = clamp(simCtx.mood?.dusk ?? 0, 0, 1);
      const dayRayFade = 1.0 - smoothstep(0.0, 0.85, night);

      const rayDim = [];
      for (let r = 0; r < rays.length; r++) {
        const { mesh, mat, cfg } = rays[r];
        const localCloud = simCtx.cloudShadowAt ? simCtx.cloudShadowAt(cfg.target.x, cfg.target.z) : 0;
        const vis = clamp(1.0 - localCloud * 0.78, 0.08, 1.0);

        let distFade = 1.0;
        if (camPos) {
          toCam.subVectors(camPos, cfg.target);
          const proj = clamp(toCam.dot(sunDir), 0.0, cfg.length);
          closestPt.copy(cfg.target).addScaledVector(sunDir, proj);
          const axisDist = camPos.distanceTo(closestPt);
          const rAtProj = lerp(cfg.rBot, cfg.rTop, proj / cfg.length);
          distFade = smoothstep(rAtProj + 0.8, rAtProj + 4.5, axisDist);
        }

        const rayWeight = vis * BASE_RAY_INTENSITY * distFade * angleFade * dayRayFade;
        mesh.visible = rayWeight > 0.004;
        rayDim.push(lerp(vis * (0.45 + 0.55 * distFade), 0.92, night));
        mat.uniforms.uColor.value
          .copy(cfg.baseColor)
          .lerp(duskRayTint, dusk * 0.55)
          .multiplyScalar(rayWeight);
      }

      const globalVis = clamp(simCtx.sunVisibility ?? 1.0, 0.1, 1.0);
      dustMat.opacity = lerp(0.68 * globalVis, 0.90, night);
      dustMat.color
        .copy(dayDustColor)
        .lerp(duskDustColor, dusk * 0.65)
        .lerp(nightFireflyColor, night * 0.75);

      const isExport = simCtx.mode === 'export' || Boolean(simCtx.isExporting);
      const gustPulse = isExport ? 0 : clamp(simCtx.interactions?.gustPulse || 0, 0, 1);
      const hasGust = gustPulse > 0.01;
      const nightScaleBoost = lerp(1.0, 1.35, night);
      for (let i = 0; i < DUST_COUNT; i++) {
        const d = dustData[i];
        const cfg = rayConfigs[d.rayIdx];
        const u = 0.06 + modPos(d.u0 - t * d.driftSpeed * lerp(1.0, 0.65, night), 0.82);
        let rad = lerp(cfg.rBot, cfg.rTop, u) * d.rNorm * lerp(1.0, 1.28, night);
        let ang = d.angle0 + t * d.spiralSpeed;
        const bob = Math.sin(t * 0.85 + d.twinklePhase) * lerp(0.12, 0.24, night);
        if (hasGust) {
          rad *= 1.0 + gustPulse * 0.45;
          ang += gustPulse * (1.45 + (i % 5) * 0.22) * (d.spiralSpeed >= 0 ? 1 : -1);
        }

        pos.copy(cfg.target)
          .addScaledVector(sunDir, u * cfg.length + bob)
          .addScaledVector(rayRight, Math.cos(ang) * rad)
          .addScaledVector(rayForward, Math.sin(ang) * rad);
        if (hasGust) {
          const gustDrift = gustPulse * (0.48 + d.rNorm * 0.62);
          pos.x += -0.88 * gustDrift;
          pos.z += -0.47 * gustDrift;
          pos.y += Math.sin(t * 4.6 + d.twinklePhase) * 0.20 * gustPulse;
        }

        const edgeFade = smoothstep(0.06, 0.2, u) * (1.0 - smoothstep(0.74, 0.88, u));
        const twinkle = lerp(
          0.55 + 0.45 * Math.sin(t * d.twinkleFreq + d.twinklePhase),
          0.38 + 0.62 * Math.pow(0.5 + 0.5 * Math.sin(t * d.twinkleFreq * 1.15 + d.twinklePhase), 2.0),
          night
        );
        const s = d.baseScale * edgeFade * twinkle * rayDim[d.rayIdx] * nightScaleBoost;

        dummy.position.copy(pos);
        if (camPos) {
          dummy.lookAt(camPos);
        } else {
          dummy.rotation.set(0, ang, 0);
        }
        dummy.scale.setScalar(Math.max(0.0001, s));
        dummy.updateMatrix();
        dustMesh.setMatrixAt(i, dummy.matrix);

        if (night > 0.01) {
          const isStar = i % 3 === 0;
          tmpDustCol.setHex(0xfff5d6).lerp(isStar ? nightStardustColor : nightFireflyColor, night * 0.85);
          dustMesh.setColorAt(i, tmpDustCol);
        } else if (dustMesh.instanceColor) {
          tmpDustCol.setHex(0xffffff);
          dustMesh.setColorAt(i, tmpDustCol);
        }
      }
      dustMesh.instanceMatrix.needsUpdate = true;
      if (dustMesh.instanceColor) {
        dustMesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

/**
 * 2. 双轨迹确定性落叶系统（枫叶 55 + 银杏叶 55 + 阵风期银杏叶雨 50 + 12 片落池涟漪联动 + 8 片顺溪漂叶）
 */
function buildFallingLeavesSystem(root, sharedHooks) {
  const leafGroup = new THREE.Group();
  leafGroup.name = 'DeterministicFallingLeaves';
  root.add(leafGroup);

  const mapleGeom = createMapleLeafGeometry(0.16);
  const ginkgoGeom = createGinkgoLeafGeometry(0.15);

  const mapleMat = createToonMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    subsurface: 0.58,
    rimStrength: 0.35,
  });
  const ginkgoMat = createToonMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    subsurface: 0.62,
    rimStrength: 0.42,
  });

  const MAPLE_COUNT = 55;
  const GINKGO_AMBIENT = 55;
  const GINKGO_GUST = 50;
  const GINKGO_TOTAL = GINKGO_AMBIENT + GINKGO_GUST;
  const STREAM_COUNT = 8;

  const mapleMesh = new THREE.InstancedMesh(mapleGeom, mapleMat, MAPLE_COUNT);
  mapleMesh.name = 'FallingMapleLeaves';
  mapleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mapleMesh.frustumCulled = false;
  mapleMesh.castShadow = false;
  leafGroup.add(mapleMesh);

  const ginkgoMesh = new THREE.InstancedMesh(ginkgoGeom, ginkgoMat, GINKGO_TOTAL);
  ginkgoMesh.name = 'FallingGinkgoLeaves';
  ginkgoMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ginkgoMesh.frustumCulled = false;
  ginkgoMesh.castShadow = false;
  leafGroup.add(ginkgoMesh);

  // 8 片顺溪漂叶（前 5 片枫叶含英雄叶，后 3 片银杏叶）
  const streamMapleMesh = new THREE.InstancedMesh(mapleGeom, mapleMat, 5);
  streamMapleMesh.name = 'StreamMapleLeaves';
  streamMapleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  streamMapleMesh.frustumCulled = false;
  leafGroup.add(streamMapleMesh);

  const streamGinkgoMesh = new THREE.InstancedMesh(ginkgoGeom, ginkgoMat, 3);
  streamGinkgoMesh.name = 'StreamGinkgoLeaves';
  streamGinkgoMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  streamGinkgoMesh.frustumCulled = false;
  leafGroup.add(streamGinkgoMesh);

  const mapleColors = [
    new THREE.Color(PALETTE.mapleDeep),
    new THREE.Color(PALETTE.mapleOrange),
    new THREE.Color(PALETTE.mapleBright),
    new THREE.Color(0xd93822),
  ];
  const ginkgoColors = [
    new THREE.Color(PALETTE.ginkgoGold),
    new THREE.Color(PALETTE.ginkgoBright),
    new THREE.Color(0xf4aa24),
  ];

  // 生成落在甜点水池有效水面内（避开前缘切面与切角抽出扇区）的 12 个确定性落点
  function makePoolTarget(idx) {
    const r = 0.75 + hash1D(idx, 201) * (POOL.innerRadius - 1.25);
    let ang = -Math.PI + hash1D(idx, 202) * TWO_PI;
    // 避开抽出切角扇区 (41° ± 18°)
    const dAng = Math.abs(wrapAngle(ang - POOL.sliceAngleCenter));
    if (dAng < POOL.sliceHalfSpan + 0.14) {
      ang += 0.65;
    }
    let x = POOL.x + Math.cos(ang) * r;
    let z = POOL.z + Math.sin(ang) * r;
    if (z > POOL.frontCutZ - 0.55) {
      z = POOL.z - Math.abs(z - POOL.z) * 0.7;
    }
    return { x, z };
  }

  // 55 片枫叶数据（前 6 片落池联动涟漪，第 7 片落枯山水白砂，其余环绕 6 棵枫树与庭院）
  const mapleData = [];
  for (let i = 0; i < MAPLE_COUNT; i++) {
    mapleMesh.setColorAt(i, mapleColors[i % mapleColors.length]);
    const isPoolLeaf = i < 6;
    let spawnX, spawnY, spawnZ, landX, landZ;
    if (isPoolLeaf) {
      const pt = makePoolTarget(i);
      landX = pt.x;
      landZ = pt.z;
      spawnX = landX + (hash1D(i, 211) - 0.5) * 1.4;
      spawnZ = landZ + (hash1D(i, 212) - 0.5) * 1.4;
      spawnY = 5.2 + hash1D(i, 213) * 2.6;
    } else if (i === 6) {
      // 枯山水白砂上的红叶
      landX = GARDEN.karesansui.x + 0.35;
      landZ = GARDEN.karesansui.z - 0.45;
      spawnX = landX - 0.8;
      spawnZ = landZ - 0.7;
      spawnY = 4.8;
    } else {
      const tree = GARDEN.maples[(i - 7) % GARDEN.maples.length];
      const ang = hash1D(i, 215) * TWO_PI;
      const rad = 0.55 + hash1D(i, 216) * 2.4;
      spawnX = tree.x + Math.cos(ang) * rad;
      spawnZ = tree.z + Math.sin(ang) * rad;
      spawnY = tree.y + 3.4 + hash1D(i, 217) * 2.3;
      landX = clamp(spawnX + (hash1D(i, 218) - 0.5) * 2.8, -12.8, 12.8);
      landZ = clamp(spawnZ + (hash1D(i, 219) - 0.5) * 2.8, -12.8, 12.8);
    }
    mapleData.push({
      isPoolLeaf,
      poolIndex: isPoolLeaf ? i : -1,
      spawnX,
      spawnY,
      spawnZ,
      landX,
      landZ,
      period: isPoolLeaf ? 11.5 + hash1D(i, 221) * 4.5 : 10.0 + hash1D(i, 222) * 6.5,
      phase: hash1D(i, 223) * 18.0,
      fallRatio: isPoolLeaf ? 0.56 : 0.78,
      spiralR: 0.28 + hash1D(i, 224) * 0.42,
      spiralTurns: 2.2 + hash1D(i, 225) * 2.1,
      spinSpeed: (5.2 + hash1D(i, 226) * 4.2) * (hash1D(i, 227) > 0.5 ? 1 : -1),
      scale: 0.85 + hash1D(i, 228) * 0.45,
      driftDirX: (hash1D(i, 229) - 0.5) * 0.35,
      driftDirZ: (hash1D(i, 230) - 0.5) * 0.35,
    });
  }
  mapleMesh.instanceColor.needsUpdate = true;

  // 55 片常驻银杏叶（前 6 片落池联动涟漪，共 12 片落池叶）+ 50 片阵风期金色叶雨
  const ginkgoData = [];
  for (let i = 0; i < GINKGO_TOTAL; i++) {
    ginkgoMesh.setColorAt(i, ginkgoColors[i % ginkgoColors.length]);
    const isGustRain = i >= GINKGO_AMBIENT;
    const isPoolLeaf = !isGustRain && i < 6;

    let spawnX, spawnY, spawnZ, landX, landZ;
    if (isPoolLeaf) {
      const pt = makePoolTarget(i + 6);
      landX = pt.x;
      landZ = pt.z;
      spawnX = landX - 0.6 + (hash1D(i, 311) - 0.5) * 1.4;
      spawnZ = landZ - 1.2 + (hash1D(i, 312) - 0.5) * 1.4;
      spawnY = 5.8 + hash1D(i, 313) * 2.8;
    } else {
      const ang = hash1D(i, 314) * TWO_PI;
      const rad = 0.45 + Math.sqrt(hash1D(i, 315)) * (GARDEN.ginkgo.canopyRadius - 0.3);
      spawnX = GARDEN.ginkgo.x + Math.cos(ang) * rad;
      spawnZ = GARDEN.ginkgo.z + Math.sin(ang) * rad;
      spawnY = 6.4 + hash1D(i, 316) * 4.5;
      if (isGustRain) {
        // 阵风方向 (-0.88, -0.47) 飘散
        const blowDist = 2.8 + hash1D(i, 317) * 5.2;
        landX = clamp(spawnX - 0.88 * blowDist + (hash1D(i, 318) - 0.5) * 2.2, -12.6, 12.6);
        landZ = clamp(spawnZ - 0.47 * blowDist + (hash1D(i, 319) - 0.5) * 2.8, -12.6, 12.6);
      } else {
        landX = clamp(spawnX + (hash1D(i, 320) - 0.35) * 4.2, -12.5, 12.5);
        landZ = clamp(spawnZ + (hash1D(i, 321) - 0.25) * 4.8, -12.5, 12.5);
      }
    }

    ginkgoData.push({
      isGustRain,
      isPoolLeaf,
      poolIndex: isPoolLeaf ? i + 6 : -1,
      spawnX,
      spawnY,
      spawnZ,
      landX,
      landZ,
      period: isPoolLeaf ? 12.2 + hash1D(i, 322) * 4.2 : 11.0 + hash1D(i, 323) * 6.5,
      phase: hash1D(i, 324) * 20.0,
      fallRatio: isPoolLeaf ? 0.55 : 0.78,
      swayAmp: 0.42 + hash1D(i, 325) * 0.48,
      swayFreq: 8.0 + hash1D(i, 326) * 5.5,
      swayAxisAng: hash1D(i, 327) * TWO_PI,
      yawBase: hash1D(i, 328) * TWO_PI,
      scale: 0.85 + hash1D(i, 329) * 0.48,
      // 阵风期叶雨参数（t ∈ [18s, 25s] 浓密爆发）
      gustLaunch: 17.6 + hash1D(i, 330) * 3.8,
      gustDur: 3.1 + hash1D(i, 331) * 1.7,
      driftDirX: (hash1D(i, 332) - 0.5) * 0.32,
      driftDirZ: (hash1D(i, 333) - 0.5) * 0.32,
    });
  }
  ginkgoMesh.instanceColor.needsUpdate = true;

  // 8 片顺溪漂叶（索引 0 为 S05 英雄枫叶）
  const streamData = [];
  for (let i = 0; i < STREAM_COUNT; i++) {
    const isHero = i === 0;
    const isMaple = i < 5;
    if (isMaple) {
      streamMapleMesh.setColorAt(i, isHero ? new THREE.Color(0xf44420) : mapleColors[i % mapleColors.length]);
    } else {
      streamGinkgoMesh.setColorAt(i - 5, ginkgoColors[(i - 5) % ginkgoColors.length]);
    }
    streamData.push({
      isHero,
      isMaple,
      subIdx: isMaple ? i : i - 5,
      // 英雄叶周期 15s，对齐 t = 22.0s 起漂、24.5s 过竹筒水器、28.0s 过小拱桥、31.0s 入池
      period: isHero ? 15.0 : 12.0 + hash1D(i, 411) * 4.5,
      phaseOffset: isHero ? -22.0 : hash1D(i, 412) * 15.0,
      streamDur: isHero ? 9.0 : 8.5 + hash1D(i, 413) * 2.5,
      lateralAmp: isHero ? 0.05 : 0.08 + hash1D(i, 414) * 0.10,
      lateralPhase: hash1D(i, 415) * TWO_PI,
      spinRate: (0.7 + hash1D(i, 416) * 0.9) * (hash1D(i, 417) > 0.5 ? 1 : -1),
      scale: isHero ? 1.38 : 0.92 + hash1D(i, 418) * 0.32,
    });
  }
  streamMapleMesh.instanceColor.needsUpdate = true;
  streamGinkgoMesh.instanceColor.needsUpdate = true;

  // 预计算英雄溪流叶入池涟漪基准点（100% 无状态闭式涟漪计算）
  const heroPoolEnd = STREAM_CURVE.getPointAt(1.0);
  const heroRippleX = heroPoolEnd.x;
  const heroRippleZ = heroPoolEnd.z + 0.25;
  const RIPPLE_MAX_AGE = 2.2;

  const dummy = new THREE.Object3D();
  const sPos = new THREE.Vector3();
  const sTan = new THREE.Vector3();

  function syncDeterministicRipples(t) {
    const activeRipples = [];

    // 6 片落池枫叶
    for (let i = 0; i < 6; i++) {
      const d = mapleData[i];
      const hitCycle = Math.floor((t + d.phase) / d.period - d.fallRatio);
      const hitTime = (hitCycle + d.fallRatio) * d.period - d.phase;
      const age = t - hitTime;
      if (age >= 0 && age < RIPPLE_MAX_AGE) {
        activeRipples.push({ x: d.landX, z: d.landZ, t: hitTime, hitTime });
      }
    }

    // 6 片落池银杏叶
    for (let i = 0; i < 6; i++) {
      const d = ginkgoData[i];
      const hitCycle = Math.floor((t + d.phase) / d.period - d.fallRatio);
      const hitTime = (hitCycle + d.fallRatio) * d.period - d.phase;
      const age = t - hitTime;
      if (age >= 0 && age < RIPPLE_MAX_AGE) {
        activeRipples.push({ x: d.landX, z: d.landZ, t: hitTime, hitTime });
      }
    }

    // 1 片 S05 英雄溪流叶
    const hero = streamData[0];
    if (hero) {
      const hitCycle = Math.floor((t + hero.phaseOffset - hero.streamDur) / hero.period);
      const hitTime = hitCycle * hero.period - hero.phaseOffset + hero.streamDur;
      const age = t - hitTime;
      if (age >= 0 && age < RIPPLE_MAX_AGE) {
        activeRipples.push({ x: heroRippleX, z: heroRippleZ, t: hitTime, hitTime });
      }
    }

    // 按触水时间降序排序，保留最近 8 条并一次性覆写全部 8 个着色器槽位
    activeRipples.sort((a, b) => b.hitTime - a.hitTime);
    if (activeRipples.length > 8) activeRipples.length = 8;

    if (sharedHooks?.setRipples) {
      sharedHooks.setRipples(activeRipples);
    } else if (sharedHooks?.waterMaterial?.uniforms?.uRipples?.value) {
      const arr = sharedHooks.waterMaterial.uniforms.uRipples.value;
      for (let k = 0; k < arr.length; k++) {
        if (k < activeRipples.length) {
          const rp = activeRipples[k];
          arr[k].set(rp.x, rp.z, rp.hitTime, 1.0);
        } else {
          arr[k].set(0, 0, -99, 0);
        }
      }
    } else if (sharedHooks?.triggerRipple) {
      for (let k = 0; k < 8; k++) {
        if (k < activeRipples.length) {
          const rp = activeRipples[k];
          sharedHooks.triggerRipple(rp.x, rp.z, rp.hitTime);
        } else {
          sharedHooks.triggerRipple(0, 0, -99);
        }
      }
    }
  }

  return {
    update(simCtx) {
      const t = simCtx.t;
      syncDeterministicRipples(t);

      const isExport = simCtx.mode === 'export' || Boolean(simCtx.isExporting);
      const gustPulse = isExport ? 0 : clamp(simCtx.interactions?.gustPulse || 0, 0, 1);
      const hasGust = gustPulse > 0.01;
      const tm = modPos(t, TOUR_DURATION);

      // 1) 更新 55 片打旋枫叶
      for (let i = 0; i < MAPLE_COUNT; i++) {
        const d = mapleData[i];
        const cycleIdx = Math.floor((t + d.phase) / d.period);
        const cycleStart = cycleIdx * d.period - d.phase;
        const localT = t - cycleStart;
        const u = localT / d.period;

        let x, y, z, rx, ry, rz, sc;
        if (u < d.fallRatio) {
          const s = u / d.fallRatio;
          const landEnv = 1.0 - smoothstep(0.75, 1.0, s);
          const wind = simCtx.windAt(lerp(d.spawnX, d.landX, s), lerp(d.spawnZ, d.landZ, s));
          const spiralAng = s * d.spiralTurns * TWO_PI + d.phase;
          const rCur = d.spiralR * (1.0 - s * 0.45) * landEnv;
          const windPush = wind.gust * 0.95 * s * (1.0 - s * 0.3) * landEnv;

          x = lerp(d.spawnX, d.landX, s) + Math.cos(spiralAng) * rCur + wind.vx * windPush;
          z = lerp(d.spawnZ, d.landZ, s) + Math.sin(spiralAng) * rCur + wind.vz * windPush;
          const endY = d.isPoolLeaf
            ? waveHeight(d.landX, d.landZ, t) + 0.015
            : sampleTerrainHeight(d.landX, d.landZ) + 0.03;
          y = lerp(d.spawnY, endY, s);

          // 绕叶面法线高频自旋 + 微微倾斜（落地前平滑收平）
          ry = t * d.spinSpeed + d.phase;
          rx = (0.34 + 0.22 * Math.sin(t * 2.9 + d.phase)) * landEnv;
          rz = (0.24 * Math.cos(t * 2.5 + d.phase)) * landEnv;
          if (hasGust) {
            const gEnv = gustPulse * landEnv;
            const swirlBoost = Math.sin(t * 5.2 + d.phase) * 0.42 * gEnv;
            x += -0.88 * 1.45 * s * gEnv + Math.cos(spiralAng * 1.35) * 0.32 * gEnv + swirlBoost * 0.35;
            z += -0.47 * 1.45 * s * gEnv + Math.sin(spiralAng * 1.35) * 0.32 * gEnv - swirlBoost * 0.25;
            y += (0.28 * Math.sin(s * Math.PI) + 0.14 * Math.sin(t * 4.8 + d.phase)) * gEnv;
            ry += gustPulse * (3.6 + (i % 4) * 0.65) * (d.spinSpeed >= 0 ? 1 : -1);
            rx += 0.38 * Math.sin(t * 7.5 + d.phase) * gEnv;
            rz += 0.34 * Math.cos(t * 6.8 + d.phase) * gEnv;
          }
          sc = d.scale * smoothstep(0.0, 0.06, s);
        } else {
          const restU = (u - d.fallRatio) / (1.0 - d.fallRatio);
          if (d.isPoolLeaf) {
            const hitTime = cycleStart + d.fallRatio * d.period;
            const driftT = t - hitTime;
            const bobEnv = smoothstep(0.0, 0.35, driftT);
            x = d.landX + d.driftDirX * driftT * 0.22 + Math.sin(t * 0.9 + d.phase) * 0.04 * bobEnv;
            z = d.landZ + d.driftDirZ * driftT * 0.22 + Math.cos(t * 0.8 + d.phase) * 0.04 * bobEnv;
            if (hasGust) {
              x += -0.88 * 0.18 * gustPulse;
              z += -0.47 * 0.18 * gustPulse;
            }
            y = waveHeight(x, z, t) + 0.014;
            rx = Math.sin(t * 1.4 + d.phase) * 0.05;
            rz = Math.cos(t * 1.3 + d.phase) * 0.05;
            ry = d.phase + driftT * 0.25;
            if (hasGust) {
              rx += Math.sin(t * 5.5 + d.phase) * 0.12 * gustPulse;
              rz += Math.cos(t * 5.2 + d.phase) * 0.12 * gustPulse;
              ry += 0.85 * gustPulse;
            }
          } else {
            x = d.landX;
            z = d.landZ;
            y = sampleTerrainHeight(x, z) + 0.025;
            rx = 0.0;
            rz = 0.0;
            ry = d.phase;
            if (hasGust) {
              const liftEnv = gustPulse * (1.0 - smoothstep(0.75, 1.0, restU));
              const flutter = Math.sin(t * 6.4 + d.phase);
              x += -0.88 * 0.55 * liftEnv + Math.cos(t * 3.8 + d.phase) * 0.18 * liftEnv;
              z += -0.47 * 0.55 * liftEnv + Math.sin(t * 3.4 + d.phase) * 0.18 * liftEnv;
              y += (0.22 + 0.16 * Math.abs(flutter)) * liftEnv;
              rx = 0.45 * flutter * liftEnv;
              rz = 0.38 * Math.cos(t * 5.9 + d.phase) * liftEnv;
              ry += 2.4 * liftEnv;
            }
          }
          sc = d.scale * (1.0 - smoothstep(0.84, 1.0, restU));
        }

        dummy.position.set(x, y, z);
        dummy.rotation.set(rx, ry, rz);
        dummy.scale.setScalar(Math.max(0.0001, sc));
        dummy.updateMatrix();
        mapleMesh.setMatrixAt(i, dummy.matrix);
      }
      mapleMesh.instanceMatrix.needsUpdate = true;

      // 2) 更新 55 片常驻银杏叶 + 50 片阵风期金色叶雨
      for (let i = 0; i < GINKGO_TOTAL; i++) {
        const d = ginkgoData[i];
        let x = 0, y = -20, z = 0, rx = 0, ry = 0, rz = 0, sc = 0;

        if (d.isGustRain) {
          const dtLaunch = tm - d.gustLaunch;
          if (dtLaunch >= 0 && dtLaunch <= d.gustDur + 1.8) {
            const s = clamp(dtLaunch / d.gustDur, 0, 1);
            const landEnv = 1.0 - smoothstep(0.75, 1.0, s);
            const swayPhase = s * d.swayFreq + d.phase;
            const pendulum = Math.sin(swayPhase);
            const swayAmt = pendulum * d.swayAmp * (1.0 - s * 0.25) * landEnv;

            x = lerp(d.spawnX, d.landX, s) + Math.cos(d.swayAxisAng) * swayAmt;
            z = lerp(d.spawnZ, d.landZ, s) + Math.sin(d.swayAxisAng) * swayAmt;
            const endY = sampleTerrainHeight(d.landX, d.landZ) + 0.03;
            y = lerp(d.spawnY, endY, s) - Math.cos(swayPhase * 2.0) * 0.07 * (1.0 - s);

            if (s < 1.0) {
              // 钟摆滑翔左右倾侧（落地前平滑收平）
              rz = Math.cos(swayPhase) * 0.72 * landEnv;
              rx = 0.22 * pendulum * landEnv;
              ry = d.yawBase + Math.sin(t * 0.6 + d.phase) * 0.4 * landEnv;
              if (hasGust) {
                const gEnv = gustPulse * landEnv;
                x += -0.88 * 1.15 * s * gEnv;
                z += -0.47 * 1.15 * s * gEnv;
                rz += Math.cos(swayPhase * 1.4 + t * 4.0) * 0.38 * gEnv;
                ry += 2.2 * gEnv;
              }
              sc = d.scale * smoothstep(0.0, 0.08, s);
            } else {
              rx = 0;
              rz = 0;
              ry = d.yawBase;
              sc = d.scale * (1.0 - smoothstep(d.gustDur + 0.8, d.gustDur + 1.8, dtLaunch));
            }
          } else if (hasGust) {
            const s = modPos(t * (0.28 + (i % 7) * 0.03) + d.phase * 0.13, 1.0);
            const landEnv = 1.0 - smoothstep(0.75, 1.0, s);
            const swayPhase = s * d.swayFreq + d.phase + t * 2.4;
            const pendulum = Math.sin(swayPhase);
            const swayAmt = pendulum * (d.swayAmp * (1.0 + 0.65 * gustPulse)) * (1.0 - s * 0.25) * landEnv;

            x = lerp(d.spawnX, d.landX, s) + Math.cos(d.swayAxisAng) * swayAmt - 0.88 * 1.35 * s * gustPulse * landEnv;
            z = lerp(d.spawnZ, d.landZ, s) + Math.sin(d.swayAxisAng) * swayAmt - 0.47 * 1.35 * s * gustPulse * landEnv;
            const endY = sampleTerrainHeight(d.landX, d.landZ) + 0.03;
            y = lerp(d.spawnY, endY, s) + 0.25 * Math.sin(s * Math.PI) * gustPulse;
            rz = Math.cos(swayPhase) * 0.85 * landEnv;
            rx = 0.34 * pendulum * landEnv;
            ry = d.yawBase + t * 2.2 * (i % 2 === 0 ? 1 : -1) * landEnv;
            sc =
              d.scale *
              smoothstep(0.01, 0.25, gustPulse) *
              smoothstep(0.0, 0.08, s) *
              (1.0 - smoothstep(0.88, 1.0, s));
          }
        } else {
          const cycleIdx = Math.floor((t + d.phase) / d.period);
          const cycleStart = cycleIdx * d.period - d.phase;
          const localT = t - cycleStart;
          const u = localT / d.period;

          if (u < d.fallRatio) {
            const s = u / d.fallRatio;
            const landEnv = 1.0 - smoothstep(0.75, 1.0, s);
            const swayPhase = s * d.swayFreq + d.phase;
            const pendulum = Math.sin(swayPhase);
            const swayAmt = pendulum * d.swayAmp * (1.0 - s * 0.35) * landEnv;
            const wind = simCtx.windAt(lerp(d.spawnX, d.landX, s), lerp(d.spawnZ, d.landZ, s));
            const windPush = wind.gust * 1.15 * s * (1.0 - s * 0.25) * landEnv;

            x = lerp(d.spawnX, d.landX, s) + Math.cos(d.swayAxisAng) * swayAmt + wind.vx * windPush;
            z = lerp(d.spawnZ, d.landZ, s) + Math.sin(d.swayAxisAng) * swayAmt + wind.vz * windPush;
            const endY = d.isPoolLeaf
              ? waveHeight(d.landX, d.landZ, t) + 0.015
              : sampleTerrainHeight(d.landX, d.landZ) + 0.03;
            y = lerp(d.spawnY, endY, s) - Math.cos(swayPhase * 2.0) * 0.07 * (1.0 - s);

            // 钟摆式左右滑翔摇摆（落地前平滑收平）
            rz = Math.cos(swayPhase) * 0.68 * landEnv;
            rx = 0.20 * pendulum * landEnv;
            ry = d.yawBase + Math.sin(t * 0.55 + d.phase) * 0.38 * landEnv;
            if (hasGust) {
              const gEnv = gustPulse * landEnv;
              const extraSway = Math.sin(swayPhase * 1.45 + t * 3.2) * 0.48 * gEnv;
              x += -0.88 * 1.65 * s * gEnv + Math.cos(d.swayAxisAng) * extraSway;
              z += -0.47 * 1.65 * s * gEnv + Math.sin(d.swayAxisAng) * extraSway;
              y += (0.32 * Math.sin(s * Math.PI) + 0.12 * Math.cos(t * 5.1 + d.phase)) * gEnv;
              rz += Math.cos(swayPhase * 1.4 + t * 4.0) * 0.45 * gEnv;
              rx += 0.32 * Math.sin(t * 6.2 + d.phase) * gEnv;
              ry += 2.8 * gEnv;
            }
            sc = d.scale * smoothstep(0.0, 0.06, s);
          } else {
            const restU = (u - d.fallRatio) / (1.0 - d.fallRatio);
            if (d.isPoolLeaf) {
              const hitTime = cycleStart + d.fallRatio * d.period;
              const driftT = t - hitTime;
              const bobEnv = smoothstep(0.0, 0.35, driftT);
              x = d.landX + d.driftDirX * driftT * 0.2 + Math.sin(t * 0.85 + d.phase) * 0.04 * bobEnv;
              z = d.landZ + d.driftDirZ * driftT * 0.2 + Math.cos(t * 0.75 + d.phase) * 0.04 * bobEnv;
              if (hasGust) {
                x += -0.88 * 0.18 * gustPulse;
                z += -0.47 * 0.18 * gustPulse;
              }
              y = waveHeight(x, z, t) + 0.014;
              rx = Math.sin(t * 1.3 + d.phase) * 0.04;
              rz = Math.cos(t * 1.2 + d.phase) * 0.04;
              ry = d.yawBase + driftT * 0.18;
              if (hasGust) {
                rx += Math.sin(t * 5.2 + d.phase) * 0.11 * gustPulse;
                rz += Math.cos(t * 4.9 + d.phase) * 0.11 * gustPulse;
                ry += 0.75 * gustPulse;
              }
            } else {
              x = d.landX;
              z = d.landZ;
              y = sampleTerrainHeight(x, z) + 0.025;
              rx = 0;
              rz = 0;
              ry = d.yawBase;
              if (hasGust) {
                const liftEnv = gustPulse * (1.0 - smoothstep(0.75, 1.0, restU));
                const flutter = Math.sin(t * 5.8 + d.phase);
                x += -0.88 * 0.62 * liftEnv + Math.cos(t * 3.5 + d.phase) * 0.20 * liftEnv;
                z += -0.47 * 0.62 * liftEnv + Math.sin(t * 3.2 + d.phase) * 0.20 * liftEnv;
                y += (0.24 + 0.15 * Math.abs(flutter)) * liftEnv;
                rx = 0.42 * flutter * liftEnv;
                rz = 0.36 * Math.cos(t * 5.4 + d.phase) * liftEnv;
                ry += 2.2 * liftEnv;
              }
            }
            sc = d.scale * (1.0 - smoothstep(0.84, 1.0, restU));
          }
        }

        dummy.position.set(x, y, z);
        dummy.rotation.set(rx, ry, rz);
        dummy.scale.setScalar(Math.max(0.0001, sc));
        dummy.updateMatrix();
        ginkgoMesh.setMatrixAt(i, dummy.matrix);
      }
      ginkgoMesh.instanceMatrix.needsUpdate = true;

      // 3) 更新 8 片顺溪漂叶（含 S05 英雄叶）
      for (let i = 0; i < STREAM_COUNT; i++) {
        const d = streamData[i];
        const cycleIdx = Math.floor((t + d.phaseOffset) / d.period);
        const cycleStart = cycleIdx * d.period - d.phaseOffset;
        const localT = t - cycleStart;

        let x, y, z, ry, sc;
        if (localT < d.streamDur) {
          const u = clamp(localT / d.streamDur, 0, 1);
          STREAM_CURVE.getPointAt(u, sPos);
          STREAM_CURVE.getTangentAt(u, sTan);
          const lat = Math.sin(u * 10.5 + d.lateralPhase) * d.lateralAmp;
          x = sPos.x - sTan.z * lat;
          z = sPos.z + sTan.x * lat;
          y = sPos.y + 0.022 + Math.sin(t * 3.2 + d.lateralPhase) * 0.006;
          ry = Math.atan2(sTan.x, sTan.z) + t * d.spinRate;
          sc = d.scale * smoothstep(0.0, 0.05, u);
        } else {
          // 注入水池后继续向池内滑漂（英雄叶涟漪由 syncDeterministicRipples 闭式同步）
          const poolDur = d.period - d.streamDur;
          const pU = clamp((localT - d.streamDur) / Math.max(0.5, poolDur), 0, 1);
          STREAM_CURVE.getPointAt(1.0, sPos);
          x = sPos.x - pU * 0.45 + Math.sin(t * 1.1 + d.lateralPhase) * 0.06;
          z = sPos.z + pU * 1.15;
          y = waveHeight(x, z, t) + 0.015;
          ry = t * d.spinRate * 0.45;
          sc = d.scale * (1.0 - smoothstep(0.75, 1.0, pU));
        }

        dummy.position.set(x, y, z);
        dummy.rotation.set(Math.sin(t * 1.6 + i) * 0.05, ry, Math.cos(t * 1.4 + i) * 0.05);
        dummy.scale.setScalar(Math.max(0.0001, sc));
        dummy.updateMatrix();
        if (d.isMaple) {
          streamMapleMesh.setMatrixAt(d.subIdx, dummy.matrix);
        } else {
          streamGinkgoMesh.setMatrixAt(d.subIdx, dummy.matrix);
        }
      }
      streamMapleMesh.instanceMatrix.needsUpdate = true;
      streamGinkgoMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * 3.1 卡通三花猫（身/头/耳/尾/四足分层骨骼 + 66s 循环 + 镜头靠近竖耳抬头凝视）
 */
function buildStudioCat(root) {
  const catRoot = new THREE.Group();
  catRoot.name = 'CalicoCat';
  root.add(catRoot);

  const creamMat = createToonMaterial({ color: 0xfbf4e8, rimStrength: 0.35 });
  const gingerMat = createToonMaterial({ color: 0xe68436, rimStrength: 0.35 });
  const darkPatchMat = createToonMaterial({ color: 0x3b2a22, rimStrength: 0.25 });
  const pinkMat = createToonMaterial({ color: 0xf29aa4, rimStrength: 0.2 });
  const eyeMat = createToonMaterial({ color: 0x1e1924, rimStrength: 0.1 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const bodyPivot = new THREE.Group();
  catRoot.add(bodyPivot);

  // 躯干
  const torso = makeMesh(new THREE.SphereGeometry(0.145, 16, 12), creamMat, {
    scale: [0.92, 0.78, 1.48],
    outline: true,
    outlineScale: 1.045,
  });
  bodyPivot.add(torso);

  // 橘色与深褐三花斑块
  const patch1 = makeMesh(new THREE.SphereGeometry(0.095, 12, 10), gingerMat, {
    position: [-0.055, 0.055, 0.04],
    scale: [0.9, 0.65, 1.15],
  });
  const patch2 = makeMesh(new THREE.SphereGeometry(0.088, 12, 10), darkPatchMat, {
    position: [0.06, 0.045, -0.07],
    scale: [0.85, 0.65, 1.05],
  });
  bodyPivot.add(patch1, patch2);

  // 头部骨骼
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.075, 0.185);
  bodyPivot.add(headPivot);

  const headMesh = makeMesh(new THREE.SphereGeometry(0.105, 16, 12), creamMat, {
    scale: [1.05, 0.94, 0.98],
    outline: true,
    outlineScale: 1.045,
  });
  headPivot.add(headMesh);

  // 额头花斑
  headPivot.add(
    makeMesh(new THREE.SphereGeometry(0.062, 10, 8), gingerMat, {
      position: [-0.048, 0.058, 0.015],
      scale: [0.95, 0.65, 0.9],
    }),
    makeMesh(new THREE.SphereGeometry(0.056, 10, 8), darkPatchMat, {
      position: [0.05, 0.055, -0.01],
      scale: [0.9, 0.65, 0.85],
    })
  );

  // 鼻口与眼睛
  headPivot.add(
    makeMesh(new THREE.SphereGeometry(0.016, 8, 6), pinkMat, { position: [0, -0.012, 0.102] }),
    makeMesh(new THREE.SphereGeometry(0.017, 10, 8), eyeMat, { position: [-0.042, 0.016, 0.088] }),
    makeMesh(new THREE.SphereGeometry(0.017, 10, 8), eyeMat, { position: [0.042, 0.016, 0.088] }),
    makeMesh(new THREE.SphereGeometry(0.0055, 6, 6), glintMat, {
      position: [-0.037, 0.023, 0.103],
      castShadow: false,
    }),
    makeMesh(new THREE.SphereGeometry(0.0055, 6, 6), glintMat, {
      position: [0.047, 0.023, 0.103],
      castShadow: false,
    })
  );

  // 左右耳骨骼（竖耳反应）
  const earGeom = new THREE.ConeGeometry(0.036, 0.072, 4);
  const innerEarGeom = new THREE.ConeGeometry(0.02, 0.044, 4);

  const leftEarPivot = new THREE.Group();
  leftEarPivot.position.set(-0.062, 0.078, 0.0);
  leftEarPivot.add(
    makeMesh(earGeom, gingerMat, { position: [0, 0.032, 0], rotation: [0, 0.25, 0.18], outline: true }),
    makeMesh(innerEarGeom, pinkMat, { position: [0, 0.028, 0.012], rotation: [0, 0.25, 0.18] })
  );
  headPivot.add(leftEarPivot);

  const rightEarPivot = new THREE.Group();
  rightEarPivot.position.set(0.062, 0.078, 0.0);
  rightEarPivot.add(
    makeMesh(earGeom, darkPatchMat, { position: [0, 0.032, 0], rotation: [0, -0.25, -0.18], outline: true }),
    makeMesh(innerEarGeom, pinkMat, { position: [0, 0.028, 0.012], rotation: [0, -0.25, -0.18] })
  );
  headPivot.add(rightEarPivot);

  // 三节尾巴骨骼
  const tailBase = new THREE.Group();
  tailBase.position.set(0, 0.03, -0.195);
  bodyPivot.add(tailBase);
  tailBase.add(
    makeMesh(new THREE.CylinderGeometry(0.022, 0.026, 0.12, 8), creamMat, {
      position: [0, 0.055, -0.02],
      rotation: [-0.35, 0, 0],
    })
  );

  const tailMid = new THREE.Group();
  tailMid.position.set(0, 0.105, -0.04);
  tailBase.add(tailMid);
  tailMid.add(
    makeMesh(new THREE.CylinderGeometry(0.019, 0.022, 0.11, 8), gingerMat, {
      position: [0, 0.05, -0.015],
      rotation: [-0.25, 0, 0],
    })
  );

  const tailTip = new THREE.Group();
  tailTip.position.set(0, 0.098, -0.028);
  tailMid.add(tailTip);
  tailTip.add(
    makeMesh(new THREE.SphereGeometry(0.022, 8, 6), darkPatchMat, {
      position: [0, 0.032, 0],
      scale: [0.9, 1.6, 0.9],
    })
  );

  // 四足骨骼
  const legGeom = new THREE.CylinderGeometry(0.022, 0.018, 0.125, 8);
  const pawGeom = new THREE.SphereGeometry(0.022, 8, 6);
  function makeLeg(x, z, mat) {
    const p = new THREE.Group();
    p.position.set(x, -0.045, z);
    p.add(
      makeMesh(legGeom, mat, { position: [0, -0.058, 0] }),
      makeMesh(pawGeom, creamMat, { position: [0, -0.118, 0.012], scale: [1.0, 0.65, 1.3] })
    );
    bodyPivot.add(p);
    return p;
  }
  const legFL = makeLeg(-0.058, 0.115, creamMat);
  const legFR = makeLeg(0.058, 0.115, creamMat);
  const legBL = makeLeg(-0.062, -0.105, gingerMat);
  const legBR = makeLeg(0.062, -0.105, creamMat);

  // 为三花猫全身骨骼组与子网格打上交互标记，供场景点击射线检测
  catRoot.traverse((obj) => {
    obj.userData.interactive = 'cat';
  });

  // 两条确定性外出巡游路径（偶数趟去池边看锦鲤，奇数趟去檐廊望远镜旁扑落叶）
  const cushion = STUDIO.interior.catCushion;
  const routePool = new THREE.CatmullRomCurve3([
    new THREE.Vector3(cushion.x, cushion.y + 0.05, cushion.z),
    new THREE.Vector3(-6.65, 1.26, -0.85),
    new THREE.Vector3(-7.45, 1.20, 0.25),
    new THREE.Vector3(-8.00, 1.15, 0.65),
    new THREE.Vector3(-8.00, 0.12, 1.75),
    new THREE.Vector3(-5.80, 0.06, 3.60),
    new THREE.Vector3(-3.35, 0.06, 6.85),
  ]);
  const routeEngawa = new THREE.CatmullRomCurve3([
    new THREE.Vector3(cushion.x, cushion.y + 0.05, cushion.z),
    new THREE.Vector3(-6.35, 1.26, -1.10),
    new THREE.Vector3(-5.85, 1.20, 0.12),
    new THREE.Vector3(-4.95, 1.20, -0.15),
  ]);

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const catWorld = new THREE.Vector3();

  return {
    update(simCtx) {
      const t = simCtx.t;
      const PERIOD = 66.0;
      const cycleT = modPos(t, PERIOD);
      const tripIdx = Math.floor(t / PERIOD);
      const activeRoute = tripIdx % 2 === 0 ? routePool : routeEngawa;

      // 默认蜷卧在坐垫上（t ∈ [66, 75] -> cycleT ∈ [0, 9]，100% 在坐垫上配合 tour 特写）
      let posX = cushion.x;
      let posY = cushion.y + 0.105;
      let posZ = cushion.z;
      let heading = 0.55;
      let walkPhase = 0;
      let walking = 0;
      let curled = 1;
      let stretchAmt = 0;
      let pawSwipe = 0;

      const lerpAngle = (a, b, k) => a + wrapAngle(b - a) * k;

      if (cycleT < 20.0) {
        // 坐垫打盹
        curled = 1.0;
      } else if (cycleT < 25.0) {
        // 起身伸懒腰并平滑转向出发切线方向
        const u = (cycleT - 20.0) / 5.0;
        curled = 1.0 - smoothstep(0.0, 0.35, u);
        stretchAmt = Math.sin(smoothstep(0.25, 0.92, u) * Math.PI);
        posY = lerp(cushion.y + 0.105, cushion.y + 0.168, 1.0 - curled);
        activeRoute.getTangentAt(0.0, tmpTan);
        const startWalkHeading = Math.atan2(tmpTan.x, tmpTan.z);
        heading = lerpAngle(0.55, startWalkHeading, smoothstep(23.2, 25.0, cycleT));
      } else if (cycleT < 36.0) {
        // 外出散步
        curled = 0;
        walking = 1;
        const u = smoothstep(25.0, 36.0, cycleT);
        activeRoute.getPointAt(u, tmpPos);
        activeRoute.getTangentAt(u, tmpTan);
        posX = tmpPos.x;
        posY = tmpPos.y + 0.165;
        posZ = tmpPos.z;
        heading = Math.atan2(tmpTan.x, tmpTan.z);
        walkPhase = t * 7.8;
      } else if (cycleT < 46.0) {
        // 在池边看锦鲤 / 在檐廊伸爪够飘落叶（进出均用最短弧 wrapAngle 平滑转向）
        curled = 0.25;
        activeRoute.getPointAt(1.0, tmpPos);
        activeRoute.getTangentAt(1.0, tmpTan);
        posX = tmpPos.x;
        posY = tmpPos.y + 0.15;
        posZ = tmpPos.z;
        const endWalkHeading = Math.atan2(tmpTan.x, tmpTan.z);
        const returnStartHeading = Math.atan2(-tmpTan.x, -tmpTan.z);
        const destHeading = tripIdx % 2 === 0 ? 0.82 : 0.45;
        if (cycleT < 37.4) {
          heading = lerpAngle(endWalkHeading, destHeading, smoothstep(36.0, 37.4, cycleT));
        } else if (cycleT > 44.6) {
          heading = lerpAngle(destHeading, returnStartHeading, smoothstep(44.6, 46.0, cycleT));
        } else {
          heading = destHeading;
        }
        pawSwipe = Math.max(0, Math.sin((cycleT - 37.5) * 1.4)) * smoothstep(37.0, 38.0, cycleT) * (1.0 - smoothstep(44.5, 45.8, cycleT));
      } else if (cycleT < 57.0) {
        // 返回坐垫
        curled = 0;
        walking = 1;
        const u = 1.0 - smoothstep(46.0, 57.0, cycleT);
        activeRoute.getPointAt(u, tmpPos);
        activeRoute.getTangentAt(u, tmpTan);
        posX = tmpPos.x;
        posY = tmpPos.y + 0.165;
        posZ = tmpPos.z;
        heading = Math.atan2(-tmpTan.x, -tmpTan.z);
        walkPhase = t * 7.8;
      } else {
        // 回到坐垫重新蜷卧（最短弧平滑转回归位朝向）
        const u = smoothstep(57.0, 61.0, cycleT);
        curled = u;
        posY = lerp(cushion.y + 0.165, cushion.y + 0.105, curled);
        activeRoute.getTangentAt(0.0, tmpTan);
        const returnEndHeading = Math.atan2(-tmpTan.x, -tmpTan.z);
        heading = lerpAngle(returnEndHeading, 0.55, u);
      }

      catRoot.position.set(posX, posY, posZ);
      catRoot.rotation.set(0, heading, 0);

      // 呼吸起伏 + 伸懒腰姿态
      const breath = Math.sin(t * 2.15) * 0.032;
      bodyPivot.scale.set(
        1.0 + breath * 0.7 + curled * 0.12,
        1.0 + breath - curled * 0.14,
        1.0 - curled * 0.16 + stretchAmt * 0.14
      );
      bodyPivot.rotation.x = stretchAmt * 0.26;
      bodyPivot.position.y = walking * Math.abs(Math.sin(walkPhase)) * 0.015 - stretchAmt * 0.02;

      // 四足动画（蜷卧收爪 / 伸懒腰前伸 / 迈步 / 伸爪够叶子）
      const swing = Math.sin(walkPhase) * 0.48 * walking;
      const tuck = curled * 1.15;
      legFL.rotation.x = -tuck + swing - stretchAmt * 0.82;
      legFR.rotation.x = -tuck - swing - stretchAmt * 0.82 - pawSwipe * 1.15;
      legFR.rotation.z = pawSwipe * Math.sin(t * 7.0) * 0.25;
      legBL.rotation.x = tuck - swing + stretchAmt * 0.28;
      legBR.rotation.x = tuck + swing + stretchAmt * 0.28;

      // 点击微互动脉冲（导出模式强制为 0 保持完全静默）
      const catPulse = simCtx.isExporting ? 0 : clamp(simCtx.interactions?.catPulse ?? 0, 0, 1);

      // 尾巴动画（打盹盘尾 / 伸懒腰翘尾 / 行走轻摆 + 点击愉悦加快摇尾）
      const happyWag = Math.sin(t * 11.5) * 0.42 * catPulse;
      const happyWagMid = Math.sin(t * 11.5 - 0.6) * 0.36 * catPulse;
      const happyWagTip = Math.sin(t * 11.5 - 1.2) * 0.44 * catPulse;
      tailBase.rotation.set(
        lerp(0.35 + stretchAmt * 0.55, -0.55, curled) + catPulse * 0.42,
        lerp(Math.sin(t * 1.8) * 0.28, 1.35 * (1.0 - catPulse * 0.55), curled) + happyWag,
        lerp(Math.sin(t * 1.4) * 0.15, 0.75 * (1.0 - catPulse * 0.5), curled) + happyWag * 0.35
      );
      tailMid.rotation.set(
        lerp(0.25, 0.35, curled),
        lerp(Math.sin(t * 2.2 - 0.5) * 0.22, 0.65 * (1.0 - catPulse * 0.45), curled) + happyWagMid,
        0
      );
      tailTip.rotation.set(
        0.22 + stretchAmt * 0.3 + catPulse * 0.18,
        Math.sin(t * 2.6 - 1.0) * 0.25 + happyWagTip,
        0
      );

      // 镜头靠近反应：实时模式 < 2.6m 或导出模式 t ∈ [70.2s, 73.2s]
      catWorld.set(posX, posY + 0.08, posZ);
      const camDist = simCtx.cameraPos ? catWorld.distanceTo(simCtx.cameraPos) : 99;
      let react = smoothstep(2.75, 2.1, camDist);
      if (simCtx.isExporting) {
        const tm = modPos(t, TOUR_DURATION);
        const exportCue = smoothstep(69.9, 70.45, tm) * (1.0 - smoothstep(72.9, 73.5, tm));
        react = Math.max(react, exportCue);
      }

      // 基础头部姿态（打盹微垂 + 点击微微抬头）
      let basePitch = curled * 0.28 + Math.sin(t * 0.9) * 0.04 - catPulse * 0.26;
      let baseYaw = curled * 0.32 + Math.sin(t * 0.65) * 0.12;
      let targetPitch = -0.32;
      let targetYaw = 0.0;

      if (simCtx.cameraPos && react > 0.001) {
        const dx = simCtx.cameraPos.x - catWorld.x;
        const dy = simCtx.cameraPos.y - catWorld.y;
        const dz = simCtx.cameraPos.z - catWorld.z;
        const horiz = Math.max(0.01, Math.hypot(dx, dz));
        const worldYaw = Math.atan2(dx, dz);
        targetYaw = clamp(wrapAngle(worldYaw - heading), -1.15, 1.15);
        // 负 X 旋转为抬头
        targetPitch = clamp(-Math.atan2(dy, horiz), -0.58, 0.25);
      }

      const combinedReact = Math.max(react, catPulse * 0.65);
      headPivot.rotation.set(
        lerp(basePitch, targetPitch - catPulse * 0.10, react),
        lerp(baseYaw, targetYaw, react),
        Math.sin(t * 1.1) * 0.05 * (1.0 - react * 0.5) + Math.sin(t * 4.8) * 0.09 * catPulse
      );
      headPivot.position.y = lerp(0.062, 0.092, combinedReact * 0.75 + (1.0 - curled) * 0.25) + catPulse * 0.014;

      // 竖耳动画 + 点击轻抖双耳
      const earTwitch = Math.pow(Math.max(0, Math.sin(t * 1.9 + 1.2)), 14.0) * 0.18;
      const pulseEarL = Math.sin(t * 26.0) * 0.24 * catPulse;
      const pulseEarR = Math.sin(t * 26.0 + 0.85) * 0.22 * catPulse;
      leftEarPivot.rotation.set(-0.22 * combinedReact - earTwitch - pulseEarL, 0, lerp(0.24, 0.04, combinedReact) + pulseEarL * 0.45);
      rightEarPivot.rotation.set(-0.22 * combinedReact - pulseEarR, 0, lerp(-0.24, -0.04, combinedReact) - pulseEarR * 0.45);
    },
  };
}

/**
 * 3.2 白狐（修长卡通造型 + 蓬松大尾，现身稻荷小祠小鸟居下，镜头靠近或导出 16.2-17.8s 躲到柱后）
 */
function buildWhiteFox(root) {
  const foxRoot = new THREE.Group();
  foxRoot.name = 'InariWhiteFox';
  root.add(foxRoot);

  const whiteMat = createToonMaterial({ color: 0xfbf9f4, rimStrength: 0.42 });
  const accentMat = createToonMaterial({ color: PALETTE.vermilion, rimStrength: 0.35 });
  const darkMat = createToonMaterial({ color: 0x241d29, rimStrength: 0.1 });

  const body = new THREE.Group();
  foxRoot.add(body);

  // 修长坐姿身躯
  body.add(
    makeMesh(new THREE.CylinderGeometry(0.068, 0.105, 0.36, 12), whiteMat, {
      position: [0, 0.21, 0],
      rotation: [0.16, 0, 0],
      outline: true,
      outlineScale: 1.045,
    }),
    // 胸前绒毛与红围兜
    makeMesh(new THREE.SphereGeometry(0.082, 12, 10), whiteMat, {
      position: [0, 0.30, 0.045],
      scale: [0.95, 1.1, 0.85],
    }),
    makeMesh(new THREE.ConeGeometry(0.072, 0.11, 10), accentMat, {
      position: [0, 0.275, 0.068],
      rotation: [Math.PI + 0.18, 0, 0],
    }),
    // 修长前腿
    makeMesh(new THREE.CylinderGeometry(0.02, 0.015, 0.26, 8), whiteMat, { position: [-0.04, 0.13, 0.075] }),
    makeMesh(new THREE.CylinderGeometry(0.02, 0.015, 0.26, 8), whiteMat, { position: [0.04, 0.13, 0.075] }),
    // 后腿坐垫
    makeMesh(new THREE.SphereGeometry(0.072, 10, 8), whiteMat, {
      position: [-0.065, 0.075, -0.02],
      scale: [0.85, 0.9, 1.3],
    }),
    makeMesh(new THREE.SphereGeometry(0.072, 10, 8), whiteMat, {
      position: [0.065, 0.075, -0.02],
      scale: [0.85, 0.9, 1.3],
    })
  );

  // 头部与修长尖吻、大耳
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.42, 0.055);
  body.add(headPivot);

  headPivot.add(
    makeMesh(new THREE.SphereGeometry(0.082, 14, 10), whiteMat, {
      scale: [0.92, 0.92, 1.12],
      outline: true,
      outlineScale: 1.045,
    }),
    makeMesh(new THREE.ConeGeometry(0.042, 0.125, 10), whiteMat, {
      position: [0, -0.012, 0.105],
      rotation: [Math.PI * 0.5, 0, 0],
    }),
    makeMesh(new THREE.SphereGeometry(0.012, 8, 6), darkMat, { position: [0, -0.012, 0.168] }),
    makeMesh(new THREE.SphereGeometry(0.013, 8, 6), darkMat, { position: [-0.042, 0.018, 0.065] }),
    makeMesh(new THREE.SphereGeometry(0.013, 8, 6), darkMat, { position: [0.042, 0.018, 0.065] }),
    // 尖长狐耳 + 朱红耳尖
    makeMesh(new THREE.ConeGeometry(0.032, 0.125, 4), whiteMat, {
      position: [-0.052, 0.105, -0.01],
      rotation: [0.08, 0.2, 0.18],
      outline: true,
    }),
    makeMesh(new THREE.ConeGeometry(0.018, 0.052, 4), accentMat, {
      position: [-0.062, 0.145, -0.008],
      rotation: [0.08, 0.2, 0.18],
    }),
    makeMesh(new THREE.ConeGeometry(0.032, 0.125, 4), whiteMat, {
      position: [0.052, 0.105, -0.01],
      rotation: [0.08, -0.2, -0.18],
      outline: true,
    }),
    makeMesh(new THREE.ConeGeometry(0.018, 0.052, 4), accentMat, {
      position: [0.062, 0.145, -0.008],
      rotation: [0.08, -0.2, -0.18],
    })
  );

  // 蓬松大尾
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.09, -0.095);
  body.add(tailPivot);

  const tailGeom = createTaperedTube(
    [
      [0, 0, 0],
      [0.06, 0.08, -0.14],
      [0.14, 0.24, -0.20],
      [0.10, 0.40, -0.15],
    ],
    0.042,
    0.072,
    12,
    8
  );
  tailPivot.add(
    makeMesh(tailGeom, whiteMat, { outline: true, outlineScale: 1.04 }),
    makeMesh(new THREE.ConeGeometry(0.068, 0.13, 10), accentMat, {
      position: [0.09, 0.455, -0.14],
      rotation: [-0.25, 0, 0.25],
    })
  );

  const homePos = new THREE.Vector3(12.15, 2.80, -9.2);
  const foxPos = new THREE.Vector3();

  return {
    update(simCtx) {
      const t = simCtx.t;
      const tm = modPos(t, TOUR_DURATION);

      // 周期性现身/轻退（在 t ∈ [8, 28] 及多数时段安坐小鸟居下）
      const cycle = modPos(t, 45.0);
      const naturalRetreat = smoothstep(35.0, 38.0, cycle) * (1.0 - smoothstep(42.0, 44.5, cycle));

      // 镜头靠近 < 3.5m 或导出模式 t ∈ [16.2s, 17.8s] 轻巧躲到鸟居柱后方
      const dist = simCtx.cameraPos ? homePos.distanceTo(simCtx.cameraPos) : 99;
      let hide = smoothstep(3.65, 2.95, dist);
      if (simCtx.isExporting) {
        const exportHide = smoothstep(15.95, 16.55, tm) * (1.0 - smoothstep(17.75, 18.4, tm));
        hide = Math.max(hide, exportHide);
      }
      const slip = Math.max(hide, naturalRetreat);

      foxPos.set(
        homePos.x + slip * 0.68,
        homePos.y - slip * 0.04,
        homePos.z - slip * 0.28
      );
      foxRoot.position.copy(foxPos);
      foxRoot.rotation.set(0, -0.18 + slip * 0.95, 0);

      // 轻巧俯身、头部机警张望、蓬松大尾轻摆
      body.scale.set(1.0, 1.0 - slip * 0.14 + Math.sin(t * 2.2) * 0.02, 1.0);
      headPivot.rotation.set(
        Math.sin(t * 0.9) * 0.06 + slip * 0.12,
        Math.sin(t * 0.7) * 0.26 - slip * 0.45,
        Math.sin(t * 1.1) * 0.05
      );
      tailPivot.rotation.set(
        Math.sin(t * 1.6) * 0.06,
        Math.sin(t * 1.3) * 0.22,
        Math.cos(t * 1.5) * 0.08
      );
    },
  };
}

/**
 * 3.3 麻雀（4 只，在鸟居/石灯笼/手水舍间抛物线飞落喝水，起风或镜头靠近扑翅齐飞）与高空乌鸦（1 只，78s 周期）
 */
function buildBirds(root) {
  const birdGroup = new THREE.Group();
  birdGroup.name = 'SparrowsAndCrow';
  root.add(birdGroup);

  const brownMat = createToonMaterial({ color: 0x7e4d2e, rimStrength: 0.3 });
  const bellyMat = createToonMaterial({ color: 0xf4ecdc, rimStrength: 0.3 });
  const darkWingMat = createToonMaterial({ color: 0x3b2820, rimStrength: 0.2 });
  const beakMat = createToonMaterial({ color: 0xd9a13b, rimStrength: 0.2 });
  const crowMat = createToonMaterial({ color: 0x252838, rimStrength: 0.45 });

  function createSparrow(idx) {
    const g = new THREE.Group();
    g.name = `Sparrow_${idx}`;
    const bodyPivot = new THREE.Group();
    g.add(bodyPivot);

    bodyPivot.add(
      makeMesh(new THREE.SphereGeometry(0.052, 10, 8), bellyMat, {
        scale: [0.95, 0.9, 1.25],
        outline: true,
        outlineScale: 1.05,
      }),
      makeMesh(new THREE.SphereGeometry(0.048, 10, 8), brownMat, {
        position: [0, 0.015, -0.008],
        scale: [0.95, 0.8, 1.18],
      }),
      makeMesh(new THREE.SphereGeometry(0.038, 10, 8), brownMat, { position: [0, 0.048, 0.052] }),
      makeMesh(new THREE.ConeGeometry(0.012, 0.032, 6), beakMat, {
        position: [0, 0.044, 0.095],
        rotation: [Math.PI * 0.5, 0, 0],
      }),
      makeMesh(new THREE.BoxGeometry(0.026, 0.006, 0.055), darkWingMat, {
        position: [0, 0.012, -0.075],
        rotation: [0.22, 0, 0],
      })
    );

    const wingGeom = new THREE.BoxGeometry(0.088, 0.008, 0.048);
    const wingL = new THREE.Group();
    wingL.position.set(-0.042, 0.02, 0);
    wingL.add(makeMesh(wingGeom, darkWingMat, { position: [-0.04, 0, 0] }));
    bodyPivot.add(wingL);

    const wingR = new THREE.Group();
    wingR.position.set(0.042, 0.02, 0);
    wingR.add(makeMesh(wingGeom, darkWingMat, { position: [0.04, 0, 0] }));
    bodyPivot.add(wingR);

    birdGroup.add(g);
    return { root: g, bodyPivot, wingL, wingR };
  }

  // 鸟居横梁、石灯笼顶与手水舍盆沿停落点
  const perches = [
    { pos: new THREE.Vector3(SHRINE.torii.x + 1.15, SHRINE.torii.height + 0.06, SHRINE.torii.z), isWater: false },
    { pos: new THREE.Vector3(SHRINE.lanternPairs[0].xL, 1.62, SHRINE.lanternPairs[0].z), isWater: false },
    { pos: new THREE.Vector3(SHRINE.chozuya.x + 0.42, 3.62, SHRINE.chozuya.z + 0.32), isWater: true },
    { pos: new THREE.Vector3(SHRINE.lanternPairs[2].xL, 4.42, SHRINE.lanternPairs[2].z), isWater: false },
    { pos: new THREE.Vector3(SHRINE.lanternPairs[1].xR, 3.02, SHRINE.lanternPairs[1].z), isWater: false },
    { pos: new THREE.Vector3(SHRINE.torii.x - 1.25, SHRINE.torii.height + 0.06, SHRINE.torii.z), isWater: false },
  ];

  const sparrowConfigs = [
    { from: 0, to: 1, period: 15.5, phase: 1.2, arcH: 2.1 },
    { from: 2, to: 3, period: 17.0, phase: 4.5, arcH: 1.8 },
    { from: 4, to: 2, period: 19.0, phase: 9.8, arcH: 2.3 },
    { from: 5, to: 4, period: 16.2, phase: 12.6, arcH: 2.4 },
  ];
  const sparrows = sparrowConfigs.map((cfg, i) => ({ ...createSparrow(i), cfg }));

  // 1 只高空乌鸦（78s 周期）
  const crowRoot = new THREE.Group();
  crowRoot.name = 'SkyCrow';
  birdGroup.add(crowRoot);

  crowRoot.add(
    makeMesh(new THREE.SphereGeometry(0.11, 10, 8), crowMat, { scale: [0.85, 0.78, 1.75] }),
    makeMesh(new THREE.SphereGeometry(0.072, 10, 8), crowMat, { position: [0, 0.04, 0.19] }),
    makeMesh(new THREE.ConeGeometry(0.025, 0.095, 6), crowMat, {
      position: [0, 0.032, 0.285],
      rotation: [Math.PI * 0.5, 0, 0],
    }),
    makeMesh(new THREE.BoxGeometry(0.12, 0.012, 0.16), crowMat, { position: [0, 0.01, -0.22] })
  );

  const crowWingGeom = new THREE.BoxGeometry(0.42, 0.014, 0.15);
  const crowWingL = new THREE.Group();
  crowWingL.position.set(-0.07, 0.03, 0.02);
  crowWingL.add(makeMesh(crowWingGeom, crowMat, { position: [-0.20, 0, 0] }));
  crowRoot.add(crowWingL);

  const crowWingR = new THREE.Group();
  crowWingR.position.set(0.07, 0.03, 0.02);
  crowWingR.add(makeMesh(crowWingGeom, crowMat, { position: [0.20, 0, 0] }));
  crowRoot.add(crowWingR);

  const curPos = new THREE.Vector3();
  const nextPos = new THREE.Vector3();

  return {
    update(simCtx) {
      const t = simCtx.t;

      for (let i = 0; i < sparrows.length; i++) {
        const sp = sparrows[i];
        const { from, to, period, phase, arcH } = sp.cfg;
        const pA = perches[from];
        const pB = perches[to];
        const u = modPos(t + phase, period) / period;

        let flying = false;
        let isWaterPerch = false;
        let heading = i * 1.1;

        if (u < 0.38) {
          curPos.copy(pA.pos);
          isWaterPerch = pA.isWater;
          heading = Math.atan2(pB.pos.x - pA.pos.x, pB.pos.z - pA.pos.z);
        } else if (u < 0.50) {
          flying = true;
          const f = (u - 0.38) / 0.12;
          curPos.lerpVectors(pA.pos, pB.pos, f);
          curPos.y += 4.0 * arcH * f * (1.0 - f);
          heading = Math.atan2(pB.pos.x - pA.pos.x, pB.pos.z - pA.pos.z);
        } else if (u < 0.88) {
          curPos.copy(pB.pos);
          isWaterPerch = pB.isWater;
          heading = Math.atan2(pA.pos.x - pB.pos.x, pA.pos.z - pB.pos.z);
        } else {
          flying = true;
          const f = (u - 0.88) / 0.12;
          curPos.lerpVectors(pB.pos, pA.pos, f);
          curPos.y += 4.0 * arcH * f * (1.0 - f);
          heading = Math.atan2(pA.pos.x - pB.pos.x, pA.pos.z - pB.pos.z);
        }

        // 起风（gust > 0.35）或镜头靠近 < 3.2m 时扑翅齐飞
        const w = simCtx.windAt(curPos.x, curPos.z);
        const camDist = simCtx.cameraPos ? curPos.distanceTo(simCtx.cameraPos) : 99;
        const scare = Math.max(smoothstep(0.32, 0.48, w.gust), smoothstep(3.35, 2.55, camDist));

        if (scare > 0.01) {
          flying = true;
          const swirlAng = t * 1.65 + i * 1.55;
          curPos.x += Math.cos(swirlAng) * 2.4 * scare;
          curPos.z += Math.sin(swirlAng) * 2.4 * scare;
          curPos.y += (1.8 + 1.4 * Math.sin(swirlAng * 0.7)) * scare;
          heading = -swirlAng;
        }

        sp.root.position.copy(curPos);
        sp.root.rotation.set(0, heading, 0);

        if (flying) {
          const flap = Math.sin(t * 28.0 + i * 2.3) * 0.95;
          sp.wingL.rotation.z = flap;
          sp.wingR.rotation.z = -flap;
          sp.bodyPivot.position.y = 0;
          sp.bodyPivot.rotation.x = 0.15;
        } else {
          // 停落蹦跳或低头喝水
          sp.wingL.rotation.z = 0.55;
          sp.wingR.rotation.z = -0.55;
          const hop = Math.pow(Math.max(0, Math.sin(t * 4.2 + i * 1.7)), 8.0) * 0.035;
          const sip = isWaterPerch ? Math.pow(Math.max(0, Math.sin(t * 1.6 + i)), 4.0) * 0.65 : 0;
          sp.bodyPivot.position.y = hop;
          sp.bodyPivot.rotation.x = sip;
        }
      }

      // 乌鸦 78s 周期高空掠过
      const crowCycle = modPos(t + 14.0, 78.0);
      if (crowCycle < 14.0) {
        crowRoot.visible = true;
        const u = crowCycle / 14.0;
        const x = lerp(-23.0, 23.0, u);
        const z = lerp(-15.0, 11.5, u) + Math.sin(u * Math.PI) * 3.8;
        const y = 14.2 + Math.sin(u * Math.PI) * 2.4;

        const uNext = Math.min(1, u + 0.01);
        nextPos.set(
          lerp(-23.0, 23.0, uNext),
          14.2 + Math.sin(uNext * Math.PI) * 2.4,
          lerp(-15.0, 11.5, uNext) + Math.sin(uNext * Math.PI) * 3.8
        );
        crowRoot.position.set(x, y, z);
        crowRoot.rotation.set(0, Math.atan2(nextPos.x - x, nextPos.z - z), Math.cos(u * Math.PI) * 0.16);

        // 振翅与滑翔交替
        const glideMask = smoothstep(0.25, 0.42, Math.sin(t * 1.1) * 0.5 + 0.5);
        const flap = Math.sin(t * 8.8) * 0.62 * glideMask + 0.08 * (1.0 - glideMask);
        crowWingL.rotation.z = flap;
        crowWingR.rotation.z = -flap;
      } else {
        crowRoot.visible = false;
      }
    },
  };
}

/**
 * 3.4 锦鲤（6 条红白/金色流线鱼，镜头靠近 < 4.2m 短暂散开再聚拢）与小乌龟（1 只，青柠片晒太阳与下水换片）
 */
function buildKoiAndTurtle(root) {
  const pondLifeGroup = new THREE.Group();
  pondLifeGroup.name = 'KoiAndTurtle';
  root.add(pondLifeGroup);

  const whiteKoiMat = createToonMaterial({ color: 0xfbf8f2, rimStrength: 0.4 });
  const redKoiMat = createToonMaterial({ color: 0xe63c24, rimStrength: 0.4 });
  const goldKoiMat = createToonMaterial({ color: 0xf4bf30, rimStrength: 0.55 });
  const finMat = createToonMaterial({
    color: 0xfff5e0,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  function createKoi(idx, isGold) {
    const g = new THREE.Group();
    g.name = `Koi_${idx}`;
    const baseMat = isGold ? goldKoiMat : whiteKoiMat;

    g.add(
      makeMesh(new THREE.SphereGeometry(0.085, 12, 10), baseMat, {
        scale: [0.85, 0.72, 2.25],
        castShadow: false,
      })
    );
    if (!isGold) {
      g.add(
        makeMesh(new THREE.SphereGeometry(0.062, 10, 8), redKoiMat, {
          position: [0, 0.025, 0.055],
          scale: [0.95, 0.55, 1.15],
          castShadow: false,
        }),
        makeMesh(new THREE.SphereGeometry(0.052, 8, 6), redKoiMat, {
          position: [0.012, 0.024, -0.055],
          scale: [0.88, 0.5, 0.95],
          castShadow: false,
        })
      );
    }

    // 胸鳍
    const pecGeom = new THREE.ConeGeometry(0.032, 0.085, 4);
    g.add(
      makeMesh(pecGeom, finMat, {
        position: [-0.075, -0.015, 0.055],
        rotation: [0.3, 0.2, 1.25],
        castShadow: false,
      }),
      makeMesh(pecGeom, finMat, {
        position: [0.075, -0.015, 0.055],
        rotation: [0.3, -0.2, -1.25],
        castShadow: false,
      })
    );

    // 尾柄与尾鳍（二段摆尾）
    const midTail = new THREE.Group();
    midTail.position.set(0, 0, -0.165);
    g.add(midTail);
    midTail.add(
      makeMesh(new THREE.ConeGeometry(0.052, 0.145, 8), baseMat, {
        position: [0, 0, -0.065],
        rotation: [-Math.PI * 0.5, 0, 0],
        scale: [0.75, 1.0, 0.9],
        castShadow: false,
      })
    );

    const caudalFin = new THREE.Group();
    caudalFin.position.set(0, 0, -0.13);
    midTail.add(caudalFin);
    caudalFin.add(
      makeMesh(new THREE.ConeGeometry(0.068, 0.12, 3), finMat, {
        position: [0, 0, -0.055],
        rotation: [Math.PI * 0.5, 0, 0],
        scale: [0.18, 1.0, 1.15],
        castShadow: false,
      })
    );

    const scale = 0.85 + hash1D(idx, 501) * 0.32;
    g.scale.setScalar(scale);
    pondLifeGroup.add(g);
    return { root: g, midTail, caudalFin };
  }

  const koiConfigs = [
    { isGold: false, rx: 1.65, rz: 1.25, cx: -0.55, cz: 9.75, depth: -0.44, speed: 0.34, phase: 0.0, dir: 1 },
    { isGold: true, rx: 1.95, rz: 1.45, cx: -0.25, cz: 9.85, depth: -0.58, speed: 0.29, phase: 1.1, dir: -1 },
    { isGold: false, rx: 1.35, rz: 1.15, cx: 0.35, cz: 9.65, depth: -0.38, speed: 0.38, phase: 2.3, dir: 1 },
    { isGold: true, rx: 2.25, rz: 1.55, cx: -0.35, cz: 9.60, depth: -0.74, speed: 0.25, phase: 3.6, dir: 1 },
    { isGold: false, rx: 1.50, rz: 1.30, cx: -0.75, cz: 10.10, depth: -0.66, speed: 0.31, phase: 4.7, dir: -1 },
    { isGold: true, rx: 1.20, rz: 0.95, cx: 0.05, cz: 10.35, depth: -0.50, speed: 0.36, phase: 5.5, dir: 1 },
  ];
  const kois = koiConfigs.map((cfg, i) => ({ ...createKoi(i, cfg.isGold), cfg }));

  // 1 只小乌龟
  const turtleRoot = new THREE.Group();
  turtleRoot.name = 'LimeSliceTurtle';
  pondLifeGroup.add(turtleRoot);

  const shellMat = createToonMaterial({ color: 0x4f743c, rimStrength: 0.35 });
  const scuteMat = createToonMaterial({ color: 0x6f9452, rimStrength: 0.3 });
  const skinMat = createToonMaterial({ color: 0x82ac5c, rimStrength: 0.3 });
  const eyeMat = createToonMaterial({ color: 0x1c1820, rimStrength: 0.1 });

  turtleRoot.add(
    makeMesh(new THREE.SphereGeometry(0.115, 12, 8, 0, TWO_PI, 0, Math.PI * 0.55), shellMat, {
      scale: [0.95, 0.72, 1.18],
      outline: true,
      outlineScale: 1.05,
    }),
    makeMesh(new THREE.CylinderGeometry(0.112, 0.122, 0.022, 12), scuteMat, {
      position: [0, 0.01, 0],
      scale: [0.95, 1.0, 1.18],
    })
  );

  const turtleHead = new THREE.Group();
  turtleHead.position.set(0, 0.032, 0.135);
  turtleRoot.add(turtleHead);
  turtleHead.add(
    makeMesh(new THREE.SphereGeometry(0.034, 10, 8), skinMat, { scale: [0.9, 0.85, 1.25] }),
    makeMesh(new THREE.SphereGeometry(0.007, 6, 6), eyeMat, { position: [-0.02, 0.012, 0.025] }),
    makeMesh(new THREE.SphereGeometry(0.007, 6, 6), eyeMat, { position: [0.02, 0.012, 0.025] })
  );

  const flipGeom = new THREE.SphereGeometry(0.032, 8, 6);
  const flipFL = makeMesh(flipGeom, skinMat, { position: [-0.095, 0.012, 0.068], scale: [1.3, 0.4, 0.85] });
  const flipFR = makeMesh(flipGeom, skinMat, { position: [0.095, 0.012, 0.068], scale: [1.3, 0.4, 0.85] });
  const flipBL = makeMesh(flipGeom, skinMat, { position: [-0.088, 0.012, -0.072], scale: [1.1, 0.4, 0.8] });
  const flipBR = makeMesh(flipGeom, skinMat, { position: [0.088, 0.012, -0.072], scale: [1.1, 0.4, 0.8] });
  turtleRoot.add(flipFL, flipFR, flipBL, flipBR);

  const sliceA = POOL.limeSteppingStones[1]; // (-1.85, 7.25)
  const sliceB = POOL.limeSteppingStones[3]; // ( 0.95, 7.15)
  const poolCenter = new THREE.Vector3(POOL.x, POOL.waterY, POOL.z);

  function koiBasePos(cfg, ang) {
    // 带轻微 8 字形扰动的闭合游动曲线
    const x = cfg.cx + Math.cos(ang) * cfg.rx + Math.sin(ang * 2.0) * 0.18;
    const z = cfg.cz + Math.sin(ang) * cfg.rz;
    return { x, z };
  }

  return {
    update(simCtx) {
      const t = simCtx.t;

      // 镜头推近水池 < 5.2m 时锦鲤短暂散开再聚拢
      const camDist = simCtx.cameraPos ? poolCenter.distanceTo(simCtx.cameraPos) : 99;
      const nearPool = smoothstep(5.2, 3.2, camDist);
      const scatterPulse = nearPool * (0.52 + 0.48 * Math.sin(t * 0.95));

      for (let i = 0; i < kois.length; i++) {
        const koi = kois[i];
        const cfg = koi.cfg;
        const ang = t * cfg.speed * cfg.dir + cfg.phase;
        const p0 = koiBasePos(cfg, ang);
        const p1 = koiBasePos(cfg, ang + 0.05 * cfg.dir);

        // 散开时向水池外缘微微退避并下潜
        let dx = p0.x - POOL.x;
        let dz = p0.z - POOL.z;
        const rad = Math.max(0.01, Math.hypot(dx, dz));
        const maxR = POOL.innerRadius - 0.65;
        const pushR = Math.min(maxR, rad + scatterPulse * 0.88);
        let x = POOL.x + (dx / rad) * pushR;
        let z = POOL.z + (dz / rad) * pushR;
        // 保证不越过前缘水断面
        z = Math.min(z, POOL.frontCutZ - 0.58);

        const y = cfg.depth - scatterPulse * 0.16 + Math.sin(t * 1.1 + cfg.phase) * 0.035;
        koi.root.position.set(x, y, z);
        koi.root.rotation.set(0, Math.atan2(p1.x - p0.x, p1.z - p0.z), 0);

        const wagFreq = 5.6 + scatterPulse * 4.5;
        koi.midTail.rotation.y = Math.sin(t * wagFreq + cfg.phase) * 0.30;
        koi.caudalFin.rotation.y = Math.sin(t * wagFreq + cfg.phase - 0.9) * 0.48;
      }

      // 小乌龟 42s 周期：青柠片 A 晒太阳 -> 滑入水中游向青柠片 B -> 爬上晒太阳 -> 游回 A
      const turtleU = modPos(t, 42.0) / 42.0;
      let tx, tz, ty, tYaw, swimming = 0;

      if (turtleU < 0.40) {
        tx = sliceA.x;
        tz = sliceA.z;
        ty = waveHeight(tx, tz, t) + 0.042;
        tYaw = 0.65 + Math.sin(t * 0.25) * 0.12;
      } else if (turtleU < 0.52) {
        swimming = 1;
        const f = (turtleU - 0.40) / 0.12;
        tx = lerp(sliceA.x, sliceB.x, f);
        tz = lerp(sliceA.z, sliceB.z, f) + Math.sin(f * Math.PI) * 0.65;
        const dive = Math.sin(f * Math.PI);
        ty = waveHeight(tx, tz, t) + lerp(0.042, -0.055, dive);
        tYaw = Math.atan2(sliceB.x - sliceA.x, (sliceB.z - sliceA.z) + Math.cos(f * Math.PI) * 1.3);
      } else if (turtleU < 0.88) {
        tx = sliceB.x;
        tz = sliceB.z;
        ty = waveHeight(tx, tz, t) + 0.042;
        tYaw = -0.85 + Math.sin(t * 0.22) * 0.12;
      } else {
        swimming = 1;
        const f = (turtleU - 0.88) / 0.12;
        tx = lerp(sliceB.x, sliceA.x, f);
        tz = lerp(sliceB.z, sliceA.z, f) + Math.sin(f * Math.PI) * 0.55;
        const dive = Math.sin(f * Math.PI);
        ty = waveHeight(tx, tz, t) + lerp(0.042, -0.055, dive);
        tYaw = Math.atan2(sliceA.x - sliceB.x, (sliceA.z - sliceB.z) + Math.cos(f * Math.PI) * 1.1);
      }

      turtleRoot.position.set(tx, ty, tz);
      turtleRoot.rotation.set(0, tYaw, 0);
      turtleHead.rotation.y = Math.sin(t * 0.75) * 0.25 * (1.0 - swimming);
      turtleHead.position.z = 0.135 + Math.sin(t * 0.5) * 0.015;

      const paddle = Math.sin(t * 9.5) * 0.45 * swimming;
      flipFL.rotation.y = paddle;
      flipFR.rotation.y = -paddle;
      flipBL.rotation.y = -paddle * 0.7;
      flipBR.rotation.y = paddle * 0.7;
    },
  };
}

/**
 * 3.5 红蜻蜓（2 只：朱红细身 + 高频扇动四翼；其一停青柠片/芒草，其二停竹筒水器尖端并在翻倒前提前飞离）
 */
function buildDragonflies(root) {
  const dfGroup = new THREE.Group();
  dfGroup.name = 'RedDragonflies';
  root.add(dfGroup);

  const bodyMat = createToonMaterial({ color: 0xe63224, rimStrength: 0.45 });
  const eyeMat = createToonMaterial({ color: 0x26161c, rimStrength: 0.2 });
  const wingMat = new THREE.MeshBasicMaterial({
    color: 0xf4f8ff,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  function createDragonfly(idx) {
    const g = new THREE.Group();
    g.name = `RedDragonfly_${idx}`;

    // 细长朱红腹部、胸部、复眼
    g.add(
      makeMesh(new THREE.CylinderGeometry(0.008, 0.005, 0.165, 6), bodyMat, {
        position: [0, 0, -0.075],
        rotation: [Math.PI * 0.5, 0, 0],
        castShadow: false,
      }),
      makeMesh(new THREE.SphereGeometry(0.018, 8, 6), bodyMat, {
        position: [0, 0.004, 0.015],
        scale: [0.9, 0.9, 1.3],
        castShadow: false,
      }),
      makeMesh(new THREE.SphereGeometry(0.013, 8, 6), eyeMat, {
        position: [-0.011, 0.008, 0.042],
        castShadow: false,
      }),
      makeMesh(new THREE.SphereGeometry(0.013, 8, 6), eyeMat, {
        position: [0.011, 0.008, 0.042],
        castShadow: false,
      })
    );

    const wingGeom = new THREE.PlaneGeometry(0.115, 0.024);
    const wings = [];
    const wingSpecs = [
      { x: -0.012, z: 0.024, dir: -1, offset: 0 },
      { x: 0.012, z: 0.024, dir: 1, offset: 0 },
      { x: -0.012, z: 0.002, dir: -1, offset: 0.8 },
      { x: 0.012, z: 0.002, dir: 1, offset: 0.8 },
    ];
    for (const ws of wingSpecs) {
      const p = new THREE.Group();
      p.position.set(ws.x, 0.016, ws.z);
      p.add(
        makeMesh(wingGeom, wingMat, {
          position: [ws.dir * 0.058, 0, 0],
          rotation: [-Math.PI * 0.5, 0, 0],
          castShadow: false,
        })
      );
      g.add(p);
      wings.push({ pivot: p, dir: ws.dir, offset: ws.offset });
    }

    dfGroup.add(g);
    return { root: g, wings };
  }

  const dfPool = createDragonfly(0);
  const dfShishi = createDragonfly(1);

  const limePerchA = POOL.limeSteppingStones[2]; // (-0.45, 7.00)
  const limePerchB = POOL.limeSteppingStones[4]; // ( 2.35, 7.50)
  const reedHover = new THREE.Vector3(-3.05, 0.68, 8.25);
  const shishiBase = GARDEN.streamFeatures.shishiOdoshi;
  const shishiHover = new THREE.Vector3(shishiBase.x + 0.55, 0.92, shishiBase.z + 1.35);

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const cur = new THREE.Vector3();
  const tipPos = new THREE.Vector3();

  function animateWings(df, t, flying) {
    const freq = flying ? 46.0 : 5.5;
    const amp = flying ? 0.58 : 0.05;
    for (const w of df.wings) {
      w.pivot.rotation.z = w.dir * (0.08 + Math.sin(t * freq + w.offset) * amp);
    }
  }

  return {
    update(simCtx) {
      const t = simCtx.t;

      // 蜻蜓 1：在青柠片与池边芒草之间飞飞停停（19s 周期）
      const u1 = modPos(t + 3.0, 19.0) / 19.0;
      let fly1 = false;
      let yaw1 = 0.6;
      pA.set(limePerchA.x, waveHeight(limePerchA.x, limePerchA.z, t) + 0.065, limePerchA.z);
      pB.set(limePerchB.x, waveHeight(limePerchB.x, limePerchB.z, t) + 0.065, limePerchB.z);

      if (u1 < 0.34) {
        cur.copy(pA);
        yaw1 = 0.72;
      } else if (u1 < 0.48) {
        fly1 = true;
        const f = (u1 - 0.34) / 0.14;
        cur.lerpVectors(pA, reedHover, f);
        cur.y += Math.sin(f * Math.PI) * 0.45;
        yaw1 = Math.atan2(reedHover.x - pA.x, reedHover.z - pA.z);
      } else if (u1 < 0.62) {
        fly1 = true;
        const f = (u1 - 0.48) / 0.14;
        cur.lerpVectors(reedHover, pB, f);
        cur.y += Math.sin(f * Math.PI) * 0.55 + Math.sin(t * 5.0) * 0.03;
        yaw1 = Math.atan2(pB.x - reedHover.x, pB.z - reedHover.z);
      } else if (u1 < 0.86) {
        cur.copy(pB);
        yaw1 = -1.15;
      } else {
        fly1 = true;
        const f = (u1 - 0.86) / 0.14;
        cur.lerpVectors(pB, pA, f);
        cur.y += Math.sin(f * Math.PI) * 0.52;
        yaw1 = Math.atan2(pA.x - pB.x, pA.z - pB.z);
      }

      dfPool.root.position.copy(cur);
      dfPool.root.rotation.set(fly1 ? 0.08 : 0.0, yaw1, 0);
      animateWings(dfPool, t, fly1);

      // 蜻蜓 2：与竹筒水器同步（翻倒 u=0.72 前于 u=0.58 提前飞离；鹿威沿 X 轴在 X-Y 平面俯仰）
      const shishi = shishiOdoshiState(t);
      const su = shishi.u;
      tipPos.set(
        shishiBase.x + Math.cos(shishi.angle) * 0.38,
        shishiBase.y + 0.50 - Math.sin(shishi.angle) * 0.38 + 0.056,
        shishiBase.z
      );

      let fly2 = false;
      let yaw2 = 0.35;
      if (su >= 0.14 && su < 0.58) {
        // 停在竹筒尖端
        cur.copy(tipPos);
        yaw2 = 0.35;
      } else if (su >= 0.58 && su < 0.70) {
        // 竹筒翻倒前提前惊起飞离
        fly2 = true;
        const f = (su - 0.58) / 0.12;
        cur.lerpVectors(tipPos, shishiHover, smoothstep(0, 1, f));
        cur.y += Math.sin(f * Math.PI) * 0.38;
        yaw2 = Math.atan2(shishiHover.x - tipPos.x, shishiHover.z - tipPos.z);
      } else if (su >= 0.70 || su < 0.02) {
        // 翻倒与敲石期间在溪面上空盘旋（在 [0.70, 0.74] 与 [0.98, 0.02] 之间做 0 → 0.42 → 0 平滑包络）
        fly2 = true;
        const hoverIn = su >= 0.70 ? smoothstep(0.70, 0.74, su) : 1.0;
        const distToHoverEnd = su < 0.02 ? (0.02 - su) : (1.02 - su);
        const hoverOut = smoothstep(0.0, 0.04, distToHoverEnd);
        const hoverEnv = hoverIn * hoverOut;
        const hoverR = 0.42 * hoverEnv;
        const hoverAng = t * 2.2;
        cur.set(
          shishiHover.x + Math.cos(hoverAng) * hoverR,
          shishiHover.y + Math.sin(hoverAng * 1.7) * 0.12 * hoverEnv,
          shishiHover.z + Math.sin(hoverAng) * hoverR
        );
        yaw2 = -hoverAng;
      } else {
        // 0.02 -> 0.14 飞回停落竹筒尖端
        fly2 = true;
        const f = (su - 0.02) / 0.12;
        cur.lerpVectors(shishiHover, tipPos, smoothstep(0, 1, f));
        cur.y += Math.sin(f * Math.PI) * 0.32;
        yaw2 = Math.atan2(tipPos.x - shishiHover.x, tipPos.z - shishiHover.z);
      }

      dfShishi.root.position.copy(cur);
      dfShishi.root.rotation.set(fly2 ? 0.1 : -shishi.angle * 0.4, yaw2, 0);
      animateWings(dfShishi, t + 1.3, fly2);
    },
  };
}


/**
 * 4. 确定性秋夜流星（3 道柔和渐变叠加光痕，仅交互夜景 night > 0.15 可见，严格屏蔽导出帧）
 */
function buildShootingStars(root) {
  const starGroup = new THREE.Group();
  starGroup.name = 'ShootingStars';
  starGroup.visible = false;
  root.add(starGroup);

  const streakGeom = new THREE.PlaneGeometry(1.0, 1.0);
  const vertexShader = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const fragmentShader = /* glsl */ `
    uniform vec3 uHeadColor;
    uniform vec3 uTailColor;
    uniform float uOpacity;
    varying vec2 vUv;

    void main() {
      float dx = abs(vUv.x - 0.5) * 2.0;
      float y = vUv.y;
      // 尾部纤细、头部饱满的柔光拖尾
      float taper = mix(0.14, 0.92, pow(y, 1.35));
      float tailProfile = exp(-pow(dx / max(0.06, taper), 2.0) * 3.6);
      float tailFade = pow(y, 2.15) * smoothstep(1.0, 0.92, y);
      // 头部星核柔光点
      float dyHead = (y - 0.93) * 12.5;
      float headGlow = exp(-(dyHead * dyHead + dx * dx * 4.8));
      float alpha = clamp(tailProfile * tailFade * 0.92 + headGlow * 1.15, 0.0, 1.0) * uOpacity;
      if (alpha < 0.004) discard;
      vec3 col = mix(uTailColor, uHeadColor, smoothstep(0.28, 0.95, y));
      col += uHeadColor * headGlow * 0.45;
      gl_FragColor = vec4(col, alpha);
    }
  `;

  const starSpecs = [
    {
      name: 'ShootingStar_0',
      period: 14.0,
      phase: 12.6,
      duration: 1.08,
      start: new THREE.Vector3(-17.8, 8.5, -23.5),
      end: new THREE.Vector3(-3.2, 4.3, -21.0),
      arcY: 0.42,
      length: 4.4,
      width: 0.35,
      headColor: new THREE.Color(0xfff6dc),
      tailColor: new THREE.Color(0x8ce8ff),
    },
    {
      name: 'ShootingStar_1',
      period: 19.0,
      phase: 12.5,
      duration: 1.32,
      start: new THREE.Vector3(18.6, 8.0, -24.2),
      end: new THREE.Vector3(3.0, 5.1, -21.5),
      arcY: 0.68,
      length: 5.0,
      width: 0.38,
      headColor: new THREE.Color(0xfff2cc),
      tailColor: new THREE.Color(0x9fe6ff),
    },
    {
      name: 'ShootingStar_2',
      period: 23.0,
      phase: 12.0,
      duration: 1.46,
      start: new THREE.Vector3(1.8, 8.7, -22.5),
      end: new THREE.Vector3(17.2, 5.4, -20.5),
      arcY: 0.52,
      length: 4.1,
      width: 0.32,
      headColor: new THREE.Color(0xfff8e2),
      tailColor: new THREE.Color(0x88dcff),
    },
  ];

  const stars = starSpecs.map((spec) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uHeadColor: { value: spec.headColor.clone() },
        uTailColor: { value: spec.tailColor.clone() },
        uOpacity: { value: 0.0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(streakGeom, mat);
    mesh.name = spec.name;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 8;
    starGroup.add(mesh);
    return { spec, mat, mesh };
  });

  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const right = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const basis = new THREE.Matrix4();

  return {
    update(simCtx) {
      const isExport = simCtx.mode === 'export' || Boolean(simCtx.isExporting);
      const night = clamp(simCtx.mood?.night ?? 0, 0, 1);
      const active = !isExport && night > 0.15;
      starGroup.visible = active;
      if (!active) return;

      const t = simCtx.t;
      const nightVis = smoothstep(0.15, 0.55, night);
      const camPos = simCtx.cameraPos;

      for (let i = 0; i < stars.length; i++) {
        const { spec, mat, mesh } = stars[i];
        const localT = modPos(t + spec.phase, spec.period);
        if (localT > spec.duration) {
          mesh.visible = false;
          continue;
        }

        const u = clamp(localT / spec.duration, 0, 1);
        const env = smoothstep(0.0, 0.15, u) * (1.0 - smoothstep(0.68, 1.0, u));
        const opacity = env * nightVis * 0.92;
        if (opacity <= 0.004) {
          mesh.visible = false;
          continue;
        }

        const p = 1.0 - Math.pow(1.0 - u, 1.15);
        pos.lerpVectors(spec.start, spec.end, p);
        pos.y += Math.sin(p * Math.PI) * spec.arcY;

        dir.subVectors(spec.end, spec.start);
        dir.y += Math.cos(p * Math.PI) * Math.PI * spec.arcY;
        dir.normalize();

        if (camPos) {
          toCam.subVectors(camPos, pos);
          if (toCam.lengthSq() > 1e-6) {
            toCam.normalize();
          } else {
            toCam.set(0, 0, 1);
          }
        } else {
          toCam.set(0, 0, 1);
        }

        right.crossVectors(dir, toCam);
        if (right.lengthSq() < 1e-6) {
          right.set(1, 0, 0);
        } else {
          right.normalize();
        }
        normal.crossVectors(right, dir).normalize();
        basis.makeBasis(right, dir, normal);

        const curLen =
          spec.length *
          (0.45 + 0.55 * smoothstep(0.0, 0.28, u)) *
          (1.0 - 0.35 * smoothstep(0.75, 1.0, u));

        mesh.visible = true;
        mesh.position.copy(pos);
        mesh.quaternion.setFromRotationMatrix(basis);
        mesh.scale.set(spec.width, curLen, 1.0);
        mat.uniforms.uOpacity.value = opacity;
      }
    },
  };
}

/**
 * 导出模块入口：斜阳光柱 + 双轨迹确定性落叶 + 秋夜流星 + 六类卡通微缩小动物生态
 */
export function createAtmosphereLifeModule(ctx = {}) {
  const group = new THREE.Group();
  group.name = 'AtmosphereLifeModule';

  const sharedHooks = ctx.sharedHooks || null;

  const godRays = buildGodRaysAndDust(group);
  const leaves = buildFallingLeavesSystem(group, sharedHooks);
  const shootingStars = buildShootingStars(group);
  const cat = buildStudioCat(group);
  const fox = buildWhiteFox(group);
  const birds = buildBirds(group);
  const pondLife = buildKoiAndTurtle(group);
  const dragonflies = buildDragonflies(group);

  function update(simCtx) {
    if (!simCtx) return;
    godRays.update(simCtx);
    leaves.update(simCtx);
    shootingStars.update(simCtx);
    cat.update(simCtx);
    fox.update(simCtx);
    birds.update(simCtx);
    pondLife.update(simCtx);
    dragonflies.update(simCtx);
  }

  return { group, update };
}
