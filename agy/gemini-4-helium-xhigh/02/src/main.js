// Application bootstrap, asset upload, deterministic frame evaluation, autoplay loop, and window.videoExport API.

import { Renderer } from './renderer.js';
import {
  buildFlagship, buildCloseEscort, buildForwardEscort,
  buildBoat, buildPulseTurret, buildCiwsTurret, buildMissile,
} from './fleet_models.js';
import {
  buildAmbientAsteroid, buildFracturedAsteroid, buildDebrisChunk,
} from './asteroids.js';
import {
  buildBridge, buildReactorAtrium, buildHangarDetails, buildOrdnanceCorridor,
} from './interiors.js';
import {
  DURATION, EXPORT_RUNS, SUN_DIR, createFleetLayout,
  getFleetSpeed, getClusterZ, getNextClusterZ, getEngineBoost, getShieldState, getBeamState,
  evalShipPose, evalBoatPose, buildPulseVolleyEvents, buildMissileSalvoEvents, evalMissilePoint,
} from './scene_data.js';
import {
  BeamBatch, ParticleBatch, createSpaceDust, emitSpaceDust,
  emitBridgeHologram, emitReactorVfx, emitCorridorVfx,
} from './vfx.js';
import { evaluateCamera } from './camera.js';
import {
  TAU, clamp, lerp, smoothstep,
  v3add, v3sub, v3scale, v3addScaled, v3cross, v3norm, v3lerp,
  mat4Identity, mat4Multiply, mat4Perspective, mat4LookAt,
  mat4FromTRS, mat4FromForward, mat4FromAxisAngle,
} from './math.js';

