import * as THREE from 'three';
import { ELEVATION, STUDIO } from '../core/layout.js';
import { PALETTE, createToonMaterial, getSharedMaterials } from '../core/materials.js';
import { getTexture } from '../core/textures.js';
import { clamp, createPRNG, hash1D } from '../core/events.js';
import {
  addToonOutline,
  createGinkgoLeafGeometry,
  createMapleLeafGeometry,
  createTaperedTube,
  makeMesh,
  mergeGeometriesSafe,
} from '../core/geometry.js';
import { batchStaticSubtree } from '../core/batching.js';

/**
 * 构建「剖开和风画室建筑与 L 形转角檐廊」模块
 * 包含：
 * 1. 架高木平台、河石础石与地板下暗角储物（陶罐、镂空木箱、叠放花盆）
 * 2. 剖开和风木屋墙体、8 块榻榻米、后墙壁龛（字画+插花）、右墙圆窗与正面格子玻璃拉门/栏间
 * 3. 前半掀开瓦屋顶（z <= -2.5）、全屋深色梁架、圆形天窗与暖金斜光束、瓦沟落叶
 * 4. 檐口雨链+石钵、柿子串、风铃、正面台阶+踏脚石拖鞋、黄铜望远镜、竹帘、油纸伞、栗子松果篮、围巾
 */
