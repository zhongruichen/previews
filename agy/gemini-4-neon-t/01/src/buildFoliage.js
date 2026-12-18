import * as THREE from 'three';
import {
  TERRACE, PALETTE, POND, createRng, lerp, clamp, getCourtyardY, pondDist, streamInfo,
} from './config.js';
import { createToonMaterial, getSolidToon, makeMesh } from './toon.js';
import { buildShimenawa } from './buildShrine.js';

export const GINKGO_CROWN_POS = new THREE.Vector3(TERRACE.ginkgoX, TERRACE.y + 5.8, TERRACE.ginkgoZ);

/**
 * Builds all vegetation & atmospheric background mist:
 * - Hero ancient sacred ginkgo tree (御神木) at ishigaki corner: gnarled trunk, sculpted roots
 *   draping over the stone wall, shimenawa & shide, soaring ~12.6 Y golden fan-leaf instanced canopy!
 * - 5 Japanese maple trees framing corners & stair slope (deep crimson & bright vermilion-orange,
 *   distinct palmate 7-lobed maple leaf cluster instanced canopies!)
 * - Gnarled Japanese black pine leaning gracefully out over the dessert pond!
 * - Leafless persimmon tree behind the atelier laden with bright orange persimmons!
 * - Single-row bamboo grove behind atelier & single-row cedar grove behind shrine + drifting mist!
 * - Crimson spider lilies (彼岸花) along the stone stairs & stream banks
 * - Pink camellias & red-berry nandina along the bamboo fence
 * - Feathery backlit white pampas grass (芒草) near the pond & slope
 * - Ground & terrace carpet of accumulated golden ginkgo & red maple fallen leaves!
 */
