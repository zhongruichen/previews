import * as THREE from 'three';
import {
  BASE_SIZE, BASE_HALF, Y_BOTTOM, Y_ATELIER, TERRACE, ATELIER, POND,
  PALETTE, createRng, lerp, clamp, smoothstep, getCourtyardY, streamInfo,
  pondDist, sampleStream,
} from './config.js';
import { createToonMaterial, getSolidToon, makeMesh, addOutline } from './toon.js';

export function buildBase(textures) {
  const group = new THREE.Group();
  group.name = 'BaseAndTerrain';
  const rng = createRng(101);

  // Materials
  const soilMat = createToonMaterial({
    map: textures.soilStrata,
    rimStrength: 0.08,
    shadowStrength: 0.28,
    gradient: '3',
  });
  const bedrockMat = getSolidToon(0x4c4846, { rimStrength: 0.06 });
  const ishigakiMat = createToonMaterial({
    map: textures.ishigaki,
    rimStrength: 0.14,
    shadowStrength: 0.34,
    gradient: '3',
  });
  const mossMat = createToonMaterial({
    map: textures.moss,
    vertexColors: true,
    rimStrength: 0.16,
    shadowStrength: 0.30,
    gradient: '3',
  });
  const terraceMossMat = createToonMaterial({
    map: textures.moss,
    color: 0xe9efd8,
    rimStrength: 0.15,
    shadowStrength: 0.30,
    gradient: '3',
  });
  const gravelMat = createToonMaterial({
    map: textures.gravel,
    color: 0xe6dfd3,
    rimStrength: 0.08,
    shadowStrength: 0.26,
  });
  const atelierGravelMat = createToonMaterial({
    map: textures.gravel,
    color: 0xc8c0b2,
    rimStrength: 0.08,
    shadowStrength: 0.28,
  });
  const stoneMat = createToonMaterial({
    map: textures.stone,
    color: 0xdad5cc,
    rimStrength: 0.16,
    shadowStrength: 0.30,
  });
  const stoneDarkMat = createToonMaterial({
    map: textures.stone,
    color: 0x9c9890,
    rimStrength: 0.14,
    shadowStrength: 0.34,
  });
  const woodDarkMat = createToonMaterial({
    map: textures.woodDark,
    rimStrength: 0.14,
  });

  // ---------------------------------------------------------------------------
  // 1. Undulating courtyard moss terrain (with pond cavity & stream bed carved)
  // ---------------------------------------------------------------------------
  const segs = 96;
  const terrainGeo = new THREE.PlaneGeometry(BASE_SIZE, BASE_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMossHi = new THREE.Color(0xc5db88);
  const cMossMid = new THREE.Color(0x9fbe66);
  const cMossLo = new THREE.Color(0x708d47);
  const cStreamBed = new THREE.Color(0x6c6556);
  const cPondSub = new THREE.Color(0x523b28);
  const cGinkgoTint = new THREE.Color(0xd5c06c);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // Tuck vertices strictly under shrine terrace footprint so nothing peeks out
    const underTerrace = x > TERRACE.xBaseMin + 0.15 && z < TERRACE.zBaseMax - 0.15;
    let y = underTerrace ? -0.1 : getCourtyardY(x, z);
    pos.setY(i, y);

    const pd = pondDist(x, z);
    const si = streamInfo(x, z);

    // Rich painterly vertex coloring for lush moss mounds
    const hNorm = clamp((y + 0.05) / 0.38, 0, 1);
    cTmp.copy(cMossLo).lerp(cMossMid, smoothstep(0.0, 0.55, hNorm));
    cTmp.lerp(cMossHi, smoothstep(0.45, 1.0, hNorm));

    // Gentle warm autumn leaf-carpet tint below the ginkgo & bench
    const dBench = Math.hypot(x + 0.3, z + 2.3);
    cTmp.lerp(cGinkgoTint, (1 - smoothstep(1.2, 3.6, dBench)) * 0.42);

    // Damp pebble bed inside the stream
    if (si.dist < si.halfW + 0.32 && !underTerrace) {
      const sm = 1 - smoothstep(si.halfW * 0.5, si.halfW + 0.28, si.dist);
      cTmp.lerp(cStreamBed, sm * 0.85);
    }
    if (pd < POND.outerR - 0.05) {
      cTmp.copy(cPondSub);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMesh = makeMesh(terrainGeo, mossMat, { cast: false, receive: true, name: 'CourtyardTerrain' });
  group.add(terrainMesh);

  // ---------------------------------------------------------------------------
  // 2. Four cutaway skirt walls (front wall cleanly sliced around dessert pond)
  // ---------------------------------------------------------------------------
  // Front wall (Z = +12.0) — exact cutout matching tart outer contour at Z = 12.0
  const dzCut = BASE_HALF - POND.cz; // 2.45
  const hwTop = Math.sqrt(Math.max(0.01, POND.outerR * POND.outerR - dzCut * dzCut)) + 0.02; // ~3.18
  const hwBot = Math.sqrt(Math.max(0.01, (POND.innerR - 0.14) ** 2 - dzCut * dzCut)) + 0.04; // ~2.26
  const yBotCrust = POND.bottomY - 0.24; // -1.76

  const frontShape = new THREE.Shape();
  frontShape.moveTo(-BASE_HALF, Y_BOTTOM);
  frontShape.lineTo(BASE_HALF, Y_BOTTOM);
  frontShape.lineTo(BASE_HALF, 0.02);
  frontShape.lineTo(POND.cx + hwTop, 0.02);
  frontShape.lineTo(POND.cx + hwTop, -0.06);
  frontShape.quadraticCurveTo(POND.cx + hwTop - 0.18, yBotCrust + 0.18, POND.cx + hwBot, yBotCrust);
  frontShape.lineTo(POND.cx - hwBot, yBotCrust);
  frontShape.quadraticCurveTo(POND.cx - hwTop + 0.18, yBotCrust + 0.18, POND.cx - hwTop, -0.06);
  frontShape.lineTo(POND.cx - hwTop, 0.02);
  frontShape.lineTo(-BASE_HALF, 0.02);
  frontShape.closePath();

  const frontGeo = new THREE.ShapeGeometry(frontShape, 12);
  normalizeWallUV(frontGeo, -BASE_HALF, BASE_HALF, Y_BOTTOM, 0.02, 'xy');
  const frontWall = makeMesh(frontGeo, soilMat, { pos: [0, 0, BASE_HALF], cast: true, receive: true, name: 'CutawayFront' });
  group.add(frontWall);

  // Left wall (X = -12.0, facing -X)
  const leftShape = new THREE.Shape();
  leftShape.moveTo(-BASE_HALF, Y_BOTTOM);
  leftShape.lineTo(BASE_HALF, Y_BOTTOM);
  leftShape.lineTo(BASE_HALF, 0.02);
  leftShape.lineTo(-BASE_HALF, 0.02);
  leftShape.closePath();
  const leftGeo = new THREE.ShapeGeometry(leftShape);
  normalizeWallUV(leftGeo, -BASE_HALF, BASE_HALF, Y_BOTTOM, 0.02, 'xy');
  leftGeo.rotateY(-Math.PI / 2);
  group.add(makeMesh(leftGeo, soilMat, { pos: [-BASE_HALF, 0, 0], cast: true, receive: true, name: 'CutawayLeft' }));

  // Right wall (X = +12.0, facing +X): soil below, stepped terrace stone wall on back section
  const rightSoilGeo = new THREE.PlaneGeometry(BASE_SIZE, -Y_BOTTOM + 0.02);
  rightSoilGeo.rotateY(Math.PI / 2);
  group.add(makeMesh(rightSoilGeo, soilMat, { pos: [BASE_HALF, (Y_BOTTOM + 0.02) * 0.5, 0], cast: true, receive: true }));

  // Right terrace side (stone masonry on Z in [-12, TERRACE.zBaseMax], Y in [-0.35, TERRACE.y])
  const rtShape = new THREE.Shape();
  // Local +x maps to -z after rotateY(+PI/2)
  rtShape.moveTo(-TERRACE.zBaseMax, -0.35);
  rtShape.lineTo(BASE_HALF, -0.35);
  rtShape.lineTo(BASE_HALF, TERRACE.y);
  rtShape.lineTo(-TERRACE.zTopMax, TERRACE.y);
  rtShape.closePath();
  const rtGeo = new THREE.ShapeGeometry(rtShape);
  normalizeWallUV(rtGeo, -TERRACE.zBaseMax, BASE_HALF, -0.35, TERRACE.y, 'xy');
  rtGeo.rotateY(Math.PI / 2);
  group.add(makeMesh(rtGeo, ishigakiMat, { pos: [BASE_HALF, 0, 0], cast: true, receive: true }));

  // Back wall (Z = -12.0, facing -Z): soil across whole bottom + stone masonry under shrine terrace
  const backSoilGeo = new THREE.PlaneGeometry(BASE_SIZE, -Y_BOTTOM + 0.02);
  backSoilGeo.rotateY(Math.PI);
  group.add(makeMesh(backSoilGeo, soilMat, { pos: [0, (Y_BOTTOM + 0.02) * 0.5, -BASE_HALF], cast: true, receive: true }));

  const btShape = new THREE.Shape();
  // After rotateY(PI), local +x maps to -x, so shrine [xBaseMin, +12] -> [-12, -xBaseMin]
  btShape.moveTo(-BASE_HALF, -0.35);
  btShape.lineTo(-TERRACE.xBaseMin, -0.35);
  btShape.lineTo(-TERRACE.xTopMin, TERRACE.y);
  btShape.lineTo(-BASE_HALF, TERRACE.y);
  btShape.closePath();
  const btGeo = new THREE.ShapeGeometry(btShape);
  normalizeWallUV(btGeo, -BASE_HALF, -TERRACE.xBaseMin, -0.35, TERRACE.y, 'xy');
  btGeo.rotateY(Math.PI);
  group.add(makeMesh(btGeo, ishigakiMat, { pos: [0, 0, -BASE_HALF], cast: true, receive: true }));

  // Clean bottom bedrock cap
  const botGeo = new THREE.PlaneGeometry(BASE_SIZE, BASE_SIZE);
  botGeo.rotateX(Math.PI / 2);
  group.add(makeMesh(botGeo, bedrockMat, { pos: [0, Y_BOTTOM, 0], cast: false, receive: true }));

  // Thin warm-ink display trim frame right around the very bottom edge (museum diorama polish)
  const trimMat = getSolidToon(0x3a2d27, { rimStrength: 0.12 });
  const trimH = 0.22;
  const trimThick = 0.14;
  group.add(makeMesh(new THREE.BoxGeometry(BASE_SIZE + trimThick * 2, trimH, trimThick), trimMat, { pos: [0, Y_BOTTOM - trimH * 0.35, BASE_HALF + trimThick * 0.3] }));
  group.add(makeMesh(new THREE.BoxGeometry(BASE_SIZE + trimThick * 2, trimH, trimThick), trimMat, { pos: [0, Y_BOTTOM - trimH * 0.35, -BASE_HALF - trimThick * 0.3] }));
  group.add(makeMesh(new THREE.BoxGeometry(trimThick, trimH, BASE_SIZE), trimMat, { pos: [BASE_HALF + trimThick * 0.3, Y_BOTTOM - trimH * 0.35, 0] }));
  group.add(makeMesh(new THREE.BoxGeometry(trimThick, trimH, BASE_SIZE), trimMat, { pos: [-BASE_HALF - trimThick * 0.3, Y_BOTTOM - trimH * 0.35, 0] }));

  // Crisp overhanging moss lip & embedded cutaway rocks/roots/pottery/coins
  const mossLipMat = getSolidToon(PALETTE.mossBase, { rimStrength: 0.16 });
  const rockLipGeo = new THREE.DodecahedronGeometry(0.32, 0);
  const rockInst = new THREE.InstancedMesh(rockLipGeo, stoneDarkMat, 52);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 52; i++) {
    const face = i % 4;
    let x = 0, z = 0;
    const t = (rng() - 0.5) * 22.8;
    const y = lerp(Y_BOTTOM + 0.32, -1.65, rng());
    if (face === 0) {
      x = t;
      if (Math.abs(x - POND.cx) < 3.45 && y > -2.1) continue;
      z = BASE_HALF + 0.01;
    } else if (face === 1) {
      x = -BASE_HALF - 0.01; z = t;
    } else if (face === 2) {
      x = BASE_HALF + 0.01; z = t;
    } else {
      x = t; z = -BASE_HALF - 0.01;
    }
    dummy.position.set(x, y, z);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.scale.set(0.6 + rng() * 1.1, 0.4 + rng() * 0.55, 0.32 + rng() * 0.28);
    if (face === 1 || face === 2) dummy.scale.set(0.32, 0.45 + rng() * 0.45, 0.65 + rng() * 1.1);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.receiveShadow = true;
  group.add(rockInst);

  // Continuous soft mossy overhang strip along the cutaway top edges (avoiding pond & sando)
  const lipStripMat = getSolidToon(PALETTE.mossBase, { rimStrength: 0.14 });
  const lipGeo = new THREE.SphereGeometry(0.24, 7, 5);
  group.add(makeMesh(new THREE.BoxGeometry(8.7, 0.14, 0.12), lipStripMat, { pos: [-7.65, -0.01, BASE_HALF + 0.02], cast: false }));
  group.add(makeMesh(new THREE.BoxGeometry(2.3, 0.14, 0.12), lipStripMat, { pos: [4.35, -0.01, BASE_HALF + 0.02], cast: false }));
  group.add(makeMesh(new THREE.BoxGeometry(2.35, 0.14, 0.12), lipStripMat, { pos: [10.82, -0.01, BASE_HALF + 0.02], cast: false }));
  group.add(makeMesh(new THREE.BoxGeometry(0.12, 0.14, BASE_SIZE), lipStripMat, { pos: [-BASE_HALF - 0.02, -0.01, 0], cast: false }));
  group.add(makeMesh(new THREE.BoxGeometry(0.12, 0.14, 15.75), lipStripMat, { pos: [BASE_HALF + 0.02, -0.01, 4.12], cast: false }));
  for (let i = 0; i < 36; i++) {
    const s = (rng() - 0.5) * 22.8;
    const side = i % 2;
    if (side === 0) {
      if (Math.abs(s) < 3.45 || Math.abs(s - TERRACE.sandoX) < 2.05) continue;
      group.add(makeMesh(lipGeo, getSolidToon(i % 3 === 0 ? PALETTE.mossBright : PALETTE.mossBase), {
        pos: [s, 0.01, BASE_HALF + 0.03],
        scale: [1.2 + rng() * 1.4, 0.28 + rng() * 0.18, 0.36],
        cast: false,
      }));
    } else {
      group.add(makeMesh(lipGeo, getSolidToon(i % 3 === 0 ? PALETTE.mossBright : PALETTE.mossBase), {
        pos: [-BASE_HALF - 0.03, 0.01, s],
        scale: [0.36, 0.28 + rng() * 0.18, 1.2 + rng() * 1.4],
        cast: false,
      }));
    }
  }

  // Buried relics on front & left cutaway soil walls (terracotta pottery shards & bronze coins!)
  const shardMat = getSolidToon(0xb85e3a, { rimStrength: 0.22 });
  const coinMat = getSolidToon(0x7c9a72, { rimStrength: 0.3, specStrength: 0.35 }); // verdigris bronze
  const shardPositions = [
    [-7.4, -1.35, BASE_HALF + 0.04, 0],
    [-4.8, -2.25, BASE_HALF + 0.04, 0],
    [5.1, -1.85, BASE_HALF + 0.04, 0],
    [1.4, -2.75, BASE_HALF + 0.04, 0],
    [-BASE_HALF - 0.04, -1.55, 6.2, -Math.PI / 2],
    [-BASE_HALF - 0.04, -2.4, -3.5, -Math.PI / 2],
  ];
  for (const [x, y, z, ry] of shardPositions) {
    const sg = new THREE.CylinderGeometry(0.28, 0.22, 0.24, 6, 1, false, 0, Math.PI * 0.72);
    const m = makeMesh(sg, shardMat, { pos: [x, y, z], rot: [0.3, ry + 0.4, rng() * 1.4], outline: 0.01 });
    group.add(m);
  }
  const coinPositions = [
    [-6.6, -1.65, BASE_HALF + 0.05, 0],
    [-6.32, -1.78, BASE_HALF + 0.05, 0],
    [-6.5, -1.92, BASE_HALF + 0.05, 0],
    [4.45, -2.15, BASE_HALF + 0.05, 0],
    [4.72, -2.25, BASE_HALF + 0.05, 0],
    [-1.2, -2.55, BASE_HALF + 0.05, 0],
    [BASE_HALF + 0.05, -1.9, 4.2, Math.PI / 2],
  ];
  const coinGeo = new THREE.TorusGeometry(0.11, 0.045, 5, 10);
  for (const [x, y, z, ry] of coinPositions) {
    group.add(makeMesh(coinGeo, coinMat, { pos: [x, y, z], rot: [0, ry, rng()], outline: 0.008 }));
  }

  // Underground roots snaking across the back cutaway wall & peaking out under front soil
  const rootMat = getSolidToon(0x5c3e2b, { rimStrength: 0.14 });
  const makeRoot = (pts, r0, r1) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const geo = new THREE.TubeGeometry(curve, 18, r0, 7, false);
    // Taper radius gently along length
    const gp = geo.attributes.position;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < gp.count; i++) {
      const ring = Math.floor(i / 8);
      const t = ring / 18;
      const c = curve.getPointAt(clamp(t, 0, 1));
      tmp.fromBufferAttribute(gp, i).sub(c).multiplyScalar(lerp(1, r1 / r0, t)).add(c);
      gp.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    geo.computeVertexNormals();
    return makeMesh(geo, rootMat, { cast: false, outline: 0.012 });
  };
  // Roots in front & side soil strata
  group.add(makeRoot([[-10.2, 0.0, BASE_HALF + 0.03], [-9.4, -0.7, BASE_HALF + 0.05], [-8.2, -1.3, BASE_HALF + 0.04], [-7.5, -2.1, BASE_HALF + 0.03]], 0.11, 0.025));
  group.add(makeRoot([[10.1, 0.0, BASE_HALF + 0.03], [9.1, -0.8, BASE_HALF + 0.05], [7.8, -1.5, BASE_HALF + 0.04], [6.6, -2.0, BASE_HALF + 0.03]], 0.12, 0.025));
  group.add(makeRoot([[3.8, -0.1, BASE_HALF + 0.03], [3.5, -1.2, BASE_HALF + 0.05], [2.4, -2.3, BASE_HALF + 0.04], [0.8, -2.9, BASE_HALF + 0.03]], 0.09, 0.02));
  group.add(makeRoot([[-1.4, -0.2, -BASE_HALF - 0.04], [-0.4, -1.1, -BASE_HALF - 0.06], [1.2, -1.8, -BASE_HALF - 0.05], [2.8, -2.4, -BASE_HALF - 0.03]], 0.18, 0.035));
  group.add(makeRoot([[-1.4, -0.2, -BASE_HALF - 0.04], [-2.8, -1.0, -BASE_HALF - 0.06], [-4.4, -1.7, -BASE_HALF - 0.05]], 0.15, 0.03));
  // Roots protruding from front ishigaki crevices beneath the ancient ginkgo!
  group.add(makeRoot([[-0.2, 2.3, -4.1], [-0.6, 1.4, -3.95], [-1.1, 0.6, -3.82], [-1.5, 0.02, -3.5]], 0.16, 0.04));
  group.add(makeRoot([[0.5, 2.5, -4.15], [1.0, 1.7, -4.02], [1.45, 0.9, -3.88]], 0.14, 0.035));

  // ---------------------------------------------------------------------------
  // 3. Shrine High Terrace (ishigaki battered stone wall + mossy top plateau)
  // ---------------------------------------------------------------------------
  const tw = BASE_HALF - TERRACE.xTopMin;
  const td = TERRACE.zTopMax - (-BASE_HALF);
  const terraceTopGeo = new THREE.PlaneGeometry(tw, td);
  terraceTopGeo.rotateX(-Math.PI / 2);
  const terraceTop = makeMesh(terraceTopGeo, terraceMossMat, {
    pos: [TERRACE.xTopMin + tw * 0.5, TERRACE.y, -BASE_HALF + td * 0.5],
    cast: false,
    receive: true,
    name: 'ShrineTerraceTop',
  });
  group.add(terraceTop);

  // Battered front ishigaki face (from Z = -3.75 at Y = -0.2 to Z = -4.35 at Y = 3.45)
  const frontIshiGeo = createBatteredQuad(
    [TERRACE.xBaseMin, -0.2, TERRACE.zBaseMax],
    [BASE_HALF, -0.2, TERRACE.zBaseMax],
    [BASE_HALF, TERRACE.y, TERRACE.zTopMax],
    [TERRACE.xTopMin, TERRACE.y, TERRACE.zTopMax],
    2.6, 1.0
  );
  group.add(makeMesh(frontIshiGeo, ishigakiMat, { cast: true, receive: true, name: 'IshigakiFront' }));

  // Battered left ishigaki face
  const leftIshiGeo = createBatteredQuad(
    [TERRACE.xBaseMin, -0.2, -BASE_HALF],
    [TERRACE.xBaseMin, -0.2, TERRACE.zBaseMax],
    [TERRACE.xTopMin, TERRACE.y, TERRACE.zTopMax],
    [TERRACE.xTopMin, TERRACE.y, -BASE_HALF],
    1.6, 1.0
  );
  group.add(makeMesh(leftIshiGeo, ishigakiMat, { cast: true, receive: true, name: 'IshigakiLeft' }));

  // Chunky 3D sculpted stone relief blocks across front, left & cutaway ishigaki faces + moss & ferns
  const blockGeo = new THREE.BoxGeometry(1, 1, 1);
  const blocks = [];
  const rows = 7;
  for (let r = 0; r < rows; r++) {
    const f = (r + 0.5) / rows;
    const y = lerp(0.08, TERRACE.y - 0.14, f);
    const zF = lerp(TERRACE.zBaseMax, TERRACE.zTopMax, f);
    const xL = lerp(TERRACE.xBaseMin, TERRACE.xTopMin, f);
    // Front face stones
    let x = xL + 0.15;
    while (x < BASE_HALF - 0.2) {
      const w = 0.55 + rng() * 0.62;
      const h = (TERRACE.y / rows) * (0.82 + rng() * 0.18);
      // Skip directly behind the middle of the stone stairs
      if (x + w * 0.5 < TERRACE.sandoX - 1.35 || x > TERRACE.sandoX + 1.35) {
        blocks.push({ pos: [x + w * 0.38, y, zF + 0.03 + rng() * 0.09], scale: [w, h, 0.26], ry: (rng() - 0.5) * 0.08, rx: -0.14 });
      }
      x += w + 0.06;
    }
    // Left face stones
    let z = -BASE_HALF + 0.25;
    while (z < zF - 0.2) {
      const w = 0.55 + rng() * 0.6;
      const h = (TERRACE.y / rows) * (0.82 + rng() * 0.18);
      blocks.push({ pos: [xL - 0.03 - rng() * 0.08, y, z + w * 0.38], scale: [0.26, h, w], ry: (rng() - 0.5) * 0.08, rz: 0.14 });
      z += w + 0.06;
    }
  }
  const blockInst = new THREE.InstancedMesh(blockGeo, stoneMat, blocks.length);
  const cBlock = new THREE.Color();
  blocks.forEach((b, i) => {
    dummy.position.set(...b.pos);
    dummy.rotation.set(b.rx || 0, b.ry || 0, b.rz || 0);
    dummy.scale.set(...b.scale);
    dummy.updateMatrix();
    blockInst.setMatrixAt(i, dummy.matrix);
    const s = 0.78 + rng() * 0.28;
    cBlock.setRGB(s * 1.02, s, s * 0.96);
    blockInst.setColorAt(i, cBlock);
  });
  blockInst.instanceMatrix.needsUpdate = true;
  if (blockInst.instanceColor) blockInst.instanceColor.needsUpdate = true;
  blockInst.castShadow = true;
  blockInst.receiveShadow = true;
  group.add(blockInst);

  // Moss cushions & tiny hanging ferns tucked along the top rim & crevices of the ishigaki
  const fernMat = getSolidToon(0x4d7e34, { side: THREE.DoubleSide, windAmp: 0.03, rimStrength: 0.25 });
  const fernBladeGeo = new THREE.ConeGeometry(0.08, 0.42, 4);
  fernBladeGeo.translate(0, 0.21, 0);
  for (let i = 0; i < 42; i++) {
    const isFront = i < 28;
    const f = i % 3 === 0 ? 0.98 : 0.18 + rng() * 0.78;
    const y = lerp(0.25, TERRACE.y + 0.02, f);
    let x, z, ny = 0;
    if (isFront) {
      x = lerp(TERRACE.xTopMin + 0.2, BASE_HALF - 0.3, rng());
      if (Math.abs(x - TERRACE.sandoX) < 1.5) continue;
      z = lerp(TERRACE.zBaseMax, TERRACE.zTopMax, f) + 0.14;
      ny = 0.95;
    } else {
      z = lerp(-BASE_HALF + 0.4, TERRACE.zTopMax - 0.2, rng());
      x = lerp(TERRACE.xBaseMin, TERRACE.xTopMin, f) - 0.14;
      ny = -0.95;
    }
    const tuft = makeMesh(lipGeo, getSolidToon(i % 2 === 0 ? PALETTE.mossBase : PALETTE.mossBright, { rimStrength: 0.18 }), {
      pos: [x, y, z],
      scale: [0.95 + rng() * 0.9, 0.36 + rng() * 0.22, 0.55 + rng() * 0.45],
      cast: false,
    });
    group.add(tuft);
    if (rng() < 0.42) {
      for (let k = 0; k < 3; k++) {
        const blade = makeMesh(fernBladeGeo, fernMat, {
          pos: [x, y, z],
          rot: [isFront ? 0.95 + rng() * 0.4 : (rng() - 0.5) * 0.7, rng() * 0.8, isFront ? (k - 1) * 0.45 : 0.95 + rng() * 0.4],
          scale: [0.7 + rng() * 0.4, 0.7 + rng() * 0.5, 0.35],
          cast: false,
        });
        group.add(blade);
      }
    }
  }

  // Crisp dressed stone coping edge along top of front & left ishigaki
  const copingH = 0.14;
  for (let x = TERRACE.xTopMin + 0.25; x < BASE_HALF - 0.15; x += 0.78) {
    if (Math.abs(x - TERRACE.sandoX) < 1.38) continue;
    group.add(makeMesh(new THREE.BoxGeometry(0.74, copingH, 0.34), stoneMat, {
      pos: [x, TERRACE.y + 0.02, TERRACE.zTopMax + 0.08],
      outline: 0.012,
    }));
  }

  // ---------------------------------------------------------------------------
  // 4. Distinct Ground Zones (atelier gravel, sando gravel, shrine terrace paving, stream pebbles)
  // ---------------------------------------------------------------------------
  // Atelier pad gravel + low stone curb
  const padW = 8.95, padD = 9.05;
  const padX = -6.55, padZ = -3.45;
  group.add(makeMesh(new THREE.BoxGeometry(padW, 0.08, padD), atelierGravelMat, {
    pos: [padX, 0.01, padZ],
    cast: false,
    receive: true,
    name: 'AtelierGravelPad',
  }));
  // Subtle stone edging along the front & right of the atelier pad
  const curbGeo = new THREE.BoxGeometry(0.68, 0.13, 0.14);
  for (let x = padX - padW * 0.5 + 0.36; x < padX + padW * 0.5; x += 0.74) {
    if (Math.abs(x - ATELIER.stepX) < 1.08) continue;
    group.add(makeMesh(curbGeo, stoneDarkMat, { pos: [x, 0.055, padZ + padD * 0.5], outline: 0.01 }));
  }
  for (let z = padZ - padD * 0.5 + 0.36; z < padZ + padD * 0.5; z += 0.74) {
    group.add(makeMesh(curbGeo, stoneDarkMat, { pos: [padX + padW * 0.5, 0.055, z], rot: [0, Math.PI / 2, 0], outline: 0.01 }));
  }

  // Sando flat gravel bed (front-right cell) + stone curb borders
  const sandoW = 4.15, sandoD = 9.0;
  const sandoZ = 7.45;
  group.add(makeMesh(new THREE.BoxGeometry(sandoW, 0.07, sandoD), gravelMat, {
    pos: [TERRACE.sandoX, 0.01, sandoZ],
    cast: false,
    receive: true,
    name: 'SandoGravel',
  }));
  for (const side of [-1, 1]) {
    for (let z = 3.2; z <= 11.7; z += 0.78) {
      // Leave clean opening on west curb where garden stepping stones enter the sando
      if (side === -1 && z > 3.6 && z < 5.3) continue;
      group.add(makeMesh(curbGeo, stoneMat, {
        pos: [TERRACE.sandoX + side * (sandoW * 0.5), 0.06, z],
        rot: [0, Math.PI / 2, 0],
        outline: 0.01,
      }));
    }
  }

  // Shrine terrace gravel courtyard & stone paving slabs
  group.add(makeMesh(new THREE.BoxGeometry(8.9, 0.06, 5.8), gravelMat, {
    pos: [6.85, TERRACE.y + 0.015, -7.8],
    cast: false,
    receive: true,
  }));
  // Flagstone strip from top of stairs to shrine hall & branching to chozuya
  for (let z = -4.65; z >= -6.9; z -= 0.72) {
    group.add(makeMesh(new THREE.BoxGeometry(1.75, 0.07, 0.58), stoneMat, {
      pos: [TERRACE.sandoX, TERRACE.y + 0.045, z],
      outline: 0.008,
    }));
  }
  for (let x = 6.2; x >= 3.2; x -= 0.68) {
    group.add(makeMesh(new THREE.BoxGeometry(0.56, 0.07, 0.62), stoneMat, {
      pos: [x, TERRACE.y + 0.045, -5.85],
      outline: 0.008,
    }));
  }

  // Smooth river pebbles lining the carved stream bed
  const pebGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const pebInst = new THREE.InstancedMesh(pebGeo, stoneMat, 110);
  for (let i = 0; i < 110; i++) {
    const t = rng();
    const sp = sampleStream(t);
    const si = streamInfo(sp.x, sp.z);
    const off = (rng() - 0.5) * si.halfW * 1.65;
    const px = sp.x - sp.tz * off;
    const pz = sp.z + sp.tx * off;
    const py = getCourtyardY(px, pz) + 0.02;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.scale.set(0.7 + rng() * 1.0, 0.35 + rng() * 0.25, 0.7 + rng() * 1.0);
    dummy.updateMatrix();
    pebInst.setMatrixAt(i, dummy.matrix);
    const v = 0.52 + rng() * 0.38;
    cBlock.setRGB(v * 1.03, v, v * 0.94);
    pebInst.setColorAt(i, cBlock);
  }
  pebInst.instanceMatrix.needsUpdate = true;
  if (pebInst.instanceColor) pebInst.instanceColor.needsUpdate = true;
  pebInst.receiveShadow = true;
  group.add(pebInst);

  // ---------------------------------------------------------------------------
  // 5. Atelier Foundation Stones (soseki), Stilts & Under-Floor Storage Props
  // ---------------------------------------------------------------------------
  const postXs = [-10.25, -8.3, -6.2, -4.15, -2.75];
  const postZs = [-7.25, -4.2, -1.15, 0.38];
  const sosekiGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.26, 8);
  const stiltGeo = new THREE.BoxGeometry(0.18, Y_ATELIER - 0.2, 0.18);
  for (const px of postXs) {
    for (const pz of postZs) {
      // Skip innermost hidden posts slightly except structural ones
      group.add(makeMesh(sosekiGeo, stoneMat, { pos: [px, 0.14, pz], rot: [0, rng() * 2, 0], outline: 0.012 }));
      group.add(makeMesh(stiltGeo, woodDarkMat, { pos: [px, (Y_ATELIER + 0.12) * 0.5, pz], outline: 0.012 }));
    }
  }
  // Horizontal timber tie-beams (*nuki*) connecting stilts
  for (const pz of [0.38, -7.25]) {
    group.add(makeMesh(new THREE.BoxGeometry(7.7, 0.11, 0.09), woodDarkMat, { pos: [-6.5, 0.68, pz], outline: 0.01 }));
  }
  for (const px of [-10.25, -2.75]) {
    group.add(makeMesh(new THREE.BoxGeometry(0.09, 0.11, 7.8), woodDarkMat, { pos: [px, 0.68, -3.45], outline: 0.01 }));
  }

  // Under-floor crawlspace props (ceramic jars, wooden crates, old flower pots!)
  const jarMat1 = getSolidToon(0x7c452d, { specStrength: 0.25, rimStrength: 0.18 });
  const jarMat2 = getSolidToon(0x4b5c58, { specStrength: 0.25, rimStrength: 0.18 });
  const potMat = getSolidToon(0xc26c42, { rimStrength: 0.18 });
  const crateMat = createToonMaterial({ map: textures.woodMid, rimStrength: 0.14 });

  // Ceramic jars
  const jarProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.32, 0.28),
    new THREE.Vector2(0.28, 0.56),
    new THREE.Vector2(0.18, 0.66),
    new THREE.Vector2(0.21, 0.72),
    new THREE.Vector2(0.16, 0.72),
    new THREE.Vector2(0.15, 0.60),
  ];
  const jarGeo = new THREE.LatheGeometry(jarProfile, 12);
  const jars = [
    [-9.2, 0.05, -0.35, 0.95, jarMat1, 0],
    [-8.6, 0.05, -0.55, 0.78, jarMat2, 0],
    [-4.9, 0.05, -0.38, 1.0, jarMat1, 0],
    [-9.65, 0.05, -2.55, 0.88, jarMat2, 0],
    [-3.45, 0.05, -2.4, 0.82, jarMat1, 0],
    [-9.55, 0.26, -3.2, 0.68, jarMat1, 1.25], // tipped ceramic jar!
  ];
  for (const [x, y, z, s, m, rz] of jars) {
    group.add(makeMesh(jarGeo, m, { pos: [x, y, z], scale: s, rot: [0, rng() * 3, rz], outline: 0.012 }));
  }

  // Slatted wooden crates under front & left engawa
  const addCrate = (x, y, z, w, h, d, ry = 0) => {
    const cg = new THREE.Group();
    cg.position.set(x, y + h * 0.5, z);
    cg.rotation.y = ry;
    cg.add(makeMesh(new THREE.BoxGeometry(w, h, d), crateMat, { outline: 0.012 }));
    cg.add(makeMesh(new THREE.BoxGeometry(w + 0.04, 0.07, d + 0.04), woodDarkMat, { pos: [0, h * 0.32, 0] }));
    cg.add(makeMesh(new THREE.BoxGeometry(w + 0.04, 0.07, d + 0.04), woodDarkMat, { pos: [0, -h * 0.32, 0] }));
    group.add(cg);
  };
  addCrate(-5.55, 0.05, -0.45, 0.68, 0.52, 0.56, 0.14);
  addCrate(-5.48, 0.57, -0.48, 0.50, 0.38, 0.44, -0.22);
  addCrate(-3.65, 0.05, -0.52, 0.62, 0.48, 0.54, -0.18);
  addCrate(-9.55, 0.05, -5.4, 0.66, 0.5, 0.58, 0.08);

  // Stacked old terracotta flower pots
  const oldPotGeo = new THREE.CylinderGeometry(0.16, 0.11, 0.24, 10);
  const pots = [
    [-7.85, 0.17, -0.32], [-7.85, 0.31, -0.32], [-7.85, 0.44, -0.32],
    [-7.48, 0.17, -0.26], [-9.72, 0.17, -1.8], [-9.42, 0.17, -1.68],
    [-3.52, 0.17, -4.9], [-3.52, 0.31, -4.9],
  ];
  for (const [x, y, z] of pots) {
    group.add(makeMesh(oldPotGeo, potMat, { pos: [x, y, z], outline: 0.01 }));
  }

  return group;
}

function normalizeWallUV(geo, minX, maxX, minY, maxY, plane) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv[i * 2] = (x - minX) / (maxX - minX);
    uv[i * 2 + 1] = (y - minY) / (maxY - minY);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function createBatteredQuad(p0, p1, p2, p3, uRep, vRep) {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    ...p0, ...p1, ...p2,
    ...p0, ...p2, ...p3,
  ]);
  const uvs = new Float32Array([
    0, 0, uRep, 0, uRep, vRep,
    0, 0, uRep, vRep, 0, vRep,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}
