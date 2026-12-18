import * as THREE from 'three';
import {
  POND, ATELIER, TERRACE, createRng, lerp, clamp, smoothstep, sampleStream, getStreamWaterY,
} from './config.js';
import { GLOBAL_UNIFORMS, createToonMaterial } from './toon.js';
import { TEA_STEAM_POS, KETTLE_STEAM_POS } from './buildAtelierInterior.js';
import { LEAF_PILE_POS, SHISHI_TIP_POS } from './buildCourtyard.js';

/**
 * Fully deterministic animation controller driven strictly by absolute time `t` (seconds).
 * Coordinates all ambient life, falling maple (spinning) & ginkgo (fluttering) leaves,
 * stream-carried hero leaf, dynamic pond ripples, gradual leaf accumulation,
 * traveling wind gusts (torii -> atelier), sweeping cloud shadows (dimming atelier so
 * the orrery's constellation stars shine!), periodic orrery planar alignment flare,
 * steam/smoke/dust motes, and all creatures + camera-proximity reactions.
 */
export function createAnimationController(scene, refs, textures) {
  const rng = createRng(1313);
  const fxGroup = new THREE.Group();
  fxGroup.name = 'DynamicFX';
  scene.add(fxGroup);

  // ---------------------------------------------------------------------------
  // 1. Falling Maple (spinning!) & Ginkgo (fluttering side-to-side!) Leaves
  // ---------------------------------------------------------------------------
  const leafCount = 95;
  const leafGeo = new THREE.PlaneGeometry(0.24, 0.24);
  const mMat = createToonMaterial({ map: textures.mapleLeaf, alphaTest: 0.36, side: THREE.DoubleSide, rimStrength: 0.28, translucency: 0.5, translucencyColor: 0xff6224 });
  const gMat = createToonMaterial({ map: textures.ginkgoLeaf, alphaTest: 0.36, side: THREE.DoubleSide, rimStrength: 0.28, translucency: 0.5, translucencyColor: 0xffd63a });
  const mapleInst = new THREE.InstancedMesh(leafGeo, mMat, leafCount);
  const ginkgoInst = new THREE.InstancedMesh(leafGeo, gMat, leafCount);
  mapleInst.castShadow = false;
  ginkgoInst.castShadow = false;
  fxGroup.add(mapleInst, ginkgoInst);

  const mapleSeeds = [];
  const ginkgoSeeds = [];
  const mapleOrigins = [[-10.8, 5.2, 5.1], [-10.9, 5.8, -9.2], [10.8, 5.2, 10.3], [10.6, 5.5, 2.1], [10.8, 7.6, -4.9]];
  for (let i = 0; i < leafCount; i++) {
    const o = mapleOrigins[i % mapleOrigins.length];
    mapleSeeds.push({
      ox: o[0] + (rng() - 0.5) * 3.2,
      oy: o[1] + rng() * 1.4,
      oz: o[2] + (rng() - 0.5) * 3.2,
      dur: 5.5 + rng() * 4.5,
      phase: rng() * 20,
      driftX: (rng() - 0.5) * 2.2 - 0.4,
      driftZ: (rng() - 0.5) * 2.2 + 0.5,
      spin: (rng() < 0.5 ? 1 : -1) * (2.6 + rng() * 2.8),
      gustOnly: i >= 62, // extra burst during gusts!
      scale: 0.78 + rng() * 0.48,
    });
    ginkgoSeeds.push({
      ox: TERRACE.ginkgoX + (rng() - 0.5) * 5.6,
      oy: TERRACE.y + 5.8 + rng() * 3.4,
      oz: TERRACE.ginkgoZ + (rng() - 0.5) * 5.4,
      dur: 6.0 + rng() * 4.5,
      phase: rng() * 20,
      driftX: (rng() - 0.5) * 3.4 - 0.6,
      driftZ: 1.4 + rng() * 3.8, // many drift over courtyard & right into the dessert pond!
      swayFreq: 2.2 + rng() * 1.6,
      swayAmp: 0.55 + rng() * 0.55,
      gustOnly: i >= 52, // lush golden ginkgo leaf-rain during gusts!
      scale: 0.78 + rng() * 0.48,
    });
  }

  // Hero floating red maple leaf drifting continuously down the stream -> under bridge -> into pond!
  const heroStreamLeaf = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), mMat);
  heroStreamLeaf.rotation.x = -Math.PI / 2;
  fxGroup.add(heroStreamLeaf);

  // ---------------------------------------------------------------------------
  // 2. Stylized Cel-Shaded Steam (tea & kettle), Leaf-Pile Smoke & God-Ray Dust Motes
  // ---------------------------------------------------------------------------
  function makePuffEmitter(count, color, size, opacity) {
    const sprites = [];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.puff,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.renderOrder = 7;
      fxGroup.add(sp);
      sprites.push({ sp, mat, phase: i / count, seed: rng() * 6.28, baseSize: size, baseOp: opacity });
    }
    return sprites;
  }
  const teaSteam = makePuffEmitter(6, 0xfffaf2, 0.22, 0.52);
  const kettleSteam = makePuffEmitter(7, 0xffffff, 0.28, 0.58);
  const pileSmoke = makePuffEmitter(10, 0xdde8f2, 0.48, 0.48);

  // Floating warm golden dust motes drifting inside the god rays
  const dustCount = 70;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = [];
  for (let i = 0; i < dustCount; i++) {
    dustSeeds.push({
      x: lerp(-2.8, 3.8, rng()),
      y: lerp(0.8, 9.2, rng()),
      z: lerp(-4.5, 8.2, rng()),
      sp: 0.2 + rng() * 0.45,
      ph: rng() * 6.28,
    });
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: textures.sparkle,
    color: 0xffeaa8,
    size: 0.16,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.renderOrder = 7;
  fxGroup.add(dustPoints);

  // Helper: evaluate spatial gust strength at world (x, z) and time t
  // Period = 28s; gusts fire at t = 22, 50, 78... sweeping from torii (+X,+Z) to atelier (-X,-Z)!
  function evalGust(t) {
    const period = 28.0;
    const local = ((t - 22.0) % period + period) % period;
    const env = local < 6.8 ? Math.sin((local / 6.8) * Math.PI) : 0.0;
    const wave = lerp(-15.5, 16.5, clamp(local / 6.8, 0, 1));
    return { env, wave };
  }
  function localGustAt(gust, x, z) {
    if (gust.env <= 0.001) return 0;
    const coord = -(x * 0.65 + z * 0.76);
    return gust.env * Math.exp(-Math.pow((coord - gust.wave) * 0.19, 2));
  }

  // Combine all swaying props (atelier eaves, shrine shide/chochin/ema, ginkgo shide, dried flowers)
  const allSway = [
    ...refs.atelier.swayingProps,
    ...refs.shrine.swayingProps,
    ...refs.foliage.ginkgoSway,
    ...refs.flowerStall.driedBouquets,
  ];
  const allLanternGlows = [
    ...refs.shrine.lanternGlowMats,
    ...refs.courtyard.lanternGlowMats,
    refs.pond.lanternGlowMat,
  ];

  // Cat wandering waypoints (different routes per 48s cycle!)
  const catWaypointsA = [
    refs.creatures.cat.home.clone(),
    new THREE.Vector3(-7.6, ATELIER.floorY + 0.06, -1.35),
    new THREE.Vector3(-6.2, ATELIER.floorY + 0.04, 0.05),
    new THREE.Vector3(-4.1, ATELIER.floorY + 0.04, 0.10), // peeking out from engawa toward pond!
    new THREE.Vector3(-6.2, ATELIER.floorY + 0.04, 0.05),
    refs.creatures.cat.home.clone(),
  ];
  const catWaypointsB = [
    refs.creatures.cat.home.clone(),
    new THREE.Vector3(-6.75, ATELIER.floorY + 0.06, -0.35),
    new THREE.Vector3(-6.75, 0.16, 2.05), // stepping stone
    new THREE.Vector3(-4.2, 0.06, 5.2),
    new THREE.Vector3(-3.3, 0.06, 7.6), // watching koi at pond edge!
    new THREE.Vector3(-6.75, 0.16, 2.05),
    refs.creatures.cat.home.clone(),
  ];

  const dummy = new THREE.Object3D();
  const cGlowWarm = new THREE.Color(0xffdfa0);
  const cGlowBright = new THREE.Color(0xffb84d);
  const cOrreryCool = new THREE.Color(0x6bd4ff);
  const cOrreryGold = new THREE.Color(0xffe69c);

  /**
   * Advance / evaluate the entire diorama deterministically at absolute time `t`.
   * @param {number} t - Absolute simulation time in seconds
   * @param {THREE.Vector3} camPos - Active camera position (used for subtle proximity reactions in interactive mode)
   * @param {boolean} exportMode - When true, keeps creature proximity reactions deterministic & calm
   */
  function update(t, camPos, exportMode = false) {
    GLOBAL_UNIFORMS.uTime.value = t;

    // 1. Wind gust wave (torii -> atelier)
    const gust = evalGust(t);
    GLOBAL_UNIFORMS.uGustWave.value = gust.wave;
    GLOBAL_UNIFORMS.uGustStrength.value = gust.env;

    // 2. Sweeping cloud shadow (period 44s; sweeps over atelier around t = 34..42 & 75..83!)
    const cPeriod = 44.0;
    const cLocal = ((t - 32.0) % cPeriod + cPeriod) % cPeriod;
    const cActive = cLocal < 11.5 ? Math.sin((cLocal / 11.5) * Math.PI) : 0.0;
    const cloudX = lerp(24.0, -24.0, clamp(cLocal / 11.5, 0, 1));
    const cloudZ = lerp(12.0, -14.0, clamp(cLocal / 11.5, 0, 1));
    GLOBAL_UNIFORMS.uCloudCenter.value.set(cloudX, cloudZ);
    GLOBAL_UNIFORMS.uCloudStrength.value = cActive * 0.92;
    GLOBAL_UNIFORMS.uCausticFactor.value = 1.0 - cActive * 0.72;

    // How strongly is the cloud shading the atelier right now?
    const dAtelierCloud = Math.hypot((ATELIER.cx - cloudX) / 13.5, (ATELIER.cz - cloudZ) / 9.5);
    const atelierShade = clamp((1 - smoothstep(0.4, 1.05, dAtelierCloud)) * cActive, 0, 1);

    // Subtle directional sun dimming & lantern brightening during cloud passage
    if (refs.sunLight) {
      refs.sunLight.intensity = lerp(2.65, 1.15, cActive * 0.85);
    }
    dustMat.opacity = 0.72 * (1 - cActive * 0.78);
    for (const gm of allLanternGlows) {
      gm.color.copy(cGlowWarm).lerp(cGlowBright, cActive * 0.75);
    }

    // 3. Stargazing Orrery: differential brass rings + periodic planar alignment flare (period 20s, peak at 12, 32, 52, 72!)
    const int = refs.interior;
    const alignPeriod = 20.0;
    const aLocal = ((t - 12.0) % alignPeriod + alignPeriod) % alignPeriod;
    // Distance to nearest peak (0)
    const aDist = Math.min(aLocal, alignPeriod - aLocal);
    const alignBlend = Math.exp(-Math.pow(aDist / 1.35, 2)); // 1.0 right at alignment!
    const alignFlare = Math.exp(-Math.pow(aDist / 0.65, 2));

    const ringSpeeds = [[0.42, 0.28], [-0.36, 0.52], [0.58, -0.31], [-0.29, -0.46]];
    int.armillaryRings.forEach((ring, i) => {
      const rxFree = t * ringSpeeds[i][0] + i * 0.9;
      const ryFree = t * ringSpeeds[i][1] + i * 1.4;
      // Smoothly snap all 4 rings cleanly into one glowing coplanar ecliptic plane at alignment peak!
      ring.rotation.x = lerp(rxFree, Math.round(rxFree / (Math.PI * 2)) * Math.PI * 2 + 0.35, alignBlend);
      ring.rotation.y = lerp(ryFree, Math.round(ryFree / (Math.PI * 2)) * Math.PI * 2 + t * 0.25, alignBlend);
    });
    int.orreryUniforms.uAlignFlare.value = alignFlare;
    int.orreryUniforms.uCloudBoost.value = atelierShade;

    int.orbitingPlanets.forEach((op) => {
      op.orbit.rotation.y = op.basePhase + t * op.speed;
    });
    // Drifting luminous stardust motes
    const mp = int.moteGeo.attributes.position;
    for (let i = 0; i < int.moteSeeds.length; i++) {
      const ms = int.moteSeeds[i];
      const a = ms.a + t * ms.sp;
      const rad = ms.r + alignFlare * 0.14;
      mp.setXYZ(i, Math.cos(a) * rad, ms.y + Math.sin(t * 1.3 + ms.bob) * 0.12, Math.sin(a) * rad);
    }
    mp.needsUpdate = true;
    // Expanding sparkle burst ring right after alignment peak!
    const burstAge = aLocal < 2.2 ? aLocal : -1;
    if (burstAge >= 0) {
      const bp = int.burstGeo.attributes.position;
      const rad = 0.42 + burstAge * 0.92;
      for (let i = 0; i < bp.count; i++) {
        const a = (i / bp.count) * Math.PI * 2 + burstAge * 0.6;
        bp.setXYZ(i, Math.cos(a) * rad, Math.sin(a * 3 + burstAge * 2) * 0.10, Math.sin(a) * rad);
      }
      bp.needsUpdate = true;
      int.burstMat.opacity = (1 - burstAge / 2.2) * 0.95;
    } else {
      int.burstMat.opacity = 0;
    }
    // Projected rotating constellation decals & room glow brighten dramatically under clouds & flare!
    int.projMat.opacity = clamp(0.28 + atelierShade * 0.56 + alignFlare * 0.34, 0, 0.95);
    int.projFloor.rotation.z = t * 0.08;
    int.orreryLight.intensity = 2.8 + Math.sin(t * 2.1) * 0.35 + atelierShade * 2.4 + alignFlare * 3.8;
    int.orreryLight.color.copy(cOrreryCool).lerp(cOrreryGold, alignFlare * 0.65);
    int.warmRoomLight.intensity = 1.6 + atelierShade * 1.8;

    // 4. Interior subtle perpetual motions + gust-driven sketch flutter & notebook page flip
    int.fanPivot.rotation.y = t * 1.05;
    int.mobile.rotation.y = t * 0.28;
    int.pendulum.rotation.z = Math.sin(t * 3.14) * 0.22;
    const roomGust = localGustAt(gust, ATELIER.cx, ATELIER.cz);
    int.lantern1.rotation.z = Math.sin(t * 1.5 + 0.3) * (0.03 + roomGust * 0.12);
    int.lantern2.rotation.z = Math.sin(t * 1.35 + 1.9) * (0.03 + roomGust * 0.12);
    int.flutterSketches.forEach((fs) => {
      fs.pivot.rotation.z = Math.max(0, Math.sin(t * 6.5 + fs.phase) * 0.5 + 0.5) * roomGust * 0.42;
    });
    int.notebookPage.rotation.y = -Math.max(0, Math.sin(t * 4.8) * 0.5 + 0.5) * roomGust * 1.15;

    // 5. Shishi-odoshi rocking bamboo water feature (cycle 6.4s: slowly fills -> tips -> knocks stone!)
    const shCycle = (t % 6.4) / 6.4;
    let shAngle = -0.34; // resting tilted up waiting for water
    if (shCycle < 0.72) {
      shAngle = lerp(-0.34, -0.14, Math.pow(shCycle / 0.72, 2.2));
    } else if (shCycle < 0.80) {
      shAngle = lerp(-0.14, 0.52, smoothstep(0.72, 0.80, shCycle)); // tipping & dumping!
    } else if (shCycle < 0.90) {
      shAngle = lerp(0.52, -0.38, smoothstep(0.80, 0.90, shCycle)); // snapping back!
    } else {
      shAngle = -0.34 + Math.sin((shCycle - 0.90) * 62) * 0.04 * (1 - (shCycle - 0.90) / 0.10);
    }
    refs.courtyard.shishiPivot.rotation.z = shAngle;

    // 6. Swaying eaves/shrine props, flower stall bouquets, Inari banners & pampas grass
    for (const sp of allSway) {
      const lg = localGustAt(gust, sp.x, sp.z);
      sp.obj.rotation.z = sp.baseRotZ + Math.sin(t * sp.freq + sp.phase) * sp.amp + lg * sp.amp * sp.gustMult * (0.65 + 0.35 * Math.sin(t * 7.2 + sp.phase));
    }
    const stallGust = localGustAt(gust, -9.15, -0.45);
    for (const bq of refs.flowerStall.bouquets) {
      bq.pivot.rotation.z = Math.sin(t * 1.9 + bq.phase) * (0.03 + stallGust * 0.16);
      bq.pivot.rotation.x = Math.cos(t * 1.6 + bq.phase) * (0.02 + stallGust * 0.08);
    }
    for (const bn of refs.shrine.banners) {
      const lg = localGustAt(gust, bn.x, bn.z);
      bn.obj.rotation.y = Math.sin(t * 2.8 + bn.phase) * (0.14 + lg * 0.55);
    }
    for (const pg of refs.foliage.pampasGroups) {
      const lg = localGustAt(gust, pg.x, pg.z);
      pg.group.rotation.z = Math.sin(t * 1.8 + pg.phase) * 0.06 + lg * 0.38; // bowing gracefully in gust!
    }
    // Pinwheel rack: intermittent gentle spin + domino end-to-end rapid spin when gust hits!
    const rackGust = localGustAt(gust, 4.18, 5.15);
    for (const pw of refs.courtyard.pinwheels) {
      const idleOn = 0.5 + 0.5 * Math.sin(t * 0.45 + pw.phase);
      const waveBurst = gust.env * Math.exp(-Math.pow(((t % 28) - 22.8 - pw.order * 0.22) * 1.1, 2));
      const ang = t * (0.6 + idleOn * pw.speed) + waveBurst * 10.5 + rackGust * 4.0 * Math.sin(t * 5.0 + pw.order);
      pw.rotor.rotation.z = -ang;
    }

    // 7. Drifting background forest mist
    for (const mp of refs.foliage.mistPlanes) {
      mp.mesh.position.x = mp.baseX + Math.sin(t * 0.14 + mp.phase) * 1.25;
      mp.mesh.position.y += 0;
    }

    // 8. Pond floating lime/starfruit bobbing + periodic leaf-drop ripple triggers!
    for (const fi of refs.pond.floatingItems) {
      fi.mesh.position.y = fi.baseY + Math.sin(t * 1.55 + fi.phase) * fi.amp;
      if (!fi.isStepping) {
        fi.mesh.rotation.z = Math.sin(t * 1.1 + fi.phase) * 0.03;
      }
    }
    const rips = refs.pond.waterUniforms.uRipples.value;
    for (let i = 0; i < 4; i++) {
      const rPer = 4.2 + i * 0.9;
      const start = Math.floor((t - i * 1.1) / rPer) * rPer + i * 1.1;
      rips[i].z = start;
    }

    // 9. Falling maple (spinning) & ginkgo (fluttering) leaves + hero stream leaf!
    for (let i = 0; i < leafCount; i++) {
      const ms = mapleSeeds[i];
      if (ms.gustOnly && gust.env < 0.12) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mapleInst.setMatrixAt(i, dummy.matrix);
      } else {
        const u = ((t + ms.phase) % ms.dur) / ms.dur;
        const x = ms.ox + ms.driftX * u - gust.env * u * 1.8;
        const y = lerp(ms.oy, 0.06, u);
        const z = ms.oz + ms.driftZ * u - gust.env * u * 1.2;
        dummy.position.set(x, y, z);
        // Maple leaf spins helicoptor-style!
        dummy.rotation.set(0.45 + u * 2.2, t * ms.spin + ms.phase, 0.35 * Math.sin(t * 3 + i));
        const sc = ms.scale * smoothstep(0, 0.08, u) * smoothstep(1, 0.9, u);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        mapleInst.setMatrixAt(i, dummy.matrix);
      }

      const gs = ginkgoSeeds[i];
      if (gs.gustOnly && gust.env < 0.12) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        ginkgoInst.setMatrixAt(i, dummy.matrix);
      } else {
        const u = ((t + gs.phase) % gs.dur) / gs.dur;
        const sway = Math.sin(t * gs.swayFreq + gs.phase) * gs.swayAmp;
        const x = gs.ox + gs.driftX * u + sway - gust.env * u * 2.2;
        const y = lerp(gs.oy, 0.06, u);
        const z = gs.oz + gs.driftZ * u + Math.cos(t * gs.swayFreq * 0.7 + gs.phase) * 0.28;
        dummy.position.set(x, y, z);
        // Ginkgo leaf glides & rocks side-to-side like a tiny golden boat!
        dummy.rotation.set(Math.cos(t * gs.swayFreq + gs.phase) * 0.65, gs.phase + u * 1.4, Math.sin(t * gs.swayFreq + gs.phase) * 0.85);
        const sc = gs.scale * smoothstep(0, 0.08, u) * smoothstep(1, 0.9, u);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        ginkgoInst.setMatrixAt(i, dummy.matrix);
      }
    }
    mapleInst.instanceMatrix.needsUpdate = true;
    ginkgoInst.instanceMatrix.needsUpdate = true;

    // Hero maple leaf gliding down the stream (11s loop) -> straight into the dessert pond!
    const stU = (t % 11.0) / 11.0;
    const sp = sampleStream(stU);
    heroStreamLeaf.position.set(sp.x + Math.sin(t * 2.2) * 0.08, getStreamWaterY(stU) + 0.03, sp.z);
    heroStreamLeaf.rotation.z = t * 0.85;

    // 10. Steam, smoke & floating god-ray dust motes
    const updatePuffs = (list, origin, height, dur, windLean) => {
      for (const p of list) {
        const u = (t / dur + p.phase) % 1;
        p.sp.position.set(
          origin.x + Math.sin(u * 5.0 + p.seed) * 0.06 - windLean * u * 0.85,
          origin.y + u * height,
          origin.z + Math.cos(u * 4.2 + p.seed) * 0.05 - windLean * u * 0.55
        );
        p.sp.scale.setScalar(p.baseSize * lerp(0.45, 1.45, u));
        p.mat.opacity = p.baseOp * smoothstep(0, 0.22, u) * smoothstep(1, 0.45, u);
      }
    };
    updatePuffs(teaSteam, TEA_STEAM_POS, 0.52, 2.8, roomGust * 0.4);
    updatePuffs(kettleSteam, KETTLE_STEAM_POS, 0.72, 2.4, roomGust * 0.45);
    updatePuffs(pileSmoke, LEAF_PILE_POS, 2.35, 4.2, 0.25 + localGustAt(gust, LEAF_PILE_POS.x, LEAF_PILE_POS.z) * 1.45);

    const dp = dustGeo.attributes.position;
    for (let i = 0; i < dustSeeds.length; i++) {
      const d = dustSeeds[i];
      dp.setXYZ(i, d.x + Math.sin(t * d.sp + d.ph) * 0.35, d.y + Math.cos(t * d.sp * 0.7 + d.ph) * 0.25, d.z + Math.sin(t * d.sp * 0.6) * 0.30);
    }
    dp.needsUpdate = true;

    // 11. Creatures (cat, white fox, sparrows, crow, koi, goldfish, turtle, dragonflies)
    const cr = refs.creatures;
    // Cat: 48s cycle (sleeps curled on cushion for first 28s, then strolls on route A or B!)
    const catCycleIdx = Math.floor(t / 48.0);
    const catLocal = (t % 48.0) / 48.0;
    const catCamDist = (!exportMode && camPos) ? camPos.distanceTo(cr.cat.root.position) : 99;
    const catAlert = catCamDist < 3.6 ? 1 : 0;
    if (catLocal < 0.62) {
      // Cozy nap on indigo cushion (gentle breathing + occasional tail flick; looks up when camera closes in!)
      cr.cat.root.position.copy(cr.cat.home);
      cr.cat.root.rotation.y = 0.55;
      cr.cat.body.scale.set(1.06, 0.84 + Math.sin(t * 2.4) * 0.04, 0.88);
      cr.cat.head.position.set(0.04, catAlert ? 0.26 : 0.16, 0.16);
      cr.cat.head.rotation.x = catAlert ? -0.35 : 0.22;
      cr.cat.head.rotation.y = catAlert ? 0.45 : -0.32;
      cr.cat.tail.rotation.y = Math.sin(t * 1.4) * 0.35;
    } else {
      // Strolling along engawa or down to watch the koi!
      const wpts = catCycleIdx % 2 === 0 ? catWaypointsA : catWaypointsB;
      const walkU = (catLocal - 0.62) / 0.38;
      const segF = walkU * (wpts.length - 1);
      const si = Math.min(Math.floor(segF), wpts.length - 2);
      const su = segF - si;
      cr.cat.root.position.lerpVectors(wpts[si], wpts[si + 1], su);
      const dx = wpts[si + 1].x - wpts[si].x;
      const dz = wpts[si + 1].z - wpts[si].z;
      if (Math.hypot(dx, dz) > 0.01) cr.cat.root.rotation.y = Math.atan2(dx, dz);
      cr.cat.body.scale.set(1, 1, 1);
      cr.cat.head.position.set(0, 0.24, 0.19);
      cr.cat.head.rotation.x = catAlert ? -0.25 : 0;
      cr.cat.head.rotation.y = Math.sin(t * 1.8) * 0.18;
      cr.cat.tail.rotation.x = 0.25 + Math.sin(t * 3.5) * 0.18;
      cr.cat.legs.forEach((leg, li) => {
        leg.rotation.x = Math.sin(t * 8.5 + (li % 2 === 0 ? 0 : Math.PI)) * 0.45;
      });
    }

    // White fox: visits Inari mini-torii periodically (hides gently behind a torii when camera zooms close!)
    const foxCycle = (t % 30.0) / 30.0;
    const foxShow = smoothstep(0.05, 0.18, foxCycle) * smoothstep(0.88, 0.72, foxCycle);
    const foxCamDist = (!exportMode && camPos) ? camPos.distanceTo(cr.fox.home) : 99;
    const foxHide = foxCamDist < 3.4 ? 0.55 : 0;
    cr.fox.root.visible = foxShow > 0.02;
    cr.fox.root.scale.setScalar(0.5 + foxShow * 0.5);
    cr.fox.root.position.set(cr.fox.home.x + foxHide, cr.fox.home.y, cr.fox.home.z - foxHide * 0.6);
    cr.fox.root.rotation.y = -0.58 + Math.sin(t * 0.9) * 0.15;
    cr.fox.head.rotation.y = Math.sin(t * 1.3) * 0.25;
    cr.fox.tail.rotation.z = Math.sin(t * 2.1) * 0.16;

    // Sparrows: perch, hop, sip at chozuya, flutter up when gust or camera approaches!
    cr.sparrows.forEach((spObj, i) => {
      const pIdx = Math.floor((t + spObj.nextShift) / 14.0 + i) % cr.perches.length;
      const base = cr.perches[pIdx];
      const spDist = (!exportMode && camPos) ? camPos.distanceTo(base) : 99;
      const scared = gust.env > 0.45 || spDist < 3.0;
      if (scared) {
        const flyT = t * 1.8 + spObj.phase;
        spObj.root.position.set(base.x + Math.cos(flyT) * 2.4, base.y + 1.6 + Math.sin(flyT * 1.5) * 0.65, base.z + Math.sin(flyT) * 2.4);
        spObj.root.rotation.y = -flyT;
        const flap = Math.sin(t * 26 + i) * 0.75;
        spObj.wL.rotation.z = flap;
        spObj.wR.rotation.z = -flap;
      } else {
        const hop = Math.max(0, Math.sin(t * 5.2 + spObj.phase) - 0.75) * 0.16;
        spObj.root.position.set(base.x, base.y + 0.05 + hop, base.z);
        spObj.root.rotation.y = Math.sin(t * 0.8 + i) * 0.9;
        spObj.wL.rotation.z = 0;
        spObj.wR.rotation.z = 0;
      }
    });

    // Crow gliding calmly across high sky every 36s
    const crowU = (t % 36.0) / 36.0;
    cr.crow.root.visible = crowU < 0.42;
    if (cr.crow.root.visible) {
      const cu = crowU / 0.42;
      cr.crow.root.position.set(lerp(-22, 22, cu), 14.5 + Math.sin(cu * Math.PI) * 1.8, lerp(-8, -15, cu));
      cr.crow.root.rotation.y = Math.PI * 0.52;
      const flap = Math.sin(t * 5.8) * 0.42;
      cr.crow.wL.rotation.z = -flap;
      cr.crow.wR.rotation.z = flap;
    }

    // Koi fish schooling smoothly inside the fruit-tart pond (staying safely inside Z <= 11.72!)
    const pondCamDist = (!exportMode && camPos) ? camPos.distanceTo(new THREE.Vector3(POND.cx, 0, POND.cz)) : 99;
    const koiScatter = pondCamDist < 4.4 ? 0.55 : 0;
    for (const k of cr.koiList) {
      const a = k.phase + t * k.speed;
      let x, z, heading;
      if (k.nearCut) {
        // Gentle figure-8 glide right across the front jelly cutaway cross-section!
        x = Math.sin(a) * Math.min(1.55, k.orbitR);
        z = 11.42 + Math.sin(a * 2) * 0.22;
        const dx = Math.cos(a) * Math.min(1.55, k.orbitR) * k.speed;
        const dz = Math.cos(a * 2) * 0.44 * k.speed;
        heading = Math.atan2(dx, dz);
      } else {
        const r = k.orbitR + koiScatter * 0.35;
        x = k.centerX + Math.cos(a) * r;
        z = Math.min(11.35, k.centerZ + Math.sin(a) * r);
        heading = Math.atan2(-Math.sin(a) * k.speed, Math.cos(a) * k.speed);
      }
      // Keep safely inside inner crust circle
      const d = Math.hypot(x - POND.cx, z - POND.cz);
      if (d > POND.innerR - 0.55) {
        const s = (POND.innerR - 0.55) / d;
        x = POND.cx + (x - POND.cx) * s;
        z = POND.cz + (z - POND.cz) * s;
      }
      k.root.position.set(x, k.depth + Math.sin(t * 2.1 + k.phase) * 0.04, z);
      k.root.rotation.y = heading;
      k.tail.rotation.y = Math.sin(t * 7.8 + k.phase) * 0.42;
    }

    // Goldfish in ceramic pot
    for (const gf of cr.goldfish) {
      const a = gf.phase + t * gf.speed;
      gf.root.position.set(cr.goldfishCenter.x + Math.cos(a) * gf.r, cr.goldfishCenter.y + 0.02, cr.goldfishCenter.z + Math.sin(a) * gf.r);
      gf.root.rotation.y = Math.atan2(-Math.sin(a) * gf.speed, Math.cos(a) * gf.speed);
    }

    // Turtle sunbathing on lime pad #5, occasionally slipping into water & swimming to pad #6!
    const tCycle = (t % 26.0) / 26.0;
    const padA = cr.limePads[5] || cr.limePads[0];
    const padB = cr.limePads[6] || cr.limePads[1] || padA;
    if (padA) {
      if (tCycle < 0.72) {
        cr.turtle.position.set(padA.x, POND.waterY + 0.075, padA.z);
        cr.turtle.rotation.y = 0.65;
      } else if (tCycle < 0.86) {
        const u = (tCycle - 0.72) / 0.14;
        cr.turtle.position.set(lerp(padA.x, padB.x, u), POND.waterY - Math.sin(u * Math.PI) * 0.18, lerp(padA.z, padB.z, u));
        cr.turtle.rotation.y = Math.atan2(padB.x - padA.x, padB.z - padA.z);
      } else {
        const u = (tCycle - 0.86) / 0.14;
        cr.turtle.position.set(lerp(padB.x, padA.x, u), POND.waterY - Math.sin(u * Math.PI) * 0.18, lerp(padB.z, padA.z, u));
        cr.turtle.rotation.y = Math.atan2(padA.x - padB.x, padA.z - padB.z);
      }
    }

    // 3 Red dragonflies darting & briefly perching on lime slices or the shishi-odoshi tip!
    cr.dragonflies.forEach((df, i) => {
      const cycle = ((t + df.phase * 2) % 9.0) / 9.0;
      const perch = i === 2 ? SHISHI_TIP_POS : new THREE.Vector3((cr.limePads[df.padIdx]?.x ?? 0.5), POND.waterY + 0.09, (cr.limePads[df.padIdx]?.z ?? 8.5));
      if (cycle < 0.35 && gust.env < 0.3) {
        df.root.position.copy(perch);
        df.root.rotation.y = 0.8 + i;
        df.wl.rotation.z = 0.1;
        df.wr.rotation.z = -0.1;
      } else {
        const a = t * (1.2 + i * 0.35) + df.phase;
        df.root.position.set(
          perch.x + Math.sin(a) * 1.15,
          perch.y + 0.45 + Math.sin(a * 2.1) * 0.25,
          perch.z + Math.cos(a * 0.85) * 1.05
        );
        df.root.rotation.y = Math.atan2(Math.cos(a) * 1.15, -Math.sin(a * 0.85) * 0.89);
        const flap = Math.sin(t * 48 + i) * 0.45;
        df.wl.rotation.z = flap;
        df.wr.rotation.z = -flap;
      }
    });
  }

  return { update, heroStreamLeaf };
}
