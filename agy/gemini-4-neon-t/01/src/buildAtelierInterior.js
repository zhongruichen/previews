import * as THREE from 'three';
import { ATELIER, PALETTE, createRng } from './config.js';
import { GLOBAL_UNIFORMS, createToonMaterial, getSolidToon, makeMesh } from './toon.js';

export const CAT_CUSHION_POS = new THREE.Vector3(-9.05, ATELIER.floorY + 0.14, -2.02);
export const TEA_STEAM_POS = new THREE.Vector3(-8.22, ATELIER.floorY + 0.62, -2.28);
export const KETTLE_STEAM_POS = new THREE.Vector3(-7.18, ATELIER.floorY + 0.72, -1.78);

/**
 * Rich, dense, close-up-ready interior of the stargazing atelier (Section 5):
 * 5.1 Centerpiece Stargazing Orrery (carved pedestal, 4 engraved brass armillary rings,
 *     glowing GLSL celestial globe, orbiting planets, stardust motes, alignment burst ring,
 *     projected rotating constellation decals on walls & ceiling, astrolabe, hourglass, sextant)
 * 5.2 Painting Corner (easel w/ unfinished painting of courtyard & torii, paint box, tubes,
 *     watercolor tin, palette, cloudy rinse jar, brushes, scattered & washi-taped sketches,
 *     leaning frames, rolled paper tubes, paint-splattered apron)
 * 5.3 Tea Area & Hibachi (low chabudai table, 3 zabuton cushions, teapot, steaming teacups,
 *     wagashi, tangerine basket, matching cut slice of fruit tart, half-read book w/ glasses,
 *     hibachi brazier w/ glowing charcoal & iron kettle)
 * 5.4 Stargazing & Study Corner (low writing desk, open notebook, ink/pen/compass/magnifier/lamp,
 *     star & moon charts, packed bookshelf w/ scrolls & globe, hanging planet mobile, pendulum clock)
 * 5.5 Washitsu Furnishings (wooden ceiling fan, 2 hanging paper lanterns, standing andon lamp,
 *     gold-lacquered maki-e sideboard w/ lamp/camera/vases/radio, potted plants, red maple branch vase,
 *     tokonoma scroll & ikebana, knitted scarf on hook)
 */
