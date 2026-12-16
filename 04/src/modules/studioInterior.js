import * as THREE from 'three';
import { STUDIO } from '../core/layout.js';
import { PALETTE, createToonMaterial, getSharedMaterials } from '../core/materials.js';
import { getTexture } from '../core/textures.js';
import { createPRNG, hash1D, clamp } from '../core/events.js';
import {
  makeMesh,
  addToonOutline,
  createTaperedTube,
  createMapleLeafGeometry,
  mergeGeometriesSafe,
} from '../core/geometry.js';
import { batchStaticSubtree } from '../core/batching.js';
import {
  createOrreryPlanetMaterial,
  createSteamMaterial,
} from '../render/SpecialShaders.js';

/**
 * 辅助：创建局部程序化画布纹理（速写稿、星座挂画、复古地球仪、围裙颜料点）
 */
function makeLocalTexture(w, h, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSketchTexture(kind) {
  return makeLocalTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f8f2e4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(130, 118, 102, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    if (kind === 0) {
      // 枫叶速写
      ctx.strokeStyle = '#4c3f38';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.85);
      ctx.lineTo(w * 0.5, h * 0.55);
      ctx.stroke();
      ctx.fillStyle = 'rgba(218, 76, 42, 0.72)';
      ctx.beginPath();
      const cx = w * 0.5, cy = h * 0.46;
      ctx.moveTo(cx, cy + 28);
      ctx.lineTo(cx + 12, cy + 12);
      ctx.lineTo(cx + 48, cy + 16);
      ctx.lineTo(cx + 26, cy - 2);
      ctx.lineTo(cx + 42, cy - 30);
      ctx.lineTo(cx + 14, cy - 16);
      ctx.lineTo(cx, cy - 48);
      ctx.lineTo(cx - 14, cy - 16);
      ctx.lineTo(cx - 42, cy - 30);
      ctx.lineTo(cx - 26, cy - 2);
      ctx.lineTo(cx - 48, cy + 16);
      ctx.lineTo(cx - 12, cy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 1) {
      // 鸟居草图
      ctx.strokeStyle = '#3d3734';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.30);
      ctx.quadraticCurveTo(w * 0.5, h * 0.37, w * 0.78, h * 0.30);
      ctx.moveTo(w * 0.28, h * 0.43);
      ctx.lineTo(w * 0.72, h * 0.43);
      ctx.moveTo(w * 0.35, h * 0.33);
      ctx.lineTo(w * 0.33, h * 0.82);
      ctx.moveTo(w * 0.65, h * 0.33);
      ctx.lineTo(w * 0.67, h * 0.82);
      ctx.stroke();
      ctx.fillStyle = 'rgba(212, 59, 40, 0.45)';
      ctx.fillRect(w * 0.24, h * 0.29, w * 0.52, 10);
      ctx.fillRect(w * 0.32, h * 0.35, 9, h * 0.42);
    } else {
      // 星座涂鸦
      ctx.strokeStyle = '#314a7c';
      ctx.lineWidth = 1.8;
      const pts = [
        [w * 0.20, h * 0.62],
        [w * 0.36, h * 0.44],
        [w * 0.52, h * 0.48],
        [w * 0.66, h * 0.30],
        [w * 0.80, h * 0.42],
        [w * 0.58, h * 0.72],
      ];
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      for (const [x, y] of pts) {
        ctx.fillStyle = '#e5a928';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function createConstellationPosterTexture() {
  return makeLocalTexture(256, 360, (ctx, w, h) => {
    ctx.fillStyle = '#182442';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d8b468';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = 'rgba(216, 180, 104, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.46, 84, 0, Math.PI * 2);
    ctx.stroke();
    // 天鹅座十字连线
    const stars = [
      [w * 0.50, h * 0.22],
      [w * 0.50, h * 0.45],
      [w * 0.50, h * 0.70],
      [w * 0.24, h * 0.48],
      [w * 0.76, h * 0.42],
    ];
    ctx.strokeStyle = 'rgba(130, 212, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(stars[0][0], stars[0][1]);
    ctx.lineTo(stars[2][0], stars[2][1]);
    ctx.moveTo(stars[3][0], stars[3][1]);
    ctx.lineTo(stars[4][0], stars[4][1]);
    ctx.stroke();
    for (const [x, y] of stars) {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const rand = createPRNG(7712);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = rand() > 0.4 ? 'rgba(255,244,210,0.8)' : 'rgba(145,215,255,0.75)';
      ctx.beginPath();
      ctx.arc(20 + rand() * (w - 40), 20 + rand() * (h - 40), 1 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function createVintageGlobeTexture() {
  return makeLocalTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c8c09e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9aa88c';
    const blobs = [
      [48, 44, 28, 18],
      [70, 82, 18, 22],
      [136, 46, 36, 20],
      [154, 78, 20, 20],
      [204, 52, 30, 16],
      [212, 88, 16, 12],
    ];
    for (const [x, y, rx, ry] of blobs) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(72, 56, 36, 0.35)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 16; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(180, 72, 46, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();
  });
}

function createApronTexture() {
  return makeLocalTexture(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#e5dcc8';
    ctx.fillRect(0, 0, w, h);
    // 围裙口袋缝线
    ctx.strokeStyle = '#9e8f77';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 96, 80, 48);
    // 沾染的彩色颜料笔触与点滴
    const colors = ['#d43b28', '#3c7ec4', '#f2be2a', '#549658', '#e66c2c', '#7b52a8'];
    const rand = createPRNG(6021);
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.beginPath();
      ctx.ellipse(
        18 + rand() * (w - 36),
        48 + rand() * (h - 68),
        3 + rand() * 8,
        2 + rand() * 4,
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  });
}

/**
 * 圆形柔光粒子贴图（径向平滑 alpha 羽化，用于浑天仪星尘与互动光晕）
 */
function createSoftGlowParticleTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.24, 'rgba(255, 252, 240, 0.88)');
  grad.addColorStop(0.54, 'rgba(255, 244, 214, 0.32)');
  grad.addColorStop(0.82, 'rgba(255, 236, 196, 0.06)');
  grad.addColorStop(1.0, 'rgba(255, 236, 196, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 精致日系水彩主画布纹理（秋日朱红鸟居、金黄大银杏、淡蓝甜品水池、水彩纸纹晕染与局部铅笔起稿线）
 */
function createWatercolorEaselTexture() {
  return makeLocalTexture(512, 384, (ctx, w, h) => {
    const rand = createPRNG(94218);

    // 1. 温暖水彩纸底色与纤维肌理
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(0, 0, w, h);

    // 水彩纸细腻纹理颗粒与淡暖边缘水痕
    for (let i = 0; i < 650; i++) {
      const gx = rand() * w;
      const gy = rand() * h;
      const gr = 0.8 + rand() * 2.4;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(210, 194, 168, 0.14)' : 'rgba(255, 252, 244, 0.22)';
      ctx.fillRect(gx, gy, gr, gr * 0.8);
    }

    // 2. 湿画法秋日天穹晕染（顶部清澈秋蓝 → 地平暖杏霞光，四周保留自然水彩留白）
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(18, 16, w - 36, h - 34, 10);
    ctx.clip();

    const skyGrad = ctx.createLinearGradient(0, 16, 0, h * 0.56);
    skyGrad.addColorStop(0.0, 'rgba(130, 188, 224, 0.62)');
    skyGrad.addColorStop(0.48, 'rgba(176, 214, 232, 0.44)');
    skyGrad.addColorStop(0.82, 'rgba(246, 214, 162, 0.46)');
    skyGrad.addColorStop(1.0, 'rgba(248, 228, 192, 0.22)');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(16, 16, w - 32, h * 0.54);

    // 水彩云团留白与暖色渗晕
    const washBlob = (x, y, rx, ry, color, rot = 0) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const rg = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
      rg.addColorStop(0, color);
      rg.addColorStop(0.72, color);
      rg.addColorStop(1, 'rgba(246, 239, 224, 0)');
      ctx.fillStyle = rg;
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    washBlob(122, 72, 74, 24, 'rgba(255, 250, 240, 0.62)', -0.06);
    washBlob(338, 62, 86, 26, 'rgba(255, 248, 236, 0.58)', 0.05);
    washBlob(426, 108, 62, 22, 'rgba(252, 212, 152, 0.34)', -0.08);

    // 3. 远山与红枫林水彩剪影
    ctx.fillStyle = 'rgba(136, 154, 182, 0.36)';
    ctx.beginPath();
    ctx.moveTo(16, h * 0.52);
    ctx.quadraticCurveTo(118, h * 0.36, 236, h * 0.47);
    ctx.quadraticCurveTo(352, h * 0.34, w - 16, h * 0.48);
    ctx.lineTo(w - 16, h * 0.62);
    ctx.lineTo(16, h * 0.62);
    ctx.closePath();
    ctx.fill();

    // 神社后景暖枫林晕染
    const mapleClusters = [
      [282, 174, 46, 28, 'rgba(216, 86, 52, 0.36)'],
      [345, 166, 52, 32, 'rgba(228, 114, 56, 0.34)'],
      [414, 176, 56, 30, 'rgba(196, 66, 48, 0.32)'],
      [212, 184, 44, 24, 'rgba(232, 152, 62, 0.32)'],
    ];
    for (const [cx, cy, rx, ry, col] of mapleClusters) {
      washBlob(cx, cy, rx, ry, col, (rand() - 0.5) * 0.3);
    }

    // 4. 温暖草地与石板参道底色（右下角保留少许未画完水彩留白）
    const groundGrad = ctx.createLinearGradient(0, h * 0.52, 0, h - 18);
    groundGrad.addColorStop(0, 'rgba(224, 206, 154, 0.48)');
    groundGrad.addColorStop(0.55, 'rgba(196, 186, 132, 0.38)');
    groundGrad.addColorStop(1, 'rgba(240, 232, 212, 0.16)');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(16, h * 0.52, w - 32, h * 0.46);

    // 5. 金黄大银杏树（左侧视觉锚点，多层水彩湿笔点染）
    // 树干与主枝
    ctx.strokeStyle = 'rgba(94, 68, 52, 0.78)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(118, 272);
    ctx.quadraticCurveTo(122, 224, 116, 176);
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(117, 204);
    ctx.quadraticCurveTo(96, 182, 76, 164);
    ctx.moveTo(118, 198);
    ctx.quadraticCurveTo(144, 176, 166, 158);
    ctx.stroke();

    // 银杏树冠水彩笔触团块（底暖橙 -> 中金黄 -> 亮柠黄）
    const ginkgoPuffs = [
      [112, 138, 66, 48, 'rgba(230, 154, 40, 0.42)'],
      [78, 148, 50, 38, 'rgba(240, 178, 44, 0.48)'],
      [154, 146, 54, 38, 'rgba(234, 162, 42, 0.46)'],
      [114, 108, 58, 40, 'rgba(248, 206, 62, 0.56)'],
      [88, 122, 44, 32, 'rgba(252, 222, 92, 0.54)'],
      [146, 124, 46, 32, 'rgba(248, 212, 76, 0.52)'],
      [118, 86, 42, 26, 'rgba(255, 234, 128, 0.54)'],
    ];
    for (const [gx, gy, rx, ry, col] of ginkgoPuffs) {
      washBlob(gx, gy, rx, ry, col, (rand() - 0.5) * 0.35);
    }
    // 细碎银杏扇叶笔触与飘落金叶
    for (let i = 0; i < 42; i++) {
      const ang = rand() * Math.PI * 2;
      const rr = rand() * 64;
      const lx = 116 + Math.cos(ang) * rr * 1.15;
      const ly = 128 + Math.sin(ang) * rr * 0.78;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(248, 202, 52, 0.65)' : 'rgba(228, 142, 34, 0.52)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 4 + rand() * 5, 2.5 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 10; i++) {
      const lx = 175 + rand() * 140;
      const ly = 110 + rand() * 130;
      ctx.fillStyle = 'rgba(245, 194, 52, 0.72)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 3.5, 2, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. 秋日朱红明神鸟居（中右侧清晰主体）
    const tx = 342;
    const ty = 132;
    // 柱影与石阶淡彩
    washBlob(tx, 248, 76, 18, 'rgba(132, 118, 108, 0.24)', 0);

    // 鸟居左右朱红立柱（微内倾）
    ctx.strokeStyle = 'rgba(204, 48, 36, 0.88)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(tx - 40, ty + 14);
    ctx.lineTo(tx - 45, ty + 114);
    ctx.moveTo(tx + 40, ty + 14);
    ctx.lineTo(tx + 45, ty + 114);
    ctx.stroke();

    // 立柱暖光高光笔触
    ctx.strokeStyle = 'rgba(246, 128, 92, 0.55)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(tx - 43, ty + 18);
    ctx.lineTo(tx - 47, ty + 110);
    ctx.moveTo(tx + 37, ty + 18);
    ctx.lineTo(tx + 42, ty + 110);
    ctx.stroke();

    // 柱础（深灰黑）
    ctx.fillStyle = 'rgba(54, 48, 48, 0.82)';
    ctx.fillRect(tx - 53, ty + 105, 16, 12);
    ctx.fillRect(tx + 37, ty + 105, 16, 12);

    // 贯木（下横梁）
    ctx.fillStyle = 'rgba(202, 46, 34, 0.88)';
    ctx.fillRect(tx - 58, ty + 34, 116, 10);
    // 岛木（上横梁朱红层）
    ctx.beginPath();
    ctx.moveTo(tx - 70, ty + 12);
    ctx.quadraticCurveTo(tx, ty + 24, tx + 70, ty + 12);
    ctx.lineTo(tx + 66, ty + 23);
    ctx.quadraticCurveTo(tx, ty + 33, tx - 66, ty + 23);
    ctx.closePath();
    ctx.fill();

    // 笠木（最上层微翘墨黑顶檐）
    ctx.fillStyle = 'rgba(46, 40, 42, 0.86)';
    ctx.beginPath();
    ctx.moveTo(tx - 78, ty + 4);
    ctx.quadraticCurveTo(tx, ty + 18, tx + 78, ty + 4);
    ctx.lineTo(tx + 72, ty + 14);
    ctx.quadraticCurveTo(tx, ty + 25, tx - 72, ty + 14);
    ctx.closePath();
    ctx.fill();

    // 中央神额匾额
    ctx.fillStyle = 'rgba(42, 36, 38, 0.85)';
    ctx.fillRect(tx - 9, ty + 22, 18, 22);
    ctx.strokeStyle = 'rgba(236, 198, 108, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx - 7, ty + 24, 14, 18);

    // 7. 淡蓝甜品水池（前景中部，塔皮岸边 + 果冻蓝水面 + 秋色倒影）
    const px = 266;
    const py = 304;
    // 烘焙金黄塔皮池缘
    ctx.save();
    ctx.fillStyle = 'rgba(216, 164, 92, 0.62)';
    ctx.beginPath();
    ctx.ellipse(px, py, 114, 42, -0.04, 0, Math.PI * 2);
    ctx.fill();

    // 清透淡蓝果冻池水（多层水彩叠色）
    const poolGrad = ctx.createRadialGradient(px - 18, py - 8, 10, px, py, 104);
    poolGrad.addColorStop(0.0, 'rgba(138, 222, 248, 0.86)');
    poolGrad.addColorStop(0.62, 'rgba(72, 182, 228, 0.82)');
    poolGrad.addColorStop(1.0, 'rgba(54, 146, 204, 0.72)');
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.ellipse(px, py, 102, 34, -0.04, 0, Math.PI * 2);
    ctx.fill();

    // 池水内倒映淡金银杏与朱红鸟居波纹
    washBlob(px - 42, py + 2, 36, 11, 'rgba(246, 206, 84, 0.36)', -0.06);
    washBlob(px + 42, py - 2, 30, 10, 'rgba(222, 82, 58, 0.28)', 0.04);

    // 水面白色水彩留白高光波纹
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px - 58, py - 10);
    ctx.quadraticCurveTo(px - 22, py - 15, px + 14, py - 9);
    ctx.moveTo(px - 16, py + 9);
    ctx.quadraticCurveTo(px + 20, py + 13, px + 56, py + 7);
    ctx.stroke();

    // 水果塔装饰点缀（淡绿青柠与浆果水彩点）
    ctx.fillStyle = 'rgba(128, 198, 92, 0.75)';
    ctx.beginPath();
    ctx.arc(px - 74, py + 14, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(228, 92, 74, 0.75)';
    ctx.beginPath();
    ctx.arc(px + 72, py + 12, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 8. 局部 2B 铅笔起稿线与未画完笔触（画室正在创作中的手感）
    ctx.strokeStyle = 'rgba(72, 60, 52, 0.34)';
    ctx.lineWidth = 1.2;
    // 地平线与透视参考线
    ctx.beginPath();
    ctx.moveTo(22, h * 0.56);
    ctx.lineTo(w - 22, h * 0.54);
    ctx.moveTo(tx - 88, ty + 8);
    ctx.lineTo(tx + 92, ty + 8);
    ctx.moveTo(tx - 42, ty + 10);
    ctx.lineTo(tx - 48, ty + 122);
    ctx.moveTo(tx + 42, ty + 10);
    ctx.lineTo(tx + 48, ty + 122);
    ctx.stroke();

    // 水池椭圆铅笔草稿线与树冠轻快铅笔勾线
    ctx.strokeStyle = 'rgba(66, 56, 48, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(px + 2, py + 1, 117, 44, -0.04, 0.15, Math.PI * 1.42);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(116, 128, 66, Math.PI * 0.85, Math.PI * 1.95);
    ctx.stroke();

    // 右下角保留轻微未涂满的水彩纸感
    washBlob(w - 42, h - 36, 72, 48, 'rgba(246, 239, 224, 0.72)', -0.2);

    ctx.restore();

    // 画布外框铅笔定界线
    ctx.strokeStyle = 'rgba(116, 102, 86, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 16, w - 36, h - 34);
  });
}

const _tintCol = new THREE.Color();
function tintGeometry(geom, hex) {
  _tintCol.setHex(hex);
  const count = geom.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = _tintCol.r;
    colors[i * 3 + 1] = _tintCol.g;
    colors[i * 3 + 2] = _tintCol.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

/**
 * 构建单个和布坐垫（厚实圆角方垫 + 四角小穗）
 */
function buildZabuton(colorHex, accentHex = 0xd8b468, sharedBodyMat = null, sharedKnotMat = null) {
  const g = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(0.54, 0.075, 0.54, 3, 2, 3);
  // 轻微圆润鼓起
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.sqrt(x * x + z * z) / 0.38;
    const puff = Math.max(0, 1 - r * r) * 0.022;
    const pinch = r < 0.16 && y > 0 ? -0.012 : 0;
    pos.setY(i, y + (y > 0 ? puff + pinch : 0));
  }
  bodyGeo.computeVertexNormals();
  const mat = sharedBodyMat || createToonMaterial({ color: colorHex, interiorFactor: 0.72, rimStrength: 0.2 });
  if (sharedBodyMat) tintGeometry(bodyGeo, colorHex);
  const body = makeMesh(bodyGeo, mat, {
    position: [0, 0.038, 0],
    outline: true,
    outlineScale: 1.03,
  });
  g.add(body);

  // 中心扣结与四角小穗（<0.28m 细小件关闭阴影）
  const knotMat = sharedKnotMat || createToonMaterial({ color: accentHex, interiorFactor: 0.7 });
  const sphereGeo = new THREE.SphereGeometry(0.014, 8, 6);
  if (sharedKnotMat) tintGeometry(sphereGeo, accentHex);
  g.add(makeMesh(sphereGeo, knotMat, { position: [0, 0.082, 0], castShadow: false }));
  const corners = [
    [-0.27, -0.27],
    [0.27, -0.27],
    [-0.27, 0.27],
    [0.27, 0.27],
  ];
  for (const [cx, cz] of corners) {
    const coneGeo = new THREE.ConeGeometry(0.014, 0.04, 6);
    if (sharedKnotMat) tintGeometry(coneGeo, accentHex);
    g.add(
      makeMesh(coneGeo, knotMat, {
        position: [cx * 1.03, 0.032, cz * 1.03],
        rotation: [cz > 0 ? 0.8 : -0.8, 0, cx > 0 ? -0.8 : 0.8],
        castShadow: false,
      })
    );
  }
  return g;
}

export function createStudioInteriorModule() {
  const group = new THREE.Group();
  group.name = 'studio-interior';

  const mats = getSharedMaterials();
  const floorY = STUDIO.room.floorY; // 1.26
  const beamY = STUDIO.room.beamY;   // 3.76

  // 静态合批几何体烘焙辅助
  const _bakeMat = new THREE.Matrix4();
  const _bakePos = new THREE.Vector3();
  const _bakeQuat = new THREE.Quaternion();
  const _bakeEuler = new THREE.Euler();
  const _bakeScale = new THREE.Vector3();

  function bakeGeom(rawGeom, opts = {}) {
    const g = rawGeom.clone();
    const p = opts.position;
    const r = opts.rotation;
    const s = opts.scale;
    _bakePos.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
    _bakeEuler.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
    _bakeQuat.setFromEuler(_bakeEuler);
    if (Array.isArray(s)) {
      _bakeScale.set(s[0], s[1], s[2]);
    } else if (typeof s === 'number') {
      _bakeScale.setScalar(s);
    } else {
      _bakeScale.set(1, 1, 1);
    }
    _bakeMat.compose(_bakePos, _bakeQuat, _bakeScale);
    g.applyMatrix4(_bakeMat);
    rawGeom.dispose();
    return g;
  }

  function bakeFromShared(sharedGeom, opts = {}) {
    const g = sharedGeom.clone();
    const p = opts.position;
    const r = opts.rotation;
    const s = opts.scale;
    _bakePos.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
    _bakeEuler.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0);
    _bakeQuat.setFromEuler(_bakeEuler);
    if (Array.isArray(s)) {
      _bakeScale.set(s[0], s[1], s[2]);
    } else if (typeof s === 'number') {
      _bakeScale.setScalar(s);
    } else {
      _bakeScale.set(1, 1, 1);
    }
    _bakeMat.compose(_bakePos, _bakeQuat, _bakeScale);
    g.applyMatrix4(_bakeMat);
    return g;
  }

  // 常用室内专用材质（带 interiorFactor 与星座投影接受度）
  const darkWoodIn = createToonMaterial({
    color: PALETTE.darkWood,
    map: getTexture('woodPlank'),
    interiorFactor: 0.78,
    rimStrength: 0.18,
  });
  const warmWoodIn = createToonMaterial({
    color: PALETTE.warmWood,
    map: getTexture('woodPlank'),
    interiorFactor: 0.75,
    rimStrength: 0.22,
  });
  const brassMat = createToonMaterial({
    color: PALETTE.brass,
    emissive: 0x452d0a,
    emissiveIntensity: 0.22,
    interiorFactor: 0.55,
    rimStrength: 0.72,
  });
  const castIronMat = createToonMaterial({
    color: 0x25262b,
    interiorFactor: 0.75,
    rimStrength: 0.42,
  });
  const lacquerRedMat = createToonMaterial({
    color: 0x7c1d1a,
    interiorFactor: 0.72,
    rimStrength: 0.45,
  });
  const ceramicTeaMat = createToonMaterial({
    color: 0x865d45,
    interiorFactor: 0.72,
    rimStrength: 0.36,
  });
  const celadonMat = createToonMaterial({
    color: 0x9ab9ab,
    interiorFactor: 0.72,
    rimStrength: 0.42,
  });
  const paperMat = createToonMaterial({
    color: 0xf7f0df,
    interiorFactor: 0.72,
    side: THREE.DoubleSide,
    rimStrength: 0.15,
  });

  // 共享顶点色静态小件材质（与原逐件 createToonMaterial 着色参数完全一致，用于静态合批减 Draw Call）
  const zabutonBodyMat = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    interiorFactor: 0.72,
    rimStrength: 0.2,
  });
  const smallPropMat72 = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    interiorFactor: 0.72,
  });
  const smallPropMat70 = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    interiorFactor: 0.7,
  });
  const smallPropMat75 = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    interiorFactor: 0.75,
  });
  const smallPropMat60 = createToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    interiorFactor: 0.62,
  });

  // 静态网格与反面描边合批器（按 material + castShadow + receiveShadow 分桶，
  // 静态描边统一合并为单个 OutlineBatch，小件 <0.25m 自动关闭 castShadow）
  const staticExclude = new Set();

  // ============================================================================
  // 1. 中央核心：观星球（STUDIO.orrery: (-9.60, 2.55, -3.40), baseY = 1.26）
  // ============================================================================
  const orreryGroup = new THREE.Group();
  orreryGroup.name = 'orrery-assembly';
  orreryGroup.position.set(STUDIO.orrery.x, floorY, STUDIO.orrery.z);
  group.add(orreryGroup);

  const orreryLocalCenterY = STUDIO.orrery.y - floorY + 0.03; // 1.32（使 R=0.80 半弧托架下缘精准相切承座 y=0.50）

  // 1.1 多层八角雕花木基座（y = 1.26 -> 1.76, 局部 0.00 -> 0.50）嵌黄铜边
  const pedTier1 = makeMesh(new THREE.CylinderGeometry(0.66, 0.72, 0.11, 8), darkWoodIn, {
    position: [0, 0.055, 0],
    outline: true,
    outlineScale: 1.022,
  });
  orreryGroup.add(pedTier1);
  orreryGroup.add(
    makeMesh(new THREE.TorusGeometry(0.675, 0.016, 8, 8), brassMat, {
      position: [0, 0.11, 0],
      rotation: [Math.PI / 2, 0, Math.PI / 8],
    })
  );

  // 中段雕花腰身（0.11 -> 0.36）
  orreryGroup.add(
    makeMesh(new THREE.CylinderGeometry(0.51, 0.55, 0.25, 8), darkWoodIn, {
      position: [0, 0.235, 0],
    })
  );
  // 八面雕花木浮雕板 + 黄铜徽饰与转角立筋静态合批（24 Mesh → 2 Mesh）
  const pedPlaqueGeoms = [];
  const pedBrassGeoms = [];
  const plaqueProto = new THREE.BoxGeometry(0.28, 0.17, 0.03);
  const badgeProto = new THREE.OctahedronGeometry(0.032, 0);
  const ribProto = new THREE.CylinderGeometry(0.014, 0.016, 0.25, 6);
  for (let i = 0; i < 8; i++) {
    const aFace = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const aCorner = (i / 8) * Math.PI * 2;
    pedPlaqueGeoms.push(bakeFromShared(plaqueProto, {
      position: [Math.sin(aFace) * 0.495, 0.235, Math.cos(aFace) * 0.495],
      rotation: [0, aFace, 0],
    }));
    pedBrassGeoms.push(bakeFromShared(badgeProto, {
      position: [Math.sin(aFace) * 0.515, 0.235, Math.cos(aFace) * 0.515],
      scale: [1.0, 1.35, 0.35],
      rotation: [0, aFace, 0],
    }));
    pedBrassGeoms.push(bakeFromShared(ribProto, {
      position: [Math.sin(aCorner) * 0.54, 0.235, Math.cos(aCorner) * 0.54],
    }));
  }
  plaqueProto.dispose();
  badgeProto.dispose();
  ribProto.dispose();
  orreryGroup.add(makeMesh(mergeGeometriesSafe(pedPlaqueGeoms), warmWoodIn, { castShadow: false }));
  orreryGroup.add(makeMesh(mergeGeometriesSafe(pedBrassGeoms), brassMat, { castShadow: false }));
  pedPlaqueGeoms.forEach((bg) => bg.dispose());
  pedBrassGeoms.forEach((bg) => bg.dispose());

  // 顶层八角线脚（0.36 -> 0.45）+ 嵌黄铜边 + 顶部黄铜承座（0.45 -> 0.50）
  orreryGroup.add(
    makeMesh(new THREE.CylinderGeometry(0.62, 0.56, 0.09, 8), darkWoodIn, {
      position: [0, 0.405, 0],
      outline: true,
      outlineScale: 1.022,
    })
  );
  orreryGroup.add(
    makeMesh(new THREE.TorusGeometry(0.625, 0.016, 8, 8), brassMat, {
      position: [0, 0.45, 0],
      rotation: [Math.PI / 2, 0, Math.PI / 8],
    })
  );
  orreryGroup.add(
    makeMesh(new THREE.CylinderGeometry(0.36, 0.42, 0.05, 16), brassMat, {
      position: [0, 0.475, 0],
    })
  );

  // 黄铜托架半弧（半径 0.80、管半径 0.020，弧底外缘 1.32 - 0.80 - 0.02 = 0.50 精准相切承托在基座承座顶面）
  const cradleRadius = 0.80;
  const cradleTube = 0.020;
  const cradleArc = makeMesh(
    new THREE.TorusGeometry(cradleRadius, cradleTube, 10, 36, Math.PI * 0.92),
    brassMat,
    {
      position: [0, orreryLocalCenterY, 0],
      rotation: [0, 0, -Math.PI * 0.96],
      outline: true,
      outlineScale: 1.04,
    }
  );
  orreryGroup.add(cradleArc);
  // 4 根固定黄铜弯杆：从基座承座外侧绕行承托 cradleArc 下半部外侧（全程距环心 >= 0.82m，彻底消除旋转环穿模）
  const cradleAttachRadius = cradleRadius + cradleTube; // 0.82
  const cradleAttachTheta = 0.68;
  const cradleStrutGeoms = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const endX = sx * cradleAttachRadius * Math.sin(cradleAttachTheta);
      const endY = orreryLocalCenterY - cradleAttachRadius * Math.cos(cradleAttachTheta);
      cradleStrutGeoms.push(createTaperedTube(
        [
          [sx * 0.26, 0.49, sz * 0.24],
          [sx * 0.50, 0.56, sz * 0.16],
          [endX, endY, 0],
        ],
        0.016,
        0.011,
        10,
        6
      ));
    }
  }
  orreryGroup.add(makeMesh(mergeGeometriesSafe(cradleStrutGeoms), brassMat));
  cradleStrutGeoms.forEach((bg) => bg.dispose());

  // 1.2 4 层嵌套黄铜浑天仪环（共享微倾支架，angles[0..3]=0 时精确共面！）
  const orreryCore = new THREE.Group();
  orreryCore.position.set(0, orreryLocalCenterY, 0);
  orreryCore.rotation.set(0.18, 0.28, 0); // 微微朝向拉门与观赏视角
  orreryGroup.add(orreryCore);

  // 最外环外缘 0.68 + 0.020 = 0.70，最低点 1.32 - 0.70 = 0.62，高于基座顶面 y=0.50 达 0.12m，且距 cradleArc 内缘 0.78 有 8cm 净距
  const ringRadii = [0.68, 0.57, 0.46, 0.36];
  const ringTubes = [0.020, 0.018, 0.016, 0.014];
  const ringPivotZ = [0, 0, Math.PI * 0.25, -Math.PI * 0.25];
  const orreryRings = [];

  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = ringPivotZ[i];
    orreryCore.add(pivot);

    const ringGroup = new THREE.Group();
    pivot.add(ringGroup);

    const r = ringRadii[i];
    const tube = ringTubes[i];

    // 主扁环
    const mainRing = makeMesh(new THREE.TorusGeometry(r, tube, 10, 56), brassMat, {
      scale: [1, 1, 0.46],
      outline: true,
      outlineScale: 1.035,
    });
    ringGroup.add(mainRing);

    // 内侧细装饰圈 + 全部刻度/四方位星标合批为每环 1 个 Mesh（76 Mesh → 4 Mesh）
    const ringDetailGeoms = [];
    ringDetailGeoms.push(bakeGeom(new THREE.TorusGeometry(r - tube * 1.35, tube * 0.34, 6, 48), {
      scale: [1, 1, 0.4],
    }));

    const ticks = 24 - i * 4;
    const cardinalProto = new THREE.OctahedronGeometry(0.018 - i * 0.002, 0);
    const minorProto = new THREE.BoxGeometry(0.010, 0.022, 0.012);
    for (let k = 0; k < ticks; k++) {
      const ang = (k / ticks) * Math.PI * 2;
      const isCardinal = k % (ticks / 4) === 0;
      ringDetailGeoms.push(bakeFromShared(isCardinal ? cardinalProto : minorProto, {
        position: [Math.cos(ang) * r, Math.sin(ang) * r, 0],
        rotation: [0, 0, ang],
      }));
    }
    cardinalProto.dispose();
    minorProto.dispose();
    ringGroup.add(makeMesh(mergeGeometriesSafe(ringDetailGeoms), brassMat, { castShadow: false }));
    ringDetailGeoms.forEach((bg) => bg.dispose());

    orreryRings.push(ringGroup);
  }

  // 1.3 环心发光星球 + 克制外层淡蓝/淡金光晕球（防连珠共面过曝泛白）
  const planetMat = createOrreryPlanetMaterial();
  const planetPulseUniform = { value: 0.0 };
  const planetCloudUniform = { value: 0.0 };
  planetMat.uniforms.uPulse = planetPulseUniform;
  planetMat.uniforms.uStudioCloud = planetCloudUniform;
  const corePlanet = makeMesh(new THREE.SphereGeometry(0.23, 32, 24), planetMat, {
    castShadow: false,
    receiveShadow: false,
  });
  orreryCore.add(corePlanet);

  const innerHaloMat = new THREE.MeshBasicMaterial({
    color: 0x70d2ff,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const innerHalo = new THREE.Mesh(new THREE.SphereGeometry(0.30, 24, 18), innerHaloMat);
  orreryCore.add(innerHalo);

  const outerHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffe496,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerHalo = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 18), outerHaloMat);
  orreryCore.add(outerHalo);

  // 1.4 4 颗绕行小星体（含 1 颗带光环）
  const miniPlanetSpecs = [
    { r: 0.36, size: 0.036, speed: 0.78, phase: 0.4, tiltX: 0.25, tiltZ: 0.15, color: 0xffe08a, emissive: 0x8a6418, ringed: false },
    { r: 0.50, size: 0.044, speed: -0.56, phase: 2.1, tiltX: -0.32, tiltZ: 0.22, color: 0x78c8ff, emissive: 0x20689c, ringed: false },
    { r: 0.65, size: 0.048, speed: 0.42, phase: 4.0, tiltX: 0.18, tiltZ: -0.35, color: 0xf4c978, emissive: 0x755118, ringed: true },
    { r: 0.80, size: 0.034, speed: -0.31, phase: 5.2, tiltX: -0.22, tiltZ: -0.28, color: 0xeb9b78, emissive: 0x6e321a, ringed: false },
  ];
  const miniPlanets = [];
  for (const sp of miniPlanetSpecs) {
    const orbitPivot = new THREE.Group();
    orbitPivot.rotation.set(sp.tiltX, 0, sp.tiltZ);
    orreryCore.add(orbitPivot);

    const pGroup = new THREE.Group();
    const pMat = createToonMaterial({
      color: sp.color,
      emissive: sp.emissive,
      emissiveIntensity: 0.55,
      rimStrength: 0.5,
    });
    pGroup.add(makeMesh(new THREE.SphereGeometry(sp.size, 14, 12), pMat, { castShadow: false }));
    if (sp.ringed) {
      const satRing = makeMesh(
        new THREE.RingGeometry(sp.size * 1.45, sp.size * 2.25, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffe7a8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.82,
        }),
        { rotation: [Math.PI * 0.42, 0.2, 0], castShadow: false }
      );
      pGroup.add(satRing);
    }
    orbitPivot.add(pGroup);
    miniPlanets.push({ group: pGroup, spec: sp });
  }

  // 1.5 48 颗圆形柔光星尘粒子（带径向羽化 CanvasTexture 的 Points）
  const softGlowTex = createSoftGlowParticleTexture();
  const STARDUST_COUNT = 48;
  const stardustPositions = new Float32Array(STARDUST_COUNT * 3);
  const stardustColors = new Float32Array(STARDUST_COUNT * 3);
  const stardustSeeds = [];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < STARDUST_COUNT; i++) {
    const rad = 0.42 + hash1D(i, 11) * 0.74;
    const theta = hash1D(i, 23) * Math.PI * 2;
    const elev = (hash1D(i, 37) - 0.5) * 1.15;
    const speed = (0.18 + hash1D(i, 43) * 0.34) * (i % 2 === 0 ? 1 : -1);
    const scale = 0.65 + hash1D(i, 59) * 0.85;
    stardustSeeds.push({ rad, theta, elev, speed, scale, bobPhase: hash1D(i, 71) * Math.PI * 2 });
    stardustPositions[i * 3] = Math.cos(theta) * rad;
    stardustPositions[i * 3 + 1] = elev;
    stardustPositions[i * 3 + 2] = Math.sin(theta) * rad;
    tmpColor.setHex(i % 3 === 0 ? PALETTE.orreryGold : PALETTE.orreryBlue);
    stardustColors[i * 3] = tmpColor.r;
    stardustColors[i * 3 + 1] = tmpColor.g;
    stardustColors[i * 3 + 2] = tmpColor.b;
  }
  const stardustGeo = new THREE.BufferGeometry();
  stardustGeo.setAttribute('position', new THREE.BufferAttribute(stardustPositions, 3));
  stardustGeo.setAttribute('color', new THREE.BufferAttribute(stardustColors, 3));
  const stardustMat = new THREE.PointsMaterial({
    map: softGlowTex,
    size: 0.082,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.80,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stardustPoints = new THREE.Points(stardustGeo, stardustMat);
  stardustPoints.frustumCulled = false;
  orreryCore.add(stardustPoints);

  // 1.6 共面爆发环形光波与圆形柔光散开星尘（由 pulse & ringExpand 驱动）
  const waveRingMat = new THREE.MeshBasicMaterial({
    color: 0xbcecff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const waveRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.0, 48), waveRingMat);
  waveRingMesh.visible = false;
  orreryCore.add(waveRingMesh);

  const BURST_COUNT = 24;
  const burstPositions = new Float32Array(BURST_COUNT * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
  const burstMat = new THREE.PointsMaterial({
    map: softGlowTex,
    color: 0xffeaa8,
    size: 0.115,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.visible = false;
  burstPoints.frustumCulled = false;
  orreryCore.add(burstPoints);

  // 1.6b 点击微互动淡金微光星尘波纹（由 simCtx.interactions?.orreryPulse 驱动）
  const INTERACT_DUST_COUNT = 32;
  const interactDustPositions = new Float32Array(INTERACT_DUST_COUNT * 3);
  const interactDustGeo = new THREE.BufferGeometry();
  interactDustGeo.setAttribute('position', new THREE.BufferAttribute(interactDustPositions, 3));
  const interactDustMat = new THREE.PointsMaterial({
    map: softGlowTex,
    color: 0xffe69c,
    size: 0.105,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const interactDustPoints = new THREE.Points(interactDustGeo, interactDustMat);
  interactDustPoints.visible = false;
  interactDustPoints.frustumCulled = false;
  orreryCore.add(interactDustPoints);

  // 为浑天仪主体组、发光核心与黄铜环统一标注交互标记
  orreryGroup.traverse((obj) => {
    obj.userData.interactive = 'orrery';
  });
  // 合并浑天仪静态八角木基座与托架（保留 interactive='orrery'，排除旋转核心 orreryCore）
  batchStaticSubtree(orreryGroup, {
    exclude: [orreryCore],
    outlineBatchName: 'OrreryPedestalOutlineBatch',
    batchPrefix: 'OrreryPedestalBatch',
    preserveInteractive: 'orrery',
  });
  staticExclude.add(orreryGroup);

  // 1.7 基座旁榻榻米上的观测仪器：黄铜星盘、木框玻璃沙漏、六分仪（非交互静态地面小件，纳入室内合批）
  const orreryFloorProps = new THREE.Group();
  orreryFloorProps.position.set(STUDIO.orrery.x, floorY, STUDIO.orrery.z);
  group.add(orreryFloorProps);

  // 星盘（Astrolabe）
  const astrolabe = new THREE.Group();
  astrolabe.position.set(0.62, 0.0, 0.62);
  astrolabe.rotation.set(0, -0.45, 0);
  astrolabe.add(makeMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.014, 24), brassMat, { position: [0, 0.008, 0], castShadow: false }));
  astrolabe.add(
    makeMesh(new THREE.TorusGeometry(0.13, 0.008, 6, 24), brassMat, {
      position: [0, 0.018, 0],
      rotation: [Math.PI / 2, 0, 0],
      castShadow: false,
    })
  );
  astrolabe.add(
    makeMesh(new THREE.TorusGeometry(0.075, 0.006, 6, 20), brassMat, {
      position: [0.02, 0.02, 0],
      rotation: [Math.PI / 2, 0, 0],
      castShadow: false,
    })
  );
  astrolabe.add(makeMesh(new THREE.BoxGeometry(0.28, 0.008, 0.018), brassMat, { position: [0, 0.024, 0], rotation: [0, 0.55, 0], castShadow: false }));
  astrolabe.add(
    makeMesh(new THREE.TorusGeometry(0.025, 0.005, 6, 12), brassMat, {
      position: [0, 0.012, -0.17],
      rotation: [Math.PI / 2, 0, 0],
      castShadow: false,
    })
  );
  orreryFloorProps.add(astrolabe);

  // 木框玻璃沙漏（Hourglass）
  const hourglass = new THREE.Group();
  hourglass.position.set(-0.62, 0.0, 0.58);
  hourglass.add(makeMesh(new THREE.CylinderGeometry(0.082, 0.088, 0.022, 6), darkWoodIn, { position: [0, 0.011, 0], castShadow: false }));
  hourglass.add(makeMesh(new THREE.CylinderGeometry(0.082, 0.082, 0.022, 6), darkWoodIn, { position: [0, 0.255, 0], castShadow: false }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    hourglass.add(
      makeMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 6), brassMat, {
        position: [Math.cos(a) * 0.068, 0.133, Math.sin(a) * 0.068],
        castShadow: false,
      })
    );
  }
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff4ff,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    depthWrite: false,
  });
  hourglass.add(makeMesh(new THREE.ConeGeometry(0.052, 0.11, 14), glassMat, { position: [0, 0.075, 0], castShadow: false }));
  hourglass.add(
    makeMesh(new THREE.ConeGeometry(0.052, 0.11, 14), glassMat, {
      position: [0, 0.19, 0],
      rotation: [Math.PI, 0, 0],
      castShadow: false,
    })
  );
  const sandMat = createToonMaterial({ color: 0xe6c173, interiorFactor: 0.65 });
  hourglass.add(makeMesh(new THREE.ConeGeometry(0.042, 0.062, 12), sandMat, { position: [0, 0.052, 0], castShadow: false }));
  hourglass.add(
    makeMesh(new THREE.ConeGeometry(0.032, 0.045, 12), sandMat, {
      position: [0, 0.165, 0],
      rotation: [Math.PI, 0, 0],
      castShadow: false,
    })
  );
  orreryFloorProps.add(hourglass);

  // 六分仪（Sextant）
  const sextant = new THREE.Group();
  sextant.position.set(-0.66, 0.0, -0.52);
  sextant.rotation.set(0, 0.85, 0);
  sextant.add(
    makeMesh(new THREE.TorusGeometry(0.16, 0.011, 6, 18, Math.PI / 3), brassMat, {
      position: [0, 0.014, 0],
      rotation: [Math.PI / 2, 0, -Math.PI / 6],
      castShadow: false,
    })
  );
  sextant.add(makeMesh(new THREE.BoxGeometry(0.17, 0.01, 0.014), brassMat, { position: [0.075, 0.014, -0.042], rotation: [0, 0.52, 0], castShadow: false }));
  sextant.add(makeMesh(new THREE.BoxGeometry(0.17, 0.01, 0.014), brassMat, { position: [0.075, 0.014, 0.042], rotation: [0, -0.52, 0], castShadow: false }));
  sextant.add(makeMesh(new THREE.BoxGeometry(0.18, 0.012, 0.012), brassMat, { position: [0.08, 0.024, 0.01], rotation: [0, -0.14, 0], castShadow: false }));
  sextant.add(
    makeMesh(new THREE.CylinderGeometry(0.014, 0.012, 0.11, 10), brassMat, {
      position: [0.05, 0.036, -0.025],
      rotation: [0, 0.5, Math.PI / 2],
      castShadow: false,
    })
  );
  orreryFloorProps.add(sextant);

  // ============================================================================
  // 2. 画画的角落（STUDIO.interior.easel: (-8.35, 1.26, -1.75), rotY = 0.42）
  // ============================================================================
  const easelArea = new THREE.Group();
  easelArea.name = 'painting-corner';
  group.add(easelArea);

  const easelGroup = new THREE.Group();
  easelGroup.position.set(STUDIO.interior.easel.x, floorY, STUDIO.interior.easel.z);
  easelGroup.rotation.y = STUDIO.interior.easel.rotY;
  easelArea.add(easelGroup);

  // A 型木画架（前腿抬高 +0.024、后腿微抬贴合榻榻米 y=0）
  const legGeo = new THREE.BoxGeometry(0.042, 1.56, 0.036);
  easelGroup.add(makeMesh(legGeo, warmWoodIn, { position: [-0.22, 0.764, 0.08], rotation: [-0.15, 0, -0.14] }));
  easelGroup.add(makeMesh(legGeo, warmWoodIn, { position: [0.22, 0.764, 0.08], rotation: [-0.15, 0, 0.14] }));
  easelGroup.add(makeMesh(new THREE.BoxGeometry(0.038, 1.48, 0.034), warmWoodIn, { position: [0, 0.703, -0.32], rotation: [0.32, 0, 0] }));
  // 横档与托画槽
  easelGroup.add(makeMesh(new THREE.BoxGeometry(0.76, 0.038, 0.072), warmWoodIn, { position: [0, 0.58, 0.14], rotation: [-0.15, 0, 0] }));
  easelGroup.add(makeMesh(new THREE.BoxGeometry(0.46, 0.032, 0.032), warmWoodIn, { position: [0, 0.28, 0.17], rotation: [-0.15, 0, 0] }));
  easelGroup.add(makeMesh(new THREE.BoxGeometry(0.12, 0.055, 0.065), warmWoodIn, { position: [0, 1.15, 0.05], rotation: [-0.15, 0, 0] }));

  // 未画完的日系水彩庭院与鸟居画布（自包含 Canvas2D 精致水彩）
  const paintingMat = createToonMaterial({
    map: createWatercolorEaselTexture(),
    interiorFactor: 0.65,
    rimStrength: 0.18,
  });
  const canvasSideMat = createToonMaterial({ color: 0xf4ecda, interiorFactor: 0.7 });
  const canvasMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.52, 0.026),
    [canvasSideMat, canvasSideMat, canvasSideMat, canvasSideMat, paintingMat, canvasSideMat]
  );
  canvasMesh.position.set(0, 0.86, 0.095);
  canvasMesh.rotation.x = -0.15;
  canvasMesh.castShadow = true;
  canvasMesh.receiveShadow = true;
  addToonOutline(canvasMesh, 1.018);
  easelGroup.add(canvasMesh);

  // 敞开的木质颜料箱（内躺彩色颜料管）
  const paintBox = new THREE.Group();
  paintBox.position.set(-7.66, floorY, -1.58);
  paintBox.rotation.y = -0.38;
  easelArea.add(paintBox);
  paintBox.add(makeMesh(new THREE.BoxGeometry(0.38, 0.065, 0.25), warmWoodIn, { position: [0, 0.032, 0] }));
  // 敞开盖子
  const boxLid = new THREE.Group();
  boxLid.position.set(0, 0.065, -0.125);
  boxLid.rotation.x = -1.78;
  boxLid.add(makeMesh(new THREE.BoxGeometry(0.38, 0.02, 0.25), warmWoodIn, { position: [0, 0.01, 0.125] }));
  boxLid.add(makeMesh(new THREE.BoxGeometry(0.04, 0.015, 0.015), brassMat, { position: [0, 0.005, 0.25], castShadow: false }));
  paintBox.add(boxLid);
  // 8 支彩色颜料管（关闭小件阴影）
  const tubeColors = [0xd43b28, 0xf2be2a, 0x2f68c4, 0x4b9452, 0xe8722c, 0xf6f4ee, 0x8046a6, 0x6b4428];
  for (let i = 0; i < tubeColors.length; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const tubeG = new THREE.Group();
    tubeG.position.set(-0.12 + col * 0.08, 0.068, -0.05 + row * 0.10);
    tubeG.rotation.y = (hash1D(i, 81) - 0.5) * 0.22;
    tubeG.add(makeMesh(tintGeometry(new THREE.CylinderGeometry(0.013, 0.011, 0.072, 8), tubeColors[i]), smallPropMat72, { rotation: [0, 0, Math.PI / 2], castShadow: false }));
    tubeG.add(makeMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.014, 6), castIronMat, { position: [0.042, 0, 0], rotation: [0, 0, Math.PI / 2], castShadow: false }));
    paintBox.add(tubeG);
  }

  // 金属水彩盒（打开的 12 色半块水彩，关闭小件阴影）
  const watercolorBox = new THREE.Group();
  watercolorBox.position.set(-7.96, floorY, -1.28);
  watercolorBox.rotation.y = 0.25;
  easelArea.add(watercolorBox);
  watercolorBox.add(makeMesh(new THREE.BoxGeometry(0.22, 0.022, 0.11), mats.silver, { position: [0, 0.011, 0], castShadow: false }));
  watercolorBox.add(makeMesh(new THREE.BoxGeometry(0.22, 0.01, 0.11), mats.silver, { position: [0, 0.005, -0.115], castShadow: false }));
  const panColors = [0xd83a28, 0xe86e28, 0xf4c430, 0x5ea646, 0x2d78c2, 0x3b488c, 0x8c4496, 0x9c5234, 0x3c3430, 0xf2e4c8, 0x58b8d8, 0xd85888];
  for (let i = 0; i < 12; i++) {
    const px = -0.088 + (i % 6) * 0.035;
    const pz = i < 6 ? -0.026 : 0.026;
    watercolorBox.add(
      makeMesh(
        tintGeometry(new THREE.BoxGeometry(0.026, 0.012, 0.036), panColors[i]),
        smallPropMat72,
        { position: [px, 0.024, pz], castShadow: false }
      )
    );
  }

  // 带立体颜料坨的木调色盘
  const paletteShape = new THREE.Shape();
  paletteShape.ellipse(0, 0, 0.155, 0.115, 0, Math.PI * 2, false, 0);
  const thumbHole = new THREE.Path();
  thumbHole.absarc(-0.085, -0.035, 0.024, 0, Math.PI * 2, true);
  paletteShape.holes.push(thumbHole);
  const paletteGeo = new THREE.ExtrudeGeometry(paletteShape, { depth: 0.012, bevelEnabled: false });
  paletteGeo.rotateX(-Math.PI / 2);
  const paletteGroup = new THREE.Group();
  paletteGroup.position.set(-8.86, floorY, -1.42);
  paletteGroup.rotation.y = 0.62;
  easelArea.add(paletteGroup);
  paletteGroup.add(makeMesh(paletteGeo, warmWoodIn, { position: [0, 0.002, 0], castShadow: false }));
  const dabColors = [0xd43b28, 0xf27b35, 0xf2be2a, 0x4b9452, 0x2e6ec8, 0x7b4aa8, 0xfaf7f0];
  for (let i = 0; i < dabColors.length; i++) {
    const a = -0.7 + i * 0.44;
    const dab = makeMesh(
      tintGeometry(new THREE.SphereGeometry(0.018, 10, 8), dabColors[i]),
      smallPropMat70,
      {
        position: [Math.cos(a) * 0.105, 0.018, Math.sin(a) * 0.078],
        scale: [1.15, 0.55, 0.95],
        castShadow: false,
      }
    );
    paletteGroup.add(dab);
  }

  // 半透明浑水玻璃笔洗（内斜插 2 支洗到一半的画笔）
  const washerGroup = new THREE.Group();
  washerGroup.position.set(-8.08, floorY, -2.02);
  easelArea.add(washerGroup);
  const jarGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdaf0f8,
    transparent: true,
    opacity: 0.40,
    roughness: 0.1,
    depthWrite: false,
  });
  washerGroup.add(makeMesh(new THREE.CylinderGeometry(0.062, 0.056, 0.13, 16, 1, true), jarGlassMat, { position: [0, 0.065, 0], castShadow: false }));
  washerGroup.add(makeMesh(new THREE.CylinderGeometry(0.056, 0.056, 0.01, 16), jarGlassMat, { position: [0, 0.005, 0], castShadow: false }));
  const murkyWaterMat = new THREE.MeshBasicMaterial({
    color: 0x5c808c,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  washerGroup.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.051, 0.088, 14), murkyWaterMat, { position: [0, 0.05, 0], castShadow: false }));
  // 2 支斜插在浑水里的画笔
  const halfBrushes = [
    { rotZ: 0.34, rotY: 0.4, color: 0x9c422c, len: 0.25 },
    { rotZ: -0.28, rotY: 1.9, color: 0x3b668c, len: 0.22 },
  ];
  for (const hb of halfBrushes) {
    const bGrp = new THREE.Group();
    bGrp.position.set(0, 0.02, 0);
    bGrp.rotation.set(0, hb.rotY, hb.rotZ);
    bGrp.add(
      makeMesh(
        tintGeometry(new THREE.CylinderGeometry(0.004, 0.006, hb.len, 6), hb.color),
        smallPropMat70,
        { position: [0, hb.len * 0.5, 0], castShadow: false }
      )
    );
    bGrp.add(makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.025, 6), mats.silver, { position: [0, 0.025, 0], castShadow: false }));
    bGrp.add(makeMesh(new THREE.ConeGeometry(0.007, 0.026, 6), castIronMat, { position: [0, 0.005, 0], rotation: [Math.PI, 0, 0], castShadow: false }));
    washerGroup.add(bGrp);
  }

  // 插满画笔的陶瓷笔筒（关闭小件阴影）
  const brushPot = new THREE.Group();
  brushPot.position.set(-8.82, floorY, -1.86);
  easelArea.add(brushPot);
  brushPot.add(makeMesh(new THREE.CylinderGeometry(0.054, 0.046, 0.13, 14), celadonMat, { position: [0, 0.065, 0], outline: true, castShadow: false }));
  const brushHandleColors = [0x8c3c28, 0xd8a846, 0x3a5a8c, 0x5c3e2c, 0x4c7c52, 0xa84836, 0x2e3440, 0xb87236, 0x744c7c];
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    const len = 0.20 + hash1D(i, 93) * 0.11;
    const tilt = 0.08 + hash1D(i, 97) * 0.16;
    const bg = new THREE.Group();
    bg.position.set(Math.cos(ang) * 0.018, 0.04, Math.sin(ang) * 0.018);
    bg.rotation.set(Math.sin(ang) * tilt, 0, -Math.cos(ang) * tilt);
    bg.add(
      makeMesh(
        tintGeometry(new THREE.CylinderGeometry(0.0045, 0.0035, len, 6), brushHandleColors[i]),
        smallPropMat70,
        { position: [0, len * 0.5, 0], castShadow: false }
      )
    );
    bg.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.022, 6), mats.silver, { position: [0, len, 0], castShadow: false }));
    bg.add(makeMesh(new THREE.ConeGeometry(0.007, 0.028, 6), castIronMat, { position: [0, len + 0.024, 0], castShadow: false }));
    brushPot.add(bg);
  }

  // 铅笔与橡皮屑（关闭小件阴影）
  for (let i = 0; i < 2; i++) {
    const pGrp = new THREE.Group();
    pGrp.position.set(-8.55 + i * 0.12, floorY + 0.005, -2.14 + i * 0.06);
    pGrp.rotation.y = 0.45 + i * 0.72;
    pGrp.add(makeMesh(tintGeometry(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 6), 0xe6b43c), smallPropMat72, { rotation: [0, 0, Math.PI / 2], castShadow: false }));
    pGrp.add(makeMesh(new THREE.ConeGeometry(0.0045, 0.018, 6), warmWoodIn, { position: [0.094, 0, 0], rotation: [0, 0, -Math.PI / 2], castShadow: false }));
    easelArea.add(pGrp);
  }
  easelArea.add(
    makeMesh(tintGeometry(new THREE.BoxGeometry(0.045, 0.014, 0.022), 0xf7f5ef), smallPropMat72, {
      position: [-8.38, floorY + 0.007, -2.22],
      rotation: [0, 0.3, 0],
      castShadow: false,
    })
  );
  for (let i = 0; i < 8; i++) {
    easelArea.add(
      makeMesh(tintGeometry(new THREE.SphereGeometry(0.0055, 5, 4), 0xeeeae0), smallPropMat72, {
        position: [-8.42 + (hash1D(i, 121) - 0.5) * 0.14, floorY + 0.004, -2.22 + (hash1D(i, 127) - 0.5) * 0.12],
        scale: [1.5, 0.5, 0.8],
        castShadow: false,
      })
    );
  }

  // 散落榻榻米上的 5 张手绘速写画稿（其中 2 张在阵风到达画室时掀起一角！）
  const sketchTextures = [createSketchTexture(0), createSketchTexture(1), createSketchTexture(2)];
  const sketchMats = sketchTextures.map((tex) =>
    createToonMaterial({
      map: tex,
      side: THREE.DoubleSide,
      interiorFactor: 0.72,
      rimStrength: 0.12,
    })
  );
  const floorSketchSpecs = [
    { x: -8.68, z: -2.32, rotY: 0.28, kind: 0, flutter: true },
    { x: -8.02, z: -2.38, rotY: -0.42, kind: 1, flutter: true },
    { x: -7.52, z: -2.02, rotY: 0.65, kind: 2, flutter: false },
    { x: -9.05, z: -1.88, rotY: -0.18, kind: 0, flutter: false },
    { x: -7.75, z: -1.16, rotY: 0.15, kind: 1, flutter: false },
  ];
  const flutteringSketches = [];
  for (let i = 0; i < floorSketchSpecs.length; i++) {
    const sp = floorSketchSpecs[i];
    const segs = sp.flutter ? 6 : 1;
    const geo = new THREE.PlaneGeometry(0.28, 0.21, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const mesh = makeMesh(geo, sketchMats[sp.kind], {
      position: [sp.x, floorY + 0.004 + i * 0.001, sp.z],
      rotation: [0, sp.rotY, 0],
      castShadow: false,
    });
    easelArea.add(mesh);
    if (sp.flutter) {
      staticExclude.add(mesh);
      flutteringSketches.push({
        mesh,
        basePositions: new Float32Array(geo.attributes.position.array),
        phase: i * 1.4,
      });
    }
  }

  // 墙边贴 3 张纸胶带速写（左矮墙内表面在 X = -12.7265，贴在 -12.716 即墙前 1cm）
  const tapeMat = createToonMaterial({ color: 0xe6c87a, interiorFactor: 0.72, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const sg = new THREE.Group();
    sg.position.set(STUDIO.leftWallX + 0.084, floorY + 0.27 + (i % 2) * 0.04, -2.35 + i * 0.36);
    sg.rotation.set(0, Math.PI / 2, (i - 1) * 0.07);
    sg.add(makeMesh(new THREE.PlaneGeometry(0.24, 0.18), sketchMats[i], { castShadow: false }));
    sg.add(makeMesh(new THREE.PlaneGeometry(0.06, 0.018), tapeMat, { position: [-0.09, 0.085, 0.003], rotation: [0, 0, 0.42], castShadow: false }));
    sg.add(makeMesh(new THREE.PlaneGeometry(0.06, 0.018), tapeMat, { position: [0.09, 0.085, 0.003], rotation: [0, 0, -0.35], castShadow: false }));
    easelArea.add(sg);
  }

  // 靠墙画框与画纸卷（左墙边）
  const frameSpecs = [
    { z: -2.92, w: 0.42, h: 0.34, lean: 0.16, mat: darkWoodIn },
    { z: -3.02, w: 0.34, h: 0.42, lean: 0.22, mat: warmWoodIn },
  ];
  for (let i = 0; i < frameSpecs.length; i++) {
    const fs = frameSpecs[i];
    const fg = new THREE.Group();
    fg.position.set(STUDIO.leftWallX + 0.16 + i * 0.055, floorY + fs.h * 0.48, fs.z);
    fg.rotation.set(0, Math.PI / 2, fs.lean);
    fg.add(makeMesh(new THREE.BoxGeometry(fs.w, fs.h, 0.025), fs.mat));
    fg.add(makeMesh(new THREE.PlaneGeometry(fs.w - 0.07, fs.h - 0.07), paperMat, { position: [0, 0, 0.014], castShadow: false }));
    easelArea.add(fg);
  }
  // 画纸卷桶（靠左墙）
  const rollBasket = new THREE.Group();
  rollBasket.position.set(STUDIO.leftWallX + 0.24, floorY, -3.45);
  easelArea.add(rollBasket);
  rollBasket.add(makeMesh(new THREE.CylinderGeometry(0.14, 0.12, 0.28, 12), mats.bambooDry, { position: [0, 0.14, 0] }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const h = 0.42 + hash1D(i, 151) * 0.14;
    rollBasket.add(
      makeMesh(new THREE.CylinderGeometry(0.026, 0.026, h, 10), paperMat, {
        position: [Math.cos(a) * 0.052, h * 0.5 + 0.02, Math.sin(a) * 0.052],
        rotation: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12],
        castShadow: false,
      })
    );
  }

  // 墙钩上垂挂沾颜料的围裙（挂在右侧前墙柱内侧，方便视角欣赏且不遮圆窗）
  const apronPivot = new THREE.Group();
  apronPivot.position.set(STUDIO.room.maxX - 0.07, floorY + 1.05, -1.62);
  apronPivot.rotation.y = -Math.PI / 2;
  easelArea.add(apronPivot);
  // 木墙钩底座与挂钉
  apronPivot.add(makeMesh(new THREE.BoxGeometry(0.16, 0.055, 0.025), darkWoodIn, { position: [0, 0.02, -0.01], castShadow: false }));
  apronPivot.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8), warmWoodIn, { position: [0, 0.02, 0.025], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  const apronHang = new THREE.Group();
  apronHang.position.set(0, 0.01, 0.042);
  apronPivot.add(apronHang);
  const apronMat = createToonMaterial({
    map: createApronTexture(),
    side: THREE.DoubleSide,
    interiorFactor: 0.72,
    rimStrength: 0.18,
  });
  // 围裙颈带环
  apronHang.add(makeMesh(new THREE.TorusGeometry(0.055, 0.008, 6, 16, Math.PI), apronMat, { position: [0, -0.05, 0] }));
  // 围裙主体
  apronHang.add(makeMesh(new THREE.BoxGeometry(0.30, 0.56, 0.016), apronMat, { position: [0, -0.35, 0.005] }));
  batchStaticSubtree(apronHang, { batchPrefix: 'ApronBatch' });
  staticExclude.add(apronHang);

  // ============================================================================
  // 3. 茶席与火钵（teaTable: (-6.55, 1.26, -3.15), hibachi: (-6.05, 1.26, -3.85)）
  // ============================================================================
  const teaGroup = new THREE.Group();
  teaGroup.name = 'tea-and-hibachi';
  group.add(teaGroup);

  const tx = STUDIO.interior.teaTable.x;
  const tz = STUDIO.interior.teaTable.z;
  const tableH = 0.34;
  const tableTopY = floorY + tableH;

  // 矮木桌
  const teaTable = new THREE.Group();
  teaTable.position.set(tx, floorY, tz);
  teaGroup.add(teaTable);
  teaTable.add(makeMesh(new THREE.BoxGeometry(1.06, 0.042, 0.74), warmWoodIn, { position: [0, tableH - 0.021, 0], outline: true, outlineScale: 1.018 }));
  teaTable.add(makeMesh(new THREE.BoxGeometry(0.94, 0.04, 0.62), darkWoodIn, { position: [0, tableH - 0.06, 0] }));
  for (const [lx, lz] of [[-0.44, -0.28], [0.44, -0.28], [-0.44, 0.28], [0.44, 0.28]]) {
    teaTable.add(makeMesh(new THREE.BoxGeometry(0.052, tableH - 0.04, 0.052), darkWoodIn, { position: [lx, (tableH - 0.04) * 0.5, lz] }));
  }

  // 3 只厚实和布坐垫（含猫坐垫精确位于 (-6.10, 1.26, -2.35)，不放猫！）
  const catZabuton = buildZabuton(0x3a5278, 0xe8c468, zabutonBodyMat, smallPropMat70);
  catZabuton.position.set(STUDIO.interior.catCushion.x, floorY, STUDIO.interior.catCushion.z);
  catZabuton.rotation.y = 0.14;
  teaGroup.add(catZabuton);

  const westZabuton = buildZabuton(0x5d7a52, 0xe6cf8a, zabutonBodyMat, smallPropMat70);
  westZabuton.position.set(tx - 0.80, floorY, tz + 0.05);
  westZabuton.rotation.y = -0.12;
  teaGroup.add(westZabuton);

  const northZabuton = buildZabuton(0xa84836, 0xf0d284, zabutonBodyMat, smallPropMat70);
  northZabuton.position.set(tx - 0.22, floorY, tz - 0.66);
  northZabuton.rotation.y = 0.08;
  teaGroup.add(northZabuton);

  // 茶桌桌面物品（基准 y = tableTopY）
  const teaProps = new THREE.Group();
  teaProps.position.set(tx, tableTopY, tz);
  teaGroup.add(teaProps);

  // 陶茶壶（关闭小件阴影）
  const teapot = new THREE.Group();
  teapot.position.set(-0.24, 0, -0.10);
  teapot.rotation.y = 0.45;
  teapot.add(makeMesh(new THREE.SphereGeometry(0.075, 16, 12), ceramicTeaMat, { position: [0, 0.058, 0], scale: [1, 0.78, 1], outline: true, castShadow: false }));
  teapot.add(makeMesh(new THREE.CylinderGeometry(0.045, 0.05, 0.018, 14), ceramicTeaMat, { position: [0, 0.114, 0], castShadow: false }));
  teapot.add(makeMesh(new THREE.SphereGeometry(0.014, 8, 6), ceramicTeaMat, { position: [0, 0.132, 0], castShadow: false }));
  const spoutGeo = createTaperedTube([[0.055, 0.06, 0], [0.105, 0.085, 0], [0.125, 0.108, 0]], 0.016, 0.008, 8, 6);
  teapot.add(makeMesh(spoutGeo, ceramicTeaMat, { castShadow: false }));
  teapot.add(makeMesh(new THREE.TorusGeometry(0.078, 0.007, 6, 18, Math.PI), mats.bambooDry, { position: [0, 0.115, 0], rotation: [0, Math.PI / 2, 0], castShadow: false }));
  teaProps.add(teapot);

  // 2 只茶杯（杯口挂 createSteamMaterial() 冒热气，关闭小件阴影）
  const steamMaterials = [];
  const cupCoords = [
    [-0.04, 0.08],
    [-0.22, 0.16],
  ];
  const teaLiquidMat = createToonMaterial({ color: 0x7ca648, interiorFactor: 0.65 });
  for (let i = 0; i < cupCoords.length; i++) {
    const [cx, cz] = cupCoords[i];
    const cup = new THREE.Group();
    cup.position.set(cx, 0, cz);
    cup.add(makeMesh(new THREE.CylinderGeometry(0.036, 0.028, 0.062, 14), celadonMat, { position: [0, 0.031, 0], outline: true, castShadow: false }));
    cup.add(makeMesh(new THREE.CircleGeometry(0.031, 12), teaLiquidMat, { position: [0, 0.056, 0], rotation: [-Math.PI / 2, 0, 0], castShadow: false }));

    const sMat = createSteamMaterial(0xfcf9f2, 0.52);
    steamMaterials.push(sMat);
    const steamPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.28, 2, 10), sMat);
    steamPlane.position.set(0, 0.20, 0);
    steamPlane.rotation.y = i * 0.9;
    staticExclude.add(steamPlane);
    cup.add(steamPlane);
    teaProps.add(cup);
  }

  // 漆碟与和果子（关闭小件阴影）
  const wagashiPlate = new THREE.Group();
  wagashiPlate.position.set(0.06, 0, -0.14);
  wagashiPlate.add(makeMesh(new THREE.BoxGeometry(0.16, 0.012, 0.12), lacquerRedMat, { position: [0, 0.006, 0], castShadow: false }));
  wagashiPlate.add(
    makeMesh(tintGeometry(new THREE.SphereGeometry(0.022, 10, 8), 0xe86438), smallPropMat70, {
      position: [-0.036, 0.024, 0.008],
      scale: [1.1, 0.68, 1.0],
      castShadow: false,
    })
  );
  wagashiPlate.add(
    makeMesh(tintGeometry(new THREE.SphereGeometry(0.021, 10, 8), 0xf4e4d0), smallPropMat70, {
      position: [0.025, 0.024, -0.012],
      scale: [1.0, 0.72, 1.0],
      castShadow: false,
    })
  );
  wagashiPlate.add(
    makeMesh(tintGeometry(new THREE.SphereGeometry(0.019, 10, 8), 0x9ab858), smallPropMat70, {
      position: [0.035, 0.022, 0.028],
      scale: [1.0, 0.7, 1.0],
      castShadow: false,
    })
  );
  teaProps.add(wagashiPlate);

  // 竹篮橘子（关闭小件阴影）
  const mikanBasket = new THREE.Group();
  mikanBasket.position.set(0.32, 0, -0.12);
  mikanBasket.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.082, 0.055, 12), mats.bambooDry, { position: [0, 0.027, 0], castShadow: false }));
  const mikanMat = createToonMaterial({ color: 0xf28222, interiorFactor: 0.68, rimStrength: 0.35 });
  const mikanOffsets = [
    [-0.04, 0.056, -0.02],
    [0.035, 0.056, -0.025],
    [-0.01, 0.056, 0.038],
    [0.042, 0.056, 0.03],
    [0.005, 0.095, 0.005],
  ];
  for (const [mx, my, mz] of mikanOffsets) {
    mikanBasket.add(makeMesh(new THREE.SphereGeometry(0.034, 10, 8), mikanMat, { position: [mx, my, mz], scale: [1, 0.84, 1], castShadow: false }));
  }
  teaProps.add(mikanBasket);

  // 一小块切好的三角形蓝果冻水果塔（关闭小件阴影）
  const miniTart = new THREE.Group();
  miniTart.position.set(0.22, 0, 0.14);
  miniTart.rotation.y = -0.35;
  miniTart.add(makeMesh(new THREE.CylinderGeometry(0.095, 0.072, 0.012, 18), mats.whiteCeramic, { position: [0, 0.006, 0], castShadow: false }));
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  wedgeShape.lineTo(0.115, -0.044);
  wedgeShape.lineTo(0.115, 0.044);
  wedgeShape.closePath();
  const crustBaseGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.014, bevelEnabled: false });
  crustBaseGeo.rotateX(-Math.PI / 2);
  miniTart.add(makeMesh(crustBaseGeo, mats.tartCrust, { position: [-0.052, 0.012, 0], castShadow: false }));
  miniTart.add(makeMesh(new THREE.BoxGeometry(0.016, 0.046, 0.092), mats.tartToasted, { position: [0.06, 0.035, 0], castShadow: false }));
  const jellyGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.028, bevelEnabled: false });
  jellyGeo.rotateX(-Math.PI / 2);
  const miniJellyMat = new THREE.MeshPhysicalMaterial({
    color: 0x3eb8f2,
    emissive: 0x10466c,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.82,
    roughness: 0.12,
  });
  miniTart.add(makeMesh(jellyGeo, miniJellyMat, { position: [-0.048, 0.026, 0], scale: [0.92, 1, 0.90], castShadow: false }));
  miniTart.add(
    makeMesh(tintGeometry(new THREE.CylinderGeometry(0.022, 0.022, 0.005, 12), PALETTE.limeGreen), smallPropMat60, {
      position: [0.018, 0.056, -0.012],
      rotation: [0.1, 0, -0.12],
      castShadow: false,
    })
  );
  miniTart.add(
    makeMesh(tintGeometry(new THREE.OctahedronGeometry(0.013, 0), PALETTE.starfruit), smallPropMat60, {
      position: [-0.006, 0.058, 0.012],
      scale: [1.1, 0.4, 1.1],
      castShadow: false,
    })
  );
  miniTart.add(makeMesh(tintGeometry(new THREE.SphereGeometry(0.0085, 8, 6), PALETTE.blueberry), smallPropMat60, { position: [0.036, 0.059, 0.018], castShadow: false }));
  miniTart.add(makeMesh(tintGeometry(new THREE.SphereGeometry(0.0075, 8, 6), PALETTE.blueberry), smallPropMat60, { position: [0.022, 0.058, 0.024], castShadow: false }));
  miniTart.add(makeMesh(new THREE.BoxGeometry(0.095, 0.004, 0.008), mats.silver, { position: [-0.02, 0.002, 0.098], rotation: [0, 0.15, 0], castShadow: false }));
  teaProps.add(miniTart);

  // 摊开的书与圆框细丝眼镜（关闭小件阴影）
  const openBook = new THREE.Group();
  openBook.position.set(-0.36, 0, 0.18);
  openBook.rotation.y = 0.32;
  openBook.add(makeMesh(tintGeometry(new THREE.BoxGeometry(0.24, 0.008, 0.17), 0x3b4f6e), smallPropMat72, { position: [0, 0.004, 0], castShadow: false }));
  openBook.add(makeMesh(new THREE.BoxGeometry(0.112, 0.012, 0.156), paperMat, { position: [-0.058, 0.014, 0], rotation: [0, 0, 0.07], castShadow: false }));
  openBook.add(makeMesh(new THREE.BoxGeometry(0.112, 0.012, 0.156), paperMat, { position: [0.058, 0.014, 0], rotation: [0, 0, -0.07], castShadow: false }));
  // 圆框细丝眼镜
  const glasses = new THREE.Group();
  glasses.position.set(0.02, 0.025, 0.01);
  glasses.rotation.set(Math.PI / 2, 0, -0.35);
  glasses.add(makeMesh(new THREE.TorusGeometry(0.022, 0.0028, 6, 16), brassMat, { position: [-0.028, 0, 0], castShadow: false }));
  glasses.add(makeMesh(new THREE.TorusGeometry(0.022, 0.0028, 6, 16), brassMat, { position: [0.028, 0, 0], castShadow: false }));
  glasses.add(makeMesh(new THREE.BoxGeometry(0.014, 0.003, 0.003), brassMat, { castShadow: false }));
  glasses.add(makeMesh(new THREE.BoxGeometry(0.003, 0.075, 0.003), brassMat, { position: [-0.05, -0.038, 0.004], rotation: [0, 0, 0.12], castShadow: false }));
  glasses.add(makeMesh(new THREE.BoxGeometry(0.003, 0.075, 0.003), brassMat, { position: [0.05, -0.038, 0.004], rotation: [0, 0, -0.12], castShadow: false }));
  openBook.add(glasses);
  teaProps.add(openBook);

  // 圆火钵（内嵌微亮红炭 + 铁三脚 + 黑色铸铁壶冒白气）
  const hibachiGroup = new THREE.Group();
  hibachiGroup.position.set(STUDIO.interior.hibachi.x, floorY, STUDIO.interior.hibachi.z);
  teaGroup.add(hibachiGroup);

  const hibachiMat = createToonMaterial({ color: 0x3b4c5e, interiorFactor: 0.72, rimStrength: 0.35 });
  hibachiGroup.add(makeMesh(new THREE.CylinderGeometry(0.24, 0.20, 0.32, 18), hibachiMat, { position: [0, 0.16, 0], outline: true, outlineScale: 1.025 }));
  hibachiGroup.add(makeMesh(new THREE.TorusGeometry(0.235, 0.02, 8, 20), darkWoodIn, { position: [0, 0.32, 0], rotation: [Math.PI / 2, 0, 0] }));
  // 灰床
  hibachiGroup.add(makeMesh(tintGeometry(new THREE.CircleGeometry(0.21, 16), 0x9b968f), smallPropMat75, { position: [0, 0.27, 0], rotation: [-Math.PI / 2, 0, 0], castShadow: false }));
  // 微亮红炭
  const emberMat = createToonMaterial({
    color: 0x381e1a,
    emissive: 0xff4614,
    emissiveIntensity: 0.95,
    interiorFactor: 0.5,
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    hibachiGroup.add(
      makeMesh(new THREE.DodecahedronGeometry(0.032, 0), emberMat, {
        position: [Math.cos(a) * 0.048, 0.282, Math.sin(a) * 0.048],
        scale: [1.3, 0.7, 0.9],
        rotation: [i, a, 0],
        castShadow: false,
      })
    );
  }
  // 铁三脚（五徳，关闭小件阴影）
  hibachiGroup.add(makeMesh(new THREE.TorusGeometry(0.11, 0.008, 6, 16), castIronMat, { position: [0, 0.285, 0], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    hibachiGroup.add(makeMesh(new THREE.CylinderGeometry(0.007, 0.009, 0.095, 6), castIronMat, { position: [Math.cos(a) * 0.105, 0.33, Math.sin(a) * 0.105], castShadow: false }));
  }
  // 黑色铸铁壶（南部铁器风格）
  const kettle = new THREE.Group();
  kettle.position.set(0, 0.35, 0);
  kettle.rotation.y = -0.65;
  kettle.add(makeMesh(new THREE.SphereGeometry(0.125, 16, 12), castIronMat, { position: [0, 0.075, 0], scale: [1, 0.74, 1], outline: true }));
  kettle.add(makeMesh(new THREE.CylinderGeometry(0.056, 0.062, 0.018, 14), castIronMat, { position: [0, 0.165, 0] }));
  kettle.add(makeMesh(new THREE.SphereGeometry(0.015, 8, 6), brassMat, { position: [0, 0.184, 0] }));
  const kettleSpout = createTaperedTube([[0.09, 0.075, 0], [0.15, 0.115, 0], [0.175, 0.155, 0]], 0.022, 0.011, 8, 6);
  kettle.add(makeMesh(kettleSpout, castIronMat));
  kettle.add(makeMesh(new THREE.TorusGeometry(0.12, 0.009, 6, 18, Math.PI), castIronMat, { position: [0, 0.155, 0], rotation: [0, Math.PI / 2, 0] }));
  // 壶嘴白气
  const kettleSteamMat = createSteamMaterial(0xffffff, 0.64);
  steamMaterials.push(kettleSteamMat);
  const kettleSteam = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.46, 2, 12), kettleSteamMat);
  kettleSteam.position.set(0.18, 0.38, 0);
  staticExclude.add(kettleSteam);
  kettle.add(kettleSteam);
  hibachiGroup.add(kettle);

  // ============================================================================
  // 4. 观星与读书的角落（studyDesk: (-11.45, 1.26, -5.15), bookshelf: (-11.45, 1.26, -6.45)）
  // ============================================================================
  const studyGroup = new THREE.Group();
  studyGroup.name = 'study-and-stargazing';
  group.add(studyGroup);

  const dx = STUDIO.interior.studyDesk.x;
  const dz = STUDIO.interior.studyDesk.z;
  const deskH = 0.38;
  const deskTopY = floorY + deskH;

  // 矮书桌 + 前方坐垫
  const deskGroup = new THREE.Group();
  deskGroup.position.set(dx, floorY, dz);
  studyGroup.add(deskGroup);
  deskGroup.add(makeMesh(new THREE.BoxGeometry(1.28, 0.044, 0.68), darkWoodIn, { position: [0, deskH - 0.022, 0], outline: true, outlineScale: 1.016 }));
  // 左右抽屉箱体与桌腿
  deskGroup.add(makeMesh(new THREE.BoxGeometry(0.32, 0.12, 0.58), warmWoodIn, { position: [-0.42, deskH - 0.10, 0] }));
  deskGroup.add(makeMesh(new THREE.BoxGeometry(0.32, 0.12, 0.58), warmWoodIn, { position: [0.42, deskH - 0.10, 0] }));
  deskGroup.add(makeMesh(new THREE.SphereGeometry(0.014, 8, 6), brassMat, { position: [-0.42, deskH - 0.10, 0.30], castShadow: false }));
  deskGroup.add(makeMesh(new THREE.SphereGeometry(0.014, 8, 6), brassMat, { position: [0.42, deskH - 0.10, 0.30], castShadow: false }));
  for (const [lx, lz] of [[-0.56, -0.28], [0.56, -0.28], [-0.56, 0.28], [0.56, 0.28]]) {
    deskGroup.add(makeMesh(new THREE.BoxGeometry(0.055, deskH - 0.04, 0.055), darkWoodIn, { position: [lx, (deskH - 0.04) * 0.5, lz] }));
  }

  const studyZabuton = buildZabuton(0x4b425c, 0xd8b468, zabutonBodyMat, smallPropMat70);
  studyZabuton.position.set(dx, floorY, dz + 0.68);
  studyGroup.add(studyZabuton);

  // 书桌桌面物品
  const deskProps = new THREE.Group();
  deskProps.position.set(dx, deskTopY, dz);
  studyGroup.add(deskProps);

  // 摊开的观测笔记（obsNotebook + 2 片阵风可翻动书页！）
  const notebookGroup = new THREE.Group();
  notebookGroup.position.set(-0.08, 0, 0.05);
  notebookGroup.rotation.y = 0.08;
  deskProps.add(notebookGroup);
  const nbPageMat = createToonMaterial({ map: getTexture('obsNotebook'), interiorFactor: 0.7, side: THREE.DoubleSide });
  notebookGroup.add(makeMesh(tintGeometry(new THREE.BoxGeometry(0.42, 0.012, 0.28), 0x3b2c26), smallPropMat72, { position: [0, 0.006, 0], castShadow: false }));
  notebookGroup.add(makeMesh(new THREE.BoxGeometry(0.39, 0.016, 0.255), paperMat, { position: [0, 0.016, 0], castShadow: false }));
  notebookGroup.add(makeMesh(new THREE.PlaneGeometry(0.386, 0.252), nbPageMat, { position: [0, 0.025, 0], rotation: [-Math.PI / 2, 0, 0], castShadow: false }));

  // 2 片沿书脊铰接的可翻动书页
  const flipPages = [];
  for (let i = 0; i < 2; i++) {
    const hinge = new THREE.Group();
    hinge.position.set(0, 0.026 + i * 0.002, 0);
    const leafGeo = new THREE.PlaneGeometry(0.188, 0.248);
    leafGeo.rotateX(-Math.PI / 2);
    leafGeo.translate(0.094, 0, 0); // 铰链位于左缘（书脊）
    const leaf = makeMesh(leafGeo, paperMat, { castShadow: false });
    hinge.add(leaf);
    staticExclude.add(hinge);
    notebookGroup.add(hinge);
    flipPages.push(hinge);
  }

  // 墨水瓶与钢笔（关闭小件阴影）
  const inkBottle = new THREE.Group();
  inkBottle.position.set(0.24, 0, -0.08);
  inkBottle.add(makeMesh(tintGeometry(new THREE.CylinderGeometry(0.032, 0.038, 0.055, 8), 0x1e2b4d), smallPropMat70, { position: [0, 0.028, 0], castShadow: false }));
  inkBottle.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 8), brassMat, { position: [0, 0.064, 0], castShadow: false }));
  deskProps.add(inkBottle);

  const penGroup = new THREE.Group();
  penGroup.position.set(0.21, 0.006, 0.08);
  penGroup.rotation.y = -0.52;
  penGroup.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.004, 0.16, 8), castIronMat, { rotation: [0, 0, Math.PI / 2], castShadow: false }));
  penGroup.add(makeMesh(new THREE.ConeGeometry(0.005, 0.022, 6), brassMat, { position: [0.09, 0, 0], rotation: [0, 0, -Math.PI / 2], castShadow: false }));
  deskProps.add(penGroup);

  // 黄铜圆规（关闭小件阴影）
  const compass = new THREE.Group();
  compass.position.set(-0.42, 0.006, 0.10);
  compass.rotation.y = 0.65;
  compass.add(makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 8), brassMat, { position: [0, 0.004, -0.06], castShadow: false }));
  compass.add(makeMesh(new THREE.CylinderGeometry(0.0035, 0.0018, 0.15, 6), brassMat, { position: [-0.022, 0.004, 0.01], rotation: [Math.PI / 2, 0, 0.24], castShadow: false }));
  compass.add(makeMesh(new THREE.CylinderGeometry(0.0035, 0.0018, 0.15, 6), brassMat, { position: [0.022, 0.004, 0.01], rotation: [Math.PI / 2, 0, -0.24], castShadow: false }));
  deskProps.add(compass);

  // 放大镜（关闭小件阴影）
  const magnifier = new THREE.Group();
  magnifier.position.set(-0.38, 0.01, -0.14);
  magnifier.rotation.y = -0.45;
  magnifier.add(makeMesh(new THREE.TorusGeometry(0.045, 0.006, 8, 20), brassMat, { rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  magnifier.add(makeMesh(new THREE.CircleGeometry(0.042, 16), glassMat, { rotation: [-Math.PI / 2, 0, 0], castShadow: false }));
  magnifier.add(makeMesh(new THREE.CylinderGeometry(0.007, 0.009, 0.095, 8), darkWoodIn, { position: [0, 0, 0.092], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  deskProps.add(magnifier);

  // 暖光复古台灯
  const warmLampMaterials = [];
  const deskLampShadeMat = createToonMaterial({
    color: 0xf9e5b4,
    emissive: 0xffbf58,
    emissiveIntensity: 0.65,
    side: THREE.DoubleSide,
    interiorFactor: 0.4,
  });
  warmLampMaterials.push({ mat: deskLampShadeMat, base: 0.65, boost: 0.65 });

  const deskLamp = new THREE.Group();
  deskLamp.position.set(0.45, 0, -0.16);
  deskLamp.rotation.y = -0.55;
  deskLamp.add(makeMesh(new THREE.CylinderGeometry(0.068, 0.082, 0.025, 14), brassMat, { position: [0, 0.012, 0], castShadow: false }));
  const lampNeck = createTaperedTube([[0, 0.02, 0], [0, 0.24, -0.02], [-0.04, 0.34, 0.04], [-0.09, 0.30, 0.08]], 0.01, 0.008, 12, 8);
  deskLamp.add(makeMesh(lampNeck, brassMat, { castShadow: false }));
  deskLamp.add(makeMesh(new THREE.ConeGeometry(0.10, 0.095, 16, 1, true), deskLampShadeMat, { position: [-0.10, 0.27, 0.09], rotation: [0.22, 0, 0.18], outline: true, castShadow: false }));
  deskProps.add(deskLamp);

  // 后墙挂画：星图（celestialMap）、月相图（moonPhases）、星座挂画（后墙内表面 z=-6.7265，画框背面紧贴墙面无 Z-fighting）
  const backWallZ = STUDIO.room.minZ + 0.092; // -6.708
  function buildWallFrame(tex, w, h, x, y) {
    const fg = new THREE.Group();
    fg.position.set(x, y, backWallZ);
    fg.add(makeMesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.024), darkWoodIn, { castShadow: false }));
    fg.add(
      makeMesh(
        new THREE.PlaneGeometry(w, h),
        createToonMaterial({ map: tex, interiorFactor: 0.68, rimStrength: 0.15 }),
        { position: [0, 0, 0.014], castShadow: false }
      )
    );
    studyGroup.add(fg);
  }
  buildWallFrame(getTexture('celestialMap'), 0.92, 0.68, -10.10, floorY + 1.48);
  buildWallFrame(getTexture('moonPhases'), 0.86, 0.32, -10.10, floorY + 0.84);
  buildWallFrame(createConstellationPosterTexture(), 0.44, 0.60, -9.24, floorY + 1.28);

  // 4 层书架（bookshelf: (-11.45, 1.26, -6.45)）+ InstancedMesh 45 本彩脊书籍 + 卷轴 + 顶部倾斜复古地球仪
  const bsX = STUDIO.interior.bookshelf.x;
  const bsZ = STUDIO.interior.bookshelf.z;
  const bsW = 1.38;
  const bsD = 0.38;
  const bsH = 1.46;
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(bsX, floorY, bsZ);
  studyGroup.add(shelfGroup);

  // 书架木框（侧板、背板、底板、顶板与 3 层隔板，构成 4 层书格）
  shelfGroup.add(makeMesh(new THREE.BoxGeometry(0.045, bsH, bsD), darkWoodIn, { position: [-bsW / 2 + 0.022, bsH / 2, 0] }));
  shelfGroup.add(makeMesh(new THREE.BoxGeometry(0.045, bsH, bsD), darkWoodIn, { position: [bsW / 2 - 0.022, bsH / 2, 0] }));
  shelfGroup.add(makeMesh(new THREE.BoxGeometry(bsW, bsH, 0.025), darkWoodIn, { position: [0, bsH / 2, -bsD / 2 + 0.012] }));
  const shelfYs = [0.06, 0.40, 0.74, 1.08, bsH - 0.02];
  for (const sy of shelfYs) {
    shelfGroup.add(makeMesh(new THREE.BoxGeometry(bsW, 0.032, bsD), warmWoodIn, { position: [0, sy, 0] }));
  }

  // InstancedMesh 45 本彩脊书籍
  const BOOK_COUNT = 45;
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const bookMat = createToonMaterial({ color: 0xffffff, interiorFactor: 0.75, rimStrength: 0.16 });
  const booksInst = new THREE.InstancedMesh(bookGeo, bookMat, BOOK_COUNT);
  booksInst.castShadow = false;
  booksInst.receiveShadow = true;

  const bookPalette = [
    0x8c2e28, 0x2c4870, 0xd8a642, 0x486e4c, 0x6b3e5c,
    0xc46032, 0x3b667a, 0xe2d2b0, 0x5c3c2e, 0x7c8a48,
  ];
  const bookRand = createPRNG(4501);
  const dummy = new THREE.Object3D();
  let bookIdx = 0;
  const booksPerShelf = [12, 12, 11, 10]; // 合计 45 本
  for (let s = 0; s < 4; s++) {
    const baseY = shelfYs[s] + 0.016;
    let cursorX = -bsW / 2 + 0.075;
    const count = booksPerShelf[s];
    for (let b = 0; b < count && bookIdx < BOOK_COUNT; b++) {
      const bw = 0.032 + bookRand() * 0.028;
      const bh = 0.20 + bookRand() * 0.085;
      const bd = 0.21 + bookRand() * 0.05;
      const lean = b === count - 1 && s === 3 ? -0.22 : (bookRand() - 0.5) * 0.04;
      dummy.position.set(cursorX + bw * 0.5 + (lean < -0.1 ? 0.03 : 0), baseY + bh * 0.5, 0.02 + (bookRand() - 0.5) * 0.02);
      dummy.rotation.set(0, 0, lean);
      dummy.scale.set(bw, bh, bd);
      dummy.updateMatrix();
      booksInst.setMatrixAt(bookIdx, dummy.matrix);
      tmpColor.setHex(bookPalette[Math.floor(bookRand() * bookPalette.length)]);
      booksInst.setColorAt(bookIdx, tmpColor);
      cursorX += bw + 0.008 + (b === 5 && s === 2 ? 0.06 : 0);
      bookIdx++;
    }
  }
  booksInst.instanceMatrix.needsUpdate = true;
  if (booksInst.instanceColor) booksInst.instanceColor.needsUpdate = true;
  shelfGroup.add(booksInst);

  // 卷轴堆叠（放在第 4 层右端空隙）
  const scrollCoords = [
    [0.36, shelfYs[3] + 0.042, 0.02],
    [0.43, shelfYs[3] + 0.042, 0.02],
    [0.50, shelfYs[3] + 0.042, 0.02],
    [0.395, shelfYs[3] + 0.095, 0.02],
    [0.465, shelfYs[3] + 0.095, 0.02],
  ];
  for (const [sx, sy, sz] of scrollCoords) {
    shelfGroup.add(makeMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.28, 10), paperMat, { position: [sx, sy, sz], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
    shelfGroup.add(makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 10), lacquerRedMat, { position: [sx, sy, sz], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  }

  // 书架顶部倾斜复古地球仪（关闭小件阴影）
  const globeGroup = new THREE.Group();
  globeGroup.position.set(-0.34, bsH, 0.02);
  globeGroup.rotation.y = 0.4;
  shelfGroup.add(globeGroup);
  globeGroup.add(makeMesh(new THREE.CylinderGeometry(0.055, 0.092, 0.045, 14), darkWoodIn, { position: [0, 0.022, 0], castShadow: false }));
  globeGroup.add(makeMesh(new THREE.CylinderGeometry(0.015, 0.022, 0.08, 10), brassMat, { position: [0, 0.075, 0], castShadow: false }));
  globeGroup.add(
    makeMesh(new THREE.TorusGeometry(0.185, 0.009, 8, 28, Math.PI), brassMat, {
      position: [0, 0.28, 0],
      rotation: [0, 0, -Math.PI / 2 - 0.41],
      castShadow: false,
    })
  );
  const globeBall = makeMesh(
    new THREE.SphereGeometry(0.16, 20, 14),
    createToonMaterial({ map: createVintageGlobeTexture(), interiorFactor: 0.65, rimStrength: 0.25 }),
    { position: [0, 0.28, 0], rotation: [0, 0, 0.41], outline: true, outlineScale: 1.03, castShadow: false }
  );
  globeGroup.add(globeBall);

  // 书桌上方后坡屋面垂吊旋转行星模型（5 颗行星 + 土星环，挂杆直达后坡屋面内表面 y≈5.52）
  const mobileZ = dz + 0.18; // -4.97（后坡 z < -4.45）
  const mobileRoofY = 5.80 - 0.50 * (-4.45 - mobileZ) - 0.02; // ~5.52
  const mobileArmTargetY = beamY - 0.56; // 3.20，保持原有视觉高度
  const mobileDrop = mobileRoofY - mobileArmTargetY;
  const mobileRoot = new THREE.Group();
  mobileRoot.position.set(dx + 0.15, mobileRoofY, mobileZ);
  studyGroup.add(mobileRoot);
  mobileRoot.add(makeMesh(new THREE.CylinderGeometry(0.04, 0.032, 0.04, 10), darkWoodIn, { position: [0, -0.01, 0], castShadow: false }));
  mobileRoot.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.005, mobileDrop, 6), brassMat, { position: [0, -mobileDrop * 0.5, 0], castShadow: false }));

  const mobileArmMain = new THREE.Group();
  mobileArmMain.position.set(0, -mobileDrop, 0);
  mobileRoot.add(mobileArmMain);
  mobileArmMain.add(makeMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.92, 8), brassMat, { rotation: [0, 0, Math.PI / 2], castShadow: false }));

  // 中心恒星
  mobileArmMain.add(
    makeMesh(
      new THREE.SphereGeometry(0.062, 14, 12),
      createToonMaterial({ color: 0xffe07a, emissive: 0xd89220, emissiveIntensity: 0.65 }),
      { position: [0, -0.14, 0], castShadow: false }
    )
  );
  mobileArmMain.add(makeMesh(new THREE.CylinderGeometry(0.003, 0.003, 0.14, 6), brassMat, { position: [0, -0.07, 0], castShadow: false }));

  // 左侧悬挂行星 1 & 2
  const mobileSubLeft = new THREE.Group();
  mobileSubLeft.position.set(-0.42, -0.16, 0);
  mobileArmMain.add(makeMesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16, 6), brassMat, { position: [-0.42, -0.08, 0], castShadow: false }));
  mobileSubLeft.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.42, 6), brassMat, { rotation: [0, 0, Math.PI / 2], castShadow: false }));
  // 蓝色行星
  mobileSubLeft.add(makeMesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.14, 6), brassMat, { position: [-0.20, -0.07, 0], castShadow: false }));
  mobileSubLeft.add(makeMesh(new THREE.SphereGeometry(0.044, 12, 10), createToonMaterial({ color: 0x4a98dc, interiorFactor: 0.6 }), { position: [-0.20, -0.15, 0], castShadow: false }));
  // 红褐色火星
  mobileSubLeft.add(makeMesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.19, 6), brassMat, { position: [0.20, -0.095, 0], castShadow: false }));
  mobileSubLeft.add(makeMesh(new THREE.SphereGeometry(0.032, 12, 10), createToonMaterial({ color: 0xd85c3c, interiorFactor: 0.6 }), { position: [0.20, -0.20, 0], castShadow: false }));
  mobileArmMain.add(mobileSubLeft);

  // 右侧悬挂行星 3 & 4（含土星环）
  const mobileSubRight = new THREE.Group();
  mobileSubRight.position.set(0.42, -0.12, 0);
  mobileArmMain.add(makeMesh(new THREE.CylinderGeometry(0.003, 0.003, 0.12, 6), brassMat, { position: [0.42, -0.06, 0], castShadow: false }));
  mobileSubRight.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.46, 6), brassMat, { rotation: [0, 0, Math.PI / 2], castShadow: false }));
  // 赭黄木星
  mobileSubRight.add(makeMesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.16, 6), brassMat, { position: [-0.21, -0.08, 0], castShadow: false }));
  mobileSubRight.add(makeMesh(new THREE.SphereGeometry(0.056, 12, 10), createToonMaterial({ color: 0xd8a264, interiorFactor: 0.6 }), { position: [-0.21, -0.17, 0], castShadow: false }));
  // 带光环土星
  mobileSubRight.add(makeMesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.22, 6), brassMat, { position: [0.21, -0.11, 0], castShadow: false }));
  const mobileSaturn = new THREE.Group();
  mobileSaturn.position.set(0.21, -0.23, 0);
  mobileSaturn.add(makeMesh(new THREE.SphereGeometry(0.048, 12, 10), createToonMaterial({ color: 0xecd08b, interiorFactor: 0.6 }), { castShadow: false }));
  mobileSaturn.add(
    makeMesh(
      new THREE.RingGeometry(0.066, 0.106, 22),
      createToonMaterial({ color: 0xdcb46c, side: THREE.DoubleSide, interiorFactor: 0.6 }),
      { rotation: [Math.PI * 0.42, 0.22, 0], castShadow: false }
    )
  );
  mobileSubRight.add(mobileSaturn);
  mobileArmMain.add(mobileSubRight);
  batchStaticSubtree(mobileSubLeft, { batchPrefix: 'MobileLeftBatch' });
  batchStaticSubtree(mobileSubRight, { batchPrefix: 'MobileRightBatch' });
  batchStaticSubtree(mobileArmMain, {
    exclude: [mobileSubLeft, mobileSubRight],
    batchPrefix: 'MobileMainBatch',
  });
  staticExclude.add(mobileArmMain);

  // 后墙高处老挂钟（clockDial 表盘 + 左右摆动黄铜钟摆，与下方星座挂画留足 15cm 净距）
  const wallClock = new THREE.Group();
  wallClock.position.set(-9.15, floorY + 2.18, backWallZ + 0.02);
  studyGroup.add(wallClock);
  // 钟壳
  wallClock.add(makeMesh(new THREE.CylinderGeometry(0.20, 0.20, 0.09, 8), darkWoodIn, { rotation: [Math.PI / 2, Math.PI / 8, 0], outline: true }));
  wallClock.add(makeMesh(new THREE.BoxGeometry(0.26, 0.36, 0.08), darkWoodIn, { position: [0, -0.24, -0.005] }));
  wallClock.add(makeMesh(new THREE.BoxGeometry(0.18, 0.28, 0.02), createToonMaterial({ color: 0x241914, interiorFactor: 0.8 }), { position: [0, -0.24, 0.026] }));
  // 表盘与黄铜表圈
  wallClock.add(makeMesh(new THREE.CircleGeometry(0.155, 24), createToonMaterial({ map: getTexture('clockDial'), interiorFactor: 0.65 }), { position: [0, 0, 0.048], castShadow: false }));
  wallClock.add(makeMesh(new THREE.TorusGeometry(0.16, 0.012, 8, 24), brassMat, { position: [0, 0, 0.048] }));
  // 钟摆
  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.set(0, -0.10, 0.042);
  wallClock.add(pendulumPivot);
  pendulumPivot.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 6), brassMat, { position: [0, -0.11, 0], castShadow: false }));
  pendulumPivot.add(makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 16), brassMat, { position: [0, -0.22, 0], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  batchStaticSubtree(pendulumPivot, { batchPrefix: 'PendulumBatch' });
  staticExclude.add(pendulumPivot);

  // ============================================================================
  // 5. 和室陈设：4 叶木质吊扇、2 盏纸灯笼、落地行灯、描金边柜、窗边绿植与红枫瓶
  // ============================================================================
  const furnishGroup = new THREE.Group();
  furnishGroup.name = 'washitsu-furnishings';
  group.add(furnishGroup);

  // 5.1 4 叶木质吊扇（对齐室内横梁 x=-7.85，吊杆顶座紧贴横梁底面 y=3.67，且完全避开天窗光柱）
  const fanMount = new THREE.Group();
  fanMount.position.set(-7.85, 3.54, -3.4);
  furnishGroup.add(fanMount);
  fanMount.add(makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 10), brassMat, { position: [0, 0.08, 0] }));
  fanMount.add(makeMesh(new THREE.CylinderGeometry(0.075, 0.058, 0.045, 12), darkWoodIn, { position: [0, 0.14, 0] }));

  const fanRotor = new THREE.Group();
  fanMount.add(fanRotor);
  fanRotor.add(makeMesh(new THREE.CylinderGeometry(0.11, 0.12, 0.075, 16), brassMat, { outline: true }));
  fanRotor.add(makeMesh(new THREE.SphereGeometry(0.065, 12, 8), darkWoodIn, { position: [0, -0.038, 0], scale: [1, 0.55, 1] }));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const bladePivot = new THREE.Group();
    bladePivot.rotation.y = a;
    bladePivot.add(makeMesh(new THREE.BoxGeometry(0.12, 0.012, 0.045), brassMat, { position: [0.14, 0, 0] }));
    bladePivot.add(
      makeMesh(new THREE.BoxGeometry(0.58, 0.014, 0.135), warmWoodIn, {
        position: [0.46, 0, 0],
        rotation: [0.11, 0, 0],
      })
    );
    fanRotor.add(bladePivot);
  }
  batchStaticSubtree(fanRotor, {
    outlineBatchName: 'FanRotorOutlineBatch',
    batchPrefix: 'FanRotorBatch',
  });
  staticExclude.add(fanRotor);

  // 5.2 梁下 2 盏暖光纸灯笼（X 对齐真实横梁 -10.35 / -7.85，顶端紧贴横梁底面 y=3.67 消除悬空）
  const hangingLanterns = [];
  const lanternCoords = [
    [-10.35, 3.24, -2.55],
    [-7.85, 3.20, -4.85],
  ];
  const lanternAnchorY = beamY - 0.08; // 3.68，嵌入横梁底面 3.67
  for (let i = 0; i < lanternCoords.length; i++) {
    const [lx, ly, lz] = lanternCoords[i];
    const lPivot = new THREE.Group();
    lPivot.position.set(lx, lanternAnchorY, lz);
    furnishGroup.add(lPivot);

    const drop = lanternAnchorY - ly;
    lPivot.add(makeMesh(new THREE.BoxGeometry(0.048, 0.026, 0.048), darkWoodIn, { position: [0, 0.005, 0], castShadow: false }));
    lPivot.add(makeMesh(new THREE.CylinderGeometry(0.005, 0.005, drop, 6), darkWoodIn, { position: [0, -drop * 0.5, 0], castShadow: false }));

    const lBody = new THREE.Group();
    lBody.position.set(0, -drop, 0);
    lPivot.add(lBody);

    const lPaperMat = createToonMaterial({
      color: 0xfdf2d4,
      emissive: 0xffc462,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.94,
      interiorFactor: 0.35,
    });
    warmLampMaterials.push({ mat: lPaperMat, base: 0.45, boost: 0.85 });

    lBody.add(makeMesh(new THREE.SphereGeometry(0.19, 16, 12), lPaperMat, { scale: [1, 1.25, 1], outline: true, outlineScale: 1.03, castShadow: false }));
    // 竹骨横圈
    for (const ry of [-0.14, -0.05, 0.05, 0.14]) {
      const rr = Math.sqrt(Math.max(0.01, 1 - (ry / 0.24) * (ry / 0.24))) * 0.192;
      lBody.add(makeMesh(new THREE.TorusGeometry(rr, 0.004, 5, 18), darkWoodIn, { position: [0, ry, 0], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
    }
    lBody.add(makeMesh(new THREE.CylinderGeometry(0.075, 0.082, 0.024, 12), darkWoodIn, { position: [0, 0.23, 0], castShadow: false }));
    lBody.add(makeMesh(new THREE.CylinderGeometry(0.082, 0.075, 0.024, 12), darkWoodIn, { position: [0, -0.23, 0], castShadow: false }));
    // 红色垂穗
    lBody.add(makeMesh(new THREE.ConeGeometry(0.016, 0.11, 8), lacquerRedMat, { position: [0, -0.30, 0], castShadow: false }));

    batchStaticSubtree(lPivot, {
      outlineBatchName: `LanternOutlineBatch_${i}`,
      batchPrefix: `LanternBatch_${i}`,
    });
    staticExclude.add(lPivot);
    hangingLanterns.push({ pivot: lPivot, phase: i * 1.9, x: lx, z: lz });
  }

  // 5.3 右前墙角落地行灯（云影罩画室时自发光增强）
  const andonGroup = new THREE.Group();
  andonGroup.position.set(-5.76, floorY, -1.24);
  andonGroup.rotation.y = -0.35;
  furnishGroup.add(andonGroup);
  const andonPaperMat = createToonMaterial({
    color: 0xfdf0cf,
    emissive: 0xffbe5c,
    emissiveIntensity: 0.48,
    transparent: true,
    opacity: 0.92,
    interiorFactor: 0.32,
  });
  warmLampMaterials.push({ mat: andonPaperMat, base: 0.48, boost: 0.95 });

  // 四角木框支柱
  for (const [ax, az] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) {
    andonGroup.add(makeMesh(new THREE.BoxGeometry(0.026, 0.72, 0.026), darkWoodIn, { position: [ax, 0.36, az] }));
  }
  // 底座与顶框
  andonGroup.add(makeMesh(new THREE.BoxGeometry(0.30, 0.03, 0.30), darkWoodIn, { position: [0, 0.08, 0] }));
  andonGroup.add(makeMesh(new THREE.BoxGeometry(0.30, 0.026, 0.30), darkWoodIn, { position: [0, 0.70, 0] }));
  andonGroup.add(makeMesh(new THREE.BoxGeometry(0.28, 0.016, 0.28), darkWoodIn, { position: [0, 0.40, 0] }));
  // 和纸灯罩
  andonGroup.add(makeMesh(new THREE.BoxGeometry(0.23, 0.58, 0.23), andonPaperMat, { position: [0, 0.39, 0], castShadow: false }));

  // 5.4 后右角描金边柜（左移至 x=-6.04，右缘 -5.49 不穿入右墙内表面 -5.47）
  const credX = -6.04;
  const credZ = STUDIO.interior.credenza.z;
  const credH = 0.78;
  const credenza = new THREE.Group();
  credenza.position.set(credX, floorY, credZ);
  furnishGroup.add(credenza);

  credenza.add(makeMesh(new THREE.BoxGeometry(1.06, credH, 0.44), darkWoodIn, { position: [0, credH * 0.5, 0], outline: true, outlineScale: 1.015 }));
  credenza.add(makeMesh(new THREE.BoxGeometry(1.10, 0.032, 0.48), darkWoodIn, { position: [0, credH + 0.01, 0] }));
  const makieMat = createToonMaterial({ map: getTexture('cabinetMakie'), interiorFactor: 0.72, rimStrength: 0.28 });
  credenza.add(makeMesh(new THREE.PlaneGeometry(0.46, 0.62), makieMat, { position: [-0.25, credH * 0.5, 0.223], castShadow: false }));
  credenza.add(makeMesh(new THREE.PlaneGeometry(0.46, 0.62), makieMat, { position: [0.25, credH * 0.5, 0.223], castShadow: false }));
  credenza.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), brassMat, { position: [-0.07, credH * 0.5, 0.228], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  credenza.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), brassMat, { position: [0.07, credH * 0.5, 0.228], rotation: [Math.PI / 2, 0, 0], castShadow: false }));

  // 柜面摆件（小台灯、复古老相机、花瓶、木壳旧收音机，全部 <0.28m 关闭阴影）
  const credTopY = credH + 0.026;
  const smallLamp = new THREE.Group();
  smallLamp.position.set(-0.36, credTopY, -0.02);
  const smallLampMat = createToonMaterial({
    color: 0xfbe9c4,
    emissive: 0xffc666,
    emissiveIntensity: 0.55,
    interiorFactor: 0.38,
  });
  warmLampMaterials.push({ mat: smallLampMat, base: 0.55, boost: 0.75 });
  smallLamp.add(makeMesh(new THREE.CylinderGeometry(0.042, 0.055, 0.12, 12), celadonMat, { position: [0, 0.06, 0], castShadow: false }));
  smallLamp.add(makeMesh(new THREE.CylinderGeometry(0.065, 0.105, 0.13, 14), smallLampMat, { position: [0, 0.17, 0], outline: true, castShadow: false }));
  credenza.add(smallLamp);

  const cameraProp = new THREE.Group();
  cameraProp.position.set(-0.10, credTopY, 0.05);
  cameraProp.rotation.y = -0.28;
  cameraProp.add(makeMesh(new THREE.BoxGeometry(0.13, 0.075, 0.068), castIronMat, { position: [0, 0.038, 0], castShadow: false }));
  cameraProp.add(makeMesh(new THREE.BoxGeometry(0.132, 0.02, 0.07), mats.silver, { position: [0, 0.076, 0], castShadow: false }));
  cameraProp.add(makeMesh(new THREE.CylinderGeometry(0.028, 0.03, 0.042, 14), mats.silver, { position: [0, 0.038, 0.048], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  cameraProp.add(makeMesh(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 14), createToonMaterial({ color: 0x162238, rimStrength: 0.8 }), { position: [0, 0.038, 0.068], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  cameraProp.add(makeMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10), brassMat, { position: [0.042, 0.092, 0], castShadow: false }));
  credenza.add(cameraProp);

  credenza.add(makeMesh(new THREE.SphereGeometry(0.052, 12, 10), celadonMat, { position: [0.10, credTopY + 0.055, -0.05], scale: [1, 1.25, 1], castShadow: false }));
  credenza.add(makeMesh(new THREE.CylinderGeometry(0.022, 0.032, 0.08, 12), celadonMat, { position: [0.10, credTopY + 0.13, -0.05], castShadow: false }));
  credenza.add(
    makeMesh(tintGeometry(new THREE.CylinderGeometry(0.026, 0.042, 0.19, 12), 0x38527a), smallPropMat70, {
      position: [0.20, credTopY + 0.095, -0.08],
      castShadow: false,
    })
  );

  const radio = new THREE.Group();
  radio.position.set(0.36, credTopY, 0.02);
  radio.rotation.y = -0.18;
  radio.add(makeMesh(new THREE.BoxGeometry(0.24, 0.16, 0.13), warmWoodIn, { position: [0, 0.08, 0], outline: true, castShadow: false }));
  radio.add(makeMesh(tintGeometry(new THREE.PlaneGeometry(0.13, 0.105), 0xdccaa4), smallPropMat70, { position: [-0.038, 0.082, 0.066], castShadow: false }));
  const radioDialMat = createToonMaterial({ color: 0xffd98a, emissive: 0xffa638, emissiveIntensity: 0.55 });
  warmLampMaterials.push({ mat: radioDialMat, base: 0.55, boost: 0.55 });
  radio.add(makeMesh(new THREE.PlaneGeometry(0.068, 0.042), radioDialMat, { position: [0.068, 0.105, 0.066], castShadow: false }));
  radio.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 10), castIronMat, { position: [0.052, 0.048, 0.068], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  radio.add(makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 10), castIronMat, { position: [0.088, 0.048, 0.068], rotation: [Math.PI / 2, 0, 0], castShadow: false }));
  credenza.add(radio);

  // 5.5 窗边 2 盆绿植与插着红枫枝的粗陶瓶
  const plantLeafMat1 = createToonMaterial({ color: 0x4b7d42, interiorFactor: 0.65, subsurface: 0.22, side: THREE.DoubleSide });
  const plantLeafMat2 = createToonMaterial({ color: 0x62964c, interiorFactor: 0.65, subsurface: 0.22, side: THREE.DoubleSide });
  const potTerraMat = createToonMaterial({ color: 0x9c5538, interiorFactor: 0.72 });

  function buildPottedPlant(x, z, scale = 1.0, seed = 1) {
    const pg = new THREE.Group();
    pg.position.set(x, floorY, z);
    pg.scale.setScalar(scale);
    pg.add(makeMesh(new THREE.CylinderGeometry(0.14, 0.105, 0.22, 12), seed === 1 ? potTerraMat : celadonMat, { position: [0, 0.11, 0], outline: true }));
    pg.add(makeMesh(tintGeometry(new THREE.CircleGeometry(0.125, 12), 0x4a3426), smallPropMat75, { position: [0, 0.215, 0], rotation: [-Math.PI / 2, 0, 0], castShadow: false }));
    const prand = createPRNG(3100 + seed * 97);
    const frondCount = 11;
    for (let i = 0; i < frondCount; i++) {
      const a = (i / frondCount) * Math.PI * 2 + prand() * 0.3;
      const len = 0.24 + prand() * 0.18;
      const tilt = 0.35 + prand() * 0.45;
      const stem = new THREE.Group();
      stem.position.set(Math.cos(a) * 0.04, 0.21, Math.sin(a) * 0.04);
      stem.rotation.set(Math.sin(a) * tilt, a, -Math.cos(a) * tilt);
      stem.add(
        makeMesh(new THREE.SphereGeometry(0.055, 8, 6), i % 2 === 0 ? plantLeafMat1 : plantLeafMat2, {
          position: [0, len * 0.62, 0],
          scale: [0.68, len * 3.1, 0.18],
          castShadow: false,
        })
      );
      pg.add(stem);
    }
    furnishGroup.add(pg);
  }
  // 放在右侧圆窗下方两侧（圆窗在 (-5.40, 2.75, -5.40)）
  buildPottedPlant(-5.78, -4.82, 1.05, 1);
  buildPottedPlant(-5.76, -5.66, 0.92, 2);

  // 插着红枫枝的粗陶瓶（窗边雅趣）
  const mapleVase = new THREE.Group();
  mapleVase.position.set(-5.82, floorY, -4.34);
  furnishGroup.add(mapleVase);
  const rusticPotMat = createToonMaterial({ color: 0x5c463c, interiorFactor: 0.72, rimStrength: 0.3 });
  mapleVase.add(makeMesh(new THREE.SphereGeometry(0.135, 14, 10), rusticPotMat, { position: [0, 0.16, 0], scale: [1, 1.25, 1], outline: true }));
  mapleVase.add(makeMesh(new THREE.CylinderGeometry(0.068, 0.082, 0.12, 12), rusticPotMat, { position: [0, 0.32, 0] }));
  const branchGeo = createTaperedTube(
    [
      [0, 0.28, 0],
      [-0.04, 0.56, 0.03],
      [-0.15, 0.84, 0.09],
      [-0.26, 1.02, 0.14],
    ],
    0.015,
    0.005,
    12,
    6
  );
  mapleVase.add(makeMesh(branchGeo, darkWoodIn, { castShadow: false }));
  const subBranchGeo = createTaperedTube(
    [
      [-0.06, 0.62, 0.04],
      [0.08, 0.82, -0.05],
      [0.16, 0.96, -0.10],
    ],
    0.01,
    0.004,
    8,
    6
  );
  mapleVase.add(makeMesh(subBranchGeo, darkWoodIn, { castShadow: false }));

  const mapleLeafGeo = createMapleLeafGeometry(0.13);
  const mapleRedMat = createToonMaterial({ color: PALETTE.mapleDeep, interiorFactor: 0.58, subsurface: 0.35, side: THREE.DoubleSide });
  const mapleOrgMat = createToonMaterial({ color: PALETTE.mapleOrange, interiorFactor: 0.58, subsurface: 0.35, side: THREE.DoubleSide });
  const leafSpots = [
    [-0.10, 0.74, 0.06], [-0.17, 0.86, 0.10], [-0.25, 0.99, 0.14], [-0.21, 0.92, 0.04],
    [-0.12, 0.82, 0.16], [0.06, 0.80, -0.04], [0.14, 0.92, -0.09], [0.19, 0.98, -0.11],
    [0.09, 0.89, 0.02], [-0.04, 0.66, -0.02], [-0.28, 1.04, 0.10], [0.02, 0.74, -0.08],
    [-0.18, 0.78, 0.01], [0.12, 0.85, -0.14],
  ];
  for (let i = 0; i < leafSpots.length; i++) {
    const [lx, ly, lz] = leafSpots[i];
    mapleVase.add(
      makeMesh(mapleLeafGeo, i % 2 === 0 ? mapleRedMat : mapleOrgMat, {
        position: [lx, ly, lz],
        rotation: [hash1D(i, 211) * 1.4 - 0.7, hash1D(i, 223) * Math.PI * 2, hash1D(i, 227) * 1.2 - 0.6],
        scale: 0.85 + hash1D(i, 229) * 0.45,
        castShadow: false,
      })
    );
  }

  // 5.6 黄昏/观星夜室内暖光琥珀盒氛围补光（午后 dusk=0, night=0 时 intensity=0 & visible=false，零影响）
  const studioWarmLight = new THREE.PointLight(0xffb862, 0.0, 9.5, 1.6);
  studioWarmLight.position.set(-8.2, 2.75, -3.1);
  studioWarmLight.castShadow = false;
  studioWarmLight.visible = false;
  furnishGroup.add(studioWarmLight);

  // 全模块静态室内陈设与反面描边统一合批（保留所有动态物体、粒子与交互浑天仪）
  batchStaticSubtree(group, {
    exclude: staticExclude,
    outlineBatchName: 'StudioInteriorOutlineBatch',
    batchPrefix: 'StudioInteriorStaticBatch',
  });

  // ============================================================================
  // 预分配每帧复用状态（update 内零分配）
  // ============================================================================
  let interactSpinPhase = 0;

  function update(simCtx) {
    const t = simCtx.t;
    const dt = clamp(simCtx.dt ?? 0.016, 0, 0.05);
    const orr = simCtx.orrery;
    const cloud = simCtx.studioCloud;
    const mood = simCtx.mood || {};
    const dusk = clamp(mood.dusk || 0, 0, 1);
    const night = clamp(mood.night || 0, 0, 1);
    const isExport = simCtx.mode === 'export' || Boolean(simCtx.isExporting);
    const orreryPulse = isExport ? 0 : clamp(simCtx.interactions?.orreryPulse || 0, 0, 1);

    // 1. 观星球 4 层黄铜环：默认绑定 orr.angles[0..3]（于 t = 63.5s 精确共面），点击脉冲叠加顺滑加速旋转
    if (!isExport && orreryPulse > 0.001) {
      interactSpinPhase += dt * (orreryPulse * 3.2);
    }
    const spinPhase = isExport ? 0 : interactSpinPhase;
    orreryRings[0].rotation.y = orr.angles[0] + spinPhase * 1.0;
    orreryRings[1].rotation.x = orr.angles[1] - spinPhase * 1.25;
    orreryRings[2].rotation.y = orr.angles[2] + spinPhase * 1.5;
    orreryRings[3].rotation.y = orr.angles[3] - spinPhase * 1.85;

    // 环心发光星球与克制光晕呼吸（压制共面爆发峰值，确保星云纹理与刻度环锐利不泛白）
    corePlanet.rotation.y = t * 0.35 + spinPhase * 0.6;
    planetPulseUniform.value = clamp(orr.pulse * 0.40 + orreryPulse * 0.25, 0, 0.48);
    planetCloudUniform.value = cloud * 0.50;
    const pulseScale = 1.0 + orr.pulse * 0.18 + orreryPulse * 0.12 + Math.sin(t * 2.1) * 0.025;
    innerHalo.scale.setScalar(pulseScale);
    outerHalo.scale.setScalar(1.0 + orr.pulse * 0.28 + orreryPulse * 0.18 + Math.cos(t * 1.6) * 0.035);
    innerHaloMat.opacity = 0.13 + cloud * 0.06 + orr.pulse * 0.14 + orreryPulse * 0.08;
    outerHaloMat.opacity = 0.075 + cloud * 0.05 + orr.pulse * 0.11 + orreryPulse * 0.06;

    // 4 颗绕行小星体
    for (let i = 0; i < miniPlanets.length; i++) {
      const mp = miniPlanets[i];
      const ang = t * mp.spec.speed + mp.spec.phase + spinPhase * 0.4;
      mp.group.position.set(Math.cos(ang) * mp.spec.r, 0, Math.sin(ang) * mp.spec.r);
      mp.group.rotation.y = t * 0.9;
    }

    // 48 颗圆形柔光星尘粒子
    const sdPosAttr = stardustGeo.attributes.position;
    const sdArr = sdPosAttr.array;
    for (let i = 0; i < STARDUST_COUNT; i++) {
      const sd = stardustSeeds[i];
      const a = sd.theta + t * sd.speed + spinPhase * 0.35;
      const r = sd.rad + orr.pulse * 0.10 + orreryPulse * 0.14;
      const y = sd.elev + Math.sin(t * 1.25 + sd.bobPhase) * 0.065;
      sdArr[i * 3] = Math.cos(a) * r;
      sdArr[i * 3 + 1] = y;
      sdArr[i * 3 + 2] = Math.sin(a) * r;
    }
    sdPosAttr.needsUpdate = true;
    stardustMat.size = 0.080 + orr.pulse * 0.026 + orreryPulse * 0.024;
    stardustMat.opacity = 0.78 + orr.pulse * 0.14 + night * 0.10;

    // 共面爆发环形光波与圆形柔光散开星尘
    if (orr.ringExpand >= 0) {
      const u = clamp(orr.ringExpand, 0, 1);
      const easeOut = 1.0 - Math.pow(1.0 - u, 2.2);
      waveRingMesh.visible = true;
      waveRingMesh.scale.setScalar(0.42 + easeOut * 1.95);
      waveRingMat.opacity = Math.pow(1.0 - u, 1.45) * 0.48;

      burstPoints.visible = true;
      burstMat.opacity = Math.pow(1.0 - u, 1.35) * 0.60;
      burstMat.size = 0.115 * (1.05 - u * 0.45);
      const burstRad = 0.36 + easeOut * 1.85;
      const bPosAttr = burstGeo.attributes.position;
      const bArr = bPosAttr.array;
      for (let i = 0; i < BURST_COUNT; i++) {
        const a = (i / BURST_COUNT) * Math.PI * 2 + u * 0.45;
        const jitter = (hash1D(i, 307) - 0.5) * 0.18;
        bArr[i * 3] = Math.cos(a) * (burstRad + jitter);
        bArr[i * 3 + 1] = Math.sin(a) * (burstRad + jitter);
        bArr[i * 3 + 2] = (hash1D(i, 311) - 0.5) * 0.16 * u;
      }
      bPosAttr.needsUpdate = true;
    } else {
      waveRingMesh.visible = false;
      burstPoints.visible = false;
    }

    // 点击浑天仪微互动：向外漾开一圈淡金微光星尘
    if (orreryPulse > 0.005) {
      const expand = 1.0 - orreryPulse;
      const rad = 0.34 + expand * 1.25;
      interactDustPoints.visible = true;
      interactDustMat.opacity = Math.sin(orreryPulse * Math.PI) * 0.78;
      interactDustMat.size = 0.095 + orreryPulse * 0.035;
      const iPosAttr = interactDustGeo.attributes.position;
      const iArr = iPosAttr.array;
      for (let i = 0; i < INTERACT_DUST_COUNT; i++) {
        const a = (i / INTERACT_DUST_COUNT) * Math.PI * 2 + expand * 1.15;
        const jitter = (hash1D(i, 401) - 0.5) * 0.14;
        const elev = (hash1D(i, 409) - 0.5) * 0.36 * (0.4 + expand * 0.6);
        iArr[i * 3] = Math.cos(a) * (rad + jitter);
        iArr[i * 3 + 1] = elev;
        iArr[i * 3 + 2] = Math.sin(a) * (rad + jitter);
      }
      iPosAttr.needsUpdate = true;
    } else {
      interactDustPoints.visible = false;
    }

    // 2. 画室阵风响应：地上的 2 张速写画稿掀起一角 + 围裙轻晃
    const easelWind = simCtx.windAt(STUDIO.interior.easel.x, STUDIO.interior.easel.z);
    const gustEasel = easelWind.gust;
    for (let s = 0; s < flutteringSketches.length; s++) {
      const sk = flutteringSketches[s];
      const posAttr = sk.mesh.geometry.attributes.position;
      const base = sk.basePositions;
      const lift = gustEasel * (0.65 + 0.35 * Math.sin(t * 7.5 + sk.phase)) + 0.015 * Math.sin(t * 1.8 + sk.phase);
      for (let v = 0; v < posAttr.count; v++) {
        const bx = base[v * 3];
        const by = base[v * 3 + 1];
        const bz = base[v * 3 + 2];
        // 右前角 (+x, +z) 随阵风卷起
        const cornerFactor = clamp((bx + 0.14) / 0.28, 0, 1) * clamp((bz + 0.105) / 0.21, 0, 1);
        const curl = cornerFactor * cornerFactor * Math.max(0, lift);
        posAttr.setXYZ(v, bx - curl * 0.035, by + curl * 0.115, bz - curl * 0.025);
      }
      posAttr.needsUpdate = true;
    }
    apronHang.rotation.x = 0.03 * Math.sin(t * 1.4) + gustEasel * 0.16 * Math.sin(t * 5.2);

    // 3. 茶杯与铁壶热气随微风轻斜 + 火钵红炭呼吸
    const teaWind = simCtx.windAt(tx, tz);
    for (let i = 0; i < steamMaterials.length; i++) {
      steamMaterials[i].uniforms.uWindTilt.value.set(teaWind.vx * 0.22, teaWind.vz * 0.22);
    }
    emberMat.emissiveIntensity = 0.85 + 0.18 * Math.sin(t * 2.4) + cloud * 0.45 + dusk * 0.25 + night * 0.55;

    // 4. 观星书桌：阵风翻页 + 行星模型旋转 + 老挂钟钟摆摆动
    const deskWind = simCtx.windAt(dx, dz);
    const deskGust = deskWind.gust;
    for (let i = 0; i < flipPages.length; i++) {
      // 阵风来临时两页依次翻过（0 -> PI），风过后缓缓垂落
      const wave = clamp(deskGust * 1.35 - i * 0.22, 0, 1);
      const flutter = Math.sin(t * 6.5 + i * 2.1) * 0.08 * deskGust;
      const idleBreath = 0.04 + 0.025 * Math.sin(t * 1.3 + i * 1.7);
      flipPages[i].rotation.z = idleBreath + wave * (Math.PI * 0.88) + flutter;
    }
    mobileArmMain.rotation.y = t * 0.24;
    mobileSubLeft.rotation.y = -t * 0.46;
    mobileSubRight.rotation.y = t * 0.38;
    pendulumPivot.rotation.z = Math.sin(t * 2.6) * 0.24;

    // 5. 和室陈设：吊扇匀速缓转 + 纸灯笼轻晃 + 云影罩画室时灯具自发光增强
    fanRotor.rotation.y = -t * 0.85;
    for (let i = 0; i < hangingLanterns.length; i++) {
      const hl = hangingLanterns[i];
      const lw = simCtx.windAt(hl.x, hl.z);
      const amp = 0.018 + lw.gust * 0.085;
      hl.pivot.rotation.z = Math.sin(t * 1.65 + hl.phase) * amp;
      hl.pivot.rotation.x = Math.cos(t * 1.32 + hl.phase) * amp * 0.65;
    }
    for (let i = 0; i < warmLampMaterials.length; i++) {
      const wl = warmLampMaterials[i];
      wl.mat.emissiveIntensity = wl.base + cloud * wl.boost + dusk * wl.boost * 0.55 + night * wl.boost * 1.15;
    }
    const warmMood = dusk * 0.65 + night * 1.45;
    studioWarmLight.visible = warmMood > 0.005;
    studioWarmLight.intensity = warmMood;
  }

  return { group, update };
}
