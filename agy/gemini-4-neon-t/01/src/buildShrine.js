import * as THREE from 'three';
import { TERRACE, PALETTE, createRng, lerp } from './config.js';
import { GLOBAL_UNIFORMS, createToonMaterial, getSolidToon, makeMesh } from './toon.js';

export const CHOZUYA_WATER_POS = new THREE.Vector3(TERRACE.chozuyaX, TERRACE.y + 0.92, TERRACE.chozuyaZ);
export const TORII_TOP_POS = new THREE.Vector3(TERRACE.sandoX, 5.25, TERRACE.toriiZ);
export const INARI_FOX_POS = new THREE.Vector3(10.22, TERRACE.y + 0.04, -7.85);

/**
 * Helper: curved braided shimenawa rope + crisp white zigzag paper shide strips
 */
export function buildShimenawa(span, thickness = 0.14, sag = 0.24, shideCount = 4, swayingOut = null, worldX = 0, worldZ = 0) {
  const g = new THREE.Group();
  const ropeMat = getSolidToon(0xdcc286, { rimStrength: 0.24 });
  const shideMat = getSolidToon(0xfffaf2, { side: THREE.DoubleSide, rimStrength: 0.2 });

  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const f = i / 12;
    pts.push(new THREE.Vector3(lerp(-span * 0.5, span * 0.5, f), -Math.sin(f * Math.PI) * sag, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 18, thickness, 8, false);
  // Plump tapered middle, slim ends (classic shimenawa silhouette!)
  const gp = geo.attributes.position;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < gp.count; i++) {
    const t = Math.min(1, Math.floor(i / 9) / 18);
    const c = curve.getPointAt(t);
    const swell = 0.35 + 0.95 * Math.sin(t * Math.PI);
    tmp.fromBufferAttribute(gp, i).sub(c).multiplyScalar(swell).add(c);
    gp.setXYZ(i, tmp.x, tmp.y, tmp.z);
  }
  geo.computeVertexNormals();
  g.add(makeMesh(geo, ropeMat, { outline: 0.012 }));

  // Crisp zigzag white paper shide hanging from rope
  const shideShape = new THREE.Shape();
  shideShape.moveTo(-0.04, 0); shideShape.lineTo(0.04, 0);
  shideShape.lineTo(0.07, -0.10); shideShape.lineTo(0.01, -0.12);
  shideShape.lineTo(0.06, -0.22); shideShape.lineTo(-0.02, -0.24);
  shideShape.lineTo(0.03, -0.34); shideShape.lineTo(-0.05, -0.32);
  shideShape.lineTo(-0.01, -0.21); shideShape.lineTo(-0.06, -0.19);
  shideShape.lineTo(-0.01, -0.09);
  shideShape.closePath();
  const shideGeo = new THREE.ShapeGeometry(shideShape);

  for (let i = 0; i < shideCount; i++) {
    const f = (i + 1) / (shideCount + 1);
    const p = curve.getPointAt(f);
    const sp = new THREE.Group();
    sp.position.set(p.x, p.y - thickness * 0.55, 0.02);
    const scale = 0.85 + (thickness / 0.14) * 0.25;
    sp.scale.setScalar(scale);
    sp.add(makeMesh(shideGeo, shideMat, { cast: false }));
    g.add(sp);
    if (swayingOut) {
      swayingOut.push({ obj: sp, baseRotZ: 0, amp: 0.09, freq: 2.1, phase: i * 1.1, gustMult: 6.0, x: worldX + p.x, z: worldZ });
    }
  }
  return g;
}

