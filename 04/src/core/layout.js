/**
 * 统一空间布局与尺度契约（锁定版：27.0 × 27.0 正方形底座，1 单位 = 1 米）
 * 原点 (0, 0, 0) 位于底座平面几何中心、庭院基准地坪表面。
 * +X 向右（神社/鸟居侧），-X 向左（画室/庭门侧），+Y 向上，+Z 向前（水池剖面/观看者侧），-Z 向后。
 */

export const BASE = Object.freeze({
  SIZE: 27.0,
  HALF: 13.5,
  CELL: 9.0,
  SOIL_BOTTOM: -3.6,
  PEDESTAL_BOTTOM: -3.85,
  LAYERS: {
    HUMUS: { top: 0.0, bottom: -0.35 },
    BROWN: { top: -0.35, bottom: -1.45 },
    GRAVEL: { top: -1.45, bottom: -2.55 },
    ROCK: { top: -2.55, bottom: -3.60 },
  },
});

export const ELEVATION = Object.freeze({
  COURTYARD: 0.0,
  STUDIO_PLATFORM: 1.20,
  STUDIO_FLOOR: 1.26,
  STUDIO_EAVE: 3.95,
  STUDIO_RIDGE: 5.80,
  SHRINE_PLATEAU: 2.80,
});

export const PLATEAU = Object.freeze({
  minX: -3.0,
  maxX: 13.5,
  minZ: -13.5,
  maxZ: -5.2,
  footOffset: 0.35,
  y: ELEVATION.SHRINE_PLATEAU,
  waterfallNotch: { minX: 2.2, maxX: 3.2, z: -5.55, centerX: 2.7 },
  stairNotch: { minX: 7.2, maxX: 10.8, clearMinX: 7.6, clearMaxX: 10.4 },
});

export const STUDIO = Object.freeze({
  platform: { minX: -13.0, maxX: -4.3, minZ: -7.0, maxZ: 0.6, y: 1.20, thickness: 0.15 },
  room: { minX: -12.8, maxX: -5.4, minZ: -6.8, maxZ: -0.8, floorY: 1.26, beamY: 3.76, ridgeY: 5.80 },
  roofCutZ: -2.5,
  leftWallX: -12.8,
  leftWallLowY: 1.78,
  skylight: { x: -9.60, y: 5.42, z: -3.40, radius: 0.85 },
  orrery: { x: -9.60, y: 2.55, z: -3.40, baseY: 1.26, radius: 0.92 },
  roundWindow: { x: -5.40, y: 2.75, z: -5.40, radius: 0.78 },
  shoji: { z: -0.80, closedMinX: -12.6, closedMaxX: -9.6, openMinX: -9.6, openMaxX: -5.6, height: 2.10 },
  engawaSteps: { x: -8.0, zStart: 0.6, zEnd: 1.6, width: 1.6, steppingStone: { x: -8.0, z: 1.95 } },
  flowerStall: { x: -10.9, y: 1.20, z: -0.05, width: 2.6, depth: 0.95 },
  telescope: { x: -4.85, y: 1.20, z: 0.12 },
  rainChain: { x: -4.15, z: 0.82 },
  interior: {
    easel: { x: -8.35, y: 1.26, z: -1.75, rotY: 0.42 },
    teaTable: { x: -6.55, y: 1.26, z: -3.15 },
    hibachi: { x: -6.05, y: 1.26, z: -3.85 },
    catCushion: { x: -6.10, y: 1.26, z: -2.35 },
    studyDesk: { x: -11.45, y: 1.26, z: -5.15 },
    bookshelf: { x: -11.45, y: 1.26, z: -6.45 },
    tokonoma: { x: -7.70, y: 1.26, z: -6.35 },
    credenza: { x: -5.95, y: 1.26, z: -6.25 },
  },
});

