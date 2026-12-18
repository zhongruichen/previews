import * as THREE from 'three';
import { clamp, lerp } from './config.js';

/**
 * 15-shot, 94.0-second cinematic `tour` sequence (Section 13.8):
 * - Strictly perspective camera throughout, horizon always level.
 * - Starts ALREADY moving from exact full-base framing (no distant zoom-in, no static start).
 * - Steady single-primary-axis moves per shot (linear by default; gentle ease only where motivated,
 *   such as gliding through the sliding door or gently coming to rest on the very final shot).
 * - Varied shot durations (4.5s–8.5s), scales (wide / medium / close), and motion directions
 *   with cut-on-motion continuity.
 * - Covers every required group, with extra time on the atelier, orrery, and dessert pond,
 *   plus synchronized wind-gust golden leaf shower (t ≈ 22s), orrery planar alignment flare (t = 72s),
 *   and cloud-shadow constellation reveal (t ≈ 76–81s)!
 */
const SHOTS = [
  // 1. Opening Wide Panorama: exact full-base framing, steady forward push with god rays & drifting leaves
  {
    start: 0.0, end: 7.5, fov: 38, ease: 'linear',
    posA: [1.6, 17.8, 40.5], posB: [-0.4, 14.5, 31.2],
    tgtA: [0.0, 2.5, -0.4],  tgtB: [0.2, 2.4, -0.2],
  },
  // 2. Torii & Stone Stairs: smooth forward glide through the vermilion torii up toward the shrine hall
  {
    start: 7.5, end: 13.5, fov: 42, ease: 'linear',
    posA: [7.6, 2.35, 13.6], posB: [7.6, 5.25, -0.8],
    tgtA: [7.6, 3.85, -2.0], tgtB: [7.6, 4.95, -8.8],
  },
  // 3. Chozuya, Ema, Shrine Hall & Inari: smooth lateral track left-to-right across the high terrace
  {
    start: 13.5, end: 19.0, fov: 44, ease: 'linear',
    posA: [1.8, 5.25, -1.2], posB: [10.02, 4.58, -5.12],
    tgtA: [3.2, 4.35, -5.6], tgtB: [10.52, 4.18, -9.95],
  },
  // 4. Sacred Ginkgo & Wind Gust (t = 22s): steady vertical crane-up past roots & shimenawa into golden leaf rain!
  {
    start: 19.0, end: 25.0, fov: 44, ease: 'linear',
    posA: [-0.2, 3.1, 0.2],  posB: [-0.6, 9.6, 0.8],
    tgtA: [-0.15, 4.6, -5.0], tgtB: [-0.15, 9.2, -5.1],
  },
  // 5. Stream, Shishi-Odoshi & Vermilion Arched Bridge: tracking steadily downstream with the floating maple leaf
  {
    start: 25.0, end: 31.5, fov: 42, ease: 'linear',
    posA: [3.1, 2.55, -2.8], posB: [1.2, 2.05, 4.8],
    tgtA: [1.7, 0.45, -0.8], tgtB: [0.45, 0.25, 6.2],
  },
  // 6. Karesansui & Red-Felt Bench: steady lateral glide across concentric raked white sand & mossy Zen rocks
  {
    start: 31.5, end: 37.0, fov: 40, ease: 'linear',
    posA: [-4.5, 3.25, 11.4], posB: [-7.2, 2.85, 10.6],
    tgtA: [-5.8, 0.35, 7.6],  tgtB: [-2.6, 0.95, 1.8],
  },
  // 7. Garden Gate, Mailbox, Bicycle, Well, Bonsai & Chrysanthemums: steady push-in down the flagstone path
  {
    start: 37.0, end: 42.5, fov: 42, ease: 'linear',
    posA: [-9.2, 2.25, 14.6], posB: [-7.2, 2.35, 5.2],
    tgtA: [-8.6, 1.15, 8.2],  tgtB: [-7.4, 1.25, 1.6],
  },
  // 8. Giant Fruit-Tart Dessert Pond (Medium): graceful wide arc showing fluted crust, lime stepping stones & pine
  {
    start: 42.5, end: 49.0, fov: 40, ease: 'linear',
    orbit: { center: [0.2, 0.1, 9.2], r: 7.4, yA: 4.5, yB: 3.9, aA: -0.72, aB: 0.58 },
  },
  // 9. Close-Up: Pulled Tart Slice on Silver Cake Server, Gliding Koi & Red Dragonfly
  {
    start: 49.0, end: 54.5, fov: 38, ease: 'linear',
    posA: [5.2, 1.95, 10.4], posB: [2.2, 1.45, 11.9],
    tgtA: [1.8, 0.05, 8.9],  tgtB: [0.4, -0.05, 9.6],
  },
  // 10. Front Cutaway Cross-Section: steady crane-down along Z = 12 revealing jelly depth, fruit, koi, soil & relics
  {
    start: 54.5, end: 60.0, fov: 36, ease: 'linear',
    posA: [-1.4, 0.45, 19.6], posB: [0.8, -1.95, 19.2],
    tgtA: [0.0, -0.75, 11.8], tgtB: [0.0, -1.45, 11.8],
  },
  // 11. Atelier Cutaway Roof, Persimmons, Telescope & Flower Stall: steady right-to-left track along the engawa
  {
    start: 60.0, end: 66.0, fov: 40, ease: 'linear',
    posA: [-1.2, 4.45, 4.5],  posB: [-10.2, 3.35, 3.6],
    tgtA: [-5.4, 3.55, -2.4], tgtB: [-8.9, 2.55, -0.6],
  },
  // 12. Painting Corner -> Glowing Stargazing Orrery (Close-Up! Captures t = 72s planar alignment flare & stardust burst!)
  {
    start: 66.0, end: 73.5, fov: 40, ease: 'inOut',
    posA: [-4.5, 3.25, 0.25], posB: [-5.75, 3.35, -1.65],
    tgtA: [-5.8, 2.85, -2.8], tgtB: [-6.85, 3.28, -4.05],
  },
  // 13. Tea Table, Fruit-Tart Slice, Cat & Cloud-Shadow Constellations (t = 76..81s room gently dims!)
  {
    start: 73.5, end: 80.5, fov: 45, ease: 'linear',
    posA: [-10.95, 3.35, -1.35], posB: [-11.45, 3.85, -2.35],
    tgtA: [-8.15, 2.15, -2.3],   tgtB: [-6.95, 3.25, -4.55],
  },
  // 14. Looking Out From Sliding Door: framed by the atelier doorway across the pond to the distant vermilion torii
  {
    start: 80.5, end: 85.5, fov: 50, ease: 'linear',
    posA: [-6.25, 2.95, -2.35], posB: [-5.75, 2.85, -1.45],
    tgtA: [1.8, 1.45, 8.8],     tgtB: [2.4, 1.55, 9.2],
  },
  // 15. Final Half-Orbit Panorama: sweeps smoothly behind cedar & bamboo mist, gliding to a calm resting finale!
  {
    start: 85.5, end: 94.0, fov: 38, ease: 'out',
    orbit: { center: [0.0, 2.6, -0.4], r: 39.5, yA: 15.5, yB: 17.8, aA: 2.35, aB: 0.08 },
  },
];

