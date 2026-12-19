// Master 76-second seamless cinematic camera director.
// Scenes: 'exterior', 'hangar' (real interior cavity inside Flagship!), 'bridge' (composited over live exterior fleet!),
//         'reactor', 'corridor'.
// Continuous across run boundaries AND mathematically matched between t = 76.0 and t = 0.0!

import { evalTimedVec3, evalTimedScalar, lerp, smoothstep, DEG } from './math.js';

// Exterior Segment 1 (0..21s): Opening Reveal -> Continuous Flagship Scale Run -> Rear Hangar Approach
const EXT1_POS = [
  { t:  0, v: [-835, 156, -495] }, // Grand hero fleet establishing frame showing full flagship stern-to-bow!
  { t:  3.5, v: [-670, 122, -230] },
  { t:  7.0, v: [-515,  88,  160] }, // Sweeps past flanking escorts & full colossal flagship profile
  { t: 10.5, v: [-415,  64,  445] },
  { t: 13.0, v: [-255,  38,  685] }, // Hero sculpted bifurcated bow & spinal beam cannon close-up!
  { t: 15.5, v: [-295, -18,  320] }, // Starboard flank armor canyons & hovering pulse turrets
  { t: 17.5, v: [-335, -122,  95] }, // Wide low-angle ventral keel ribs & dart boats!
  { t: 19.0, v: [-275,  26, -745] }, // Sweeps cleanly behind colossal stern nozzles & plumes!
  { t: 20.1, v: [-176,  -2, -335] }, // Clears starboard stern cowl cleanly!
  { t: 21.0, v: [-102,  -4, -245] }, // Slips straight into open starboard rear recovery gate!
];
const EXT1_TGT = [
  { t:  0, v: [  20,   8,  160] },
  { t:  3.5, v: [  15,   4,  150] },
  { t:  7.0, v: [   0,   8,  120] },
  { t: 10.5, v: [   0,  14,  180] },
  { t: 13.0, v: [   0,   6,  330] },
  { t: 15.5, v: [ -20,  16,   60] },
  { t: 17.5, v: [  15, -26, -135] },
  { t: 19.0, v: [ -10,   4, -440] },
  { t: 20.1, v: [-102,  -6, -110] },
  { t: 21.0, v: [ -99,  -6,   80] },
];
const EXT1_FOV = [
  { t:  0, v: 47 }, { t: 7.0, v: 48 }, { t: 13.0, v: 46 },
  { t: 17.5, v: 50 }, { t: 19.0, v: 49 }, { t: 21.0, v: 52 },
];

// Hangar Bay (21..28s): Continuous flight RIGHT INSIDE real Flagship starboard tunnel! (no cut at 21.0!)
const HANGAR_POS = [
  { t: 21.0, v: [-102,  -4, -245] },
  { t: 22.8, v: [-110,  -2, -148] },
  { t: 24.8, v: [ -90,  -2,  -26] },
  { t: 26.6, v: [-108,  -1,   84] },
  { t: 28.0, v: [ -99,   0,  168] }, // exits open bow mouth toward sunlit escorts!
];
const HANGAR_TGT = [
  { t: 21.0, v: [ -99,  -6,   80] },
  { t: 22.8, v: [ -96,  -6,  120] },
  { t: 24.8, v: [-102,  -4,  180] },
  { t: 26.6, v: [ -94,  -2,  260] },
  { t: 28.0, v: [ -65,   6,  420] },
];

// Bridge (28..35s): pulled slightly higher/back to frame entire 3D fleet hologram + tiered consoles + live flagship bow!
const BRIDGE_POS = [
  { t: 28.0, v: [-36,  30, -48] },
  { t: 30.2, v: [-24,  28, -28] },
  { t: 32.8, v: [ 12,  27, -14] },
  { t: 35.0, v: [ 28,  28,   4] },
];
const BRIDGE_TGT = [
  { t: 28.0, v: [  2,  19,  24] },
  { t: 30.2, v: [  0,  19,  36] },
  { t: 32.8, v: [ -2,  20,  58] },
  { t: 35.0, v: [ -6,  21,  72] },
];

// Reactor Core Atrium (35..43s): soaring upward arc along open 196-voxel vertical abyss past rotating rings!
// Stays safely inside radius ~89..92 between inner gallery lips (98) and rotating rings (82), avoiding diagonal struts (±45 deg)!
const REACTOR_POS = [
  { t: 35.0, v: [ 86, -78,  28] },
  { t: 37.5, v: [ 90, -28,  10] },
  { t: 40.2, v: [ 88,  26, -12] },
  { t: 43.0, v: [ 84,  78, -28] },
];
const REACTOR_TGT = [
  { t: 35.0, v: [  0, -22,   0] },
  { t: 37.5, v: [  0,  -4,   0] },
  { t: 40.2, v: [  0,  16,   0] },
  { t: 43.0, v: [  0,  36,   0] },
];

// Energy Ordnance Corridor (43..49s): elevated side aisle sweeping cleanly past clamping arms & slugs below!
const CORRIDOR_POS = [
  { t: 43.0, v: [-12,  16, -166] },
  { t: 45.0, v: [ 14,  17,  -78] },
  { t: 47.0, v: [-14,  16,   18] },
  { t: 49.0, v: [  6,  12,  124] },
];
const CORRIDOR_TGT = [
  { t: 43.0, v: [  0,   0,  180] },
  { t: 45.0, v: [  0,   0,  180] },
  { t: 47.0, v: [  0,   0,  180] },
  { t: 49.0, v: [  0,   0,  185] },
];