export const POOL = Object.freeze({
  x: 0.0,
  z: 10.20,
  outerRadius: 4.45,
  innerRadius: 4.08,
  crustTopY: 0.24,
  waterY: -0.12,
  floorY: -1.50,
  crustBottomY: -1.75,
  frontCutZ: 13.50,
  sliceAngleCenter: (41 * Math.PI) / 180,
  sliceHalfSpan: (13 * Math.PI) / 180,
  slicePullOut: 0.78,
  stool: { x: 4.58, y: 0.0, z: 7.92 },
  dwarfLantern: { x: -4.15, y: 0.0, z: 7.05 },
  limeSteppingStones: [
    { x: -2.75, z: 8.15, r: 0.48 },
    { x: -1.85, z: 7.25, r: 0.52 },
    { x: -0.45, z: 7.00, r: 0.46 },
    { x: 0.95, z: 7.15, r: 0.50 },
    { x: 2.35, z: 7.50, r: 0.47 },
  ],
});

export const SHRINE = Object.freeze({
  axisX: 9.0,
  torii: { x: 9.0, y: 0.0, z: 10.80, width: 5.2, height: 4.70, pillarSpan: 3.4 },
  stonePillar: { x: 11.75, y: 0.0, z: 11.35 },
  steps: {
    x: 9.0,
    width: 2.8,
    zBottom: 3.60,
    zMidStart: 0.10,
    zMidEnd: -1.30,
    zTop: -4.80,
    midY: 1.40,
    topY: 2.80,
  },
  honden: { x: 9.0, y: 2.80, z: -9.80, width: 5.2, depth: 4.4, ridgeY: 6.65, chigiTopY: 7.35 },
  komainu: [
    { x: 7.15, y: 2.80, z: -6.80, rotY: 0.25 },
    { x: 10.85, y: 2.80, z: -6.80, rotY: -0.25 },
  ],
  chozuya: { x: 3.60, y: 2.80, z: -6.40 },
  emaRack: { x: 5.50, y: 2.80, z: -8.40, rotY: 0.35 },
  omikujiRack: { x: 5.20, y: 2.80, z: -6.90, rotY: 0.30 },
  sakeBarrels: { x: 5.55, y: 2.80, z: -10.45, rotY: Math.PI / 2 },
  inari: {
    shrine: { x: 12.15, y: 2.80, z: -11.80 },
    toriiX: 12.15,
    toriiZs: [-8.1, -8.75, -9.4, -10.05, -10.7],
    foxes: [
      { x: 11.55, y: 2.80, z: -11.08 },
      { x: 12.75, y: 2.80, z: -11.08 },
    ],
  },
  lanternPairs: [
    { xL: 6.65, xR: 11.35, y: 0.0, z: 3.20 },
    { xL: 6.65, xR: 11.35, y: 1.40, z: -0.60 },
    { xL: 6.65, xR: 11.35, y: 2.80, z: -4.90 },
  ],
});