export function buildAtelierInterior(textures) {
  const group = new THREE.Group();
  group.name = 'AtelierInterior';
  const rng = createRng(505);

  const fy = ATELIER.floorY + 0.06; // top surface of tatami
  const { xMin, xMax, zMin, zMax, eaveY, orreryX, orreryZ } = ATELIER;

  const woodDark = createToonMaterial({ map: textures.woodDark, rimStrength: 0.16 });
  const woodMid = createToonMaterial({ map: textures.woodMid, rimStrength: 0.18 });
  const woodWarm = createToonMaterial({ map: textures.woodLight, rimStrength: 0.20 });
  const brassMat = createToonMaterial({
    map: textures.brassTicks,
    color: 0xf7da86,
    rimStrength: 0.44,
    specStrength: 0.68,
    specPower: 34,
    specColor: 0xfff8dc,
  });
  const brassSolid = getSolidToon(PALETTE.brassBright, { rimStrength: 0.44, specStrength: 0.65, specPower: 36 });
  const lampGlowMats = [];

  // ---------------------------------------------------------------------------
  // 5.1 CENTERPIECE: Stargazing Orrery (观星球)
  // ---------------------------------------------------------------------------
  const orreryGroup = new THREE.Group();
  orreryGroup.position.set(orreryX, fy, orreryZ);
  orreryGroup.name = 'StargazingOrrery';

  // Carved octagonal dark-wood & brass pedestal (height 0.78)
  orreryGroup.add(makeMesh(new THREE.CylinderGeometry(0.56, 0.64, 0.16, 8), woodDark, { pos: [0, 0.08, 0], outline: 0.014 }));
  orreryGroup.add(makeMesh(new THREE.CylinderGeometry(0.48, 0.54, 0.06, 8), brassSolid, { pos: [0, 0.18, 0] }));
  orreryGroup.add(makeMesh(new THREE.CylinderGeometry(0.38, 0.44, 0.48, 8), woodDark, { pos: [0, 0.44, 0], outline: 0.014 }));
  // Gold carved inlay ribs around pedestal
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    orreryGroup.add(makeMesh(new THREE.BoxGeometry(0.035, 0.40, 0.03), brassSolid, {
      pos: [Math.cos(a) * 0.40, 0.44, Math.sin(a) * 0.40],
      rot: [0, -a, 0],
    }));
  }
  orreryGroup.add(makeMesh(new THREE.CylinderGeometry(0.54, 0.42, 0.12, 8), woodMid, { pos: [0, 0.74, 0], outline: 0.013 }));
  orreryGroup.add(makeMesh(new THREE.TorusGeometry(0.52, 0.032, 8, 24), brassSolid, { pos: [0, 0.80, 0], rot: [Math.PI / 2, 0, 0] }));
  // Brass cradle yoke holding the armillary sphere
  const sphereY = 1.68;
  orreryGroup.add(makeMesh(new THREE.CylinderGeometry(0.07, 0.11, 0.24, 10), brassSolid, { pos: [0, 0.90, 0], outline: 0.01 }));
  orreryGroup.add(makeMesh(new THREE.TorusGeometry(0.90, 0.036, 10, 40, Math.PI), brassSolid, {
    pos: [0, sphereY, 0],
    rot: [0, 0.4, Math.PI],
    outline: 0.012,
  }));
  // Stationary horizon brass collar ring
  const horizonRing = makeMesh(new THREE.TorusGeometry(0.92, 0.032, 8, 44), brassMat, {
    pos: [0, sphereY, 0],
    rot: [Math.PI / 2, 0, 0],
    scale: [1, 1, 1.5],
    outline: 0.012,
  });
  orreryGroup.add(horizonRing);
  // 4 slender brass struts supporting the horizon ring from the pedestal
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const va = new THREE.Vector3(Math.cos(a) * 0.44, 0.80, Math.sin(a) * 0.44);
    const vb = new THREE.Vector3(Math.cos(a) * 0.90, sphereY, Math.sin(a) * 0.90);
    const m = makeMesh(new THREE.CylinderGeometry(0.02, 0.025, va.distanceTo(vb), 6), brassSolid, { outline: 0.008 });
    m.position.copy(va).lerp(vb, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    orreryGroup.add(m);
  }

  // 4 Concentric Rotating Engraved Brass Armillary Rings (animated in animation.js; align periodically!)
  const ringConfigs = [
    { r: 0.80, tube: 0.028, flat: 1.8 },
    { r: 0.69, tube: 0.026, flat: 1.7 },
    { r: 0.58, tube: 0.024, flat: 1.6 },
    { r: 0.48, tube: 0.022, flat: 1.5 },
  ];
  const armillaryRings = ringConfigs.map((rc) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, sphereY, 0);
    const ring = makeMesh(new THREE.TorusGeometry(rc.r, rc.tube, 8, 42), brassMat, {
      scale: [1, 1, rc.flat],
      outline: 0.01,
    });
    pivot.add(ring);
    // Tiny decorative glowing star studs embedded around the brass ring
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      pivot.add(new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 6, 5),
        new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? 0xfff0a8 : 0x9ce8ff })
      ));
      pivot.children[pivot.children.length - 1].position.set(Math.cos(a) * (rc.r + 0.02), Math.sin(a) * (rc.r + 0.02), 0);
    }
    orreryGroup.add(pivot);
    return pivot;
  });

  // Glowing Celestial Globe at the center (custom flowing ice-blue & pale-gold nebula shader!)
  const orreryUniforms = {
    uTime: GLOBAL_UNIFORMS.uTime,
    uAlignFlare: { value: 0.0 },
    uCloudBoost: { value: 0.0 },
  };
  const globeMat = new THREE.ShaderMaterial({
    uniforms: orreryUniforms,
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vNormalV;
      varying vec3 vLocalPos;
      uniform float uTime;
      uniform float uAlignFlare;
      uniform float uCloudBoost;

      void main() {
        vec3 p = vLocalPos;
        float t = uTime * 0.65;
        // Flowing stylized anime starlight ribbons swirling across the globe
        float swirl = sin(p.x * 5.2 + t + sin(p.y * 4.4 - t * 0.8)) * cos(p.z * 5.0 - t * 0.7);
        float band1 = smoothstep(0.18, 0.42, swirl);
        float band2 = smoothstep(0.55, 0.76, sin(p.y * 9.0 + p.x * 6.0 + t * 1.4));

        vec3 deepBlue = vec3(0.08, 0.28, 0.62);
        vec3 iceBlue  = vec3(0.36, 0.80, 1.0);
        vec3 paleGold = vec3(1.0, 0.90, 0.60);

        vec3 col = mix(deepBlue, iceBlue, band1);
        col = mix(col, paleGold, band2 * 0.82);

        // Delicate glowing celestial latitude/longitude filigree grid
        float lat = 1.0 - smoothstep(0.02, 0.055, abs(sin(p.y * 9.42)));
        float lon = 1.0 - smoothstep(0.02, 0.055, abs(sin(atan(p.z, p.x) * 6.0 + t * 0.25)));
        col += vec3(0.95, 0.92, 0.72) * max(lat, lon) * 0.35;

        // Bright luminous Fresnel rim glow + breathing pulse + alignment flare!
        float fres = pow(1.0 - abs(vNormalV.z), 1.8);
        float pulse = 0.88 + 0.14 * sin(uTime * 2.1);
        col += mix(iceBlue, paleGold, 0.5 + 0.5 * uAlignFlare) * fres * (0.95 + uAlignFlare * 0.9);
        col *= pulse * (1.05 + uCloudBoost * 0.35 + uAlignFlare * 0.75);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.35, 28, 22), globeMat);
  globe.position.set(0, sphereY, 0);
  orreryGroup.add(globe);

  // Stepped glowing anime halo shell surrounding the celestial globe
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: orreryUniforms,
    vertexShader: `
      varying vec3 vNormalV;
      void main() {
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vNormalV;
      uniform float uAlignFlare;
      uniform float uCloudBoost;
      void main() {
        float g = pow(max(0.0, -vNormalV.z), 1.8);
        // Stepped crisp anime glow halo
        float stepG = smoothstep(0.15, 0.45, g) * 0.5 + smoothstep(0.55, 0.85, g) * 0.5;
        vec3 col = mix(vec3(0.38, 0.84, 1.0), vec3(1.0, 0.92, 0.62), 0.35 + uAlignFlare * 0.5);
        float a = stepG * (0.42 + uCloudBoost * 0.25 + uAlignFlare * 0.55);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.62, 22, 16), haloMat);
  halo.position.set(0, sphereY, 0);
  halo.renderOrder = 7;
  orreryGroup.add(halo);

  // 5 tiny orbiting moons/planets on delicate orbital tilts (including a ringed Saturn!)
  const planetSpecs = [
    { r: 0.98, size: 0.048, col: 0xffd27d, speed: 0.85, tilt: 0.28, phase: 0.2 },
    { r: 1.12, size: 0.068, col: 0x7ad6ff, speed: -0.62, tilt: -0.35, phase: 1.9 },
    { r: 1.24, size: 0.075, col: 0xf4b668, speed: 0.48, tilt: 0.18, phase: 3.6, ringed: true },
    { r: 1.06, size: 0.040, col: 0xffa6b8, speed: 1.12, tilt: 0.52, phase: 4.8 },
    { r: 1.32, size: 0.046, col: 0xd4b5ff, speed: -0.42, tilt: -0.22, phase: 5.7 },
  ];
  const orbitingPlanets = planetSpecs.map((ps) => {
    const orbit = new THREE.Group();
    orbit.position.set(0, sphereY, 0);
    orbit.rotation.set(ps.tilt, ps.phase, ps.tilt * 0.5);
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(ps.size, 10, 8),
      new THREE.MeshBasicMaterial({ color: ps.col })
    );
    body.position.set(ps.r, 0, 0);
    if (ps.ringed) {
      const satRing = new THREE.Mesh(
        new THREE.TorusGeometry(ps.size * 1.75, 0.014, 5, 18),
        new THREE.MeshBasicMaterial({ color: 0xffe8a8 })
      );
      satRing.rotation.x = Math.PI * 0.4;
      body.add(satRing);
    }
    orbit.add(body);
    orreryGroup.add(orbit);
    return { orbit, body, speed: ps.speed, basePhase: ps.phase };
  });

  // Floating luminous stardust sparkles orbiting the orrery
  const moteCount = 34;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = [];
  for (let i = 0; i < moteCount; i++) {
    moteSeeds.push({
      r: 0.58 + rng() * 0.92,
      a: rng() * Math.PI * 2,
      y: (rng() - 0.5) * 1.45,
      sp: (rng() < 0.5 ? 1 : -1) * (0.25 + rng() * 0.55),
      bob: rng() * 6.28,
    });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: textures.sparkle,
    color: 0xdff5ff,
    size: 0.14,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const orreryMotes = new THREE.Points(moteGeo, moteMat);
  orreryMotes.position.set(0, sphereY, 0);
  orreryMotes.renderOrder = 8;
  orreryGroup.add(orreryMotes);

  // Expanding alignment burst ring of sparkles (triggers when rings align into one plane!)
  const burstCount = 24;
  const burstPos = new Float32Array(burstCount * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  const burstMat = new THREE.PointsMaterial({
    map: textures.sparkle,
    color: 0xffe89c,
    size: 0.18,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.position.set(0, sphereY, 0);
  burstPoints.renderOrder = 8;
  orreryGroup.add(burstPoints);

  // Projected rotating constellation light decals on the back wall, right wall & inner ceiling!
  const projMat = new THREE.MeshBasicMaterial({
    map: textures.constellationProj,
    transparent: true,
    opacity: 0.34, // brightens cleanly up to 0.85 during cloud shadows & alignment flare!
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const projBack = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.5), projMat);
  projBack.position.set(-6.85, fy + 1.65, zMin + 0.16);
  projBack.renderOrder = 5;
  const projRight = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), projMat);
  projRight.position.set(xMax - 0.16, fy + 1.65, -5.2);
  projRight.rotation.y = -Math.PI / 2;
  projRight.renderOrder = 5;
  const projFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), projMat);
  projFloor.position.set(orreryX, fy + 0.025, orreryZ);
  projFloor.rotation.x = -Math.PI / 2;
  projFloor.renderOrder = 5;
  group.add(projBack, projRight, projFloor);

  // Warm-cool dedicated PointLight emitted by the orrery illuminating nearby tatami & props!
  const orreryLight = new THREE.PointLight(0x88d8ff, 3.2, 7.8, 1.4);
  orreryLight.position.set(orreryX, fy + sphereY, orreryZ);
  group.add(orreryLight);

  // Nearby observational instruments beside the pedestal (astrolabe, hourglass, sextant!)
  // Hourglass
  const hg = new THREE.Group();
  hg.position.set(0.68, 0, 0.32);
  hg.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 10), brassSolid, { pos: [0, 0.015, 0] }));
  hg.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 10), brassSolid, { pos: [0, 0.25, 0] }));
  hg.add(makeMesh(new THREE.ConeGeometry(0.06, 0.11, 8), new THREE.MeshBasicMaterial({ color: 0xf7e19c }), { pos: [0, 0.075, 0] }));
  hg.add(makeMesh(new THREE.ConeGeometry(0.05, 0.10, 8), new THREE.MeshBasicMaterial({ color: 0xf7e19c }), { pos: [0, 0.19, 0], rot: [Math.PI, 0, 0] }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    hg.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.23, 5), brassSolid, { pos: [Math.cos(a) * 0.065, 0.13, Math.sin(a) * 0.065] }));
  }
  orreryGroup.add(hg);
  // Brass astrolabe & sextant resting on the tatami beside the pedestal
  orreryGroup.add(makeMesh(new THREE.TorusGeometry(0.14, 0.016, 6, 18), brassSolid, { pos: [-0.68, 0.02, 0.35], rot: [Math.PI / 2, 0, 0.4] }));
  orreryGroup.add(makeMesh(new THREE.BoxGeometry(0.28, 0.012, 0.022), brassSolid, { pos: [-0.68, 0.03, 0.35], rot: [0, 0.85, 0] }));
  orreryGroup.add(makeMesh(new THREE.TorusGeometry(0.12, 0.015, 6, 12, Math.PI * 0.45), brassSolid, { pos: [0.58, 0.03, -0.45], rot: [Math.PI / 2, 0, 1.1] }));

  group.add(orreryGroup);

  // ---------------------------------------------------------------------------
  // 5.2 PAINTING CORNER (beside the wide-open front sliding doors!)
  // ---------------------------------------------------------------------------
  const paintG = new THREE.Group();
  paintG.position.set(-5.12, fy, -2.18);
  paintG.rotation.y = -0.38; // angled cleanly toward the viewer & open garden!
  // A-frame wooden easel
  paintG.add(makeMesh(new THREE.BoxGeometry(0.055, 1.56, 0.055), woodMid, { pos: [-0.26, 0.76, 0], rot: [0.12, 0, -0.14], outline: 0.009 }));
  paintG.add(makeMesh(new THREE.BoxGeometry(0.055, 1.56, 0.055), woodMid, { pos: [0.26, 0.76, 0], rot: [0.12, 0, 0.14], outline: 0.009 }));
  paintG.add(makeMesh(new THREE.BoxGeometry(0.05, 1.48, 0.05), woodMid, { pos: [0, 0.72, -0.32], rot: [-0.36, 0, 0], outline: 0.009 }));
  paintG.add(makeMesh(new THREE.BoxGeometry(0.84, 0.05, 0.08), woodWarm, { pos: [0, 0.68, 0.08], outline: 0.008 }));
  // Unfinished painting canvas (courtyard, tart pond & torii!)
  paintG.add(makeMesh(new THREE.BoxGeometry(0.82, 0.64, 0.03), getSolidToon(0xf2e8d4), { pos: [0, 1.02, 0.02], rot: [-0.14, 0, 0], outline: 0.01 }));
  paintG.add(makeMesh(new THREE.PlaneGeometry(0.78, 0.60), createToonMaterial({ map: textures.easelPainting, rimStrength: 0.12 }), { pos: [0, 1.02, 0.04], rot: [-0.14, 0, 0], cast: false }));
  // Open wooden paint box brimming with colorful squeezed paint tubes
  paintG.add(makeMesh(new THREE.BoxGeometry(0.42, 0.10, 0.28), woodWarm, { pos: [0.58, 0.05, 0.22], rot: [0, 0.35, 0], outline: 0.008 }));
  const tubeCols = [0xd93829, 0xf28d24, 0xf7d038, 0x3b8ec4, 0x2c4b8c, 0xf7f4eb, 0x629642];
  tubeCols.forEach((c, i) => {
    paintG.add(makeMesh(new THREE.CylinderGeometry(0.016, 0.02, 0.12, 6), getSolidToon(c), {
      pos: [0.46 + i * 0.042, 0.11, 0.18 + (i % 2) * 0.06],
      rot: [Math.PI / 2, 0, 0.3 + i * 0.14],
    }));
  });
  // Paint-daubed wooden palette
  const pal = makeMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.016, 12), woodWarm, { pos: [0.52, 0.02, 0.52], scale: [1.15, 1, 0.85], outline: 0.007 });
  [0xd93829, 0xf28d24, 0xf7d038, 0x3b8ec4, 0xfffaf0].forEach((c, i) => {
    const a = -0.8 + i * 0.52;
    pal.add(makeMesh(new THREE.SphereGeometry(0.024, 6, 5), getSolidToon(c), { pos: [Math.cos(a) * 0.11, 0.012, Math.sin(a) * 0.11], scale: [1, 0.4, 1] }));
  });
  paintG.add(pal);
  // Cloudy-water brush rinse jar with a brush resting mid-rinse!
  paintG.add(makeMesh(new THREE.CylinderGeometry(0.065, 0.06, 0.13, 10), new THREE.MeshBasicMaterial({ color: 0x6e8b9c, transparent: true, opacity: 0.82 }), { pos: [0.22, 0.065, 0.48], outline: 0.007 }));
  paintG.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.006, 0.28, 5), woodDark, { pos: [0.24, 0.16, 0.48], rot: [0.2, 0, -0.35] }));
  // Brush cup bristling with brushes
  paintG.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.05, 0.12, 8), getSolidToon(0xc8a478), { pos: [0.06, 0.06, 0.52], outline: 0.007 }));
  for (let i = 0; i < 6; i++) {
    paintG.add(makeMesh(new THREE.CylinderGeometry(0.007, 0.005, 0.22 + (i % 3) * 0.05, 5), getSolidToon(i % 2 === 0 ? 0x5c3622 : 0x32527a), {
      pos: [0.06 + (i - 2.5) * 0.012, 0.16, 0.52 + ((i % 2) - 0.5) * 0.02],
      rot: [(i % 2 - 0.5) * 0.22, 0, (i - 2.5) * 0.09],
    }));
  }
  group.add(paintG);

  // Scattered sketch sheets on the tatami (one lifts its corner on wind gusts!)
  const flutterSketches = [];
  const sketchCoords = [
    [-5.95, -2.55, 0.42, 0],
    [-5.62, -2.88, -0.25, 1],
    [-6.12, -2.92, 0.88, 2],
    [-4.65, -2.95, -0.62, 0],
    [-5.85, -1.78, 0.18, 2],
  ];
  sketchCoords.forEach(([sx, sz, ry, idx]) => {
    const sGeo = new THREE.PlaneGeometry(0.32, 0.40);
    sGeo.translate(0.16, 0, 0); // pivot from one edge so wind lifts the opposite corner!
    const pivot = new THREE.Group();
    pivot.position.set(sx, fy + 0.008, sz);
    pivot.rotation.y = ry;
    const sheet = makeMesh(sGeo, createToonMaterial({ map: textures.sketches[idx], side: THREE.DoubleSide, rimStrength: 0.12 }), {
      rot: [-Math.PI / 2, 0, 0],
      cast: false,
    });
    pivot.add(sheet);
    group.add(pivot);
    flutterSketches.push({ pivot, phase: idx * 1.7 + 0.4 });
  });

  // Washi-taped sketches & leaning canvases / rolled paper tubes on the right-back wall (X in [-5.5, -4.2], Z = zMin)
  [[-5.25, 2.05, 0.06, 0], [-4.82, 1.98, -0.05, 1], [-4.45, 2.12, 0.08, 2]].forEach(([wx, wy, rz, idx]) => {
    group.add(makeMesh(new THREE.PlaneGeometry(0.32, 0.40), createToonMaterial({ map: textures.sketches[idx] }), {
      pos: [wx, fy + wy, zMin + 0.11],
      rot: [0, 0, rz],
      cast: false,
    }));
    // Tiny cute red/blue washi tape strip at top
    group.add(makeMesh(new THREE.PlaneGeometry(0.12, 0.03), getSolidToon(idx % 2 === 0 ? 0xe86c58 : 0x5ca4d6), {
      pos: [wx, fy + wy + 0.19, zMin + 0.12],
      rot: [0, 0, rz - 0.15],
      cast: false,
    }));
  });
  // Leaning framed canvases & rolled paper basket
  group.add(makeMesh(new THREE.BoxGeometry(0.62, 0.78, 0.04), woodMid, { pos: [-5.15, fy + 0.39, zMin + 0.24], rot: [-0.14, 0.08, 0], outline: 0.01 }));
  group.add(makeMesh(new THREE.BoxGeometry(0.48, 0.58, 0.04), getSolidToon(0xf4ecdc), { pos: [-4.95, fy + 0.29, zMin + 0.32], rot: [-0.18, 0.15, 0], outline: 0.009 }));
  for (let i = 0; i < 4; i++) {
    group.add(makeMesh(new THREE.CylinderGeometry(0.038, 0.038, 0.58 + i * 0.05, 8), getSolidToon(0xfbf5e6), {
      pos: [-4.52 + i * 0.06, fy + 0.30, zMin + 0.35 + (i % 2) * 0.05],
      rot: [0.12, 0, (i - 1.5) * 0.08],
      outline: 0.007,
    }));
  }
  // Coat hook strip holding a paint-splattered apron & a cozy knitted scarf!
  group.add(makeMesh(new THREE.BoxGeometry(0.75, 0.07, 0.04), woodDark, { pos: [-4.72, fy + 1.52, zMin + 0.11] }));
  group.add(makeMesh(new THREE.BoxGeometry(0.32, 0.62, 0.04), getSolidToon(0xd4ccb8), { pos: [-4.88, fy + 1.18, zMin + 0.16], outline: 0.009 }));
  group.add(makeMesh(new THREE.BoxGeometry(0.14, 0.48, 0.05), getSolidToon(0xc84532), { pos: [-4.48, fy + 1.24, zMin + 0.16], outline: 0.008 }));

  // ---------------------------------------------------------------------------
  // 5.3 TEA AREA & HIBACHI (front-left interior — super open via cutaway!)
  // ---------------------------------------------------------------------------
  const teaG = new THREE.Group();
  teaG.position.set(-8.32, fy, -2.32);
  // Low lacquered wooden chabudai table (round-ish!)
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.68, 0.70, 0.07, 16), getSolidToon(0x6e3a24, { rimStrength: 0.24, specStrength: 0.32 }), { pos: [0, 0.38, 0], outline: 0.012 }));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    teaG.add(makeMesh(new THREE.CylinderGeometry(0.036, 0.03, 0.36, 7), woodDark, { pos: [Math.cos(a) * 0.42, 0.18, Math.sin(a) * 0.42], outline: 0.008 }));
  }
  const ty = 0.42;
  // Ceramic teapot & 2 steaming teacups!
  teaG.add(makeMesh(new THREE.SphereGeometry(0.11, 10, 8), getSolidToon(0x4a5e4d, { specStrength: 0.3 }), { pos: [-0.14, ty + 0.09, -0.10], scale: [1.1, 0.85, 1.1], outline: 0.008 }));
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.02, 0.028, 0.10, 6), getSolidToon(0x4a5e4d), { pos: [-0.02, ty + 0.11, -0.10], rot: [0, 0, -1.0] }));
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.048, 0.036, 0.085, 8), getSolidToon(0xefe6d4), { pos: [0.10, ty + 0.045, 0.04], outline: 0.007 }));
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.046, 0.034, 0.082, 8), getSolidToon(0x526b5c), { pos: [-0.08, ty + 0.045, 0.18], outline: 0.007 }));
  // Plate with wagashi sweets
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.12, 0.10, 0.018, 10), getSolidToon(0x2d3a4a), { pos: [0.18, ty + 0.01, -0.18] }));
  teaG.add(makeMesh(new THREE.SphereGeometry(0.036, 7, 6), getSolidToon(0xf29eb4), { pos: [0.14, ty + 0.045, -0.18] }));
  teaG.add(makeMesh(new THREE.SphereGeometry(0.034, 7, 6), getSolidToon(0xf5d66b), { pos: [0.22, ty + 0.042, -0.16] }));
  // Woven basket overflowing with bright orange tangerines!
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.16, 0.12, 0.09, 9), getSolidToon(0xc49f60), { pos: [-0.32, ty + 0.045, 0.14], outline: 0.007 }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    teaG.add(makeMesh(new THREE.SphereGeometry(0.048, 7, 6), getSolidToon(0xf48420), { pos: [-0.32 + Math.cos(a) * (i === 0 ? 0 : 0.068), ty + (i === 0 ? 0.12 : 0.085), 0.14 + Math.sin(a) * (i === 0 ? 0 : 0.068)] }));
  }
  // Tiny matching cut slice of the BLUE FRUIT TART on a white dessert plate! (delightful echo of the pond!)
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.14, 0.11, 0.02, 12), getSolidToon(0xfffaf2), { pos: [0.28, ty + 0.012, 0.16], outline: 0.007 }));
  const miniTartShape = new THREE.Shape();
  miniTartShape.moveTo(0, 0); miniTartShape.lineTo(0.16, -0.065); miniTartShape.lineTo(0.16, 0.065); miniTartShape.closePath();
  const mtGeo = new THREE.ExtrudeGeometry(miniTartShape, { depth: 0.045, bevelEnabled: false });
  mtGeo.rotateX(-Math.PI / 2);
  teaG.add(makeMesh(mtGeo, getSolidToon(0x36b5e3, { specStrength: 0.4 }), { pos: [0.21, ty + 0.022, 0.16], rot: [0, 0.4, 0], outline: 0.006 }));
  teaG.add(makeMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.01, 8), getSolidToon(0x8fd63e), { pos: [0.29, ty + 0.07, 0.16] }));
  // Half-read open book weighted with tiny wire-rim glasses!
  teaG.add(makeMesh(new THREE.BoxGeometry(0.28, 0.024, 0.20), getSolidToon(0xfaf3e3), { pos: [0.02, ty + 0.015, 0.38], rot: [0, -0.28, 0], outline: 0.006 }));
  teaG.add(makeMesh(new THREE.TorusGeometry(0.026, 0.005, 5, 10), brassSolid, { pos: [-0.01, ty + 0.032, 0.37], rot: [Math.PI / 2, 0, 0] }));
  teaG.add(makeMesh(new THREE.TorusGeometry(0.026, 0.005, 5, 10), brassSolid, { pos: [0.055, ty + 0.032, 0.39], rot: [Math.PI / 2, 0, 0] }));
  // 3 plump zabuton floor cushions (indigo, terracotta, warm cream)
  const cushSpecs = [
    { pos: [-0.73, 0.07, 0.30], col: 0x385070, ry: 0.22 }, // sleeping cat's cushion!
    { pos: [0.68, 0.07, -0.32], col: 0xc25438, ry: -0.35 },
    { pos: [-0.08, 0.07, -0.86], col: 0xdcb978, ry: 0.12 },
  ];
  for (const cs of cushSpecs) {
    teaG.add(makeMesh(new THREE.BoxGeometry(0.64, 0.13, 0.64), getSolidToon(cs.col, { rimStrength: 0.22 }), {
      pos: cs.pos,
      rot: [0, cs.ry, 0],
      outline: 0.012,
    }));
  }
  group.add(teaG);

  // Ceramic hibachi brazier beside tea table w/ glowing charcoal embers & cast-iron tetsubin kettle!
  const hib = new THREE.Group();
  hib.position.set(KETTLE_STEAM_POS.x, fy, KETTLE_STEAM_POS.z);
  hib.add(makeMesh(new THREE.CylinderGeometry(0.28, 0.22, 0.42, 12), getSolidToon(0x2e5872, { specStrength: 0.38, rimStrength: 0.26 }), { pos: [0, 0.21, 0], outline: 0.012 }));
  hib.add(makeMesh(new THREE.CircleGeometry(0.22, 12), getSolidToon(0xb8b2a8), { pos: [0, 0.425, 0], rot: [-Math.PI / 2, 0, 0] }));
  hib.add(makeMesh(new THREE.SphereGeometry(0.08, 7, 5), new THREE.MeshBasicMaterial({ color: 0xff6b2b }), { pos: [0, 0.43, 0], scale: [1.4, 0.4, 1.4] }));
  // Cast-iron tetsubin kettle sitting on trivet
  hib.add(makeMesh(new THREE.SphereGeometry(0.14, 10, 8), getSolidToon(0x2c2b2e, { specStrength: 0.25 }), { pos: [0, 0.56, 0], scale: [1.1, 0.85, 1.1], outline: 0.009 }));
  hib.add(makeMesh(new THREE.TorusGeometry(0.11, 0.012, 5, 12, Math.PI), getSolidToon(0x2c2b2e), { pos: [0, 0.65, 0] }));
  group.add(hib);

  // ---------------------------------------------------------------------------
  // 5.4 STARGAZING & STUDY CORNER (back-left interior!)
  // ---------------------------------------------------------------------------
  const desk = new THREE.Group();
  desk.position.set(-9.18, fy, -5.58);
  desk.rotation.y = Math.PI * 0.5 - 0.14;
  desk.add(makeMesh(new THREE.BoxGeometry(1.38, 0.07, 0.68), woodMid, { pos: [0, 0.42, 0], outline: 0.012 }));
  for (const s of [-0.58, 0.58]) {
    desk.add(makeMesh(new THREE.BoxGeometry(0.14, 0.40, 0.62), woodDark, { pos: [s, 0.20, 0], outline: 0.01 }));
  }
  const dy = 0.46;
  // Open observation notebook (with hinged fluttering page for wind gusts!)
  desk.add(makeMesh(new THREE.PlaneGeometry(0.46, 0.32), createToonMaterial({ map: textures.notebook }), { pos: [-0.08, dy + 0.01, 0.02], rot: [-Math.PI / 2, 0, 0.08], cast: false }));
  const flipGeo = new THREE.PlaneGeometry(0.22, 0.30);
  flipGeo.translate(0.11, 0, 0);
  const notebookPage = makeMesh(flipGeo, getSolidToon(0xfaf4e4, { side: THREE.DoubleSide }), { pos: [-0.08, dy + 0.018, 0.02], rot: [-Math.PI / 2, 0, 0.08], cast: false });
  desk.add(notebookPage);
  // Ink bottle, fountain pen, brass compass & magnifying glass
  desk.add(makeMesh(new THREE.CylinderGeometry(0.032, 0.036, 0.07, 8), getSolidToon(0x1f2d4d), { pos: [0.26, dy + 0.035, -0.08] }));
  desk.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.006, 0.22, 5), getSolidToon(0x283652), { pos: [0.22, dy + 0.01, 0.14], rot: [Math.PI / 2, 0, 0.6] }));
  desk.add(makeMesh(new THREE.TorusGeometry(0.052, 0.009, 6, 12), brassSolid, { pos: [-0.38, dy + 0.015, 0.14], rot: [Math.PI / 2, 0, 0] }));
  // Glowing warm brass desk lamp!
  const dLampGlow = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  lampGlowMats.push(dLampGlow);
  desk.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.10, 0.04, 10), brassSolid, { pos: [-0.48, dy + 0.02, -0.18] }));
  desk.add(makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6), brassSolid, { pos: [-0.48, dy + 0.23, -0.18] }));
  desk.add(makeMesh(new THREE.ConeGeometry(0.14, 0.14, 10), getSolidToon(0x2e6b4f, { rimStrength: 0.3 }), { pos: [-0.44, dy + 0.46, -0.14], rot: [0.35, 0, -0.25], outline: 0.008 }));
  desk.add(makeMesh(new THREE.SphereGeometry(0.05, 8, 6), dLampGlow, { pos: [-0.42, dy + 0.41, -0.12] }));
  group.add(desk);

  // Tall packed bookshelf against the back-left full wall (X = xMin + 0.28, Z = -6.25) topped with a globe!
  const shelf = new THREE.Group();
  shelf.position.set(xMin + 0.30, fy, -6.22);
  shelf.add(makeMesh(new THREE.BoxGeometry(0.42, 2.02, 1.85), woodDark, { pos: [0, 1.01, 0], outline: 0.014 }));
  const bookCols = [0x9e322a, 0x2e4a73, 0x456e48, 0xc98a32, 0x5c3e6b, 0xd4c29a, 0x823e28, 0x38666e];
  for (let row = 0; row < 4; row++) {
    const sy = 0.26 + row * 0.46;
    shelf.add(makeMesh(new THREE.BoxGeometry(0.44, 0.05, 1.80), woodMid, { pos: [0.02, sy, 0] }));
    let bz = -0.82;
    while (bz < 0.72) {
      const bw = 0.065 + rng() * 0.065;
      const bh = 0.26 + rng() * 0.13;
      shelf.add(makeMesh(new THREE.BoxGeometry(0.30, bh, bw - 0.008), getSolidToon(bookCols[Math.floor(rng() * bookCols.length)]), {
        pos: [0.06, sy + 0.025 + bh * 0.5, bz + bw * 0.5],
        rot: [rng() < 0.15 ? 0.16 : 0, 0, 0],
      }));
      bz += bw + 0.005;
    }
  }
  // Classic antique globe perched on top of the bookshelf!
  shelf.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.10, 0.08, 8), woodMid, { pos: [0.02, 2.06, 0.45] }));
  shelf.add(makeMesh(new THREE.SphereGeometry(0.18, 12, 10), getSolidToon(0x4c8ca8, { rimStrength: 0.3, specStrength: 0.22 }), { pos: [0.02, 2.28, 0.45], outline: 0.009 }));
  shelf.add(makeMesh(new THREE.TorusGeometry(0.21, 0.015, 6, 18), brassSolid, { pos: [0.02, 2.28, 0.45], rot: [0, 0.4, 0.35] }));
  group.add(shelf);

  // Star chart, moon phase chart & vintage pendulum wall clock on the back-left plaster wall!
  group.add(makeMesh(new THREE.BoxGeometry(1.18, 0.80, 0.04), woodDark, { pos: [-8.92, fy + 1.88, zMin + 0.12], outline: 0.01 }));
  group.add(makeMesh(new THREE.PlaneGeometry(1.10, 0.72), createToonMaterial({ map: textures.starChart }), { pos: [-8.92, fy + 1.88, zMin + 0.145], cast: false }));
  group.add(makeMesh(new THREE.PlaneGeometry(0.86, 0.44), createToonMaterial({ map: textures.moonChart }), { pos: [-8.18, fy + 2.52, zMin + 0.12], cast: false }));
  // Vintage pendulum wall clock
  const clockG = new THREE.Group();
  clockG.position.set(-5.32, fy + 2.38, zMin + 0.15);
  clockG.add(makeMesh(new THREE.BoxGeometry(0.38, 0.68, 0.12), woodDark, { pos: [0, -0.10, 0], outline: 0.01 }));
  clockG.add(makeMesh(new THREE.CircleGeometry(0.15, 16), new THREE.MeshBasicMaterial({ map: textures.clockFace }), { pos: [0, 0.08, 0.068] }));
  const pendulum = new THREE.Group();
  pendulum.position.set(0, -0.06, 0.068);
  pendulum.add(makeMesh(new THREE.BoxGeometry(0.015, 0.28, 0.01), brassSolid, { pos: [0, -0.14, 0] }));
  pendulum.add(makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.014, 10), brassSolid, { pos: [0, -0.29, 0], rot: [Math.PI / 2, 0, 0] }));
  clockG.add(pendulum);
  group.add(clockG);

  // Hanging planet mobile suspended from the timber beam above the study corner!
  const mobile = new THREE.Group();
  mobile.position.set(-8.65, eaveY - 0.18, -5.25);
  mobile.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), brassSolid, { pos: [0, -0.21, 0] }));
  mobile.add(makeMesh(new THREE.BoxGeometry(1.18, 0.015, 0.015), brassSolid, { pos: [0, -0.42, 0] }));
  mobile.add(makeMesh(new THREE.BoxGeometry(0.015, 0.015, 0.92), brassSolid, { pos: [0, -0.56, 0] }));
  [[-0.56, -0.68, 0, 0.085, 0xe86d42], [0.56, -0.78, 0, 0.105, 0x62b6e6], [0, -0.84, 0.44, 0.065, 0xf5d469], [0, -0.74, -0.44, 0.055, 0xc99cf2]].forEach(([x, y, z, r, c]) => {
    mobile.add(makeMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.34, 4), brassSolid, { pos: [x, y + 0.18, z] }));
    mobile.add(makeMesh(new THREE.SphereGeometry(r, 9, 7), getSolidToon(c, { rimStrength: 0.34 }), { pos: [x, y, z], outline: 0.008 }));
  });
  group.add(mobile);

  // ---------------------------------------------------------------------------
  // 5.5 WASHITSU FURNISHINGS (fan, lanterns, andon, maki-e sideboard, tokonoma, plants)
  // ---------------------------------------------------------------------------
  // Slowly spinning wooden ceiling fan mounted on a high beam
  const fanPivot = new THREE.Group();
  fanPivot.position.set(-5.65, eaveY - 0.38, -5.25);
  fanPivot.add(makeMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.32, 7), woodDark, { pos: [0, 0.14, 0] }));
  fanPivot.add(makeMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 10), brassSolid, {}));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const b = makeMesh(new THREE.BoxGeometry(0.72, 0.024, 0.14), woodMid, {
      pos: [Math.cos(a) * 0.44, 0, Math.sin(a) * 0.44],
      rot: [0.12, -a, 0],
      outline: 0.008,
    });
    fanPivot.add(b);
  }
  group.add(fanPivot);

  // 2 Hanging warm ribbed paper lanterns (*chochin*) tucked toward outer corners (never blocking orrery!)
  const addPaperLantern = (x, y, z) => {
    const lg = new THREE.Group();
    lg.position.set(x, eaveY - 0.12, z);
    const len = eaveY - 0.12 - y;
    lg.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.008, len, 4), woodDark, { pos: [0, -len * 0.5, 0] }));
    const gm = new THREE.MeshBasicMaterial({ map: textures.lanternRib, color: 0xffe8b4 });
    lampGlowMats.push(gm);
    lg.add(makeMesh(new THREE.SphereGeometry(0.155, 14, 10), gm, { pos: [0, -len - 0.14, 0], scale: [1, 1.24, 1], outline: 0.008 }));
    lg.add(makeMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.032, 10), woodDark, { pos: [0, -len - 0.0, 0] }));
    lg.add(makeMesh(new THREE.CylinderGeometry(0.072, 0.072, 0.032, 10), woodDark, { pos: [0, -len - 0.31, 0] }));
    group.add(lg);
    return lg;
  };
  const lantern1 = addPaperLantern(-4.48, eaveY - 0.36, -1.78);
  const lantern2 = addPaperLantern(-9.52, eaveY - 0.36, -2.55);

  // Standing *andon* floor lantern in the back-right corner
  const andon = new THREE.Group();
  andon.position.set(xMax - 0.42, fy, zMin + 0.48);
  const aGlow = new THREE.MeshBasicMaterial({ color: 0xffe29e });
  lampGlowMats.push(aGlow);
  andon.add(makeMesh(new THREE.BoxGeometry(0.32, 0.06, 0.32), woodDark, { pos: [0, 0.03, 0], outline: 0.009 }));
  andon.add(makeMesh(new THREE.BoxGeometry(0.26, 0.68, 0.26), aGlow, { pos: [0, 0.40, 0], outline: 0.008 }));
  andon.add(makeMesh(new THREE.BoxGeometry(0.32, 0.05, 0.32), woodDark, { pos: [0, 0.76, 0], outline: 0.009 }));
  group.add(andon);

  // Soft warm ambient interior PointLight (balances the cool blue orrery light!)
  const warmRoomLight = new THREE.PointLight(0xffcb80, 1.8, 7.5, 1.5);
  warmRoomLight.position.set(-8.1, fy + 2.1, -3.0);
  group.add(warmRoomLight);

  // Gold-lacquered *maki-e* sideboard credenza against the back wall (left of tokonoma!)
  const sideb = new THREE.Group();
  sideb.position.set(-8.92, fy, zMin + 0.38);
  sideb.add(makeMesh(new THREE.BoxGeometry(1.75, 0.78, 0.50), getSolidToon(0x2f1b15, { specStrength: 0.34, rimStrength: 0.2 }), { pos: [0, 0.39, 0], outline: 0.013 }));
  sideb.add(makeMesh(new THREE.PlaneGeometry(1.66, 0.70), createToonMaterial({ map: textures.makie, specStrength: 0.42 }), { pos: [0, 0.39, 0.256], cast: false }));
  // Items on sideboard: vintage camera, ceramic vases, small lamp & retro wooden radio!
  sideb.add(makeMesh(new THREE.BoxGeometry(0.18, 0.12, 0.11), getSolidToon(0x2c2c30), { pos: [-0.48, 0.84, 0.02], rot: [0, 0.25, 0], outline: 0.007 }));
  sideb.add(makeMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 8), getSolidToon(0xd4dae0), { pos: [-0.46, 0.84, 0.09], rot: [Math.PI / 2, 0, 0.25] }));
  sideb.add(makeMesh(new THREE.CylinderGeometry(0.06, 0.09, 0.24, 9), getSolidToon(0x528296, { specStrength: 0.35 }), { pos: [-0.10, 0.90, -0.04], outline: 0.008 }));
  sideb.add(makeMesh(new THREE.CylinderGeometry(0.045, 0.065, 0.16, 9), getSolidToon(0xf2e4cc), { pos: [0.08, 0.86, 0.04], outline: 0.007 }));
  // Retro wooden radio
  sideb.add(makeMesh(new THREE.BoxGeometry(0.32, 0.20, 0.16), getSolidToon(0x8c5634), { pos: [0.48, 0.88, 0.02], rot: [0, -0.18, 0], outline: 0.008 }));
  sideb.add(makeMesh(new THREE.BoxGeometry(0.14, 0.12, 0.02), getSolidToon(0xd9c293), { pos: [0.42, 0.88, 0.11], rot: [0, -0.18, 0] }));
  group.add(sideb);

  // Tokonoma alcove: hanging calligraphy scroll (*kakejiku*) + ceramic ikebana vase!
  group.add(makeMesh(new THREE.PlaneGeometry(0.92, 1.56), createToonMaterial({ map: textures.scroll, rimStrength: 0.10 }), {
    pos: [-6.75, fy + 1.48, zMin + 0.14],
    cast: false,
  }));
  group.add(makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 1.02, 7), woodDark, { pos: [-6.75, fy + 0.70, zMin + 0.15], rot: [0, 0, Math.PI / 2] }));
  group.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.98, 7), woodDark, { pos: [-6.75, fy + 2.26, zMin + 0.15], rot: [0, 0, Math.PI / 2] }));
  // Ikebana vase on tokonoma dais
  group.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.30, 10), getSolidToon(0x3a4d4c, { specStrength: 0.32 }), { pos: [-6.25, fy + 0.26, zMin + 0.34], outline: 0.009 }));
  group.add(makeMesh(new THREE.SphereGeometry(0.075, 7, 6), getSolidToon(0xe84c38), { pos: [-6.22, fy + 0.56, zMin + 0.36] }));
  group.add(makeMesh(new THREE.SphereGeometry(0.06, 7, 6), getSolidToon(0xf7c948), { pos: [-6.34, fy + 0.48, zMin + 0.38] }));

  // Potted green plants & ceramic vase with a bright red maple branch beneath the round window!
  const addPotPlant = (x, y, z, s = 1) => {
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    pg.scale.setScalar(s);
    pg.add(makeMesh(new THREE.CylinderGeometry(0.12, 0.09, 0.18, 8), getSolidToon(0xc26e44), { pos: [0, 0.09, 0], outline: 0.008 }));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pg.add(makeMesh(new THREE.SphereGeometry(0.085, 6, 5), getSolidToon(i % 2 === 0 ? 0x4b8740 : 0x62a350), {
        pos: [Math.cos(a) * 0.09, 0.24 + (i % 2) * 0.05, Math.sin(a) * 0.09],
        scale: [1.2, 0.65, 0.85],
      }));
    }
    group.add(pg);
  };
  addPotPlant(xMax - 0.22, fy + 0.56, -5.82, 0.95);
  addPotPlant(xMax - 0.22, fy + 0.56, -4.62, 0.82);
  // Red maple branch in ceramic vase on windowsill
  group.add(makeMesh(new THREE.CylinderGeometry(0.06, 0.10, 0.28, 9), getSolidToon(0xd9cdb8), { pos: [xMax - 0.22, fy + 0.70, -5.22], outline: 0.008 }));
  group.add(makeMesh(new THREE.CylinderGeometry(0.014, 0.018, 0.62, 5), woodDark, { pos: [xMax - 0.24, fy + 1.04, -5.18], rot: [0.35, 0, 0.2] }));
  [[-5.02, 1.28], [-5.28, 1.18], [-4.95, 1.12]].forEach(([mz, my], i) => {
    group.add(makeMesh(new THREE.PlaneGeometry(0.24, 0.24), createToonMaterial({ map: textures.mapleLeaf, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }), {
      pos: [xMax - 0.26, fy + my, mz],
      rot: [0.3, -Math.PI / 2 + i * 0.4, i * 0.7],
      cast: false,
    }));
  });

  return {
    group,
    armillaryRings,
    orreryUniforms,
    orbitingPlanets,
    moteGeo,
    moteSeeds,
    burstGeo,
    burstMat,
    projMat,
    projBack,
    projFloor,
    orreryLight,
    warmRoomLight,
    lampGlowMats,
    fanPivot,
    mobile,
    pendulum,
    lantern1,
    lantern2,
    flutterSketches,
    notebookPage,
  };
}
