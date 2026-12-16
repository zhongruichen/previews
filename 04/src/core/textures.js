import * as THREE from 'three';
import { createPRNG } from './events.js';

const cache = new Map();

function makeCanvas(w, h, drawFn, { repeat = false, srgb = true, anisotropy = 4 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** 辅助：绘制冷压水彩纸柔和纤维底纹 */
function drawWatercolorPaperBase(ctx, w, h, rand, baseColor = '#f6efe0') {
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);
  // 细微冷压纸颗粒
  for (let i = 0; i < 1600; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const alpha = 0.025 + rand() * 0.04;
    ctx.fillStyle = rand() > 0.5
      ? `rgba(176, 156, 128, ${alpha})`
      : `rgba(255, 252, 244, ${alpha * 1.2})`;
    ctx.fillRect(x, y, 1.5 + rand() * 3.5, 1 + rand() * 2.2);
  }
}

/** 辅助：柔和半透明水彩晕染笔触团 */
function drawWatercolorBlob(ctx, cx, cy, rx, ry, colorStops, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(1, ry / Math.max(1e-4, rx));
  const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
  for (const [stop, col] of colorStops) {
    g.addColorStop(stop, col);
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 精致秋日水彩画（画架主画布：朱红鸟居、金黄银杏、果冻蓝水池、柔和纸纹与未完成铅笔辅助线） */
function drawWatercolorEasel(ctx, w, h) {
  const rand = createPRNG(418);
  drawWatercolorPaperBase(ctx, w, h, rand, '#f6efe0');

  // 1. 柔和秋晴天空水彩晕染（左侧与中上已铺色，右侧留白过渡）
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.58);
  skyGrad.addColorStop(0, 'rgba(132, 186, 228, 0.88)');
  skyGrad.addColorStop(0.62, 'rgba(178, 212, 232, 0.72)');
  skyGrad.addColorStop(1, 'rgba(246, 218, 178, 0.65)');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(16, 16, w * 0.72, h * 0.56);

  // 晕开的天空卷云留白
  drawWatercolorBlob(ctx, w * 0.24, h * 0.16, 78, 20, [
    [0, 'rgba(255, 250, 240, 0.78)'],
    [0.7, 'rgba(255, 248, 236, 0.35)'],
    [1, 'rgba(255, 248, 236, 0)'],
  ], -0.08);
  drawWatercolorBlob(ctx, w * 0.54, h * 0.22, 64, 16, [
    [0, 'rgba(255, 248, 238, 0.65)'],
    [1, 'rgba(255, 248, 238, 0)'],
  ], 0.06);

  // 2. 远景淡青杉林水彩轮廓
  drawWatercolorBlob(ctx, w * 0.22, h * 0.49, 110, 44, [
    [0, 'rgba(92, 128, 118, 0.42)'],
    [0.75, 'rgba(110, 144, 126, 0.22)'],
    [1, 'rgba(110, 144, 126, 0)'],
  ]);
  drawWatercolorBlob(ctx, w * 0.56, h * 0.50, 88, 36, [
    [0, 'rgba(104, 134, 122, 0.32)'],
    [1, 'rgba(104, 134, 122, 0)'],
  ]);

  // 3. 庭院青苔草坡水彩平涂
  const mossGrad = ctx.createLinearGradient(0, h * 0.52, 0, h);
  mossGrad.addColorStop(0, 'rgba(128, 166, 94, 0.80)');
  mossGrad.addColorStop(0.55, 'rgba(102, 146, 78, 0.76)');
  mossGrad.addColorStop(1, 'rgba(84, 124, 68, 0.62)');
  ctx.fillStyle = mossGrad;
  ctx.beginPath();
  ctx.moveTo(16, h * 0.56);
  ctx.quadraticCurveTo(w * 0.35, h * 0.50, w * 0.68, h * 0.58);
  ctx.lineTo(w * 0.64, h - 16);
  ctx.lineTo(16, h - 16);
  ctx.closePath();
  ctx.fill();

  // 4. 果冻蓝甜点水池与暖金塔皮边
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w * 0.33, h * 0.78, w * 0.24, h * 0.135, -0.04, 0, Math.PI * 2);
  const poolGrad = ctx.createRadialGradient(w * 0.30, h * 0.75, 10, w * 0.33, h * 0.78, w * 0.24);
  poolGrad.addColorStop(0, 'rgba(54, 168, 224, 0.92)');
  poolGrad.addColorStop(0.68, 'rgba(86, 198, 238, 0.86)');
  poolGrad.addColorStop(1, 'rgba(148, 228, 248, 0.78)');
  ctx.fillStyle = poolGrad;
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(222, 162, 78, 0.86)';
  ctx.stroke();
  // 水面水粉白光斑与金黄倒影
  ctx.fillStyle = 'rgba(255, 252, 240, 0.72)';
  ctx.beginPath();
  ctx.ellipse(w * 0.26, h * 0.74, 24, 5, -0.1, 0, Math.PI * 2);
  ctx.ellipse(w * 0.40, h * 0.80, 18, 4, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(246, 200, 74, 0.42)';
  ctx.beginPath();
  ctx.ellipse(w * 0.34, h * 0.77, 28, 8, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. 巨型金黄银杏冠与红枫团块（多层水彩点染）
  ctx.strokeStyle = 'rgba(92, 66, 52, 0.78)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.31, h * 0.56);
  ctx.quadraticCurveTo(w * 0.32, h * 0.44, w * 0.34, h * 0.32);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.33, h * 0.42);
  ctx.lineTo(w * 0.24, h * 0.34);
  ctx.moveTo(w * 0.33, h * 0.38);
  ctx.lineTo(w * 0.43, h * 0.31);
  ctx.stroke();

  const ginkgoDabs = [
    [w * 0.33, h * 0.28, 66, 48, 'rgba(244, 192, 46, 0.82)'],
    [w * 0.25, h * 0.32, 46, 36, 'rgba(255, 218, 84, 0.78)'],
    [w * 0.41, h * 0.31, 48, 34, 'rgba(236, 168, 34, 0.72)'],
    [w * 0.34, h * 0.21, 42, 30, 'rgba(255, 228, 114, 0.75)'],
  ];
  for (const [cx, cy, rx, ry, col] of ginkgoDabs) {
    drawWatercolorBlob(ctx, cx, cy, rx, ry, [
      [0, col],
      [0.72, col],
      [1, 'rgba(244, 192, 46, 0)'],
    ], (rand() - 0.5) * 0.4);
  }

  // 左侧红枫团块
  const mapleDabs = [
    [w * 0.13, h * 0.42, 46, 36, 'rgba(222, 74, 42, 0.80)'],
    [w * 0.19, h * 0.46, 36, 28, 'rgba(240, 114, 52, 0.72)'],
    [w * 0.09, h * 0.48, 32, 26, 'rgba(186, 42, 32, 0.72)'],
  ];
  for (const [cx, cy, rx, ry, col] of mapleDabs) {
    drawWatercolorBlob(ctx, cx, cy, rx, ry, [
      [0, col],
      [0.75, col],
      [1, 'rgba(222, 74, 42, 0)'],
    ]);
  }

  // 飘落的金黄与红叶水彩小点
  for (let i = 0; i < 22; i++) {
    ctx.fillStyle = rand() > 0.35 ? 'rgba(245, 198, 48, 0.82)' : 'rgba(218, 68, 40, 0.78)';
    ctx.beginPath();
    ctx.ellipse(
      w * (0.14 + rand() * 0.56),
      h * (0.28 + rand() * 0.42),
      3 + rand() * 3.5,
      1.8 + rand() * 2,
      rand() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // 6. 朱红鸟居：左半已上饱和水彩，右半过渡为精细铅笔线稿与透视辅助线
  ctx.fillStyle = 'rgba(212, 58, 40, 0.90)';
  ctx.fillRect(w * 0.54, h * 0.32, 16, h * 0.34);
  // 笠木左半
  ctx.beginPath();
  ctx.moveTo(w * 0.47, h * 0.30);
  ctx.quadraticCurveTo(w * 0.58, h * 0.33, w * 0.69, h * 0.32);
  ctx.lineTo(w * 0.69, h * 0.355);
  ctx.quadraticCurveTo(w * 0.58, h * 0.365, w * 0.48, h * 0.335);
  ctx.closePath();
  ctx.fill();
  // 贯木左半
  ctx.fillRect(w * 0.50, h * 0.415, w * 0.19, 10);
  // 匾额淡淡墨底
  ctx.fillStyle = 'rgba(42, 34, 34, 0.78)';
  ctx.fillRect(w * 0.64, h * 0.355, 16, 24);

  // 未完成铅笔辅助线（右半鸟居柱、上梁、透视地平线与网格定位十字）
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 76, 70, 0.62)';
  ctx.lineWidth = 1.4;
  // 透视地平线
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(w * 0.52, h * 0.58);
  ctx.lineTo(w - 18, h * 0.58);
  ctx.stroke();

  // 右半鸟居铅笔草稿
  ctx.setLineDash([5, 3]);
  ctx.lineWidth = 1.8;
  ctx.strokeRect(w * 0.73, h * 0.32, 16, h * 0.34);
  ctx.beginPath();
  ctx.moveTo(w * 0.68, h * 0.32);
  ctx.quadraticCurveTo(w * 0.78, h * 0.325, w * 0.87, h * 0.295);
  ctx.lineTo(w * 0.86, h * 0.33);
  ctx.quadraticCurveTo(w * 0.78, h * 0.355, w * 0.68, h * 0.355);
  ctx.stroke();
  ctx.strokeRect(w * 0.68, h * 0.415, w * 0.16, 10);

  // 石阶与灯笼铅笔速写线
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(92, 82, 74, 0.45)';
  ctx.lineWidth = 1.2;
  for (let s = 0; s < 5; s++) {
    const sy = h * 0.64 + s * 14;
    ctx.beginPath();
    ctx.moveTo(w * 0.60 - s * 5, sy);
    ctx.lineTo(w * 0.84 + s * 6, sy);
    ctx.stroke();
  }
  // 构图十字辅助线
  ctx.strokeStyle = 'rgba(96, 86, 78, 0.35)';
  ctx.beginPath();
  ctx.moveTo(w * 0.74, h * 0.14);
  ctx.lineTo(w * 0.74, h * 0.88);
  ctx.moveTo(w * 0.58, h * 0.36);
  ctx.lineTo(w * 0.90, h * 0.36);
  ctx.stroke();
  ctx.restore();

  // 画布四周纸胶带留白边框
  ctx.strokeStyle = 'rgba(246, 240, 226, 0.95)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);
}

/** 摊开双页写生本水彩页（地藏旁折叠凳写生本） */
function drawWatercolorSketchbook(ctx, w, h) {
  const rand = createPRNG(629);
  drawWatercolorPaperBase(ctx, w, h, rand, '#f8f2e4');

  // 中缝折痕阴影
  const spineGrad = ctx.createLinearGradient(w * 0.46, 0, w * 0.54, 0);
  spineGrad.addColorStop(0, 'rgba(90, 74, 58, 0)');
  spineGrad.addColorStop(0.45, 'rgba(84, 68, 52, 0.16)');
  spineGrad.addColorStop(0.5, 'rgba(66, 52, 40, 0.28)');
  spineGrad.addColorStop(0.55, 'rgba(84, 68, 52, 0.14)');
  spineGrad.addColorStop(1, 'rgba(90, 74, 58, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(w * 0.45, 0, w * 0.10, h);

  // ── 左页：地藏小石像、红围兜、纸风车与银杏叶水彩速写 ──
  drawWatercolorBlob(ctx, w * 0.24, h * 0.44, 86, 68, [
    [0, 'rgba(248, 224, 174, 0.52)'],
    [0.75, 'rgba(180, 212, 232, 0.28)'],
    [1, 'rgba(248, 224, 174, 0)'],
  ]);
  // 地藏石像剪影
  ctx.fillStyle = 'rgba(154, 148, 140, 0.85)';
  ctx.beginPath();
  ctx.arc(w * 0.22, h * 0.37, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(w * 0.175, h * 0.43, 46, 66, 12);
  ctx.fill();
  // 朱红小围兜
  ctx.fillStyle = 'rgba(208, 52, 42, 0.88)';
  ctx.beginPath();
  ctx.moveTo(w * 0.185, h * 0.44);
  ctx.lineTo(w * 0.255, h * 0.44);
  ctx.quadraticCurveTo(w * 0.22, h * 0.60, w * 0.185, h * 0.44);
  ctx.fill();
  // 旁边彩色纸风车
  ctx.strokeStyle = 'rgba(98, 76, 58, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.34, h * 0.65);
  ctx.lineTo(w * 0.34, h * 0.38);
  ctx.stroke();
  const pinColors = ['rgba(220, 68, 48, 0.82)', 'rgba(244, 194, 52, 0.82)', 'rgba(84, 158, 218, 0.82)', 'rgba(244, 134, 62, 0.82)'];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.3;
    ctx.fillStyle = pinColors[i];
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h * 0.38);
    ctx.lineTo(w * 0.34 + Math.cos(a) * 18, h * 0.38 + Math.sin(a) * 18);
    ctx.lineTo(w * 0.34 + Math.cos(a + 0.75) * 11, h * 0.38 + Math.sin(a + 0.75) * 11);
    ctx.closePath();
    ctx.fill();
  }
  // 细钢笔轮廓线
  ctx.strokeStyle = 'rgba(64, 54, 48, 0.58)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(w * 0.22, h * 0.37, 22, 0, Math.PI * 2);
  ctx.stroke();

  // 左页底部试色小色卡
  const swatches = ['#d43b28', '#f2be2a', '#4aa8dc', '#6f9946', '#564d7a'];
  swatches.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(30 + idx * 36, h - 42, 26, 16);
  });
  ctx.globalAlpha = 1.0;

  // ── 右页：鸟居与画室屋檐铅笔速写 + 秋庭手记 ──
  ctx.strokeStyle = 'rgba(82, 74, 68, 0.56)';
  ctx.lineWidth = 1.4;
  // 简易鸟居线稿
  ctx.beginPath();
  ctx.moveTo(w * 0.58, h * 0.24);
  ctx.quadraticCurveTo(w * 0.73, h * 0.28, w * 0.88, h * 0.24);
  ctx.moveTo(w * 0.61, h * 0.33);
  ctx.lineTo(w * 0.85, h * 0.33);
  ctx.moveTo(w * 0.65, h * 0.26);
  ctx.lineTo(w * 0.65, h * 0.56);
  ctx.moveTo(w * 0.81, h * 0.26);
  ctx.lineTo(w * 0.81, h * 0.56);
  ctx.stroke();

  // 淡淡一抹红枫水彩点缀
  drawWatercolorBlob(ctx, w * 0.82, h * 0.36, 26, 20, [
    [0, 'rgba(226, 86, 46, 0.55)'],
    [1, 'rgba(226, 86, 46, 0)'],
  ]);
  drawWatercolorBlob(ctx, w * 0.62, h * 0.46, 24, 18, [
    [0, 'rgba(244, 198, 56, 0.52)'],
    [1, 'rgba(244, 198, 56, 0)'],
  ]);

  // 底部手记横线与中文题记
  ctx.strokeStyle = 'rgba(130, 122, 112, 0.32)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const ly = h * 0.68 + i * 24;
    ctx.beginPath();
    ctx.moveTo(w * 0.56, ly);
    ctx.lineTo(w * 0.92, ly);
    ctx.stroke();
  }
  ctx.fillStyle = '#3f352e';
  ctx.font = '14px "Noto Serif CJK SC", "Noto Serif CJK JP", serif';
  ctx.fillText('秋庭写生 · 十一月晴', w * 0.57, h * 0.66);
  ctx.fillText('风车随风轻转，银杏满阶', w * 0.57, h * 0.66 + 24);
  ctx.fillText('午后斜阳暖金', w * 0.57, h * 0.66 + 48);
}

