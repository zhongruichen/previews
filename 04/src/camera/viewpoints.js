import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BASE, STUDIO, sampleTerrainHeight } from '../core/layout.js';
import { clamp, lerp, smootherstep } from '../core/events.js';

/**
 * 17 个透视观景点定义（严格对齐 27×27 底座坐标系与文档第 12 节清单 + 风车架与小石像）
 * group: 'global' | 'shrine' | 'garden' | 'studio'
 */
const VIEWPOINTS = Object.freeze([
  {
    id: 'overview',
    code: '01',
    name: '全景',
    group: 'global',
    pos: [0.0, 18.5, 31.5],
    target: [0.0, 1.8, 0.5],
    fov: 38,
    minDistance: 14.0,
    maxDistance: 58.0,
    minPolarAngle: 0.24,
    maxPolarAngle: 1.46,
    minAzimuthAngle: -Infinity,
    maxAzimuthAngle: Infinity,
  },
  {
    id: 'cross-section',
    code: '02',
    name: '底座剖面',
    group: 'global',
    pos: [0.8, -0.6, 23.2],
    target: [0.0, -1.45, 12.2],
    fov: 35,
    minDistance: 6.5,
    maxDistance: 28.0,
    minPolarAngle: 0.95,
    maxPolarAngle: 1.66,
    minAzimuthAngle: -0.78,
    maxAzimuthAngle: 0.78,
    minZ: 14.2,
    allowBelowGround: true,
    minY: -3.2,
  },
  {
    id: 'torii',
    code: '03',
    name: '鸟居与参道',
    group: 'shrine',
    pos: [9.0, 2.35, 17.8],
    target: [9.0, 2.65, -2.2],
    fov: 40,
    minDistance: 5.5,
    maxDistance: 28.0,
    minPolarAngle: 0.45,
    maxPolarAngle: 1.64,
    minAzimuthAngle: -0.85,
    maxAzimuthAngle: 0.85,
  },
  {
    id: 'chozuya',
    code: '04',
    name: '手水舍',
    group: 'shrine',
    pos: [0.35, 4.55, -1.65],
    target: [3.60, 3.85, -6.40],
    fov: 38,
    minDistance: 2.8,
    maxDistance: 12.0,
    minPolarAngle: 0.35,
    maxPolarAngle: 1.52,
    minAzimuthAngle: -1.15,
    maxAzimuthAngle: 0.90,
  },
  {
    id: 'honden',
    code: '05',
    name: '社殿',
    group: 'shrine',
    pos: [8.4, 5.20, -1.2],
    target: [8.8, 4.65, -9.6],
    fov: 39,
    minDistance: 4.0,
    maxDistance: 16.0,
    minPolarAngle: 0.35,
    maxPolarAngle: 1.58,
    minAzimuthAngle: -0.95,
    maxAzimuthAngle: 0.95,
  },
  {
    id: 'inari',
    code: '06',
    name: '稻荷小祠',
    group: 'shrine',
    pos: [15.75, 5.10, -7.58],
    target: [12.15, 3.45, -10.2],
    fov: 37,
    minDistance: 3.0,
    maxDistance: 12.0,
    minPolarAngle: 0.38,
    maxPolarAngle: 1.50,
    minAzimuthAngle: -0.65,
    maxAzimuthAngle: 1.15,
  },
  {
    id: 'ginkgo-bench',
    code: '07',
    name: '御神木与红毡长凳',
    group: 'garden',
    pos: [3.2, 4.5, 4.8],
    target: [-1.5, 2.45, -4.2],
    fov: 44,
    minDistance: 4.5,
    maxDistance: 18.0,
    minPolarAngle: 0.35,
    maxPolarAngle: 1.48,
    minAzimuthAngle: -0.95,
    maxAzimuthAngle: 1.10,
  },
  {
    id: 'stream-karesansui',
    code: '08',
    name: '溪、小桥与枯山水',
    group: 'garden',
    pos: [-3.3, 6.1, 13.4],
    target: [-2.3, 0.45, 4.8],
    fov: 41,
    minDistance: 4.0,
    maxDistance: 18.0,
    minPolarAngle: 0.30,
    maxPolarAngle: 1.38,
    minAzimuthAngle: -1.10,
    maxAzimuthAngle: 1.10,
  },
  {
    id: 'gate-bonsai',
    code: '09',
    name: '庭门、盆景架与菊花台',
    group: 'garden',
    pos: [-10.2, 4.5, 19.2],
    target: [-9.2, 0.9, 6.8],
    fov: 42,
    minDistance: 4.5,
    maxDistance: 20.0,
    minPolarAngle: 0.35,
    maxPolarAngle: 1.42,
    minAzimuthAngle: -0.90,
    maxAzimuthAngle: 0.95,
  },
  {
    id: 'dessert-pool',
    code: '10',
    name: '甜点水池',
    group: 'garden',
    pos: [4.2, 5.2, 17.4],
    target: [0.0, 0.0, 10.2],
    fov: 38,
    minDistance: 2.8,
    maxDistance: 18.0,
    minPolarAngle: 0.28,
    maxPolarAngle: 1.36,
    minAzimuthAngle: -1.25,
    maxAzimuthAngle: 1.25,
  },
  {
    id: 'engawa-flowers',
    code: '11',
    name: '檐廊与花摊',
    group: 'studio',
    pos: [-8.6, 2.75, 4.35],
    target: [-10.65, 1.88, -0.15],
    fov: 37,
    minDistance: 3.0,
    maxDistance: 12.0,
    minPolarAngle: 0.42,
    maxPolarAngle: 1.48,
    minAzimuthAngle: -0.95,
    maxAzimuthAngle: 0.95,
  },
  {
    id: 'studio-overview',
    code: '12',
    name: '画室全貌',
    group: 'studio',
    pos: [-13.8, 9.6, 4.6],
    target: [-9.1, 2.35, -3.5],
    fov: 38,
    minDistance: 6.5,
    maxDistance: 22.0,
    minPolarAngle: 0.32,
    maxPolarAngle: 1.22,
    minAzimuthAngle: -1.15,
    maxAzimuthAngle: 0.55,
    studioCutawayGuard: true,
  },
  {
    id: 'orrery',
    code: '13',
    name: '观星球',
    group: 'studio',
    pos: [-7.10, 2.92, -2.25],
    target: [-9.60, 2.55, -3.40],
    fov: 35,
    minDistance: 2.2,
    maxDistance: 9.5,
    minPolarAngle: 0.52,
    maxPolarAngle: 1.54,
    minAzimuthAngle: 0.35,
    maxAzimuthAngle: 1.45,
    studioCutawayGuard: true,
  },
  {
    id: 'painting-tea',
    code: '14',
    name: '画画的角落与茶席',
    group: 'studio',
    pos: [-8.95, 3.72, 2.35],
    target: [-7.45, 1.90, -2.55],
    fov: 36,
    minDistance: 2.8,
    maxDistance: 10.5,
    minPolarAngle: 0.48,
    maxPolarAngle: 1.38,
    minAzimuthAngle: -0.85,
    maxAzimuthAngle: 0.55,
    studioCutawayGuard: true,
  },
  {
    id: 'study-nook',
    code: '15',
    name: '观星与读书的角落',
    group: 'studio',
    pos: [-14.5, 3.65, -1.6],
    target: [-11.15, 2.15, -5.35],
    fov: 36,
    minDistance: 2.5,
    maxDistance: 10.0,
    minPolarAngle: 0.58,
    maxPolarAngle: 1.40,
    minAzimuthAngle: -1.35,
    maxAzimuthAngle: -0.15,
    studioCutawayGuard: true,
  },
  {
    id: 'look-out',
    code: '16',
    name: '从拉门内向外望',
    group: 'studio',
    pos: [-7.95, 2.62, -1.75],
    target: [0.35, 1.35, 10.45],
    fov: 44,
    minDistance: 12.5,
    maxDistance: 17.5,
    minPolarAngle: 0.95,
    maxPolarAngle: 1.56,
    minAzimuthAngle: -2.85,
    maxAzimuthAngle: -2.05,
    studioInteriorBounds: true,
  },
  {
    id: 'pinwheels-jizo',
    code: '17',
    name: '风车架与小石像',
    group: 'garden',
    pos: [1.35, 2.85, 10.95],
    target: [5.70, 0.95, 6.85],
    fov: 39,
    minDistance: 2.5,
    maxDistance: 12.0,
    minPolarAngle: 0.45,
    maxPolarAngle: 1.48,
    minAzimuthAngle: -1.35,
    maxAzimuthAngle: 0.65,
  },
]);