export function createStudioArchModule() {
  const group = new THREE.Group();
  group.name = 'StudioArchModule';

  const shared = getSharedMaterials();
  const rand = createPRNG(20261118);

  // =========================================================================
  // 模块专用三渲二材质
  // =========================================================================
  const mats = {
    cutSection: createToonMaterial({ color: 0xf1e8d6, rimStrength: 0.12 }),
    tatami: createToonMaterial({
      color: 0xffffff,
      map: getTexture('tatami'),
      rimStrength: 0.14,
      interiorFactor: 0.45,
      starProjWeight: 0.22,
    }),
    scroll: createToonMaterial({
      color: 0xffffff,
      map: getTexture('tokonomaScroll'),
      rimStrength: 0.1,
      interiorFactor: 0.55,
      starProjWeight: 0.18,
    }),
    tokonomaWood: createToonMaterial({
      color: 0x3a2117,
      map: getTexture('woodPlank'),
      rimStrength: 0.35,
      interiorFactor: 0.5,
    }),
    lacquerBlack: createToonMaterial({
      color: 0x20191a,
      rimStrength: 0.55,
      interiorFactor: 0.45,
    }),
    terracotta: createToonMaterial({ color: 0xb85a3a, rimStrength: 0.32 }),
    potteryBrown: createToonMaterial({ color: 0x6f432b, rimStrength: 0.44 }),
    potteryGlaze: createToonMaterial({ color: 0x4b5c62, rimStrength: 0.48 }),
    crateWood: createToonMaterial({ color: 0x9c744c, map: getTexture('woodPlank'), rimStrength: 0.26 }),
    copper: createToonMaterial({
      color: 0xc27146,
      rimStrength: 0.62,
      emissive: 0x2e1307,
      emissiveIntensity: 0.12,
    }),
    persimmon: createToonMaterial({ color: PALETTE.persimmon, rimStrength: 0.45 }),
    persimmonCalyx: createToonMaterial({ color: 0x475c2f, rimStrength: 0.2 }),
    mapleLeafRed: createToonMaterial({
      color: PALETTE.mapleDeep,
      rimStrength: 0.35,
      subsurface: 0.45,
      side: THREE.DoubleSide,
    }),
    mapleLeafOrange: createToonMaterial({
      color: PALETTE.mapleOrange,
      rimStrength: 0.38,
      subsurface: 0.45,
      side: THREE.DoubleSide,
    }),
    ginkgoLeaf: createToonMaterial({
      color: PALETTE.ginkgoGold,
      rimStrength: 0.42,
      subsurface: 0.4,
      side: THREE.DoubleSide,
    }),
    roofMapleLeaf: createToonMaterial({
      color: 0xffffff,
      rimStrength: 0.46,
      subsurface: 0.65,
      side: THREE.DoubleSide,
    }),
    roofGinkgoLeaf: createToonMaterial({
      color: 0xffffff,
      rimStrength: 0.46,
      subsurface: 0.65,
      side: THREE.DoubleSide,
    }),
    chrysGold: createToonMaterial({ color: 0xf4c236, rimStrength: 0.35, subsurface: 0.25 }),
    chrysCream: createToonMaterial({ color: 0xf9f0dc, rimStrength: 0.3 }),
    glassShoji: createToonMaterial({
      color: 0xcde7f4,
      transparent: true,
      opacity: 0.34,
      rimStrength: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    glassHighlight: new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    glassSkylight: createToonMaterial({
      color: 0xdff2ff,
      transparent: true,
      opacity: 0.24,
      rimStrength: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    waterBasin: createToonMaterial({
      color: 0x62bddb,
      transparent: true,
      opacity: 0.78,
      rimStrength: 0.55,
      causticsWeight: 0.7,
    }),
    windBellGlass: createToonMaterial({
      color: 0xaadfff,
      transparent: true,
      opacity: 0.52,
      rimStrength: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    tanzakuPaper: createToonMaterial({
      color: 0xfbf4e4,
      emissive: 0xffe4aa,
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide,
      rimStrength: 0.25,
    }),
    slipperBase: createToonMaterial({ color: 0xd5c095, rimStrength: 0.24 }),
    slipperStrap: createToonMaterial({ color: 0x354d6e, rimStrength: 0.3 }),
    basket: createToonMaterial({ color: 0xb78852, rimStrength: 0.32 }),
    chestnut: createToonMaterial({ color: 0x6d2c19, rimStrength: 0.5 }),
    chestnutBase: createToonMaterial({ color: 0xc6a078, rimStrength: 0.2 }),
    pinecone: createToonMaterial({ color: 0x5d3d26, rimStrength: 0.25 }),
    scarfMain: createToonMaterial({ color: 0xa83834, rimStrength: 0.3, side: THREE.DoubleSide }),
    scarfStripe: createToonMaterial({ color: 0xf2e4c8, rimStrength: 0.25, side: THREE.DoubleSide }),
    rope: createToonMaterial({ color: 0xc2ab7d, rimStrength: 0.2 }),
    redCord: createToonMaterial({ color: 0xb62e26, rimStrength: 0.28 }),
    lensGlass: createToonMaterial({ color: 0x3c6b96, rimStrength: 0.85 }),
    roofRidge: createToonMaterial({ color: 0x2e323d, rimStrength: 0.5 }),
    roofTileTrim: createToonMaterial({ color: 0x484d59, rimStrength: 0.46 }),
    ranmaWashi: createToonMaterial({
      color: 0xfbf3df,
      emissive: 0xffd07a,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      rimStrength: 0.15,
    }),
  };

  // 静态合批几何体烘焙辅助（保持与 makeMesh 变换完全一致）
  const _bakeMat = new THREE.Matrix4();
  const _bakePos = new THREE.Vector3();
  const _bakeQuat = new THREE.Quaternion();
  const _bakeEuler = new THREE.Euler();
  const _bakeScale = new THREE.Vector3();

  function bakeGeom(rawGeom, opts = {}) {
    const g = rawGeom.clone();
    const p = opts.position;
    const r = opts.rotation;
    const s = opts.scale;
    _bakePos.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
    _bakeEuler.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
    _bakeQuat.setFromEuler(_bakeEuler);
    if (Array.isArray(s)) {
      _bakeScale.set(s[0], s[1], s[2]);
    } else if (typeof s === 'number') {
      _bakeScale.setScalar(s);
    } else {
      _bakeScale.set(1, 1, 1);
    }
    _bakeMat.compose(_bakePos, _bakeQuat, _bakeScale);
    g.applyMatrix4(_bakeMat);
    rawGeom.dispose();
    return g;
  }

  function bakeFromShared(sharedGeom, opts = {}) {
    const g = sharedGeom.clone();
    const p = opts.position;
    const r = opts.rotation;
    const s = opts.scale;
    _bakePos.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
    _bakeEuler.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
    _bakeQuat.setFromEuler(_bakeEuler);
    if (Array.isArray(s)) {
      _bakeScale.set(s[0], s[1], s[2]);
    } else if (typeof s === 'number') {
      _bakeScale.setScalar(s);
    } else {
      _bakeScale.set(1, 1, 1);
    }
    _bakeMat.compose(_bakePos, _bakeQuat, _bakeScale);
    g.applyMatrix4(_bakeMat);
    return g;
  }

  // 动态响应物件引用池与静态合批排除集合
  const swayItems = [];
  const staticExclude = new Set();
  let skylightBeamMat = null;
  let skylightInnerBeamMat = null;
  let bellPivotRef = null;
  let tanzakuPivotRef = null;

  // =========================================================================
  // 屋顶几何基准参数（与 STUDIO.skylight 精确对齐）
  // =========================================================================
  const PF = STUDIO.platform; // minX:-13.0, maxX:-4.3, minZ:-7.0, maxZ:0.6, y:1.20
  const RM = STUDIO.room;     // minX:-12.8, maxX:-5.4, minZ:-6.8, maxZ:-0.8, floorY:1.26, beamY:3.76, ridgeY:5.80
  const SKY = STUDIO.skylight; // x:-9.60, y:5.42, z:-3.40, radius:0.85
  const ROOF = {
    xMin: -13.12,
    xMax: -4.02,
    zRidge: -4.45,
    yRidge: ELEVATION.STUDIO_RIDGE, // 5.80
    zFrontEave: 0.88,
    yFrontEave: ELEVATION.STUDIO_EAVE, // 3.95
    zBackEave: -7.65,
    yBackEave: 4.20,
    cutZ: STUDIO.roofCutZ, // -2.50
  };
  const frontSlope = (ROOF.yRidge - ROOF.yFrontEave) / (ROOF.zFrontEave - ROOF.zRidge);
  const frontAngle = Math.atan(frontSlope); // ~19.14°
  const backSlope = (ROOF.yRidge - ROOF.yBackEave) / (ROOF.zRidge - ROOF.zBackEave);
  const backAngle = Math.atan(backSlope);   // ~26.56°

  function roofYAtZ(z) {
    if (z >= ROOF.zRidge) {
      return ROOF.yRidge - frontSlope * (z - ROOF.zRidge);
    }
    return ROOF.yRidge - backSlope * (ROOF.zRidge - z);
  }

  // =========================================================================
  // 1. 架高木平台、础石与地板下暗角储物
  // =========================================================================
  function buildPlatformAndUnderfloor() {
    const g = new THREE.Group();
    g.name = 'PlatformAndUnderfloor';

    const platW = PF.maxX - PF.minX; // 8.7
    const platD = PF.maxZ - PF.minZ; // 7.6
    const platCX = (PF.minX + PF.maxX) * 0.5;
    const platCZ = (PF.minZ + PF.maxZ) * 0.5;

    // 平台外围深色承重框梁、井字大梁、底板、20 根束柱与横撑静态合批（shared.darkWood）
    const underDarkGeoms = [];
    const beamH = 0.16;
    const beamY = PF.y - PF.thickness + beamH * 0.5 - 0.04; // ~1.09
    underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(platW + 0.06, beamH, 0.16), {
      position: [platCX, beamY, PF.maxZ - 0.08],
    }));
    underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(platW + 0.06, beamH, 0.16), {
      position: [platCX, beamY, PF.minZ + 0.08],
    }));
    underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.16, beamH, platD), {
      position: [PF.minX + 0.08, beamY, platCZ],
    }));
    underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.16, beamH, platD), {
      position: [PF.maxX - 0.08, beamY, platCZ],
    }));

    // 地板下方纵横井字大梁
    for (const bx of [-10.8, -8.6, -6.4]) {
      underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.12, 0.14, platD - 0.3), {
        position: [bx, beamY - 0.04, platCZ],
      }));
    }
    for (const bz of [-4.6, -2.2, -0.8]) {
      underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(platW - 0.3, 0.14, 0.12), {
        position: [platCX, beamY - 0.04, bz],
      }));
    }

    // 室内下方基础木板
    const roomW = RM.maxX - RM.minX;
    const roomD = RM.maxZ - RM.minZ;
    underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(roomW + 0.16, 0.08, roomD + 0.16), {
      position: [(RM.minX + RM.maxX) * 0.5, PF.y - 0.04, (RM.minZ + RM.maxZ) * 0.5],
    }));

    // 正面与右侧转角檐廊磨亮木拼板静态合批（shared.engawaWood）
    const engawaPlankGeoms = [];
    const frontEngawaDepth = PF.maxZ - RM.maxZ; // 1.4
    const plankCountF = 7;
    const plankStepF = (frontEngawaDepth - 0.12) / plankCountF;
    for (let i = 0; i < plankCountF; i++) {
      const pz = RM.maxZ + 0.06 + (i + 0.5) * plankStepF;
      engawaPlankGeoms.push(bakeGeom(
        new THREE.BoxGeometry(platW - 0.12, 0.075, plankStepF - 0.012),
        { position: [platCX, PF.y - 0.0375, pz] }
      ));
    }

    const rightEngawaW = PF.maxX - RM.maxX; // 1.1
    const rightEngawaD = RM.maxZ - PF.minZ; // 6.2
    const plankCountR = 5;
    const plankStepR = (rightEngawaW - 0.1) / plankCountR;
    for (let i = 0; i < plankCountR; i++) {
      const px = RM.maxX + 0.05 + (i + 0.5) * plankStepR;
      engawaPlankGeoms.push(bakeGeom(
        new THREE.BoxGeometry(plankStepR - 0.012, 0.075, rightEngawaD - 0.08),
        { position: [px, PF.y - 0.0375, (PF.minZ + RM.maxZ) * 0.5] }
      ));
    }
    g.add(makeMesh(mergeGeometriesSafe(engawaPlankGeoms), shared.engawaWood));
    engawaPlankGeoms.forEach((bg) => bg.dispose());

    // 檐廊外缘精致压边木条（框縁）合并为 1 个 Mesh
    const trimWarmGeoms = [
      bakeGeom(new THREE.BoxGeometry(platW + 0.06, 0.085, 0.08), {
        position: [platCX, PF.y - 0.04, PF.maxZ - 0.02],
      }),
      bakeGeom(new THREE.BoxGeometry(0.08, 0.085, platD + 0.04), {
        position: [PF.maxX - 0.02, PF.y - 0.04, platCZ],
      }),
    ];
    g.add(makeMesh(mergeGeometriesSafe(trimWarmGeoms), shared.warmWood));
    trimWarmGeoms.forEach((bg) => bg.dispose());

    // 柱网础石（河石 y = 0 → 0.25）与木束柱（y = 0.24 → 1.06）按材质静态合批
    const gridX = [-12.78, -10.72, -8.65, -6.58, -4.52];
    const gridZ = [-6.75, -4.35, -1.95, 0.36];
    const stoneGeom = new THREE.DodecahedronGeometry(0.22, 1);
    const postGeom = new THREE.BoxGeometry(0.14, 0.84, 0.14);
    const stoneLightGeoms = [];
    const stoneDarkGeoms = [];

    for (let ix = 0; ix < gridX.length; ix++) {
      for (let iz = 0; iz < gridZ.length; iz++) {
        const px = gridX[ix];
        const pz = gridZ[iz];
        const h1 = hash1D(ix * 17 + iz * 31, 11);
        const h2 = hash1D(ix * 23 + iz * 13, 29);

        const bakedStone = bakeFromShared(stoneGeom, {
          position: [px, 0.11, pz],
          rotation: [(h1 - 0.5) * 0.22, h2 * Math.PI * 2, (h2 - 0.5) * 0.18],
          scale: [1.05 + h1 * 0.22, 0.62 + h2 * 0.12, 1.02 + (1 - h1) * 0.2],
        });
        if (h1 > 0.45) {
          stoneLightGeoms.push(bakedStone);
        } else {
          stoneDarkGeoms.push(bakedStone);
        }

        underDarkGeoms.push(bakeFromShared(postGeom, {
          position: [px, 0.64, pz],
        }));
      }
    }
    stoneGeom.dispose();
    postGeom.dispose();

    if (stoneLightGeoms.length > 0) {
      g.add(makeMesh(mergeGeometriesSafe(stoneLightGeoms), shared.stone));
      stoneLightGeoms.forEach((bg) => bg.dispose());
    }
    if (stoneDarkGeoms.length > 0) {
      g.add(makeMesh(mergeGeometriesSafe(stoneDarkGeoms), shared.stoneDark));
      stoneDarkGeoms.forEach((bg) => bg.dispose());
    }

    // 束柱间横撑（贯木，仅沿前缘与左缘增加结构细节）
    underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(platW - 0.5, 0.06, 0.04), {
      position: [platCX, 0.56, 0.36],
    }));
    underDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.04, 0.06, platD - 0.5), {
      position: [-12.78, 0.56, platCZ],
    }));

    g.add(makeMesh(mergeGeometriesSafe(underDarkGeoms), shared.darkWood));
    underDarkGeoms.forEach((bg) => bg.dispose());

    // -----------------------------------------------------------------------
    // 地板下暗角储物（y ∈ [0.25, 1.05]，靠前缘与左缘清晰可见）
    // -----------------------------------------------------------------------
    function buildPotteryJar(scale, mat, hasLid = true) {
      const jarGroup = new THREE.Group();
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.14 * scale, 0.0),
        new THREE.Vector2(0.22 * scale, 0.18 * scale),
        new THREE.Vector2(0.24 * scale, 0.36 * scale),
        new THREE.Vector2(0.17 * scale, 0.50 * scale),
        new THREE.Vector2(0.14 * scale, 0.56 * scale),
        new THREE.Vector2(0.17 * scale, 0.60 * scale),
        new THREE.Vector2(0.15 * scale, 0.61 * scale),
        new THREE.Vector2(0.12 * scale, 0.56 * scale),
      ];
      const geom = new THREE.LatheGeometry(pts, 18);
      jarGroup.add(makeMesh(geom, mat, { outline: true, outlineScale: 1.03 }));
      if (hasLid) {
        const lid = makeMesh(
          new THREE.CylinderGeometry(0.155 * scale, 0.175 * scale, 0.05 * scale, 16),
          shared.darkWood,
          { position: [0, 0.62 * scale, 0] }
        );
        const knob = makeMesh(
          new THREE.SphereGeometry(0.032 * scale, 10, 8),
          shared.darkWood,
          { position: [0, 0.66 * scale, 0] }
        );
        jarGroup.add(lid, knob);
      }
      return jarGroup;
    }

    // 3 只陶罐（前左暗角与左侧檐下）
    const jar1 = buildPotteryJar(1.05, mats.potteryBrown, true);
    jar1.position.set(-11.85, 0.02, -0.05);
    g.add(jar1);

    const jar2 = buildPotteryJar(0.82, mats.potteryGlaze, true);
    jar2.position.set(-11.35, 0.02, -0.52);
    g.add(jar2);

    const jar3 = buildPotteryJar(0.95, mats.potteryBrown, false);
    jar3.position.set(-12.35, 0.02, -2.75);
    g.add(jar3);

    // 镂空旧木箱建造函数（单箱 17 个同材质构件合批为 1 个 Mesh）
    function buildSlattedCrate(w, h, d) {
      const crate = new THREE.Group();
      const crateGeoms = [];
      const postW = 0.04;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          crateGeoms.push(bakeGeom(new THREE.BoxGeometry(postW, h, postW), {
            position: [sx * (w * 0.5 - postW * 0.5), h * 0.5, sz * (d * 0.5 - postW * 0.5)],
          }));
        }
      }
      crateGeoms.push(bakeGeom(new THREE.BoxGeometry(w - 0.02, 0.03, d - 0.02), {
        position: [0, 0.02, 0],
      }));
      for (let row = 0; row < 3; row++) {
        const ry = 0.09 + row * ((h - 0.14) / 2);
        const slatH = (h - 0.22) / 3;
        crateGeoms.push(bakeGeom(new THREE.BoxGeometry(w, slatH, 0.022), {
          position: [0, ry, d * 0.5 - 0.011],
        }));
        crateGeoms.push(bakeGeom(new THREE.BoxGeometry(w, slatH, 0.022), {
          position: [0, ry, -d * 0.5 + 0.011],
        }));
        crateGeoms.push(bakeGeom(new THREE.BoxGeometry(0.022, slatH, d), {
          position: [-w * 0.5 + 0.011, ry, 0],
        }));
        crateGeoms.push(bakeGeom(new THREE.BoxGeometry(0.022, slatH, d), {
          position: [w * 0.5 - 0.011, ry, 0],
        }));
      }
      crate.add(makeMesh(mergeGeometriesSafe(crateGeoms), mats.crateWood));
      crateGeoms.forEach((bg) => bg.dispose());
      return crate;
    }

    const crate1 = buildSlattedCrate(0.72, 0.44, 0.52);
    crate1.position.set(-9.75, 0.02, -0.15);
    crate1.rotation.y = 0.16;
    g.add(crate1);

    const crate2 = buildSlattedCrate(0.64, 0.38, 0.48);
    crate2.position.set(-12.28, 0.02, -4.95);
    crate2.rotation.y = -0.12;
    g.add(crate2);

    // 赤陶旧花盆建造函数
    function buildTerracottaPot(radiusTop = 0.14, height = 0.22) {
      const pot = new THREE.Group();
      const body = makeMesh(
        new THREE.CylinderGeometry(radiusTop, radiusTop * 0.68, height, 14),
        mats.terracotta,
        { position: [0, height * 0.5, 0] }
      );
      const rim = makeMesh(
        new THREE.CylinderGeometry(radiusTop * 1.12, radiusTop * 1.06, height * 0.2, 14),
        mats.terracotta,
        { position: [0, height * 0.9, 0] }
      );
      pot.add(body, rim);
      return pot;
    }

    // 叠放花盆组 1（前缘偏右，台阶右侧可见）
    for (let i = 0; i < 3; i++) {
      const p = buildTerracottaPot(0.14, 0.22);
      p.position.set(-6.05 + i * 0.012, 0.02 + i * 0.15, -0.05);
      p.rotation.z = (i - 1) * 0.04;
      g.add(p);
    }
    // 旁边横倒的 1 只旧花盆
    const fallenPot = buildTerracottaPot(0.13, 0.20);
    fallenPot.position.set(-5.65, 0.13, 0.06);
    fallenPot.rotation.set(0.1, 0.55, Math.PI * 0.48);
    g.add(fallenPot);

    // 叠放花盆组 2（左缘偏前）
    for (let i = 0; i < 2; i++) {
      const p = buildTerracottaPot(0.15, 0.24);
      p.position.set(-12.22, 0.02 + i * 0.16, -1.25);
      p.rotation.x = i * 0.05;
      g.add(p);
    }

    group.add(g);
  }

  // =========================================================================
  // 2. 剖开和风木屋墙体、8 块榻榻米、壁龛、圆窗与格子玻璃拉门
  // =========================================================================
  function buildCutawayWallsAndInteriorStructure() {
    const g = new THREE.Group();
    g.name = 'CutawayWallsAndStructure';

    const floorY = RM.floorY; // 1.26
    const beamY = RM.beamY;   // 3.76
    const wallT = 0.14;

    // -----------------------------------------------------------------------
    // 2.1 室内 8 块榻榻米（带暗青布边 getTexture('tatami')，横竖祝仪敷排布）
    // -----------------------------------------------------------------------
    const tatamiGroup = new THREE.Group();
    const tMinX = RM.minX + 0.08; // -12.72
    const tMaxX = RM.maxX - 0.08; // -5.48  -> 宽 7.24
    const tMinZ = RM.minZ + 0.08; // -6.72
    const tMaxZ = RM.maxZ - 0.08; // -0.88  -> 深 5.84
    const halfW = (tMaxX - tMinX) * 0.5; // 3.62
    const halfD = (tMaxZ - tMinZ) * 0.5; // 2.92
    const midX = (tMinX + tMaxX) * 0.5;  // -9.10
    const midZ = (tMinZ + tMaxZ) * 0.5;  // -3.80
    const gap = 0.012;

    const tatamiSpecs = [
      // 左前 2 块竖铺
      { cx: tMinX + halfW * 0.25, cz: midZ + halfD * 0.5, w: halfW * 0.5 - gap, d: halfD - gap, rotY: 0 },
      { cx: tMinX + halfW * 0.75, cz: midZ + halfD * 0.5, w: halfW * 0.5 - gap, d: halfD - gap, rotY: 0 },
      // 左后 2 块横铺
      { cx: tMinX + halfW * 0.5, cz: tMinZ + halfD * 0.25, w: halfW - gap, d: halfD * 0.5 - gap, rotY: Math.PI * 0.5 },
      { cx: tMinX + halfW * 0.5, cz: tMinZ + halfD * 0.75, w: halfW - gap, d: halfD * 0.5 - gap, rotY: Math.PI * 0.5 },
      // 右前 2 块横铺
      { cx: midX + halfW * 0.5, cz: midZ + halfD * 0.25, w: halfW - gap, d: halfD * 0.5 - gap, rotY: Math.PI * 0.5 },
      { cx: midX + halfW * 0.5, cz: midZ + halfD * 0.75, w: halfW - gap, d: halfD * 0.5 - gap, rotY: Math.PI * 0.5 },
      // 右后 2 块竖铺
      { cx: midX + halfW * 0.25, cz: tMinZ + halfD * 0.5, w: halfW * 0.5 - gap, d: halfD - gap, rotY: 0 },
      { cx: midX + halfW * 0.75, cz: tMinZ + halfD * 0.5, w: halfW * 0.5 - gap, d: halfD - gap, rotY: 0 },
    ];

    const tatamiGeoms = [];
    for (const ts of tatamiSpecs) {
      // 当 rotY = PI/2 时交换局部宽深以保持实际世界矩形贴合
      const localW = ts.rotY === 0 ? ts.w : ts.d;
      const localD = ts.rotY === 0 ? ts.d : ts.w;
      tatamiGeoms.push(bakeGeom(new THREE.BoxGeometry(localW, 0.06, localD), {
        position: [ts.cx, floorY - 0.03, ts.cz],
        rotation: [0, ts.rotY, 0],
      }));
    }
    tatamiGroup.add(makeMesh(mergeGeometriesSafe(tatamiGeoms), mats.tatami));
    tatamiGeoms.forEach((bg) => bg.dispose());

    // 室内四周深木踢脚框边（4 条榻榻米包边条合批为 1 个 Mesh）
    const roomW = RM.maxX - RM.minX;
    const roomD = RM.maxZ - RM.minZ;
    const tatamiBorderGeoms = [
      bakeGeom(new THREE.BoxGeometry(roomW, 0.065, 0.08), {
        position: [(RM.minX + RM.maxX) * 0.5, floorY - 0.03, RM.minZ + 0.04],
      }),
      bakeGeom(new THREE.BoxGeometry(roomW, 0.065, 0.08), {
        position: [(RM.minX + RM.maxX) * 0.5, floorY - 0.03, RM.maxZ - 0.04],
      }),
      bakeGeom(new THREE.BoxGeometry(0.08, 0.065, roomD), {
        position: [RM.minX + 0.04, floorY - 0.03, (RM.minZ + RM.maxZ) * 0.5],
      }),
      bakeGeom(new THREE.BoxGeometry(0.08, 0.065, roomD), {
        position: [RM.maxX - 0.04, floorY - 0.03, (RM.minZ + RM.maxZ) * 0.5],
      }),
    ];
    tatamiGroup.add(makeMesh(mergeGeometriesSafe(tatamiBorderGeoms), shared.darkWood));
    tatamiBorderGeoms.forEach((bg) => bg.dispose());
    g.add(tatamiGroup);

    // -----------------------------------------------------------------------
    // 2.2 左墙剖切面（x = -12.8，保留矮墙至 y = 1.78 + 前后角柱 + 浅米色剖面收边）
    // -----------------------------------------------------------------------
    const lowWallH = STUDIO.leftWallLowY - PF.y; // 1.78 - 1.20 = 0.58
    const leftWallCZ = (RM.minZ + RM.maxZ) * 0.5;

    // 矮墙内侧白色灰泥 + 外侧深木护墙板
    g.add(makeMesh(new THREE.BoxGeometry(wallT * 0.55, lowWallH, roomD - 0.18), shared.plaster, {
      position: [STUDIO.leftWallX + wallT * 0.25, PF.y + lowWallH * 0.5, leftWallCZ],
    }));
    g.add(makeMesh(new THREE.BoxGeometry(wallT * 0.55, lowWallH, roomD - 0.18), shared.darkWood, {
      position: [STUDIO.leftWallX - wallT * 0.25, PF.y + lowWallH * 0.5, leftWallCZ],
    }));

    // 顶部干净浅米色剖面收边框
    g.add(makeMesh(new THREE.BoxGeometry(wallT + 0.03, 0.045, roomD - 0.14), mats.cutSection, {
      position: [STUDIO.leftWallX, STUDIO.leftWallLowY + 0.015, leftWallCZ],
      castShadow: false,
    }));

    // 左后角柱与左前角柱（撑起屋架，且不影响正面与俯视室内视线）
    const cornerH = beamY - PF.y + 0.18;
    g.add(makeMesh(new THREE.BoxGeometry(0.16, cornerH, 0.16), shared.darkWood, {
      position: [RM.minX, PF.y + cornerH * 0.5, RM.minZ],
    }));
    g.add(makeMesh(new THREE.BoxGeometry(0.16, cornerH, 0.16), shared.darkWood, {
      position: [RM.minX, PF.y + cornerH * 0.5, RM.maxZ],
    }));

    // -----------------------------------------------------------------------
    // 2.3 后墙（z = -6.8）+ 壁龛（床の間，含字画挂轴与红枫菊花插花）
    // -----------------------------------------------------------------------
    const backWallTopY = roofYAtZ(RM.minZ) - 0.04; // ~4.58，与后坡屋顶无缝衔接
    const backWallH = backWallTopY - PF.y;
    const backWallCX = (RM.minX + RM.maxX) * 0.5;

    // 后墙主体（白色灰泥，带 starProjWeight 承接星座投影）
    g.add(makeMesh(new THREE.BoxGeometry(roomW, backWallH, wallT * 0.65), shared.plaster, {
      position: [backWallCX, PF.y + backWallH * 0.5, RM.minZ + wallT * 0.2],
    }));
    // 后墙外侧木护墙板（腰壁 y = 1.20 → 2.45）与上部灰泥
    g.add(makeMesh(new THREE.BoxGeometry(roomW + 0.04, 1.25, wallT * 0.45), shared.darkWood, {
      position: [backWallCX, PF.y + 0.625, RM.minZ - wallT * 0.3],
    }));
    g.add(makeMesh(new THREE.BoxGeometry(roomW + 0.04, backWallH - 1.25, wallT * 0.45), shared.plaster, {
      position: [backWallCX, PF.y + 1.25 + (backWallH - 1.25) * 0.5, RM.minZ - wallT * 0.3],
    }));

    // 后墙深木真壁立柱与横贯长押（Nageshi）
    const backPostXs = [-12.8, -10.55, -8.58, -6.82, -5.4];
    for (const px of backPostXs) {
      g.add(makeMesh(new THREE.BoxGeometry(0.14, backWallH, 0.16), shared.darkWood, {
        position: [px, PF.y + backWallH * 0.5, RM.minZ],
      }));
    }
    // 室内横向长押木条
    g.add(makeMesh(new THREE.BoxGeometry(roomW, 0.10, 0.06), shared.darkWood, {
      position: [backWallCX, 3.38, RM.minZ + 0.08],
    }));

    // --- 壁龛（床の間）位于 STUDIO.interior.tokonoma (-7.70, 1.26, -6.35) ---
    const toko = STUDIO.interior.tokonoma;
    const tokoW = 1.72;
    const tokoD = 0.68;
    const tokoG = new THREE.Group();
    tokoG.name = 'Tokonoma';

    // 抬高台面（地板 + 漆木前框）
    const daisH = 0.18;
    tokoG.add(makeMesh(new THREE.BoxGeometry(tokoW, daisH, tokoD), mats.tokonomaWood, {
      position: [toko.x, floorY + daisH * 0.5, RM.minZ + 0.08 + tokoD * 0.5],
    }));
    tokoG.add(makeMesh(new THREE.BoxGeometry(tokoW + 0.04, 0.075, 0.09), mats.lacquerBlack, {
      position: [toko.x, floorY + daisH - 0.02, RM.minZ + 0.08 + tokoD],
    }));

    // 右侧壁龛隔断薄墙（区分壁龛与右边柜）
    tokoG.add(makeMesh(new THREE.BoxGeometry(0.08, beamY - floorY, tokoD), shared.plaster, {
      position: [toko.x + tokoW * 0.5, (floorY + beamY) * 0.5, RM.minZ + 0.08 + tokoD * 0.5],
    }));

    // 弯曲自然原木床柱（床柱，立于壁龛左前角）
    const tokoPillarX = toko.x - tokoW * 0.5;
    const tokoPillarZ = RM.minZ + 0.08 + tokoD;
    const pillarGeom = createTaperedTube(
      [
        [tokoPillarX, floorY, tokoPillarZ],
        [tokoPillarX + 0.04, floorY + 0.72, tokoPillarZ - 0.02],
        [tokoPillarX - 0.03, floorY + 1.55, tokoPillarZ + 0.03],
        [tokoPillarX + 0.02, beamY, tokoPillarZ],
      ],
      0.068,
      0.056,
      18,
      10
    );
    tokoG.add(makeMesh(pillarGeom, shared.warmWood, { outline: true, outlineScale: 1.03 }));

    // 落挂横梁（Otoshi-gake）与上方垂壁
    const otoshiY = 3.22;
    tokoG.add(makeMesh(new THREE.BoxGeometry(tokoW + 0.04, 0.08, 0.09), shared.darkWood, {
      position: [toko.x, otoshiY, tokoPillarZ],
    }));
    tokoG.add(makeMesh(new THREE.BoxGeometry(tokoW, beamY - otoshiY, 0.07), shared.plaster, {
      position: [toko.x, (otoshiY + beamY) * 0.5, tokoPillarZ],
    }));

    // 字画挂轴（掛け軸，使用 getTexture('tokonomaScroll')）
    const scrollW = 0.58;
    const scrollH = 1.18;
    const scrollZ = RM.minZ + 0.11;
    const scrollCY = 2.44;
    tokoG.add(makeMesh(new THREE.PlaneGeometry(scrollW, scrollH), mats.scroll, {
      position: [toko.x - 0.16, scrollCY, scrollZ],
      castShadow: false,
    }));
    // 上下木轴滚杆与端头
    for (const dy of [-scrollH * 0.5, scrollH * 0.5]) {
      tokoG.add(makeMesh(
        new THREE.CylinderGeometry(0.016, 0.016, scrollW + 0.10, 10),
        shared.darkWood,
        {
          position: [toko.x - 0.16, scrollCY + dy, scrollZ + 0.01],
          rotation: [0, 0, Math.PI * 0.5],
          castShadow: false,
        }
      ));
    }
    // 挂绳（倒 V 形）
    const cordL = makeMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 6), mats.rope, {
      position: [toko.x - 0.24, scrollCY + scrollH * 0.5 + 0.08, scrollZ + 0.008],
      rotation: [0, 0, -0.72],
      castShadow: false,
    });
    const cordR = makeMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 6), mats.rope, {
      position: [toko.x - 0.08, scrollCY + scrollH * 0.5 + 0.08, scrollZ + 0.008],
      rotation: [0, 0, 0.72],
      castShadow: false,
    });
    tokoG.add(cordL, cordR);

    // 漆座陶瓷花器与红枫菊花插花
    const vaseX = toko.x + 0.42;
    const vaseBaseY = floorY + daisH;
    const vaseZ = RM.minZ + 0.44;
    // 黑色长方漆花台
    tokoG.add(makeMesh(new THREE.BoxGeometry(0.36, 0.035, 0.26), mats.lacquerBlack, {
      position: [vaseX, vaseBaseY + 0.0175, vaseZ],
    }));
    // 陶瓷花器（LatheGeometry）
    const vasePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.065, 0.0),
      new THREE.Vector2(0.11, 0.09),
      new THREE.Vector2(0.10, 0.19),
      new THREE.Vector2(0.048, 0.27),
      new THREE.Vector2(0.062, 0.31),
      new THREE.Vector2(0.045, 0.31),
    ];
    const vaseMesh = makeMesh(new THREE.LatheGeometry(vasePts, 16), shared.whiteCeramic, {
      position: [vaseX, vaseBaseY + 0.035, vaseZ],
      outline: true,
      outlineScale: 1.03,
    });
    tokoG.add(vaseMesh);

    // 红枫枝与菊花插花
    const branch1 = createTaperedTube(
      [
        [vaseX, vaseBaseY + 0.31, vaseZ],
        [vaseX - 0.08, vaseBaseY + 0.52, vaseZ + 0.04],
        [vaseX - 0.22, vaseBaseY + 0.72, vaseZ + 0.09],
      ],
      0.011,
      0.004,
      10,
      6
    );
    const branch2 = createTaperedTube(
      [
        [vaseX, vaseBaseY + 0.31, vaseZ],
        [vaseX + 0.07, vaseBaseY + 0.48, vaseZ + 0.02],
        [vaseX + 0.16, vaseBaseY + 0.62, vaseZ + 0.08],
      ],
      0.010,
      0.004,
      10,
      6
    );
    tokoG.add(
      makeMesh(branch1, shared.darkWood, { castShadow: false }),
      makeMesh(branch2, shared.darkWood, { castShadow: false })
    );

    // 红枫叶片（室内细小插花叶关闭阴影投射）
    const ikebanaMapleGeom = createMapleLeafGeometry(0.11);
    const ikebanaLeaves = [
      [vaseX - 0.12, vaseBaseY + 0.58, vaseZ + 0.06, 0.3, 0.4, 0.2],
      [vaseX - 0.21, vaseBaseY + 0.72, vaseZ + 0.10, 0.5, -0.2, 0.4],
      [vaseX - 0.18, vaseBaseY + 0.64, vaseZ + 0.03, -0.2, 0.8, -0.3],
      [vaseX + 0.10, vaseBaseY + 0.54, vaseZ + 0.05, 0.4, -0.5, 0.2],
      [vaseX + 0.16, vaseBaseY + 0.62, vaseZ + 0.09, 0.2, 0.6, -0.4],
    ];
    for (let i = 0; i < ikebanaLeaves.length; i++) {
      const [lx, ly, lz, rx, ry, rz] = ikebanaLeaves[i];
      tokoG.add(makeMesh(ikebanaMapleGeom, i % 2 === 0 ? mats.mapleLeafRed : mats.mapleLeafOrange, {
        position: [lx, ly, lz],
        rotation: [rx, ry, rz],
        castShadow: false,
      }));
    }

    // 3 朵秋菊（金黄与米白，关闭阴影投射）
    const chrysPositions = [
      [vaseX + 0.01, vaseBaseY + 0.41, vaseZ + 0.05, 0.048, mats.chrysGold],
      [vaseX - 0.06, vaseBaseY + 0.38, vaseZ + 0.07, 0.042, mats.chrysCream],
      [vaseX + 0.07, vaseBaseY + 0.37, vaseZ + 0.06, 0.040, mats.chrysGold],
    ];
    for (const [cx, cy, cz, cr, cmat] of chrysPositions) {
      tokoG.add(makeMesh(new THREE.DodecahedronGeometry(cr, 1), cmat, {
        position: [cx, cy, cz],
        scale: [1.0, 0.72, 1.0],
        castShadow: false,
      }));
    }

    g.add(tokoG);

    // -----------------------------------------------------------------------
    // 2.4 右墙（x = -5.4）与圆窗（THREE.Shape 镂空，中心 (-5.40, 2.75, -5.40), r=0.78）
    // -----------------------------------------------------------------------
    // 使用局部 2D 坐标 (u, v)：u 对应世界 Z，v 对应世界 Y
    // 墙体范围：u ∈ [-6.8, -0.8]，底边 v = 1.20
    // 上沿：在保留屋顶区 u <= -2.50 贴合屋坡 roofYAtZ(u)，在掀开区 u > -2.50 平切至 beamY = 3.76
    const rwShape = new THREE.Shape();
    rwShape.moveTo(RM.minZ, PF.y);
    rwShape.lineTo(RM.maxZ, PF.y);
    rwShape.lineTo(RM.maxZ, beamY);
    rwShape.lineTo(ROOF.cutZ, beamY);
    rwShape.lineTo(ROOF.cutZ, roofYAtZ(ROOF.cutZ) - 0.04);
    rwShape.lineTo(ROOF.zRidge, ROOF.yRidge - 0.06);
    rwShape.lineTo(RM.minZ, roofYAtZ(RM.minZ) - 0.04);
    rwShape.closePath();

    // 圆窗洞口（u = -5.40, v = 2.75, r = 0.78）
    const RW = STUDIO.roundWindow;
    const hole = new THREE.Path();
    hole.absarc(RW.z, RW.y, RW.radius, 0, Math.PI * 2, true);
    rwShape.holes.push(hole);

    const rwGeom = new THREE.ExtrudeGeometry(rwShape, {
      depth: wallT,
      bevelEnabled: false,
      curveSegments: 32,
    });
    // 旋转使原 (x=u, y=v, z=0..wallT) 映射到世界 (X = -5.4 - wallT/2 .. -5.4 + wallT/2, Y = v, Z = u)
    // rotateY(-Math.PI/2): (x, y, z) -> (-z, y, x)
    // 所以先 translate(0, 0, -wallT/2)，再 rotateY(-Math.PI/2) 会把 (u, v, z) 变成 (-z, v, u)!
    rwGeom.translate(0, 0, -wallT * 0.5);
    rwGeom.rotateY(-Math.PI * 0.5);
    const rightWallMesh = makeMesh(rwGeom, shared.plaster, {
      position: [RM.maxX, 0, 0],
    });
    g.add(rightWallMesh);

    // 右墙掀开段顶部的浅米色剖面收口条（z ∈ [-2.50, -0.80]）
    g.add(makeMesh(new THREE.BoxGeometry(wallT + 0.02, 0.045, RM.maxZ - ROOF.cutZ), mats.cutSection, {
      position: [RM.maxX, beamY + 0.01, (ROOF.cutZ + RM.maxZ) * 0.5],
      castShadow: false,
    }));

    // 右墙外侧下半部深木腰壁护板（y = 1.20 → 1.92，避开圆窗下沿 1.97）
    g.add(makeMesh(new THREE.BoxGeometry(0.03, 0.72, roomD - 0.16), shared.darkWood, {
      position: [RM.maxX + wallT * 0.5 + 0.01, PF.y + 0.36, leftWallCZ],
    }));

    // 右墙角柱与中柱（避开圆窗 z ∈ [-6.25, -4.55]）
    g.add(makeMesh(new THREE.BoxGeometry(0.16, beamY - PF.y + 0.18, 0.16), shared.darkWood, {
      position: [RM.maxX, PF.y + (beamY - PF.y + 0.18) * 0.5, RM.maxZ],
    }));
    g.add(makeMesh(new THREE.BoxGeometry(0.16, roofYAtZ(-2.5) - PF.y, 0.16), shared.darkWood, {
      position: [RM.maxX, PF.y + (roofYAtZ(-2.5) - PF.y) * 0.5, ROOF.cutZ],
    }));

    // 圆窗深木圆框（Torus）+ 内壁套筒 + 3 根偏心细竹格
    const winGroup = new THREE.Group();
    winGroup.position.set(RW.x, RW.y, RW.z);
    winGroup.rotation.y = Math.PI * 0.5; // 局部 XY 平面对应世界 ZY 平面

    const winFrame = makeMesh(
      new THREE.TorusGeometry(RW.radius, 0.055, 12, 36),
      shared.darkWood,
      { outline: true, outlineScale: 1.02 }
    );
    const winLiner = makeMesh(
      new THREE.CylinderGeometry(RW.radius, RW.radius, wallT + 0.03, 32, 1, true),
      shared.darkWood,
      { rotation: [Math.PI * 0.5, 0, 0] }
    );
    winGroup.add(winFrame, winLiner);

    // 3 根偏心竖向细竹格（精确按弦长截断，绝不穿出圆框）
    const bambooOffsets = [0.16, 0.38, 0.56];
    for (const bx of bambooOffsets) {
      const chordH = 2 * Math.sqrt(Math.max(0.01, RW.radius * RW.radius - bx * bx)) - 0.04;
      winGroup.add(makeMesh(
        new THREE.CylinderGeometry(0.015, 0.015, chordH, 8),
        shared.bambooDry,
        { position: [bx, 0, 0] }
      ));
    }
    // 细横向竹绑条增加和风圆窗韵味
    winGroup.add(makeMesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.58, 8),
      shared.bambooDry,
      { position: [0.36, 0.04, 0.015], rotation: [0, 0, Math.PI * 0.5] }
    ));
    g.add(winGroup);

    // -----------------------------------------------------------------------
    // 2.5 正面格子玻璃拉门（z = -0.80）与细格栏间（Ranma）
    // -----------------------------------------------------------------------
    const SH = STUDIO.shoji; // z:-0.80, closedMinX:-12.6, closedMaxX:-9.6, openMinX:-9.6, openMaxX:-5.6, height:2.10
    const shojiTopY = floorY + SH.height; // 3.36

    // 上方门楣（鸭居）
    g.add(makeMesh(new THREE.BoxGeometry(roomW, 0.09, 0.16), shared.darkWood, {
      position: [backWallCX, shojiTopY + 0.045, SH.z],
    }));

    // 下方双滑轨门槛（敷居）
    g.add(makeMesh(new THREE.BoxGeometry(roomW - 0.16, 0.04, 0.14), shared.warmWood, {
      position: [backWallCX, floorY + 0.01, SH.z],
    }));

    // 建造单扇格子玻璃拉门（含腰板、细格棂、半透玻璃、斜向高光与花摊倒影色块）
    function buildShojiDoor(width, height, seedIdx) {
      const door = new THREE.Group();
      const ft = 0.048; // 门框厚
      const fw = 0.055; // 门框宽
      const waistH = 0.44;

      // 外框四边 + 腰板横档 + 细木格棂（共 10 个 darkWood 构件合批为 1 个 Mesh）
      const doorDarkGeoms = [
        bakeGeom(new THREE.BoxGeometry(fw, height, ft), {
          position: [-width * 0.5 + fw * 0.5, height * 0.5, 0],
        }),
        bakeGeom(new THREE.BoxGeometry(fw, height, ft), {
          position: [width * 0.5 - fw * 0.5, height * 0.5, 0],
        }),
        bakeGeom(new THREE.BoxGeometry(width, fw, ft), {
          position: [0, height - fw * 0.5, 0],
        }),
        bakeGeom(new THREE.BoxGeometry(width, fw, ft), {
          position: [0, fw * 0.5, 0],
        }),
        bakeGeom(new THREE.BoxGeometry(width - fw * 1.4, 0.042, ft), {
          position: [0, fw + waistH + 0.02, 0],
        }),
      ];

      // 下部实木腰板
      door.add(makeMesh(new THREE.BoxGeometry(width - fw * 1.6, waistH, 0.028), shared.warmWood, {
        position: [0, fw + waistH * 0.5, 0],
      }));

      // 上部玻璃区
      const glassBottom = fw + waistH + 0.04;
      const glassTop = height - fw;
      const glassH = glassTop - glassBottom;
      const glassW = width - fw * 2;
      const glassCY = (glassBottom + glassTop) * 0.5;

      // 半透玻璃面板
      door.add(makeMesh(new THREE.PlaneGeometry(glassW, glassH), mats.glassShoji, {
        position: [0, glassCY, 0],
        castShadow: false,
        receiveShadow: false,
      }));

      // 细木格棂（3 列 × 4 行）
      const cols = 3;
      const rows = 4;
      for (let c = 1; c < cols; c++) {
        const mx = -glassW * 0.5 + (c / cols) * glassW;
        doorDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.018, glassH, 0.024), {
          position: [mx, glassCY, 0],
        }));
      }
      for (let r = 1; r < rows; r++) {
        const my = glassBottom + (r / rows) * glassH;
        doorDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(glassW, 0.018, 0.024), {
          position: [0, my, 0],
        }));
      }
      door.add(makeMesh(mergeGeometriesSafe(doorDarkGeoms), shared.darkWood));
      doorDarkGeoms.forEach((bg) => bg.dispose());

      // 动画风斜向玻璃高光条（承接日照与质感）
      const streak1 = makeMesh(new THREE.PlaneGeometry(0.16, glassH * 0.86), mats.glassHighlight, {
        position: [-0.24 + seedIdx * 0.14, glassCY + 0.05, 0.016],
        rotation: [0, 0, -0.32],
        castShadow: false,
        receiveShadow: false,
      });
      const streak2 = makeMesh(new THREE.PlaneGeometry(0.06, glassH * 0.72), mats.glassHighlight, {
        position: [0.18 + seedIdx * 0.08, glassCY - 0.06, 0.016],
        rotation: [0, 0, -0.32],
        castShadow: false,
        receiveShadow: false,
      });
      door.add(streak1, streak2);

      return door;
    }

    // 左侧关闭段 X ∈ [-12.6, -9.6]（宽 3.0m）：两扇错轨闭合拉门
    const doorW = 1.52;
    const door1 = buildShojiDoor(doorW, SH.height, 0);
    door1.position.set(SH.closedMinX + doorW * 0.5, floorY, SH.z + 0.025);
    g.add(door1);

    const door2 = buildShojiDoor(doorW, SH.height, 1);
    door2.position.set(SH.closedMaxX - doorW * 0.5, floorY, SH.z - 0.025);
    g.add(door2);
    // 中右段 X ∈ [-9.6, -5.6] 完全敞开，确保鸟居→水池→观星球对望视线零遮挡！

    // 拉门上方细格栏间（Ranma，y = 3.40 → 3.74）
    const ranmaH = beamY - (shojiTopY + 0.09); // ~0.31
    const ranmaCY = shojiTopY + 0.09 + ranmaH * 0.5;
    // 半透和纸背衬（午后淡暖，黄昏/观星夜透出室内暖琥珀光）
    g.add(makeMesh(new THREE.PlaneGeometry(roomW - 0.24, ranmaH - 0.03), mats.ranmaWashi, {
      position: [backWallCX, ranmaCY, SH.z - 0.01],
      castShadow: false,
      receiveShadow: false,
    }));
    // 45 根筬栏间竖格栅 + 栏间中横细木条静态合批为 1 个 Mesh
    const ranmaGeoms = [];
    const slatCount = 44;
    const slatProto = new THREE.BoxGeometry(0.018, ranmaH, 0.032);
    for (let i = 0; i <= slatCount; i++) {
      const sx = RM.minX + 0.16 + (i / slatCount) * (roomW - 0.32);
      ranmaGeoms.push(bakeFromShared(slatProto, {
        position: [sx, ranmaCY, SH.z + 0.01],
      }));
    }
    slatProto.dispose();
    ranmaGeoms.push(bakeGeom(new THREE.BoxGeometry(roomW - 0.2, 0.022, 0.036), {
      position: [backWallCX, ranmaCY, SH.z + 0.015],
    }));
    g.add(makeMesh(mergeGeometriesSafe(ranmaGeoms), shared.darkWood));
    ranmaGeoms.forEach((bg) => bg.dispose());

    group.add(g);
  }

  // =========================================================================
  // 3. 前半掀开瓦屋顶、外露梁架、圆形天窗与暖金斜光束
  // =========================================================================
  function buildRoofTrussAndSkylight() {
    const g = new THREE.Group();
    g.name = 'RoofTrussAndSkylight';

    const roofW = ROOF.xMax - ROOF.xMin; // 9.10
    const roofCX = (ROOF.xMin + ROOF.xMax) * 0.5; // -8.57
    const beamY = RM.beamY; // 3.76

    // -----------------------------------------------------------------------
    // 3.1 全屋深色主梁、横梁、束柱、桁条与前后坡静态椽木合批（shared.darkWood）
    // -----------------------------------------------------------------------
    const roofDarkGeoms = [];

    // 室内 4 道横向大梁（沿 Z，架在 beamY）
    const crossBeamXs = [-12.8, -10.35, -7.85, -5.4];
    for (const bx of crossBeamXs) {
      roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.16, 0.18, RM.maxZ - RM.minZ + 0.2), {
        position: [bx, beamY, (RM.minZ + RM.maxZ) * 0.5],
      }));
      // 屋脊下方立束柱（小屋束）承托栋木
      const kingPostH = ROOF.yRidge - beamY - 0.16;
      roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.13, kingPostH, 0.13), {
        position: [bx, beamY + 0.09 + kingPostH * 0.5, ROOF.zRidge],
      }));
      // 前坡中柱（避开天窗区间 x ∈ [-10.6, -8.6]）
      if (bx < -10.6 || bx > -8.6) {
        const midPostZ = -2.45;
        const mpH = roofYAtZ(midPostZ) - beamY - 0.16;
        roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.11, mpH, 0.11), {
          position: [bx, beamY + 0.09 + mpH * 0.5, midPostZ],
        }));
      }
    }

    // 纵向主梁（沿 X，贯通全屋顶宽）
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(roofW, 0.16, 0.16), {
      position: [roofCX, beamY, RM.maxZ],
    }));
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(roofW, 0.18, 0.16), {
      position: [roofCX, ROOF.yRidge - 0.14, ROOF.zRidge],
    }));
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(roofW, 0.14, 0.14), {
      position: [roofCX, ROOF.yFrontEave - 0.06, ROOF.zFrontEave - 0.08],
    }));
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(roofW, 0.12, 0.12), {
      position: [roofCX, roofYAtZ(-1.10) - 0.14, -1.10],
    }));
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(roofW, 0.12, 0.12), {
      position: [roofCX, roofYAtZ(-2.50) - 0.14, -2.50],
    }));
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(roofW, 0.14, 0.14), {
      position: [roofCX, ROOF.yBackEave - 0.10, ROOF.zBackEave + 0.12],
    }));
    // 右檐廊角柱与右侧檐廊沿 Z 纵向檐桁
    const engawaPillarH = ROOF.yFrontEave - PF.y;
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.14, engawaPillarH, 0.14), {
      position: [-4.42, PF.y + engawaPillarH * 0.5, 0.46],
    }));
    roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.14, 0.14, ROOF.zFrontEave - ROOF.zBackEave - 0.4), {
      position: [-4.42, ROOF.yFrontEave - 0.06, (ROOF.zFrontEave + ROOF.zBackEave) * 0.5],
    }));

    // 细椽子（垂木）：前后坡静态椽木合批进 roofDarkGeoms
    const rafterCount = 17;
    const backLen = Math.hypot(ROOF.zRidge - ROOF.zBackEave, ROOF.yRidge - ROOF.yBackEave);
    const backRafterProto = new THREE.BoxGeometry(0.065, 0.08, backLen);
    const fullFrontIndices = new Set([0, 5, 10, 14, 17]);

    function addFrontRafterSegment(rx, zStart, zEnd) {
      if (zEnd - zStart <= 0.15) return;
      const yStart = roofYAtZ(zStart);
      const yEnd = roofYAtZ(zEnd);
      const segLen = Math.hypot(zEnd - zStart, yStart - yEnd);
      roofDarkGeoms.push(bakeGeom(new THREE.BoxGeometry(0.065, 0.08, segLen), {
        position: [rx, (yStart + yEnd) * 0.5 - 0.10, (zStart + zEnd) * 0.5],
        rotation: [frontAngle, 0, 0],
      }));
    }

    for (let i = 0; i <= rafterCount; i++) {
      const rx = ROOF.xMin + 0.12 + (i / rafterCount) * (roofW - 0.24);
      const dxSky = Math.abs(rx - SKY.x);

      // 后坡椽子（完整）
      const bMidZ = (ROOF.zRidge + ROOF.zBackEave) * 0.5;
      const bMidY = (ROOF.yRidge + ROOF.yBackEave) * 0.5 - 0.10;
      roofDarkGeoms.push(bakeFromShared(backRafterProto, {
        position: [rx, bMidY, bMidZ],
        rotation: [-backAngle, 0, 0],
      }));

      // 前坡椽子终点：5 根结构椽条贯通至前檐，其余止于剖切线 ROOF.cutZ (-2.50) 以保证俯视通透
      const zLimit = fullFrontIndices.has(i) ? ROOF.zFrontEave : ROOF.cutZ;
      if (dxSky < SKY.radius + 0.08) {
        const halfChordZ = Math.sqrt(Math.max(0.01, (SKY.radius + 0.08) ** 2 - dxSky * dxSky));
        const zCutBack = SKY.z - halfChordZ;
        const zCutFront = SKY.z + halfChordZ;
        addFrontRafterSegment(rx, ROOF.zRidge, Math.min(zCutBack, zLimit));
        addFrontRafterSegment(rx, zCutFront, zLimit);
      } else {
        addFrontRafterSegment(rx, ROOF.zRidge, zLimit);
      }
    }
    backRafterProto.dispose();

    g.add(makeMesh(mergeGeometriesSafe(roofDarkGeoms), shared.darkWood));
    roofDarkGeoms.forEach((bg) => bg.dispose());

    // -----------------------------------------------------------------------
    // 3.2 保留瓦屋顶面（后坡完整 + 前坡 z <= -2.50，精确挖出圆形天窗）
    // -----------------------------------------------------------------------
    // 后坡屋面板（上面瓦面 + 下表面 studioCeiling 承接星座投影与水波光）
    const backSlopeGroup = new THREE.Group();
    backSlopeGroup.position.set(roofCX, ROOF.yRidge, ROOF.zRidge);
    backSlopeGroup.rotation.x = -backAngle;
    // 沿局部 -Z 方向延伸 backLen
    backSlopeGroup.add(makeMesh(new THREE.BoxGeometry(roofW, 0.07, backLen), shared.roofTile, {
      position: [0, 0.02, -backLen * 0.5],
    }));
    backSlopeGroup.add(makeMesh(new THREE.PlaneGeometry(roofW - 0.2, backLen - 0.2), shared.studioCeiling, {
      position: [0, -0.02, -backLen * 0.5],
      rotation: [Math.PI * 0.5, 0, 0],
      castShadow: false,
    }));
    g.add(backSlopeGroup);

    // 前坡保留段（从屋脊 z = -4.45 到剖切线 z = -2.50）
    const frontKeptDZ = ROOF.cutZ - ROOF.zRidge; // 1.95
    const frontKeptLen = frontKeptDZ / Math.cos(frontAngle); // ~2.064
    // 天窗圆心在坡面局部坐标系 (lx = worldX - roofCX, ls = 沿坡距离)
    const skyLocalX = SKY.x - roofCX;
    const skyLocalS = (SKY.z - ROOF.zRidge) / Math.cos(frontAngle);

    const frontRoofShape = new THREE.Shape();
    frontRoofShape.moveTo(-roofW * 0.5, 0);
    frontRoofShape.lineTo(roofW * 0.5, 0);
    frontRoofShape.lineTo(roofW * 0.5, frontKeptLen);
    frontRoofShape.lineTo(-roofW * 0.5, frontKeptLen);
    frontRoofShape.closePath();

    const skyHole = new THREE.Path();
    skyHole.absarc(skyLocalX, skyLocalS, SKY.radius, 0, Math.PI * 2, true);
    frontRoofShape.holes.push(skyHole);

    const frontRoofGroup = new THREE.Group();
    frontRoofGroup.position.set(roofCX, ROOF.yRidge, ROOF.zRidge);
    frontRoofGroup.rotation.x = frontAngle;

    // 挤出屋面（局部 Shape 的 XY 旋转到 XZ 平面：rotateX(PI/2) 使 +Y -> +Z, +Z -> -Y）
    const frontRoofGeom = new THREE.ExtrudeGeometry(frontRoofShape, {
      depth: 0.075,
      bevelEnabled: false,
      curveSegments: 32,
    });
    frontRoofGeom.rotateX(Math.PI * 0.5);
    frontRoofGroup.add(makeMesh(frontRoofGeom, shared.roofTile, {
      position: [0, 0.055, 0],
    }));

    // 保留段底面天花板（使用 studioCeiling 材质承接星座投影与水波光，同样带圆孔）
    const ceilingGeom = new THREE.ShapeGeometry(frontRoofShape, 32);
    ceilingGeom.rotateX(Math.PI * 0.5);
    frontRoofGroup.add(makeMesh(ceilingGeom, shared.studioCeiling, {
      position: [0, -0.025, 0],
      castShadow: false,
    }));

    // 屋顶前坡剖切线 z = -2.50 处的浅米色收口条
    frontRoofGroup.add(makeMesh(new THREE.BoxGeometry(roofW + 0.02, 0.09, 0.04), mats.cutSection, {
      position: [0, 0.02, frontKeptLen + 0.01],
      castShadow: false,
    }));

    g.add(frontRoofGroup);

    // -----------------------------------------------------------------------
    // 3.3 InstancedMesh 半圆筒瓦垄、屋脊、鬼瓦与圆形瓦当
    // -----------------------------------------------------------------------
    const tileStepX = 0.28;
    const tileCols = Math.floor((roofW - 0.16) / tileStepX);
    const tilePitch = 0.34;
    const frontRows = Math.floor(frontKeptLen / tilePitch);
    const backRows = Math.floor(backLen / tilePitch);

    const tileGeom = new THREE.CylinderGeometry(0.088, 0.096, tilePitch + 0.04, 8, 1, false, -Math.PI * 0.5, Math.PI);
    tileGeom.rotateX(Math.PI * 0.5);

    const tileMatrices = [];
    const dummy = new THREE.Object3D();

    // 前坡瓦片（自动避开天窗圆孔）
    for (let c = 0; c <= tileCols; c++) {
      const tx = ROOF.xMin + 0.14 + c * tileStepX;
      for (let r = 0; r < frontRows; r++) {
        const s = (r + 0.5) * tilePitch;
        const wz = ROOF.zRidge + s * Math.cos(frontAngle);
        const wy = ROOF.yRidge - s * Math.sin(frontAngle) + 0.08;
        const distSky = Math.hypot(tx - SKY.x, wz - SKY.z);
        if (distSky < SKY.radius + 0.14) continue;
        dummy.position.set(tx, wy, wz);
        dummy.rotation.set(frontAngle, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tileMatrices.push(dummy.matrix.clone());
      }
    }

    // 后坡瓦片（完整铺满）
    for (let c = 0; c <= tileCols; c++) {
      const tx = ROOF.xMin + 0.14 + c * tileStepX;
      for (let r = 0; r < backRows; r++) {
        const s = (r + 0.5) * tilePitch;
        const wz = ROOF.zRidge - s * Math.cos(backAngle);
        const wy = ROOF.yRidge - s * Math.sin(backAngle) + 0.08;
        dummy.position.set(tx, wy, wz);
        dummy.rotation.set(-backAngle, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tileMatrices.push(dummy.matrix.clone());
      }
    }

    const tileInst = new THREE.InstancedMesh(tileGeom, shared.roofTile, tileMatrices.length);
    for (let i = 0; i < tileMatrices.length; i++) {
      tileInst.setMatrixAt(i, tileMatrices[i]);
    }
    tileInst.instanceMatrix.needsUpdate = true;
    tileInst.castShadow = true;
    tileInst.receiveShadow = true;
    g.add(tileInst);

    // 圆形瓦当（轩丸瓦，沿后檐口与剖切檐口整齐排列）
    const capGeom = new THREE.CylinderGeometry(0.085, 0.085, 0.045, 12);
    capGeom.rotateX(Math.PI * 0.5);
    const capCount = (tileCols + 1) * 2;
    const capInst = new THREE.InstancedMesh(capGeom, mats.roofTileTrim, capCount);
    let capIdx = 0;
    for (let c = 0; c <= tileCols; c++) {
      const tx = ROOF.xMin + 0.14 + c * tileStepX;
      // 后檐口瓦当
      dummy.position.set(tx, ROOF.yBackEave + 0.09, ROOF.zBackEave - 0.02);
      dummy.rotation.set(-backAngle, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capInst.setMatrixAt(capIdx++, dummy.matrix);
      // 前坡剖切处瓦当（避开天窗）
      const distSky = Math.hypot(tx - SKY.x, ROOF.cutZ - SKY.z);
      if (distSky > SKY.radius + 0.1) {
        dummy.position.set(tx, roofYAtZ(ROOF.cutZ) + 0.09, ROOF.cutZ + 0.01);
        dummy.rotation.set(frontAngle, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        capInst.setMatrixAt(capIdx++, dummy.matrix);
      } else {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        capInst.setMatrixAt(capIdx++, dummy.matrix);
      }
    }
    capInst.instanceMatrix.needsUpdate = true;
    g.add(capInst);

    // 屋脊（多层叠瓦栋）与两端雕塑鬼瓦
    g.add(makeMesh(new THREE.BoxGeometry(roofW + 0.12, 0.16, 0.30), mats.roofRidge, {
      position: [roofCX, ROOF.yRidge + 0.11, ROOF.zRidge],
    }));
    g.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.11, roofW + 0.18, 12), mats.roofTileTrim, {
      position: [roofCX, ROOF.yRidge + 0.22, ROOF.zRidge],
      rotation: [0, 0, Math.PI * 0.5],
    }));

    function buildOnigawara(xPos) {
      const og = new THREE.Group();
      og.position.set(xPos, ROOF.yRidge + 0.20, ROOF.zRidge);
      og.add(makeMesh(new THREE.BoxGeometry(0.14, 0.42, 0.44), mats.roofRidge, {
        outline: true,
        outlineScale: 1.03,
      }));
      og.add(makeMesh(new THREE.CylinderGeometry(0.18, 0.22, 0.16, 10), mats.roofTileTrim, {
        position: [0, 0.22, 0],
        rotation: [0, 0, Math.PI * 0.5],
      }));
      // 两侧微翘装饰角
      for (const sz of [-0.18, 0.18]) {
        og.add(makeMesh(new THREE.ConeGeometry(0.06, 0.16, 6), mats.roofTileTrim, {
          position: [0, 0.24, sz],
          rotation: [sz > 0 ? 0.5 : -0.5, 0, 0],
        }));
      }
      return og;
    }
    g.add(buildOnigawara(ROOF.xMin - 0.04));
    g.add(buildOnigawara(ROOF.xMax + 0.04));

    // -----------------------------------------------------------------------
    // 3.4 瓦沟散落 45 片红枫 / 银杏落叶（严格 45 片，避开天窗）
    // -----------------------------------------------------------------------
    const mapleLeafCount = 26;
    const ginkgoLeafCount = 19; // 26 + 19 = 45 片
    const mapleInst = new THREE.InstancedMesh(createMapleLeafGeometry(0.18), mats.roofMapleLeaf, mapleLeafCount);
    const ginkgoInst = new THREE.InstancedMesh(createGinkgoLeafGeometry(0.17), mats.roofGinkgoLeaf, ginkgoLeafCount);

    function placeRoofLeaves(inst, count, colorChoices) {
      const col = new THREE.Color();
      let placed = 0;
      let attempts = 0;
      while (placed < count && attempts < 400) {
        attempts++;
        const lx = ROOF.xMin + 0.25 + rand() * (roofW - 0.5);
        const onFront = rand() > 0.45;
        const lz = onFront
          ? ROOF.zRidge + 0.18 + rand() * (ROOF.cutZ - ROOF.zRidge - 0.30)
          : ROOF.zBackEave + 0.22 + rand() * (ROOF.zRidge - ROOF.zBackEave - 0.40);
        if (Math.hypot(lx - SKY.x, lz - SKY.z) < SKY.radius + 0.18) continue;

        const ly = roofYAtZ(lz) + 0.155;
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(onFront ? frontAngle : -backAngle, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
        const sc = 0.85 + rand() * 0.45;
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        col.setHex(colorChoices[placed % colorChoices.length]);
        inst.setColorAt(placed, col);
        placed++;
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = true;
      g.add(inst);
    }

    placeRoofLeaves(mapleInst, mapleLeafCount, [PALETTE.mapleDeep, PALETTE.mapleOrange, PALETTE.mapleBright]);
    placeRoofLeaves(ginkgoInst, ginkgoLeafCount, [PALETTE.ginkgoGold, PALETTE.ginkgoBright]);

    // -----------------------------------------------------------------------
    // 3.5 圆形天窗（深木圆框 + 透明玻璃）与下垂暖金斜光束直照观星球
    // -----------------------------------------------------------------------
    const skyYOnRoof = roofYAtZ(SKY.z) + 0.05;
    const skyGroup = new THREE.Group();
    skyGroup.position.set(SKY.x, skyYOnRoof, SKY.z);
    skyGroup.rotation.x = frontAngle;

    // 深木圆框与立边套圈
    const skyFrame = makeMesh(new THREE.TorusGeometry(SKY.radius + 0.02, 0.075, 14, 36), shared.darkWood, {
      rotation: [Math.PI * 0.5, 0, 0],
      outline: true,
      outlineScale: 1.02,
    });
    const skySleeve = makeMesh(
      new THREE.CylinderGeometry(SKY.radius + 0.01, SKY.radius + 0.01, 0.18, 32, 1, true),
      shared.darkWood
    );
    const skyGlass = makeMesh(new THREE.CircleGeometry(SKY.radius - 0.01, 32), mats.glassSkylight, {
      rotation: [-Math.PI * 0.5, 0, 0],
      position: [0, 0.02, 0],
      castShadow: false,
      receiveShadow: false,
    });
    const skyGlint = makeMesh(new THREE.PlaneGeometry(0.22, SKY.radius * 1.5), mats.glassHighlight, {
      rotation: [-Math.PI * 0.5, 0, 0.55],
      position: [-0.18, 0.035, 0.05],
      castShadow: false,
      receiveShadow: false,
    });
    skyGroup.add(skyFrame, skySleeve, skyGlass, skyGlint);
    g.add(skyGroup);

    // 天窗下垂暖金斜光束（由天窗 (-9.60, 5.42, -3.40) 直照观星球 (-9.60, 2.55, -3.40)）
    const beamStart = new THREE.Vector3(SKY.x, skyYOnRoof - 0.06, SKY.z);
    const beamEnd = new THREE.Vector3(STUDIO.orrery.x + 0.14, STUDIO.orrery.baseY + 0.35, STUDIO.orrery.z + 0.16);
    const beamVec = new THREE.Vector3().subVectors(beamEnd, beamStart);
    const beamLen = beamVec.length();
    const beamMid = new THREE.Vector3().addVectors(beamStart, beamEnd).multiplyScalar(0.5);

    skylightBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffdf94,
      transparent: true,
      opacity: 0.088,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    skylightInnerBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfff0be,
      transparent: true,
      opacity: 0.058,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const outerCone = new THREE.Mesh(
      new THREE.CylinderGeometry(SKY.radius * 0.84, SKY.radius * 1.24, beamLen, 28, 1, true),
      skylightBeamMat
    );
    const innerCone = new THREE.Mesh(
      new THREE.CylinderGeometry(SKY.radius * 0.50, SKY.radius * 0.78, beamLen * 0.96, 20, 1, true),
      skylightInnerBeamMat
    );
    const beamGroup = new THREE.Group();
    beamGroup.position.copy(beamMid);
    beamGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamVec.clone().normalize());
    beamGroup.add(outerCone, innerCone);
    staticExclude.add(beamGroup);
    g.add(beamGroup);

    group.add(g);
  }

  // =========================================================================
  // 4. 檐口挂件与 L 形转角檐廊陈设
  // =========================================================================
  function buildEaveHangingsAndEngawaProps() {
    const g = new THREE.Group();
    g.name = 'EaveHangingsAndEngawaProps';

    // -----------------------------------------------------------------------
    // 4.1 右前檐角雨链（10 节铜杯）与下方盛水浮叶凿空石钵
    // -----------------------------------------------------------------------
    const rcX = STUDIO.rainChain.x; // -4.15
    const rcZ = STUDIO.rainChain.z; // +0.82
    const rcTopY = ROOF.yFrontEave - 0.08; // 3.87

    const chainPivot = new THREE.Group();
    chainPivot.position.set(rcX, rcTopY, rcZ);

    const cupPts = [
      new THREE.Vector2(0.018, 0.0),
      new THREE.Vector2(0.036, 0.03),
      new THREE.Vector2(0.068, 0.11),
      new THREE.Vector2(0.082, 0.15),
      new THREE.Vector2(0.072, 0.15),
      new THREE.Vector2(0.025, 0.02),
    ];
    const cupGeom = new THREE.LatheGeometry(cupPts, 14);
    const ringGeom = new THREE.TorusGeometry(0.024, 0.005, 6, 12);

    const cupCount = 12;
    const cupStepY = 0.296; // 末节铜杯落至 3.87 - 0.18 - 11*0.296 = 0.434，贴近石钵水面(0.39)
    for (let i = 0; i < cupCount; i++) {
      const cy = -0.18 - i * cupStepY;
      chainPivot.add(makeMesh(cupGeom, mats.copper, {
        position: [0, cy, 0],
        outline: true,
        outlineScale: 1.03,
      }));
      chainPivot.add(makeMesh(ringGeom, mats.copper, {
        position: [0, cy + 0.155, 0],
        rotation: [0, (i % 2) * Math.PI * 0.5, 0],
      }));
    }
    // 顶部挂环
    chainPivot.add(makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6), mats.copper, {
      position: [0, -0.05, 0],
    }));
    batchStaticSubtree(chainPivot, {
      outlineBatchName: 'RainChainOutlineBatch',
      batchPrefix: 'RainChainBatch',
    });
    staticExclude.add(chainPivot);
    g.add(chainPivot);
    swayItems.push({ obj: chainPivot, x: rcX, z: rcZ, amp: 0.055, freq: 1.35, phase: 0.4 });

    // 下方凿空石钵（盛满清水与浮叶）
    const basinGroup = new THREE.Group();
    basinGroup.position.set(rcX, 0.0, rcZ);
    const basinPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.42, 0.16),
      new THREE.Vector2(0.44, 0.36),
      new THREE.Vector2(0.40, 0.44),
      new THREE.Vector2(0.31, 0.44),
      new THREE.Vector2(0.29, 0.24),
      new THREE.Vector2(0.0, 0.22),
    ];
    basinGroup.add(makeMesh(new THREE.LatheGeometry(basinPts, 14), shared.stoneDark, {
      outline: true,
      outlineScale: 1.025,
    }));
    // 清水水面
    basinGroup.add(makeMesh(new THREE.CircleGeometry(0.31, 20), mats.waterBasin, {
      position: [0, 0.39, 0],
      rotation: [-Math.PI * 0.5, 0, 0],
      castShadow: false,
    }));
    // 水面 3 片浮叶
    const basinLeafMaple = createMapleLeafGeometry(0.11);
    const basinLeafGinkgo = createGinkgoLeafGeometry(0.10);
    basinGroup.add(makeMesh(basinLeafMaple, mats.mapleLeafRed, {
      position: [-0.08, 0.396, 0.06],
      rotation: [0, 0.7, 0],
      castShadow: false,
    }));
    basinGroup.add(makeMesh(basinLeafGinkgo, mats.ginkgoLeaf, {
      position: [0.10, 0.396, -0.05],
      rotation: [0, 2.1, 0],
      castShadow: false,
    }));
    basinGroup.add(makeMesh(basinLeafMaple, mats.mapleLeafOrange, {
      position: [0.02, 0.396, 0.13],
      rotation: [0, 3.8, 0],
      castShadow: false,
    }));
    // 石钵底座青苔团
    for (let m = 0; m < 4; m++) {
      const a = (m / 4) * Math.PI * 2 + 0.4;
      basinGroup.add(makeMesh(new THREE.SphereGeometry(0.10, 8, 6), shared.moss, {
        position: [Math.cos(a) * 0.36, 0.05, Math.sin(a) * 0.36],
        scale: [1.2, 0.55, 1.0],
      }));
    }
    g.add(basinGroup);

    // -----------------------------------------------------------------------
    // 4.2 正面檐下 4 串晾晒橙红柿子串 + 1 只玻璃和纸风铃
    // -----------------------------------------------------------------------
    const persimmonXs = [-11.85, -10.85, -6.25, -5.35];
    const persimmonZ = ROOF.zFrontEave - 0.14; // 0.74
    const eaveHangY = ROOF.yFrontEave - 0.10;  // 3.85
    const persiBodyGeom = new THREE.SphereGeometry(0.065, 12, 10);
    persiBodyGeom.scale(1.0, 0.78, 1.0);
    const calyxGeom = new THREE.CylinderGeometry(0.026, 0.012, 0.014, 4);

    for (let s = 0; s < persimmonXs.length; s++) {
      const px = persimmonXs[s];
      const count = 4 + (s % 2);
      const strLen = count * 0.16 + 0.18;
      const pivot = new THREE.Group();
      pivot.position.set(px, eaveHangY, persimmonZ);

      // 细麻绳
      pivot.add(makeMesh(new THREE.CylinderGeometry(0.004, 0.004, strLen, 6), mats.rope, {
        position: [0, -strLen * 0.5, 0],
      }));
      for (let k = 0; k < count; k++) {
        const ky = -0.20 - k * 0.155;
        const sideOff = (k % 2 === 0 ? 1 : -1) * 0.026;
        pivot.add(makeMesh(persiBodyGeom, mats.persimmon, {
          position: [sideOff, ky, 0],
        }));
        pivot.add(makeMesh(calyxGeom, mats.persimmonCalyx, {
          position: [sideOff, ky + 0.052, 0],
          rotation: [0, Math.PI * 0.25, 0],
        }));
      }
      batchStaticSubtree(pivot, { batchPrefix: 'PersimmonBatch' });
      staticExclude.add(pivot);
      g.add(pivot);
      swayItems.push({ obj: pivot, x: px, z: persimmonZ, amp: 0.13, freq: 2.0 + s * 0.23, phase: s * 1.4 });
    }

    // 1 只玻璃 + 和纸短册风铃（正面檐下偏右 -7.05）
    const bellX = -7.05;
    const bellZ = persimmonZ;
    const bellPivot = new THREE.Group();
    bellPivot.position.set(bellX, eaveHangY, bellZ);

    // 吊绳
    bellPivot.add(makeMesh(new THREE.CylinderGeometry(0.003, 0.003, 0.22, 6), mats.redCord, {
      position: [0, -0.11, 0],
    }));
    // 玻璃圆钟罩（上半球+下收口）
    const bellDome = makeMesh(
      new THREE.SphereGeometry(0.078, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.72),
      mats.windBellGlass,
      { position: [0, -0.27, 0] }
    );
    bellPivot.add(bellDome);

    // 内部舌头与下垂和纸短册（独立子摆动节点，随风更灵动）
    const tanzakuPivot = new THREE.Group();
    tanzakuPivot.position.set(0, -0.26, 0);
    tanzakuPivot.add(makeMesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.26, 5), mats.redCord, {
      position: [0, -0.13, 0],
    }));
    tanzakuPivot.add(makeMesh(new THREE.SphereGeometry(0.015, 8, 6), mats.persimmon, {
      position: [0, -0.08, 0],
    }));
    // 和纸短册
    tanzakuPivot.add(makeMesh(new THREE.PlaneGeometry(0.068, 0.24), mats.tanzakuPaper, {
      position: [0, -0.34, 0],
    }));
    // 短册底部红枫色块点缀
    tanzakuPivot.add(makeMesh(new THREE.PlaneGeometry(0.068, 0.045), mats.mapleLeafRed, {
      position: [0, -0.43, 0.002],
    }));
    bellPivot.add(tanzakuPivot);
    bellPivot.traverse((obj) => {
      if (obj.isMesh) obj.castShadow = false;
    });
    bellPivotRef = bellPivot;
    tanzakuPivotRef = tanzakuPivot;
    staticExclude.add(bellPivot);
    g.add(bellPivot);

    swayItems.push({ obj: bellPivot, x: bellX, z: bellZ, amp: 0.14, freq: 2.6, phase: 0.9 });
    swayItems.push({ obj: tanzakuPivot, x: bellX, z: bellZ, amp: 0.34, freq: 3.4, phase: 1.7 });

    // -----------------------------------------------------------------------
    // 4.3 正面木台阶 (-8.0, 0→1.20, 0.6→1.6) 与踏脚石 (-8.0, 0.08, 1.95) + 拖鞋
    // -----------------------------------------------------------------------
    const ST = STUDIO.engawaSteps; // x:-8.0, zStart:0.6, zEnd:1.6, width:1.6
    const stepCount = 4;
    const stepD = (ST.zEnd - ST.zStart) / stepCount; // 0.25
    const stepH = PF.y / (stepCount + 0.5);          // ~0.266

    for (let i = 0; i < stepCount; i++) {
      const sy = PF.y - (i + 1) * stepH;
      const sz = ST.zStart + (i + 0.5) * stepD;
      // 踏板
      g.add(makeMesh(new THREE.BoxGeometry(ST.width, 0.065, stepD + 0.04), shared.engawaWood, {
        position: [ST.x, sy, sz],
      }));
      // 踢板（半透留缝）
      g.add(makeMesh(new THREE.BoxGeometry(ST.width - 0.12, stepH * 0.72, 0.035), shared.darkWood, {
        position: [ST.x, sy - stepH * 0.36, sz - stepD * 0.36],
      }));
    }
    // 两侧斜木帮（侧桁板）
    const stringerLen = Math.hypot(ST.zEnd - ST.zStart, PF.y - 0.12);
    const stringerAngle = Math.atan2(PF.y - 0.12, ST.zEnd - ST.zStart);
    for (const sx of [-1, 1]) {
      g.add(makeMesh(new THREE.BoxGeometry(0.08, 0.18, stringerLen), shared.darkWood, {
        position: [ST.x + sx * (ST.width * 0.5 - 0.02), PF.y * 0.45, (ST.zStart + ST.zEnd) * 0.5],
        rotation: [stringerAngle, 0, 0],
      }));
    }

    // 踏脚石（沓脱石）
    const stonePos = ST.steppingStone;
    const steppingStone = makeMesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.16, 10),
      shared.stone,
      {
        position: [stonePos.x, 0.08, stonePos.z],
        scale: [1.22, 1.0, 0.66],
        outline: true,
        outlineScale: 1.02,
      }
    );
    g.add(steppingStone);

    // 踏脚石上一双微微错开的拖鞋（主人刚离开的痕迹）
    function buildSlipper() {
      const sl = new THREE.Group();
      const sole = makeMesh(new THREE.BoxGeometry(0.11, 0.024, 0.25), mats.slipperBase, {
        position: [0, 0.012, 0],
      });
      const strap = makeMesh(
        new THREE.CylinderGeometry(0.056, 0.056, 0.085, 10, 1, false, 0, Math.PI),
        mats.slipperStrap,
        {
          position: [0, 0.02, 0.025],
          rotation: [Math.PI * 0.5, 0, Math.PI * 0.5],
          scale: [0.85, 1.0, 1.0],
        }
      );
      sl.add(sole, strap);
      return sl;
    }
    const slipL = buildSlipper();
    slipL.position.set(stonePos.x - 0.14, 0.16, stonePos.z - 0.02);
    slipL.rotation.y = 0.08;
    const slipR = buildSlipper();
    slipR.position.set(stonePos.x + 0.12, 0.16, stonePos.z + 0.06);
    slipR.rotation.y = -0.18;
    g.add(slipL, slipR);

    // -----------------------------------------------------------------------
    // 4.4 右转角檐廊三脚架黄铜望远镜 (-4.85, 1.20, +0.12)
    // -----------------------------------------------------------------------
    const TP = STUDIO.telescope;
    const teleGroup = new THREE.Group();
    teleGroup.position.set(TP.x, TP.y, TP.z);

    const mountY = 1.06;
    // 3 根稳固木质三脚架腿（精准落在 y = 0 檐廊板上）
    const legSpread = 0.34;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      const foot = new THREE.Vector3(Math.cos(a) * legSpread, 0, Math.sin(a) * legSpread);
      const top = new THREE.Vector3(Math.cos(a) * 0.04, mountY, Math.sin(a) * 0.04);
      const legGeom = createTaperedTube([foot, top], 0.018, 0.022, 6, 8);
      teleGroup.add(makeMesh(legGeom, shared.darkWood));
      // 铜脚套
      teleGroup.add(makeMesh(new THREE.CylinderGeometry(0.021, 0.017, 0.08, 8), shared.brass, {
        position: [foot.x * 0.94, 0.04, foot.z * 0.94],
      }));
    }
    // 中央三脚架稳定环与云台
    teleGroup.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), shared.brass, {
      position: [0, 0.45, 0],
    }));
    teleGroup.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.07, 0.10, 12), shared.brass, {
      position: [0, mountY, 0],
    }));

    // 黄铜主镜筒（指向右前上方天空）
    const tubePivot = new THREE.Group();
    tubePivot.position.set(0, mountY + 0.08, 0);
    tubePivot.rotation.set(-0.62, 0.52, 0); // 仰角约 35° 斜望天空

    // 主镜筒 + 遮光罩 + 铜箍 + 目镜 + 寻星镜
    tubePivot.add(makeMesh(new THREE.CylinderGeometry(0.052, 0.040, 0.72, 16), shared.brass, {
      rotation: [Math.PI * 0.5, 0, 0],
      outline: true,
      outlineScale: 1.03,
    }));
    tubePivot.add(makeMesh(new THREE.CylinderGeometry(0.062, 0.055, 0.18, 16), shared.brass, {
      position: [0, 0, 0.42],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    // 物镜玻璃
    tubePivot.add(makeMesh(new THREE.CircleGeometry(0.054, 16), mats.lensGlass, {
      position: [0, 0, 0.50],
    }));
    // 尾部目镜与调焦管
    tubePivot.add(makeMesh(new THREE.CylinderGeometry(0.022, 0.026, 0.18, 12), shared.brass, {
      position: [0, 0, -0.44],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    tubePivot.add(makeMesh(new THREE.CylinderGeometry(0.028, 0.022, 0.04, 12), mats.lacquerBlack, {
      position: [0, 0, -0.54],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    // 顶部寻星小镜
    tubePivot.add(makeMesh(new THREE.CylinderGeometry(0.015, 0.013, 0.28, 10), shared.brass, {
      position: [0.05, 0.068, 0.08],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    teleGroup.add(tubePivot);
    g.add(teleGroup);

    // -----------------------------------------------------------------------
    // 4.5 檐廊陈设：半卷竹帘、朱红油纸伞、栗子松果竹篮、门边衣钩针织围巾
    // -----------------------------------------------------------------------
    // A) 半卷竹帘（悬于右转角檐廊外沿，y=3.81 紧贴右侧檐桁底面 3.82 并配 2 个小挂钩）
    const blindPivot = new THREE.Group();
    blindPivot.position.set(-4.48, 3.81, -2.55);
    const blindW = 1.65;
    const blindDrop = 0.88;
    // 上方挂杆与 2 个檐桁挂钩
    blindPivot.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, blindW + 0.12, 8), shared.bamboo, {
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    for (const hz of [-0.58, 0.58]) {
      blindPivot.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.055, 6), shared.brass, {
        position: [0.02, 0.025, hz],
      }));
      blindPivot.add(makeMesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), shared.brass, {
        position: [0, 0.004, hz],
        rotation: [0, Math.PI * 0.5, 0],
      }));
    }
    // 细竹条编织帘面
    const bambooSlats = 16;
    for (let i = 0; i < bambooSlats; i++) {
      const sy = -0.05 - (i / bambooSlats) * blindDrop;
      blindPivot.add(makeMesh(new THREE.BoxGeometry(0.012, 0.024, blindW), shared.bambooDry, {
        position: [0, sy, 0],
      }));
    }
    // 底部半卷起的厚竹卷
    blindPivot.add(makeMesh(new THREE.CylinderGeometry(0.065, 0.065, blindW, 12), shared.bambooDry, {
      position: [0.02, -blindDrop - 0.04, 0],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    // 两条朱红卷帘挂绳与流苏
    for (const sz of [-0.46, 0.46]) {
      blindPivot.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.005, blindDrop + 0.18, 6), mats.redCord, {
        position: [0.05, -blindDrop * 0.5, sz],
      }));
      blindPivot.add(makeMesh(new THREE.ConeGeometry(0.02, 0.09, 6), mats.redCord, {
        position: [0.05, -blindDrop - 0.14, sz],
      }));
    }
    batchStaticSubtree(blindPivot, { batchPrefix: 'BlindBatch' });
    staticExclude.add(blindPivot);
    g.add(blindPivot);
    swayItems.push({ obj: blindPivot, x: -4.48, z: -2.55, amp: 0.045, freq: 1.5, phase: 2.2 });

    // B) 靠墙斜倚的朱红油纸伞（外移至 x=-5.02，轻靠右墙外表面 -5.30 不穿墙）
    const umbGroup = new THREE.Group();
    umbGroup.position.set(-5.02, PF.y, -1.25);
    umbGroup.rotation.set(0.08, 0.25, 0.10); // 自然靠墙斜倚
    // 竹伞柄
    umbGroup.add(makeMesh(new THREE.CylinderGeometry(0.014, 0.016, 1.22, 8), shared.bambooDry, {
      position: [0, 0.61, 0],
    }));
    // 收拢的朱红油纸伞面（修长圆锥）
    umbGroup.add(makeMesh(new THREE.ConeGeometry(0.11, 0.88, 14), shared.vermilion, {
      position: [0, 0.72, 0],
      outline: true,
      outlineScale: 1.03,
    }));
    // 伞顶木帽与中部深色束带
    umbGroup.add(makeMesh(new THREE.CylinderGeometry(0.025, 0.032, 0.07, 10), shared.darkWood, {
      position: [0, 1.18, 0],
    }));
    umbGroup.add(makeMesh(new THREE.TorusGeometry(0.068, 0.008, 6, 12), shared.darkWood, {
      position: [0, 0.62, 0],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    g.add(umbGroup);

    // C) 盛满红褐栗子与松果的编织竹篮（正面檐廊右侧空位 -6.22, 1.20, -0.18）
    const basketG = new THREE.Group();
    basketG.position.set(-6.22, PF.y, -0.18);
    const bPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.16, 0.0),
      new THREE.Vector2(0.24, 0.09),
      new THREE.Vector2(0.26, 0.17),
      new THREE.Vector2(0.23, 0.17),
      new THREE.Vector2(0.20, 0.07),
      new THREE.Vector2(0.0, 0.04),
    ];
    basketG.add(makeMesh(new THREE.LatheGeometry(bPts, 16), mats.basket, {
      outline: true,
      outlineScale: 1.03,
    }));
    // 篮口粗竹箍
    basketG.add(makeMesh(new THREE.TorusGeometry(0.248, 0.016, 8, 20), shared.bambooDry, {
      position: [0, 0.17, 0],
      rotation: [Math.PI * 0.5, 0, 0],
    }));
    // 10 颗红褐光亮栗子静态合批（20 Mesh → 2 Mesh，关闭小件阴影）
    const nutBodyGeoms = [];
    const nutBaseGeoms = [];
    const nutBodyProto = new THREE.SphereGeometry(0.036, 10, 8);
    nutBodyProto.scale(1.0, 0.88, 0.85);
    const nutBaseProto = new THREE.SphereGeometry(0.025, 8, 6);
    nutBaseProto.scale(1.0, 0.45, 0.85);
    nutBaseProto.translate(0, -0.02, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + hash1D(i, 71) * 0.5;
      const rad = 0.04 + hash1D(i, 73) * 0.14;
      const cy = 0.11 + (1 - rad / 0.2) * 0.06;
      const opts = {
        position: [Math.cos(a) * rad, cy, Math.sin(a) * rad],
        rotation: [hash1D(i, 79) * 1.4, a, hash1D(i, 83) * 1.2],
      };
      nutBodyGeoms.push(bakeFromShared(nutBodyProto, opts));
      nutBaseGeoms.push(bakeFromShared(nutBaseProto, opts));
    }
    nutBodyProto.dispose();
    nutBaseProto.dispose();
    basketG.add(makeMesh(mergeGeometriesSafe(nutBodyGeoms), mats.chestnut, { castShadow: false }));
    basketG.add(makeMesh(mergeGeometriesSafe(nutBaseGeoms), mats.chestnutBase, { castShadow: false }));
    nutBodyGeoms.forEach((bg) => bg.dispose());
    nutBaseGeoms.forEach((bg) => bg.dispose());

    // 4 只松果静态合批（12 Mesh → 1 Mesh，关闭小件阴影）
    const coneOffsets = [
      [-0.08, 0.15, 0.07, 0.4, 0.3],
      [0.09, 0.16, 0.05, -0.5, 1.1],
      [0.01, 0.18, -0.07, 0.3, 2.4],
      [-0.10, 0.14, -0.06, -0.6, 0.8],
    ];
    const pineconeGeoms = [];
    const tierProtos = [0, 1, 2].map((tier) => {
      const cg = new THREE.ConeGeometry(0.038 - tier * 0.008, 0.042, 7);
      cg.translate(0, tier * 0.026, 0);
      return cg;
    });
    for (const [cx, cy, cz, rx, ry] of coneOffsets) {
      const opts = { position: [cx, cy, cz], rotation: [rx, ry, 0.25] };
      for (let tier = 0; tier < 3; tier++) {
        pineconeGeoms.push(bakeFromShared(tierProtos[tier], opts));
      }
    }
    tierProtos.forEach((tg) => tg.dispose());
    basketG.add(makeMesh(mergeGeometriesSafe(pineconeGeoms), mats.pinecone, { castShadow: false }));
    pineconeGeoms.forEach((bg) => bg.dispose());
    g.add(basketG);

    // D) 门边衣钩上垂挂的针织围巾（正面拉门右柱外侧 -5.46, 2.38, -0.71）
    const hookPos = [-5.46, 2.38, -0.71];
    // 小木衣钩
    g.add(makeMesh(new THREE.BoxGeometry(0.06, 0.12, 0.03), shared.warmWood, {
      position: [hookPos[0], hookPos[1], hookPos[2] - 0.01],
    }));
    g.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.014, 0.08, 8), shared.warmWood, {
      position: [hookPos[0], hookPos[1] + 0.01, hookPos[2] + 0.03],
      rotation: [Math.PI * 0.42, 0, 0],
    }));

    // 针织围巾（双垂摆 + 条纹 + 流苏，随风轻轻晃动）
    const scarfPivot = new THREE.Group();
    scarfPivot.position.set(hookPos[0], hookPos[1] + 0.02, hookPos[2] + 0.055);

    const drop1 = createTaperedTube(
      [
        [0, 0, 0],
        [-0.03, -0.22, 0.02],
        [-0.05, -0.48, 0.01],
        [-0.03, -0.72, 0.03],
      ],
      0.048,
      0.042,
      14,
      8
    );
    drop1.scale(1.0, 1.0, 0.42);
    scarfPivot.add(makeMesh(drop1, mats.scarfMain, { outline: true, outlineScale: 1.03 }));

    const drop2 = createTaperedTube(
      [
        [0, 0, 0],
        [0.035, -0.18, 0.04],
        [0.055, -0.38, 0.05],
        [0.04, -0.56, 0.04],
      ],
      0.046,
      0.040,
      12,
      8
    );
    drop2.scale(1.0, 1.0, 0.42);
    scarfPivot.add(makeMesh(drop2, mats.scarfMain, { outline: true, outlineScale: 1.03 }));

    // 围巾暖白条纹箍与末端流苏
    scarfPivot.add(makeMesh(new THREE.BoxGeometry(0.085, 0.05, 0.042), mats.scarfStripe, {
      position: [-0.034, -0.62, 0.025],
    }));
    scarfPivot.add(makeMesh(new THREE.BoxGeometry(0.082, 0.045, 0.042), mats.scarfStripe, {
      position: [0.044, -0.48, 0.044],
    }));
    for (let f = -2; f <= 2; f++) {
      scarfPivot.add(makeMesh(new THREE.CylinderGeometry(0.004, 0.003, 0.08, 4), mats.scarfStripe, {
        position: [-0.03 + f * 0.015, -0.76, 0.03],
      }));
      scarfPivot.add(makeMesh(new THREE.CylinderGeometry(0.004, 0.003, 0.07, 4), mats.scarfStripe, {
        position: [0.04 + f * 0.014, -0.60, 0.04],
      }));
    }

    batchStaticSubtree(scarfPivot, {
      outlineBatchName: 'ScarfOutlineBatch',
      batchPrefix: 'ScarfBatch',
    });
    staticExclude.add(scarfPivot);
    g.add(scarfPivot);
    swayItems.push({ obj: scarfPivot, x: hookPos[0], z: hookPos[2], amp: 0.09, freq: 1.85, phase: 3.1 });

    group.add(g);
  }

  // =========================================================================
  // 装配全部子结构
  // =========================================================================
  buildPlatformAndUnderfloor();
  buildCutawayWallsAndInteriorStructure();
  buildRoofTrussAndSkylight();
  buildEaveHangingsAndEngawaProps();

  // 全模块静态建筑件与反面描边统一合批（保留所有风力摆动件、光束与 InstancedMesh）
  batchStaticSubtree(group, {
    exclude: staticExclude,
    outlineBatchName: 'StudioArchOutlineBatch',
    batchPrefix: 'StudioArchStaticBatch',
  });

  // =========================================================================
  // 每帧确定性更新（风力响应 + 云影与昼夜天窗光束 + 栏间暖光）
  // =========================================================================
  function update(simCtx) {
    const t = simCtx.t;
    const mood = simCtx.mood || {};
    const dusk = clamp(mood.dusk || 0, 0, 1);
    const night = clamp(mood.night || 0, 0, 1);
    const bellPulse = clamp(simCtx.interactions?.bellPulse || 0, 0, 1);

    // 1. 柿子串、风铃、短册、雨链、竹帘、围巾响应阵风波前
    for (let i = 0; i < swayItems.length; i++) {
      const item = swayItems[i];
      const w = simCtx.windAt(item.x, item.z);
      const strength = clamp(w.strength, 0.08, 1.25);
      const swayZ = Math.sin(t * item.freq + item.phase) * item.amp * strength + w.vx * item.amp * 0.55;
      const swayX = Math.cos(t * (item.freq * 0.83) + item.phase * 1.3) * item.amp * 0.55 * strength + w.vz * item.amp * 0.45;
      item.obj.rotation.z = swayZ;
      item.obj.rotation.x = swayX;
    }
    if (bellPulse > 0.001 && bellPivotRef && tanzakuPivotRef) {
      bellPivotRef.rotation.z += Math.sin(t * 14.0) * 0.18 * bellPulse;
      tanzakuPivotRef.rotation.z += Math.sin(t * 18.0 + 0.6) * 0.32 * bellPulse;
    }

    // 2. 天窗暖金光束响应云影与昼夜（压制约 30% 过曝，黄昏/夜晚柔和减弱）
    if (skylightBeamMat && skylightInnerBeamMat) {
      const sunFactor = clamp(1.0 - simCtx.studioCloud * 0.72, 0.22, 1.0);
      const breath = 1.0 + Math.sin(t * 0.85) * 0.06;
      const dayBeamFactor = clamp(1.0 - dusk * 0.25 - night * 0.78, 0.15, 1.0);
      skylightBeamMat.opacity = 0.088 * sunFactor * breath * dayBeamFactor;
      skylightInnerBeamMat.opacity = 0.058 * sunFactor * breath * dayBeamFactor;
    }

    // 3. 栏间和纸在黄昏与观星夜柔和透出室内暖琥珀光（午后保持 0.22 原样）
    if (mats.ranmaWashi) {
      mats.ranmaWashi.emissiveIntensity = 0.22 + simCtx.studioCloud * 0.18 + dusk * 0.28 + night * 0.62;
    }
  }

  return { group, update };
}