export const GARDEN = Object.freeze({
  ginkgo: { x: -2.00, y: 2.80, z: -5.40, topY: 11.60, canopyRadius: 4.05 },
  stoneHokora: { x: -0.65, y: 2.80, z: -6.10 },
  benchGroup: {
    bench: { x: -1.60, y: 0.0, z: -3.50 },
    umbrella: { x: -2.45, y: 0.0, z: -3.85 },
    leafPile: { x: 0.45, y: 0.0, z: -3.90 },
  },
  gateGroup: {
    gate: { x: -10.0, y: 0.0, z: 12.40 },
    mailbox: { x: -11.35, y: 0.0, z: 12.75 },
    bicycle: { x: -8.15, y: 0.0, z: 12.15 },
    well: { x: -11.40, y: 0.0, z: 8.40 },
  },
  karesansui: { x: -6.45, y: 0.02, z: 7.70, width: 3.50, depth: 5.00 },
  bonsaiGroup: {
    bonsaiRack: { x: -10.45, y: 0.0, z: 2.30 },
    goldfishVat: { x: -11.80, y: 0.0, z: 2.55 },
    chrysanthemumStand: { x: -6.05, y: 0.0, z: 2.20 },
  },
  streamFeatures: {
    shishiOdoshi: { x: 1.65, y: 0.0, z: -1.40 },
    tsukubai: { x: 1.55, y: 0.0, z: -0.50 },
    archedBridge: { x: 1.60, y: 0.0, z: 2.40, span: 2.80, width: 1.22, archHeight: 0.68 },
    plankBridge: { x: 1.10, y: 0.10, z: 4.55 },
  },
  pinwheelGroup: {
    rack: { x: 5.80, y: 0.0, z: 5.80 },
    jizoStart: { x: 5.55, y: 0.0, z: 7.55 },
  },
  persimmonTree: { x: -4.60, y: 0.0, z: -8.80 },
  leaningPine: { x: -4.60, y: 0.0, z: 6.60 },
  maples: [
    { x: -12.2, y: 0.0, z: 12.1, scale: 1.0, hueShift: 0.0 },
    { x: 12.3, y: 0.0, z: 11.9, scale: 0.96, hueShift: 0.04 },
    { x: 12.2, y: 0.0, z: 1.8, scale: 0.92, hueShift: -0.02 },
    { x: -12.3, y: 0.0, z: 4.2, scale: 0.95, hueShift: 0.03 },
    { x: 12.5, y: 2.8, z: -8.1, scale: 0.88, hueShift: -0.03 },
    { x: 1.8, y: 2.8, z: -10.8, scale: 0.92, hueShift: 0.02 },
  ],
});

export const PATHS = Object.freeze({
  gardenMain: [
    [-10.0, 0.03, 12.4],
    [-9.8, 0.03, 9.2],
    [-9.0, 0.03, 5.6],
    [-8.0, 0.03, 2.0],
  ],
  gardenBranch: [
    [-8.0, 0.03, 2.8],
    [-5.0, 0.03, 3.6],
    [-2.2, 0.03, 3.6],
    [0.2, 0.03, 2.4],
    [1.6, 0.68, 2.4],
    [3.0, 0.03, 2.4],
    [5.2, 0.03, 4.4],
    [7.6, 0.03, 6.2],
  ],
  stream: [
    [2.70, 2.80, -5.20],
    [2.70, -0.05, -4.60],
    [2.40, -0.07, -1.50],
    [1.60, -0.09, 2.40],
    [1.10, -0.11, 4.50],
    [0.40, -0.12, 6.10],
  ],
});

/**
 * 采样某世界坐标 (x, z) 下的基准地形高度（供相机防穿模与地面贴合）
 */
export function sampleTerrainHeight(x, z) {
  if (Math.abs(x) > BASE.HALF || Math.abs(z) > BASE.HALF) return 0.0;
  // 高台区
  if (x >= PLATEAU.minX - 0.3 && z <= PLATEAU.maxZ + 0.3) {
    return PLATEAU.y;
  }
  // 石阶斜坡区
  if (x >= SHRINE.steps.x - 1.6 && x <= SHRINE.steps.x + 1.6 && z <= SHRINE.steps.zBottom && z >= SHRINE.steps.zTop) {
    const t = Math.max(0, Math.min(1, (SHRINE.steps.zBottom - z) / (SHRINE.steps.zBottom - SHRINE.steps.zTop)));
    return t * PLATEAU.y;
  }
  // 画室木平台区
  if (x >= STUDIO.platform.minX && x <= STUDIO.platform.maxX && z >= STUDIO.platform.minZ && z <= STUDIO.platform.maxZ) {
    return STUDIO.platform.y;
  }
  // 水池内部
  const dx = x - POOL.x;
  const dz = z - POOL.z;
  if (dx * dx + dz * dz < POOL.innerRadius * POOL.innerRadius) {
    return POOL.waterY;
  }
  return 0.04;
}
