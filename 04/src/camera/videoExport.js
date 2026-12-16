import * as THREE from 'three';
import { STUDIO } from '../core/layout.js';
import { TOUR_DURATION, clamp, lerp } from '../core/events.js';

const MAX_EXPORT_WIDTH = 3840;
const MAX_EXPORT_HEIGHT = 2160;

function makeCurve(points) {
  return new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    'centripetal',
    0.5
  );
}

// 预构建样条曲线（零每帧分配）
const S02_POS_CURVE = makeCurve([
  [9.0, 2.15, 15.2],
  [9.0, 2.65, 5.2],
  [8.8, 4.45, -3.2],
]);
const S02_TGT_CURVE = makeCurve([
  [9.0, 2.50, 1.5],
  [9.0, 3.60, -6.5],
  [9.0, 4.35, -9.8],
]);

const S05_POS_CURVE = makeCurve([
  [4.35, 2.50, -3.35],
  [4.25, 2.35, 1.25],
  [3.15, 2.35, 5.65],
]);
const S05_TGT_CURVE = makeCurve([
  [1.65, 0.35, -1.4],
  [1.60, 0.35, 2.4],
  [0.50, -0.05, 7.2],
]);

const S06_POS_CURVE = makeCurve([
  [-10.6, 2.35, 15.8],
  [-9.8, 2.15, 10.6],
  [-8.2, 2.25, 5.4],
]);
const S06_TGT_CURVE = makeCurve([
  [-9.8, 0.95, 11.2],
  [-7.8, 0.45, 7.6],
  [-8.4, 0.95, 2.2],
]);

function evalLinearShot(outPos, outTarget, p0, p1, t0, t1, u) {
  outPos.set(
    lerp(p0[0], p1[0], u),
    lerp(p0[1], p1[1], u),
    lerp(p0[2], p1[2], u)
  );
  outTarget.set(
    lerp(t0[0], t1[0], u),
    lerp(t0[1], t1[1], u),
    lerp(t0[2], t1[2], u)
  );
}

/**
 * 90 秒 14 镜 tour 分镜定义（严格对齐 27×27 底座与 13.8 运镜美学：
 * 开头不停、镜头内以稳为主、仅过门与结尾平滑减速、画面保持水平）
 */