const TOTAL_DURATION = SHOTS[SHOTS.length - 1].end; // 94.0s

export function setupVideoExport(renderer, scene, camera, controls, viewpoints, anim, onRender) {
  let active = false;
  let currentFps = 60;
  let savedState = null;

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const tA = new THREE.Vector3();
  const tB = new THREE.Vector3();

  function evaluateShot(t) {
    const ct = clamp(t, 0, TOTAL_DURATION);
    let shot = SHOTS[SHOTS.length - 1];
    for (let i = 0; i < SHOTS.length; i++) {
      if (ct < SHOTS[i].end || i === SHOTS.length - 1) {
        shot = SHOTS[i];
        break;
      }
    }
    const raw = clamp((ct - shot.start) / (shot.end - shot.start), 0, 1);
    let k = raw;
    if (shot.ease === 'out') {
      // Gentle resting settle on the closing panorama
      k = 1 - Math.pow(1 - raw, 2.4);
    } else if (shot.ease === 'inOut') {
      // Motivated slow glide settling onto the aligning orrery
      k = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
    }

    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);

    if (shot.orbit) {
      const o = shot.orbit;
      const a = lerp(o.aA, o.aB, k);
      const y = lerp(o.yA, o.yB, k);
      camera.position.set(o.center[0] + Math.sin(a) * o.r, y, o.center[2] + Math.cos(a) * o.r);
      camera.lookAt(o.center[0], o.center[1], o.center[2]);
    } else {
      pA.set(...shot.posA);
      pB.set(...shot.posB);
      tA.set(...shot.tgtA);
      tB.set(...shot.tgtB);
      camera.position.lerpVectors(pA, pB, k);
      camera.lookAt(tA.lerp(tB, k));
    }
  }

  function resizeToWindow() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    // Support crisp rendering up to 3840x2160
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const api = {
    runs: ['tour'],

    async begin(runName = 'tour', opts = {}) {
      if (runName !== 'tour') {
        throw new Error(`Unknown videoExport run: ${runName}`);
      }
      currentFps = Math.max(1, Number(opts.fps) || 60);
      if (!active) {
        savedState = {
          pixelRatio: renderer.getPixelRatio(),
          enabled: controls.enabled,
        };
      }
      active = true;
      document.body.classList.add('export-mode');
      controls.enabled = false;
      resizeToWindow();
      const frames = Math.round(TOTAL_DURATION * currentFps);
      return { frames, duration: TOTAL_DURATION, fps: currentFps };
    },

    async frame(i) {
      if (!active) {
        await api.begin('tour', { fps: currentFps });
      }
      // Keep canvas perfectly synced if caller resized window up to 3840x2160
      if (renderer.domElement.width !== window.innerWidth || renderer.domElement.height !== window.innerHeight) {
        resizeToWindow();
      }
      const t = i / currentFps;
      evaluateShot(t);
      anim.update(t, camera.position, true);
      onRender();
      // Ensure WebGL draw call is flushed before returning to capture harness
      const gl = renderer.getContext();
      if (gl && typeof gl.finish === 'function') gl.finish();
    },

    end() {
      if (!active) return;
      active = false;
      document.body.classList.remove('export-mode');
      if (savedState) {
        renderer.setPixelRatio(savedState.pixelRatio);
        controls.enabled = savedState.enabled;
        savedState = null;
      } else {
        controls.enabled = true;
      }
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      viewpoints.restoreCurrent();
    },
  };

  window.videoExport = api;
  return { isActive: () => active, api };
}
