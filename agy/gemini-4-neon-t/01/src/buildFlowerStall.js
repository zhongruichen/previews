import * as THREE from 'three';
import { ATELIER, PALETTE, createRng } from './config.js';
import { createToonMaterial, getSolidToon, makeMesh } from './toon.js';

/**
 * Vibrant flower stall on the front-left engawa backing against the closed lattice glass doors (Section 6):
 * - Old wooden table with drawers
 * - Tall & short galvanized tin buckets + wooden crates
 * - Recognizable fresh cut flower bouquets in rich red, orange & blue-violet:
 *   roses, ranunculus, anemones (white petals + dark indigo center!), dahlias (spiky layered balls),
 *   cosmos (delicate 8-petal daisy blooms), chrysanthemums, and tall purple lavender spikes!
 * - Watering can, flower shears, twine spool, kraft wrapping paper roll, fallen petals
 * - Inverted dried flower bouquets hanging under the eave above
 * - Handwritten little wooden chalkboard sign ("本日の花 / 季節の切り花")
 * - Soft stylized reflection plane tucked right behind the glass pane so bouquets reflect crisply!
 */
export function buildFlowerStall(textures) {
  const group = new THREE.Group();
  group.name = 'FlowerStall';
  const rng = createRng(606);

  const fy = ATELIER.floorY + 0.02;
  const cx = -9.15;
  const cz = -0.45; // sits neatly on the front-left engawa right in front of the lattice glass at Z = -1.0!

  const woodOld = createToonMaterial({ map: textures.woodMid, rimStrength: 0.18 });
  const woodDark = createToonMaterial({ map: textures.woodDark, rimStrength: 0.16 });
  const tinMat = getSolidToon(0xbcc6cf, { rimStrength: 0.38, specStrength: 0.56, specPower: 30, specColor: 0xffffff });
  const stemMat = getSolidToon(0x3f7836, { rimStrength: 0.22 });
  const bouquets = []; // returned for subtle breeze & gust sway!

  // Old wooden workbench table with 3 front drawers
  const tw = 2.05, th = 0.78, td = 0.72;
  group.add(makeMesh(new THREE.BoxGeometry(tw, 0.06, td), woodOld, { pos: [cx, fy + th, cz], outline: 0.012 }));
  group.add(makeMesh(new THREE.BoxGeometry(tw - 0.08, 0.20, td - 0.08), woodDark, { pos: [cx, fy + th - 0.12, cz], outline: 0.01 }));
  for (let i = -1; i <= 1; i++) {
    group.add(makeMesh(new THREE.BoxGeometry(0.56, 0.15, 0.03), woodOld, { pos: [cx + i * 0.62, fy + th - 0.12, cz + td * 0.5 - 0.02], outline: 0.008 }));
    group.add(makeMesh(new THREE.SphereGeometry(0.022, 6, 5), getSolidToon(PALETTE.brassBright), { pos: [cx + i * 0.62, fy + th - 0.12, cz + td * 0.5 + 0.01] }));
  }
  for (const sx of [-tw * 0.44, tw * 0.44]) {
    for (const sz of [-td * 0.40, td * 0.40]) {
      group.add(makeMesh(new THREE.BoxGeometry(0.075, th - 0.02, 0.075), woodDark, { pos: [cx + sx, fy + th * 0.5, cz + sz], outline: 0.009 }));
    }
  }
  // Low wooden shelf stretcher beneath table
  group.add(makeMesh(new THREE.BoxGeometry(tw - 0.18, 0.045, td - 0.18), woodOld, { pos: [cx, fy + 0.16, cz] }));

  // Helper: galvanized tin bucket
  function makeBucket(x, y, z, rTop, rBot, h) {
    const bg = new THREE.Group();
    bg.position.set(x, y, z);
    bg.add(makeMesh(new THREE.CylinderGeometry(rTop, rBot, h, 12), tinMat, { pos: [0, h * 0.5, 0], outline: 0.01 }));
    bg.add(makeMesh(new THREE.TorusGeometry(rTop, 0.012, 5, 14), getSolidToon(0x8e99a3), { pos: [0, h, 0], rot: [Math.PI / 2, 0, 0] }));
    bg.add(makeMesh(new THREE.CircleGeometry(rTop * 0.92, 10), getSolidToon(0x28472e), { pos: [0, h - 0.01, 0], rot: [-Math.PI / 2, 0, 0] }));
    group.add(bg);
    return bg;
  }

  // Distinct recognizable flower builders!
  function buildRoseHead(col) {
    const g = new THREE.Group();
    const m = getSolidToon(col, { rimStrength: 0.34, specStrength: 0.12 });
    const mDark = getSolidToon(new THREE.Color(col).multiplyScalar(0.75).getHex(), { rimStrength: 0.25 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), mDark));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.add(makeMesh(new THREE.SphereGeometry(0.036, 6, 5), m, { pos: [Math.cos(a) * 0.038, 0.005, Math.sin(a) * 0.038], scale: [1.1, 1.0, 0.55], rot: [0, -a, 0.3] }));
    }
    return g;
  }
  function buildRanunculusHead(col) {
    const g = new THREE.Group();
    const m = getSolidToon(col, { rimStrength: 0.35 });
    g.add(makeMesh(new THREE.SphereGeometry(0.056, 9, 7), m, { scale: [1.12, 0.78, 1.12], outline: 0.006 }));
    g.add(makeMesh(new THREE.SphereGeometry(0.028, 7, 5), getSolidToon(new THREE.Color(col).offsetHSL(0, 0.05, -0.15).getHex()), { pos: [0, 0.025, 0] }));
    return g;
  }
  function buildAnemoneHead(petalCol) {
    const g = new THREE.Group();
    const pm = getSolidToon(petalCol, { side: THREE.DoubleSide, rimStrength: 0.34 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(makeMesh(new THREE.SphereGeometry(0.038, 6, 5), pm, { pos: [Math.cos(a) * 0.048, 0, Math.sin(a) * 0.048], scale: [1.1, 0.25, 0.85], rot: [0, -a, 0.22] }));
    }
    // Signature dark indigo-black velvet center of Japanese anemone!
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), getSolidToon(0x1b1c36)));
    return g;
  }
  function buildDahliaHead(col) {
    // Lush layered spiky multi-petal Japanese dahlia / chrysanthemum head!
    const g = new THREE.Group();
    const m = getSolidToon(col, { rimStrength: 0.36 });
    const mHi = getSolidToon(new THREE.Color(col).offsetHSL(0, 0, 0.10).getHex(), { rimStrength: 0.36 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(makeMesh(new THREE.ConeGeometry(0.022, 0.068, 4), m, {
        pos: [Math.cos(a) * 0.036, 0.0, Math.sin(a) * 0.036],
        rot: [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25],
      }));
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      g.add(makeMesh(new THREE.ConeGeometry(0.018, 0.052, 4), mHi, {
        pos: [Math.cos(a) * 0.020, 0.024, Math.sin(a) * 0.020],
        rot: [Math.sin(a) * 0.68, 0, -Math.cos(a) * 0.68],
      }));
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 5), mHi));
    return g;
  }
  function buildCosmosHead(col) {
    const g = new THREE.Group();
    const pm = getSolidToon(col, { side: THREE.DoubleSide, rimStrength: 0.32 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(makeMesh(new THREE.BoxGeometry(0.052, 0.008, 0.022), pm, { pos: [Math.cos(a) * 0.042, 0, Math.sin(a) * 0.042], rot: [0, -a, 0.1] }));
    }
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.015, 7), getSolidToon(0xf7c934)));
    return g;
  }
  function buildLavenderSpike() {
    const g = new THREE.Group();
    const lm = getSolidToon(0x7c5cd6, { rimStrength: 0.34 });
    const lm2 = getSolidToon(0x9a7af0, { rimStrength: 0.34 });
    for (let i = 0; i < 5; i++) {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.022 - i * 0.002, 5, 4), i % 2 === 0 ? lm : lm2));
      g.children[g.children.length - 1].position.y = i * 0.042;
    }
    return g;
  }

  const leafFillMat = getSolidToon(0x4c8a3e, { side: THREE.DoubleSide, rimStrength: 0.28 });
  function fillBucket(bucket, h, type, colors, count = 8, stemLen = 0.30) {
    const pivot = new THREE.Group();
    pivot.position.y = h - 0.02;
    // Lush green filler foliage collar spilling gracefully over every bucket rim!
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2 + rng() * 0.4;
      pivot.add(makeMesh(new THREE.SphereGeometry(0.055, 5, 4), leafFillMat, {
        pos: [Math.cos(a) * 0.11, 0.04 + (f % 2) * 0.04, Math.sin(a) * 0.11],
        scale: [1.4, 0.42, 0.85],
        rot: [0.35, -a, 0.25],
      }));
    }
    const fullCount = Math.round(count * 1.55);
    for (let i = 0; i < fullCount; i++) {
      const a = (i / fullCount) * Math.PI * 2 + rng() * 0.45;
      const spread = (i < 3 ? 0.06 : 0.22) + rng() * 0.42;
      const sl = stemLen * (0.76 + rng() * 0.46);
      const sg = new THREE.Group();
      sg.rotation.set(Math.sin(a) * spread, a, Math.cos(a) * spread);
      sg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, sl, 5), stemMat));
      sg.children[0].position.y = sl * 0.5;
      const col = colors[i % colors.length];
      let head;
      if (type === 'rose') head = buildRoseHead(col);
      else if (type === 'ranunculus') head = buildRanunculusHead(col);
      else if (type === 'anemone') head = buildAnemoneHead(col);
      else if (type === 'dahlia') head = buildDahliaHead(col);
      else if (type === 'cosmos') head = buildCosmosHead(col);
      else head = buildLavenderSpike();
      head.position.y = sl;
      sg.add(head);
      pivot.add(sg);
    }
    bucket.add(pivot);
    bouquets.push({ pivot, phase: rng() * 6.28 });
  }

  const ty = fy + th + 0.03;
  // Back-row tall buckets on tabletop (vibrant reds, oranges & blue-violets!)
  fillBucket(makeBucket(cx - 0.72, ty, cz - 0.14, 0.14, 0.10, 0.34), 0.34, 'lavender', [0x7c5cd6], 11, 0.34);
  fillBucket(makeBucket(cx - 0.34, ty, cz - 0.16, 0.15, 0.11, 0.36), 0.36, 'dahlia', [0xd9342b, 0xe85a24, 0xb8222a], 7, 0.30);
  fillBucket(makeBucket(cx + 0.06, ty, cz - 0.15, 0.15, 0.11, 0.34), 0.34, 'anemone', [0xfaf7f2, 0x5f7be0, 0x8668e6], 9, 0.32);
  fillBucket(makeBucket(cx + 0.44, ty, cz - 0.14, 0.14, 0.10, 0.35), 0.35, 'rose', [0xe0323e, 0xf26444, 0xff9b7a], 9, 0.28);
  fillBucket(makeBucket(cx + 0.78, ty, cz - 0.12, 0.13, 0.095, 0.30), 0.30, 'ranunculus', [0xf57e20, 0xf7b236, 0xe84c30], 9, 0.26);

  // Front-row shorter bouquets + wooden crate on tabletop
  fillBucket(makeBucket(cx - 0.52, ty, cz + 0.14, 0.12, 0.09, 0.24), 0.24, 'cosmos', [0xf47ca4, 0xff5e7e, 0xfff6f8], 10, 0.26);
  fillBucket(makeBucket(cx - 0.12, ty, cz + 0.16, 0.13, 0.095, 0.22), 0.22, 'dahlia', [0x5062cc, 0x7e54cf, 0xf29f24], 7, 0.24); // lush blue-violet/gold mums & dahlias

  // Floor & lower-shelf buckets (shorter buckets so bright blooms peek cleanly below the tabletop!)
  fillBucket(makeBucket(cx - 0.58, fy + 0.18, cz + 0.12, 0.13, 0.095, 0.19), 0.19, 'rose', [0xc92832, 0xe84a2a], 7, 0.19);
  fillBucket(makeBucket(cx + 0.02, fy + 0.18, cz + 0.12, 0.13, 0.095, 0.18), 0.18, 'anemone', [0x5a7ae0, 0xfffaf4], 7, 0.19);
  fillBucket(makeBucket(cx + 0.56, fy + 0.18, cz + 0.12, 0.13, 0.095, 0.19), 0.19, 'ranunculus', [0xf28524, 0xf7cf3c], 7, 0.19);
  // Extra wooden crate & bucket right beside the table on the engawa floor
  fillBucket(makeBucket(cx + 1.18, fy, cz + 0.12, 0.15, 0.11, 0.36), 0.36, 'cosmos', [0xe86490, 0xf27d2e, 0x8066e0], 10, 0.34);

  // Table tools: watering can, flower shears, twine spool, kraft wrapping paper roll!
  const can = new THREE.Group();
  can.position.set(cx + 0.34, ty, cz + 0.16);
  can.rotation.y = -0.5;
  can.add(makeMesh(new THREE.CylinderGeometry(0.085, 0.10, 0.18, 10), getSolidToon(0x4b7c6e, { specStrength: 0.35 }), { pos: [0, 0.09, 0], outline: 0.008 }));
  can.add(makeMesh(new THREE.CylinderGeometry(0.016, 0.026, 0.24, 6), getSolidToon(0x4b7c6e), { pos: [0.14, 0.14, 0], rot: [0, 0, -0.95] }));
  can.add(makeMesh(new THREE.CylinderGeometry(0.042, 0.018, 0.05, 8), getSolidToon(PALETTE.brassBright), { pos: [0.24, 0.21, 0], rot: [0, 0, -0.95] }));
  group.add(can);
  // Kraft wrapping paper roll & twine spool
  group.add(makeMesh(new THREE.CylinderGeometry(0.048, 0.048, 0.36, 9), getSolidToon(0xd4ad78), { pos: [cx + 0.72, ty + 0.05, cz + 0.18], rot: [0, 0.32, Math.PI / 2], outline: 0.007 }));
  group.add(makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.065, 8), getSolidToon(0xc8ad7c), { pos: [cx + 0.56, ty + 0.035, cz + 0.24], outline: 0.006 }));
  // Tiny flower shears
  group.add(makeMesh(new THREE.BoxGeometry(0.16, 0.014, 0.035), getSolidToon(0x3a3e44), { pos: [cx + 0.16, ty + 0.01, cz + 0.24], rot: [0, 0.55, 0] }));

  // Scattered bright fallen petals & clipped stems on the polished engawa!
  const petalCols = [0xe8483c, 0xf59228, 0x8064e0, 0xff9eb8, 0xf7cf38];
  for (let i = 0; i < 16; i++) {
    group.add(new THREE.Mesh(
      new THREE.CircleGeometry(0.025 + rng() * 0.02, 5),
      getSolidToon(petalCols[i % petalCols.length], { side: THREE.DoubleSide })
    ));
    const pm = group.children[group.children.length - 1];
    pm.position.set(cx + (rng() - 0.5) * 2.2, fy + 0.015, cz + 0.42 + rng() * 0.45);
    pm.rotation.set(-Math.PI / 2, 0, rng() * 6);
  }

  // Inverted dried flower bouquets hanging from the front eave right above the flower stall!
  const driedBouquets = [];
  const driedCols = [0xc96b42, 0x8e6aa8, 0xd4a448, 0xb8525c];
  for (let i = 0; i < 4; i++) {
    const dx = cx - 0.68 + i * 0.46;
    const dz = ATELIER.engawaFrontZ + 0.20;
    const dg = new THREE.Group();
    dg.position.set(dx, ATELIER.eaveY - 0.28, dz);
    dg.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.025, 0.34, 6), getSolidToon(0x7c7048), { pos: [0, -0.18, 0] }));
    dg.add(makeMesh(new THREE.DodecahedronGeometry(0.11, 0), getSolidToon(driedCols[i], { rimStrength: 0.26 }), { pos: [0, -0.40, 0], scale: [1, 1.35, 0.9], outline: 0.008 }));
    group.add(dg);
    driedBouquets.push({ obj: dg, baseRotZ: 0, amp: 0.04, freq: 1.7, phase: i * 1.3, gustMult: 4.5, x: dx, z: dz });
  }

  // Handwritten little A-frame chalkboard sign ("本日の花 / 季節の切り花") standing in front of the stall!
  const sign = new THREE.Group();
  sign.position.set(cx - 0.72, fy, cz + 0.62);
  sign.rotation.y = 0.28;
  sign.add(makeMesh(new THREE.BoxGeometry(0.52, 0.38, 0.03), woodOld, { pos: [0, 0.26, 0], rot: [-0.22, 0, 0], outline: 0.008 }));
  sign.add(makeMesh(new THREE.PlaneGeometry(0.46, 0.32), createToonMaterial({ map: textures.flowerSign }), { pos: [0, 0.26, 0.02], rot: [-0.22, 0, 0], cast: false }));
  sign.add(makeMesh(new THREE.BoxGeometry(0.04, 0.42, 0.03), woodOld, { pos: [-0.20, 0.21, -0.09], rot: [0.22, 0, 0] }));
  sign.add(makeMesh(new THREE.BoxGeometry(0.04, 0.42, 0.03), woodOld, { pos: [0.20, 0.21, -0.09], rot: [0.22, 0, 0] }));
  group.add(sign);

  // Subtle mirrored bouquet reflection tint embedded right inside the lattice glass behind the stall!
  const reflMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
  const reflCols = [0x8c6be6, 0xe84a32, 0x6f8ce8, 0xf05252, 0xf5922e];
  reflCols.forEach((c, i) => {
    const rm = new THREE.Mesh(new THREE.CircleGeometry(0.18, 9), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, depthWrite: false }));
    rm.position.set(cx - 0.70 + i * 0.36, ty + 0.52, ATELIER.zMax + 0.035);
    rm.renderOrder = 5;
    group.add(rm);
  });

  return { group, bouquets, driedBouquets };
}
