import * as THREE from 'three';
import { ATELIER, PALETTE, createRng } from './config.js';
import { createToonMaterial, getSolidToon, makeMesh } from './toon.js';

/**
 * Cutaway Japanese wooden stargazing atelier shell (Section 4):
 * - Raised platform (Y_ATELIER = 1.65) with 8-mat tatami floor
 * - L-shaped polished glossy engawa (front + right) with wooden steps, stepping stone & slippers
 * - Front lattice glass sliding doors (middle-right wide open; left closed behind flower stall) + ranma transom
 * - Right wall with iconic circular window framing the sacred ginkgo tree + open front-right glass door
 * - Back wall with recessed tokonoma alcove
 * - Left wall cleanly cutaway along front-left for crystal-clear default viewing into the room
 * - Cutaway kawara tiled roof: back slope intact with circular skylight above orrery,
 *   ridge, onigawara & wadou; front half lifted away leaving elegant perimeter rafters/beams & eaves!
 * - Copper rain chain + water-filled stone basin, hanging dried persimmons, glass wind chime,
 *   brass telescope on tripod, half-rolled bamboo blind, oiled-paper umbrella, chestnut & pinecone basket.
 */
export function buildAtelier(textures) {
  const group = new THREE.Group();
  group.name = 'AtelierArchitecture';
  const rng = createRng(404);

  const { xMin, xMax, zMin, zMax, cx, cz, width, depth, floorY, eaveY, ridgeY, engawaFrontZ, engawaRightX, stepX, stepWidth } = ATELIER;

  const woodDark = createToonMaterial({ map: textures.woodDark, rimStrength: 0.16, shadowStrength: 0.34 });
  const woodMid = createToonMaterial({ map: textures.woodMid, rimStrength: 0.18, shadowStrength: 0.32 });
  const woodEngawa = createToonMaterial({
    map: textures.woodEngawa,
    rimStrength: 0.24,
    specStrength: 0.38, // rubbed-glossy polished engawa planks!
    specPower: 30,
    specColor: 0xfff0d2,
    caustics: true,
  });
  const woodCeiling = createToonMaterial({
    map: textures.woodDark,
    rimStrength: 0.10,
    shadowStrength: 0.36,
    caustics: true, // swaying pond caustic shimmer reflected onto atelier ceiling!
  });
  const plasterMat = createToonMaterial({ map: textures.plaster, rimStrength: 0.14, shadowStrength: 0.32, gradient: '3' });
  const tatamiMat = createToonMaterial({ map: textures.tatami, rimStrength: 0.10, shadowStrength: 0.30, gradient: 'soft' });
  const roofMat = createToonMaterial({
    map: textures.roofTile,
    rimStrength: 0.26,
    specStrength: 0.42, // glazed ceramic kawara sheen
    specPower: 26,
    specColor: 0xdde9ff,
    side: THREE.DoubleSide,
  });
  const roofTrimMat = getSolidToon(0x2f3542, { rimStrength: 0.22, specStrength: 0.30 });
  const brassMat = getSolidToon(PALETTE.brassBright, { rimStrength: 0.40, specStrength: 0.62, specPower: 34 });
  const washiMat = createToonMaterial({
    color: 0xfff7e4,
    emissive: 0xffd78c,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.90,
    translucency: 0.45,
    translucencyColor: 0xffe4a8,
    side: THREE.DoubleSide,
    rimStrength: 0.18,
  });
  // Fast crisp anime translucent glass pane (no heavy PBR clearcoat/IBL cost!)
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0xcbe9ff,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // ---------------------------------------------------------------------------
  // 1. Raised Wooden Deck Platform + Tatami Floor + L-Shaped Polished Engawa
  // ---------------------------------------------------------------------------
  // Sub-floor structural timber skirt
  const totW = engawaRightX - xMin + 0.16; // ~7.96
  const totD = engawaFrontZ - zMin + 0.16; // ~8.11
  const totCx = (xMin + engawaRightX) * 0.5;
  const totCz = (zMin + engawaFrontZ) * 0.5;
  group.add(makeMesh(new THREE.BoxGeometry(totW, 0.22, totD), woodDark, {
    pos: [totCx, floorY - 0.14, totCz],
    outline: 0.018,
    name: 'AtelierPlatformBase',
  }));
  // Glossy wooden engawa deck covering front & right L-veranda
  const engFDepth = engawaFrontZ - zMax; // 1.55
  group.add(makeMesh(new THREE.BoxGeometry(totW - 0.04, 0.08, engFDepth + 0.08), woodEngawa, {
    pos: [totCx, floorY - 0.02, zMax + engFDepth * 0.5],
    outline: 0.014,
  }));
  const engRWidth = engawaRightX - xMax; // 1.40
  group.add(makeMesh(new THREE.BoxGeometry(engRWidth + 0.08, 0.08, depth + 0.08), woodEngawa, {
    pos: [xMax + engRWidth * 0.5, floorY - 0.02, cz],
    outline: 0.014,
  }));
  // 8-mat tatami interior floor (raised +0.04 above engawa edge)
  group.add(makeMesh(new THREE.BoxGeometry(width, 0.08, depth), tatamiMat, {
    pos: [cx, floorY + 0.02, cz],
    cast: false,
    receive: true,
    name: 'TatamiFloor',
  }));

  // Front wooden entrance steps + flat stepping stone + pair of waiting slippers!
  const nSteps = 5;
  const stepRun = 0.26;
  const stepRise = (floorY - 0.04) / (nSteps + 1);
  for (let i = 0; i < nSteps; i++) {
    const sy = floorY - (i + 1) * stepRise;
    const sz = engawaFrontZ + 0.14 + i * stepRun;
    group.add(makeMesh(new THREE.BoxGeometry(stepWidth, 0.09, 0.28), woodEngawa, {
      pos: [stepX, sy, sz],
      outline: 0.012,
    }));
  }
  // Side wooden step stringers
  for (const s of [-1, 1]) {
    group.add(makeMesh(new THREE.BoxGeometry(0.10, 0.22, nSteps * stepRun + 0.35), woodDark, {
      pos: [stepX + s * (stepWidth * 0.5 - 0.05), floorY * 0.45, engawaFrontZ + (nSteps * stepRun) * 0.52],
      rot: [0.82, 0, 0],
      outline: 0.012,
    }));
  }
  // Flat natural stepping stone (*kutsunugi-ishi*) at bottom of steps
  const stoneMat = createToonMaterial({ map: textures.stone, color: 0xcfc9bf, rimStrength: 0.18 });
  const kutsunugiZ = engawaFrontZ + nSteps * stepRun + 0.40;
  group.add(makeMesh(new THREE.BoxGeometry(1.18, 0.14, 0.58), stoneMat, {
    pos: [stepX, 0.07, kutsunugiZ],
    outline: 0.012,
  }));
  // Neat pair of warm woven slippers (owner just stepped away!)
  const slipMat = getSolidToon(0x8c4a32, { rimStrength: 0.24 });
  const slipStrap = getSolidToon(0xe6d4b5);
  for (const s of [-1, 1]) {
    const sx = stepX + s * 0.12;
    group.add(makeMesh(new THREE.CapsuleGeometry(0.065, 0.16, 4, 7), slipMat, {
      pos: [sx, 0.16, kutsunugiZ + 0.02],
      rot: [Math.PI / 2, 0, s * 0.08],
      scale: [1, 1, 0.38],
      outline: 0.007,
    }));
    group.add(makeMesh(new THREE.BoxGeometry(0.11, 0.03, 0.08), slipStrap, { pos: [sx, 0.185, kutsunugiZ - 0.02] }));
  }

  // ---------------------------------------------------------------------------
  // 2. Main Timber Posts, Cutaway Walls, Tokonoma & Round Window
  // ---------------------------------------------------------------------------
  const wallH = eaveY - floorY; // 3.05
  const postGeo = new THREE.BoxGeometry(0.18, wallH, 0.18);
  // Corner & structural posts (keeping front-center & left cutaway wide open!)
  const posts = [
    [xMin, zMin], [xMax, zMin], [xMax, zMax],
    [xMin, zMax], // front-left stub post
    [-7.85, zMin], [-5.65, zMin], // tokonoma frame posts
    [xMin, -4.95], // left wall cutaway transition post
  ];
  for (const [px, pz] of posts) {
    // Keep front-left corner post slightly lower or slim? Full slim post frames the flower stall & roof cleanly without hiding interior!
    group.add(makeMesh(postGeo, woodDark, { pos: [px, floorY + wallH * 0.5, pz], outline: 0.015 }));
  }
  // Slender engawa corner eave support posts (front-right & back-right)
  group.add(makeMesh(new THREE.BoxGeometry(0.15, wallH, 0.15), woodDark, { pos: [engawaRightX - 0.08, floorY + wallH * 0.5, zMin], outline: 0.013 }));
  group.add(makeMesh(new THREE.BoxGeometry(0.15, wallH, 0.15), woodDark, { pos: [engawaRightX - 0.08, floorY + wallH * 0.5, engawaFrontZ - 0.08], outline: 0.013 }));
  group.add(makeMesh(new THREE.BoxGeometry(0.15, wallH, 0.15), woodDark, { pos: [xMin, floorY + wallH * 0.5, engawaFrontZ - 0.08], outline: 0.013 }));

  // Back wall (Z = zMin = -7.4): white shikkui plaster with dark wainscot & timber dado, recessed tokonoma in center!
  const backWainscotH = 0.85;
  group.add(makeMesh(new THREE.BoxGeometry(width + 0.16, wallH, 0.16), plasterMat, {
    pos: [cx, floorY + wallH * 0.5, zMin],
    outline: 0.016,
  }));
  // Dark wood exterior clapboard & interior dado rail along back wall
  group.add(makeMesh(new THREE.BoxGeometry(width + 0.22, backWainscotH, 0.20), woodDark, {
    pos: [cx, floorY + backWainscotH * 0.5, zMin],
    outline: 0.012,
  }));
  // Subtle cream-tinted slightly recessed tokonoma alcove panel (X in [-7.8, -5.7])
  group.add(makeMesh(new THREE.BoxGeometry(2.05, 0.14, 0.58), woodDark, { pos: [-6.75, floorY + 0.11, zMin + 0.30], outline: 0.012 }));
  group.add(makeMesh(new THREE.BoxGeometry(2.02, wallH - 0.45, 0.04), getSolidToon(0xdfd3bc, { rimStrength: 0.08 }), { pos: [-6.75, floorY + 1.48, zMin + 0.10] }));
  // Decorative tokonoma cross-beam (*otoshi-gake*)
  group.add(makeMesh(new THREE.BoxGeometry(2.22, 0.14, 0.16), woodMid, { pos: [-6.75, floorY + 2.48, zMin + 0.52], outline: 0.012 }));

  // Left wall (X = xMin = -10.4): stepped architectural cutaway!
  // Full height on back segment Z in [-7.4, -4.95] (backing bookshelf, sideboard & star charts)
  const lwBackD = -4.95 - zMin; // 2.45
  group.add(makeMesh(new THREE.BoxGeometry(0.16, wallH, lwBackD), plasterMat, {
    pos: [xMin, floorY + wallH * 0.5, zMin + lwBackD * 0.5],
    outline: 0.016,
  }));
  group.add(makeMesh(new THREE.BoxGeometry(0.20, backWainscotH, lwBackD + 0.04), woodDark, {
    pos: [xMin, floorY + backWainscotH * 0.5, zMin + lwBackD * 0.5],
  }));
  // Clean low cutaway sill on front-left segment Z in [-4.95, -1.0] (height 0.46 so tea area & cat are 100% visible!)
  const lwFrontD = zMax - (-4.95); // 3.95
  group.add(makeMesh(new THREE.BoxGeometry(0.18, 0.46, lwFrontD), woodDark, {
    pos: [xMin, floorY + 0.23, -4.95 + lwFrontD * 0.5],
    outline: 0.016,
  }));
  // Crisp pale cutaway plaster cap strip along the sliced edge (model-house charm!)
  group.add(makeMesh(new THREE.BoxGeometry(0.19, 0.05, lwFrontD), getSolidToon(0xefe6d5), { pos: [xMin, floorY + 0.47, -4.95 + lwFrontD * 0.5] }));

  // Right wall (X = xMax = -4.0): back segment Z in [-7.4, -3.15] features the iconic CIRCULAR WINDOW framing the ginkgo!
  const rwBackD = -3.15 - zMin; // 4.25
  const rwShape = new THREE.Shape();
  rwShape.moveTo(0, 0);
  rwShape.lineTo(rwBackD, 0);
  rwShape.lineTo(rwBackD, wallH);
  rwShape.lineTo(0, wallH);
  rwShape.closePath();
  const winLocalX = 2.15; // corresponds to Z = -7.4 + 2.15 = -5.25 (lined up straight with ginkgo at Z = -5.15!)
  const winLocalY = 1.62; // Y = 3.27
  const winR = 0.94;
  const winHole = new THREE.Path();
  winHole.absarc(winLocalX, winLocalY, winR, 0, Math.PI * 2, true);
  rwShape.holes.push(winHole);
  const rwGeo = new THREE.ExtrudeGeometry(rwShape, { depth: 0.16, bevelEnabled: false, curveSegments: 28 });
  // Map local +x -> +z, local +y -> +y, local +z -> +x
  rwGeo.rotateY(-Math.PI / 2);
  group.add(makeMesh(rwGeo, plasterMat, { pos: [xMax + 0.08, floorY, zMin], outline: 0.015, name: 'RightWallRoundWindow' }));
  // Dark wooden circular window ring frame + delicate vertical bamboo bars
  const winWorldZ = zMin + winLocalX;
  const winWorldY = floorY + winLocalY;
  group.add(makeMesh(new THREE.TorusGeometry(winR, 0.075, 8, 32), woodDark, {
    pos: [xMax, winWorldY, winWorldZ],
    rot: [0, Math.PI / 2, 0],
    outline: 0.012,
  }));
  // Delicate lattice crossbars inside round window (leaving wide golden view of ginkgo)
  const bambooBar = getSolidToon(0x7c5a38);
  for (const off of [-0.46, 0, 0.46]) {
    const h = 2 * Math.sqrt(Math.max(0.01, winR * winR - off * off));
    group.add(makeMesh(new THREE.CylinderGeometry(0.014, 0.014, h, 5), bambooBar, {
      pos: [xMax, winWorldY, winWorldZ + off],
    }));
  }
  group.add(makeMesh(new THREE.CylinderGeometry(0.016, 0.016, winR * 2, 5), bambooBar, {
    pos: [xMax, winWorldY, winWorldZ],
    rot: [Math.PI / 2, 0, 0],
  }));
  // Interior wooden windowsill ledge under the round window
  group.add(makeMesh(new THREE.BoxGeometry(0.42, 0.08, 2.0), woodMid, {
    pos: [xMax - 0.18, floorY + 0.56, winWorldZ],
    outline: 0.01,
  }));

  // Helper: build one lattice glass/washi sliding shoji door panel
  const doorH = 2.28;
  function makeLatticeDoor(w, h, withWashiBottom = true, withGlass = true) {
    const dg = new THREE.Group();
    const f = 0.055;
    dg.add(makeMesh(new THREE.BoxGeometry(w, f, 0.05), woodMid, { pos: [0, h - f * 0.5, 0], outline: 0.008 }));
    dg.add(makeMesh(new THREE.BoxGeometry(w, f, 0.05), woodMid, { pos: [0, f * 0.5, 0], outline: 0.008 }));
    dg.add(makeMesh(new THREE.BoxGeometry(f, h, 0.05), woodMid, { pos: [-w * 0.5 + f * 0.5, h * 0.5, 0], outline: 0.008 }));
    dg.add(makeMesh(new THREE.BoxGeometry(f, h, 0.05), woodMid, { pos: [w * 0.5 - f * 0.5, h * 0.5, 0], outline: 0.008 }));
    if (withWashiBottom) {
      dg.add(makeMesh(new THREE.BoxGeometry(w - f * 2, 0.42, 0.03), woodDark, { pos: [0, 0.24, 0] }));
    }
    if (withGlass) {
      const gp = new THREE.Mesh(new THREE.PlaneGeometry(w - f * 2, h - (withWashiBottom ? 0.5 : 0.1)), glassMat);
      gp.position.set(0, withWashiBottom ? h * 0.5 + 0.2 : h * 0.5, 0);
      gp.renderOrder = 5;
      dg.add(gp);
    }
    // Fine vertical & horizontal kumiko lattice bars
    const cols = Math.max(2, Math.round(w / 0.32));
    for (let i = 1; i < cols; i++) {
      dg.add(makeMesh(new THREE.BoxGeometry(0.018, h - 0.1, 0.03), woodMid, { pos: [-w * 0.5 + (i / cols) * w, h * 0.5, 0], cast: false }));
    }
    for (let y = 0.65; y < h - 0.1; y += 0.38) {
      dg.add(makeMesh(new THREE.BoxGeometry(w - 0.08, 0.018, 0.03), woodMid, { pos: [0, y, 0], cast: false }));
    }
    return dg;
  }

  // Front wall (Z = zMax = -1.0): full row of sliding lattice glass doors!
  // Left pair closed behind the flower stall (X in [-10.3, -7.85]) — flowers reflect right in the glass!
  const fd1 = makeLatticeDoor(1.22, doorH, true, true);
  fd1.position.set(-9.68, floorY + 0.04, zMax);
  const fd2 = makeLatticeDoor(1.22, doorH, true, true);
  fd2.position.set(-8.46, floorY + 0.04, zMax - 0.06);
  group.add(fd1, fd2);
  // Subtle washi accent screen slightly slid open on far right (leaving X in [-7.85, -4.35] WIDE OPEN!)
  const fd3 = makeLatticeDoor(0.85, doorH, true, true);
  fd3.position.set(-8.02, floorY + 0.04, zMax + 0.05);
  group.add(fd3);
  // Right wall front segment (Z in [-3.15, -1.0]): single slid-open lattice glass door tucked back so torii<->orrery sightline is wide open!
  const rd1 = makeLatticeDoor(0.95, doorH, true, true);
  rd1.rotation.y = Math.PI / 2;
  rd1.position.set(xMax - 0.05, floorY + 0.04, -2.65);
  group.add(rd1);

  // Horizontal transom beam (*kamoi*) + delicate *ranma* fine-grid openwork above the front doors!
  group.add(makeMesh(new THREE.BoxGeometry(width + 0.2, 0.14, 0.16), woodDark, { pos: [cx, floorY + doorH + 0.10, zMax], outline: 0.012 }));
  group.add(makeMesh(new THREE.BoxGeometry(width + 0.2, 0.14, 0.16), woodDark, { pos: [cx, eaveY - 0.06, zMax], outline: 0.012 }));
  const ranmaY = floorY + doorH + 0.42;
  const ranmaH = eaveY - floorY - doorH - 0.28;
  group.add(makeMesh(new THREE.PlaneGeometry(width - 0.2, ranmaH), washiMat, { pos: [cx, ranmaY, zMax], cast: false }));
  for (let x = xMin + 0.2; x < xMax - 0.1; x += 0.24) {
    group.add(makeMesh(new THREE.BoxGeometry(0.016, ranmaH, 0.025), woodMid, { pos: [x, ranmaY, zMax + 0.01], cast: false }));
  }
  // Right side top beam above engawa & open glass door
  group.add(makeMesh(new THREE.BoxGeometry(0.16, 0.16, depth + 0.2), woodDark, { pos: [xMax, eaveY - 0.06, cz], outline: 0.012 }));
  group.add(makeMesh(new THREE.BoxGeometry(0.14, 0.14, totD), woodDark, { pos: [engawaRightX - 0.08, eaveY - 0.06, totCz], outline: 0.012 }));
  group.add(makeMesh(new THREE.BoxGeometry(totW, 0.14, 0.14), woodDark, { pos: [totCx, eaveY - 0.06, engawaFrontZ - 0.08], outline: 0.012 }));

  // ---------------------------------------------------------------------------
  // 3. Exposed Dark Timber Ceiling Beams & Cutaway Kawara Tiled Roof w/ Circular Skylight
  // ---------------------------------------------------------------------------
  // Main horizontal tie beams spanning the atelier (spaced nicely so they frame, never block, the interior!)
  for (const bx of [xMin + 0.12, -8.35, -5.65, xMax - 0.08]) {
    group.add(makeMesh(new THREE.BoxGeometry(0.16, 0.18, depth), woodCeiling, { pos: [bx, eaveY - 0.08, cz], outline: 0.012 }));
  }
  // Ridge beam running east-west at Z = cz = -4.2, Y = ridgeY = 6.60
  const roofSpanX = engawaRightX - xMin + 1.15; // generous overhanging eaves
  const roofCx = (xMin + engawaRightX) * 0.5;
  group.add(makeMesh(new THREE.BoxGeometry(roofSpanX, 0.24, 0.24), roofTrimMat, { pos: [roofCx, ridgeY + 0.05, cz], outline: 0.016 }));
  // Decorative *onigawara* ridge end tiles at left & right tips
  for (const s of [-1, 1]) {
    group.add(makeMesh(new THREE.CylinderGeometry(0.22, 0.26, 0.24, 8), roofTrimMat, {
      pos: [roofCx + s * (roofSpanX * 0.5 + 0.06), ridgeY + 0.12, cz],
      rot: [0, 0, Math.PI / 2],
      outline: 0.014,
    }));
  }

  // Gable triangle plaster wall on right side (X = xMax = -4.0) — back half intact, front half cut away!
  const gShape = new THREE.Shape();
  gShape.moveTo(0, 0);
  gShape.lineTo(cz - zMin, 0);
  gShape.lineTo(cz - zMin, ridgeY - eaveY);
  gShape.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.14, bevelEnabled: false });
  gGeo.rotateY(-Math.PI / 2);
  group.add(makeMesh(gGeo, plasterMat, { pos: [xMax + 0.07, eaveY, zMin], outline: 0.014 }));

  // Intact BACK roof slope (from ridge at Z = -4.2 sloping down to Z = -8.25) with CIRCULAR SKYLIGHT hole!
  const slopeRun = 4.05;
  const slopeRise = ridgeY - eaveY + 0.28; // 2.18
  const slopeLen = Math.hypot(slopeRun, slopeRise);
  const slopeAngle = Math.atan2(slopeRise, slopeRun); // ~0.494 rad

  const backRoofShape = new THREE.Shape();
  backRoofShape.moveTo(-roofSpanX * 0.5, 0);
  backRoofShape.lineTo(roofSpanX * 0.5, 0);
  backRoofShape.lineTo(roofSpanX * 0.5, slopeLen);
  backRoofShape.lineTo(-roofSpanX * 0.5, slopeLen);
  backRoofShape.closePath();

  // Circular skylight centered right above the orrery!
  const skyLocalX = ATELIER.skylightX - roofCx;
  const skyLocalY = slopeLen * 0.62;
  const skyR = 0.88;
  const skyHole = new THREE.Path();
  skyHole.absarc(skyLocalX, skyLocalY, skyR, 0, Math.PI * 2, true);
  backRoofShape.holes.push(skyHole);

  const brGeo = new THREE.ExtrudeGeometry(backRoofShape, { depth: 0.18, bevelEnabled: false, curveSegments: 28 });
  // Normalize UVs so kawara tiles repeat crisply across the extruded roof slope
  const brPos = brGeo.attributes.position;
  const brUv = new Float32Array(brPos.count * 2);
  for (let i = 0; i < brPos.count; i++) {
    brUv[i * 2] = (brPos.getX(i) + roofSpanX * 0.5) / roofSpanX;
    brUv[i * 2 + 1] = brPos.getY(i) / slopeLen;
  }
  brGeo.setAttribute('uv', new THREE.BufferAttribute(brUv, 2));

  const backRoofPivot = new THREE.Group();
  backRoofPivot.position.set(roofCx, ridgeY - slopeRise, cz - slopeRun);
  backRoofPivot.rotation.x = Math.PI / 2 - slopeAngle;
  backRoofPivot.add(makeMesh(brGeo, roofMat, { pos: [0, 0, -0.18], outline: 0.018, name: 'BackRoofSlope' }));
  // Warm timber skylight bezel + crisp brass inner trim + luminous glass pane!
  backRoofPivot.add(makeMesh(new THREE.TorusGeometry(skyR, 0.095, 8, 28), woodDark, { pos: [skyLocalX, skyLocalY, -0.16], outline: 0.012 }));
  backRoofPivot.add(makeMesh(new THREE.TorusGeometry(skyR - 0.09, 0.028, 6, 28), brassMat, { pos: [skyLocalX, skyLocalY, -0.18] }));
  const skyPane = new THREE.Mesh(new THREE.CircleGeometry(skyR - 0.08, 24), glassMat);
  skyPane.position.set(skyLocalX, skyLocalY, -0.14);
  backRoofPivot.add(skyPane);
  // Subtle underside wood sheathing with pool caustic bounce
  const underRoof = new THREE.Mesh(new THREE.ShapeGeometry(backRoofShape, 24), woodCeiling);
  underRoof.position.z = 0.01;
  underRoof.receiveShadow = true;
  backRoofPivot.add(underRoof);
  // Round *wadou* eaves tiles along the back lower edge
  for (let x = -roofSpanX * 0.5 + 0.2; x <= roofSpanX * 0.5 - 0.2; x += 0.42) {
    backRoofPivot.add(makeMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 7), roofTrimMat, { pos: [x, 0.02, -0.10] }));
  }
  group.add(backRoofPivot);

  // Sculptural CUTAWAY front roof framing (open so the entire interior is crystal clear from the default view!):
  // Keep a partial curved tiled roof strip over the far-right engawa & front-left eave overhang + exposed timber rafters!
  const frontRun = engawaFrontZ + 0.55 - cz; // 5.3
  const frontRise = ridgeY - (eaveY - 0.35); // 2.25
  const frontLen = Math.hypot(frontRun, frontRise);
  const frontAngle = Math.atan2(frontRise, frontRun);
  // Exposed slim dark timber rafters on the outer edges only (leaving central X in [-9.4, -3.5] completely open!)
  for (const rx of [xMin - 0.2, xMin + 0.55, engawaRightX - 0.25, engawaRightX + 0.35]) {
    const rLen = (rx < -9.5 || rx > -3.0) ? frontLen : frontLen * 0.38;
    const rafter = makeMesh(new THREE.BoxGeometry(0.10, 0.12, rLen), woodMid, {
      pos: [rx, ridgeY - (rLen / frontLen) * frontRise * 0.5, cz + (rLen / frontLen) * frontRun * 0.5],
      rot: [frontAngle, 0, 0],
      outline: 0.009,
    });
    group.add(rafter);
  }
  // Split cutaway front tiled eave canopy: shelters the left flower stall & right engawa corner,
  // leaving the center open so the glowing orrery reads wide open in the default panorama!
  const eaveCanopyMat = roofMat;
  const frontEaveZ = engawaFrontZ + 0.32;
  const leftEaveW = 3.15;
  const leftEaveCx = roofCx - roofSpanX * 0.5 + leftEaveW * 0.5;
  const rightEaveW = 2.65;
  const rightEaveCx = roofCx + roofSpanX * 0.5 - rightEaveW * 0.5;
  group.add(makeMesh(new THREE.BoxGeometry(leftEaveW, 0.12, 0.88), eaveCanopyMat, {
    pos: [leftEaveCx, eaveY - 0.16, frontEaveZ],
    rot: [0.32, 0, 0],
    outline: 0.015,
  }));
  group.add(makeMesh(new THREE.BoxGeometry(rightEaveW, 0.12, 0.88), eaveCanopyMat, {
    pos: [rightEaveCx, eaveY - 0.16, frontEaveZ],
    rot: [0.32, 0, 0],
    outline: 0.015,
  }));
  // Wadou decorative round eaves tiles along both cutaway front eave segments
  for (let x = roofCx - roofSpanX * 0.5 + 0.2; x <= roofCx + roofSpanX * 0.5 - 0.2; x += 0.42) {
    if (x > leftEaveCx + leftEaveW * 0.5 - 0.05 && x < rightEaveCx - rightEaveW * 0.5 + 0.05) continue;
    group.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 7), roofTrimMat, {
      pos: [x, eaveY - 0.28, frontEaveZ + 0.42],
      rot: [Math.PI / 2, 0, 0],
    }));
  }
  // Small triangular cutaway tile cap over the far-right engawa slope (gives rich complete-house silhouette!)
  group.add(makeMesh(new THREE.BoxGeometry(1.18, 0.14, frontLen), eaveCanopyMat, {
    pos: [engawaRightX + 0.06, (ridgeY + eaveY - 0.32) * 0.5, (cz + frontEaveZ + 0.12) * 0.5],
    rot: [frontAngle, 0, 0],
    outline: 0.016,
  }));

  // ---------------------------------------------------------------------------
  // 4. Exterior Eave & Engawa Details (rain chain, persimmons, wind chime, telescope, umbrella, basket)
  // ---------------------------------------------------------------------------
  const swayingProps = [];

  // Copper rain chain (*kusari-doi*) hanging from the front-right eave corner into a mossy water stone basin!
  const rcX = engawaRightX + 0.48;
  const rcZ = frontEaveZ + 0.22;
  const copperMat = getSolidToon(0xb86d42, { rimStrength: 0.35, specStrength: 0.45, specPower: 30 });
  const rcGroup = new THREE.Group();
  rcGroup.position.set(rcX, eaveY - 0.32, rcZ);
  const cupGeo = new THREE.CylinderGeometry(0.085, 0.032, 0.13, 8, 1, true);
  for (let i = 0; i < 11; i++) {
    rcGroup.add(makeMesh(cupGeo, copperMat, { pos: [0, -0.18 - i * 0.34, 0], outline: 0.007 }));
    rcGroup.add(makeMesh(new THREE.TorusGeometry(0.04, 0.008, 4, 8), copperMat, { pos: [0, -0.35 - i * 0.34, 0], rot: [0, (i % 2) * 1.5, 0] }));
  }
  group.add(rcGroup);
  // Water-filled stone basin directly beneath the rain chain
  group.add(makeMesh(new THREE.CylinderGeometry(0.36, 0.32, 0.38, 10), stoneMat, { pos: [rcX, 0.20, rcZ], outline: 0.013 }));
  group.add(makeMesh(new THREE.CircleGeometry(0.27, 12), new THREE.MeshBasicMaterial({ color: 0x4bc0e6 }), { pos: [rcX, 0.395, rcZ], rot: [-Math.PI / 2, 0, 0], cast: false }));

  // Strings of drying orange persimmons (*hoshigaki*) hanging under the right front eave & beam!
  const persMat = getSolidToon(0xe8641c, { rimStrength: 0.34, specStrength: 0.16 });
  const stringMat = getSolidToon(0xdcc99c);
  for (let i = 0; i < 6; i++) {
    const px = -4.55 + i * 0.38;
    const pz = frontEaveZ + 0.10;
    const pg = new THREE.Group();
    pg.position.set(px, eaveY - 0.28, pz);
    const len = 0.72 + (i % 3) * 0.20;
    pg.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.008, len, 4), stringMat, { pos: [0, -len * 0.5, 0] }));
    for (let k = 0; k < 4; k++) {
      pg.add(makeMesh(new THREE.SphereGeometry(0.068, 8, 6), persMat, {
        pos: [0, -0.18 - k * 0.165, 0],
        scale: [1.0, 1.18, 1.0],
        outline: 0.008,
      }));
    }
    group.add(pg);
    swayingProps.push({ obj: pg, baseRotZ: 0, amp: 0.045, freq: 1.6, phase: i * 0.9, gustMult: 4.5, x: px, z: pz });
  }

  // Delicate glass wind chime (*furin*) with fluttering red-cream tanzaku paper strip!
  const furin = new THREE.Group();
  furin.position.set(-4.95, eaveY - 0.12, engawaFrontZ - 0.04);
  furin.add(makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 4), stringMat, { pos: [0, -0.11, 0] }));
  furin.add(makeMesh(new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.75), new THREE.MeshBasicMaterial({ color: 0x9ce2ff, transparent: true, opacity: 0.72 }), { pos: [0, -0.26, 0] }));
  furin.add(makeMesh(new THREE.BoxGeometry(0.065, 0.26, 0.006), getSolidToon(0xf7e8c8, { side: THREE.DoubleSide }), { pos: [0, -0.49, 0] }));
  furin.add(makeMesh(new THREE.BoxGeometry(0.066, 0.06, 0.008), getSolidToon(PALETTE.vermilionBright), { pos: [0, -0.59, 0] }));
  group.add(furin);
  swayingProps.push({ obj: furin, baseRotZ: 0, amp: 0.08, freq: 2.3, phase: 0.4, gustMult: 7.0, x: -5.95, z: frontEaveZ });

  // Brass telescope on a wooden tripod standing on the front-right engawa pointing up at the sky!
  const scope = new THREE.Group();
  scope.position.set(-3.35, floorY + 0.02, -0.15);
  scope.rotation.y = 0.62;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    // Legs meet neatly at the brass mount head (y=1.08) and splay gracefully onto the engawa floor (y=0)!
    const va = new THREE.Vector3(Math.cos(a) * 0.36, 0.0, Math.sin(a) * 0.36);
    const vb = new THREE.Vector3(Math.cos(a) * 0.03, 1.06, Math.sin(a) * 0.03);
    const leg = makeMesh(new THREE.CylinderGeometry(0.02, 0.014, va.distanceTo(vb), 6), woodDark, { outline: 0.007 });
    leg.position.copy(va).lerp(vb, 0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    scope.add(leg);
  }
  scope.add(makeMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.10, 8), brassMat, { pos: [0, 1.08, 0], outline: 0.008 }));
  const tubeG = new THREE.Group();
  tubeG.position.set(0, 1.16, 0);
  tubeG.rotation.x = -0.68; // aimed upward toward the sky!
  tubeG.add(makeMesh(new THREE.CylinderGeometry(0.075, 0.052, 0.96, 12), brassMat, { pos: [0, 0, 0.10], rot: [Math.PI / 2, 0, 0], outline: 0.01 }));
  tubeG.add(makeMesh(new THREE.CylinderGeometry(0.092, 0.078, 0.18, 12), brassMat, { pos: [0, 0, 0.60], rot: [Math.PI / 2, 0, 0], outline: 0.009 }));
  tubeG.add(makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), woodDark, { pos: [0, 0, -0.44], rot: [Math.PI / 2, 0, 0] }));
  tubeG.add(makeMesh(new THREE.CircleGeometry(0.08, 12), new THREE.MeshBasicMaterial({ color: 0x9ce2ff }), { pos: [0, 0, 0.695] }));
  scope.add(tubeG);
  group.add(scope);

  // Half-rolled bamboo blind (*sudare*) tucked near the right engawa eave
  const bambooMat = getSolidToon(0xb89a5c, { rimStrength: 0.2 });
  group.add(makeMesh(new THREE.CylinderGeometry(0.085, 0.085, 1.85, 10), bambooMat, {
    pos: [engawaRightX - 0.18, eaveY - 0.52, -5.05],
    rot: [Math.PI / 2, 0, 0],
    outline: 0.01,
  }));
  group.add(makeMesh(new THREE.BoxGeometry(0.03, 0.42, 1.82), bambooMat, {
    pos: [engawaRightX - 0.18, eaveY - 0.30, -5.05],
  }));

  // Oiled-paper umbrella (*wagasa*, folded) leaning against the right wall corner post
  const foldUmb = new THREE.Group();
  foldUmb.position.set(-3.72, floorY + 0.04, -3.32);
  foldUmb.rotation.set(0.12, 0.2, -0.18);
  foldUmb.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 1.28, 6), bambooMat, { pos: [0, 0.64, 0] }));
  foldUmb.add(makeMesh(new THREE.ConeGeometry(0.095, 0.88, 10), getSolidToon(0xc83e2b, { rimStrength: 0.28 }), { pos: [0, 0.80, 0], outline: 0.008 }));
  group.add(foldUmb);

  // Woven bamboo basket filled with shiny chestnuts & pinecones on the front-right engawa!
  const basket = new THREE.Group();
  basket.position.set(-3.65, floorY + 0.04, -1.18);
  basket.add(makeMesh(new THREE.CylinderGeometry(0.24, 0.17, 0.20, 10), bambooMat, { pos: [0, 0.10, 0], outline: 0.01 }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    basket.add(makeMesh(new THREE.SphereGeometry(0.055, 7, 6), getSolidToon(i % 2 === 0 ? 0x5c2b16 : 0x734424, { specStrength: 0.35 }), {
      pos: [Math.cos(a) * (i < 2 ? 0.04 : 0.11), 0.18 + (i < 2 ? 0.05 : 0.01), Math.sin(a) * (i < 2 ? 0.04 : 0.11)],
      scale: [1, i % 2 === 0 ? 0.85 : 1.35, 1],
    }));
  }
  group.add(basket);

  // Scattered autumn leaves resting softly on the back tiled roof & front eave
  const mLeafMat = createToonMaterial({ map: textures.mapleLeaf, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
  const gLeafMat = createToonMaterial({ map: textures.ginkgoLeaf, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
  for (let i = 0; i < 24; i++) {
    const lx = (rng() - 0.5) * (roofSpanX - 0.8);
    const ly = rng() * (slopeLen - 0.4) + 0.2;
    if (Math.hypot(lx - skyLocalX, ly - skyLocalY) < skyR + 0.25) continue;
    backRoofPivot.add(makeMesh(new THREE.PlaneGeometry(0.26, 0.26), i % 2 === 0 ? mLeafMat : gLeafMat, {
      pos: [lx, ly, -0.195],
      rot: [0, 0, rng() * 6.28],
      cast: false,
    }));
  }

  return { group, swayingProps, washiMat, glassMat };
}