const VIEWPOINT_MAP = new Map(VIEWPOINTS.map((vp, idx) => [vp.id, { vp, idx }]));

function evalQuadraticBezier(out, p0, p1, p2, t) {
  const it = 1 - t;
  const a = it * it;
  const b = 2 * it * t;
  const c = t * t;
  out.set(
    a * p0.x + b * p1.x + c * p2.x,
    a * p0.y + b * p1.y + c * p2.y,
    a * p0.z + b * p1.z + c * p2.z
  );
  return out;
}

const MOOD_MODES = Object.freeze([
  { id: 'afternoon', label: '午后', badge: '☀ 午后' },
  { id: 'dusk', label: '黄昏', badge: '🌇 黄昏' },
  { id: 'night', label: '观星夜', badge: '✦ 观星夜' },
]);
const MOOD_MODE_MAP = new Map(MOOD_MODES.map((m) => [m.id, m]));

export function createCameraController(options = {}) {
  const { camera, domElement, uiContainer, clock, setMood, getMood, onTriggerGust, onToggleAudio, isAudioEnabled, ctx } = options;
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;
  controls.panSpeed = 0.72;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.9;
  controls.screenSpacePanning = false;

  let activeIndex = 0;
  let enabled = true;
  let drawerOpen = false;
  let uiHidden = false;
  let currentMood = 'afternoon';

  function resolveExternalMood() {
    if (typeof getMood === 'function') return getMood();
    if (ctx && typeof ctx.getMood === 'function') return ctx.getMood();
    if (clock && typeof clock.getMood === 'function') return clock.getMood();
    if (clock && typeof clock.mood === 'string') return clock.mood;
    return null;
  }

  function invokeSetMood(mode) {
    if (typeof setMood === 'function') {
      setMood(mode);
    } else if (ctx && typeof ctx.setMood === 'function') {
      ctx.setMood(mode);
    } else if (clock && typeof clock.setMood === 'function') {
      clock.setMood(mode);
    }
  }

  // 平滑避障过渡状态（使用帧 dt 累加，不依赖系统墙钟时间）
  const transition = {
    active: false,
    elapsed: 0,
    duration: 1.0,
    fromPos: new THREE.Vector3(),
    midPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    fromFov: 38,
    toFov: 38,
  };
  const tmpPos = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  function applyConstraints(vp) {
    controls.minDistance = vp.minDistance;
    controls.maxDistance = vp.maxDistance;
    controls.minPolarAngle = vp.minPolarAngle;
    controls.maxPolarAngle = vp.maxPolarAngle;
    controls.minAzimuthAngle = vp.minAzimuthAngle;
    controls.maxAzimuthAngle = vp.maxAzimuthAngle;
  }

  function relaxConstraintsForTransition() {
    controls.minDistance = 0.5;
    controls.maxDistance = 120.0;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI - 0.05;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
  }

  function clampCameraCollision(vp) {
    // 限制平移目标点范围，防止拖离底座
    controls.target.x = clamp(controls.target.x, -BASE.HALF, BASE.HALF);
    controls.target.z = clamp(controls.target.z, -BASE.HALF, BASE.HALF);
    controls.target.y = clamp(controls.target.y, -2.5, 9.0);

    if (vp.minZ !== undefined && camera.position.z < vp.minZ) {
      camera.position.z = vp.minZ;
    }

    if (vp.allowBelowGround) {
      const floorY = vp.minY !== undefined ? vp.minY : BASE.SOIL_BOTTOM + 0.4;
      if (camera.position.y < floorY) {
        camera.position.y = floorY;
      }
      return;
    }

    // 地面防穿模
    const groundY = sampleTerrainHeight(camera.position.x, camera.position.z);
    const minAllowedY = groundY + 0.45;
    if (camera.position.y < minAllowedY) {
      camera.position.y = minAllowedY;
    }

    // 室内观景点防穿后墙/右墙
    if (vp.studioInteriorBounds) {
      camera.position.x = clamp(camera.position.x, STUDIO.room.minX + 0.65, STUDIO.room.maxX - 0.55);
      camera.position.z = clamp(camera.position.z, STUDIO.room.minZ + 0.65, STUDIO.shoji.z - 0.35);
      camera.position.y = clamp(camera.position.y, STUDIO.room.floorY + 0.85, STUDIO.room.beamY - 0.35);
    } else if (vp.studioCutawayGuard) {
      // 防止穿入后半未剖开屋顶及右墙内部
      if (
        camera.position.x > STUDIO.room.minX - 0.3 &&
        camera.position.x < STUDIO.room.maxX + 0.3 &&
        camera.position.z < STUDIO.roofCutZ &&
        camera.position.z > STUDIO.room.minZ - 0.3
      ) {
        if (camera.position.y > STUDIO.room.beamY - 0.25) {
          camera.position.z = STUDIO.roofCutZ + 0.15;
        }
      }
    }
  }

  function syncClockCamera() {
    if (!clock) return;
    clock.cameraPos.copy(camera.position);
    clock.cameraTarget.copy(controls.target);
    clock.activeViewId = VIEWPOINTS[activeIndex].id;
  }

  // 用户手动交互时立即接管控制
  const onControlStart = () => {
    if (transition.active) {
      transition.active = false;
      applyConstraints(VIEWPOINTS[activeIndex]);
    }
  };
  controls.addEventListener('start', onControlStart);

  // ── 和纸朱印极简 UI ──────────────────────────────────────────────
  let sealEl = null;
  let labelEl = null;
  let pillMoodEl = null;
  let pillAudioEl = null;
  let currentBtnEl = null;
  let gustBtnEl = null;
  let gustPulseTimer = null;
  let audioBtnEl = null;
  let audioEnabled = false;
  const chipElements = new Map();
  const moodBtnElements = new Map();

  function updateMoodUI(mode) {
    if (typeof mode === 'string' && MOOD_MODE_MAP.has(mode)) {
      currentMood = mode;
    }
    for (const [id, btn] of moodBtnElements.entries()) {
      const isActive = id === currentMood;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
    if (pillMoodEl) {
      const moodInfo = MOOD_MODE_MAP.get(currentMood) || MOOD_MODES[0];
      pillMoodEl.textContent = moodInfo.badge;
      pillMoodEl.dataset.mood = moodInfo.id;
    }
  }

  function updateAudioUI(nextEnabled) {
    audioEnabled = Boolean(nextEnabled);
    if (audioBtnEl) {
      audioBtnEl.classList.toggle('active', audioEnabled);
      audioBtnEl.setAttribute('aria-pressed', audioEnabled ? 'true' : 'false');
      audioBtnEl.textContent = audioEnabled ? '🔊 声景' : '🔇 声景';
    }
    if (pillAudioEl) {
      pillAudioEl.classList.toggle('active', audioEnabled);
    }
  }

  function triggerGustPulse() {
    if (!gustBtnEl) return;
    if (gustPulseTimer !== null) {
      clearTimeout(gustPulseTimer);
      gustPulseTimer = null;
    }
    gustBtnEl.classList.remove('vp-gust-pulse');
    void gustBtnEl.offsetWidth;
    gustBtnEl.classList.add('vp-gust-pulse');
    gustPulseTimer = setTimeout(() => {
      gustPulseTimer = null;
      if (gustBtnEl) {
        gustBtnEl.classList.remove('vp-gust-pulse');
      }
    }, 440);
  }

  function invokeTriggerGust() {
    if (typeof onTriggerGust === 'function') {
      const triggered = onTriggerGust();
      if (triggered !== false) {
        triggerGustPulse();
      }
    }
  }

  function invokeToggleAudio() {
    if (typeof onToggleAudio === 'function') {
      const next = onToggleAudio();
      updateAudioUI(next);
    }
  }

  function selectMood(mode, notifyExternal = true) {
    if (!moodBtnElements.has(mode)) return;
    currentMood = mode;
    updateMoodUI(mode);
    if (notifyExternal) {
      invokeSetMood(mode);
    }
  }

  function cycleMood() {
    const idx = MOOD_MODES.findIndex((m) => m.id === currentMood);
    const next = MOOD_MODES[(idx + 1 + MOOD_MODES.length) % MOOD_MODES.length].id;
    selectMood(next, true);
  }

  function setDrawerOpen(open) {
    drawerOpen = Boolean(open);
    if (!uiContainer) return;
    uiContainer.classList.toggle('vp-open', drawerOpen);
    if (currentBtnEl) {
      currentBtnEl.setAttribute('aria-expanded', drawerOpen ? 'true' : 'false');
    }
  }

  function updateUIState() {
    const vp = VIEWPOINTS[activeIndex];
    if (sealEl) sealEl.textContent = vp.code;
    if (labelEl) labelEl.textContent = vp.name;
    for (const [id, el] of chipElements.entries()) {
      const isActive = id === vp.id;
      el.classList.toggle('active', isActive);
      el.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }
  }

  const onDomPointerDown = () => {
    if (drawerOpen) setDrawerOpen(false);
  };

  function buildUI() {
    if (!uiContainer) return;
    uiContainer.innerHTML = '';

    // 折叠抽屉（置于胶囊上方）
    const drawer = document.createElement('div');
    drawer.className = 'vp-drawer';
    drawer.setAttribute('role', 'listbox');
    drawer.setAttribute('aria-label', '全部观景点');

    // 抽屉顶部极简和风氛围切换条（午后 / 黄昏 / 观星夜，随 .vp-root 自动隐显）
    const moodBar = document.createElement('div');
    moodBar.className = 'vp-mood-bar';
    moodBar.setAttribute('role', 'group');
    moodBar.setAttribute('aria-label', '时段氛围切换');
    for (const m of MOOD_MODES) {
      const mBtn = document.createElement('button');
      mBtn.type = 'button';
      mBtn.className = 'vp-mood-btn';
      mBtn.dataset.mood = m.id;
      mBtn.textContent = m.label;
      mBtn.title = `切换至${m.label}氛围 (快捷键 M 循环)`;
      mBtn.setAttribute('aria-pressed', m.id === currentMood ? 'true' : 'false');
      mBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectMood(m.id, true);
      });
      moodBar.appendChild(mBtn);
      moodBtnElements.set(m.id, mBtn);
    }

    const divider = document.createElement('span');
    divider.className = 'vp-bar-divider';
    divider.setAttribute('aria-hidden', 'true');
    moodBar.appendChild(divider);

    const gustBtn = document.createElement('button');
    gustBtn.type = 'button';
    gustBtn.className = 'vp-action-btn vp-gust-btn';
    gustBtn.dataset.action = 'gust';
    gustBtn.textContent = '🍃 秋风';
    gustBtn.title = '触发一阵秋风 (快捷键 G)';
    gustBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      invokeTriggerGust();
    });
    gustBtn.addEventListener('animationend', () => {
      gustBtn.classList.remove('vp-gust-pulse');
      if (gustPulseTimer !== null) {
        clearTimeout(gustPulseTimer);
        gustPulseTimer = null;
      }
    });
    moodBar.appendChild(gustBtn);
    gustBtnEl = gustBtn;

    const audioBtn = document.createElement('button');
    audioBtn.type = 'button';
    audioBtn.className = 'vp-action-btn vp-audio-btn';
    audioBtn.dataset.action = 'audio';
    audioBtn.textContent = '🔇 声景';
    audioBtn.title = '开启/静音自然声景 (快捷键 S)';
    audioBtn.setAttribute('aria-pressed', 'false');
    audioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      invokeToggleAudio();
    });
    moodBar.appendChild(audioBtn);
    audioBtnEl = audioBtn;

    drawer.appendChild(moodBar);

    for (const vp of VIEWPOINTS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'vp-chip';
      chip.dataset.vpId = vp.id;
      chip.setAttribute('role', 'option');
      chip.setAttribute('aria-selected', 'false');

      const dot = document.createElement('span');
      dot.className = `vp-dot vp-dot-${vp.group}`;
      chip.appendChild(dot);

      const text = document.createElement('span');
      text.textContent = `${vp.code} ${vp.name}`;
      chip.appendChild(text);

      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        goTo(vp.id, false);
        setDrawerOpen(false);
      });

      drawer.appendChild(chip);
      chipElements.set(vp.id, chip);
    }

    // 主切换胶囊
    const pill = document.createElement('div');
    pill.className = 'vp-pill';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'vp-nav-btn';
    prevBtn.setAttribute('aria-label', '上一个观景点');
    prevBtn.title = '上一个观景点 (←)';
    prevBtn.textContent = '‹';
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      stepViewpoint(-1);
    });

    const currentBtn = document.createElement('button');
    currentBtn.type = 'button';
    currentBtn.className = 'vp-current-btn';
    currentBtn.setAttribute('aria-expanded', 'false');
    currentBtn.title = '展开全部 17 个观景点';

    const seal = document.createElement('span');
    seal.className = 'vp-seal';
    seal.textContent = VIEWPOINTS[0].code;

    const label = document.createElement('span');
    label.textContent = VIEWPOINTS[0].name;

    const pillMood = document.createElement('span');
    pillMood.className = 'vp-pill-mood';
    pillMood.dataset.mood = currentMood;
    pillMood.textContent = (MOOD_MODE_MAP.get(currentMood) || MOOD_MODES[0]).badge;

    const pillAudio = document.createElement('span');
    pillAudio.className = 'vp-pill-audio';
    pillAudio.setAttribute('aria-hidden', 'true');
    pillAudio.textContent = '♪';

    const chevron = document.createElement('span');
    chevron.className = 'vp-chevron';
    chevron.textContent = '▴';

    currentBtn.appendChild(seal);
    currentBtn.appendChild(label);
    currentBtn.appendChild(pillMood);
    currentBtn.appendChild(pillAudio);
    currentBtn.appendChild(chevron);
    currentBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setDrawerOpen(!drawerOpen);
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'vp-nav-btn';
    nextBtn.setAttribute('aria-label', '下一个观景点');
    nextBtn.title = '下一个观景点 (→)';
    nextBtn.textContent = '›';
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      stepViewpoint(1);
    });

    pill.appendChild(prevBtn);
    pill.appendChild(currentBtn);
    pill.appendChild(nextBtn);

    uiContainer.appendChild(drawer);
    uiContainer.appendChild(pill);

    sealEl = seal;
    labelEl = label;
    pillMoodEl = pillMood;
    pillAudioEl = pillAudio;
    currentBtnEl = currentBtn;

    const extMood = resolveExternalMood();
    updateMoodUI(extMood || currentMood);
    updateAudioUI(typeof isAudioEnabled === 'function' ? isAudioEnabled() : false);

    // 点击画布外部收起抽屉
    domElement.addEventListener('pointerdown', onDomPointerDown);
  }

  function stepViewpoint(delta) {
    const nextIdx = (activeIndex + delta + VIEWPOINTS.length) % VIEWPOINTS.length;
    goTo(VIEWPOINTS[nextIdx].id, false);
  }

  function goTo(idOrIndex, immediate = false) {
    let entry = null;
    if (typeof idOrIndex === 'number') {
      const idx = clamp(Math.floor(idOrIndex), 0, VIEWPOINTS.length - 1);
      entry = { vp: VIEWPOINTS[idx], idx };
    } else if (typeof idOrIndex === 'string') {
      entry = VIEWPOINT_MAP.get(idOrIndex) || null;
    }
    if (!entry) return false;

    const { vp, idx } = entry;
    activeIndex = idx;
    updateUIState();

    if (immediate) {
      transition.active = false;
      camera.up.set(0, 1, 0);
      camera.position.set(vp.pos[0], vp.pos[1], vp.pos[2]);
      controls.target.set(vp.target[0], vp.target[1], vp.target[2]);
      if (Math.abs(camera.fov - vp.fov) > 1e-4) {
        camera.fov = vp.fov;
        camera.updateProjectionMatrix();
      }
      applyConstraints(vp);
      controls.update();
      clampCameraCollision(vp);
      camera.lookAt(controls.target);
      syncClockCamera();
      return true;
    }

    // 平滑弧线避障过渡
    transition.fromPos.copy(camera.position);
    transition.toPos.set(vp.pos[0], vp.pos[1], vp.pos[2]);
    transition.fromTarget.copy(controls.target);
    transition.toTarget.set(vp.target[0], vp.target[1], vp.target[2]);
    transition.fromFov = camera.fov;
    transition.toFov = vp.fov;

    const dist = transition.fromPos.distanceTo(transition.toPos);
    transition.duration = clamp(0.75 + dist * 0.03, 0.85, 1.55);
    transition.elapsed = 0;

    transition.midPos.lerpVectors(transition.fromPos, transition.toPos, 0.5);
    if (dist > 3.5 && !vp.allowBelowGround) {
      const lift = Math.min(4.6, dist * 0.16);
      transition.midPos.y += lift;
      const midGround = sampleTerrainHeight(transition.midPos.x, transition.midPos.z);
      if (transition.midPos.y < midGround + 1.2) {
        transition.midPos.y = midGround + 1.2;
      }
      // 跨画室或社殿建筑区域时，Safe-Arc 中点最低抬升至 6.8m 避免穿屋顶或墙体
      const crossesStudio =
        (transition.midPos.x >= STUDIO.platform.minX - 0.8 &&
          transition.midPos.x <= STUDIO.platform.maxX + 0.8 &&
          transition.midPos.z >= STUDIO.platform.minZ - 0.8 &&
          transition.midPos.z <= STUDIO.platform.maxZ + 0.8) ||
        ((transition.fromPos.x < -4.0) !== (transition.toPos.x < -4.0) &&
          transition.midPos.z < 1.5 &&
          transition.midPos.z > -9.5);
      const crossesShrine =
        transition.midPos.x >= 2.5 &&
        transition.midPos.x <= 13.5 &&
        transition.midPos.z <= -4.5 &&
        transition.midPos.z >= -13.5;
      if ((crossesStudio || crossesShrine) && transition.midPos.y < 6.8) {
        transition.midPos.y = 6.8;
      }
    } else if (vp.allowBelowGround) {
      // 切换到剖面观景点时确保中点不穿入底座前缘
      transition.midPos.z = Math.max(transition.midPos.z, 17.5);
    }

    relaxConstraintsForTransition();
    transition.active = true;
    syncClockCamera();
    return true;
  }

  // 键盘快捷键：←/→、[ / ]、1–9 / 0、R 复位、H 隐显切换条、M 氛围切换
  const onKeyDown = (e) => {
    if (!enabled) return;
    if (document.documentElement.dataset.exportMode === 'true') return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === 'ArrowLeft' || e.key === '[') {
      e.preventDefault();
      stepViewpoint(-1);
    } else if (e.key === 'ArrowRight' || e.key === ']') {
      e.preventDefault();
      stepViewpoint(1);
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < VIEWPOINTS.length) {
        e.preventDefault();
        goTo(VIEWPOINTS[idx].id, false);
      }
    } else if (e.key === '0') {
      e.preventDefault();
      goTo(VIEWPOINTS[9].id, false);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      goTo(VIEWPOINTS[activeIndex].id, false);
    } else if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      uiHidden = !uiHidden;
      if (uiContainer) {
        uiContainer.classList.toggle('vp-hidden', uiHidden);
        if (uiHidden) setDrawerOpen(false);
      }
    } else if (e.key === 'm' || e.key === 'M') {
      if (!e.defaultPrevented) {
        e.preventDefault();
        cycleMood();
      } else {
        const ext = resolveExternalMood();
        if (ext) updateMoodUI(ext);
      }
    } else if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      invokeTriggerGust();
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      invokeToggleAudio();
    } else if (e.key === 'Escape' && drawerOpen) {
      setDrawerOpen(false);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const onMoodChangeEvent = (e) => {
    const detail = e && e.detail;
    const mode = typeof detail === 'string' ? detail : detail && detail.mode;
    if (mode) updateMoodUI(mode);
  };
  window.addEventListener('moodchange', onMoodChangeEvent);
  window.addEventListener('scene-mood-change', onMoodChangeEvent);

  function update(dt) {
    if (!enabled) return;

    const vp = VIEWPOINTS[activeIndex];
    if (transition.active) {
      const step = Math.min(Math.max(dt || 0, 0), 0.05);
      transition.elapsed += step;
      const rawT = clamp(transition.elapsed / transition.duration, 0, 1);
      const u = smootherstep(0, 1, rawT);

      evalQuadraticBezier(tmpPos, transition.fromPos, transition.midPos, transition.toPos, u);
      tmpTarget.lerpVectors(transition.fromTarget, transition.toTarget, u);
      const nextFov = lerp(transition.fromFov, transition.toFov, u);

      camera.up.set(0, 1, 0);
      camera.position.copy(tmpPos);
      controls.target.copy(tmpTarget);
      if (Math.abs(camera.fov - nextFov) > 1e-4) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(controls.target);

      if (rawT >= 1) {
        transition.active = false;
        applyConstraints(vp);
        controls.update();
        clampCameraCollision(vp);
        camera.lookAt(controls.target);
      }
    } else {
      controls.update();
      clampCameraCollision(vp);
      camera.lookAt(controls.target);
    }

    syncClockCamera();
    const extMood = resolveExternalMood();
    if (extMood && extMood !== currentMood) {
      updateMoodUI(extMood);
    }
    if (typeof isAudioEnabled === 'function') {
      const extAudio = Boolean(isAudioEnabled());
      if (extAudio !== audioEnabled) {
        updateAudioUI(extAudio);
      }
    }
  }

  function setEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    controls.enabled = enabled;
    if (!enabled) {
      transition.active = false;
      setDrawerOpen(false);
    }
  }

  function getViewpoints() {
    return VIEWPOINTS.map((vp) => ({
      id: vp.id,
      code: vp.code,
      name: vp.name,
      group: vp.group,
      pos: [...vp.pos],
      target: [...vp.target],
      fov: vp.fov,
    }));
  }

  buildUI();
  goTo('overview', true);

  function dispose() {
    if (gustPulseTimer !== null) {
      clearTimeout(gustPulseTimer);
      gustPulseTimer = null;
    }
    gustBtnEl = null;
    pillAudioEl = null;
    audioBtnEl = null;
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('moodchange', onMoodChangeEvent);
    window.removeEventListener('scene-mood-change', onMoodChangeEvent);
    if (domElement) {
      domElement.removeEventListener('pointerdown', onDomPointerDown);
    }
    controls.removeEventListener('start', onControlStart);
    controls.dispose();
    chipElements.clear();
    moodBtnElements.clear();
    if (uiContainer) {
      uiContainer.innerHTML = '';
      uiContainer.classList.remove('vp-open', 'vp-hidden');
    }
  }

  return {
    update,
    goTo,
    getViewpoints,
    setEnabled,
    setMoodUI: updateMoodUI,
    syncMood: updateMoodUI,
    setAudioUI: updateAudioUI,
    syncAudioUi: updateAudioUI,
    dispose,
    controls,
  };
}