const TOUR_SHOTS = [
  // S01 (0.0–7.5s) 全景开场稳速推进
  {
    id: 'S01',
    name: 'overview-open',
    focus: 'overview',
    start: 0.0,
    end: 7.5,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [1.8, 17.6, 30.8],
        [-0.6, 14.2, 24.4],
        [0.0, 1.9, 0.6],
        [-0.2, 2.0, 0.2],
        u
      );
      return lerp(38, 37, u);
    },
  },
  // S02 (7.5–14.0s) 穿鸟居沿石阶向上至社殿前
  {
    id: 'S02',
    name: 'torii-to-honden',
    focus: 'shrine',
    start: 7.5,
    end: 14.0,
    eval(u, outPos, outTarget) {
      S02_POS_CURVE.getPoint(u, outPos);
      S02_TGT_CURVE.getPoint(u, outTarget);
      return lerp(40, 38, u);
    },
  },
  // S03 (14.0–19.0s) 横移过稻荷小鸟居（白狐避让）、绘马神签与手水舍
  {
    id: 'S03',
    name: 'inari-ema-chozuya',
    focus: 'inari',
    foxAlert: true,
    start: 14.0,
    end: 19.0,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [10.6, 4.35, -6.2],
        [4.6, 4.15, -3.4],
        [12.15, 3.75, -11.3],
        [3.6, 3.55, -6.4],
        u
      );
      return 37;
    },
  },
  // S04 (19.0–24.5s) 沿御神木树干垂直上升至满树金黄（阵风银杏叶雨）
  {
    id: 'S04',
    name: 'ginkgo-rise',
    focus: 'ginkgo',
    start: 19.0,
    end: 24.5,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [1.6, 2.8, -0.4],
        [2.4, 9.8, 1.2],
        [-1.8, 3.4, -5.2],
        [-2.0, 8.6, -5.4],
        u
      );
      return lerp(40, 42, u);
    },
  },
  // S05 (24.5–31.0s) 顺溪跟叶过竹筒水器（26.5s 翻倒）与小拱桥入水池
  {
    id: 'S05',
    name: 'stream-shishi-bridge',
    focus: 'stream',
    start: 24.5,
    end: 31.0,
    eval(u, outPos, outTarget) {
      S05_POS_CURVE.getPoint(u, outPos);
      S05_TGT_CURVE.getPoint(u, outTarget);
      return 38;
    },
  },
  // S06 (31.0–36.5s) 庭门入园掠过邮筒、自行车、石井、盆景菊花与枯山水红叶
  {
    id: 'S06',
    name: 'gate-garden-bonsai',
    focus: 'garden',
    start: 31.0,
    end: 36.5,
    eval(u, outPos, outTarget) {
      S06_POS_CURVE.getPoint(u, outPos);
      S06_TGT_CURVE.getPoint(u, outTarget);
      return lerp(40, 38, u);
    },
  },
  // S07 (36.5–41.0s) 甜点水池特写：青柠锦鲤、红蜻蜓、银色蛋糕铲切角
  {
    id: 'S07',
    name: 'dessert-pool-closeup',
    focus: 'pool',
    start: 36.5,
    end: 41.0,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [5.15, 2.85, 16.35],
        [3.45, 2.45, 17.05],
        [1.55, -0.05, 11.65],
        [1.95, -0.05, 12.15],
        u
      );
      return 37;
    },
  },
  // S08 (41.0–47.0s) 沿前缘 z = +13.5 下沉看水池断面、土层、古钱与石垣树根
  {
    id: 'S08',
    name: 'cross-section-descend',
    focus: 'cross-section',
    start: 41.0,
    end: 47.0,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [1.8, 1.25, 19.2],
        [-2.8, -1.35, 19.8],
        [0.4, -0.75, 13.4],
        [-2.2, -1.65, 13.2],
        u
      );
      return 35;
    },
  },
  // S09 (47.0–53.5s) 沿檐廊向左横移过望远镜、柿子串与花摊（格子玻璃倒影）
  {
    id: 'S09',
    name: 'engawa-flower-stall',
    focus: 'engawa',
    start: 47.0,
    end: 53.5,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [-4.2, 2.45, 3.6],
        [-10.8, 2.35, 3.8],
        [-5.1, 1.85, -0.1],
        [-10.9, 1.85, -0.15],
        u
      );
      return 36;
    },
  },
  // S10 (53.5–60.0s) 穿敞开拉门入画室（过门连续缓降速），掠过画架与散落画稿
  {
    id: 'S10',
    name: 'enter-studio-easel',
    focus: 'studio',
    start: 53.5,
    end: 60.0,
    eval(u, outPos, outTarget) {
      // 过门连续减速：起拍已有初速度，进门后柔和放慢看清画架与画稿
      const eased = 1.0 - Math.pow(1.0 - u, 1.55);
      evalLinearShot(
        outPos,
        outTarget,
        [-7.2, 2.55, 3.2],
        [-8.1, 2.50, -1.2],
        [-8.35, 1.95, -1.75],
        [-9.3, 2.35, -3.2],
        eased
      );
      return lerp(38, 36, eased);
    },
  },
  // S11 (60.0–69.0s) 全片高光：在室内/敞开拉门 +X 侧安全区绕观星球平滑环绕（严禁穿出 z = -0.80 门面）
  {
    id: 'S11',
    name: 'orrery-syzygy-highlight',
    focus: 'orrery',
    highlight: true,
    start: 60.0,
    end: 69.0,
    eval(u, outPos, outTarget) {
      const cx = STUDIO.orrery.x;
      const cy = STUDIO.orrery.y;
      const cz = STUDIO.orrery.z;
      const az = lerp(0.58, 1.40, u);
      const radius = lerp(2.75, 2.55, u);
      const y = lerp(2.72, 3.15, u);
      outPos.set(
        cx + Math.sin(az) * radius,
        y,
        cz + Math.cos(az) * radius
      );
      outTarget.set(cx, lerp(cy, cy + 0.18, u), cz);
      return lerp(35, 37, u);
    },
  },
  // S12 (69.0–73.5s) 茶席特写：冒热气茶杯、水果塔，坐垫上的猫抬头看镜头
  {
    id: 'S12',
    name: 'tea-cat-closeup',
    focus: 'tea',
    catLookAtCamera: true,
    start: 69.0,
    end: 73.5,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [-8.65, 2.45, -0.55],
        [-7.85, 2.25, -1.45],
        [-6.45, 1.65, -2.95],
        [-6.30, 1.62, -2.65],
        u
      );
      return 33;
    },
  },
  // S13 (73.5–79.5s) 从画室内向外望：拉门框住甜点水池与远处完整朱红鸟居
  {
    id: 'S13',
    name: 'look-out-shoji',
    focus: 'look-out',
    start: 73.5,
    end: 79.5,
    eval(u, outPos, outTarget) {
      evalLinearShot(
        outPos,
        outTarget,
        [-7.85, 2.58, -2.05],
        [-6.85, 2.62, -1.65],
        [2.2, 1.65, 10.0],
        [4.2, 1.85, 10.4],
        u
      );
      return lerp(43, 42, u);
    },
  },
  // S14 (79.5–90.0s) 高空掠过剖开屋顶天窗与后缘杉竹林雾，半圈环绕柔和减速落定全景收尾
  {
    id: 'S14',
    name: 'roof-mist-orbit-finale',
    focus: 'overview',
    start: 79.5,
    end: 90.0,
    eval(u, outPos, outTarget) {
      // 结尾柔和停稳：开拍已在运动，末端连续减速至静止收尾
      const eased = 1.0 - Math.pow(1.0 - u, 2.15);
      const az = lerp(-2.35, 0.0, eased);
      const radius = lerp(16.5, 31.2, eased);
      const y = lerp(10.8, 18.5, eased);
      outPos.set(
        Math.sin(az) * radius,
        y,
        0.5 + Math.cos(az) * radius
      );
      outTarget.set(
        lerp(-6.2, 0.0, eased),
        lerp(3.6, 1.8, eased),
        lerp(-4.5, 0.5, eased)
      );
      return 38;
    },
  },
];

