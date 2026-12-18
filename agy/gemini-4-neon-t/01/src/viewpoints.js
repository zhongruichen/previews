import * as THREE from 'three';

/**
 * All 16 curated perspective viewpoints (Section 12), each with its own orbit center,
 * ideal framing, and safe angular/distance limits so users can freely inspect details
 * without clipping inside walls, roofs, or the diorama floor.
 */
export const VIEWPOINTS = [
  {
    id: 'panorama',
    name: '全景',
    pos: [1.6, 17.8, 40.5],
    target: [0.0, 2.5, -0.4],
    fov: 38,
    minDist: 10, maxDist: 65,
    minPolar: 0.22, maxPolar: 1.52,
  },
  {
    id: 'cutaway',
    name: '底座剖面',
    pos: [0.6, -0.6, 22.8],
    target: [0.0, -1.25, 11.4],
    fov: 36,
    minDist: 5, maxDist: 28,
    minPolar: 0.95, maxPolar: 1.72,
    minAzimuth: -1.1, maxAzimuth: 1.1,
  },
  {
    id: 'torii',
    name: '鸟居与参道',
    pos: [7.6, 2.2, 16.4],
    target: [7.6, 3.3, 1.5],
    fov: 42,
    minDist: 3.5, maxDist: 22,
    minPolar: 0.35, maxPolar: 1.50,
    minAzimuth: -1.05, maxAzimuth: 1.05,
  },
  {
    id: 'chozuya',
    name: '手水舍',
    pos: [2.8, 5.4, -0.4],
    target: [2.95, 4.35, -5.25],
    fov: 40,
    minDist: 2.2, maxDist: 12,
    minPolar: 0.40, maxPolar: 1.48,
    minAzimuth: -1.1, maxAzimuth: 1.1,
  },
  {
    id: 'shrine',
    name: '社殿',
    pos: [6.8, 5.85, -0.2],
    target: [7.2, 5.05, -8.35],
    fov: 42,
    minDist: 2.8, maxDist: 16,
    minPolar: 0.38, maxPolar: 1.48,
    minAzimuth: -1.2, maxAzimuth: 1.2,
  },
  {
    id: 'inari',
    name: '稻荷小祠',
    pos: [10.02, 4.55, -5.12],
    target: [10.52, 4.18, -9.95],
    fov: 46,
    minDist: 1.6, maxDist: 9,
    minPolar: 0.48, maxPolar: 1.48,
    minAzimuth: -0.75, maxAzimuth: 0.45,
  },
  {
    id: 'ginkgo',
    name: '御神木与长凳',
    pos: [-1.8, 4.35, 7.8],
    target: [-0.15, 4.25, -4.35],
    fov: 44,
    minDist: 3.0, maxDist: 18,
    minPolar: 0.32, maxPolar: 1.48,
  },
  {
    id: 'stream',
    name: '溪桥与枯山水',
    pos: [-3.8, 5.8, 12.8],
    target: [-2.1, 0.35, 5.1],
    fov: 42,
    minDist: 3.2, maxDist: 18,
    minPolar: 0.30, maxPolar: 1.46,
  },
  {
    id: 'gate',
    name: '庭门与盆景台',
    pos: [-12.2, 4.4, 15.8],
    target: [-8.2, 1.0, 6.2],
    fov: 40,
    minDist: 3.2, maxDist: 18,
    minPolar: 0.30, maxPolar: 1.46,
  },
  {
    id: 'pond',
    name: '甜点水池',
    pos: [2.8, 5.6, 16.8],
    target: [0.3, -0.05, 9.2],
    fov: 40,
    minDist: 3.0, maxDist: 16,
    minPolar: 0.28, maxPolar: 1.46,
  },
  {
    id: 'flowerStall',
    name: '檐廊与花摊',
    pos: [-8.2, 3.4, 3.6],
    target: [-8.6, 2.55, -0.5],
    fov: 40,
    minDist: 1.8, maxDist: 10,
    minPolar: 0.55, maxPolar: 1.45,
    minAzimuth: -1.15, maxAzimuth: 1.15,
  },
  {
    id: 'atelierOverview',
    name: '画室全貌',
    pos: [-12.8, 10.6, 5.4],
    target: [-7.0, 2.6, -3.6],
    fov: 40,
    minDist: 4.0, maxDist: 19,
    minPolar: 0.32, maxPolar: 1.38,
    minAzimuth: -1.45, maxAzimuth: 0.65,
  },
  {
    id: 'orrery',
    name: '观星球',
    pos: [-5.65, 3.35, -1.45],
    target: [-6.85, 3.28, -4.05],
    fov: 40,
    minDist: 1.4, maxDist: 6.5,
    minPolar: 0.45, maxPolar: 1.42,
    minAzimuth: -1.25, maxAzimuth: 0.95,
  },
  {
    id: 'paintingTea',
    name: '画角与茶席',
    pos: [-11.35, 3.65, -2.15],
    target: [-6.85, 2.25, -2.35],
    fov: 46,
    minDist: 1.6, maxDist: 7.5,
    minPolar: 0.52, maxPolar: 1.42,
    minAzimuth: -1.75, maxAzimuth: 0.45,
  },
  {
    id: 'study',
    name: '观星读书角',
    pos: [-7.75, 3.45, -3.15],
    target: [-9.25, 2.45, -5.75],
    fov: 48,
    minDist: 1.4, maxDist: 6.5,
    minPolar: 0.50, maxPolar: 1.40,
    minAzimuth: -0.25, maxAzimuth: 1.55,
  },
  {
    id: 'lookOut',
    name: '从拉门向外望',
    pos: [-6.15, 2.95, -2.25],
    target: [2.2, 1.35, 9.2],
    fov: 50,
    minDist: 2.5, maxDist: 18,
    minPolar: 1.15, maxPolar: 1.62,
  },
];