// Simple matrix inversion for skybox ray directions (ViewProj -> InvViewProj)
function invertMat4(m) {
  const out = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return mat4Identity(out);
  det = 1 / det;
  out[0]  = ( a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1]  = (-a01 * b11 + a02 * b10 - a03 * b09) * det;
  out[2]  = ( a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3]  = (-a21 * b05 + a22 * b04 - a23 * b03) * det;
  out[4]  = (-a10 * b11 + a12 * b08 - a13 * b07) * det;
  out[5]  = ( a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6]  = (-a30 * b05 + a32 * b02 - a33 * b01) * det;
  out[7]  = ( a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8]  = ( a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9]  = (-a00 * b10 + a01 * b08 - a03 * b06) * det;
  out[10] = ( a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (-a20 * b04 + a21 * b02 - a23 * b00) * det;
  out[12] = (-a10 * b09 + a11 * b07 - a12 * b06) * det;
  out[13] = ( a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (-a30 * b03 + a31 * b01 - a32 * b00) * det;
  out[15] = ( a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

class FleetApp {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.layout = createFleetLayout();
    this.spaceDust = createSpaceDust(440);

    // Pre-build reusable GPU dynamic batches
    this.beams = new BeamBatch(1600);
    this.addP = new ParticleBatch(32000);
    this.alphaP = new ParticleBatch(28000);

    this.buildAssets();

    // Deterministic weapon volley schedules
    this.pulseEvents = buildPulseVolleyEvents(this.flagshipData.pulsePads);
    this.missileEvents = buildMissileSalvoEvents(this.layout.forwardEscorts, this.forwardData.missileBays);

    // Playback / export state
    this.exportMode = false;
    this.activeRun = null;
    this.exportFps = 60;
    this.currentTime = 0;
    this.lastPerf = performance.now();
    this.rafId = 0;

    this.syncSize();
    window.addEventListener('resize', () => this.syncSize());

    // Expose fixed videoExport interface
    this.setupVideoExport();
    // Expose readiness promise/flag cleanly for verification scripts
    this.ready = true;
    window.__sceneReady = true;

    // Start real-time autoplay loop
    this.renderAt(0);
    this.rafId = requestAnimationFrame((now) => this.tick(now));
  }

  buildAssets() {
    const r = this.renderer;
    // Warships & small craft
    this.flagshipData = buildFlagship();
    this.flagshipModel = r.uploadModel(this.flagshipData.mesh);

    this.closeData = buildCloseEscort();
    this.closeModel = r.uploadModel(this.closeData.mesh);

    this.forwardData = buildForwardEscort();
    this.forwardModel = r.uploadModel(this.forwardData.mesh);

    this.boatModel = r.uploadModel(buildBoat().mesh);

    this.pulseData = buildPulseTurret();
    this.pulseModel = r.uploadModel(this.pulseData.mesh);

    this.ciwsData = buildCiwsTurret();
    this.ciwsModel = r.uploadModel(this.ciwsData.mesh);

    this.missileModel = r.uploadModel(buildMissile().mesh);

    // Four monumental interiors
    this.bridgeData = buildBridge();
    this.bridgeModel = r.uploadModel(this.bridgeData.mesh);

    this.reactorData = buildReactorAtrium();
    this.reactorModel = r.uploadModel(this.reactorData.mesh);
    this.reactorRingModels = this.reactorData.rings.map(rg => ({ ...rg, model: r.uploadModel(rg.mesh) }));

    this.hangarData = buildHangarDetails();
    this.hangarModel = r.uploadModel(this.hangarData.mesh);
    this.hangarArmModel = r.uploadModel(this.hangarData.armMesh);

    this.corridorData = buildOrdnanceCorridor();
    this.corridorModel = r.uploadModel(this.corridorData.mesh);
    this.corridorBlockModel = r.uploadModel(this.corridorData.blockMesh);
    this.corridorClampModel = r.uploadModel(this.corridorData.clampMesh);
    this.corridorIrisModel = r.uploadModel(this.corridorData.irisMesh);

    // Pre-fractured multi-chunk hero asteroids (A = Beam split, B = Pulse chipped, C = Missile rupture)
    this.heroA = buildFracturedAsteroid(78, 62, 68, 1011, [
      { seedPt: [-34,  18,  -8], weight: 1.0, bias: [-18,  10, -4], speed: 24, spinAxis: [ 0.2,  1.0,  0.3], spinRate: 0.22 },
      { seedPt: [ 36, -16,  10], weight: 1.0, bias: [ 20, -10,  5], speed: 26, spinAxis: [-0.3,  0.9, -0.2], spinRate: 0.26 },
      { seedPt: [  6,  38,  22], weight: 0.9, bias: [  6,  24, 12], speed: 30, spinAxis: [ 0.8,  0.3, -0.4], spinRate: 0.34, delay: 0.15 },
      { seedPt: [-12, -38, -18], weight: 0.9, bias: [-12, -24, -8], speed: 28, spinAxis: [-0.7,  0.4,  0.5], spinRate: 0.32, delay: 0.12 },
      { seedPt: [ 28,  26, -34], weight: 0.85, bias: [ 18,  14, -22], speed: 34, spinAxis: [ 0.4, -0.8,  0.6], spinRate: 0.40, delay: 0.22 },
      { seedPt: [-30, -12,  32], weight: 0.85, bias: [-18,  -8,  24], speed: 31, spinAxis: [ 0.5,  0.7, -0.5], spinRate: 0.38, delay: 0.2 },
    ], true).map(ch => ({ ...ch, model: r.uploadModel(ch.mesh) }));

    this.heroB = buildFracturedAsteroid(60, 48, 56, 2027, [
      { seedPt: [  0,   0,   0], weight: 0.65, bias: [  0,   0,  0], speed: 3,  spinAxis: [0.1, 1.0, 0.2], spinRate: 0.04 },
      { seedPt: [ 36,  16, -24], weight: 1.15, bias: [ 28,  12, -14], speed: 22, spinAxis: [0.8, 0.4, -0.2], spinRate: 0.44, delay: 0.2 },
      { seedPt: [ 24, -26, -28], weight: 1.10, bias: [ 18, -20, -18], speed: 24, spinAxis: [-0.5, 0.9, 0.3], spinRate: 0.48, delay: 0.9 },
      { seedPt: [-24,  28, -26], weight: 1.10, bias: [-16,  22, -16], speed: 20, spinAxis: [0.3, -0.7, 0.6], spinRate: 0.42, delay: 1.5 },
      { seedPt: [ 38, -10,  22], weight: 1.15, bias: [ 26,  -6,  16], speed: 26, spinAxis: [-0.7, 0.2, 0.7], spinRate: 0.52, delay: 2.1 },
    ], false).map(ch => ({ ...ch, model: r.uploadModel(ch.mesh) }));

    this.heroC = buildFracturedAsteroid(70, 56, 64, 3049, [
      { seedPt: [-32,  24,  18], weight: 1.0, bias: [-22,  16,  14], speed: 34, spinAxis: [ 0.5,  0.8, -0.3], spinRate: 0.42 },
      { seedPt: [ 34,  20, -16], weight: 1.0, bias: [ 24,  14, -12], speed: 36, spinAxis: [-0.6,  0.7,  0.4], spinRate: 0.46 },
      { seedPt: [-28, -26, -22], weight: 1.0, bias: [-20, -18, -16], speed: 32, spinAxis: [ 0.8, -0.4,  0.5], spinRate: 0.38 },
      { seedPt: [ 30, -24,  26], weight: 1.0, bias: [ 22, -18,  20], speed: 38, spinAxis: [-0.4, -0.6,  0.7], spinRate: 0.52 },
      { seedPt: [  0,  34, -30], weight: 0.9, bias: [  2,  28, -24], speed: 40, spinAxis: [ 0.9,  0.1,  0.4], spinRate: 0.56 },
      { seedPt: [  4, -12,  36], weight: 0.9, bias: [  4, -10,  28], speed: 35, spinAxis: [-0.3,  0.9, -0.5], spinRate: 0.44 },
    ], true).map(ch => ({ ...ch, model: r.uploadModel(ch.mesh) }));

    // Ambient rock variants & small tumbling debris variants
    this.ambModels = [
      r.uploadModel(buildAmbientAsteroid(48, 38, 44, 4111, true).mesh),
      r.uploadModel(buildAmbientAsteroid(42, 34, 38, 5223, false).mesh),
      r.uploadModel(buildAmbientAsteroid(32, 26, 30, 6337, false).mesh),
    ];
    this.debrisModels = [
      r.uploadModel(buildDebrisChunk(4.5, 7011).mesh),
      r.uploadModel(buildDebrisChunk(6.2, 7023).mesh),
      r.uploadModel(buildDebrisChunk(3.2, 7039).mesh),
    ];
  }

  syncSize() {
    const w = Math.max(2, Math.min(3840, Math.round(window.innerWidth * (window.devicePixelRatio || 1))));
    const h = Math.max(2, Math.min(2160, Math.round(window.innerHeight * (window.devicePixelRatio || 1))));
    this.renderer.resize(w, h);
  }

  setupVideoExport() {
    window.videoExport = {
      runs: EXPORT_RUNS.map(r => r.id),
      begin: async (runId, opts = {}) => {
        const run = EXPORT_RUNS.find(r => r.id === runId);
        if (!run) throw new Error(`Unknown runId: ${runId}`);
        this.exportMode = true;
        this.activeRun = run;
        this.exportFps = opts.fps || 60;
        const frames = Math.round((run.end - run.start) * this.exportFps);
        this.syncSize();
        return { frames };
      },
      frame: async (i) => {
        if (!this.activeRun) throw new Error('videoExport.begin() must be called before frame()');
        const t = this.activeRun.start + i / this.exportFps;
        this.currentTime = ((t % DURATION) + DURATION) % DURATION;
        this.renderAt(this.currentTime);
        this.renderer.gl.finish();
      },
      end: () => {
        this.exportMode = false;
        this.activeRun = null;
        this.lastPerf = performance.now();
      },
    };
  }

  tick(now) {
    if (!this.exportMode) {
      const dt = Math.min(0.1, (now - this.lastPerf) / 1000);
      this.lastPerf = now;
      this.currentTime = (this.currentTime + dt) % DURATION;
      this.renderAt(this.currentTime);
    }
    this.rafId = requestAnimationFrame((n) => this.tick(n));
  }

  _buildExteriorWorld(t, camPos, camRight, camUp, options = {}) {
    const drawList = [];
    const lights = [];
    const shieldsMat = [];
    const shieldsState = [];
    this.beams.reset();
    this.addP.reset();
    this.alphaP.reset();

    const engineBoost = getEngineBoost(t);
    const fleetSpeed = getFleetSpeed(t);
    const clusterZ = getClusterZ(t);
    const nextClusterZ = getNextClusterZ(t);
    const beamState = getBeamState(t);

    // Subtle integrated forward travel distance for dust streak parallax (smooth!)
    const travelZ = t * 110.0 + (t > 69 ? (t - 69) * (t - 69) * 18.0 : 0) + (t < 5 ? (5 - t) * (5 - t) * 8.0 : 0);
    emitSpaceDust(this.spaceDust, this.addP, camPos, travelZ, fleetSpeed, t);

    // ---- FLAGSHIP ----
    const fsShield = getShieldState(t, 0);
    const fsMat = mat4Identity();
    drawList.push({
      model: this.flagshipModel,
      matrix: fsMat,
      state: [fsShield.alpha, fsShield.wavePos, engineBoost, 0],
      castShadow: true,
    });
    // Hangar interior details sit EXACTLY inside flagship's real carved starboard wing pocket!
    drawList.push({
      model: this.hangarModel,
      matrix: fsMat,
      state: [0, 0, 1, 0],
      castShadow: false,
      override: { emissiveScale: 1.15 },
    });
    // Movable abstract gantry maintenance clamp arms inside hangar
    const armMats = new Float32Array(this.hangarData.armRails.length * 16);
    const armStates = new Float32Array(this.hangarData.armRails.length * 4);
    for (let i = 0; i < this.hangarData.armRails.length; i++) {
      const rl = this.hangarData.armRails[i];
      const slideX = rl.cx + Math.sin(t * 0.65 + rl.phase) * 20;
      const m = mat4FromTRS([slideX, rl.y + 4, rl.z], 0, 0, 0, 1);
      armMats.set(m, i * 16);
      armStates.set([0, 0, 1, 0], i * 4);
    }
    drawList.push({
      model: this.hangarArmModel,
      instances: { matrices: armMats, states: armStates, count: this.hangarData.armRails.length },
      castShadow: false,
    });

    // Flagship warm internal hangar bounce lights (visible both inside bay & peeking out mouth/slits!)
    if (options.inHangar) {
      lights.push({ pos: [-99, 8, -140], radius: 190, color: [1.0, 0.72, 0.36], intensity: 2.2 });
      lights.push({ pos: [-99, 6,  -20], radius: 190, color: [0.45, 0.85, 1.0], intensity: 1.6 });
      lights.push({ pos: [-99, 10, 115], radius: 220, color: [1.0, 0.86, 0.65], intensity: 2.4 });
      lights.push({ pos: [-99, 4, -205], radius: 160, color: [1.0, 0.58, 0.22], intensity: 2.4 });
    } else {
      // Soft stern propulsion glow bouncing off retreating armor shelves
      lights.push({ pos: [0, 0, -565], radius: 340, color: [1.0, 0.58, 0.18], intensity: 1.6 * engineBoost });
    }

    // Flagship shield shell
    if (fsShield.alpha > 0.008) {
      const [sx, sy, sz] = this.flagshipData.shieldScale;
      const sm = mat4FromTRS([0, 12, -10], 0, 0, 0, [sx, sy, sz]);
      shieldsMat.push(sm);
      shieldsState.push([fsShield.alpha, fsShield.wavePos * 2 - 1, 1.0, 0.0]);
    }

    // Flagship Engine Plumes (10 sculpted nozzles!)
    const emitPlumes = (shipPos, shipMat, nozzles, boost, seedOff) => {
      for (let i = 0; i < nozzles.length; i++) {
        const nz = nozzles[i];
        const p0 = [
          shipMat[0] * nz.pos[0] + shipMat[4] * nz.pos[1] + shipMat[8] * nz.pos[2] + shipMat[12],
          shipMat[1] * nz.pos[0] + shipMat[5] * nz.pos[1] + shipMat[9] * nz.pos[2] + shipMat[13],
          shipMat[2] * nz.pos[0] + shipMat[6] * nz.pos[1] + shipMat[10] * nz.pos[2] + shipMat[14],
        ];
        // Rearward direction (-local Z)
        const dirBack = [-shipMat[8], -shipMat[9], -shipMat[10]];
        const len = nz.r * (4.2 + boost * 5.6);
        const p1 = v3addScaled(p0, dirBack, len);
        const pMid = v3addScaled(p0, dirBack, len * 0.42);
        // Outer golden-amber translucent cone + bright inner cream-white core!
        this.beams.add(p0, p1, nz.r * (0.95 + boost * 0.18), [1.0, 0.48, 0.12], 0.82 * Math.min(boost, 1.8), 1, seedOff + i * 0.7);
        this.beams.add(p0, pMid, nz.r * 0.56, [1.0, 0.88, 0.56], 1.15 * Math.min(boost, 2.0), 1, seedOff + i * 1.1);
        this.addP.addBillboard(p0, nz.r * (1.8 + boost * 0.6), camRight, camUp, [1.0, 0.68, 0.28], 0.36 * Math.min(boost, 1.9), 0);
      }
    };
    emitPlumes([0, 0, 0], fsMat, this.flagshipData.nozzles, engineBoost, 0);

    // ---- FLAGSHIP PULSE TURRETS (14 turrets: 8 solid, 6 hovering!) ----
    const heroBPos = [this.layout.heroes.B.pos[0], this.layout.heroes.B.pos[1], clusterZ + this.layout.heroes.B.pos[2]];
    const ptCount = this.flagshipData.pulsePads.length;
    const ptMats = new Float32Array(ptCount * 16);
    const ptStates = new Float32Array(ptCount * 4);
    for (let i = 0; i < ptCount; i++) {
      const pad = this.flagshipData.pulsePads[i];
      const hoverY = pad.hover ? Math.sin(t * 2.1 + i * 1.3) * 3.0 : 0;
      const tPos = [pad.x, pad.y + hoverY, pad.z];
      const aimWeight = smoothstep(50.5, 52.6, t) * (1 - smoothstep(61.5, 65.5, t));
      const aimDir = v3lerp([0, 0, 1], v3norm(v3sub(heroBPos, tPos)), aimWeight);
      const tm = mat4FromForward(tPos, aimDir, [0, 1, 0], 1);
      ptMats.set(tm, i * 16);
      ptStates.set([fsShield.alpha, fsShield.wavePos, 1, 0], i * 4);
      if (pad.hover) {
        // Subtle cyan stabilizer thruster glow under floating turret
        this.addP.addBillboard([tPos[0], tPos[1] - 4, tPos[2]], 11, camRight, camUp, [0.3, 0.85, 1.0], 0.45, 0);
      }
    }
    drawList.push({
      model: this.pulseModel,
      instances: { matrices: ptMats, states: ptStates, count: ptCount },
      castShadow: false,
    });

    // ---- CLOSE ESCORTS (16) + 96 CIWS TURRETS ----
    const ceCount = this.layout.closeEscorts.length;
    const ceMats = new Float32Array(ceCount * 16);
    const ceStates = new Float32Array(ceCount * 4);
    const cePosList = [];
    const ciwsCount = ceCount * this.closeData.ciwsPads.length;
    const ciwsMats = new Float32Array(ciwsCount * 16);
    const ciwsStates = new Float32Array(ciwsCount * 4);
    let ciwsIdx = 0;
    const ciwsTargets = this.layout.ambRocks.filter(r => r.ciwsTarget);

    for (let i = 0; i < ceCount; i++) {
      const s = this.layout.closeEscorts[i];
      const pose = evalShipPose(s, t);
      cePosList.push(pose.pos);
      const sm = mat4FromTRS(pose.pos, pose.yaw, pose.pitch, pose.roll, 1);
      const sh = getShieldState(t, s.shieldDelay);
      ceMats.set(sm, i * 16);
      ceStates.set([sh.alpha, sh.wavePos, engineBoost, 0], i * 4);
      emitPlumes(pose.pos, sm, this.closeData.nozzles, engineBoost, i * 3.1);
      if (sh.alpha > 0.008) {
        const [sx, sy, sz] = this.closeData.shieldScale;
        shieldsMat.push(mat4FromTRS(pose.pos, pose.yaw, pose.pitch, pose.roll, [sx, sy, sz]));
        shieldsState.push([sh.alpha, sh.wavePos * 2 - 1, 1.0, s.seed * 0.1]);
      }

      // Close Escort CIWS rapid-fire turrets & dashed tracer streams!
      const tgtRock = ciwsTargets[i % ciwsTargets.length];
      const tgtWorld = [tgtRock.pos[0], tgtRock.pos[1], clusterZ + tgtRock.pos[2]];
      for (let p = 0; p < this.closeData.ciwsPads.length; p++) {
        const cp = this.closeData.ciwsPads[p];
        const cpWorld = [
          sm[0] * cp.x + sm[4] * cp.y + sm[8] * cp.z + sm[12],
          sm[1] * cp.x + sm[5] * cp.y + sm[9] * cp.z + sm[13],
          sm[2] * cp.x + sm[6] * cp.y + sm[10] * cp.z + sm[14],
        ];
        const activeFire = t > 54.8 && t < 61.8 && i < 8;
        const aimDir = activeFire ? v3norm(v3sub(tgtWorld, cpWorld)) : [0, 0, 1];
        const cm = mat4FromForward(cpWorld, aimDir, [0, 1, 0], 1);
        ciwsMats.set(cm, ciwsIdx * 16);
        ciwsStates.set([sh.alpha, sh.wavePos, 1, 0], ciwsIdx * 4);
        ciwsIdx++;

        // Rapid staccato CIWS bursts (distinct spaced glowing dashes!)
        if (activeFire && p < 3) {
          const burstCycle = (t - 54.8 + i * 0.37 + p * 0.21) % 1.45;
          if (burstCycle < 0.72) {
            const muzzle = v3addScaled(cpWorld, aimDir, 13);
            const dist = Math.hypot(tgtWorld[0] - muzzle[0], tgtWorld[1] - muzzle[1], tgtWorld[2] - muzzle[2]);
            // Alternate flash pop at barrel mouth
            const flashPhase = (t * 26.0 + p * 1.5 + i) % 1.0;
            if (flashPhase < 0.45) {
              this.addP.addBillboard(muzzle, 6.5, camRight, camUp, [1.0, 0.85, 0.46], 0.9, 3);
            }
            // Emit 4 tightly spaced rapid dashed tracer streaks racing toward rock
            for (let d = 0; d < 4; d++) {
              const frac = ((t * 3.8 + d * 0.24 + i * 0.13 + p * 0.08) % 1.0);
              const u0 = frac * 0.94;
              const u1 = Math.min(1.0, u0 + 0.065);
              const dp0 = v3lerp(muzzle, tgtWorld, u0);
              const dp1 = v3lerp(muzzle, tgtWorld, u1);
              this.beams.add(dp0, dp1, 0.85, [1.0, 0.84, 0.42], 1.15, 3, d);
              if (u1 > 0.96) {
                this.addP.addBillboard(tgtWorld, 11.0, camRight, camUp, [1.0, 0.72, 0.32], 0.85, 0);
              }
            }
            if (dist > 50 && burstCycle > 0.25 && burstCycle < 0.32) {
              lights.push({ pos: muzzle, radius: 95, color: [1.0, 0.72, 0.32], intensity: 0.9 });
            }
          }
        }
      }
    }
    drawList.push({
      model: this.closeModel,
      instances: { matrices: ceMats, states: ceStates, count: ceCount },
      castShadow: true,
    });
    drawList.push({
      model: this.ciwsModel,
      instances: { matrices: ciwsMats, states: ciwsStates, count: ciwsIdx },
      castShadow: false,
    });

    // ---- FORWARD ESCORTS (18) ----
    const feCount = this.layout.forwardEscorts.length;
    const feMats = new Float32Array(feCount * 16);
    const feStates = new Float32Array(feCount * 4);
    const fePosList = [];
    for (let i = 0; i < feCount; i++) {
      const s = this.layout.forwardEscorts[i];
      const pose = evalShipPose(s, t);
      fePosList.push(pose.pos);
      const sm = mat4FromTRS(pose.pos, pose.yaw, pose.pitch, pose.roll, 1);
      const sh = getShieldState(t, s.shieldDelay);
      feMats.set(sm, i * 16);
      feStates.set([sh.alpha, sh.wavePos, engineBoost, 0], i * 4);
      emitPlumes(pose.pos, sm, this.forwardData.nozzles, engineBoost, 40 + i * 2.3);
      if (sh.alpha > 0.008) {
        const [sx, sy, sz] = this.forwardData.shieldScale;
        shieldsMat.push(mat4FromTRS(pose.pos, pose.yaw, pose.pitch, pose.roll, [sx, sy, sz]));
        shieldsState.push([sh.alpha, sh.wavePos * 2 - 1, 1.0, s.seed * 0.1]);
      }
    }
    drawList.push({
      model: this.forwardModel,
      instances: { matrices: feMats, states: feStates, count: feCount },
      castShadow: true,
    });

    // ---- DART BOATS (6 parked in hangar + 10 actively flying around flagship!) ----
    const totalBoats = this.hangarData.parkedBoats.length + this.layout.boatDefs.length;
    const bMats = new Float32Array(totalBoats * 16);
    const bStates = new Float32Array(totalBoats * 4);
    let bIdx = 0;
    for (const pb of this.hangarData.parkedBoats) {
      bMats.set(mat4FromTRS(pb.pos, pb.yaw, 0, 0, 1), bIdx * 16);
      bStates.set([0, 0, 0.7, 0], bIdx * 4);
      bIdx++;
    }
    for (let i = 0; i < this.layout.boatDefs.length; i++) {
      const bp = evalBoatPose(this.layout.boatDefs[i], t);
      const bm = mat4FromForward(bp.pos, bp.fwd, [Math.sin(bp.bank), Math.cos(bp.bank), 0], 1);
      bMats.set(bm, bIdx * 16);
      bStates.set([0, 0, 1.2, 0], bIdx * 4);
      bIdx++;
      // Tiny glowing twin exhaust tails
      const pRear = v3addScaled(bp.pos, bp.fwd, -13);
      this.beams.add(pRear, v3addScaled(pRear, bp.fwd, -18), 1.6, [1.0, 0.62, 0.2], 0.95, 1, i);
      this.addP.addBillboard(pRear, 4.2, camRight, camUp, [1.0, 0.76, 0.34], 0.55, 0);
    }
    drawList.push({
      model: this.boatModel,
      instances: { matrices: bMats, states: bStates, count: totalBoats },
      castShadow: false,
    });

    // ---- WEAPON 1: FLAGSHIP SPINAL BEAM CANNON ----
    const muzzle = this.flagshipData.beamMuzzle;
    const heroAPos = [this.layout.heroes.A.pos[0], this.layout.heroes.A.pos[1], clusterZ + this.layout.heroes.A.pos[2]];
    if (beamState.muzzleCharge > 0.01) {
      const c = beamState.muzzleCharge;
      this.addP.addBillboard(muzzle, 18 + c * 42, camRight, camUp, [1.0, 0.72, 0.26], c * 0.9, 0);
      this.addP.addBillboard(muzzle, 14 + c * 52, camRight, camUp, [1.0, 0.92, 0.66], c * 0.85, 3);
      // Contracting charge ring
      this.addP.addBillboard(muzzle, 95 * (1 - c * 0.68), camRight, camUp, [1.0, 0.78, 0.34], c * 0.75, 1);
      lights.push({ pos: muzzle, radius: 380, color: [1.0, 0.64, 0.2], intensity: c * 3.8 });
    }
    if (beamState.active > 0.01) {
      const pStart = v3lerp(muzzle, heroAPos, beamState.tail);
      const pEnd = v3lerp(muzzle, heroAPos, beamState.head);
      const rad = (7.2 + beamState.pulse * 2.2) * Math.min(1, beamState.active * 2.2);
      // Inner razor white-gold core + middle amber plasma + outer turbulent halo sheath!
      this.beams.add(pStart, pEnd, rad * 0.48, [1.0, 0.96, 0.84], 2.2 * beamState.active, 0, t * 4);
      this.beams.add(pStart, pEnd, rad * 1.15, [1.0, 0.56, 0.14], 1.15 * beamState.active, 0, t * 3);
      this.beams.add(pStart, pEnd, rad * 2.25, [1.0, 0.36, 0.08], 0.42 * beamState.active, 0, -t * 2);
      // Muzzle shock ring & star flare
      this.addP.addBillboard(muzzle, 52 * beamState.pulse, camRight, camUp, [1.0, 0.88, 0.52], beamState.active * 0.95, 3);
      this.addP.addBillboard(v3addScaled(muzzle, v3norm(v3sub(heroAPos, muzzle)), 35), 48 * beamState.pulse, camRight, camUp, [1.0, 0.76, 0.34], beamState.active * 0.65, 1);
      lights.push({ pos: v3add(muzzle, [0, 0, 20]), radius: 460, color: [1.0, 0.68, 0.24], intensity: 4.5 * beamState.active });
      lights.push({ pos: v3lerp(muzzle, heroAPos, 0.5), radius: 520, color: [1.0, 0.58, 0.18], intensity: 2.2 * beamState.active });
    }
    if (beamState.impactGlow > 0.01) {
      const ig = beamState.impactGlow;
      const impactPt = [heroAPos[0], heroAPos[1], heroAPos[2] - 58];
      this.addP.addBillboard(impactPt, 68 * ig + 24 * Math.sin(t * 21), camRight, camUp, [1.0, 0.58, 0.18], ig * 0.95, 0);
      this.addP.addBillboard(impactPt, 84 * ig, camRight, camUp, [1.0, 0.90, 0.62], ig * 0.88, 3);
      const ringAge = clamp((t - 53.65) / 1.4, 0, 1);
      if (ringAge > 0 && ringAge < 1) {
        this.addP.addBillboard(impactPt, 24 + ringAge * 135, camRight, camUp, [1.0, 0.68, 0.28], (1 - ringAge) * 0.8, 1);
      }
      lights.push({ pos: impactPt, radius: 520, color: [1.0, 0.52, 0.14], intensity: 5.2 * ig });
    }

    // ---- WEAPON 2: STAGGERED PULSE TURRET ENERGY BOLTS ----
    for (const ev of this.pulseEvents) {
      const age = t - ev.fireT;
      if (age < -0.05 || age > ev.flightTime + 0.65) continue;
      const tgt = [ev.targetClusterOff[0], ev.targetClusterOff[1], clusterZ + ev.targetClusterOff[2]];
      if (age >= -0.05 && age < 0.14) {
        const mf = 1 - Math.abs(age - 0.03) / 0.14;
        this.addP.addBillboard(ev.muzzleLocal, 14 * mf, camRight, camUp, [1.0, 0.86, 0.48], mf * 0.9, 3);
        if (lights.length < 10) lights.push({ pos: ev.muzzleLocal, radius: 130, color: [1.0, 0.68, 0.28], intensity: mf * 1.6 });
      }
      if (age >= 0 && age <= ev.flightTime) {
        const u = age / ev.flightTime;
        const pHead = v3lerp(ev.muzzleLocal, tgt, u);
        const pTail = v3lerp(ev.muzzleLocal, tgt, Math.max(0, u - 0.13));
        this.beams.add(pTail, pHead, 3.8, [1.0, 0.66, 0.22], 1.45, 2, ev.turretIdx);
        this.beams.add(pTail, pHead, 1.8, [1.0, 0.96, 0.82], 1.8, 2, ev.turretIdx);
      } else if (age > ev.flightTime) {
        const ia = (age - ev.flightTime) / 0.65;
        this.addP.addBillboard(tgt, 16 + ia * 34, camRight, camUp, [1.0, 0.58, 0.18], (1 - ia) * 0.9, 0);
        this.addP.addBillboard(tgt, 12 + ia * 26, camRight, camUp, [1.0, 0.90, 0.62], (1 - ia) * 0.85, 3);
        if (ia < 0.35 && lights.length < 11) {
          lights.push({ pos: tgt, radius: 240, color: [1.0, 0.55, 0.18], intensity: (1 - ia * 2.8) * 2.8 });
        }
      }
    }

    // ---- WEAPON 4: FORWARD ESCORT VOXEL MISSILES & LINGERING CURVED RIBBON TRAILS! ----
    const mMats = [];
    const mStates = [];
    const heroCPos = [this.layout.heroes.C.pos[0], this.layout.heroes.C.pos[1], clusterZ + this.layout.heroes.C.pos[2]];
    for (const ev of this.missileEvents) {
      const age = t - ev.launchT;
      if (age < 0 || age > ev.flightT + 3.2) continue;
      const shipPos = fePosList[ev.shipIdx];
      const hitT = ev.launchT + ev.flightT;
      // Draw physical voxel missile while in flight
      if (age <= ev.flightT) {
        const mp = evalMissilePoint(ev, shipPos, clusterZ, t);
        mMats.push(mat4FromForward(mp.pos, mp.fwd, [0, 1, 0], 1));
        mStates.push([0, 0, mp.burning ? 1.8 : 0.6, 0]);
        if (mp.burning) {
          this.addP.addBillboard(v3addScaled(mp.pos, mp.fwd, -7.5), 7.5, camRight, camUp, [1.0, 0.72, 0.28], 0.88, 0);
        }
      } else {
        // Detonation flash blooms along surface cracks!
        const dAge = t - hitT;
        if (dAge < 1.1) {
          const hp = [ev.targetClusterOff[0], ev.targetClusterOff[1], clusterZ + ev.targetClusterOff[2]];
          const fade = 1 - dAge / 1.1;
          this.addP.addBillboard(hp, 18 + dAge * 52, camRight, camUp, [1.0, 0.56, 0.16], fade * 0.85, 0);
          this.addP.addBillboard(hp, 12 + dAge * 26, camRight, camUp, [1.0, 0.90, 0.62], fade * 0.72, 3);
        }
      }

      // Continuous analytical curved ribbon smoke & plasma trail (lingers ~2.8s after impact!)
      const trailFade = age <= ev.flightT ? 1.0 : clamp(1.0 - (age - ev.flightT) / 3.0, 0, 1);
      const tHead = Math.min(t, hitT);
      const tTail = Math.max(ev.launchT + 0.15, tHead - 2.2);
      if (tHead > tTail + 0.05 && trailFade > 0.02) {
        const segs = 12;
        let prevPt = null;
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const ts = lerp(tTail, tHead, frac);
          const pt = evalMissilePoint(ev, shipPos, clusterZ, ts).pos;
          if (prevPt) {
            const w = lerp(6.8, 2.0, frac);
            const smokeAlpha = (0.10 + frac * 0.30) * trailFade;
            this.alphaP.addLine(prevPt, pt, w, camPos, [0.76, 0.70, 0.66], smokeAlpha * 0.72, [0.95, 0.86, 0.72], smokeAlpha, 2);
            if (frac > 0.62 && age <= ev.flightT) {
              this.addP.addLine(prevPt, pt, w * 0.42, camPos, [1.0, 0.62, 0.20], (frac - 0.62) * 1.9, [1.0, 0.86, 0.48], (frac - 0.62) * 2.3, 2);
            }
          }
          prevPt = pt;
        }
      }
    }
    if (mMats.length > 0) {
      const mm = new Float32Array(mMats.length * 16);
      const ms = new Float32Array(mMats.length * 4);
      for (let i = 0; i < mMats.length; i++) {
        mm.set(mMats[i], i * 16);
        ms.set(mStates[i], i * 4);
      }
      drawList.push({
        model: this.missileModel,
        instances: { matrices: mm, states: ms, count: mMats.length },
        castShadow: false,
      });
    }

    // Delayed colossal Hero Asteroid C rupture flash & expanding shock ring!
    if (t > 60.9 && t < 64.5) {
      const ageC = t - 61.1;
      if (ageC >= 0) {
        const f = clamp(1 - ageC / 2.2, 0, 1);
        this.addP.addBillboard(heroCPos, 38 + ageC * 72, camRight, camUp, [1.0, 0.50, 0.14], f * f * 0.58, 0);
        this.addP.addBillboard(heroCPos, 30 + ageC * 145, camRight, camUp, [1.0, 0.72, 0.30], f * 0.65, 1);
        lights.push({ pos: heroCPos, radius: 480, color: [1.0, 0.52, 0.14], intensity: 3.1 * f });
      }
    }

    // ---- ASTEROIDS: CURRENT CLUSTER (intact -> fractured -> swept aft!) + NEXT INTACT CLUSTER (seamless loop!) ----
    const emitHeroChunks = (chunks, basePos, splitT, scorchStart, scorchEnd) => {
      const scorch = smoothstep(scorchStart, splitT, t) * (1 - smoothstep(splitT + 1.5, scorchEnd, t));
      for (const ch of chunks) {
        const dtSplit = Math.max(0, t - (splitT + ch.delay));
        // Ease separation smoothly then drift steadily through deep space!
        const disp = dtSplit * ch.speed * (1.0 - 0.18 * smoothstep(2.0, 12.0, dtSplit));
        const pos = [
          basePos[0] + ch.restOffset[0] + ch.driftDir[0] * disp,
          basePos[1] + ch.restOffset[1] + ch.driftDir[1] * disp,
          basePos[2] + ch.restOffset[2] + ch.driftDir[2] * disp,
        ];
        const m = dtSplit > 0 ? mat4FromAxisAngle(pos, ch.spinAxis, dtSplit * ch.spinRate, 1) : mat4FromTRS(pos, 0, 0, 0, 1);
        drawList.push({
          model: ch.model,
          matrix: m,
          state: [0, 0, 1, scorch * 1.45],
          castShadow: true,
        });
      }
    };

    // Current cluster (breaks apart during battle!)
    emitHeroChunks(this.heroA, [this.layout.heroes.A.pos[0], this.layout.heroes.A.pos[1], clusterZ + this.layout.heroes.A.pos[2]], this.layout.heroes.A.splitT, 53.6, 69.0);
    emitHeroChunks(this.heroB, [this.layout.heroes.B.pos[0], this.layout.heroes.B.pos[1], clusterZ + this.layout.heroes.B.pos[2]], this.layout.heroes.B.splitT, 53.3, 67.0);
    emitHeroChunks(this.heroC, [this.layout.heroes.C.pos[0], this.layout.heroes.C.pos[1], clusterZ + this.layout.heroes.C.pos[2]], this.layout.heroes.C.splitT, 59.1, 71.0);

    // Next fresh intact cluster emerging far ahead (so t=76 seamlessly matches t=0 with NO popping reset!)
    if (nextClusterZ < 3200) {
      emitHeroChunks(this.heroA, [this.layout.heroes.A.pos[0], this.layout.heroes.A.pos[1], nextClusterZ + this.layout.heroes.A.pos[2]], 999, 999, 999);
      emitHeroChunks(this.heroB, [this.layout.heroes.B.pos[0], this.layout.heroes.B.pos[1], nextClusterZ + this.layout.heroes.B.pos[2]], 999, 999, 999);
      emitHeroChunks(this.heroC, [this.layout.heroes.C.pos[0], this.layout.heroes.C.pos[1], nextClusterZ + this.layout.heroes.C.pos[2]], 999, 999, 999);
    }

    // Ambient flanking rocks (both clusters)
    for (const cz of [clusterZ, nextClusterZ]) {
      if (cz > 3200 || cz < -1800) continue;
      for (const rk of this.layout.ambRocks) {
        const pos = [rk.pos[0], rk.pos[1], cz + rk.pos[2]];
        const m = mat4FromTRS(pos, t * rk.spin[1], t * rk.spin[0], t * rk.spin[2], rk.scale);
        drawList.push({ model: this.ambModels[rk.kind], matrix: m, state: [0, 0, 1, 0], castShadow: false });
      }
    }

    // Flying small voxel debris fragments (shared 1-voxel grid!)
    const debGroups = [[], [], []];
    for (const db of this.layout.debrisPool) {
      const age = t - db.impactT;
      if (age <= 0 || clusterZ < -1700) continue;
      const dist = age * db.speed * (1 - 0.12 * smoothstep(2.0, 12.0, age));
      const p = [
        db.originOffset[0] + db.dir[0] * dist,
        db.originOffset[1] + db.dir[1] * dist,
        clusterZ + db.originOffset[2] + db.dir[2] * dist,
      ];
      const scorch = clamp(1.3 - age * 0.14, 0, 1.3);
      debGroups[db.variant].push({
        mat: mat4FromAxisAngle(p, db.spinAxis, age * db.spinRate, db.scale),
        scorch,
      });
    }
    for (let v = 0; v < 3; v++) {
      const g = debGroups[v];
      if (!g.length) continue;
      const dm = new Float32Array(g.length * 16);
      const ds = new Float32Array(g.length * 4);
      for (let i = 0; i < g.length; i++) {
        dm.set(g[i].mat, i * 16);
        ds.set([0, 0, 1, g[i].scorch], i * 4);
      }
      drawList.push({
        model: this.debrisModels[v],
        instances: { matrices: dm, states: ds, count: g.length },
        castShadow: false,
      });
    }

    // Flatten shields buffers
    let shields = null;
    if (shieldsMat.length > 0) {
      const sm = new Float32Array(shieldsMat.length * 16);
      const ss = new Float32Array(shieldsState.length * 4);
      for (let i = 0; i < shieldsMat.length; i++) {
        sm.set(shieldsMat[i], i * 16);
        ss.set(shieldsState[i], i * 4);
      }
      shields = { matrices: sm, states: ss, count: shieldsMat.length };
    }

    return {
      drawList,
      lights,
      shields,
      beams: this.beams.finish(),
      additiveParticles: this.addP.finish(),
      alphaParticles: this.alphaP.finish(),
      chargeProgress: beamState.charge,
    };
  }

  renderAt(t) {
    const cam = evaluateCamera(t);
    const aspect = this.renderer.width / Math.max(1, this.renderer.height);
    const proj = mat4Perspective(cam.fov, aspect, 1.5, 9500);
    const view = mat4LookAt(cam.pos, cam.target, cam.up);
    const vp = mat4Multiply(proj, view);
    const invVP = invertMat4(vp);
    const fwd = v3norm(v3sub(cam.target, cam.pos));
    const right = v3norm(v3cross(fwd, cam.up));
    const trueUp = v3cross(right, fwd);

    if (cam.scene === 'exterior' || cam.scene === 'hangar') {
      const inHangar = cam.scene === 'hangar';
      const world = this._buildExteriorWorld(t, cam.pos, right, trueUp, { inHangar });
      this.renderer.renderFrame({
        ...world,
        viewProj: vp,
        invViewProj: invVP,
        camPos: cam.pos,
        sunDir: SUN_DIR,
        sunColor: [1.0, 0.94, 0.84],
        sunIntensity: inHangar ? 2.4 : 2.8,
        ambSky: inHangar ? [0.18, 0.24, 0.34] : [0.12, 0.20, 0.33],
        ambGround: inHangar ? [0.08, 0.07, 0.09] : [0.035, 0.055, 0.095],
        rimTint: [0.42, 0.68, 0.96],
        time: t,
        useShadow: !inHangar,
        shadowTarget: [0, 0, t > 48 && t < 64 ? 420 : 0],
        shadowRadius: 820,
        shadowStrength: 0.62,
        fogDensity: inHangar ? 0.0018 : 0.00018,
        fogColor: inHangar ? [0.05, 0.06, 0.09] : [0.018, 0.028, 0.052],
        fogCenter: cam.pos,
        skyDarken: 0.0,
        emissiveScale: inHangar ? 1.15 : 1.0,
        exposure: cam.exposure,
        bloomStrength: cam.bloomStrength,
        bloomThreshold: 0.92,
      });
      return;
    }

    if (cam.scene === 'bridge') {
      // Composite: Render live exterior bow + escorts + nebula + asteroids FIRST, clear depth, then render Bridge hall!
      // Frame right over the real Flagship bow mandibles, spinal cannon, and cruising vanguard escorts!
      const extPos = [cam.pos[0] * 0.25, 98, 198];
      const extTgt = [cam.target[0] * 1.4, 8, 720];
      const extView = mat4LookAt(extPos, extTgt, cam.up);
      const extVP = mat4Multiply(proj, extView);
      const extInvVP = invertMat4(extVP);
      const extFwd = v3norm(v3sub(extTgt, extPos));
      const extRight = v3norm(v3cross(extFwd, cam.up));
      const extUp = v3cross(extRight, extFwd);

      const gl = this.renderer.gl;
      const world = this._buildExteriorWorld(t, extPos, extRight, extUp, { inHangar: false });

      // Wait: draw Bridge right in a single clean frame by drawing exterior pass to HDR target, clearing depth, then Bridge!
      // Let's keep it super clean inside existing renderer by passing the Bridge directly into a tiny two-step helper:
      this.renderer.renderFrame({
        ...world,
        viewProj: extVP,
        invViewProj: extInvVP,
        camPos: extPos,
        sunDir: SUN_DIR,
        sunColor: [1.0, 0.94, 0.84],
        sunIntensity: 2.7,
        ambSky: [0.12, 0.20, 0.33],
        ambGround: [0.035, 0.055, 0.095],
        rimTint: [0.42, 0.68, 0.96],
        time: t,
        useShadow: false,
        exposure: cam.exposure,
        bloomStrength: cam.bloomStrength,
      });

      // Overlay Bridge interior on exact live rendered exterior!
      this.addP.reset();
      this.alphaP.reset();
      emitBridgeHologram(this.addP, this.alphaP, this.bridgeData.holoOrigin, this.bridgeData.consolePanels, cam.pos, right, trueUp, t, this.layout);
      const bLights = [
        { pos: [0, 26, 6], radius: 95, color: [0.24, 0.84, 1.0], intensity: 2.4 },
        { pos: [0, 38, 66], radius: 135, color: [1.0, 0.88, 0.72], intensity: 2.2 },
        { pos: [-40, 28, -10], radius: 85, color: [1.0, 0.64, 0.24], intensity: 1.5 },
        { pos: [ 40, 28,  16], radius: 85, color: [0.30, 0.76, 1.0], intensity: 1.5 },
        { pos: [0, 48, -32], radius: 100, color: [1.0, 0.66, 0.28], intensity: 1.3 },
      ];
      // Render Bridge interior over live exterior scene with clean depth clear
      this._renderBridgeOverlay(vp, cam, bLights, t);
      return;
    }

    if (cam.scene === 'reactor') {
      this.addP.reset();
      emitReactorVfx(this.addP, cam.pos, right, trueUp, t);
      const breath = 0.82 + 0.28 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 5.7);
      const drawList = [{ model: this.reactorModel, matrix: mat4Identity(), state: [0, 0, 1, 0], castShadow: false }];
      for (const rg of this.reactorRingModels) {
        const rm = mat4FromTRS([0, rg.y + Math.sin(t * 0.9 + rg.y) * 5, 0], t * rg.speed, rg.tilt[0], rg.tilt[1], 1);
        drawList.push({ model: rg.model, matrix: rm, state: [0, 0, 1, 0], castShadow: false });
      }
      const lights = [
        { pos: [0,   0, 0], radius: 220, color: [1.0, 0.60, 0.18], intensity: 2.8 * breath },
        { pos: [0, -82, 0], radius: 195, color: [1.0, 0.48, 0.12], intensity: 2.1 * breath },
        { pos: [0,  82, 0], radius: 195, color: [1.0, 0.64, 0.24], intensity: 2.1 * breath },
        { pos: [76, -34, 48], radius: 140, color: [0.30, 0.58, 0.92], intensity: 1.0 },
        { pos: [-76, 42, -48], radius: 140, color: [0.30, 0.58, 0.92], intensity: 1.0 },
      ];
      this.renderer.renderFrame({
        drawList,
        lights,
        beams: null,
        shields: null,
        additiveParticles: this.addP.finish(),
        alphaParticles: null,
        viewProj: vp,
        invViewProj: invVP,
        camPos: cam.pos,
        sunDir: SUN_DIR,
        sunColor: [1.0, 0.85, 0.65],
        sunIntensity: 0.22,
        ambSky: [0.09, 0.14, 0.24],
        ambGround: [0.05, 0.04, 0.05],
        rimTint: [0.45, 0.62, 0.88],
        time: t,
        useShadow: false,
        interiorMode: true,
        skyDarken: 1.0,
        conduitMode: 1.0,
        conduitSpeed: 4.6,
        fogDensity: 0.0024,
        fogColor: [0.025, 0.022, 0.032],
        fogCenter: [0, 0, 0],
        exposure: cam.exposure,
        bloomStrength: 0.20,
        bloomThreshold: 1.08,
      });
      return;
    }

    if (cam.scene === 'corridor') {
      this.addP.reset();
      emitCorridorVfx(this.addP, cam.pos, right, trueUp, t);
      const drawList = [{ model: this.corridorModel, matrix: mat4Identity(), state: [0, 0, 1, 0], castShadow: false }];

      // Batch of gliding energy crystal charge slugs racing toward far aperture z=+180!
      const blockCount = 6;
      const bm = new Float32Array(blockCount * 16);
      const bs = new Float32Array(blockCount * 4);
      for (let i = 0; i < blockCount; i++) {
        const bz = -180 + ((t * 58 + i * 60) % 360);
        bm.set(mat4FromTRS([0, -7, bz], 0, 0, 0, 1), i * 16);
        bs.set([0, 0, 1, 0], i * 4);
      }
      drawList.push({
        model: this.corridorBlockModel,
        instances: { matrices: bm, states: bs, count: blockCount },
        castShadow: false,
      });

      // Paired abstract non-humanoid converging clamping shutter arms!
      const cmList = [];
      for (let i = 0; i < this.corridorData.clampZs.length; i++) {
        const cz = this.corridorData.clampZs[i];
        const phase = Math.sin(t * 2.1 + i * 1.45);
        const gap = 15 + (0.5 + 0.5 * phase) * 14;
        cmList.push(mat4FromTRS([ gap, 0, cz], 0, 0, 0, 1));
        cmList.push(mat4FromTRS([-gap, 0, cz], Math.PI, 0, 0, 1));
      }
      const cmBuf = new Float32Array(cmList.length * 16);
      const csBuf = new Float32Array(cmList.length * 4);
      for (let i = 0; i < cmList.length; i++) {
        cmBuf.set(cmList[i], i * 16);
        csBuf.set([0, 0, 1, 0], i * 4);
      }
      drawList.push({
        model: this.corridorClampModel,
        instances: { matrices: cmBuf, states: csBuf, count: cmList.length },
        castShadow: false,
      });

      // Rotating discharge aperture iris ring!
      drawList.push({
        model: this.corridorIrisModel,
        matrix: mat4FromTRS([0, 0, 174], 0, 0, t * 0.68, 1),
        state: [0, 0, 1, 0],
        castShadow: false,
      });

      const lights = [
        { pos: [0, 0, 174], radius: 220, color: [1.0, 0.68, 0.24], intensity: 5.5 },
        { pos: [0, 0, -180 + ((t * 58) % 360)], radius: 95, color: [1.0, 0.62, 0.2], intensity: 2.8 },
        { pos: [0, 0, -180 + ((t * 58 + 180) % 360)], radius: 95, color: [1.0, 0.62, 0.2], intensity: 2.8 },
        { pos: [0, 22, -40], radius: 130, color: [0.32, 0.72, 1.0], intensity: 1.2 },
        { pos: [0, -22, 60], radius: 130, color: [0.32, 0.72, 1.0], intensity: 1.2 },
      ];
      this.renderer.renderFrame({
        drawList,
        lights,
        beams: null,
        shields: null,
        additiveParticles: this.addP.finish(),
        alphaParticles: null,
        viewProj: vp,
        invViewProj: invVP,
        camPos: cam.pos,
        sunDir: SUN_DIR,
        sunColor: [1.0, 0.85, 0.65],
        sunIntensity: 0.2,
        ambSky: [0.10, 0.14, 0.24],
        ambGround: [0.05, 0.04, 0.06],
        rimTint: [0.55, 0.68, 0.90],
        time: t,
        useShadow: false,
        interiorMode: true,
        skyDarken: 1.0,
        conduitMode: 2.0,
        conduitSpeed: 7.2,
        fogDensity: 0.0020,
        fogColor: [0.032, 0.028, 0.042],
        fogCenter: cam.pos,
        exposure: cam.exposure,
        bloomStrength: cam.bloomStrength,
        bloomThreshold: 0.88,
      });
    }
  }

  // Dedicated Bridge interior HDR overlay pass so the REAL exterior fleet & skybox shine through the panoramic window!
  _renderBridgeOverlay(vp, cam, lights, t) {
    const r = this.renderer;
    const gl = r.gl;
    // Render Bridge into the resolved HDR target after clearing depth only (keeps live exterior color behind window!)
    const targetFBO = r.msaaSamples > 0 ? r.msaaFBO : r.sceneFBO;
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFBO);
    gl.viewport(0, 0, r.width, r.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);

    const ctx = {
      viewProj: vp,
      camPos: cam.pos,
      sunDir: SUN_DIR,
      sunColor: [1.0, 0.92, 0.80],
      sunIntensity: 1.45,
      ambSky: [0.16, 0.24, 0.36],
      ambGround: [0.05, 0.06, 0.10],
      rimTint: [0.32, 0.72, 0.96],
      time: t,
      useShadow: false,
      interiorMode: true,
      lights,
      fogDensity: 0.0012,
      fogColor: [0.02, 0.04, 0.07],
      fogCenter: cam.pos,
      emissiveScale: 1.15,
    };

    const prog = r.programs.voxel;
    gl.useProgram(prog.prog);
    r._bindVoxelCommon(prog, ctx);
    gl.uniform1i(prog.u.uTransPass, 0);
    r._drawMesh(this.bridgeModel.opaque, r.identityMat, [0, 0, 1, 0], null, prog, false);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniform1i(prog.u.uTransPass, 1);
    r._drawMesh(this.bridgeModel.transparent, r.identityMat, [0, 0, 1, 0], null, prog, false);

    // Draw floating 3D fleet hologram & suspended tactical display panes (additive!)
    const addP = this.addP.finish();
    if (addP.vertexCount > 0) {
      gl.blendFunc(gl.ONE, gl.ONE);
      const pp = r.programs.particle;
      gl.useProgram(pp.prog);
      gl.uniformMatrix4fv(pp.u.uViewProj, false, vp);
      gl.bindVertexArray(r.particleVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, r.particleVBO);
      gl.bufferData(gl.ARRAY_BUFFER, addP.data, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, addP.vertexCount);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);

    // Re-resolve MSAA -> Bloom -> ACES -> FXAA for unified final composite!
    if (r.msaaSamples > 0) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r.msaaFBO);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r.sceneFBO);
      gl.blitFramebuffer(0, 0, r.width, r.height, 0, 0, r.width, r.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }

    gl.bindVertexArray(r.emptyVAO);
    const L0 = r.bloomLevels[0];
    gl.bindFramebuffer(gl.FRAMEBUFFER, L0.fbo);
    gl.viewport(0, 0, L0.w, L0.h);
    const pre = r.programs.bloomPre;
    gl.useProgram(pre.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, r.sceneColor);
    gl.uniform1i(pre.u.uTex, 0);
    gl.uniform2f(pre.u.uTexel, 1 / r.width, 1 / r.height);
    gl.uniform1f(pre.u.uThreshold, 0.90);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const dn = r.programs.bloomDown;
    gl.useProgram(dn.prog);
    gl.uniform1i(dn.u.uTex, 0);
    for (let i = 1; i < r.bloomLevels.length; i++) {
      const prev = r.bloomLevels[i - 1], cur = r.bloomLevels[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, cur.fbo);
      gl.viewport(0, 0, cur.w, cur.h);
      gl.bindTexture(gl.TEXTURE_2D, prev.tex);
      gl.uniform2f(dn.u.uTexel, 1 / prev.w, 1 / prev.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    const up = r.programs.bloomUp;
    gl.useProgram(up.prog);
    gl.uniform1i(up.u.uTex, 0);
    for (let i = r.bloomLevels.length - 1; i >= 0; i--) {
      const cur = r.bloomLevels[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, cur.upFbo);
      gl.viewport(0, 0, cur.w, cur.h);
      gl.disable(gl.BLEND);
      if (i === r.bloomLevels.length - 1) {
        gl.bindTexture(gl.TEXTURE_2D, cur.tex);
        gl.uniform2f(up.u.uTexel, 1 / cur.w, 1 / cur.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        const lower = r.bloomLevels[i + 1];
        gl.bindTexture(gl.TEXTURE_2D, lower.upTex);
        gl.uniform2f(up.u.uTexel, 1 / lower.w, 1 / lower.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindTexture(gl.TEXTURE_2D, cur.tex);
        gl.uniform2f(up.u.uTexel, 1 / cur.w, 1 / cur.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.BLEND);
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, r.ldrFBO);
    gl.viewport(0, 0, r.width, r.height);
    const tm = r.programs.tonemap;
    gl.useProgram(tm.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, r.sceneColor);
    gl.uniform1i(tm.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, L0.upTex);
    gl.uniform1i(tm.u.uBloom, 1);
    gl.uniform1f(tm.u.uExposure, cam.exposure);
    gl.uniform1f(tm.u.uBloomStrength, cam.bloomStrength);
    gl.uniform1f(tm.u.uVignette, 0.22);
    gl.uniform1f(tm.u.uWarmth, 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, r.width, r.height);
    const fx = r.programs.fxaa;
    gl.useProgram(fx.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, r.ldrColor);
    gl.uniform1i(fx.u.uTex, 0);
    gl.uniform2f(fx.u.uTexel, 1 / r.width, 1 / r.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// Boot once DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('viewport');
  new FleetApp(canvas);
});