function evaluateTourShot(t, outPos, outTarget) {
  const clampedT = clamp(t, 0, TOUR_DURATION);
  let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
  for (let i = 0; i < TOUR_SHOTS.length; i++) {
    const s = TOUR_SHOTS[i];
    if (clampedT < s.end || i === TOUR_SHOTS.length - 1) {
      shot = s;
      break;
    }
  }
  const dur = Math.max(1e-6, shot.end - shot.start);
  const u = clamp((clampedT - shot.start) / dur, 0, 1);
  const fov = shot.eval(u, outPos, outTarget);

  const tourCue = {
    shot: shot.id,
    name: shot.name,
    focus: shot.focus,
    progress: u,
    foxAlert: Boolean(shot.foxAlert),
    highlight: Boolean(shot.highlight),
    catLookAtCamera: Boolean(shot.catLookAtCamera),
  };

  return { fov, tourCue };
}

function getClampedWindowSize() {
  const w = Math.min(MAX_EXPORT_WIDTH, Math.max(1, Math.floor(window.innerWidth || 1920)));
  const h = Math.min(MAX_EXPORT_HEIGHT, Math.max(1, Math.floor(window.innerHeight || 1080)));
  return { w, h };
}

export function installVideoExport({
  clock,
  camera,
  renderer,
  scene,
  pipeline,
  cameraController,
  updateScene,
  renderFrame,
}) {
  const runs = Object.freeze(['tour']);
  const tmpPos = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  let active = false;
  let currentFps = 60;
  let totalFrames = Math.round(TOUR_DURATION * 60);
  let lastWidth = 0;
  let lastHeight = 0;
  let savedViewId = 'overview';

  function applyCameraPose(pos, target, fov) {
    camera.up.set(0, 1, 0);
    camera.position.copy(pos);
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  }

  function ensureExportSize() {
    const { w, h } = getClampedWindowSize();
    if (w !== lastWidth || h !== lastHeight) {
      lastWidth = w;
      lastHeight = h;
      pipeline.resize(w, h, true);
    }
  }

  async function begin(runName = 'tour', options = {}) {
    if (runName !== 'tour') {
      throw new Error(`Unsupported videoExport run: ${String(runName)}`);
    }
    const fps = Number(options && options.fps !== undefined ? options.fps : 60);
    if (!Number.isFinite(fps) || fps <= 0) {
      throw new Error(`Invalid fps for videoExport.begin: ${String(options && options.fps)}`);
    }

    savedViewId = clock.activeViewId || 'overview';
    active = true;
    currentFps = fps;
    totalFrames = Math.round(TOUR_DURATION * fps);

    // 隐藏全部 UI 并禁用交互控制
    document.documentElement.dataset.exportMode = 'true';
    cameraController.setEnabled(false);

    // 按当前窗口尺寸（上限 3840×2160）调整管线
    lastWidth = 0;
    lastHeight = 0;
    ensureExportSize();

    // 重置确定性时钟并预热编译首帧
    const { fov, tourCue } = evaluateTourShot(0, tmpPos, tmpTarget);
    applyCameraPose(tmpPos, tmpTarget, fov);
    clock.cameraPos.copy(tmpPos);
    clock.cameraTarget.copy(tmpTarget);
    clock.setExportTime(0, tourCue);

    if (renderer && typeof renderer.compile === 'function') {
      renderer.compile(scene, camera);
    }
    updateScene(clock.getContext());
    renderFrame();

    const gl = renderer && typeof renderer.getContext === 'function' ? renderer.getContext() : null;
    if (gl && typeof gl.flush === 'function') {
      gl.flush();
    }
    await Promise.resolve();

    return { frames: totalFrames };
  }

  async function frame(i) {
    if (!active) {
      throw new Error('videoExport.frame() called before videoExport.begin()');
    }
    const frameIndex = Number(i);
    if (!Number.isFinite(frameIndex) || frameIndex < 0) {
      throw new Error(`Invalid frame index: ${String(i)}`);
    }

    ensureExportSize();

    const t = clamp(frameIndex / currentFps, 0, TOUR_DURATION);
    const { fov, tourCue } = evaluateTourShot(t, tmpPos, tmpTarget);

    applyCameraPose(tmpPos, tmpTarget, fov);
    clock.cameraPos.copy(tmpPos);
    clock.cameraTarget.copy(tmpTarget);
    clock.setExportTime(t, tourCue);

    updateScene(clock.getContext());
    renderFrame();

    const gl = renderer && typeof renderer.getContext === 'function' ? renderer.getContext() : null;
    if (gl && typeof gl.flush === 'function') {
      gl.flush();
    }
    await Promise.resolve();
  }

  function end() {
    if (!active) return;
    active = false;

    delete document.documentElement.dataset.exportMode;
    clock.mode = 'realtime';
    clock.dt = 0;
    clock.tourCue = null;

    pipeline.resize(window.innerWidth || 1920, window.innerHeight || 1080, false);
    cameraController.setEnabled(true);
    cameraController.goTo(savedViewId, true);
    updateScene(clock.getContext());
  }

  window.videoExport = Object.freeze({
    runs,
    begin,
    frame,
    end,
  });

  return window.videoExport;
}
