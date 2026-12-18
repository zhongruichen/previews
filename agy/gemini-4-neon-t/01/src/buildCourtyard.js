import * as THREE from 'three';
import {
  PALETTE, STREAM_PTS, BRIDGE, createRng, lerp, getCourtyardY, getStreamWaterY,
  sampleStream, streamInfo,
} from './config.js';
import { GLOBAL_UNIFORMS, createToonMaterial, getSolidToon, makeMesh } from './toon.js';

export const GOLDFISH_POT_POS = new THREE.Vector3(-8.22, 0.42, 2.42);
export const LEAF_PILE_POS = new THREE.Vector3(-2.38, 0.28, -2.72);
export const SHISHI_TIP_POS = new THREE.Vector3(2.05, 0.48, -1.78);

export function buildCourtyard(textures) {
  const group = new THREE.Group();
  group.name = 'Courtyard';
  const rng = createRng(303);

  const woodDark = createToonMaterial({ map: textures.woodDark, rimStrength: 0.16 });
  const woodMid = createToonMaterial({ map: textures.woodMid, rimStrength: 0.18 });
  const woodWarm = createToonMaterial({ map: textures.woodLight, rimStrength: 0.18 });
  const roofMat = createToonMaterial({ map: textures.roofTile, specStrength: 0.34, specPower: 24, rimStrength: 0.22 });
  const vermMat = createToonMaterial({ map: textures.vermilion, rimStrength: 0.28, specStrength: 0.16 });
  const stoneMat = createToonMaterial({ map: textures.stone, color: 0xd9d4cb, rimStrength: 0.16 });
  const stoneDark = createToonMaterial({ map: textures.stone, color: 0x9b978e, rimStrength: 0.14 });
  const bambooMat = getSolidToon(0x7c9646, { rimStrength: 0.24, specStrength: 0.14 });
  const bambooDry = getSolidToon(0xb89b5e, { rimStrength: 0.2 });
  const brassMat = getSolidToon(PALETTE.brassBright, { rimStrength: 0.38, specStrength: 0.55 });
  const mossMat = getSolidToon(PALETTE.mossBright, { rimStrength: 0.2 });
  const lanternGlowMats = [];

  // ---------------------------------------------------------------------------
  // 1. Garden Gate & Bamboo Fence (front-left) + Red Mailbox + Bicycle + Well
  // ---------------------------------------------------------------------------
  const gate = new THREE.Group();
  gate.position.set(-9.5, 0.02, 11.15);
  // Twin posts + lintel + little hip-gable tiled roof
  for (const s of [-1, 1]) {
    gate.add(makeMesh(new THREE.BoxGeometry(0.18, 2.35, 0.18), woodDark, { pos: [s * 0.78, 1.17, 0], outline: 0.015 }));
    gate.add(makeMesh(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 7), stoneDark, { pos: [s * 0.78, 0.07, 0] }));
  }
  gate.add(makeMesh(new THREE.BoxGeometry(1.92, 0.15, 0.2), woodDark, { pos: [0, 2.15, 0], outline: 0.014 }));
  // Pitched little tiled roof
  for (const s of [-1, 1]) {
    gate.add(makeMesh(new THREE.BoxGeometry(2.55, 0.12, 0.92), roofMat, {
      pos: [0, 2.48, s * 0.36],
      rot: [s * 0.42, 0, 0],
      outline: 0.016,
    }));
  }
  gate.add(makeMesh(new THREE.BoxGeometry(2.68, 0.14, 0.16), roofMat, { pos: [0, 2.68, 0], outline: 0.014 }));
  // Slightly ajar welcoming bamboo-slat low gate leaves!
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(s * 0.70, 0, 0);
    leaf.rotation.y = s * (s === -1 ? 1.05 : 1.18); // swung wide open inward!
    leaf.add(makeMesh(new THREE.BoxGeometry(0.64, 1.08, 0.06), bambooDry, { pos: [-s * 0.32, 0.62, 0], outline: 0.012 }));
    leaf.add(makeMesh(new THREE.BoxGeometry(0.66, 0.09, 0.08), woodDark, { pos: [-s * 0.32, 1.16, 0] }));
    gate.add(leaf);
  }
  group.add(gate);

  // Flanking bamboo fences (*kenninnji-gaki*)
  const addBambooFence = (x0, x1, z) => {
    const len = Math.abs(x1 - x0);
    const cx = (x0 + x1) * 0.5;
    const fg = new THREE.Group();
    fg.position.set(cx, 0.02, z);
    const poles = Math.max(4, Math.floor(len / 0.16));
    const poleGeo = new THREE.CylinderGeometry(0.055, 0.058, 1.28, 6);
    for (let i = 0; i <= poles; i++) {
      const px = lerp(-len * 0.5, len * 0.5, i / poles);
      fg.add(makeMesh(poleGeo, i % 3 === 0 ? bambooDry : getSolidToon(0xa98e54, { rimStrength: 0.18 }), { pos: [px, 0.64, 0], cast: true }));
    }
    // Horizontal split-bamboo binder rails + top cap
    for (const hy of [0.32, 0.92, 1.28]) {
      fg.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.055, len + 0.08, 7), bambooDry, {
        pos: [0, hy, 0.05],
        rot: [0, 0, Math.PI / 2],
        outline: 0.01,
      }));
    }
    group.add(fg);
  };
  addBambooFence(-11.65, -10.32, 11.15);
  addBambooFence(-8.68, -4.55, 11.15);

  // Red cylindrical vintage Japanese mailbox right beside the gate!
  const postbox = new THREE.Group();
  postbox.position.set(-10.82, 0.02, 11.48);
  const redBoxMat = getSolidToon(PALETTE.redFelt, { rimStrength: 0.34, specStrength: 0.35, specPower: 28 });
  postbox.add(makeMesh(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 10), stoneDark, { pos: [0, 0.04, 0] }));
  postbox.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.12, 0.68, 10), redBoxMat, { pos: [0, 0.42, 0], outline: 0.012 }));
  postbox.add(makeMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.66, 14), redBoxMat, { pos: [0, 1.04, 0], outline: 0.015 }));
  postbox.add(makeMesh(new THREE.SphereGeometry(0.25, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), redBoxMat, { pos: [0, 1.37, 0], outline: 0.015 }));
  postbox.add(makeMesh(new THREE.BoxGeometry(0.24, 0.07, 0.06), getSolidToon(0x281c1a), { pos: [0, 1.24, 0.23] }));
  group.add(postbox);

  // Vintage bicycle leaning against the bamboo fence with a wrapped flower bouquet in the front basket!
  const bike = new THREE.Group();
  bike.position.set(-6.55, 0.02, 11.48);
  bike.rotation.set(-0.10, 0.12, 0);
  const frameMat = getSolidToon(0x46747a, { rimStrength: 0.32, specStrength: 0.35 });
  const tireMat = getSolidToon(0x363230, { rimStrength: 0.18 });
  const wheelGeo = new THREE.TorusGeometry(0.32, 0.036, 7, 18);
  for (const wx of [-0.46, 0.46]) {
    bike.add(makeMesh(wheelGeo, tireMat, { pos: [wx, 0.34, 0], outline: 0.009 }));
    bike.add(makeMesh(new THREE.TorusGeometry(0.28, 0.012, 5, 14), getSolidToon(0xdce2e8), { pos: [wx, 0.34, 0] }));
    bike.add(makeMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 6), getSolidToon(0xc8cfd6), { pos: [wx, 0.34, 0], rot: [Math.PI / 2, 0, 0] }));
  }
  const tube = (a, b, r = 0.022, mat = frameMat) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const m = makeMesh(new THREE.CylinderGeometry(r, r, len, 6), mat, { outline: 0.006 });
    m.position.copy(va).lerp(vb, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    return m;
  };
  bike.add(tube([-0.46, 0.34, 0], [-0.08, 0.34, 0]));
  bike.add(tube([-0.08, 0.34, 0], [-0.18, 0.78, 0]));
  bike.add(tube([-0.46, 0.34, 0], [-0.16, 0.72, 0]));
  bike.add(tube([-0.08, 0.34, 0], [0.34, 0.72, 0]));
  bike.add(tube([-0.16, 0.72, 0], [0.34, 0.74, 0]));
  bike.add(tube([0.46, 0.34, 0], [0.32, 0.90, 0]));
  // Handlebars & leather saddle
  bike.add(tube([0.32, 0.90, -0.22], [0.32, 0.90, 0.22], 0.018, getSolidToon(0xdce2e8)));
  bike.add(makeMesh(new THREE.BoxGeometry(0.24, 0.06, 0.14), getSolidToon(0x7a4728), { pos: [-0.20, 0.80, 0], outline: 0.008 }));
  // Front wicker basket overflowing with a kraft-wrapped bouquet!
  bike.add(makeMesh(new THREE.BoxGeometry(0.24, 0.22, 0.30), bambooDry, { pos: [0.49, 0.78, 0], outline: 0.01 }));
  bike.add(makeMesh(new THREE.ConeGeometry(0.16, 0.30, 8), getSolidToon(0xd8b482), { pos: [0.54, 0.96, 0], rot: [0, 0, -0.42 + Math.PI], outline: 0.008 }));
  [0xe64b3c, 0xf2a830, 0x7b6be0, 0xffd1e0, 0xf46c30].forEach((c, i) => {
    bike.add(makeMesh(new THREE.SphereGeometry(0.06, 7, 6), getSolidToon(c), {
      pos: [0.56 + (i % 2) * 0.06, 1.04 + (i % 3) * 0.03, (i - 2) * 0.045],
    }));
  });
  group.add(bike);

  // Stone well inside the gate with wooden lid, windlass & wooden bucket
  const well = new THREE.Group();
  well.position.set(-10.68, 0.02, 8.25);
  well.add(makeMesh(new THREE.CylinderGeometry(0.62, 0.68, 0.72, 12), stoneMat, { pos: [0, 0.36, 0], outline: 0.016 }));
  well.add(makeMesh(new THREE.CylinderGeometry(0.46, 0.46, 0.74, 10), getSolidToon(0x233847), { pos: [0, 0.36, 0] }));
  // Half-open wooden slatted lid
  well.add(makeMesh(new THREE.BoxGeometry(0.56, 0.06, 1.12), woodMid, { pos: [-0.26, 0.74, 0], outline: 0.01 }));
  // Windlass frame & little shingled canopy
  for (const s of [-1, 1]) {
    well.add(makeMesh(new THREE.BoxGeometry(0.09, 1.48, 0.09), woodDark, { pos: [0, 1.18, s * 0.56], outline: 0.01 }));
  }
  well.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.08, 1.12, 8), woodWarm, { pos: [0, 1.46, 0], rot: [Math.PI / 2, 0, 0], outline: 0.009 }));
  well.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 5), getSolidToon(0xd4be8a), { pos: [0.16, 1.08, 0] }));
  for (const s of [-1, 1]) {
    well.add(makeMesh(new THREE.BoxGeometry(0.88, 0.07, 1.48), roofMat, { pos: [s * 0.34, 1.94, 0], rot: [0, 0, -s * 0.45], outline: 0.012 }));
  }
  // Wooden bucket beside the well
  well.add(makeMesh(new THREE.CylinderGeometry(0.20, 0.16, 0.32, 10), woodWarm, { pos: [0.78, 0.16, 0.42], outline: 0.01 }));
  well.add(makeMesh(new THREE.TorusGeometry(0.19, 0.015, 5, 12), getSolidToon(0x4b443e), { pos: [0.78, 0.24, 0.42], rot: [Math.PI / 2, 0, 0] }));
  group.add(well);

  // ---------------------------------------------------------------------------
  // 2. Flagstone Path & Stepping Stones (connecting gate -> atelier -> bridge -> sando & pond!)
  // ---------------------------------------------------------------------------
  // Rectangular flagstones from gate straight north
  for (let z = 10.85; z >= 5.1; z -= 0.78) {
    const m = makeMesh(new THREE.BoxGeometry(0.95 + (rng() - 0.5) * 0.18, 0.09, 0.56), stoneMat, {
      pos: [-9.5 + (rng() - 0.5) * 0.08, getCourtyardY(-9.5, z) + 0.04, z],
      rot: [0, (rng() - 0.5) * 0.1, 0],
      outline: 0.01,
      cast: false,
    });
    group.add(m);
  }
  // Stepping stones branching cleanly everywhere
  const steppingPts = [
    // North-east to atelier front steps (-6.75, 1.95)
    [-9.15, 4.35, 0.36], [-8.45, 3.88, 0.34], [-7.72, 3.25, 0.36], [-7.12, 2.55, 0.38],
    // East branch along back of pond to arched bridge (0.95, 1.45)
    [-5.85, 2.85, 0.35], [-4.95, 3.45, 0.36], [-3.95, 3.72, 0.35], [-2.95, 3.35, 0.36],
    [-2.02, 2.68, 0.34], [-1.12, 2.02, 0.35], [-0.32, 1.62, 0.34],
    // East of bridge into sando (between torii & stairs)
    [2.18, 1.72, 0.35], [2.98, 2.28, 0.34], [3.68, 3.05, 0.36], [4.42, 3.78, 0.35], [5.22, 4.32, 0.36],
    // Short spur to the west lime-slice stepping stones on the pond!
    [-3.75, 8.85, 0.36], [-4.22, 9.15, 0.30],
    // Short spur from east lime-slice stepping stones
    [3.58, 9.05, 0.34], [4.35, 9.25, 0.32],
    // Spur to zigzag bridge downstream
    [-0.55, 3.55, 0.32], [1.65, 3.85, 0.32], [2.55, 4.18, 0.32],
    // Spur from bridge path north to red-felt bench
    [-0.85, 0.65, 0.30], [-0.72, -0.35, 0.32], [-0.65, -1.25, 0.32],
  ];
  for (const [x, z, r] of steppingPts) {
    const y = getCourtyardY(x, z);
    const geo = new THREE.CylinderGeometry(r, r * 1.08, 0.11, 7);
    group.add(makeMesh(geo, iStone(rng, stoneMat, stoneDark), {
      pos: [x, y + 0.045, z],
      scale: [1.12, 1, 0.88],
      rot: [0, rng() * Math.PI, 0],
      outline: 0.009,
      cast: false,
    }));
  }

  // Flat rectangular flagstones down the center of the sando (right col, front)
  for (let z = 11.45; z >= 3.45; z -= 0.78) {
    group.add(makeMesh(new THREE.BoxGeometry(1.62, 0.08, 0.62), stoneMat, {
      pos: [7.6, 0.05, z],
      outline: 0.009,
      cast: false,
    }));
  }

  // ---------------------------------------------------------------------------
  // 3. Tiered Bonsai Shelf + Goldfish Pot (left of steps) & Chrysanthemum Stand (right)
  // ---------------------------------------------------------------------------
  const bonsai = new THREE.Group();
  bonsai.position.set(-9.65, 0.02, 2.55);
  bonsai.rotation.y = 0.22;
  // 3-tier stepped wooden rack
  for (let t = 0; t < 3; t++) {
    const y = 0.32 + t * 0.38;
    const z = 0.32 - t * 0.30;
    bonsai.add(makeMesh(new THREE.BoxGeometry(1.85, 0.07, 0.34), woodMid, { pos: [0, y, z], outline: 0.012 }));
    for (const s of [-0.78, 0.78]) {
      bonsai.add(makeMesh(new THREE.BoxGeometry(0.07, y, 0.07), woodDark, { pos: [s, y * 0.5, z] }));
    }
  }
  const addMiniBonsai = (x, y, z, leafCol, potCol) => {
    bonsai.add(makeMesh(new THREE.BoxGeometry(0.32, 0.12, 0.22), getSolidToon(potCol), { pos: [x, y + 0.08, z], outline: 0.009 }));
    bonsai.add(makeMesh(new THREE.CylinderGeometry(0.028, 0.045, 0.26, 6), woodDark, { pos: [x, y + 0.24, z], rot: [0.1, 0, -0.25] }));
    const lm = getSolidToon(leafCol, { rimStrength: 0.28 });
    bonsai.add(makeMesh(new THREE.SphereGeometry(0.14, 8, 6), lm, { pos: [x + 0.06, y + 0.38, z], scale: [1.3, 0.72, 1.05], outline: 0.009 }));
    bonsai.add(makeMesh(new THREE.SphereGeometry(0.11, 7, 5), lm, { pos: [x - 0.10, y + 0.33, z + 0.02], scale: [1.2, 0.65, 0.95] }));
  };
  addMiniBonsai(-0.56, 0.35, 0.32, PALETTE.pineGreen, 0x3b4d5e);
  addMiniBonsai(0.02,  0.35, 0.32, PALETTE.mapleOrange, 0x7b442b);
  addMiniBonsai(0.58,  0.35, 0.32, PALETTE.pineGreen, 0x5c534a);
  addMiniBonsai(-0.42, 0.73, 0.02, PALETTE.mapleRed, 0x3f4c45);
  addMiniBonsai(0.38,  0.73, 0.02, PALETTE.ginkgoGold, 0x6c3e2a);
  addMiniBonsai(-0.28, 1.11, -0.28, PALETTE.pineGreen, 0x324254);
  // Plump moss kokedama balls on top & mid tier!
  const addKokedama = (x, y, z) => {
    bonsai.add(makeMesh(new THREE.SphereGeometry(0.11, 8, 6), mossMat, { pos: [x, y + 0.12, z], outline: 0.008 }));
    for (let k = 0; k < 4; k++) {
      bonsai.add(makeMesh(new THREE.ConeGeometry(0.03, 0.18, 4), getSolidToon(0x4b8736), {
        pos: [x, y + 0.28, z],
        rot: [(k - 1.5) * 0.25, k * 1.4, 0.2],
      }));
    }
  };
  addKokedama(0.45, 1.11, -0.28);
  addKokedama(0.0, 0.73, 0.02);
  // Spare clay pot & tiny garden trowel at foot
  bonsai.add(makeMesh(new THREE.CylinderGeometry(0.12, 0.09, 0.18, 8), getSolidToon(0xc46b40), { pos: [-0.88, 0.09, 0.65], outline: 0.008 }));
  bonsai.add(makeMesh(new THREE.BoxGeometry(0.04, 0.02, 0.22), woodWarm, { pos: [-0.62, 0.02, 0.68], rot: [0, 0.6, 0] }));
  group.add(bonsai);

  // Large glazed ceramic goldfish pot beside the bonsai rack!
  const gfPot = new THREE.Group();
  gfPot.position.set(GOLDFISH_POT_POS.x, 0.02, GOLDFISH_POT_POS.z);
  const glazeMat = getSolidToon(0x2f6073, { rimStrength: 0.34, specStrength: 0.45, specPower: 32 });
  gfPot.add(makeMesh(new THREE.CylinderGeometry(0.44, 0.30, 0.50, 14), glazeMat, { pos: [0, 0.25, 0], outline: 0.014 }));
  gfPot.add(makeMesh(new THREE.TorusGeometry(0.44, 0.045, 7, 16), glazeMat, { pos: [0, 0.49, 0], rot: [Math.PI / 2, 0, 0], outline: 0.01 }));
  gfPot.add(makeMesh(new THREE.CircleGeometry(0.40, 16), new THREE.MeshBasicMaterial({ color: 0x3b9ec2, transparent: true, opacity: 0.78 }), {
    pos: [0, 0.46, 0],
    rot: [-Math.PI / 2, 0, 0],
    cast: false,
  }));
  // Tiny floating autumn leaf on the goldfish pot water
  gfPot.add(makeMesh(new THREE.PlaneGeometry(0.18, 0.18), createToonMaterial({ map: textures.mapleLeaf, transparent: true, alphaTest: 0.35 }), {
    pos: [0.14, 0.47, -0.10],
    rot: [-Math.PI / 2, 0, 0.8],
    cast: false,
  }));
  group.add(gfPot);

  // Tiered chrysanthemum display stand right of atelier steps (yellow, white, purple rows!)
  const kiku = new THREE.Group();
  kiku.position.set(-4.35, 0.02, 2.25);
  kiku.rotation.y = -0.18;
  const kikuRows = [
    { y: 0.22, z: 0.30, col: 0xf7cf3b }, // vivid golden yellow
    { y: 0.56, z: 0.00, col: 0xfbf8f0 }, // crisp snow white
    { y: 0.90, z: -0.30, col: 0x9b5bc4 }, // rich autumn purple
  ];
  const bloomGeo = new THREE.DodecahedronGeometry(0.15, 1);
  kikuRows.forEach((row) => {
    kiku.add(makeMesh(new THREE.BoxGeometry(1.78, 0.06, 0.32), woodMid, { pos: [0, row.y, row.z], outline: 0.012 }));
    for (const s of [-0.75, 0.75]) {
      kiku.add(makeMesh(new THREE.BoxGeometry(0.06, row.y, 0.06), woodDark, { pos: [s, row.y * 0.5, row.z] }));
    }
    const bMat = getSolidToon(row.col, { rimStrength: 0.34, specStrength: 0.12 });
    const lMat = getSolidToon(0x3f6e33, { rimStrength: 0.2 });
    for (let i = 0; i < 4; i++) {
      const px = lerp(-0.62, 0.62, i / 3);
      kiku.add(makeMesh(new THREE.CylinderGeometry(0.13, 0.095, 0.18, 8), getSolidToon(0xb85e38), { pos: [px, row.y + 0.12, row.z], outline: 0.009 }));
      kiku.add(makeMesh(new THREE.SphereGeometry(0.13, 7, 5), lMat, { pos: [px, row.y + 0.26, row.z], scale: [1.1, 0.7, 1.0] }));
      // Lush fluffy spiky Japanese chrysanthemum bloom (multi-petal rosette!)
      const bHead = new THREE.Group();
      bHead.position.set(px, row.y + 0.42, row.z);
      for (let p = 0; p < 10; p++) {
        const a = (p / 10) * Math.PI * 2;
        bHead.add(makeMesh(new THREE.ConeGeometry(0.042, 0.16, 4), bMat, {
          pos: [Math.cos(a) * 0.068, 0, Math.sin(a) * 0.068],
          rot: [Math.sin(a) * 1.18, 0, -Math.cos(a) * 1.18],
        }));
      }
      bHead.add(makeMesh(bloomGeo, bMat, { scale: [0.68, 0.56, 0.68], outline: 0.008 }));
      kiku.add(bHead);
    }
  });
  group.add(kiku);

  // ---------------------------------------------------------------------------
  // 4. Flowing Stream Ribbon, Shishi-Odoshi, Tsukubai, Arched Bridge & Zigzag Bridge
  // ---------------------------------------------------------------------------
  const streamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uCloudStrength: GLOBAL_UNIFORMS.uCloudStrength,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uCloudStrength;
      void main() {
        vec3 base = mix(vec3(0.46, 0.88, 0.96), vec3(0.20, 0.70, 0.90), smoothstep(0.0, 0.28, min(vUv.x, 1.0 - vUv.x)));
        // Flowing crisp white anime current streaks
        float flow = vUv.y * 8.0 - uTime * 2.4;
        float s1 = step(0.84, sin(flow + sin(vUv.x * 14.0) * 0.8)) * smoothstep(0.1, 0.35, min(vUv.x, 1.0 - vUv.x));
        float edgeFoam = 1.0 - smoothstep(0.06, 0.18 + 0.05 * sin(flow * 1.3), min(vUv.x, 1.0 - vUv.x));
        vec3 col = mix(base, vec3(0.96, 1.0, 1.0), clamp(s1 * 0.65 + edgeFoam * 0.65, 0.0, 0.85));
        col *= mix(1.0, 0.76, uCloudStrength);
        float alpha = 0.72 * smoothstep(0.0, 0.08, min(vUv.x, 1.0 - vUv.x));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Build curved ribbon mesh along STREAM_PTS
  const sSteps = 44;
  const sPos = [], sUv = [], sIdx = [];
  for (let i = 0; i <= sSteps; i++) {
    const t = i / sSteps;
    const sp = sampleStream(t);
    const si = streamInfo(sp.x, sp.z);
    const hw = si.halfW * 0.94;
    const y = getStreamWaterY(t);
    const nx = -sp.tz, nz = sp.tx;
    sPos.push(sp.x - nx * hw, y, sp.z - nz * hw);
    sPos.push(sp.x + nx * hw, y, sp.z + nz * hw);
    sUv.push(0, t, 1, t);
    if (i < sSteps) {
      const a = i * 2;
      sIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  sGeo.setIndex(sIdx);
  sGeo.computeVertexNormals();
  const streamMesh = new THREE.Mesh(sGeo, streamMat);
  streamMesh.renderOrder = 2;
  streamMesh.name = 'StreamWater';
  group.add(streamMesh);

  // Mossy boulders lining the stream banks & splash pool
  const bGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    if (t > 0.42 && t < 0.56) continue; // keep arched bridge clear
    const sp = sampleStream(t);
    const si = streamInfo(sp.x, sp.z);
    const side = i % 2 === 0 ? -1 : 1;
    const bx = sp.x - sp.tz * side * (si.halfW + 0.22 + rng() * 0.14);
    const bz = sp.z + sp.tx * side * (si.halfW + 0.22 + rng() * 0.14);
    const by = getCourtyardY(bx, bz);
    const sc = 0.16 + rng() * 0.18;
    group.add(makeMesh(bGeo, stoneMat, { pos: [bx, by + sc * 0.5, bz], scale: [sc * 1.2, sc * 0.72, sc], rot: [rng(), rng() * 3, rng()], outline: 0.01 }));
  }

  // Shishi-odoshi (rocking bamboo deer-scarer water feature!)
  const shishi = new THREE.Group();
  shishi.position.set(2.38, -0.04, -2.02);
  shishi.rotation.y = -0.58;
  // Twin vertical bamboo support forks
  for (const s of [-0.14, 0.14]) {
    shishi.add(makeMesh(new THREE.CylinderGeometry(0.036, 0.04, 0.58, 7), bambooMat, { pos: [0, 0.29, s], outline: 0.008 }));
  }
  // Thin horizontal bamboo feed spout dripping water into the tip
  shishi.add(makeMesh(new THREE.CylinderGeometry(0.03, 0.032, 0.65, 7), bambooMat, { pos: [0.46, 0.34, 0], outline: 0.008 }));
  shishi.add(makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 7), bambooMat, { pos: [0.28, 0.62, 0], rot: [0, 0, 1.18], outline: 0.008 }));
  // Delicate pouring water thread
  shishi.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.016, 0.28, 6), new THREE.MeshBasicMaterial({ color: 0xaef0ff, transparent: true, opacity: 0.8 }), { pos: [-0.02, 0.50, 0] }));
  // Pivoting hollow rocking bamboo tube (animated in animation.js!)
  const shishiPivot = new THREE.Group();
  shishiPivot.position.set(0, 0.44, 0);
  shishiPivot.add(makeMesh(new THREE.CylinderGeometry(0.052, 0.056, 0.72, 8), bambooMat, { pos: [0.02, 0, 0], rot: [0, 0, Math.PI / 2], outline: 0.01 }));
  shishi.add(shishiPivot);
  // Knocking stone under tail
  shishi.add(makeMesh(new THREE.DodecahedronGeometry(0.14, 0), stoneDark, { pos: [0.28, 0.08, 0], scale: [1.1, 0.65, 1.0], outline: 0.009 }));
  group.add(shishi);

  // Stone tsukubai basin with bamboo ladle beside stream
  const tsuku = new THREE.Group();
  tsuku.position.set(2.82, 0.02, -0.78);
  tsuku.add(makeMesh(new THREE.CylinderGeometry(0.32, 0.38, 0.44, 9), stoneMat, { pos: [0, 0.22, 0], outline: 0.014 }));
  tsuku.add(makeMesh(new THREE.CircleGeometry(0.22, 12), new THREE.MeshBasicMaterial({ color: 0x52c2e8 }), { pos: [0, 0.445, 0], rot: [-Math.PI / 2, 0, 0], cast: false }));
  // Bamboo ladle resting across rim
  tsuku.add(makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 5), bambooDry, { pos: [0.06, 0.47, 0], rot: [0, 0.35, Math.PI / 2] }));
  tsuku.add(makeMesh(new THREE.CylinderGeometry(0.045, 0.042, 0.07, 8), bambooDry, { pos: [-0.14, 0.48, -0.06], outline: 0.006 }));
  group.add(tsuku);

  // Vermilion arched bridge (小拱桥) crossing the stream!
  const bridge = new THREE.Group();
  bridge.position.set(BRIDGE.x, 0.02, BRIDGE.z);
  bridge.rotation.y = BRIDGE.angle;
  const bLen = BRIDGE.length, bW = BRIDGE.width, bH = BRIDGE.archH;
  const planks = 14;
  for (let i = 0; i <= planks; i++) {
    const f = i / planks;
    const x = lerp(-bLen * 0.5, bLen * 0.5, f);
    const y = Math.sin(f * Math.PI) * bH;
    const slope = Math.cos(f * Math.PI) * (bH * Math.PI / bLen);
    bridge.add(makeMesh(new THREE.BoxGeometry(0.19, 0.08, bW), woodWarm, {
      pos: [x, y, 0],
      rot: [0, 0, Math.atan(slope)],
      outline: 0.01,
    }));
  }
  // Curved vermilion railings & brass giboshi finials
  for (const s of [-1, 1]) {
    const rz = s * (bW * 0.5 + 0.02);
    const railPts = [], midPts = [], beamPts = [];
    for (let i = 0; i <= 12; i++) {
      const f = i / 12;
      const x = lerp(-bLen * 0.5, bLen * 0.5, f);
      const y = Math.sin(f * Math.PI) * bH;
      beamPts.push(new THREE.Vector3(x, y - 0.05, rz));
      midPts.push(new THREE.Vector3(x, y + 0.30, rz));
      railPts.push(new THREE.Vector3(x, y + 0.54, rz));
    }
    bridge.add(makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beamPts), 16, 0.065, 6, false), vermMat, { outline: 0.012 }));
    bridge.add(makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midPts), 16, 0.032, 6, false), vermMat));
    bridge.add(makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 16, 0.048, 6, false), vermMat, { outline: 0.012 }));
    // 5 vertical balustrade posts + brass giboshi finials
    for (let k = 0; k <= 4; k++) {
      const f = k / 4;
      const x = lerp(-bLen * 0.5, bLen * 0.5, f);
      const y = Math.sin(f * Math.PI) * bH;
      bridge.add(makeMesh(new THREE.BoxGeometry(0.085, 0.62, 0.085), vermMat, { pos: [x, y + 0.28, rz], outline: 0.01 }));
      if (k === 0 || k === 2 || k === 4) {
        bridge.add(makeMesh(new THREE.SphereGeometry(0.068, 8, 7), brassMat, { pos: [x, y + 0.64, rz], scale: [1, 1.25, 1], outline: 0.008 }));
      }
    }
  }
  group.add(bridge);

  // Downstream zigzag wooden plank bridge (*yatsuhashi*) skimming just above the stream!
  const yatsu = new THREE.Group();
  yatsu.add(makeMesh(new THREE.BoxGeometry(0.95, 0.07, 0.44), woodMid, { pos: [0.12, 0.06, 3.55], rot: [0, 0.24, 0], outline: 0.01 }));
  yatsu.add(makeMesh(new THREE.BoxGeometry(0.95, 0.07, 0.44), woodMid, { pos: [0.88, 0.06, 3.78], rot: [0, -0.28, 0], outline: 0.01 }));
  group.add(yatsu);

  // ---------------------------------------------------------------------------
  // 5. Karesansui Dry Rock Garden (white raked sand, standing rocks, bamboo rake)
  // ---------------------------------------------------------------------------
  const kw = 3.55, kd = 3.95;
  const kx = -6.22, kz = 8.22;
  const kareMat = createToonMaterial({ map: textures.karesansui, rimStrength: 0.10, shadowStrength: 0.24, gradient: 'soft' });
  group.add(makeMesh(new THREE.BoxGeometry(kw, 0.09, kd), kareMat, { pos: [kx, 0.055, kz], cast: false, receive: true, name: 'KaresansuiSand' }));
  // Low dressed-stone curb border around the dry garden
  const borderT = 0.14;
  group.add(makeMesh(new THREE.BoxGeometry(kw + borderT * 2, 0.16, borderT), stoneDark, { pos: [kx, 0.08, kz - kd * 0.5], outline: 0.01 }));
  group.add(makeMesh(new THREE.BoxGeometry(kw + borderT * 2, 0.16, borderT), stoneDark, { pos: [kx, 0.08, kz + kd * 0.5], outline: 0.01 }));
  group.add(makeMesh(new THREE.BoxGeometry(borderT, 0.16, kd), stoneDark, { pos: [kx - kw * 0.5, 0.08, kz], outline: 0.01 }));
  group.add(makeMesh(new THREE.BoxGeometry(borderT, 0.16, kd), stoneDark, { pos: [kx + kw * 0.5, 0.08, kz], outline: 0.01 }));
  // 4 mossy standing Zen rocks matched to the painted concentric ring centers in T.karesansui!
  // UV (u, v) -> x = kx + (u - 0.5)*kw, z = kz + (v - 0.5)*kd
  const zenRocks = [
    { u: 165 / 512, v: 195 / 512, s: [0.42, 0.62, 0.34] },
    { u: 345 / 512, v: 315 / 512, s: [0.36, 0.44, 0.32] },
    { u: 295 / 512, v: 135 / 512, s: [0.24, 0.30, 0.22] },
    { u: 198 / 512, v: 222 / 512, s: [0.18, 0.22, 0.16] },
  ];
  for (const zr of zenRocks) {
    const rx = kx + (zr.u - 0.5) * kw;
    const rz = kz + (zr.v - 0.5) * kd;
    group.add(makeMesh(bGeo, stoneDark, { pos: [rx, 0.10 + zr.s[1] * 0.42, rz], scale: zr.s, rot: [0.1, rng() * 3, 0.1], outline: 0.014 }));
    group.add(makeMesh(new THREE.SphereGeometry(0.4, 7, 5), mossMat, { pos: [rx, 0.11, rz], scale: [zr.s[0] * 1.45, 0.22, zr.s[2] * 1.45], cast: false }));
  }
  // A few crisp red maple leaves resting on the white raked sand + leaning bamboo rake!
  const mapleLeafMat = createToonMaterial({ map: textures.mapleLeaf, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
  [[-6.8, 9.15], [-5.45, 7.65], [-6.15, 8.65], [-5.85, 6.95]].forEach(([lx, lz]) => {
    group.add(makeMesh(new THREE.PlaneGeometry(0.24, 0.24), mapleLeafMat, { pos: [lx, 0.108, lz], rot: [-Math.PI / 2, 0, rng() * 6], cast: false }));
  });
  const rake = new THREE.Group();
  rake.position.set(-7.62, 0.12, 6.32);
  rake.rotation.set(-0.22, 0.45, 0.15);
  rake.add(makeMesh(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6), bambooDry, { pos: [0, 0.65, 0], outline: 0.007 }));
  rake.add(makeMesh(new THREE.BoxGeometry(0.48, 0.05, 0.04), bambooDry, { pos: [0, 0.08, 0], outline: 0.007 }));
  for (let i = -2; i <= 2; i++) {
    rake.add(makeMesh(new THREE.BoxGeometry(0.025, 0.12, 0.02), bambooDry, { pos: [i * 0.095, 0.02, 0] }));
  }
  group.add(rake);

  // ---------------------------------------------------------------------------
  // 6. Red-Felt Bench & Giant Vermilion Umbrella + Leaf Pile w/ Roasted Sweet Potato
  // ---------------------------------------------------------------------------
  const bench = new THREE.Group();
  bench.position.set(-0.68, 0.02, -2.55);
  bench.rotation.y = 0.08;
  const feltMat = getSolidToon(PALETTE.redFelt, { rimStrength: 0.26, shadowStrength: 0.30 });
  // Bench base & overhanging bright red felt cloth
  bench.add(makeMesh(new THREE.BoxGeometry(1.72, 0.09, 0.66), feltMat, { pos: [0, 0.48, 0], outline: 0.014 }));
  bench.add(makeMesh(new THREE.BoxGeometry(1.74, 0.24, 0.04), feltMat, { pos: [0, 0.36, 0.33], outline: 0.01 }));
  bench.add(makeMesh(new THREE.BoxGeometry(1.74, 0.24, 0.04), feltMat, { pos: [0, 0.36, -0.33] }));
  for (const sx of [-0.68, 0.68]) {
    for (const sz of [-0.22, 0.22]) {
      bench.add(makeMesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), woodDark, { pos: [sx, 0.22, sz], outline: 0.009 }));
    }
  }
  // Wooden tray holding 3-color hanami dango skewers & 2 green teacups!
  bench.add(makeMesh(new THREE.BoxGeometry(0.46, 0.03, 0.30), woodDark, { pos: [0.18, 0.54, 0.02], outline: 0.008 }));
  bench.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.09, 0.02, 10), getSolidToon(0xf7f2e6), { pos: [0.08, 0.565, 0.02] }));
  const dangoCols = [0xf4a4b8, 0xfff8ee, 0x7cb052];
  for (let s = 0; s < 2; s++) {
    dangoCols.forEach((c, i) => {
      bench.add(makeMesh(new THREE.SphereGeometry(0.028, 7, 6), getSolidToon(c), {
        pos: [0.04 + i * 0.044, 0.59, -0.02 + s * 0.06],
      }));
    });
  }
  for (const tz of [-0.06, 0.08]) {
    bench.add(makeMesh(new THREE.CylinderGeometry(0.042, 0.032, 0.075, 8), getSolidToon(0x5d7a52), { pos: [0.29, 0.59, tz], outline: 0.007 }));
  }
  group.add(bench);

  // Giant traditional vermilion tea-house umbrella (*nodate-gasa*) towering behind the bench!
  const umb = new THREE.Group();
  umb.position.set(-1.38, 0.02, -2.92);
  umb.add(makeMesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 8), stoneDark, { pos: [0, 0.11, 0], outline: 0.014 }));
  umb.add(makeMesh(new THREE.CylinderGeometry(0.05, 0.055, 2.55, 8), bambooDry, { pos: [0, 1.38, 0], rot: [0.06, 0, -0.10], outline: 0.012 }));
  const umbTop = new THREE.Group();
  umbTop.position.set(0.14, 2.62, 0.08);
  umbTop.rotation.set(0.10, 0, -0.14);
  umbTop.add(makeMesh(new THREE.ConeGeometry(1.52, 0.42, 16, 1, true), getSolidToon(PALETTE.redFelt, { side: THREE.DoubleSide, rimStrength: 0.34, translucency: 0.28, translucencyColor: 0xff6238 }), { outline: 0.016 }));
  umbTop.add(makeMesh(new THREE.CylinderGeometry(0.09, 0.14, 0.14, 8), woodDark, { pos: [0, 0.22, 0] }));
  umb.add(umbTop);
  group.add(umb);

  // Swept pile of glowing autumn leaves with roasting sweet potato & leaning bamboo broom!
  const pile = new THREE.Group();
  pile.position.set(LEAF_PILE_POS.x, 0.02, LEAF_PILE_POS.z);
  const pileCols = [PALETTE.mapleOrange, PALETTE.ginkgoGold, PALETTE.mapleRed, PALETTE.mapleGold];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const r = i < 3 ? rng() * 0.14 : 0.16 + rng() * 0.24;
    pile.add(makeMesh(new THREE.SphereGeometry(0.18 + rng() * 0.09, 7, 5), getSolidToon(pileCols[i % pileCols.length], { rimStrength: 0.24 }), {
      pos: [Math.cos(a) * r, i < 3 ? 0.18 : 0.08, Math.sin(a) * r],
      scale: [1.3, 0.55, 1.15],
      outline: i < 2 ? 0.01 : 0,
    }));
  }
  // Tiny roasting sweet potato peeking out (warm purple skin + glowing ember tint!)
  pile.add(makeMesh(new THREE.CapsuleGeometry(0.055, 0.14, 5, 8), getSolidToon(0x6e2438), { pos: [0.06, 0.24, 0.12], rot: [0.5, 0.4, 1.1], outline: 0.008 }));
  // Leaning bamboo broom nearby
  const broom = new THREE.Group();
  broom.position.set(-0.56, 0, -0.35);
  broom.rotation.set(-0.18, 0.2, 0.24);
  broom.add(makeMesh(new THREE.CylinderGeometry(0.02, 0.02, 1.38, 6), bambooDry, { pos: [0, 0.72, 0], outline: 0.007 }));
  broom.add(makeMesh(new THREE.ConeGeometry(0.18, 0.42, 8), getSolidToon(0x8e6b3e), { pos: [0, 0.20, 0], scale: [1.25, 1, 0.45], outline: 0.009 }));
  pile.add(broom);
  group.add(pile);

  // ---------------------------------------------------------------------------
  // 7. Pinwheel Rack & Row of 4 Jizo Statues (at garden-path / sando junction)
  // ---------------------------------------------------------------------------
  const pinwheelRack = new THREE.Group();
  pinwheelRack.position.set(4.18, 0.02, 5.15);
  pinwheelRack.rotation.y = -0.38;
  // Wooden frame
  for (const s of [-0.68, 0.68]) {
    pinwheelRack.add(makeMesh(new THREE.BoxGeometry(0.09, 1.48, 0.09), woodMid, { pos: [s, 0.74, 0], outline: 0.012 }));
    pinwheelRack.add(makeMesh(new THREE.BoxGeometry(0.09, 0.09, 0.56), woodMid, { pos: [s, 0.05, 0], outline: 0.01 }));
  }
  const pinwheels = [];
  const pwCols = [0xe83f2e, 0xf28224, 0xf7cf38, 0xfff8ec];
  const bladeGeo = new THREE.ConeGeometry(0.072, 0.14, 3);
  bladeGeo.translate(0, 0.07, 0);
  for (let row = 0; row < 3; row++) {
    const ry = 0.52 + row * 0.36;
    pinwheelRack.add(makeMesh(new THREE.BoxGeometry(1.48, 0.08, 0.08), woodWarm, { pos: [0, ry, 0], outline: 0.01 }));
    for (let col = 0; col < 5; col++) {
      const rx = lerp(-0.52, 0.52, col / 4);
      const pwCol = pwCols[(row * 5 + col) % pwCols.length];
      pinwheelRack.add(makeMesh(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 5), bambooDry, { pos: [rx, ry, 0.09], rot: [Math.PI / 2, 0, 0] }));
      const rotor = new THREE.Group();
      rotor.position.set(rx, ry, 0.18);
      const bMat = getSolidToon(pwCol, { side: THREE.DoubleSide, rimStrength: 0.32 });
      for (let b = 0; b < 4; b++) {
        const bl = new THREE.Mesh(bladeGeo, bMat);
        bl.rotation.z = (b * Math.PI) / 2 + 0.35;
        bl.rotation.x = 0.25;
        rotor.add(bl);
      }
      rotor.add(makeMesh(new THREE.SphereGeometry(0.022, 6, 5), getSolidToon(0xfff5d4), {}));
      pinwheelRack.add(rotor);
      pinwheels.push({ rotor, order: col + row * 0.4, phase: rng() * 6.28, speed: 0.8 + rng() * 0.9 });
    }
  }
  group.add(pinwheelRack);

  // Row of 4 cute little Jizo stone statues wearing red bibs & knit beanies!
  const bibMat = getSolidToon(PALETTE.redFelt, { rimStrength: 0.26 });
  const beanieCols = [0xd9382e, 0xe87d2e, 0xc9322c, 0xf09c38];
  for (let i = 0; i < 4; i++) {
    const jizo = new THREE.Group();
    const jx = 4.92 + i * 0.06;
    const jz = 6.38 + i * 0.48;
    jizo.position.set(jx, getCourtyardY(jx, jz) + 0.02, jz);
    jizo.rotation.y = Math.PI * 0.5 - 0.18;
    const s = 0.92 + (i % 2) * 0.10;
    jizo.scale.setScalar(s);
    jizo.add(makeMesh(new THREE.CylinderGeometry(0.16, 0.19, 0.10, 8), stoneDark, { pos: [0, 0.05, 0], outline: 0.009 }));
    jizo.add(makeMesh(new THREE.CylinderGeometry(0.12, 0.15, 0.34, 9), stoneMat, { pos: [0, 0.27, 0], outline: 0.011 }));
    jizo.add(makeMesh(new THREE.SphereGeometry(0.125, 10, 8), stoneMat, { pos: [0, 0.54, 0], outline: 0.011 }));
    // Bright red cloth bib
    jizo.add(makeMesh(new THREE.ConeGeometry(0.13, 0.20, 6), bibMat, { pos: [0, 0.36, 0.08], rot: [0.35, 0, Math.PI], scale: [1, 1, 0.45], outline: 0.007 }));
    // Cozy knit beanie cap!
    jizo.add(makeMesh(new THREE.SphereGeometry(0.132, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), getSolidToon(beanieCols[i], { rimStrength: 0.3 }), { pos: [0, 0.56, 0], outline: 0.008 }));
    jizo.add(makeMesh(new THREE.SphereGeometry(0.032, 6, 5), getSolidToon(0xfff6e6), { pos: [0, 0.70, 0] }));
    // Tiny offerings (tangerine & coin)
    if (i % 2 === 0) {
      jizo.add(makeMesh(new THREE.SphereGeometry(0.042, 7, 6), getSolidToon(0xf28220), { pos: [0.06, 0.12, 0.18] }));
    } else {
      jizo.add(makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 8), brassMat, { pos: [-0.04, 0.105, 0.17] }));
    }
    group.add(jizo);
  }

  // ---------------------------------------------------------------------------
  // 8. Courtyard Path Stone Lanterns & Tiny Moss Mushrooms
  // ---------------------------------------------------------------------------
  const addGardenLantern = (x, z, style = 0) => {
    const lg = new THREE.Group();
    lg.position.set(x, getCourtyardY(x, z) + 0.01, z);
    const glow = new THREE.MeshBasicMaterial({ color: 0xffdf96 });
    lanternGlowMats.push(glow);
    lg.add(makeMesh(new THREE.CylinderGeometry(0.24, 0.30, 0.16, 6), stoneDark, { pos: [0, 0.08, 0], outline: 0.012 }));
    lg.add(makeMesh(new THREE.CylinderGeometry(0.10, 0.12, style === 0 ? 0.62 : 0.44, 8), stoneMat, { pos: [0, style === 0 ? 0.46 : 0.38, 0], outline: 0.012 }));
    const fy = style === 0 ? 0.90 : 0.74;
    lg.add(makeMesh(new THREE.BoxGeometry(0.32, 0.09, 0.32), stoneMat, { pos: [0, fy - 0.12, 0], outline: 0.01 }));
    lg.add(makeMesh(new THREE.BoxGeometry(0.20, 0.24, 0.20), glow, { pos: [0, fy + 0.02, 0], cast: false }));
    lg.add(makeMesh(new THREE.ConeGeometry(0.38, 0.26, 6), stoneMat, { pos: [0, fy + 0.24, 0], outline: 0.014 }));
    lg.add(makeMesh(new THREE.SphereGeometry(0.06, 6, 5), stoneMat, { pos: [0, fy + 0.39, 0] }));
    lg.add(makeMesh(new THREE.SphereGeometry(0.14, 6, 5), mossMat, { pos: [0.10, fy + 0.28, -0.05], scale: [1.1, 0.32, 0.9], cast: false }));
    group.add(lg);
  };
  addGardenLantern(-8.45, 5.15, 0);
  addGardenLantern(2.92, 2.95, 1);
  addGardenLantern(-2.85, 0.65, 1);

  // Cute tiny mushrooms dotted on the mossy mounds
  const mushCapRed = getSolidToon(0xd64830, { rimStrength: 0.28 });
  const mushCapCream = getSolidToon(0xf2d9a8, { rimStrength: 0.24 });
  const mushStem = getSolidToon(0xfff6e8);
  const mushSpots = [[-2.1, 0.2], [-1.7, 1.1], [-3.2, -1.2], [2.4, 0.3], [-10.9, 6.2], [9.8, 6.5]];
  for (const [mx, mz] of mushSpots) {
    for (let k = 0; k < 3; k++) {
      const px = mx + (rng() - 0.5) * 0.45;
      const pz = mz + (rng() - 0.5) * 0.45;
      const py = getCourtyardY(px, pz);
      const sc = 0.65 + rng() * 0.55;
      group.add(makeMesh(new THREE.CylinderGeometry(0.018 * sc, 0.024 * sc, 0.09 * sc, 5), mushStem, { pos: [px, py + 0.045 * sc, pz], cast: false }));
      group.add(makeMesh(new THREE.SphereGeometry(0.058 * sc, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), k === 0 ? mushCapRed : mushCapCream, { pos: [px, py + 0.08 * sc, pz], cast: false }));
    }
  }

  return {
    group,
    shishiPivot,
    pinwheels,
    lanternGlowMats,
    streamMat,
  };
}

function iStone(rng, a, b) {
  return rng() < 0.68 ? a : b;
}
