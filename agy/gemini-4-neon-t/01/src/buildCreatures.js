import * as THREE from 'three';
import { POND, PALETTE, createRng, lerp } from './config.js';
import { getSolidToon, makeMesh } from './toon.js';
import { CAT_CUSHION_POS } from './buildAtelierInterior.js';
import { GOLDFISH_POT_POS } from './buildCourtyard.js';
import { INARI_FOX_POS, TORII_TOP_POS } from './buildShrine.js';

/**
 * Stylized Japanese-anime living creatures (Section 13.6):
 * - Ginger-white calico cat (articulated body/head/tail/ears, napping on cushion & wandering!)
 * - White fox (*kitsune*) appearing beneath the Inari mini-torii
 * - 5 plump sparrows hopping/perching on torii, lanterns & chozuya rim + 1 soaring crow
 * - 8 sinuous red-white (*kohaku*) & golden (*yamabuki*) koi in the fruit-tart pond (visible in cutaway too!)
 * - 2 tiny goldfish swimming in the ceramic pot beside the bonsai rack
 * - Sunbathing little turtle perched on a floating lime slice (occasionally swimming to another!)
 * - 3 red dragonflies with fluttering wings hovering over the pond & perching on lime slices / shishi-odoshi
 */
export function buildCreatures(limePads, lanternPerches) {
  const group = new THREE.Group();
  group.name = 'Creatures';
  const rng = createRng(909);

  // ---------------------------------------------------------------------------
  // 1. Ginger-White Cat (starts curled peacefully on the indigo zabuton cushion!)
  // ---------------------------------------------------------------------------
  const catRoot = new THREE.Group();
  catRoot.position.copy(CAT_CUSHION_POS);
  catRoot.name = 'AtelierCat';
  const furWhite = getSolidToon(0xfff6e8, { rimStrength: 0.34 });
  const furGinger = getSolidToon(0xe6843c, { rimStrength: 0.34 });
  const furDark = getSolidToon(0x3a261e);
  const nosePink = getSolidToon(0xf29aa6);

  const catBody = new THREE.Group();
  catBody.add(makeMesh(new THREE.SphereGeometry(0.16, 12, 10), furWhite, { pos: [0, 0.14, 0], scale: [0.95, 0.85, 1.38], outline: 0.01 }));
  catBody.add(makeMesh(new THREE.SphereGeometry(0.13, 10, 8), furGinger, { pos: [0.03, 0.19, -0.04], scale: [0.92, 0.62, 1.05] }));
  const catHead = new THREE.Group();
  catHead.position.set(0, 0.22, 0.19);
  catHead.add(makeMesh(new THREE.SphereGeometry(0.125, 11, 9), furWhite, { scale: [1.08, 0.96, 1.0], outline: 0.009 }));
  catHead.add(makeMesh(new THREE.SphereGeometry(0.085, 8, 6), furGinger, { pos: [-0.04, 0.06, -0.02], scale: [1.1, 0.72, 0.95] }));
  for (const s of [-1, 1]) {
    catHead.add(makeMesh(new THREE.ConeGeometry(0.045, 0.10, 4), s === -1 ? furGinger : furWhite, { pos: [s * 0.075, 0.11, -0.01], rot: [0, 0, -s * 0.22], outline: 0.007 }));
    catHead.add(makeMesh(new THREE.SphereGeometry(0.014, 6, 5), furDark, { pos: [s * 0.046, 0.01, 0.112] }));
  }
  catHead.add(makeMesh(new THREE.SphereGeometry(0.014, 5, 4), nosePink, { pos: [0, -0.015, 0.122] }));
  // Cute red collar with tiny golden bell!
  catBody.add(makeMesh(new THREE.TorusGeometry(0.095, 0.018, 5, 12), getSolidToon(PALETTE.redFelt), { pos: [0, 0.17, 0.14], rot: [0.4, 0, 0] }));
  catBody.add(makeMesh(new THREE.SphereGeometry(0.022, 6, 5), getSolidToon(PALETTE.brassBright), { pos: [0, 0.12, 0.23] }));
  const catTail = new THREE.Group();
  catTail.position.set(0, 0.14, -0.20);
  const tCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.06, 0.05, -0.14),
    new THREE.Vector3(0.14, 0.18, -0.16),
  ]);
  catTail.add(makeMesh(new THREE.TubeGeometry(tCurve, 8, 0.028, 6, false), furGinger, { outline: 0.007 }));
  catBody.add(catHead, catTail);
  // 4 stubby paws (tucked when sleeping, stepping when walking!)
  const catLegs = [];
  for (const [lx, lz] of [[-0.075, 0.12], [0.075, 0.12], [-0.075, -0.12], [0.075, -0.12]]) {
    const leg = makeMesh(new THREE.CylinderGeometry(0.028, 0.026, 0.14, 6), furWhite, { pos: [lx, 0.06, lz], outline: 0.006 });
    catBody.add(leg);
    catLegs.push(leg);
  }
  catRoot.add(catBody);
  group.add(catRoot);

  // ---------------------------------------------------------------------------
  // 2. White Fox (*Kitsune*) appearing quietly under the Inari mini-torii
  // ---------------------------------------------------------------------------
  const foxRoot = new THREE.Group();
  foxRoot.position.copy(INARI_FOX_POS);
  foxRoot.name = 'WhiteFox';
  const foxWhite = getSolidToon(0xfffdf8, { rimStrength: 0.42, specStrength: 0.12 });
  const foxRed = getSolidToon(0xd83f26, { rimStrength: 0.34 });
  foxRoot.add(makeMesh(new THREE.CylinderGeometry(0.09, 0.14, 0.38, 9), foxWhite, { pos: [0, 0.19, 0], outline: 0.009 }));
  const foxHead = new THREE.Group();
  foxHead.position.set(0, 0.42, 0.04);
  foxHead.add(makeMesh(new THREE.SphereGeometry(0.11, 9, 8), foxWhite, { scale: [1.0, 0.9, 1.15], outline: 0.009 }));
  foxHead.add(makeMesh(new THREE.ConeGeometry(0.065, 0.18, 6), foxWhite, { pos: [0, -0.02, 0.15], rot: [Math.PI * 0.5, 0, 0], outline: 0.007 }));
  for (const s of [-1, 1]) {
    foxHead.add(makeMesh(new THREE.ConeGeometry(0.042, 0.15, 4), foxWhite, { pos: [s * 0.072, 0.12, -0.01], rot: [0, 0, -s * 0.16], outline: 0.007 }));
    foxHead.add(makeMesh(new THREE.ConeGeometry(0.022, 0.06, 4), foxRed, { pos: [s * 0.078, 0.17, -0.01], rot: [0, 0, -s * 0.16] }));
  }
  const foxTail = new THREE.Group();
  foxTail.position.set(0, 0.16, -0.14);
  foxTail.add(makeMesh(new THREE.ConeGeometry(0.11, 0.44, 8), foxWhite, { pos: [0, 0.18, -0.10], rot: [-0.48, 0, 0], outline: 0.009 }));
  foxTail.add(makeMesh(new THREE.ConeGeometry(0.052, 0.14, 7), foxRed, { pos: [0, 0.36, -0.20], rot: [-0.48, 0, 0] }));
  foxRoot.add(foxHead, foxTail);
  group.add(foxRoot);

  // ---------------------------------------------------------------------------
  // 3. Five Plump Sparrows + 1 Occasional Gliding Crow
  // ---------------------------------------------------------------------------
  const spBrown = getSolidToon(0x8c5a38, { rimStrength: 0.32 });
  const spCream = getSolidToon(0xf7eee0, { rimStrength: 0.28 });
  const perches = [
    new THREE.Vector3(TORII_TOP_POS.x - 1.15, TORII_TOP_POS.y + 0.08, TORII_TOP_POS.z),
    new THREE.Vector3(TORII_TOP_POS.x + 1.05, TORII_TOP_POS.y + 0.08, TORII_TOP_POS.z),
    new THREE.Vector3(2.95, 4.28, -4.85), // chozuya stone basin edge (sipping water!)
    ...(lanternPerches || []).slice(0, 4),
  ];
  const sparrows = [];
  for (let i = 0; i < 5; i++) {
    const sg = new THREE.Group();
    sg.add(makeMesh(new THREE.SphereGeometry(0.072, 8, 7), spCream, { scale: [0.95, 0.9, 1.25], outline: 0.007 }));
    sg.add(makeMesh(new THREE.SphereGeometry(0.068, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), spBrown, { pos: [0, 0.015, -0.01], scale: [1.0, 0.95, 1.22] }));
    sg.add(makeMesh(new THREE.ConeGeometry(0.022, 0.05, 4), getSolidToon(0x3a2a1e), { pos: [0, 0.01, 0.10], rot: [Math.PI / 2, 0, 0] }));
    const wL = makeMesh(new THREE.BoxGeometry(0.11, 0.012, 0.07), spBrown, { pos: [-0.07, 0.02, 0] });
    const wR = makeMesh(new THREE.BoxGeometry(0.11, 0.012, 0.07), spBrown, { pos: [0.07, 0.02, 0] });
    sg.add(wL, wR);
    group.add(sg);
    sparrows.push({ root: sg, wL, wR, perchIdx: i % perches.length, phase: rng() * 6.28, nextShift: 6 + i * 3.1 });
  }

  // Gliding dark crow cruising high across the autumn sky occasionally
  const crow = new THREE.Group();
  const crowMat = getSolidToon(0x23242b, { rimStrength: 0.35 });
  crow.add(makeMesh(new THREE.SphereGeometry(0.14, 8, 6), crowMat, { scale: [0.85, 0.72, 1.85] }));
  const cwGeo = new THREE.BoxGeometry(0.55, 0.025, 0.22);
  cwGeo.translate(0.275, 0, 0);
  const crowWL = makeMesh(cwGeo, crowMat, { pos: [-0.06, 0.02, 0], scale: [-1, 1, 1] });
  const crowWR = makeMesh(cwGeo, crowMat, { pos: [0.06, 0.02, 0] });
  crow.add(crowWL, crowWR);
  group.add(crow);

  // ---------------------------------------------------------------------------
  // 4. Eight Sinuous Koi Fish (red-white & golden) + 2 Goldfish in Ceramic Pot!
  // ---------------------------------------------------------------------------
  const koiList = [];
  const koiWhite = new THREE.MeshBasicMaterial({ color: 0xfffaf2 });
  const koiRed = new THREE.MeshBasicMaterial({ color: 0xff3b24 });
  const koiGold = new THREE.MeshBasicMaterial({ color: 0xffc82e });

  for (let i = 0; i < 8; i++) {
    const kg = new THREE.Group();
    const isGold = i % 3 === 1;
    const isSolidRed = i % 4 === 3;
    const baseMat = isGold ? koiGold : isSolidRed ? koiRed : koiWhite;
    const nearCut = i < 3;
    const sc = (nearCut ? 1.18 : 0.92) + (i % 3) * 0.18;
    kg.scale.setScalar(sc);
    kg.add(makeMesh(new THREE.SphereGeometry(0.11, 10, 8), baseMat, { scale: [0.78, 0.72, 2.25], outline: 0.008 }));
    if (!isGold && !isSolidRed) {
      // Classic *kohaku* vivid crimson saddle spots!
      kg.add(makeMesh(new THREE.SphereGeometry(0.08, 7, 6), koiRed, { pos: [0, 0.035, 0.09], scale: [0.95, 0.65, 1.05] }));
      kg.add(makeMesh(new THREE.SphereGeometry(0.07, 7, 6), koiRed, { pos: [0.01, 0.03, -0.07], scale: [0.85, 0.6, 0.9] }));
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0, -0.22);
    tail.add(makeMesh(new THREE.ConeGeometry(0.09, 0.20, 4), isGold ? koiGold : koiRed, { pos: [0, 0, -0.09], rot: [Math.PI / 2, 0, 0], scale: [0.22, 1, 1.15] }));
    kg.add(tail);
    group.add(kg);

    koiList.push({
      root: kg,
      tail,
      nearCut,
      orbitR: nearCut ? 1.1 + i * 0.35 : 0.95 + (i % 3) * 0.58,
      depth: lerp(POND.bottomY + 0.36, POND.waterY - 0.28, (i + 0.5) / 8),
      speed: (i % 2 === 0 ? 1 : -1) * (0.34 + (i % 4) * 0.11),
      phase: (i / 8) * Math.PI * 2,
      centerX: POND.cx + (nearCut ? 0 : (i % 2 === 0 ? -0.45 : 0.45)),
      centerZ: nearCut ? 11.22 : POND.cz - 0.35 + (i % 3 - 1) * 0.55,
      scatter: 0,
    });
  }

  // 2 tiny goldfish cruising inside the ceramic pot beside the bonsai shelf!
  const goldfish = [];
  for (let i = 0; i < 2; i++) {
    const gf = new THREE.Group();
    gf.add(makeMesh(new THREE.SphereGeometry(0.036, 7, 6), i === 0 ? koiRed : koiGold, { scale: [0.7, 0.7, 1.85], cast: false }));
    gf.add(makeMesh(new THREE.ConeGeometry(0.03, 0.06, 3), i === 0 ? koiRed : koiGold, { pos: [0, 0, -0.07], rot: [Math.PI / 2, 0, 0], scale: [0.25, 1, 1], cast: false }));
    group.add(gf);
    goldfish.push({ root: gf, phase: i * Math.PI, r: 0.17 + i * 0.06, speed: i === 0 ? 0.95 : -0.78 });
  }

  // ---------------------------------------------------------------------------
  // 5. Tiny Sunbathing Turtle on a Lime Slice + 3 Red Dragonflies!
  // ---------------------------------------------------------------------------
  const turtle = new THREE.Group();
  turtle.name = 'PondTurtle';
  const shellMat = getSolidToon(0x3a6134, { rimStrength: 0.34, specStrength: 0.25 });
  const skinMat = getSolidToon(0x6e9e4c, { rimStrength: 0.28 });
  turtle.add(makeMesh(new THREE.SphereGeometry(0.11, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), shellMat, { scale: [1.05, 0.72, 1.25], outline: 0.008 }));
  turtle.add(makeMesh(new THREE.SphereGeometry(0.042, 7, 6), skinMat, { pos: [0, 0.04, 0.15], scale: [0.9, 0.85, 1.15], outline: 0.006 }));
  for (const [fx, fz] of [[-0.09, 0.07], [0.09, 0.07], [-0.09, -0.07], [0.09, -0.07]]) {
    turtle.add(makeMesh(new THREE.BoxGeometry(0.06, 0.02, 0.04), skinMat, { pos: [fx, 0.015, fz] }));
  }
  group.add(turtle);

  const dragonflies = [];
  const dfRed = getSolidToon(0xe63622, { rimStrength: 0.4 });
  const dfWing = new THREE.MeshBasicMaterial({ color: 0xfff8f0, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const df = new THREE.Group();
    df.add(makeMesh(new THREE.CylinderGeometry(0.01, 0.007, 0.24, 5), dfRed, { rot: [Math.PI / 2, 0, 0], cast: false }));
    df.add(makeMesh(new THREE.SphereGeometry(0.024, 6, 5), dfRed, { pos: [0, 0, 0.12], cast: false }));
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.045), dfWing);
    wl.position.set(-0.12, 0.015, 0.03);
    wl.rotation.x = -Math.PI / 2;
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.045), dfWing);
    wr.position.set(0.12, 0.015, 0.03);
    wr.rotation.x = -Math.PI / 2;
    df.add(wl, wr);
    group.add(df);
    dragonflies.push({ root: df, wl, wr, phase: i * 2.1, padIdx: (i * 2 + 1) % Math.max(1, limePads.length) });
  }

  return {
    group,
    cat: { root: catRoot, body: catBody, head: catHead, tail: catTail, legs: catLegs, home: CAT_CUSHION_POS.clone() },
    fox: { root: foxRoot, head: foxHead, tail: foxTail, home: INARI_FOX_POS.clone() },
    sparrows,
    perches,
    crow: { root: crow, wL: crowWL, wR: crowWR },
    koiList,
    goldfish,
    goldfishCenter: GOLDFISH_POT_POS.clone(),
    turtle,
    limePads,
    dragonflies,
  };
}