/** 稻荷小祠赭黄色织布竖旗（清晰竖排毛笔书法「奉納」或「稲荷大明神」） */
function drawInariBanner(ctx, w, h, variantIndex) {
  const rand = createPRNG(840 + variantIndex * 31);
  // 赭黄色织布底色（微带暖金层次）
  const clothGrad = ctx.createLinearGradient(0, 0, w, h);
  clothGrad.addColorStop(0, '#d7a44a');
  clothGrad.addColorStop(0.5, '#c99238');
  clothGrad.addColorStop(1, '#ba822e');
  ctx.fillStyle = clothGrad;
  ctx.fillRect(0, 0, w, h);

  // 细密麻布经纬织纹
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(122, 78, 22, 0.10)' : 'rgba(255, 232, 178, 0.08)';
    ctx.fillRect(0, y, w, 1.5);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(110, 68, 18, 0.08)' : 'rgba(255, 236, 188, 0.06)';
    ctx.fillRect(x, 0, 1.5, h);
  }
  // 细微布面手工质感噪点
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(105, 64, 16, 0.09)' : 'rgba(255, 238, 196, 0.08)';
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 5, 1.5);
  }

  // 上下卷边与细双线边框
  ctx.fillStyle = 'rgba(128, 82, 24, 0.28)';
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 18, w, 18);
  ctx.strokeStyle = 'rgba(94, 58, 18, 0.38)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 22, w - 20, h - 46);

  // 清晰竖排毛笔书法
  const chars = variantIndex === 0 ? ['奉', '納'] : ['稲', '荷', '大', '明', '神'];
  const fontSize = variantIndex === 0 ? 74 : 52;
  const startY = variantIndex === 0 ? 158 : 102;
  const stepY = variantIndex === 0 ? 132 : 70;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${fontSize}px "Noto Serif CJK JP", "Noto Serif CJK SC", "Songti SC", serif`;

  chars.forEach((ch, idx) => {
    const cx = w / 2 + (rand() - 0.5) * 2.5;
    const cy = startY + idx * stepY;
    // 淡淡墨晕外缘增强毛笔厚重感
    ctx.fillStyle = 'rgba(34, 24, 18, 0.24)';
    ctx.fillText(ch, cx + 1.5, cy + 1.5);
    ctx.fillStyle = '#1e1612';
    ctx.fillText(ch, cx, cy);
  });

  // 底部朱红小印
  const sealY = h - 54;
  ctx.fillStyle = '#c43122';
  ctx.fillRect(w / 2 - 11, sealY - 11, 22, 22);
  ctx.strokeStyle = '#f8e6c8';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(w / 2 - 8, sealY - 8, 16, 16);
}

export function getTexture(key) {
  if (cache.has(key)) return cache.get(key);
  const builder = BUILDERS[key];
  if (!builder) throw new Error(`Unknown procedural texture key: ${key}`);
  const tex = builder();
  cache.set(key, tex);
  return tex;
}

/** A3: 画架主画布程序化水彩风景纹理 */
export function getWatercolorEaselTexture() {
  return getTexture('watercolorEasel');
}

/** A3: 地藏旁折叠凳摊开双页写生本水彩纹理 */
export function getWatercolorSketchbookTexture() {
  return getTexture('watercolorSketchbook');
}

/** A3: 稻荷小祠赭黄织布毛笔书法竖旗纹理（variant: 0/'奉納' 或 1/'稲荷大明神'） */
export function getInariBannerTexture(variant = 0) {
  let idx = 0;
  if (typeof variant === 'number') {
    idx = Math.abs(Math.floor(variant)) % 2;
  } else if (typeof variant === 'string') {
    const s = variant.toLowerCase();
    idx = s.includes('稲荷') || s.includes('inari') || s === '1' || s === 'b' ? 1 : 0;
  }
  const key = `inariBanner_${idx}`;
  if (cache.has(key)) return cache.get(key);
  const tex = makeCanvas(160, 512, (ctx, w, h) => drawInariBanner(ctx, w, h, idx));
  cache.set(key, tex);
  return tex;
}

/** A2/A3: 径向柔和渐变白色发光圆点纹理（星尘/浮尘/祈愿光点用，消除硬边方块） */
export function getSoftGlowTexture() {
  return getTexture('softGlow');
}

/** WebGL Context Restored 后重新标记所有已缓存 CanvasTexture 上传 GPU */
export function markAllTexturesNeedsUpdate() {
  for (const tex of cache.values()) {
    if (tex) tex.needsUpdate = true;
  }
}

/** B: 安全释放所有已缓存的程序化纹理 */
export function disposeTextures() {
  for (const tex of cache.values()) {
    if (tex && typeof tex.dispose === 'function') {
      tex.dispose();
    }
  }
  cache.clear();
}

export const dispose = disposeTextures;

const BUILDERS = {
  paperGrain: () => makeCanvas(256, 256, (ctx, w, h) => {
    const rand = createPRNG(101);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const v = Math.floor(110 + rand() * 36);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 2);
    }
  }, { repeat: true, srgb: false }),

  woodPlank: () => makeCanvas(512, 512, (ctx, w, h) => {
    const rand = createPRNG(202);
    // 中性偏亮灰度明暗木纹纹理（基准 #c8c8c8），由材质 color 独立控制深浅，避免暗木双重压暗
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, w, h);
    const planks = 8;
    const ph = h / planks;
    for (let p = 0; p < planks; p++) {
      const y0 = p * ph;
      const base = 200 + Math.floor((rand() - 0.5) * 24);
      ctx.fillStyle = `rgb(${base}, ${base}, ${base})`;
      ctx.fillRect(0, y0, w, ph - 2);
      // 木纹纤维细线（明暗交替）
      for (let g = 0; g < 6; g++) {
        ctx.strokeStyle = g % 2 === 0 ? 'rgba(115, 115, 115, 0.28)' : 'rgba(236, 236, 236, 0.22)';
        ctx.lineWidth = g % 2 === 0 ? 2 : 1.5;
        ctx.beginPath();
        const gy = y0 + (g + 0.5) * (ph / 6);
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.33, gy + (rand() - 0.5) * 7, w * 0.66, gy + (rand() - 0.5) * 7, w, gy);
        ctx.stroke();
      }
      // 偶发木节细节
      if (rand() > 0.45) {
        const kx = 48 + rand() * (w - 96);
        const ky = y0 + ph * (0.28 + rand() * 0.44);
        const krx = 12 + rand() * 10;
        const kry = 4 + rand() * 3.5;
        ctx.fillStyle = 'rgba(128, 128, 128, 0.24)';
        ctx.beginPath();
        ctx.ellipse(kx, ky, krx, kry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(104, 104, 104, 0.3)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(kx, ky, krx * 0.55, kry * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 板缝暗线
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, y0 + ph - 2, w, 2);
    }
  }, { repeat: true }),

  tatami: () => makeCanvas(512, 512, (ctx, w, h) => {
    const rand = createPRNG(303);
    ctx.fillStyle = '#c9be82';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(155, 145, 86, 0.28)' : 'rgba(225, 218, 162, 0.22)';
      ctx.fillRect(0, y, w, 2);
    }
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(140,132,78,0.12)' : 'rgba(240,234,185,0.12)';
      ctx.fillRect(rand() * w, rand() * h, 18, 2);
    }
    // 暗青色榻榻米布边（縁）
    ctx.fillStyle = '#2d4548';
    ctx.fillRect(0, 0, w, 20);
    ctx.fillRect(0, h - 20, w, 20);
    ctx.strokeStyle = '#6c8d86';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 5, w - 2, 10);
    ctx.strokeRect(1, h - 15, w - 2, 10);
  }, { repeat: false }),

  karesansui: () => makeCanvas(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(0, 0, w, h);
    // 3 组庭石位置（归一化 UV）
    const rocks = [
      { x: 0.34 * w, y: 0.34 * h, r: 195 },
      { x: 0.68 * w, y: 0.66 * h, r: 175 },
      { x: 0.56 * w, y: 0.24 * h, r: 120 },
    ];
    // 平行波纹
    for (let x = 0; x < w; x += 22) {
      ctx.strokeStyle = '#cdc8bc';
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let y = 0; y <= h; y += 32) {
        const wx = x + Math.sin(y * 0.012) * 14;
        if (y === 0) ctx.moveTo(wx, y);
        else ctx.lineTo(wx, y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#faf6ee';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // 石周同心圆砂纹
    for (const rk of rocks) {
      ctx.fillStyle = '#efe9dc';
      ctx.beginPath();
      ctx.arc(rk.x, rk.y, rk.r, 0, Math.PI * 2);
      ctx.fill();
      for (let rad = 32; rad < rk.r; rad += 22) {
        ctx.strokeStyle = '#c5c1b8';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(rk.x, rk.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fbf8f2';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rk.x - 2, rk.y - 2, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }),

  limeSlice: () => makeCanvas(512, 512, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.48;
    ctx.clearRect(0, 0, w, h);
    // 深绿外皮
    ctx.fillStyle = '#3f8c34';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // 白瓤环
    ctx.fillStyle = '#f2f7e4';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.90, 0, Math.PI * 2);
    ctx.fill();
    // 9 瓣青柠果肉
    const segs = 9;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + 0.05;
      const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.05;
      ctx.fillStyle = i % 2 === 0 ? '#a8de4b' : '#96d43d';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos((a0 + a1) / 2) * 18, cy + Math.sin((a0 + a1) / 2) * 18);
      ctx.arc(cx, cy, r * 0.83, a0, a1);
      ctx.closePath();
      ctx.fill();
      // 果肉高光块
      ctx.fillStyle = 'rgba(235, 255, 185, 0.55)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos((a0 + a1) / 2) * r * 0.52, cy + Math.sin((a0 + a1) / 2) * r * 0.52, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#eff6de';
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
  }),

  watercolorEasel: () => makeCanvas(512, 384, drawWatercolorEasel),

  easelPainting: () => makeCanvas(512, 384, drawWatercolorEasel),

  watercolorSketchbook: () => makeCanvas(512, 320, drawWatercolorSketchbook),

  softGlow: () => makeCanvas(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.48;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.86)');
    grad.addColorStop(0.50, 'rgba(255, 255, 255, 0.30)');
    grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.06)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false, srgb: true, anisotropy: 1 }),

  celestialMap: () => makeCanvas(512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1b2848';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d7b46a';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    const rand = createPRNG(505);
    const centers = [[w * 0.30, h * 0.50], [w * 0.70, h * 0.50]];
    for (const [cx, cy] of centers) {
      ctx.strokeStyle = 'rgba(215, 180, 106, 0.75)';
      ctx.lineWidth = 2;
      for (const r of [105, 78, 48]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 星座连线
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const a = rand() * Math.PI * 2;
        const r = 15 + rand() * 82;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      ctx.strokeStyle = 'rgba(130, 210, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
      for (const [px, py] of pts) {
        ctx.fillStyle = '#fff5cc';
        ctx.beginPath();
        ctx.arc(px, py, 2 + rand() * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }),

  moonPhases: () => makeCanvas(512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#202940';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d5b268';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    for (let i = 0; i < 8; i++) {
      const cx = 44 + i * 60;
      const cy = h * 0.5;
      ctx.fillStyle = '#f8e7a8';
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fill();
      const offset = (i - 3.5) * 9;
      if (i !== 4) {
        ctx.fillStyle = '#202940';
        ctx.beginPath();
        ctx.arc(cx + offset, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(213, 178, 104, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.stroke();
    }
  }),

  obsNotebook: () => makeCanvas(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f6ecd6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(80, 60, 40, 0.25)';
    ctx.fillRect(w / 2 - 3, 0, 6, h);
    // 左页：星轨与星座草图
    ctx.strokeStyle = '#334a78';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.25, h * 0.48, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.25, h * 0.48, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c83e2b';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(w * 0.25 + Math.cos(i * 1.1) * 52, h * 0.48 + Math.sin(i * 1.1) * 52, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // 右页：观测笔记横线与手写笔迹
    ctx.strokeStyle = 'rgba(110, 120, 140, 0.35)';
    ctx.lineWidth = 1;
    for (let y = 32; y < h - 20; y += 22) {
      ctx.beginPath();
      ctx.moveTo(w * 0.56, y);
      ctx.lineTo(w * 0.93, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#363230';
    ctx.font = '15px "Noto Serif CJK SC", serif';
    ctx.fillText('晚秋观星录 · 十一月', w * 0.57, 48);
    ctx.fillText('天鹅座 仰角 42°', w * 0.57, 92);
    ctx.fillText('浑天仪合面时刻记', w * 0.57, 136);
    ctx.fillText('银杏落叶 池面波光', w * 0.57, 180);
  }),

  tokonomaScroll: () => makeCanvas(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6f7c78';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5ecd9';
    ctx.fillRect(26, 62, w - 52, h - 124);
    // 淡墨弯月与红枫枝
    ctx.fillStyle = '#e7cf89';
    ctx.beginPath();
    ctx.arc(w * 0.38, 155, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5ecd9';
    ctx.beginPath();
    ctx.arc(w * 0.43, 148, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38302c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(30, 340);
    ctx.quadraticCurveTo(120, 290, 200, 235);
    ctx.stroke();
    for (const [lx, ly] of [[120, 285], [160, 255], [190, 240], [140, 315]]) {
      ctx.fillStyle = '#c83b28';
      ctx.beginPath();
      ctx.arc(lx, ly, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    // 竖排题字与朱印
    ctx.fillStyle = '#2d2624';
    ctx.font = 'bold 28px "Noto Serif CJK SC", serif';
    ['秋', '星', '静', '庭'].forEach((ch, idx) => ctx.fillText(ch, 178, 135 + idx * 36));
    ctx.fillStyle = '#c43122';
    ctx.fillRect(184, 282, 18, 18);
  }),

  flowerSign: () => makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3f2c22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e6d3b3';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#fff5e4';
    ctx.font = 'bold 34px "Noto Serif CJK JP", "Noto Serif CJK SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('秋の花', w / 2, 86);
    ctx.font = '22px "Noto Serif CJK JP", "Noto Serif CJK SC", serif';
    ctx.fillStyle = '#f5cb78';
    ctx.fillText('切り花 300円〜', w / 2, 144);
    ctx.fillStyle = '#e87c66';
    ctx.fillText('✿ ✧ ✿', w / 2, 200);
  }),

  cabinetMakie: () => makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#291c18';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d8b058';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    // 莳绘秋草与流云
    ctx.strokeStyle = '#e8c468';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(30 + i * 36, h - 16);
      ctx.quadraticCurveTo(45 + i * 36, h * 0.55, 78 + i * 28, h * 0.28);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(232, 196, 104, 0.35)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.35, 85, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }),

  clockDial: () => makeCanvas(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#f8f0dc';
    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#332820';
    ctx.lineWidth = 6;
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92);
      ctx.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108);
      ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
      ctx.stroke();
    }
    // 指针停在午后 3:35
    ctx.strokeStyle = '#251e1b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 58, cy + 16);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 28, cy + 72);
    ctx.stroke();
  }),

  toriiPlaque: () => makeCanvas(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1c191a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a64a';
    ctx.lineWidth = 12;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#f1cb6c';
    ctx.font = 'bold 64px "Noto Serif CJK SC", "Noto Serif CJK JP", serif';
    ctx.textAlign = 'center';
    ['秋', '星', '神', '社'].forEach((ch, idx) => ctx.fillText(ch, w / 2, 92 + idx * 78));
  }),

  stonePillarText: () => makeCanvas(128, 512, (ctx, w, h) => {
    ctx.fillStyle = '#aba69e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#484440';
    ctx.font = 'bold 54px "Noto Serif CJK SC", "Noto Serif CJK JP", serif';
    ctx.textAlign = 'center';
    ['秋', '星', '神', '社'].forEach((ch, idx) => ctx.fillText(ch, w / 2, 115 + idx * 96));
  }),

  emaStar: () => makeCanvas(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#e8cfa0';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c83e2b';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    // 手绘大星星与秋叶
    ctx.fillStyle = '#e5a82e';
    ctx.beginPath();
    const cx = w * 0.42, cy = h * 0.54;
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 46 : 20;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#332822';
    ctx.font = 'bold 26px "Noto Serif CJK SC", serif';
    ctx.fillText('星願', w * 0.66, h * 0.60);
  }),

  sakeBarrel: () => makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e9dec4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2d4678';
    ctx.fillRect(0, 32, w, 192);
    ctx.fillStyle = '#f8f2e4';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c83e2b';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#221c1a';
    ctx.font = 'bold 46px "Noto Serif CJK SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('秋星', w / 2, h / 2 + 16);
  }),

  constellationProj: () => makeCanvas(512, 256, (ctx, w, h) => {
    const rand = createPRNG(909);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    const groups = 7;
    for (let g = 0; g < groups; g++) {
      const gx = (g + 0.5) * (w / groups);
      const gy = 48 + rand() * (h - 96);
      const pts = [];
      for (let i = 0; i < 5; i++) {
        pts.push([gx + (rand() - 0.5) * 68, gy + (rand() - 0.5) * 68]);
      }
      ctx.strokeStyle = 'rgba(120, 195, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      for (const [x, y] of pts) {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, 6);
        grad.addColorStop(0, '#fff7d6');
        grad.addColorStop(0.5, '#7cd8ff');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = rand() > 0.3 ? 'rgba(140, 220, 255, 0.85)' : 'rgba(255, 232, 165, 0.9)';
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 1 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: true }),
};
