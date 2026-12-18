import * as THREE from 'three';
import {
  BASE_HALF, POND, PALETTE, createRng, lerp, clamp, smoothstep, getCourtyardY,
} from './config.js';
import { GLOBAL_UNIFORMS, createToonMaterial, getSolidToon, makeMesh } from './toon.js';

/**
 * Giant fruit-tart dessert pond sliced cleanly at front edge Z = +12.0,
 * with fluted golden baked crust, cut slice pulled out on a silver cake server,
 * translucent cel-shaded jelly water, dynamic leaf ripples, front & slice cross-sections,
 * floating & suspended lime/starfruit/mint/blueberries, crumbs, and pondside accents.
 */
export function buildPond(textures) {
  const group = new THREE.Group();
  group.name = 'DessertPond';
  const rng = createRng(202);

  const crustMat = createToonMaterial({
    map: textures.tartCrust,
    color: 0xf7e1bc,
    rimStrength: 0.24,
    shadowStrength: 0.28,
    gradient: '3',
    caustics: true,
    side: THREE.DoubleSide,
  });
  const crustCutMat = createToonMaterial({
    map: textures.tartCrust,
    color: 0xffe4b3,
    rimStrength: 0.16,
    shadowStrength: 0.24,
    side: THREE.DoubleSide,
  });
  const crustRimMat = getSolidToon(0xb87028, { rimStrength: 0.26, specStrength: 0.08 });
  const silverMat = getSolidToon(0xdde4ec, { rimStrength: 0.42, specStrength: 0.65, specPower: 38, specColor: 0xffffff });
  const stoneMat = createToonMaterial({ map: textures.stone, color: 0xd9d4cb, rimStrength: 0.16 });
  const mossMat = getSolidToon(PALETTE.mossBright, { rimStrength: 0.18 });

  // Helper: fluted tart outer radius at angle a
  const fluteR = (a) => POND.outerR + 0.13 * Math.sin(a * 28.0);
  // Helper: dip rim height slightly at stream inlet (back of pond near x=0.32, z=5.55 -> a ≈ -1.49)
  const rimYAt = (a) => {
    const d = Math.atan2(Math.sin(a + 1.49), Math.cos(a + 1.49));
    const notch = 1 - smoothstep(0.11, 0.22, Math.abs(d));
    return lerp(POND.rimTopY + 0.03 * Math.sin(a * 28.0), POND.waterY - 0.02, notch);
  };

  // Angle bounds where circle meets Z = BASE_HALF (12.0)
  const dzCut = BASE_HALF - POND.cz; // 2.45
  const aFrontR = Math.asin(dzCut / POND.outerR);     // ~ +0.659
  const aFrontL = Math.PI - aFrontR;                  // ~ +2.482
  const sA0 = POND.sliceAngle - POND.sliceHalfArc;    // ~ -0.51
  const sA1 = POND.sliceAngle + POND.sliceHalfArc;    // ~ -0.01

  // Build swept fluted tart crust wall for an angular interval [aStart, aEnd] (may be wrapped via +2PI)
  function buildCrustArc(aStart, aEnd, steps, includeFloor = true, isSlice = false) {
    const positions = [];
    const uvs = [];
    const indices = [];

    // Cross-section profile (7 points around the bowl wall):
    // 0: bottom outer, 1: mid outer, 2: upper outer rim, 3: top lip crest,
    // 4: upper inner rim, 5: bottom inner, 6: bottom center-ish (if floor)
    const profCount = includeFloor ? 7 : 6;
    const yBot = POND.bottomY - 0.22; // -1.74
    const yInBot = POND.bottomY;      // -1.52

    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = lerp(aStart, aEnd, f);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rOut = fluteR(a);
      const rOutBot = rOut - 0.52;
      const rIn = POND.innerR;
      const rInBot = rIn - 0.42;
      const yTop = isSlice ? POND.rimTopY + 0.03 * Math.sin(a * 28.0) : rimYAt(a);

      // Clamp Z cleanly to BASE_HALF on the front cut so crust never pokes past the diorama edge
      const pt = (r, y) => {
        let x = POND.cx + r * ca;
        let z = POND.cz + r * sa;
        if (!isSlice && z > BASE_HALF - 0.005) {
          const tZ = (BASE_HALF - 0.005 - POND.cz) / (z - POND.cz || 1);
          z = BASE_HALF - 0.005;
          x = POND.cx + (x - POND.cx) * Math.max(0.1, tZ);
        }
        return [x, y, z];
      };

      const pts = [
        pt(rOutBot, yBot),
        pt(lerp(rOutBot, rOut, 0.62), lerp(yBot, yTop, 0.48)),
        pt(rOut, yTop - 0.06),
        pt(lerp(rOut, rIn, 0.45), yTop + 0.04),
        pt(rIn, yTop - 0.08),
        pt(rInBot, yInBot),
      ];
      if (includeFloor) {
        pts.push(isSlice ? [POND.cx + ca * 0.08, yInBot, POND.cz + sa * 0.08] : pt(0.05, yInBot));
      }

      for (let j = 0; j < profCount; j++) {
        positions.push(pts[j][0], pts[j][1], pts[j][2]);
        uvs.push(f * (isSlice ? 0.6 : 4.0), j / (profCount - 1));
      }
    }

    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < profCount - 1; j++) {
        const a0 = i * profCount + j;
        const a1 = a0 + 1;
        const b0 = (i + 1) * profCount + j;
        const b1 = b0 + 1;
        indices.push(a0, b0, a1, a1, b0, b1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Two main crust arcs: left-back arc from aFrontL to sA0 + 2PI, and short front-right arc from sA1 to aFrontR
  const arc1 = makeMesh(buildCrustArc(aFrontL, sA0 + Math.PI * 2, 110, false, false), crustMat, { outline: 0.018, name: 'TartCrustMain' });
  const arc2 = makeMesh(buildCrustArc(sA1, aFrontR, 26, false, false), crustMat, { outline: 0.018, name: 'TartCrustFrontRight' });
  group.add(arc1, arc2);

  // Softly blended continuous scalloped pastry crest along top of tart rim
  const crimpGeo = new THREE.SphereGeometry(0.20, 10, 7);
  const crimpSoftMat = getSolidToon(0xdc9a46, { rimStrength: 0.24, specStrength: 0.06, gradient: 'soft' });
  const crimpCount = 72;
  for (let i = 0; i < crimpCount; i++) {
    const a = (i / crimpCount) * Math.PI * 2;
    const x = POND.cx + Math.cos(a) * (POND.outerR - 0.16);
    const z = POND.cz + Math.sin(a) * (POND.outerR - 0.16);
    if (z > BASE_HALF - 0.12) continue;
    const daSlice = Math.atan2(Math.sin(a - POND.sliceAngle), Math.cos(a - POND.sliceAngle));
    if (Math.abs(daSlice) < POND.sliceHalfArc + 0.02) continue;
    const daStream = Math.atan2(Math.sin(a + 1.49), Math.cos(a + 1.49));
    if (Math.abs(daStream) < 0.17) continue;
    const m = makeMesh(crimpGeo, crimpSoftMat, {
      pos: [x, rimYAt(a) - 0.01, z],
      scale: [1.55, 0.42, 1.35],
      rot: [0, -a, 0],
      cast: false,
    });
    group.add(m);
  }

  // Solid golden baked tart bottom floor (clipped to Z <= 11.99 & notched at slice wedge)
  function makePondDiskShape(radius, skipSlice = true) {
    const shape = new THREE.Shape();
    const pts = [];
    const N = 96;
    const addArc = (a0, a1, n) => {
      for (let i = 0; i <= n; i++) {
        const a = lerp(a0, a1, i / n);
        let x = POND.cx + Math.cos(a) * radius;
        let z = POND.cz + Math.sin(a) * radius;
        if (z > BASE_HALF - 0.015) z = BASE_HALF - 0.015;
        pts.push([x, -z]); // rotated -PI/2 around X later maps shape.y -> -z
      }
    };
    const acR = Math.asin(clamp(dzCut / radius, -0.99, 0.99));
    const acL = Math.PI - acR;
    if (skipSlice) {
      addArc(acL, sA0 + Math.PI * 2, N);
      pts.push([POND.cx, -POND.cz]); // sharp V-notch right to the center of the tart!
      addArc(sA1, acR, 24);
    } else {
      addArc(acL, acR + Math.PI * 2, N);
    }
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    return shape;
  }

  const floorGeo = new THREE.ShapeGeometry(makePondDiskShape(POND.innerR - 0.25, true), 4);
  floorGeo.rotateX(-Math.PI / 2);
  group.add(makeMesh(floorGeo, crustMat, { pos: [0, POND.bottomY, 0], cast: false, receive: true, name: 'TartFloor' }));

  // Golden baked crust U-shaped cross-section face right on the front cutaway plane Z = 12.002!
  const hwOutTop = Math.sqrt(POND.outerR ** 2 - dzCut ** 2);       // ~3.16
  const hwOutBot = Math.sqrt((POND.outerR - 0.52) ** 2 - dzCut ** 2); // ~2.47
  const hwInTop = Math.sqrt(POND.innerR ** 2 - dzCut ** 2);        // ~2.41
  const hwInBot = Math.sqrt((POND.innerR - 0.42) ** 2 - dzCut ** 2);  // ~1.76
  const yBotCrust = POND.bottomY - 0.22;

  const uShape = new THREE.Shape();
  uShape.moveTo(POND.cx - hwOutTop, POND.rimTopY - 0.04);
  uShape.lineTo(POND.cx - hwInTop, POND.rimTopY - 0.04);
  uShape.lineTo(POND.cx - hwInBot, POND.bottomY);
  uShape.lineTo(POND.cx + hwInBot, POND.bottomY);
  uShape.lineTo(POND.cx + hwInTop, POND.rimTopY - 0.04);
  uShape.lineTo(POND.cx + hwOutTop, POND.rimTopY - 0.04);
  uShape.lineTo(POND.cx + hwOutTop, -0.06);
  uShape.quadraticCurveTo(POND.cx + hwOutTop - 0.16, yBotCrust + 0.18, POND.cx + hwOutBot - 0.15, yBotCrust);
  uShape.lineTo(POND.cx - hwOutBot + 0.15, yBotCrust);
  uShape.quadraticCurveTo(POND.cx - hwOutTop + 0.16, yBotCrust + 0.18, POND.cx - hwOutTop, -0.06);
  uShape.closePath();
  const uGeo = new THREE.ShapeGeometry(uShape, 8);
  group.add(makeMesh(uGeo, crustCutMat, { pos: [0, 0, BASE_HALF + 0.008], cast: false, outline: 0.015, name: 'TartFrontCrustCut' }));

  // Crisp flat crust end-caps on the two interior radial cuts of the missing slice wedge
  function addRadialCrustCap(angle, parent = group) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const sh = new THREE.Shape();
    sh.moveTo(0, yBotCrust);
    sh.lineTo(POND.outerR - 0.52, yBotCrust);
    sh.lineTo(fluteR(angle), POND.rimTopY);
    sh.lineTo(POND.innerR, POND.rimTopY);
    sh.lineTo(POND.innerR - 0.42, POND.bottomY);
    sh.lineTo(0, POND.bottomY);
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh);
    // Map local +x along radial (ca, sa)
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const r = p.getX(i);
      const y = p.getY(i);
      p.setXYZ(i, POND.cx + r * ca, y, POND.cz + r * sa);
    }
    g.computeVertexNormals();
    parent.add(makeMesh(g, crustCutMat, { cast: false, receive: true }));
  }
  addRadialCrustCap(sA0);
  addRadialCrustCap(sA1);

  // ---------------------------------------------------------------------------
  // 2. Pulled-out Cut Tart Slice resting on a Gleaming Silver Cake Server
  // ---------------------------------------------------------------------------
  const sliceGroup = new THREE.Group();
  sliceGroup.name = 'PulledTartSlice';
  const dirX = Math.cos(POND.sliceAngle);
  const dirZ = Math.sin(POND.sliceAngle);
  sliceGroup.position.set(dirX * (POND.slicePull + 0.16), 0.34, dirZ * (POND.slicePull + 0.16));
  sliceGroup.rotation.z = 0.04;

  sliceGroup.add(makeMesh(buildCrustArc(sA0, sA1, 20, true, true), crustMat, { outline: 0.014 }));
  addRadialCrustCap(sA0, sliceGroup);
  addRadialCrustCap(sA1, sliceGroup);
  // Matching warm-golden scalloped crimps along the pulled slice rim
  for (let i = 1; i <= 5; i++) {
    const a = lerp(sA0, sA1, i / 6);
    sliceGroup.add(makeMesh(crimpGeo, crimpSoftMat, {
      pos: [POND.cx + Math.cos(a) * (POND.outerR - 0.16), POND.rimTopY - 0.01, POND.cz + Math.sin(a) * (POND.outerR - 0.16)],
      scale: [1.5, 0.42, 1.3],
      rot: [0, -a, 0],
    }));
  }

  // Glossy translucent blue jelly cross-section shader (shared by front cut & pulled slice)
  const jellyCutMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uCloudStrength: GLOBAL_UNIFORMS.uCloudStrength,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uCloudStrength;
      void main() {
        // Vertical depth from bottom (y=-1.52) to water surface (y=-0.04)
        float h = clamp((vWorldPos.y - ${(POND.bottomY).toFixed(2)}) / ${(POND.waterY - POND.bottomY).toFixed(2)}, 0.0, 1.0);
        vec3 deepCol = vec3(0.08, 0.44, 0.72);
        vec3 midCol  = vec3(0.18, 0.70, 0.90);
        vec3 topCol  = vec3(0.46, 0.90, 0.98);
        vec3 col = mix(deepCol, midCol, smoothstep(0.0, 0.62, h));
        col = mix(col, topCol, smoothstep(0.60, 1.0, h));

        // Crisp stylized diagonal anime glass-jelly sheen bands
        float diag = vWorldPos.x * 0.9 + vWorldPos.z * 0.45 - vWorldPos.y * 1.1;
        float sheen1 = smoothstep(0.76, 0.80, sin(diag * 1.7 + 0.6)) * 0.24;
        float sheen2 = smoothstep(0.88, 0.91, sin(diag * 3.4 - 1.2)) * 0.16;
        // Subtle animated caustic shimmer ribbon along bottom
        float caust = smoothstep(0.55, 0.72, sin(vWorldPos.x * 4.5 + uTime * 1.4)) * (1.0 - smoothstep(0.0, 0.35, h)) * 0.16;
        col += vec3(0.82, 0.98, 1.0) * (sheen1 + sheen2 + caust) * (1.0 - uCloudStrength * 0.45);

        // Bright sparkling meniscus highlight right at top water edge
        float men = smoothstep(0.92, 0.99, h);
        col = mix(col, vec3(0.94, 0.99, 1.0), men * 0.82);

        float alpha = mix(0.60, 0.42, h) + men * 0.32 + sheen1 * 0.25;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Radial jelly side-walls for the pulled slice AND the matching exposed notch in the main pond
  function addRadialJellyWall(angle, parent = group) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const sh = new THREE.Shape();
    sh.moveTo(0, POND.bottomY);
    sh.lineTo(POND.innerR - 0.42, POND.bottomY);
    sh.lineTo(POND.innerR, POND.waterY);
    sh.lineTo(0, POND.waterY);
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const r = p.getX(i);
      const y = p.getY(i);
      p.setXYZ(i, POND.cx + r * ca, y, POND.cz + r * sa);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, jellyCutMat);
    m.renderOrder = 4;
    parent.add(m);
  }
  addRadialJellyWall(sA0);
  addRadialJellyWall(sA1);
  addRadialJellyWall(sA0, sliceGroup);
  addRadialJellyWall(sA1, sliceGroup);

  // Main front cutaway vertical jelly cross-section wall at Z = 12.002!
  const jFrontShape = new THREE.Shape();
  jFrontShape.moveTo(POND.cx - hwInBot, POND.bottomY);
  jFrontShape.lineTo(POND.cx + hwInBot, POND.bottomY);
  jFrontShape.lineTo(POND.cx + hwInTop, POND.waterY);
  jFrontShape.lineTo(POND.cx - hwInTop, POND.waterY);
  jFrontShape.closePath();
  const jFrontMesh = new THREE.Mesh(new THREE.ShapeGeometry(jFrontShape), jellyCutMat);
  jFrontMesh.position.z = BASE_HALF + 0.004;
  jFrontMesh.renderOrder = 4;
  jFrontMesh.name = 'PondFrontJellyCut';
  group.add(jFrontMesh);

  // Gleaming triangular silver cake server tucked under the slice, handle resting on the east shore like a bridge!
  const serverGroup = new THREE.Group();
  serverGroup.position.set(POND.cx, yBotCrust - 0.05, POND.cz);
  serverGroup.rotation.y = -POND.sliceAngle;
  // Triangular blade under the tart wedge
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.25, 0);
  bladeShape.lineTo(POND.outerR + 0.15, -0.98);
  bladeShape.lineTo(POND.outerR + 0.15, 0.98);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  bladeGeo.rotateX(-Math.PI / 2);
  serverGroup.add(makeMesh(bladeGeo, silverMat, { outline: 0.014 }));
  // Prominent gleaming silver cake server handle rising cleanly above the east crust like a tiny bridge!
  const hCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(POND.outerR - 0.12, yBotCrust + 0.10, 0),
    new THREE.Vector3(POND.outerR + 0.25, 0.15, 0),
    new THREE.Vector3(POND.outerR + 0.62, 0.42, 0),
    new THREE.Vector3(POND.outerR + 1.15, 0.24, 0),
    new THREE.Vector3(POND.outerR + 1.52, 0.02, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(hCurve, 22, 0.15, 10, false);
  handleGeo.scale(1, 0.34, 2.05); // wide gleaming silver bridge spatula handle!
  serverGroup.add(makeMesh(handleGeo, silverMat, { pos: [0, -yBotCrust - 0.16, 0], outline: 0.015 }));
  // Visible gleaming silver lip cradling the pulled slice's outer rim
  serverGroup.add(makeMesh(new THREE.BoxGeometry(0.42, 0.07, 1.38), silverMat, { pos: [POND.outerR + 0.18, -yBotCrust - 0.10, 0], outline: 0.012 }));
  sliceGroup.add(serverGroup);

  group.add(sliceGroup);

  // ---------------------------------------------------------------------------
  // 3. Translucent Cel-Shaded Jelly Water Surface (with dynamic leaf ripples!)
  // ---------------------------------------------------------------------------
  const waterUniforms = {
    uTime: GLOBAL_UNIFORMS.uTime,
    uCloudStrength: GLOBAL_UNIFORMS.uCloudStrength,
    uGustStrength: GLOBAL_UNIFORMS.uGustStrength,
    uSunDir: GLOBAL_UNIFORMS.uSunDir,
    // 4 dynamic expanding leaf-drop ripples: (worldX, worldZ, startTime, active)
    uRipples: {
      value: [
        new THREE.Vector4(-1.1, 8.6, -10, 1),
        new THREE.Vector4(0.9, 9.8, -10, 1),
        new THREE.Vector4(-0.3, 10.6, -10, 1),
        new THREE.Vector4(1.4, 8.2, -10, 1),
      ],
    },
  };

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uGustStrength;
      varying vec3 vWorldPos;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 2.2 + uTime * 1.45) * cos(p.z * 2.0 - uTime * 1.15) * (0.018 + uGustStrength * 0.018);
        w += sin((p.x + p.z) * 4.5 - uTime * 2.2) * (0.007 + uGustStrength * 0.012);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        wp.y += w;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uCloudStrength;
      uniform float uGustStrength;
      uniform vec4 uRipples[4];
      varying vec3 vWorldPos;

      void main() {
        vec2 c = vec2(${POND.cx.toFixed(2)}, ${POND.cz.toFixed(2)});
        float r = length(vWorldPos.xz - c);
        float rn = clamp(r / ${POND.innerR.toFixed(2)}, 0.0, 1.0);

        // Luminous anime jelly aqua-to-cerulean stepped color
        vec3 colDeep = vec3(0.14, 0.58, 0.86);
        vec3 colMid  = vec3(0.24, 0.76, 0.94);
        vec3 colRim  = vec3(0.56, 0.92, 0.98);
        vec3 col = mix(colDeep, colMid, smoothstep(0.25, 0.68, rn));
        col = mix(col, colRim, smoothstep(0.76, 0.96, rn));

        // Blocky stylized flat-colored reflections (sky, golden ginkgo, crimson maple, torii)
        vec2 wp = vWorldPos.xz;
        float wobX = sin(wp.y * 4.2 + uTime * 1.9) * (0.12 + uGustStrength * 0.14);
        float wobY = cos(wp.x * 3.8 - uTime * 1.5) * 0.08;
        vec2 rp = wp + vec2(wobX, wobY);
        float skyPatch = step(0.32, sin(rp.x * 1.15 - 0.5) * cos(rp.y * 0.95 + 0.4));
        col = mix(col, vec3(0.76, 0.93, 1.0), skyPatch * 0.24);
        float goldPatch = step(0.62, sin(rp.x * 0.9 + 1.4) * sin(rp.y * 0.8 - 1.9)) * (1.0 - smoothstep(1.2, 3.2, length(rp - vec2(-0.4, 8.2))));
        col = mix(col, vec3(1.0, 0.86, 0.45), goldPatch * 0.26 * (1.0 - uCloudStrength * 0.5));

        // Crisp stylized flat specular sparkles & gust wavelets
        float sunVis = 1.0 - uCloudStrength * 0.82;
        float specN = sin(rp.x * 5.2 + uTime * 1.6) * cos(rp.y * 5.6 - uTime * 1.35);
        float specBand = step(0.78 - uGustStrength * 0.14, specN);
        col = mix(col, vec3(0.98, 1.0, 1.0), specBand * 0.68 * sunVis);

        // Crisp flat white foam edge kissing the tart crust & front cut meniscus
        float rimFoam = step(0.935 + 0.015 * sin(atan(wp.y - c.y, wp.x - c.x) * 18.0 + uTime * 1.5), rn);
        col = mix(col, vec3(0.95, 0.99, 1.0), rimFoam * 0.72);

        // Dynamic expanding leaf-drop ripple rings (crisp cel-shaded rings!)
        float rip = 0.0;
        for (int i = 0; i < 4; i++) {
          float age = uTime - uRipples[i].z;
          if (age > 0.0 && age < 2.8) {
            float rad = age * 0.55;
            float d = abs(length(wp - uRipples[i].xy) - rad);
            float ring = (1.0 - smoothstep(0.02, 0.055, d)) * (1.0 - age / 2.8);
            float rad2 = max(0.0, age - 0.35) * 0.48;
            float d2 = abs(length(wp - uRipples[i].xy) - rad2);
            float ring2 = (1.0 - smoothstep(0.015, 0.04, d2)) * (1.0 - age / 2.8) * 0.65;
            rip += ring + ring2;
          }
        }
        col = mix(col, vec3(0.97, 1.0, 1.0), clamp(rip, 0.0, 0.85));

        // Dim slightly when cloud passes overhead
        col *= mix(1.0, 0.76, uCloudStrength);

        float alpha = mix(0.56, 0.72, rn) + clamp(rip * 0.25 + specBand * 0.22 + rimFoam * 0.2, 0.0, 0.26);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterGeo = new THREE.ShapeGeometry(makePondDiskShape(POND.innerR + 0.04, true), 4);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = POND.waterY;
  waterMesh.renderOrder = 3;
  waterMesh.name = 'PondWaterSurface';
  group.add(waterMesh);

  // Matching glossy water top on the pulled-out tart slice
  const sliceWaterShape = new THREE.Shape();
  sliceWaterShape.moveTo(POND.cx, -POND.cz);
  for (let i = 0; i <= 16; i++) {
    const a = lerp(sA0, sA1, i / 16);
    sliceWaterShape.lineTo(POND.cx + Math.cos(a) * (POND.innerR + 0.01), -(POND.cz + Math.sin(a) * (POND.innerR + 0.01)));
  }
  sliceWaterShape.closePath();
  const swGeo = new THREE.ShapeGeometry(sliceWaterShape);
  swGeo.rotateX(-Math.PI / 2);
  const swMesh = new THREE.Mesh(swGeo, waterMat);
  swMesh.position.y = POND.waterY;
  swMesh.renderOrder = 3;
  sliceGroup.add(swMesh);

  // ---------------------------------------------------------------------------
  // 4. Floating & Suspended Fruit (lime slices, starfruit, mint, blueberries, crumbs)
  // ---------------------------------------------------------------------------
  const limeFaceMat = createToonMaterial({ map: textures.limeSlice, rimStrength: 0.28, specStrength: 0.22, gradient: '3' });
  const limeRindMat = getSolidToon(0x2f8224, { rimStrength: 0.26 });
  const starFaceMat = createToonMaterial({ map: textures.starfruit, transparent: true, alphaTest: 0.35, rimStrength: 0.3, specStrength: 0.22, side: THREE.DoubleSide });
  const berryMat = getSolidToon(PALETTE.blueberry, { rimStrength: 0.38, specStrength: 0.42, specPower: 30 });
  const mintMat = getSolidToon(PALETTE.mint, { rimStrength: 0.28, side: THREE.DoubleSide });

  function makeLimeSlice(radius, thick = 0.065) {
    const geo = new THREE.CylinderGeometry(radius, radius, thick, 20);
    const m = new THREE.Mesh(geo, [limeRindMat, limeFaceMat, limeFaceMat]);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // 5-pointed starfruit slice geometry (extruded crisp star!)
  function makeStarfruit(radius, thick = 0.055) {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? radius : radius * 0.42;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) sh.moveTo(x, y);
      else sh.lineTo(x, y);
    }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    const m = makeMesh(g, getSolidToon(0xf7dc59, { rimStrength: 0.32, specStrength: 0.18 }), { outline: 0.01 });
    // Center bright cap with starfruit painted seeds
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), starFaceMat);
    cap.rotation.x = -Math.PI / 2;
    cap.position.y = thick + 0.004;
    m.add(cap);
    return m;
  }

  function makeMintSprig(scale = 1) {
    const mg = new THREE.Group();
    const leafGeo = new THREE.SphereGeometry(0.16, 7, 5);
    leafGeo.scale(1.45, 0.22, 0.85);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.2;
      mg.add(makeMesh(leafGeo, mintMat, {
        pos: [Math.cos(a) * 0.15, 0.04, Math.sin(a) * 0.15],
        rot: [0.22, -a, -0.22],
        cast: false,
      }));
    }
    mg.scale.setScalar(scale);
    return mg;
  }

  const floatingItems = []; // bobbing softly on the pond surface in animation.js
  const limePads = [];      // exported positions for turtle sunbathing & dragonfly perching!

  // 5 lime-slice stepping stones spanning cleanly from west shore to east shore!
  const steppingLimes = [
    [-2.55, 8.75, 0.56],
    [-1.42, 8.15, 0.50],
    [-0.18, 7.82, 0.54],
    [1.06,  8.02, 0.48],
    [2.18,  8.52, 0.52],
  ];
  for (const [x, z, r] of steppingLimes) {
    const m = makeLimeSlice(r, 0.085);
    m.position.set(x, POND.waterY + 0.025, z);
    m.rotation.y = rng() * Math.PI * 2;
    group.add(m);
    floatingItems.push({ mesh: m, baseY: POND.waterY + 0.025, phase: rng() * 6.28, amp: 0.016, isStepping: true });
    limePads.push({ x, z, r });
  }

  // Extra decorative floating lime slices (like lily pads!)
  const extraLimes = [
    [-1.75, 10.45, 0.62], // great sunbathing pad for the turtle!
    [-0.45, 11.05, 0.42],
    [0.95,  10.65, 0.58],
    [1.95,  10.15, 0.36],
    [-1.05, 6.95,  0.40],
    [1.45,  7.02,  0.34],
    [-2.25, 9.75,  0.32],
    [0.25,  9.35,  0.44],
  ];
  for (const [x, z, r] of extraLimes) {
    const m = makeLimeSlice(r, 0.068);
    m.position.set(x, POND.waterY + 0.018, z);
    m.rotation.y = rng() * Math.PI * 2;
    group.add(m);
    floatingItems.push({ mesh: m, baseY: POND.waterY + 0.018, phase: rng() * 6.28, amp: 0.022 });
    if (r >= 0.42) limePads.push({ x, z, r });
  }

  // Floating starfruit slices
  const stars = [
    [-1.12, 9.55, 0.38],
    [0.62,  8.85, 0.34],
    [1.52,  9.42, 0.32],
    [-0.52, 7.22, 0.30],
    [0.18,  10.95, 0.34],
  ];
  for (const [x, z, r] of stars) {
    const m = makeStarfruit(r, 0.055);
    m.position.set(x, POND.waterY + 0.012, z);
    m.rotation.y = rng() * Math.PI * 2;
    group.add(m);
    floatingItems.push({ mesh: m, baseY: POND.waterY + 0.012, phase: rng() * 6.28, amp: 0.024 });
  }

  // Fruit perched on the pulled-out tart slice!
  const sMidX = POND.cx + Math.cos(POND.sliceAngle) * 2.15;
  const sMidZ = POND.cz + Math.sin(POND.sliceAngle) * 2.15;
  const sLime = makeLimeSlice(0.46, 0.07);
  sLime.position.set(sMidX, POND.waterY + 0.02, sMidZ);
  sliceGroup.add(sLime);
  const sStar = makeStarfruit(0.32, 0.055);
  sStar.position.set(POND.cx + Math.cos(POND.sliceAngle) * 1.15, POND.waterY + 0.015, POND.cz + Math.sin(POND.sliceAngle) * 1.15);
  sliceGroup.add(sStar);
  sliceGroup.add(makeMintSprig(0.85));
  sliceGroup.children[sliceGroup.children.length - 1].position.set(sMidX - 0.15, POND.waterY + 0.08, sMidZ + 0.12);

  // Floating fresh mint sprigs
  const mints = [[-1.55, 10.75, 0.9], [0.85, 10.95, 0.85], [-2.15, 7.75, 0.8], [1.75, 7.85, 0.85], [-0.1, 8.65, 0.78]];
  for (const [x, z, s] of mints) {
    const m = makeMintSprig(s);
    m.position.set(x, POND.waterY + 0.02, z);
    m.rotation.y = rng() * Math.PI * 2;
    group.add(m);
    floatingItems.push({ mesh: m, baseY: POND.waterY + 0.02, phase: rng() * 6.28, amp: 0.02 });
  }

  // Plump glossy blueberries (floating & suspended underwater!)
  const berryGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const floatingBerries = [
    [-1.4, 9.0], [-0.8, 10.2], [0.45, 10.1], [1.25, 10.9], [1.85, 8.95],
    [-2.05, 8.2], [0.75, 7.35], [-0.15, 9.85],
  ];
  for (const [x, z] of floatingBerries) {
    const m = makeMesh(berryGeo, berryMat, { pos: [x, POND.waterY + 0.01, z], outline: 0.008 });
    group.add(m);
    floatingItems.push({ mesh: m, baseY: POND.waterY + 0.01, phase: rng() * 6.28, amp: 0.018 });
  }

  // Suspended underwater fruit slices (prominently placed near the front cutaway Z = 10.6..11.82!)
  const submergedLimes = [
    [-1.55, -0.55, 11.45, 0.42, 0.55, 0.3],
    [-0.25, -0.98, 11.58, 0.48, 0.92, -0.25],
    [1.18,  -0.68, 11.42, 0.44, 1.12, 0.4],
    [-0.92, -1.24, 11.15, 0.36, 0.42, 0.8],
    [0.55,  -1.18, 11.52, 0.38, 0.78, -0.5],
    [-1.85, -0.82, 9.85,  0.40, 0.65, 0.5],
    [0.85,  -0.75, 9.15,  0.38, 0.52, -0.4],
  ];
  for (const [x, y, z, r, rx, rz] of submergedLimes) {
    const m = makeLimeSlice(r, 0.06);
    m.position.set(x, y, z);
    m.rotation.set(rx, rng() * 3, rz);
    group.add(m);
  }
  const submergedStars = [
    [-0.78, -0.62, 11.62, 0.34, 0.95, 0.2],
    [0.42,  -0.48, 11.48, 0.32, 0.72, -0.45],
    [1.45,  -1.08, 11.35, 0.30, 1.15, 0.3],
  ];
  for (const [x, y, z, r, rx, rz] of submergedStars) {
    const m = makeStarfruit(r, 0.05);
    m.position.set(x, y, z);
    m.rotation.set(rx, rng() * 3, rz);
    group.add(m);
  }
  for (let i = 0; i < 12; i++) {
    const bx = lerp(-1.85, 1.85, rng());
    const by = lerp(POND.bottomY + 0.16, -0.28, rng());
    const bz = lerp(10.85, 11.75, rng());
    group.add(makeMesh(berryGeo, berryMat, { pos: [bx, by, bz], scale: 0.95 + rng() * 0.3, cast: false }));
  }

  // Flaky golden tart crumbs scattered along the mossy rim
  const crumbGeo = new THREE.DodecahedronGeometry(0.08, 0);
  for (let i = 0; i < 28; i++) {
    const a = lerp(aFrontL - 0.05, aFrontR + Math.PI * 2 + 0.05, rng());
    const r = POND.outerR + 0.22 + rng() * 0.58;
    const x = POND.cx + Math.cos(a) * r;
    const z = POND.cz + Math.sin(a) * r;
    if (z > BASE_HALF - 0.18 || Math.abs(x) > BASE_HALF - 0.3) continue;
    const y = getCourtyardY(x, z);
    group.add(makeMesh(crumbGeo, i % 2 === 0 ? crustRimMat : getSolidToon(PALETTE.tartCrust), {
      pos: [x, y + 0.04, z],
      scale: [0.6 + rng() * 1.1, 0.45 + rng() * 0.4, 0.6 + rng() * 1.1],
      rot: [rng() * 3, rng() * 3, rng() * 3],
      cast: false,
    }));
  }

  // ---------------------------------------------------------------------------
  // 5. Pondside Japanese Garden Accents (yukimi-doro, rocks, folding stool & sketchbook)
  // ---------------------------------------------------------------------------
  // Low wide-hatted snow-viewing stone lantern (*yukimi-doro*) on west pond bank
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffdf96 });
  const yukimi = new THREE.Group();
  yukimi.position.set(-3.82, 0.04, 7.15);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    yukimi.add(makeMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.38, 6), stoneMat, {
      pos: [Math.cos(a) * 0.18, 0.18, Math.sin(a) * 0.18],
      rot: [Math.sin(a) * 0.24, 0, -Math.cos(a) * 0.24],
      outline: 0.012,
    }));
  }
  yukimi.add(makeMesh(new THREE.CylinderGeometry(0.32, 0.28, 0.1, 6), stoneMat, { pos: [0, 0.38, 0], outline: 0.012 }));
  yukimi.add(makeMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 6), lanternGlowMat, { pos: [0, 0.54, 0], cast: false }));
  yukimi.add(makeMesh(new THREE.ConeGeometry(0.62, 0.26, 6), stoneMat, { pos: [0, 0.74, 0], outline: 0.015 }));
  yukimi.add(makeMesh(new THREE.SphereGeometry(0.09, 7, 6), stoneMat, { pos: [0, 0.90, 0], outline: 0.01 }));
  yukimi.add(makeMesh(new THREE.SphereGeometry(0.22, 6, 5), mossMat, { pos: [0.16, 0.80, -0.08], scale: [1.2, 0.3, 0.9], cast: false }));
  group.add(yukimi);

  // Mossy accent garden boulders flanking the tart shore
  const rocks = [
    [-4.15, 0.18, 7.85, [0.52, 0.34, 0.44]],
    [-3.75, 0.12, 6.45, [0.38, 0.26, 0.34]],
    [3.88,  0.22, 7.05, [0.58, 0.42, 0.48]],
    [4.12,  0.14, 10.65, [0.44, 0.28, 0.38]],
    [-0.95, 0.16, 5.25, [0.48, 0.32, 0.38]],
    [1.35,  0.18, 5.38, [0.52, 0.34, 0.42]],
  ];
  const rGeo = new THREE.DodecahedronGeometry(1, 0);
  for (const [x, y, z, s] of rocks) {
    const m = makeMesh(rGeo, stoneMat, { pos: [x, y, z], scale: s, rot: [rng(), rng() * 3, rng()], outline: 0.014 });
    group.add(m);
    group.add(makeMesh(new THREE.SphereGeometry(0.45, 7, 5), mossMat, {
      pos: [x, y + s[1] * 0.65, z],
      scale: [s[0] * 1.15, s[1] * 0.45, s[2] * 1.05],
      cast: false,
    }));
  }

  // Cute folding wooden stool beside the pond holding an open sketchbook & pencils!
  const stool = new THREE.Group();
  stool.position.set(-3.92, 0.02, 10.68);
  stool.rotation.y = 0.55;
  const sWood = getSolidToon(PALETTE.woodWarm, { rimStrength: 0.2 });
  const canvasSeat = getSolidToon(0xf2e8d4, { rimStrength: 0.16 });
  for (const side of [-1, 1]) {
    stool.add(makeMesh(new THREE.BoxGeometry(0.055, 0.62, 0.055), sWood, { pos: [side * 0.22, 0.28, 0], rot: [0.36, 0, 0], outline: 0.01 }));
    stool.add(makeMesh(new THREE.BoxGeometry(0.055, 0.62, 0.055), sWood, { pos: [side * 0.22, 0.28, 0], rot: [-0.36, 0, 0], outline: 0.01 }));
  }
  stool.add(makeMesh(new THREE.BoxGeometry(0.54, 0.05, 0.42), canvasSeat, { pos: [0, 0.56, 0], outline: 0.012 }));
  // Open sketchbook (two slightly angled cream pages)
  const sbMat = createToonMaterial({ map: textures.easelPainting, rimStrength: 0.14 });
  const pageMat = getSolidToon(0xfbf5e6, { rimStrength: 0.12 });
  stool.add(makeMesh(new THREE.BoxGeometry(0.42, 0.025, 0.30), getSolidToon(0x3a4d66), { pos: [-0.02, 0.60, 0.01], rot: [0, 0.18, 0], outline: 0.008 }));
  stool.add(makeMesh(new THREE.PlaneGeometry(0.19, 0.26), sbMat, { pos: [0.075, 0.618, 0.01], rot: [-Math.PI / 2, 0, 0.18], cast: false }));
  stool.add(makeMesh(new THREE.PlaneGeometry(0.19, 0.26), pageMat, { pos: [-0.115, 0.618, 0.02], rot: [-Math.PI / 2, 0, 0.18], cast: false }));
  // 3 tiny colored pencils resting beside the sketchbook
  const pencilCols = [0xd64528, 0x3b8ac4, 0x45403c];
  pencilCols.forEach((col, i) => {
    stool.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), getSolidToon(col), {
      pos: [0.16, 0.605, -0.04 + i * 0.045],
      rot: [Math.PI / 2, 0, 0.9 + i * 0.18],
      cast: false,
    }));
  });
  group.add(stool);

  // Subtle ambient lamp glow light tinting the yukimi lantern & pond edge
  return {
    group,
    waterUniforms,
    floatingItems,
    limePads,
    lanternGlowMat,
  };
}