export function buildShrine(textures) {
  const group = new THREE.Group();
  group.name = 'ShrineComplex';
  const rng = createRng(707);

  const sx = TERRACE.sandoX; // 7.6
  const ty = TERRACE.y;      // 3.45

  const vermMat = createToonMaterial({ map: textures.vermilion, rimStrength: 0.30, specStrength: 0.18, shadowStrength: 0.30 });
  const darkBaseMat = getSolidToon(0x28272b, { rimStrength: 0.22, specStrength: 0.22 });
  const woodDark = createToonMaterial({ map: textures.woodDark, rimStrength: 0.16 });
  const woodMid = createToonMaterial({ map: textures.woodMid, rimStrength: 0.18 });
  const woodLight = createToonMaterial({ map: textures.woodLight, rimStrength: 0.18 });
  const plasterMat = createToonMaterial({ map: textures.plaster, rimStrength: 0.14 });
  const roofMat = createToonMaterial({ map: textures.roofTile, rimStrength: 0.26, specStrength: 0.40, specPower: 26, specColor: 0xdbe8ff });
  const roofBarkMat = getSolidToon(0x3a3234, { rimStrength: 0.24, specStrength: 0.28 });
  const stoneMat = createToonMaterial({ map: textures.stone, color: 0xd8d3ca, rimStrength: 0.16 });
  const stoneDark = createToonMaterial({ map: textures.stone, color: 0x9b978e, rimStrength: 0.14 });
  const brassMat = getSolidToon(PALETTE.brassBright, { rimStrength: 0.44, specStrength: 0.68, specPower: 36 });
  const mossMat = getSolidToon(PALETTE.mossBright, { rimStrength: 0.2 });

  const swayingProps = [];
  const lanternGlowMats = [];
  const banners = [];
  const lanternPerches = [];

  // ---------------------------------------------------------------------------
  // 1. Main Vermilion Torii & Shrine Name Stone Pillar (front-right cell)
  // ---------------------------------------------------------------------------
  function makeTorii(height, pillarSpan, isHero = true) {
    const tg = new THREE.Group();
    const r = height * 0.044;
    const hw = pillarSpan * 0.5;
    for (const s of [-1, 1]) {
      // Black stone *nemaki* pillar collar & footing
      tg.add(makeMesh(new THREE.CylinderGeometry(r * 1.24, r * 1.38, height * 0.14, 12), darkBaseMat, {
        pos: [s * hw, height * 0.07, 0],
        outline: isHero ? 0.016 : 0.008,
      }));
      // Slightly inward-leaning *hashira* vermilion pillar (classic myojin-torii grace!)
      tg.add(makeMesh(new THREE.CylinderGeometry(r * 0.90, r * 1.06, height * 0.88, 12), vermMat, {
        pos: [s * (hw - height * 0.015), height * 0.54, 0],
        rot: [0, 0, s * 0.032],
        outline: isHero ? 0.018 : 0.008,
      }));
      // Black ring collar (*daiwa*) near top
      tg.add(makeMesh(new THREE.CylinderGeometry(r * 1.12, r * 1.04, height * 0.04, 10), darkBaseMat, {
        pos: [s * (hw - height * 0.028), height * 0.91, 0],
      }));
    }
    // Lower tie beam (*nuki*) piercing both pillars
    tg.add(makeMesh(new THREE.BoxGeometry(pillarSpan * 1.32, height * 0.056, r * 1.4), vermMat, {
      pos: [0, height * 0.77, 0],
      outline: isHero ? 0.016 : 0.008,
    }));
    // Graceful upturned top lintel (*kasagi* + *shimaki*)
    const topSpan = pillarSpan * 1.56;
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const f = (i + 0.5) / segs - 0.5; // -0.5..0.5
      const x = f * topSpan;
      const lift = Math.pow(Math.abs(f) * 2, 2.2) * height * 0.058;
      const tilt = Math.sign(f) * Math.pow(Math.abs(f) * 2, 1.2) * 0.24;
      const sw = topSpan / segs + 0.04;
      tg.add(makeMesh(new THREE.BoxGeometry(sw, height * 0.058, r * 2.3), vermMat, {
        pos: [x, height * 0.955 + lift, 0],
        rot: [0, 0, tilt],
        outline: isHero ? 0.014 : 0,
      }));
      tg.add(makeMesh(new THREE.BoxGeometry(sw + 0.01, height * 0.042, r * 2.75), darkBaseMat, {
        pos: [x, height * 0.998 + lift, 0],
        rot: [0, 0, tilt],
        outline: isHero ? 0.012 : 0,
      }));
    }
    // Center strut (*gakuzuka*) & golden plaque ("星秋神社")
    if (isHero) {
      tg.add(makeMesh(new THREE.BoxGeometry(0.54, 0.88, 0.14), darkBaseMat, { pos: [0, height * 0.86, 0.06], outline: 0.012 }));
      tg.add(makeMesh(new THREE.PlaneGeometry(0.48, 0.80), new THREE.MeshBasicMaterial({ map: textures.toriiPlaque }), { pos: [0, height * 0.86, 0.135] }));
      const shime = buildShimenawa(pillarSpan * 0.88, 0.13, 0.24, 4, swayingProps, sx, TERRACE.toriiZ);
      shime.position.set(0, height * 0.74, 0.14);
      tg.add(shime);
    }
    return tg;
  }

  const mainTorii = makeTorii(5.15, 2.95, true);
  mainTorii.position.set(sx, 0.02, TERRACE.toriiZ);
  mainTorii.name = 'MainTorii';
  group.add(mainTorii);

  // Shrine name stone pillar (*shago-hyo*) beside the torii!
  const pillarG = new THREE.Group();
  pillarG.position.set(sx - 2.38, 0.02, TERRACE.toriiZ + 0.42);
  pillarG.add(makeMesh(new THREE.BoxGeometry(0.62, 0.24, 0.62), stoneDark, { pos: [0, 0.12, 0], outline: 0.014 }));
  pillarG.add(makeMesh(new THREE.BoxGeometry(0.42, 2.05, 0.42), stoneMat, { pos: [0, 1.24, 0], outline: 0.015 }));
  pillarG.add(makeMesh(new THREE.PlaneGeometry(0.36, 1.18), new THREE.MeshBasicMaterial({ map: textures.stonePillar }), { pos: [0, 1.48, 0.215] }));
  group.add(pillarG);

  // ---------------------------------------------------------------------------
  // 2. Worn Mossy Stone Stairs (17 steps rising from courtyard to terrace!) + Lanterns + Chochin
  // ---------------------------------------------------------------------------
  const nSteps = 17;
  const z0 = TERRACE.stairsZStart; // 3.1
  const z1 = TERRACE.stairsZEnd;   // -4.05
  const sw = TERRACE.stairsWidth;  // 2.55
  const run = (z0 - z1) / nSteps;
  const rise = ty / nSteps;
  const mLeafMat = createToonMaterial({ map: textures.mapleLeaf, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });

  for (let i = 0; i < nSteps; i++) {
    const sy = (i + 1) * rise;
    const sz = z0 - (i + 0.5) * run;
    // Slightly subdivided step with subtle worn dip in the center!
    const geo = new THREE.BoxGeometry(sw, sy + 0.06, run + 0.08, 8, 1, 1);
    const gp = geo.attributes.position;
    for (let k = 0; k < gp.count; k++) {
      if (gp.getY(k) > 0) {
        const xn = gp.getX(k) / (sw * 0.5); // -1..1
        const dip = (1 - xn * xn) * 0.032;  // worn smooth by generations of footsteps!
        gp.setY(k, gp.getY(k) - dip);
      }
    }
    geo.computeVertexNormals();
    group.add(makeMesh(geo, i % 3 === 0 ? stoneDark : stoneMat, {
      pos: [sx, (sy - 0.06) * 0.5, sz],
      outline: 0.008,
    }));
    // Moss tufts tucked along stair edges & occasional fallen red leaves
    if (i % 2 === 0) {
      const side = i % 4 === 0 ? -1 : 1;
      group.add(makeMesh(new THREE.SphereGeometry(0.14, 6, 5), mossMat, {
        pos: [sx + side * (sw * 0.45), sy + 0.01, sz],
        scale: [1.1, 0.35, 1.3],
        cast: false,
      }));
    }
    if (rng() < 0.65) {
      group.add(makeMesh(new THREE.PlaneGeometry(0.22, 0.22), mLeafMat, {
        pos: [sx + (rng() - 0.5) * (sw - 0.45), sy + 0.01, sz + (rng() - 0.5) * 0.14],
        rot: [-Math.PI / 2, 0, rng() * 6],
        cast: false,
      }));
    }
  }
  // Low stepped stone retaining cheek walls (*tamagaki* curb) flanking the stairs
  for (const s of [-1, 1]) {
    const cx = sx + s * (sw * 0.5 + 0.18);
    const len = Math.hypot(z0 - z1, ty);
    const ang = Math.atan2(ty, z0 - z1);
    group.add(makeMesh(new THREE.BoxGeometry(0.32, 0.48, len + 0.3), stoneDark, {
      pos: [cx, ty * 0.5 + 0.06, (z0 + z1) * 0.5],
      rot: [ang, 0, 0],
      outline: 0.014,
    }));
  }

  // 3 Paired *Toro* Stone Lanterns flanking the stone stairs!
  function addStoneLantern(x, y, z) {
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    const gm = new THREE.MeshBasicMaterial({ color: 0xffdf94 });
    lanternGlowMats.push(gm);
    lg.add(makeMesh(new THREE.BoxGeometry(0.62, 0.18, 0.62), stoneDark, { pos: [0, 0.09, 0], outline: 0.013 }));
    lg.add(makeMesh(new THREE.CylinderGeometry(0.14, 0.17, 0.72, 8), stoneMat, { pos: [0, 0.54, 0], outline: 0.013 }));
    lg.add(makeMesh(new THREE.BoxGeometry(0.46, 0.14, 0.46), stoneMat, { pos: [0, 0.96, 0], outline: 0.012 }));
    lg.add(makeMesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), gm, { pos: [0, 1.20, 0], cast: false }));
    for (const ax of [-0.14, 0.14]) {
      for (const az of [-0.14, 0.14]) {
        lg.add(makeMesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), stoneDark, { pos: [ax, 1.20, az] }));
      }
    }
    lg.add(makeMesh(new THREE.ConeGeometry(0.54, 0.30, 4), stoneMat, { pos: [0, 1.52, 0], rot: [0, Math.PI / 4, 0], outline: 0.015 }));
    lg.add(makeMesh(new THREE.SphereGeometry(0.08, 7, 6), stoneMat, { pos: [0, 1.71, 0], outline: 0.009 }));
    lg.add(makeMesh(new THREE.SphereGeometry(0.18, 6, 5), mossMat, { pos: [0.14, 1.56, -0.06], scale: [1.1, 0.3, 0.9], cast: false }));
    group.add(lg);
    lanternPerches.push(new THREE.Vector3(x, y + 1.80, z));
  }
  const stairLanterns = [
    { z: 3.35, y: 0.02 },
    { z: -0.45, y: 1.72 },
    { z: -4.15, y: ty },
  ];
  for (const sl of stairLanterns) {
    for (const s of [-1, 1]) {
      // Stone pedestal under the mid-stair lantern so it's solidly grounded!
      if (sl.y > 0.5 && sl.y < ty - 0.1) {
        group.add(makeMesh(new THREE.BoxGeometry(0.68, sl.y, 0.68), stoneDark, { pos: [sx + s * 2.02, sl.y * 0.5, sl.z], outline: 0.012 }));
      }
      addStoneLantern(sx + s * 2.02, sl.y, sl.z);
    }
  }

  // Two draped overhead strings of swaying paper *chochin* lanterns across the sando!
  const addLanternString = (z, baseY, height) => {
    const span = 4.35;
    for (const s of [-1, 1]) {
      group.add(makeMesh(new THREE.CylinderGeometry(0.045, 0.055, height, 7), woodDark, { pos: [sx + s * (span * 0.5), baseY + height * 0.5, z], outline: 0.01 }));
    }
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      pts.push(new THREE.Vector3(sx + lerp(-span * 0.5, span * 0.5, f), baseY + height - 0.08 - Math.sin(f * Math.PI) * 0.38, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    group.add(makeMesh(new THREE.TubeGeometry(curve, 16, 0.012, 4, false), darkBaseMat, { cast: false }));
    const count = 7;
    for (let i = 1; i <= count; i++) {
      const f = i / (count + 1);
      const p = curve.getPointAt(f);
      const cg = new THREE.Group();
      cg.position.copy(p);
      const gm = new THREE.MeshBasicMaterial({ color: 0xffe2a2 });
      lanternGlowMats.push(gm);
      cg.add(makeMesh(new THREE.SphereGeometry(0.14, 10, 8), gm, { pos: [0, -0.22, 0], scale: [1, 1.32, 1], outline: 0.01 }));
      cg.add(makeMesh(new THREE.TorusGeometry(0.135, 0.02, 5, 12), getSolidToon(PALETTE.vermilionBright), { pos: [0, -0.10, 0], rot: [Math.PI / 2, 0, 0] }));
      cg.add(makeMesh(new THREE.TorusGeometry(0.135, 0.02, 5, 12), getSolidToon(PALETTE.vermilionBright), { pos: [0, -0.34, 0], rot: [Math.PI / 2, 0, 0] }));
      group.add(cg);
      swayingProps.push({ obj: cg, baseRotZ: 0, amp: 0.06, freq: 1.8, phase: i * 0.8 + z, gustMult: 5.5, x: p.x, z });
    }
  };
  addLanternString(5.55, 0.02, 3.85);
  addLanternString(-0.45, 1.72, 3.65);

  // ---------------------------------------------------------------------------
  // 3. Chozuya (手水舍) with Floating Flowers, Ladles & Overflow Waterfall!
  // ---------------------------------------------------------------------------
  const cz = new THREE.Group();
  cz.position.set(TERRACE.chozuyaX, ty, TERRACE.chozuyaZ);
  cz.name = 'Chozuya';
  for (const px of [-0.95, 0.95]) {
    for (const pz of [-0.72, 0.72]) {
      cz.add(makeMesh(new THREE.CylinderGeometry(0.10, 0.11, 2.05, 8), woodDark, { pos: [px, 1.02, pz], outline: 0.013 }));
    }
  }
  cz.add(makeMesh(new THREE.BoxGeometry(2.15, 0.12, 0.14), woodDark, { pos: [0, 1.86, 0.72], outline: 0.01 }));
  cz.add(makeMesh(new THREE.BoxGeometry(2.15, 0.12, 0.14), woodDark, { pos: [0, 1.86, -0.72], outline: 0.01 }));
  for (const s of [-1, 1]) {
    cz.add(makeMesh(new THREE.BoxGeometry(2.85, 0.12, 1.38), roofMat, {
      pos: [0, 2.34, s * 0.56],
      rot: [s * 0.44, 0, 0],
      outline: 0.015,
    }));
  }
  cz.add(makeMesh(new THREE.BoxGeometry(3.0, 0.18, 0.18), darkBaseMat, { pos: [0, 2.66, 0], outline: 0.014 }));
  // Carved stone water basin (*tsukubai* trough)
  cz.add(makeMesh(new THREE.BoxGeometry(1.38, 0.72, 0.88), stoneMat, { pos: [0, 0.40, 0], outline: 0.015 }));
  cz.add(makeMesh(new THREE.PlaneGeometry(1.14, 0.66), new THREE.MeshBasicMaterial({ color: 0x3ebce3 }), { pos: [0, 0.77, 0], rot: [-Math.PI / 2, 0, 0], cast: false }));
  // Lush *hana-chozu* tiny petaled flower rosettes floating cleanly in the basin!
  const hanaCols = [0xe8483c, 0xf7cf3c, 0x8664e0, 0xff92b2, 0xf58424, 0xfff8f0, 0xc93224];
  for (let i = 0; i < 24; i++) {
    const fg = new THREE.Group();
    fg.position.set((rng() - 0.5) * 0.94, 0.785, (rng() - 0.5) * 0.48);
    const pm = getSolidToon(hanaCols[i % hanaCols.length], { rimStrength: 0.34 });
    const petals = 5;
    const rad = 0.032 + rng() * 0.018;
    for (let p = 0; p < petals; p++) {
      const a = (p / petals) * Math.PI * 2;
      fg.add(new THREE.Mesh(new THREE.SphereGeometry(rad * 0.62, 5, 4), pm));
      fg.children[fg.children.length - 1].position.set(Math.cos(a) * rad * 0.75, 0, Math.sin(a) * rad * 0.75);
      fg.children[fg.children.length - 1].scale.set(1, 0.38, 1);
    }
    fg.add(new THREE.Mesh(new THREE.SphereGeometry(rad * 0.38, 5, 4), getSolidToon(0xffe066)));
    cz.add(fg);
  }
  // Bamboo water supply pipe + pouring stream + row of 3 wooden ladles (*hishaku*)
  const bambooMat = getSolidToon(0x7d9848, { rimStrength: 0.24 });
  const bambooDry = getSolidToon(0xc8ad72, { rimStrength: 0.2 });
  cz.add(makeMesh(new THREE.CylinderGeometry(0.04, 0.04, 1.32, 8), bambooMat, { pos: [0, 1.06, -0.34], rot: [0, 0, Math.PI / 2], outline: 0.008 }));
  for (const lx of [-0.36, 0.0, 0.36]) {
    cz.add(makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 6), bambooMat, { pos: [lx, 1.02, -0.22], rot: [1.18, 0, 0] }));
    cz.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.016, 0.24, 6), new THREE.MeshBasicMaterial({ color: 0xbaf4ff, transparent: true, opacity: 0.85 }), { pos: [lx, 0.89, -0.12] }));
  }
  for (const lx of [-0.34, 0.06, 0.42]) {
    cz.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.48, 5), bambooDry, { pos: [lx, 0.80, 0.14], rot: [Math.PI / 2, 0, 0.06] }));
    cz.add(makeMesh(new THREE.CylinderGeometry(0.045, 0.042, 0.065, 8), bambooDry, { pos: [lx, 0.81, -0.10], outline: 0.006 }));
  }
  group.add(cz);

  // Overflow narrow bamboo runoff trough + shimmering WATERFALL tumbling down the ishigaki into the stream!
  const fallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: GLOBAL_UNIFORMS.uTime, uCloudStrength: GLOBAL_UNIFORMS.uCloudStrength },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uCloudStrength;
      void main() {
        float yFlow = vUv.y * 6.0 + uTime * 5.2;
        float s = step(0.35, sin(yFlow + sin(vUv.x * 12.0) * 0.7));
        vec3 col = mix(vec3(0.36, 0.82, 0.96), vec3(0.95, 0.99, 1.0), s * 0.72 + (1.0 - smoothstep(0.0, 0.14, vUv.y)) * 0.7);
        col *= mix(1.0, 0.78, uCloudStrength);
        float a = 0.82 * smoothstep(0.0, 0.15, min(vUv.x, 1.0 - vUv.x));
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  // Bamboo spout leading directly out of the stone basin rim to ishigaki lip at (2.22, ty, -4.02)
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(TERRACE.chozuyaX - 0.38, ty + 0.66, TERRACE.chozuyaZ + 0.38),
    new THREE.Vector3(2.42, ty + 0.28, -4.45),
    new THREE.Vector3(2.22, ty + 0.09, -4.02),
  ]);
  group.add(makeMesh(new THREE.TubeGeometry(spoutCurve, 12, 0.075, 8, false), bambooMat, { outline: 0.01 }));
  // Falling vertical curved waterfall ribbon down into the splash pool at (2.22, -0.05, -3.28)!
  const wfShape = new THREE.PlaneGeometry(0.42, ty + 0.28, 6, 16);
  const wfp = wfShape.attributes.position;
  for (let i = 0; i < wfp.count; i++) {
    const yn = Math.max(0, 1.0 - (wfp.getY(i) + (ty + 0.28) * 0.5) / (ty + 0.28));
    wfp.setZ(i, Math.pow(yn, 1.35) * 0.72);
  }
  wfShape.computeVertexNormals();
  const wfMesh = new THREE.Mesh(wfShape, fallMat);
  wfMesh.position.set(2.22, ty * 0.5 - 0.06, -4.02);
  wfMesh.renderOrder = 3;
  group.add(wfMesh);
  // Fluffy soft overlapping anime foam cloud puffs at waterfall splash landing!
  const foamMat = getSolidToon(0xf4fcff, { rimStrength: 0.15 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    group.add(makeMesh(new THREE.SphereGeometry(0.14 + (i % 2) * 0.06, 7, 5), foamMat, {
      pos: [2.22 + Math.cos(a) * 0.20, -0.01 + (i % 2) * 0.04, -3.28 + Math.sin(a) * 0.16],
      scale: [1.3, 0.55, 1.15],
      cast: false,
    }));
  }

  // ---------------------------------------------------------------------------
  // 4. Shrine Hall (社殿) — curved roof, chigi, katsuogi, shimenawa, bell, mirror!
  // ---------------------------------------------------------------------------
  const hall = new THREE.Group();
  hall.position.set(sx, ty, TERRACE.hallZ);
  hall.name = 'ShrineHall';
  const hw = 3.75, hd = 3.05, hh = 2.05;
  // Raised wooden veranda plinth + front stairs
  hall.add(makeMesh(new THREE.BoxGeometry(hw + 0.45, 0.58, hd + 1.05), stoneDark, { pos: [0, 0.29, 0.28], outline: 0.016 }));
  hall.add(makeMesh(new THREE.BoxGeometry(hw + 0.55, 0.14, hd + 1.15), woodMid, { pos: [0, 0.62, 0.28], outline: 0.014 }));
  for (let i = 0; i < 4; i++) {
    hall.add(makeMesh(new THREE.BoxGeometry(1.42, 0.14, 0.24), woodLight, { pos: [0, 0.52 - i * 0.14, hd * 0.5 + 0.92 + i * 0.22], outline: 0.01 }));
  }
  // Vermilion veranda railings (*koran*)
  for (const s of [-1, 1]) {
    hall.add(makeMesh(new THREE.BoxGeometry(1.22, 0.08, 0.08), vermMat, { pos: [s * 1.42, 1.08, hd * 0.5 + 0.78], outline: 0.009 }));
    hall.add(makeMesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), vermMat, { pos: [s * 2.02, 0.88, hd * 0.5 + 0.78], outline: 0.009 }));
    hall.add(makeMesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), vermMat, { pos: [s * 0.82, 0.88, hd * 0.5 + 0.78], outline: 0.009 }));
    hall.add(makeMesh(new THREE.SphereGeometry(0.06, 7, 6), brassMat, { pos: [s * 0.82, 1.16, hd * 0.5 + 0.78] }));
  }
  // Hall body walls (recessed dark-warm inner sanctum visible through half-open doors!)
  hall.add(makeMesh(new THREE.BoxGeometry(hw, hh, 0.16), plasterMat, { pos: [0, 0.68 + hh * 0.5, -hd * 0.5], outline: 0.015 }));
  for (const s of [-1, 1]) {
    hall.add(makeMesh(new THREE.BoxGeometry(0.16, hh, hd), plasterMat, { pos: [s * (hw * 0.5), 0.68 + hh * 0.5, 0], outline: 0.015 }));
    hall.add(makeMesh(new THREE.BoxGeometry(0.20, hh + 0.1, 0.20), vermMat, { pos: [s * (hw * 0.5 + 0.04), 0.68 + hh * 0.5, hd * 0.5], outline: 0.014 }));
    hall.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.12, hh, 10), vermMat, { pos: [s * 1.45, 0.68 + hh * 0.5, hd * 0.5 + 0.76], outline: 0.013 }));
    // Front wall flanking half-open center doors
    hall.add(makeMesh(new THREE.BoxGeometry(1.18, hh, 0.14), plasterMat, { pos: [s * 1.28, 0.68 + hh * 0.5, hd * 0.5], outline: 0.012 }));
  }
  // Dark warm interior back wall panel + gleaming sacred round MIRROR (*shinkyo*), *gohei* wand & offerings!
  hall.add(makeMesh(new THREE.BoxGeometry(1.75, hh - 0.1, 0.18), getSolidToon(0x2d1e18, { rimStrength: 0.08 }), { pos: [0, 0.68 + hh * 0.5, -0.92] }));
  hall.add(makeMesh(new THREE.BoxGeometry(0.95, 0.42, 0.48), woodLight, { pos: [0, 0.90, -0.15], outline: 0.009 }));
  hall.add(makeMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 20), brassMat, { pos: [0, 1.50, -0.15], rot: [Math.PI / 2, 0, 0], outline: 0.009 }));
  hall.add(new THREE.Mesh(new THREE.CircleGeometry(0.28, 20), new THREE.MeshBasicMaterial({ color: 0xfff8dc })));
  hall.children[hall.children.length - 1].position.set(0, 1.50, -0.11);
  // White zigzag *gohei* wands flanking the mirror
  for (const s of [-0.46, 0.46]) {
    hall.add(makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 5), woodLight, { pos: [s, 1.32, 0.05] }));
    hall.add(makeMesh(new THREE.BoxGeometry(0.12, 0.26, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }), { pos: [s, 1.44, 0.06] }));
  }
  // Tiny *sanbo* offering tray with white mochi & orange!
  hall.add(makeMesh(new THREE.BoxGeometry(0.28, 0.10, 0.22), woodLight, { pos: [0, 1.15, 0.25] }));
  hall.add(makeMesh(new THREE.SphereGeometry(0.065, 7, 5), getSolidToon(0xfffaf0), { pos: [0, 1.24, 0.25], scale: [1.3, 0.6, 1.3] }));
  // Half-open vermilion lattice shrine doors!
  for (const s of [-1, 1]) {
    const d = new THREE.Group();
    d.position.set(s * 0.68, 0.68, hd * 0.5);
    d.rotation.y = s * -0.92; // swung welcomingly open!
    d.add(makeMesh(new THREE.BoxGeometry(0.62, hh - 0.18, 0.06), vermMat, { pos: [-s * 0.31, (hh - 0.18) * 0.5, 0], outline: 0.01 }));
    d.add(makeMesh(new THREE.BoxGeometry(0.46, hh - 0.48, 0.07), woodDark, { pos: [-s * 0.31, (hh - 0.18) * 0.5, 0] }));
    hall.add(d);
  }
  // Faint warm golden interior shrine sanctum PointLight
  const shrineLight = new THREE.PointLight(0xffd282, 3.2, 5.2, 1.3);
  shrineLight.position.set(0, 1.75, 0.45);
  hall.add(shrineLight);

  // Slatted wooden *saisen-bako* offering box, graceful shimenawa, brass bell (*suzu*) & braided bell rope!
  hall.add(makeMesh(new THREE.BoxGeometry(1.08, 0.52, 0.48), woodMid, { pos: [0, 0.94, hd * 0.5 + 0.52], outline: 0.012 }));
  const hShime = buildShimenawa(2.65, 0.125, 0.22, 4, swayingProps, sx, TERRACE.hallZ + hd * 0.5 + 0.85);
  hShime.position.set(0, 2.66, hd * 0.5 + 0.84);
  hall.add(hShime);
  // Brass bell + colorful braided red-white bell rope (*suzu-o*)
  hall.add(makeMesh(new THREE.SphereGeometry(0.16, 12, 10), brassMat, { pos: [0, 2.28, hd * 0.5 + 0.72], outline: 0.01 }));
  for (let i = 0; i < 6; i++) {
    hall.add(makeMesh(new THREE.SphereGeometry(0.055 + (i === 4 ? 0.025 : 0), 8, 6), getSolidToon(i % 2 === 0 ? PALETTE.redFelt : 0xfff8ee), {
      pos: [0, 2.08 - i * 0.16, hd * 0.5 + 0.72],
      scale: [1, 1.35, 1],
    }));
  }

  // Gracefully curved *nagare-zukuri* roof + crossed *chigi* finials & *katsuogi* ridge logs!
  const rW = hw + 1.35;
  const rProfile = new THREE.Shape();
  rProfile.moveTo(-2.35, -0.15);
  rProfile.quadraticCurveTo(-1.05, 0.35, 0, 1.42);
  rProfile.quadraticCurveTo(1.25, 0.42, 2.95, -0.32); // sweeping extended front canopy!
  rProfile.lineTo(2.90, -0.48);
  rProfile.quadraticCurveTo(1.20, 0.24, 0, 1.22);
  rProfile.quadraticCurveTo(-1.05, 0.18, -2.30, -0.32);
  rProfile.closePath();
  const hrGeo = new THREE.ExtrudeGeometry(rProfile, { depth: rW, bevelEnabled: false, curveSegments: 16 });
  hrGeo.rotateY(Math.PI / 2);
  hrGeo.translate(-rW * 0.5, 2.86, 0.15);
  hall.add(makeMesh(hrGeo, roofBarkMat, { outline: 0.018, name: 'ShrineRoof' }));
  // Ridge beam + 3 gold-capped *katsuogi* logs + crossed *chigi* finials!
  hall.add(makeMesh(new THREE.BoxGeometry(rW + 0.22, 0.24, 0.24), darkBaseMat, { pos: [0, 4.28, 0.15], outline: 0.014 }));
  for (let i = -1; i <= 1; i++) {
    hall.add(makeMesh(new THREE.CylinderGeometry(0.10, 0.10, 0.68, 8), darkBaseMat, { pos: [i * 0.95, 4.44, 0.15], rot: [Math.PI / 2, 0, 0], outline: 0.01 }));
  }
  for (const sxC of [-rW * 0.36, rW * 0.36]) {
    for (const s of [-1, 1]) {
      hall.add(makeMesh(new THREE.BoxGeometry(0.10, 1.15, 0.16), darkBaseMat, {
        pos: [sxC, 4.55, 0.15],
        rot: [s * 0.68, 0, 0],
        outline: 0.012,
      }));
      hall.add(makeMesh(new THREE.BoxGeometry(0.12, 0.16, 0.18), brassMat, {
        pos: [sxC, 4.95, 0.15 - s * 0.32],
        rot: [s * 0.68, 0, 0],
      }));
    }
  }
  group.add(hall);

  // ---------------------------------------------------------------------------
  // 5. Pair of Sculpted *Komainu* Guardian Lion-Dogs, Ema Rack, Omikuji & Sake Barrels
  // ---------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const k = new THREE.Group();
    k.position.set(sx + s * 1.98, ty, TERRACE.hallZ + 2.55);
    k.rotation.y = -s * 0.28;
    k.add(makeMesh(new THREE.BoxGeometry(0.76, 0.48, 0.84), stoneDark, { pos: [0, 0.24, 0], outline: 0.014 }));
    // Seated stylized stone guardian lion-dog silhouette
    k.add(makeMesh(new THREE.SphereGeometry(0.24, 9, 8), stoneMat, { pos: [0, 0.68, -0.10], scale: [0.9, 1.05, 1.15], outline: 0.012 }));
    k.add(makeMesh(new THREE.SphereGeometry(0.26, 9, 8), stoneMat, { pos: [0, 0.92, 0.12], scale: [1.05, 1.0, 0.95], outline: 0.012 })); // broad chest
    k.add(makeMesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat, { pos: [0, 1.18, 0.16], scale: [1.08, 0.98, 1.05], outline: 0.012 })); // curly mane & head
    k.add(makeMesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), stoneMat, { pos: [0, 1.14, 0.34] })); // snout
    for (const lx of [-0.11, 0.11]) {
      k.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.065, 0.42, 6), stoneMat, { pos: [lx, 0.68, 0.24], outline: 0.008 }));
    }
    k.add(makeMesh(new THREE.ConeGeometry(0.12, 0.36, 6), stoneMat, { pos: [0, 0.92, -0.32], rot: [-0.45, 0, 0], outline: 0.009 })); // upright tail
    k.add(makeMesh(new THREE.SphereGeometry(0.18, 6, 5), mossMat, { pos: [-s * 0.24, 0.48, 0.18], scale: [1.2, 0.35, 1.0], cast: false }));
    group.add(k);
  }

  // Ema Rack packed with swaying painted wooden wish plaques (stars, moons, maples, torii!)
  const emaRack = new THREE.Group();
  emaRack.position.set(4.55, ty, -8.15);
  emaRack.rotation.y = 0.48;
  for (const s of [-0.78, 0.78]) {
    emaRack.add(makeMesh(new THREE.BoxGeometry(0.11, 1.82, 0.11), woodMid, { pos: [s, 0.91, 0], outline: 0.012 }));
  }
  for (const s of [-1, 1]) {
    emaRack.add(makeMesh(new THREE.BoxGeometry(2.05, 0.09, 0.68), roofMat, { pos: [0, 1.88, s * 0.26], rot: [s * 0.42, 0, 0], outline: 0.013 }));
  }
  for (let row = 0; row < 3; row++) {
    const ry = 0.78 + row * 0.34;
    emaRack.add(makeMesh(new THREE.BoxGeometry(1.58, 0.05, 0.05), woodDark, { pos: [0, ry, 0] }));
    for (let col = 0; col < 7; col++) {
      const rx = lerp(-0.62, 0.62, col / 6) + (rng() - 0.5) * 0.03;
      const ep = new THREE.Group();
      ep.position.set(rx, ry - 0.02, 0.04);
      const tex = textures.ema[(row * 7 + col) % textures.ema.length];
      ep.add(makeMesh(new THREE.BoxGeometry(0.16, 0.13, 0.022), createToonMaterial({ map: tex, rimStrength: 0.18 }), { pos: [0, -0.10, 0], outline: 0.006 }));
      emaRack.add(ep);
      swayingProps.push({ obj: ep, baseRotZ: (rng() - 0.5) * 0.12, amp: 0.06, freq: 2.2, phase: col * 0.9 + row, gustMult: 5.5, x: 4.55, z: -8.15 });
    }
  }
  group.add(emaRack);

  // Omikuji frame laced with dozens of crisp tied white paper fortunes (tucked right, keeping Inari view wide open!)
  const omi = new THREE.Group();
  omi.position.set(11.35, ty, -5.85);
  omi.rotation.y = -1.25;
  for (const s of [-0.62, 0.62]) {
    omi.add(makeMesh(new THREE.BoxGeometry(0.08, 1.38, 0.08), woodMid, { pos: [s, 0.69, 0], outline: 0.01 }));
  }
  const omiMat = getSolidToon(0xfffdf8, { side: THREE.DoubleSide });
  for (let row = 0; row < 4; row++) {
    const ry = 0.48 + row * 0.24;
    omi.add(makeMesh(new THREE.CylinderGeometry(0.01, 0.01, 1.24, 4), darkBaseMat, { pos: [0, ry, 0], rot: [0, 0, Math.PI / 2] }));
    for (let k = 0; k < 12; k++) {
      omi.add(makeMesh(new THREE.BoxGeometry(0.032, 0.14 + rng() * 0.06, 0.018), omiMat, {
        pos: [lerp(-0.54, 0.54, k / 11), ry - 0.06, (rng() - 0.5) * 0.03],
        rot: [0, (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.25],
        cast: false,
      }));
    }
  }
  group.add(omi);

  // Stacked colorful ceremonial sake barrels (*komodaru*) beside left-back of shrine hall!
  const sakeG = new THREE.Group();
  sakeG.position.set(4.15, ty, -9.95);
  sakeG.rotation.y = 0.32;
  sakeG.add(makeMesh(new THREE.BoxGeometry(2.15, 0.12, 0.72), woodDark, { pos: [0, 0.06, 0], outline: 0.012 }));
  const barrelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.48, 14);
  for (let row = 0; row < 2; row++) {
    const count = row === 0 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const bx = (i - (count - 1) * 0.5) * 0.52;
      const bm = createToonMaterial({ map: textures.sake[(row * 4 + i) % textures.sake.length], rimStrength: 0.2 });
      sakeG.add(makeMesh(barrelGeo, bm, { pos: [bx, 0.36 + row * 0.48, 0], rot: [0, -Math.PI * 0.5, 0], outline: 0.01 }));
    }
  }
  // Tiny sheltering wood canopy over the sake rack
  sakeG.add(makeMesh(new THREE.BoxGeometry(2.35, 0.09, 0.88), roofMat, { pos: [0, 1.38, 0], rot: [0.18, 0, 0], outline: 0.012 }));
  group.add(sakeG);

  // ---------------------------------------------------------------------------
  // 6. Inari Mini-Shrine (稻荷小祠) w/ 7 Mini-Torii, Red Banners, Foxes & White Figurines!
  // ---------------------------------------------------------------------------
  const inariG = new THREE.Group();
  inariG.name = 'InariShrine';
  // Straight-curved row of 7 miniature vermilion *senbon-torii* marching clearly along the right side to the Inari hokora!
  for (let i = 0; i < 7; i++) {
    const f = i / 6;
    const tx = lerp(10.05, 10.58, f);
    const tz = lerp(-6.65, -9.85, f);
    const mt = makeTorii(1.48, 0.92, false);
    mt.position.set(tx, ty, tz);
    mt.rotation.y = -0.18;
    inariG.add(mt);
  }
  // Fluttering red vertical Inari banners (*nobori*) flanking the mini-torii path!
  const bannerMat = createToonMaterial({ map: textures.inariBanner, side: THREE.DoubleSide, rimStrength: 0.26 });
  for (let i = 0; i < 4; i++) {
    const f = i / 3;
    const side = i % 2 === 0 ? -1 : 1;
    const bx = lerp(10.0, 10.52, f) + side * 0.62;
    const bz = lerp(-6.75, -9.75, f);
    const bg = new THREE.Group();
    bg.position.set(bx, ty, bz);
    bg.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.02, 1.75, 5), bambooDry, { pos: [0, 0.88, 0] }));
    const cloth = makeMesh(new THREE.PlaneGeometry(0.32, 0.92), bannerMat, { pos: [0.18, 1.25, 0], cast: false });
    bg.add(cloth);
    inariG.add(bg);
    banners.push({ obj: cloth, phase: i * 1.4, x: bx, z: bz });
  }
  // Charming little wooden Inari *hokora* tucked at the back-right corner!
  const hok = new THREE.Group();
  hok.position.set(TERRACE.inariX, ty, TERRACE.inariZ);
  hok.rotation.y = -0.18;
  hok.add(makeMesh(new THREE.BoxGeometry(1.18, 0.42, 1.05), stoneDark, { pos: [0, 0.21, 0], outline: 0.013 }));
  hok.add(makeMesh(new THREE.BoxGeometry(0.92, 0.98, 0.78), vermMat, { pos: [0, 0.91, 0], outline: 0.013 }));
  hok.add(makeMesh(new THREE.BoxGeometry(0.42, 0.68, 0.06), woodDark, { pos: [0, 0.82, 0.38] }));
  for (const s of [-1, 1]) {
    hok.add(makeMesh(new THREE.BoxGeometry(1.42, 0.09, 0.78), roofBarkMat, { pos: [0, 1.56, s * 0.28], rot: [s * 0.52, 0, 0], outline: 0.012 }));
  }
  // Pair of seated stone fox (*kitsune*) guardians wearing bright red bibs!
  const makeFoxStatue = (scale, mat, withBib = true) => {
    const fg = new THREE.Group();
    fg.scale.setScalar(scale);
    fg.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.14, 0.34, 8), mat, { pos: [0, 0.17, 0], outline: 0.008 }));
    fg.add(makeMesh(new THREE.ConeGeometry(0.11, 0.22, 6), mat, { pos: [0, 0.38, 0.06], rot: [Math.PI * 0.48, 0, 0], outline: 0.008 })); // pointed fox snout
    for (const s of [-0.065, 0.065]) {
      fg.add(makeMesh(new THREE.ConeGeometry(0.038, 0.14, 4), mat, { pos: [s, 0.50, 0.0], outline: 0.006 })); // crisp pointed ears
    }
    fg.add(makeMesh(new THREE.ConeGeometry(0.09, 0.34, 7), mat, { pos: [0, 0.26, -0.15], rot: [-0.28, 0, 0], outline: 0.007 })); // bushy upright tail
    if (withBib) {
      fg.add(makeMesh(new THREE.ConeGeometry(0.10, 0.16, 5), getSolidToon(PALETTE.redFelt), { pos: [0, 0.24, 0.11], rot: [0.35, 0, Math.PI], scale: [1, 1, 0.4] }));
    }
    return fg;
  };
  for (const s of [-1, 1]) {
    const fs = makeFoxStatue(1.0, stoneMat, true);
    fs.position.set(s * 0.56, 0.42, 0.44);
    hok.add(fs);
  }
  // Tiny glossy white ceramic fox figurines lined on the front ledge + mini sake cups!
  const ceramicWhite = getSolidToon(0xfffdf8, { specStrength: 0.45, rimStrength: 0.3 });
  for (let i = -2; i <= 2; i++) {
    const miniFox = makeFoxStatue(0.32, ceramicWhite, false);
    miniFox.position.set(i * 0.16, 0.42, 0.28 + (i % 2) * 0.08);
    hok.add(miniFox);
  }
  inariG.add(hok);
  group.add(inariG);

  // Small mossy stone *hokora* shrine tucked beside the roots of the ancient ginkgo tree!
  const gHok = new THREE.Group();
  gHok.position.set(1.18, ty, -5.22);
  gHok.rotation.y = 0.22;
  gHok.add(makeMesh(new THREE.BoxGeometry(0.58, 0.22, 0.52), stoneDark, { pos: [0, 0.11, 0], outline: 0.011 }));
  gHok.add(makeMesh(new THREE.BoxGeometry(0.42, 0.48, 0.38), stoneMat, { pos: [0, 0.46, 0], outline: 0.011 }));
  gHok.add(makeMesh(new THREE.ConeGeometry(0.46, 0.26, 4), stoneMat, { pos: [0, 0.82, 0], rot: [0, Math.PI / 4, 0], outline: 0.012 }));
  gHok.add(makeMesh(new THREE.SphereGeometry(0.14, 6, 5), mossMat, { pos: [-0.12, 0.86, 0.08], scale: [1.2, 0.3, 0.9], cast: false }));
  group.add(gHok);

  return { group, swayingProps, lanternGlowMats, banners, lanternPerches };
}