export function buildFoliage(textures) {
  const group = new THREE.Group();
  group.name = 'FoliageAndMist';
  const rng = createRng(808);
  const ty = TERRACE.y;

  const barkGinkgo = getSolidToon(0x6b5a4b, { rimStrength: 0.18, shadowStrength: 0.34 });
  const barkMaple = getSolidToon(0x4f3b32, { rimStrength: 0.18, shadowStrength: 0.34 });
  const barkPine = getSolidToon(0x523c31, { rimStrength: 0.18, shadowStrength: 0.34 });
  const barkCedar = getSolidToon(0x593d2e, { rimStrength: 0.16, shadowStrength: 0.34 });

  const ginkgoCardMat = createToonMaterial({
    map: textures.ginkgoCluster,
    transparent: false,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    rimStrength: 0.38,
    rimColor: 0xfff094,
    shadowStrength: 0.24,
    translucency: 0.55,
    translucencyColor: 0xffd236,
    windAmp: 0.09,
    windFreq: 1.7,
    gradient: '3',
  });
  const mapleCardMat = createToonMaterial({
    map: textures.mapleCluster,
    transparent: false,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    rimStrength: 0.38,
    rimColor: 0xffa654,
    shadowStrength: 0.26,
    translucency: 0.62,
    translucencyColor: 0xff6224,
    windAmp: 0.10,
    windFreq: 2.0,
    gradient: '3',
  });
  const pineCardMat = createToonMaterial({
    map: textures.pineCluster,
    alphaTest: 0.40,
    side: THREE.DoubleSide,
    rimStrength: 0.28,
    shadowStrength: 0.28,
    translucency: 0.22,
    translucencyColor: 0x6ba854,
    windAmp: 0.05,
    windFreq: 1.4,
  });
  const bambooCardMat = createToonMaterial({
    map: textures.bambooCluster,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    rimStrength: 0.30,
    translucency: 0.38,
    translucencyColor: 0x9ec954,
    windAmp: 0.14,
    windFreq: 2.2,
  });

  // Helper: tapered organic curved branch tube
  function makeBranch(pts, r0, r1, mat, outline = 0.015) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const geo = new THREE.TubeGeometry(curve, 14, r0, 8, false);
    const gp = geo.attributes.position;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < gp.count; i++) {
      const t = Math.min(1, Math.floor(i / 9) / 14);
      const c = curve.getPointAt(t);
      tmp.fromBufferAttribute(gp, i).sub(c).multiplyScalar(lerp(1, r1 / r0, t)).add(c);
      gp.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    geo.computeVertexNormals();
    return makeMesh(geo, mat, { outline });
  }

  // Helper: build lush painterly Ghibli-style foliage puff (soft volume core + layered alpha leaf cards!)
  const cardGeo = new THREE.PlaneGeometry(1, 1);
  // Collect instances per species for super crisp high-FPS rendering!
  const ginkgoCards = [];
  const mapleCards = [];
  const pineCards = [];
  const bambooCards = [];

  function pushCanopyClump(list, cx, cy, cz, rx, ry, rz, count, cardSize, colBot, colTop, _coreMat = null) {
    // Pure layered alpha-tested leaf-cluster cards (no solid sphere core peeking through!)
    const total = Math.round(count * 1.65);
    const cB = new THREE.Color(colBot);
    const cT = new THREE.Color(colTop);
    for (let i = 0; i < total; i++) {
      const isInner = i < total * 0.32;
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const rad = isInner ? rng() * 0.56 : 0.42 + 0.62 * Math.pow(rng(), 0.55);
      const ox = Math.sin(phi) * Math.cos(theta) * rx * rad;
      const oy = Math.cos(phi) * ry * rad;
      const oz = Math.sin(phi) * Math.sin(theta) * rz * rad;
      const h = clamp((oy / ry) * 0.5 + (isInner ? 0.25 : 0.58), 0, 1);
      const c = cB.clone().lerp(cT, h * (0.76 + rng() * 0.26));
      list.push({
        x: cx + ox, y: cy + oy, z: cz + oz,
        s: cardSize * (isInner ? (1.05 + rng() * 0.38) : (0.82 + rng() * 0.52)),
        rx: (rng() - 0.5) * 1.8,
        ry: rng() * Math.PI * 2,
        rz: (rng() - 0.5) * 1.8,
        color: c,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 1. HERO ANCIENT SACRED GINKGO TREE (御神木) at ishigaki corner (-0.15, 3.45, -5.15)
  //    Height ~12.4 Y (2× atelier ridge 6.6!), crown width ~6.6 (<= BASE_SIZE/3 = 8.0)
  // ---------------------------------------------------------------------------
  const gx = TERRACE.ginkgoX, gy = TERRACE.y, gz = TERRACE.ginkgoZ;
  const ginkgoSway = [];
  // Massive twisting ancient trunk
  group.add(makeBranch([
    [gx, gy - 0.2, gz],
    [gx - 0.08, gy + 1.8, gz + 0.05],
    [gx + 0.14, gy + 4.1, gz - 0.08],
    [gx + 0.05, gy + 6.4, gz - 0.02],
  ], 0.82, 0.28, barkGinkgo, 0.022));
  // Heavy primary limbs spreading into a balanced majestic golden crown
  const gLimbs = [
    [[gx, gy + 3.4, gz], [gx - 1.3, gy + 4.6, gz + 0.6], [gx - 2.2, gy + 5.3, gz + 1.0]],
    [[gx, gy + 3.8, gz], [gx + 1.4, gy + 4.9, gz + 0.4], [gx + 2.3, gy + 5.6, gz + 0.7]],
    [[gx, gy + 4.2, gz], [gx - 0.9, gy + 5.5, gz - 1.2], [gx - 1.8, gy + 6.4, gz - 1.9]],
    [[gx, gy + 4.5, gz], [gx + 1.1, gy + 5.8, gz - 1.1], [gx + 1.9, gy + 6.7, gz - 1.6]],
    [[gx, gy + 5.2, gz], [gx + 0.1, gy + 6.9, gz + 0.5], [gx - 0.1, gy + 8.0, gz + 0.1]],
  ];
  for (const pts of gLimbs) group.add(makeBranch(pts, 0.34, 0.10, barkGinkgo, 0.015));
  // Dramatic gnarled surface roots draping RIGHT OVER the ishigaki stone wall corner!
  const gRoots = [
    [[gx - 0.35, gy + 0.25, gz + 0.45], [gx - 0.62, gy - 0.1, gz + 0.92], [gx - 0.92, gy - 1.15, gz + 1.15], [gx - 1.18, gy - 2.55, gz + 1.32]],
    [[gx + 0.22, gy + 0.25, gz + 0.52], [gx + 0.45, gy - 0.1, gz + 0.95], [gx + 0.68, gy - 1.05, gz + 1.14], [gx + 0.92, gy - 2.05, gz + 1.24]],
    [[gx - 0.52, gy + 0.22, gz + 0.05], [gx - 0.95, gy - 0.15, gz + 0.12], [gx - 1.25, gy - 1.35, gz + 0.22], [gx - 1.48, gy - 2.85, gz + 0.35]],
    [[gx - 0.48, gy + 0.22, gz - 0.48], [gx - 0.98, gy - 0.12, gz - 0.78], [gx - 1.28, gy - 1.45, gz - 0.95]],
  ];
  for (const pts of gRoots) group.add(makeBranch(pts, 0.28, 0.055, barkGinkgo, 0.014));
  // Sacred shimenawa & crisp white shide belted proudly around the ancient trunk!
  const gRope = new THREE.Group();
  gRope.position.set(gx - 0.04, gy + 1.55, gz + 0.02);
  gRope.add(makeMesh(new THREE.TorusGeometry(0.68, 0.11, 8, 22), getSolidToon(0xdfc484, { rimStrength: 0.24 }), { rot: [Math.PI / 2, 0, 0], outline: 0.012 }));
  const gShide = buildShimenawa(1.25, 0.08, 0.12, 4, ginkgoSway, gx, gz + 0.7);
  gShide.position.set(0, -0.05, 0.66);
  gRope.add(gShide);
  group.add(gRope);

  // Layered radiant golden ginkgo crown puffs!
  const gCoreMat = getSolidToon(0xc98a18, { rimStrength: 0.28, shadowStrength: 0.24 });
  const gClumps = [
    [gx,        gy + 8.3, gz,        2.05, 1.45, 1.95, 58, 1.35],
    [gx - 2.05, gy + 5.7, gz + 0.85, 1.65, 1.25, 1.55, 48, 1.25],
    [gx + 2.15, gy + 6.0, gz + 0.65, 1.72, 1.28, 1.62, 50, 1.28],
    [gx - 1.65, gy + 6.8, gz - 1.75, 1.68, 1.32, 1.62, 46, 1.25],
    [gx + 1.75, gy + 7.0, gz - 1.45, 1.72, 1.30, 1.58, 48, 1.25],
    [gx + 0.15, gy + 5.6, gz + 1.85, 1.45, 1.05, 1.38, 40, 1.18],
    [gx - 0.15, gy + 6.9, gz + 0.25, 2.25, 1.55, 2.10, 62, 1.42],
  ];
  for (const [x, y, z, rx, ry, rz, cnt, cs] of gClumps) {
    pushCanopyClump(ginkgoCards, x, y, z, rx, ry, rz, cnt, cs, 0xd48e1a, 0xffe46b, gCoreMat);
  }

  // ---------------------------------------------------------------------------
  // 2. Five Framing Japanese Maple Trees (crimson & fiery vermilion-orange!)
  //    Height ~atelier eave (4.7–5.4), framing corners without blocking gate/torii/pond!
  // ---------------------------------------------------------------------------
  function addMapleTree(x, y, z, height, colBot, colTop, seedOff) {
    const leanX = (rng() - 0.5) * 0.65;
    const leanZ = (rng() - 0.5) * 0.55;
    group.add(makeBranch([
      [x, y - 0.08, z],
      [x + leanX * 0.4, y + height * 0.36, z + leanZ * 0.4],
      [x + leanX, y + height * 0.72, z + leanZ],
    ], 0.24, 0.09, barkMaple, 0.014));
    const core = getSolidToon(colBot, { rimStrength: 0.24, shadowStrength: 0.28 });
    const limbs = 4;
    for (let i = 0; i < limbs; i++) {
      const a = (i / limbs) * Math.PI * 2 + seedOff;
      const spread = 1.05 + rng() * 0.48;
      const lx = x + leanX + Math.cos(a) * spread;
      const ly = y + height * (0.72 + (i % 2) * 0.16);
      const lz = z + leanZ + Math.sin(a) * spread;
      group.add(makeBranch([
        [x + leanX * 0.7, y + height * 0.52, z + leanZ * 0.7],
        [(x + lx) * 0.5 + Math.cos(a) * 0.25, (y + height * 0.56 + ly) * 0.5, (z + lz) * 0.5],
        [lx, ly, lz],
      ], 0.12, 0.04, barkMaple, 0.01));
      pushCanopyClump(mapleCards, lx, ly + 0.18, lz, 1.15, 0.72, 1.12, 34, 0.96, colBot, colTop, core);
    }
    pushCanopyClump(mapleCards, x + leanX, y + height * 0.95, z + leanZ, 1.32, 0.85, 1.25, 42, 1.02, colBot, colTop, core);
  }
  addMapleTree(-10.85, 0, 5.15, 4.7, 0x9c1e1c, 0xf25b24, 0.3);  // front-left crimson-orange
  addMapleTree(-11.42, 0, -10.35, 4.9, 0xb82e18, 0xff8a2b, 1.2); // back-left fiery tangerine (clear of atelier roof!)
  addMapleTree(10.82, 0, 10.35, 4.8, 0x941b1e, 0xe84826, 2.1);  // front-right corner (torii stays clear!)
  addMapleTree(10.65, 0, 2.15, 5.1, 0xc2381c, 0xff922e, 0.8);   // mid-right framing stone stairs
  addMapleTree(10.85, ty, -4.95, 4.1, 0x9e1d1c, 0xf05224, 1.9); // shrine terrace right-front shoulder

  // ---------------------------------------------------------------------------
  // 3. Gnarled Leaning Japanese Black Pine reaching out over the dessert pond!
  // ---------------------------------------------------------------------------
  const px = 3.55, py = 0.02, pz = 6.25;
  group.add(makeBranch([
    [px, py - 0.1, pz],
    [px + 0.15, py + 1.25, pz + 0.15],
    [px - 0.45, py + 2.35, pz + 0.55],
    [px - 1.55, py + 2.75, pz + 1.15],
    [px - 2.35, py + 2.55, pz + 1.65], // leans artfully over the blue fruit-tart jelly pond!
  ], 0.24, 0.075, barkPine, 0.015));
  group.add(makeBranch([
    [px - 0.15, py + 1.85, pz + 0.35],
    [px + 0.55, py + 2.65, pz - 0.15],
    [px + 0.95, py + 3.05, pz - 0.35],
  ], 0.14, 0.05, barkPine, 0.012));
  const pineCore = getSolidToon(0x21422c, { rimStrength: 0.24 });
  [
    [px - 2.25, py + 2.78, pz + 1.58, 0.95, 0.42, 0.85],
    [px - 1.15, py + 2.98, pz + 0.92, 1.05, 0.45, 0.92],
    [px - 0.15, py + 2.65, pz + 0.35, 0.88, 0.38, 0.82],
    [px + 0.88, py + 3.22, pz - 0.28, 0.98, 0.44, 0.88],
  ].forEach(([x, y, z, rx, ry, rz]) => {
    pushCanopyClump(pineCards, x, y, z, rx, ry, rz, 28, 0.82, 0x1e402a, 0x4b804e, pineCore);
  });

  // ---------------------------------------------------------------------------
  // 4. Leafless Persimmon Tree laden with bright orange persimmons behind atelier!
  // ---------------------------------------------------------------------------
  const kx = -3.15, ky = 0.02, kz = -9.45;
  group.add(makeBranch([
    [kx, ky - 0.1, kz],
    [kx - 0.18, ky + 1.8, kz + 0.12],
    [kx + 0.12, ky + 3.5, kz - 0.15],
    [kx - 0.08, ky + 4.9, kz + 0.05],
  ], 0.24, 0.07, barkMaple, 0.014));
  const persMat = getSolidToon(0xf06818, { rimStrength: 0.38, specStrength: 0.22 });
  const persGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const pTips = [
    [-1.15, 3.85, 0.65], [1.05, 4.15, 0.45], [-0.85, 4.65, -0.82],
    [0.95, 4.95, -0.58], [-0.15, 5.45, 0.35], [0.55, 5.35, -0.15],
  ];
  for (const [ox, oy, oz] of pTips) {
    group.add(makeBranch([
      [kx, ky + oy - 1.15, kz],
      [kx + ox * 0.55, ky + oy - 0.35, kz + oz * 0.55],
      [kx + ox, ky + oy, kz + oz],
    ], 0.09, 0.025, barkMaple, 0.01));
    // Cluster of vivid bright orange persimmons hanging from each bare wintery twig!
    for (let k = 0; k < 4; k++) {
      group.add(makeMesh(persGeo, persMat, {
        pos: [kx + ox * (0.62 + k * 0.14) + (rng() - 0.5) * 0.28, ky + oy - 0.12 - (rng() * 0.16), kz + oz * (0.62 + k * 0.14) + (rng() - 0.5) * 0.28],
        scale: [1.05, 0.88, 1.05],
        outline: 0.008,
      }));
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Back-Edge Bamboo Grove (behind atelier) & Cedar Grove (behind shrine) + Mist!
  // ---------------------------------------------------------------------------
  const bamStalk = getSolidToon(0x638c40, { rimStrength: 0.26, specStrength: 0.16 });
  const bamNode = getSolidToon(0x9ec068);
  const bambooSpots = [
    [-11.1, -10.8], [-10.2, -11.2], [-9.3, -10.7], [-8.4, -11.25], [-7.5, -10.8],
    [-6.6, -11.2], [-5.7, -10.75], [-4.8, -11.2], [-9.7, -11.45], [-7.9, -11.45], [-6.1, -11.45],
  ];
  for (const [bx, bz] of bambooSpots) {
    const h = 6.2 + rng() * 2.2; // cleanly below ginkgo top 12.4!
    const lean = (rng() - 0.5) * 0.09;
    const stalk = makeMesh(new THREE.CylinderGeometry(0.085, 0.115, h, 7), bamStalk, {
      pos: [bx, h * 0.5, bz],
      rot: [lean, 0, -lean * 0.8],
      outline: 0.011,
    });
    group.add(stalk);
    for (let ny = 0.85; ny < h - 0.5; ny += 0.92) {
      group.add(makeMesh(new THREE.TorusGeometry(0.105, 0.018, 4, 8), bamNode, { pos: [bx + ny * lean * 0.6, ny, bz + ny * lean], rot: [Math.PI / 2, 0, 0] }));
    }
    pushCanopyClump(bambooCards, bx, h - 0.35, bz, 0.95, 0.72, 0.92, 16, 0.88, 0x486e2e, 0x89b854);
  }

  // Single lush row of tall Japanese cryptomeria cedars (*sugi*) behind the shrine (below ginkgo!)
  const cedarFolMat = getSolidToon(0x274734, { rimStrength: 0.24, shadowStrength: 0.34, windAmp: 0.04 });
  const cedarFolHi = getSolidToon(0x366045, { rimStrength: 0.26, shadowStrength: 0.32, windAmp: 0.04 });
  const cedarSpots = [
    [2.15, -11.2], [3.65, -11.35], [5.15, -11.2], [6.65, -11.35],
    [8.25, -11.25], [9.65, -11.45], [11.35, -8.55], [11.35, -6.75],
  ];
  for (const [cx, cz] of cedarSpots) {
    const h = 6.2 + rng() * 1.9; // Y = 9.65..11.55, distinctly below ginkgo 12.4!
    group.add(makeMesh(new THREE.CylinderGeometry(0.12, 0.26, h * 0.82, 8), barkCedar, { pos: [cx, ty + h * 0.41, cz], outline: 0.014 }));
    const tiers = 6;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const r = lerp(1.18, 0.36, f) * (0.90 + rng() * 0.22);
      const th = lerp(1.75, 1.32, f);
      const cy = ty + h * lerp(0.32, 0.94, f);
      // Organic ruffled bough silhouette (jittered cone vertices) + subtle pine card frills
      const cGeo = new THREE.ConeGeometry(r, th, 9, 2);
      const cp = cGeo.attributes.position;
      for (let vi = 0; vi < cp.count; vi++) {
        if (cp.getY(vi) < th * 0.42) {
          const ang = Math.atan2(cp.getZ(vi), cp.getX(vi));
          const jag = 0.84 + 0.24 * Math.sin(ang * 4.0 + t * 1.9);
          cp.setX(vi, cp.getX(vi) * jag);
          cp.setZ(vi, cp.getZ(vi) * jag);
        }
      }
      cGeo.computeVertexNormals();
      group.add(makeMesh(cGeo, t >= 3 ? cedarFolHi : cedarFolMat, {
        pos: [cx + (rng() - 0.5) * 0.14, cy, cz + (rng() - 0.5) * 0.14],
        rot: [(rng() - 0.5) * 0.08, t * 0.9, (rng() - 0.5) * 0.08],
        outline: 0.011,
      }));
    }
  }

  // Soft drifting anime-style forest mist ribbons nestled between the bamboo & cedar trunks!
  const mistPlanes = [];
  const mistMat = new THREE.MeshBasicMaterial({
    map: textures.puff,
    color: 0xfff5e4,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 8; i++) {
    const mx = lerp(-10.2, 9.8, i / 7);
    const my = mx < -1.2 ? 2.4 + (i % 2) * 0.9 : ty + 2.2 + (i % 2) * 0.9;
    const mz = -10.35 - (i % 2) * 0.45;
    const mp = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.2), mistMat);
    mp.position.set(mx, my, mz);
    mp.renderOrder = 6;
    group.add(mp);
    mistPlanes.push({ mesh: mp, baseX: mx, phase: i * 1.1 });
  }

  // ---------------------------------------------------------------------------
  // 6. Red Spider Lilies (彼岸花), Camellias, Nandina & Feathery Pampas Grass!
  // ---------------------------------------------------------------------------
  const lilyStem = getSolidToon(0x4b7838);
  const lilyRed = getSolidToon(0xe62924, { rimStrength: 0.42, translucency: 0.4, translucencyColor: 0xff5a36, windAmp: 0.06, windFreq: 2.5 });
  function addSpiderLilyCluster(cx, cy, cz, count = 6) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng() * 0.5;
      const r = rng() * 0.24;
      const h = 0.40 + rng() * 0.18;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      group.add(makeMesh(new THREE.CylinderGeometry(0.01, 0.012, h, 4), lilyStem, { pos: [x, cy + h * 0.5, z], cast: false }));
      // Spiky starburst higanbana bloom!
      const head = new THREE.Group();
      head.position.set(x, cy + h, z);
      for (let p = 0; p < 6; p++) {
        const pa = (p / 6) * Math.PI * 2;
        head.add(makeMesh(new THREE.ConeGeometry(0.016, 0.16, 3), lilyRed, {
          pos: [Math.cos(pa) * 0.06, 0.03, Math.sin(pa) * 0.06],
          rot: [Math.sin(pa) * 1.05, 0, -Math.cos(pa) * 1.05],
          cast: false,
        }));
      }
      group.add(head);
    }
  }
  // Along the flat mossy flanks at the base & top of the stone stairs (solidly grounded!) & beside the stream!
  for (const [lx, lz] of [[5.65, 2.85], [5.85, 2.15], [9.45, 2.85], [9.35, 2.05], [5.55, 1.35], [9.55, 1.15]]) {
    addSpiderLilyCluster(lx, getCourtyardY(lx, lz), lz, 6);
  }
  addSpiderLilyCluster(5.85, ty, -4.45, 5);
  addSpiderLilyCluster(9.35, ty, -4.45, 5);
  [[1.45, 0.02, 0.45], [0.22, 0.02, 2.35], [1.95, 0.02, -1.15], [-0.15, 0.02, 4.45]].forEach(([x, y, z]) => {
    addSpiderLilyCluster(x, getCourtyardY(x, z), z, 5);
  });

  // Pink blooming camellias & red-berry nandina tucked along the bamboo fence!
  const shrubMat = getSolidToon(0x2f5e36, { rimStrength: 0.24 });
  const pinkMat = getSolidToon(0xf26b8c, { rimStrength: 0.36 });
  const berryRed = getSolidToon(0xdc2620, { rimStrength: 0.36, specStrength: 0.25 });
  const addBush = (x, z, r, isCamellia) => {
    const y = getCourtyardY(x, z);
    group.add(makeMesh(new THREE.DodecahedronGeometry(r, 1), shrubMat, { pos: [x, y + r * 0.65, z], scale: [1.15, 0.85, 1.05], outline: 0.011 }));
    for (let i = 0; i < (isCamellia ? 7 : 12); i++) {
      const a = rng() * Math.PI * 2;
      const el = rng() * 0.8;
      group.add(makeMesh(new THREE.SphereGeometry(isCamellia ? 0.075 : 0.036, 6, 5), isCamellia ? pinkMat : berryRed, {
        pos: [x + Math.cos(a) * Math.cos(el) * r * 1.02, y + r * 0.65 + Math.sin(el) * r * 0.82, z + Math.sin(a) * Math.cos(el) * r * 0.95],
        cast: false,
      }));
    }
  };
  addBush(-8.15, 10.65, 0.48, true);
  addBush(-5.15, 10.65, 0.44, true);
  addBush(-11.15, 10.62, 0.42, false);
  addBush(-10.85, 6.85, 0.46, false);

  // Feathery backlit silvery-white pampas grass (*susuki*) bowing gracefully in wind gusts!
  const pampasGroups = [];
  const stalkMat = getSolidToon(0x7c8f4d, { windAmp: 0.08 });
  const plumeMat = getSolidToon(0xfaf4e6, { rimStrength: 0.55, rimColor: 0xfff8dc, translucency: 0.6, translucencyColor: 0xffecc0, windAmp: 0.14 });
  function addPampas(x, z, count = 9) {
    const y = getCourtyardY(x, z);
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng() * 0.4;
      const h = 0.85 + rng() * 0.58;
      const tilt = 0.18 + rng() * 0.28;
      const blade = new THREE.Group();
      blade.position.set(Math.cos(a) * rng() * 0.18, 0, Math.sin(a) * rng() * 0.18);
      blade.rotation.set(Math.sin(a) * tilt, a, Math.cos(a) * tilt);
      blade.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.014, h, 4), stalkMat, { pos: [0, h * 0.5, 0], cast: false }));
      // Soft feathery arched pampas plume built from overlapping airy tufts
      for (let pk = 0; pk < 3; pk++) {
        blade.add(makeMesh(new THREE.SphereGeometry(0.052 - pk * 0.008, 6, 5), plumeMat, {
          pos: [pk * 0.025, h + pk * 0.10, 0],
          scale: [0.85, 1.9, 0.72],
          rot: [0, 0, -0.18 - pk * 0.12],
          cast: false,
        }));
      }
      pg.add(blade);
    }
    group.add(pg);
    pampasGroups.push({ group: pg, x, z, phase: rng() * 6.28 });
  }
  addPampas(3.85, 8.95, 10);
  addPampas(-4.15, 8.45, 9);
  addPampas(9.95, 4.15, 11);
  addPampas(-3.65, 5.85, 8);

  // ---------------------------------------------------------------------------
  // 7. Bake Instanced Leaf-Cluster Meshes (super crisp & blazing fast!)
  // ---------------------------------------------------------------------------
  const dummy = new THREE.Object3D();
  function buildCardInst(list, mat, name) {
    const inst = new THREE.InstancedMesh(cardGeo, mat, list.length);
    inst.name = name;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx, it.ry, it.rz);
      dummy.scale.setScalar(it.s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, it.color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
    return inst;
  }
  buildCardInst(ginkgoCards, ginkgoCardMat, 'GinkgoCanopy');
  buildCardInst(mapleCards, mapleCardMat, 'MapleCanopies');
  buildCardInst(pineCards, pineCardMat, 'PineCanopy');
  buildCardInst(bambooCards, bambooCardMat, 'BambooCanopies');

  // ---------------------------------------------------------------------------
  // 8. Rich Carpet of Accumulated Fallen Ginkgo & Maple Leaves (ground + terrace + pond!)
  // ---------------------------------------------------------------------------
  const singleGeo = new THREE.PlaneGeometry(0.22, 0.22);
  singleGeo.rotateX(-Math.PI / 2);
  const ginkgoFallMat = createToonMaterial({ map: textures.ginkgoLeaf, alphaTest: 0.38, side: THREE.DoubleSide, rimStrength: 0.14 });
  const mapleFallMat = createToonMaterial({ map: textures.mapleLeaf, alphaTest: 0.38, side: THREE.DoubleSide, rimStrength: 0.14 });

  const gCarpet = [];
  const mCarpet = [];
  for (let i = 0; i < 240; i++) {
    // Concentrate golden ginkgo leaves generously under the ancient ginkgo & red-felt bench!
    let x, z, y;
    if (i < 130) {
      const a = rng() * Math.PI * 2;
      const r = 0.6 + rng() * 3.8;
      x = gx + Math.cos(a) * r;
      z = gz + 2.4 + Math.sin(a) * r;
    } else {
      x = (rng() - 0.5) * 22.0;
      z = (rng() - 0.5) * 22.0;
    }
    if (Math.abs(x) > 11.4 || Math.abs(z) > 11.4) continue;
    if (pondDist(x, z) < POND.outerR) continue;
    if (x < -2.3 && z < 0.9 && z > -7.8) continue; // skip under atelier
    const onTerrace = x > TERRACE.xTopMin + 0.1 && z < TERRACE.zTopMax - 0.1;
    if (onTerrace) {
      if (x > 5.4 && x < 9.8 && z < -6.8 && z > -10.5) continue; // skip inside shrine hall
      y = ty + 0.055;
    } else {
      const si = streamInfo(x, z);
      if (si.dist < si.halfW) continue;
      y = getCourtyardY(x, z) + 0.04;
    }
    gCarpet.push({ x, y, z, ry: rng() * 6.28, s: 0.72 + rng() * 0.55 });
  }
  for (let i = 0; i < 190; i++) {
    const x = (rng() - 0.5) * 22.4;
    const z = (rng() - 0.5) * 22.4;
    if (Math.abs(x) > 11.4 || Math.abs(z) > 11.4) continue;
    if (x < -2.3 && z < 0.9 && z > -7.8) continue;
    const onTerrace = x > TERRACE.xTopMin + 0.1 && z < TERRACE.zTopMax - 0.1;
    if (pondDist(x, z) < POND.innerR - 0.15) {
      // A few floating red maple leaves drifting happily among the lime slices on the pond!
      if (rng() < 0.25) mCarpet.push({ x, y: POND.waterY + 0.025, z, ry: rng() * 6.28, s: 0.85 + rng() * 0.45 });
      continue;
    }
    if (pondDist(x, z) < POND.outerR) continue;
    if (onTerrace) {
      if (x > 5.4 && x < 9.8 && z < -6.8 && z > -10.5) continue;
      mCarpet.push({ x, y: ty + 0.055, z, ry: rng() * 6.28, s: 0.75 + rng() * 0.55 });
    } else {
      const si = streamInfo(x, z);
      if (si.dist < si.halfW) continue;
      mCarpet.push({ x, y: getCourtyardY(x, z) + 0.04, z, ry: rng() * 6.28, s: 0.75 + rng() * 0.55 });
    }
  }
  const buildCarpet = (arr, mat) => {
    const inst = new THREE.InstancedMesh(singleGeo, mat, arr.length);
    arr.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.setScalar(it.s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = true;
    inst.castShadow = false;
    group.add(inst);
    return inst;
  };
  buildCarpet(gCarpet, ginkgoFallMat);
  buildCarpet(mCarpet, mapleFallMat);

  return { group, ginkgoSway, mistPlanes, pampasGroups };
}