export function createViewpointManager(camera, controls) {
  let currentIndex = 0;
  let transition = null;

  const dock = document.getElementById('vp-dock');
  const drawer = document.getElementById('vp-drawer');
  const labelEl = document.getElementById('vp-label');
  const toggleBtn = document.getElementById('vp-toggle');
  const prevBtn = document.getElementById('vp-prev');
  const nextBtn = document.getElementById('vp-next');
  const itemButtons = [];

  function applyLimits(vp) {
    controls.minDistance = vp.minDist ?? 2;
    controls.maxDistance = vp.maxDist ?? 50;
    controls.minPolarAngle = vp.minPolar ?? 0.25;
    controls.maxPolarAngle = vp.maxPolar ?? 1.52;
    controls.minAzimuthAngle = vp.minAzimuth !== undefined ? vp.minAzimuth : -Infinity;
    controls.maxAzimuthAngle = vp.maxAzimuth !== undefined ? vp.maxAzimuth : Infinity;
  }

  function updateUI() {
    const vp = VIEWPOINTS[currentIndex];
    if (labelEl) labelEl.textContent = vp.name;
    itemButtons.forEach((btn, i) => btn.classList.toggle('active', i === currentIndex));
  }

  function setDrawerOpen(open) {
    if (!dock) return;
    dock.classList.toggle('open', open);
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(open));
  }

  function goTo(indexOrId, instant = false) {
    let idx = typeof indexOrId === 'number'
      ? ((indexOrId % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length
      : VIEWPOINTS.findIndex((v) => v.id === indexOrId);
    if (idx < 0) idx = 0;
    currentIndex = idx;
    const vp = VIEWPOINTS[idx];
    updateUI();

    if (instant) {
      transition = null;
      // Temporarily relax azimuth limits while snapping camera directly
      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
      controls.minDistance = 0.5;
      controls.maxDistance = 120;
      camera.fov = vp.fov ?? 38;
      camera.updateProjectionMatrix();
      camera.position.set(...vp.pos);
      controls.target.set(...vp.target);
      controls.update();
      applyLimits(vp);
      return;
    }

    // Smooth camera transition (relax limits during flight, re-apply on arrival)
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minDistance = 0.5;
    controls.maxDistance = 120;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI - 0.05;

    transition = {
      startPos: camera.position.clone(),
      endPos: new THREE.Vector3(...vp.pos),
      startTarget: controls.target.clone(),
      endTarget: new THREE.Vector3(...vp.target),
      startFov: camera.fov,
      endFov: vp.fov ?? 38,
      elapsed: 0,
      duration: 1.05,
      vp,
    };
  }

  // Cancel active smooth transition immediately if the user grabs the camera
  controls.addEventListener('start', () => {
    if (transition) {
      applyLimits(transition.vp);
      transition = null;
    }
  });

  // Build 16-item viewpoint drawer
  if (drawer) {
    VIEWPOINTS.forEach((vp, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vp-item';
      btn.setAttribute('role', 'listitem');
      btn.innerHTML = `<span class="vp-num">${String(i + 1).padStart(2, '0')}</span><span>${vp.name}</span>`;
      btn.addEventListener('click', () => {
        goTo(i, false);
        setDrawerOpen(false);
      });
      drawer.appendChild(btn);
      itemButtons.push(btn);
    });
  }

  toggleBtn?.addEventListener('click', () => {
    setDrawerOpen(!dock.classList.contains('open'));
  });
  prevBtn?.addEventListener('click', () => goTo(currentIndex - 1, false));
  nextBtn?.addEventListener('click', () => goTo(currentIndex + 1, false));

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('export-mode')) return;
    if (e.key === 'ArrowRight' || e.key === ']') goTo(currentIndex + 1, false);
    else if (e.key === 'ArrowLeft' || e.key === '[') goTo(currentIndex - 1, false);
    else if (e.key === 'v' || e.key === 'V') setDrawerOpen(!dock?.classList.contains('open'));
    else if (e.key === 'Escape') setDrawerOpen(false);
    else if (e.key >= '1' && e.key <= '9') goTo(parseInt(e.key, 10) - 1, false);
    else if (e.key === '0') goTo(9, false);
  });

  // Close drawer when clicking outside the dock
  window.addEventListener('pointerdown', (e) => {
    if (dock?.classList.contains('open') && !dock.contains(e.target)) {
      setDrawerOpen(false);
    }
  });

  function update(dt) {
    if (!transition) return;
    transition.elapsed += dt;
    const raw = Math.min(1, transition.elapsed / transition.duration);
    // Smooth cubic ease-in-out
    const k = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    camera.position.lerpVectors(transition.startPos, transition.endPos, k);
    controls.target.lerpVectors(transition.startTarget, transition.endTarget, k);
    camera.fov = transition.startFov + (transition.endFov - transition.startFov) * k;
    camera.updateProjectionMatrix();
    if (raw >= 1) {
      applyLimits(transition.vp);
      transition = null;
    }
  }

  function restoreCurrent() {
    goTo(currentIndex, true);
  }

  // Initialize immediately at default Panorama
  goTo(0, true);

  return { goTo, update, restoreCurrent, getCurrent: () => VIEWPOINTS[currentIndex] };
}