// Exterior Segment 2 (49..76s): Battle -> Fracturing -> Shields & Acceleration -> EXACT loop join to EXT1_POS[0]!
const EXT2_POS = [
  { t: 49.0, v: [-425, 112,  120] }, // wide bow charge setup showing full muzzle + escorts + asteroids!
  { t: 52.8, v: [-365, 102,  345] }, // tracks charging bow slots & hovering pulse turrets
  { t: 54.6, v: [-335, 108,  480] }, // frames Flagship muzzle -> beam -> Hero A & B in ONE epic shot!
  { t: 57.0, v: [-285, 122,  760] }, // sweeps close to cleaved Hero A & chipped Hero B
  { t: 59.0, v: [ 455,  96,  740] }, // sweeps port-side to catch Forward Escort missile ripple & Hero C!
  { t: 61.5, v: [ 470,  86,  920] }, // witnesses Hero C delayed 6-block rupture!
  { t: 64.0, v: [ 515, 118,  660] }, // pulls wide over cooling debris as shields begin rippling
  { t: 67.2, v: [-560, 178,  340] }, // sweeping panoramic showcase of entire shielded 35-ship fleet!
  { t: 70.8, v: [-835, 172, -320] }, // pulls back wide as engines flare bright molten gold & fleet accelerates!
  { t: 73.6, v: [-875, 166, -535] },
  { t: 76.0, v: [-835, 156, -495] }, // EXACT match to EXT1_POS[0]!
];
const EXT2_TGT = [
  { t: 49.0, v: [  10,  10,  800] },
  { t: 52.8, v: [ -20,  14,  860] },
  { t: 54.6, v: [ -30,  22,  980] },
  { t: 57.0, v: [ -70,  24, 1120] },
  { t: 59.0, v: [ 195, -10, 1080] },
  { t: 61.5, v: [ 235, -20, 1160] },
  { t: 64.0, v: [  40,  12,  520] },
  { t: 67.2, v: [   0,   8,  160] },
  { t: 70.8, v: [  15,   8,  120] },
  { t: 73.6, v: [  20,   8,  150] },
  { t: 76.0, v: [  20,   8,  160] }, // EXACT match to EXT1_TGT[0]!
];
const EXT2_FOV = [
  { t: 49.0, v: 49 }, { t: 54.6, v: 50 }, { t: 59.0, v: 50 },
  { t: 64.0, v: 50 }, { t: 67.2, v: 52 }, { t: 72.0, v: 50 }, { t: 76.0, v: 47 },
];

export function evaluateCamera(t) {
  let scene = 'exterior';
  let pos, target, fovDeg = 48, roll = 0, exposure = 1.04, bloomStrength = 0.24;

  if (t < 21.0) {
    scene = 'exterior';
    pos = evalTimedVec3(EXT1_POS, t);
    target = evalTimedVec3(EXT1_TGT, t);
    fovDeg = evalTimedScalar(EXT1_FOV, t);
    roll = Math.sin(t * 0.24) * 0.032;
    // Slight bank diving down hull flank & stern
    if (t > 12 && t < 20) roll += Math.sin(((t - 12) / 8) * Math.PI) * 0.045;
  } else if (t < 28.0) {
    scene = 'hangar';
    pos = evalTimedVec3(HANGAR_POS, t);
    target = evalTimedVec3(HANGAR_TGT, t);
    fovDeg = 54;
    roll = Math.sin((t - 21.0) * 0.5) * 0.025;
    exposure = 1.18;
    bloomStrength = 0.26;
  } else if (t < 35.0) {
    scene = 'bridge';
    pos = evalTimedVec3(BRIDGE_POS, t);
    target = evalTimedVec3(BRIDGE_TGT, t);
    fovDeg = 54;
    roll = -0.02 * Math.sin(((t - 28.0) / 7.0) * Math.PI);
    exposure = 1.16;
    bloomStrength = 0.26;
  } else if (t < 43.0) {
    scene = 'reactor';
    pos = evalTimedVec3(REACTOR_POS, t);
    target = evalTimedVec3(REACTOR_TGT, t);
    fovDeg = 58;
    roll = 0.04 * Math.sin(((t - 35.0) / 8.0) * Math.PI);
    exposure = 1.12;
    bloomStrength = 0.30;
  } else if (t < 49.0) {
    scene = 'corridor';
    pos = evalTimedVec3(CORRIDOR_POS, t);
    target = evalTimedVec3(CORRIDOR_TGT, t);
    fovDeg = 56;
    roll = Math.sin((t - 43.0) * 0.72) * 0.045;
    exposure = 1.14;
    bloomStrength = 0.28;
  } else {
    scene = 'exterior';
    pos = evalTimedVec3(EXT2_POS, t);
    target = evalTimedVec3(EXT2_TGT, t);
    fovDeg = evalTimedScalar(EXT2_FOV, t);
    // Subtle organic impact camera tremor on Hero A split (54.85) & Hero C rupture (61.15)
    const shakeA = Math.exp(-Math.pow((t - 54.9) / 0.28, 2)) * 2.8;
    const shakeC = Math.exp(-Math.pow((t - 61.2) / 0.34, 2)) * 4.2;
    const sh = shakeA + shakeC;
    if (sh > 0.01) {
      pos[0] += Math.sin(t * 73.1) * sh;
      pos[1] += Math.cos(t * 61.7) * sh * 0.8;
    }
    roll = Math.sin(t * 0.22) * 0.025;
    exposure = 1.02 - smoothstep(53.4, 54.2, t) * (1 - smoothstep(58.0, 62.5, t)) * 0.12;
    bloomStrength = 0.20 + smoothstep(53.3, 54.0, t) * (1 - smoothstep(61.8, 65.5, t)) * 0.02;
  }

  // Up vector with gentle roll
  const up = [Math.sin(roll), Math.cos(roll), 0];
  return { scene, pos, target, up, fov: fovDeg * DEG, exposure, bloomStrength };
}
