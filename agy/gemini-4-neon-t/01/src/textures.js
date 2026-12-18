import * as THREE from 'three';
import { createRng } from './config.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function finishTex(canvas, opts = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

export function createTextures() {
  const T = {};

  // 1. Dark aged cedar wood grain & polished warm engawa planks
  function makeWood(base, dark, light, planks = 6, seed = 1) {
    const { c, ctx } = makeCanvas(512, 512);
    const rng = createRng(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    const pw = 512 / planks;
    for (let i = 0; i < planks; i++) {
      const y0 = i * pw;
      ctx.fillStyle = i % 2 === 0 ? base : dark;
      ctx.globalAlpha = 0.14 + rng() * 0.12;
      ctx.fillRect(0, y0, 512, pw);
      ctx.globalAlpha = 1;
      // Grain lines
      for (let g = 0; g < 18; g++) {
        ctx.strokeStyle = g % 3 === 0 ? light : dark;
        ctx.globalAlpha = 0.12 + rng() * 0.14;
        ctx.lineWidth = 1 + rng() * 1.8;
        ctx.beginPath();
        const gy = y0 + rng() * pw;
        ctx.moveTo(0, gy);
        const amp = 2 + rng() * 5;
        const freq = 0.012 + rng() * 0.018;
        for (let x = 0; x <= 512; x += 32) {
          ctx.lineTo(x, gy + Math.sin(x * freq + g) * amp);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Plank seam
      ctx.fillStyle = '#2d1c16';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, y0, 512, 2);
      ctx.fillStyle = light;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(0, y0 + 2, 512, 1.5);
    }
    ctx.globalAlpha = 1;
    return finishTex(c, { repeat: [1, 1] });
  }
  T.woodDark = makeWood('#54382b', '#3b251c', '#734f3d', 8, 11);
  T.woodMid = makeWood('#7d523b', '#5d3b29', '#a47152', 6, 12);
  T.woodEngawa = makeWood('#b27d52', '#8e5e39', '#d6a476', 7, 13);
  T.woodLight = makeWood('#d2a878', '#b58758', '#e8c79c', 5, 14);

  // 2. Weathered vermilion lacquer (torii, bridge, shrine trim)
  {
    const { c, ctx } = makeCanvas(256, 256);
    const rng = createRng(21);
    const grd = ctx.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#d84528');
    grd.addColorStop(0.65, '#c93c22');
    grd.addColorStop(1, '#a9311c');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 256, 256);
    // Subtle sun-faded vertical brush streaks & wood wear
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#e66c47' : '#8d2616';
      ctx.globalAlpha = 0.08 + rng() * 0.1;
      ctx.fillRect(rng() * 256, rng() * 256, 2 + rng() * 4, 24 + rng() * 90);
    }
    // Slight mossy/dusty wear near bottom
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = '#5e4c3a';
      ctx.globalAlpha = 0.06 + rng() * 0.12;
      ctx.beginPath();
      ctx.arc(rng() * 256, 210 + rng() * 48, 3 + rng() * 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    T.vermilion = finishTex(c, { repeat: [1, 1] });
  }

  // 3. White shikkui plaster with soft warm painterly brush variation
  {
    const { c, ctx } = makeCanvas(256, 256);
    const rng = createRng(22);
    ctx.fillStyle = '#f5ede0';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#fffaf0' : '#e6dac5';
      ctx.globalAlpha = 0.18 + rng() * 0.15;
      ctx.beginPath();
      ctx.ellipse(rng() * 256, rng() * 256, 10 + rng() * 26, 6 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    T.plaster = finishTex(c, { repeat: [2, 1] });
  }

  // 4. Tatami floor (classic 8-mat layout with indigo heri borders & fine rush weave)
  {
    const { c, ctx } = makeCanvas(512, 512);
    const rng = createRng(23);
    const drawMat = (x, y, w, h, horiz, tint) => {
      ctx.fillStyle = tint;
      ctx.fillRect(x, y, w, h);
      // Fine woven rush lines
      ctx.strokeStyle = 'rgba(92, 86, 46, 0.22)';
      ctx.lineWidth = 1;
      if (horiz) {
        for (let py = y + 2; py < y + h - 2; py += 3) {
          ctx.beginPath();
          ctx.moveTo(x, py);
          ctx.lineTo(x + w, py);
          ctx.stroke();
        }
      } else {
        for (let px = x + 2; px < x + w - 2; px += 3) {
          ctx.beginPath();
          ctx.moveTo(px, y);
          ctx.lineTo(px, y + h);
          ctx.stroke();
        }
      }
      // Subtle sun-warmed variation
      ctx.fillStyle = `rgba(240, 224, 152, ${0.05 + rng() * 0.08})`;
      ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
      // Indigo cloth heri border
      ctx.strokeStyle = '#334252';
      ctx.lineWidth = 8;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
      ctx.strokeStyle = '#222c38';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    };
    const u = 128; // 4x4 units -> 8 mats
    drawMat(0, 0, u * 2, u, true, '#c0ba78');
    drawMat(u * 2, 0, u * 2, u, false, '#b5af6f');
    drawMat(0, u, u, u * 2, false, '#b8b272');
    drawMat(u, u, u * 2, u, true, '#c4be7e');
    drawMat(u, u * 2, u * 2, u, false, '#b2ac6c');
    drawMat(u * 3, u, u, u * 2, true, '#beb876');
    drawMat(0, u * 3, u * 2, u, true, '#b6b070');
    drawMat(u * 2, u * 3, u * 2, u, false, '#c1bb7a');
    T.tatami = finishTex(c);
  }

  // 5. Glazed charcoal kawara roof tiles
  {
    const { c, ctx } = makeCanvas(512, 512);
    const cols = 10;
    const rows = 10;
    const cw = 512 / cols;
    const rh = 512 / rows;
    ctx.fillStyle = '#353c4a';
    ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cw;
        const y = r * rh;
        const g = ctx.createLinearGradient(x, y, x + cw, y);
        g.addColorStop(0, '#2a303c');
        g.addColorStop(0.28, '#4a5468');
        g.addColorStop(0.55, '#647189');
        g.addColorStop(0.82, '#3d4556');
        g.addColorStop(1, '#262b36');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cw, rh);
        // Overlapping tile lip
        ctx.fillStyle = '#202530';
        ctx.fillRect(x, y + rh - 4, cw, 4);
        ctx.fillStyle = 'rgba(180, 198, 224, 0.28)';
        ctx.fillRect(x + cw * 0.35, y + 3, cw * 0.26, rh - 10);
      }
    }
    T.roofTile = finishTex(c, { repeat: [2.2, 1.4] });
  }

  // 6. Mossy rough stone & ishigaki masonry
  {
    const { c, ctx } = makeCanvas(512, 512);
    const rng = createRng(31);
    ctx.fillStyle = '#8b8882';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 240; i++) {
      const shade = 105 + Math.floor(rng() * 58);
      ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.arc(rng() * 512, rng() * 512, 4 + rng() * 20, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle moss flecks
    for (let i = 0; i < 55; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#68823f' : '#4f682f';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.ellipse(rng() * 512, rng() * 512, 5 + rng() * 14, 3 + rng() * 9, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    T.stone = finishTex(c, { repeat: [1, 1] });
  }

  // 7. Ishigaki stacked stone wall texture (used on base block & behind 3D relief stones)
  {
    const { c, ctx } = makeCanvas(512, 512);
    const rng = createRng(32);
    ctx.fillStyle = '#3d4039'; // dark mossy mortar crevices
    ctx.fillRect(0, 0, 512, 512);
    const rows = 8;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rng() * 40;
      const y = r * rh;
      while (x < 520) {
        const w = 52 + rng() * 68;
        const h = rh - 5 + (rng() - 0.5) * 4;
        const s = 112 + Math.floor(rng() * 48);
        const warm = Math.floor((rng() - 0.4) * 16);
        ctx.fillStyle = `rgb(${s + warm},${s},${s - 4})`;
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, w - 6, h, 8);
        ctx.fill();
        // Top highlight bevel
        ctx.fillStyle = 'rgba(240, 232, 214, 0.26)';
        ctx.beginPath();
        ctx.roundRect(x + 7, y + 6, w - 14, h * 0.28, 4);
        ctx.fill();
        // Mossy crevice
        if (rng() < 0.55) {
          ctx.fillStyle = rng() < 0.5 ? '#6d8c42' : '#4e6b2e';
          ctx.beginPath();
          ctx.ellipse(x + w * rng(), y + 3, 6 + rng() * 14, 3 + rng() * 4, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        x += w;
      }
    }
    T.ishigaki = finishTex(c, { repeat: [2.2, 1.0] });
  }

  // 8. Layered soil cutaway strata (humus, brown earth, gravel, rock)
  {
    const { c, ctx } = makeCanvas(512, 256);
    const rng = createRng(33);
    const drawLayer = (yTop, yBot, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, yTop);
      for (let x = 0; x <= 512; x += 32) {
        const a = (x / 512) * Math.PI * 4;
        const dy = Math.sin(a + yTop * 0.1) * 7 + Math.cos(a * 2 + yTop) * 3;
        ctx.lineTo(x, yTop + dy);
      }
      ctx.lineTo(512, yBot);
      ctx.lineTo(0, yBot);
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = '#4e3929';
    ctx.fillRect(0, 0, 512, 256);
    drawLayer(22, 256, '#6e4e35');   // rich humus / topsoil
    drawLayer(74, 256, '#876244');   // brown loam
    drawLayer(136, 256, '#7b6c5e');  // sandy gravel band
    drawLayer(194, 256, '#5b5654');  // deep bedrock
    // Crisp leaf litter & moss lip along very top edge
    ctx.fillStyle = '#5e7a39';
    ctx.fillRect(0, 0, 512, 10);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#a84725' : i % 3 === 1 ? '#c78c28' : '#3d2a1c';
      ctx.fillRect(rng() * 512, 8 + rng() * 14, 6 + rng() * 10, 3);
    }
    // Embedded pebbles & rocks
    for (let i = 0; i < 160; i++) {
      const y = 85 + rng() * 165;
      const rad = y > 180 ? 6 + rng() * 14 : 2 + rng() * 7;
      const g = 70 + Math.floor(rng() * 68);
      ctx.fillStyle = `rgb(${g + 6},${g},${g - 5})`;
      ctx.beginPath();
      ctx.ellipse(rng() * 512, y, rad, rad * (0.55 + rng() * 0.35), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    T.soilStrata = finishTex(c, { repeat: [2.0, 1.0] });
  }

  // 9. Raked karesansui white sand (concentric rings + parallel ripples)
  {
    const { c, ctx } = makeCanvas(512, 512);
    ctx.fillStyle = '#f2ece1';
    ctx.fillRect(0, 0, 512, 512);
    // Parallel wavy grooves
    for (let y = 0; y < 512; y += 10) {
      ctx.strokeStyle = '#d7cfc1';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * 0.024) * 3.5);
      }
      ctx.stroke();
      ctx.strokeStyle = '#fbf8f2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        ctx.lineTo(x, y - 3 + Math.sin(x * 0.024) * 3.5);
      }
      ctx.stroke();
    }
    // Concentric rings around the main standing rocks (matching buildCourtyard.js coordinates!)
    const rings = [
      { cx: 165, cy: 195, maxR: 112 },
      { cx: 345, cy: 315, maxR: 102 },
      { cx: 295, cy: 135, maxR: 64 },
    ];
    for (const rg of rings) {
      ctx.fillStyle = '#f2ece1';
      ctx.beginPath();
      ctx.arc(rg.cx, rg.cy, rg.maxR, 0, Math.PI * 2);
      ctx.fill();
      for (let r = 16; r <= rg.maxR; r += 11) {
        ctx.strokeStyle = '#d3cab9';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(rg.cx, rg.cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fffdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rg.cx, rg.cy, r - 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    T.karesansui = finishTex(c);
  }

  // 10. Golden baked tart crust texture
  {
    const { c, ctx } = makeCanvas(512, 256);
    const rng = createRng(41);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#c07b32'); // toasted crimped rim
    g.addColorStop(0.28, '#dfa455');
    g.addColorStop(0.78, '#e8b970');
    g.addColorStop(1, '#c8873d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    // Flaky biscuit speckles
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#9c5c1f' : i % 3 === 1 ? '#f5d292' : '#c9883b';
      ctx.globalAlpha = 0.16 + rng() * 0.2;
      ctx.beginPath();
      ctx.arc(rng() * 512, rng() * 256, 1.5 + rng() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    T.tartCrust = finishTex(c, { repeat: [2, 1] });
  }

  // 11. Lime slice (crisp translucent anime citrus)
  {
    const { c, ctx } = makeCanvas(256, 256);
    const cx = 128, cy = 128;
    // Outer green rind
    ctx.fillStyle = '#2f7f24';
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();
    // Lighter green inner rind
    ctx.fillStyle = '#5eb830';
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.fill();
    // Pale cream pith
    ctx.fillStyle = '#f2f7d4';
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.fill();
    // 10 juicy citrus segments
    const segs = 10;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + 0.08;
      const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.08;
      ctx.fillStyle = i % 2 === 0 ? '#a9e24c' : '#96d63c';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos((a0 + a1) * 0.5) * 14, cy + Math.sin((a0 + a1) * 0.5) * 14);
      ctx.arc(cx, cy, 94, a0, a1);
      ctx.closePath();
      ctx.fill();
      // Juicy highlight wedge
      ctx.fillStyle = 'rgba(244, 255, 196, 0.45)';
      ctx.beginPath();
      ctx.arc(cx, cy, 78, a0 + 0.08, (a0 + a1) * 0.52);
      ctx.lineTo(cx + Math.cos((a0 + a1) * 0.4) * 34, cy + Math.sin((a0 + a1) * 0.4) * 34);
      ctx.closePath();
      ctx.fill();
    }
    // Crisp pith center & tiny rim ink
    ctx.fillStyle = '#f5fad9';
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#24591b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 121, 0, Math.PI * 2);
    ctx.stroke();
    T.limeSlice = finishTex(c);
  }

  // 12. Starfruit slice (5-pointed golden star echoing the starry motif)
  {
    const { c, ctx } = makeCanvas(256, 256);
    const cx = 128, cy = 128;
    const drawStar = (outerR, innerR, fill, stroke, lw = 0) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
    };
    drawStar(118, 48, '#d9b526', '#8d8f1f', 8);
    drawStar(102, 42, '#fae062');
    drawStar(64, 28, '#fff29c');
    // 5 tiny amber seeds
    ctx.fillStyle = '#a8651e';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, 4, 8, a + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    T.starfruit = finishTex(c);
  }

  // 13. Foliage cluster alpha textures (distinct MAPLE, GINKGO, PINE, BAMBOO, CEDAR, FERN)
  // Helper: draw one iconic 7-lobed palmate Japanese maple leaf
  function drawMapleLeaf(ctx, cx, cy, size, rot, fill, edge) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    const lobes = [-2.05, -1.32, -0.62, 0, 0.62, 1.32, 2.05];
    const lens = [0.46, 0.72, 0.90, 1.05, 0.90, 0.72, 0.46];
    ctx.moveTo(0, size * 0.22);
    for (let i = 0; i < lobes.length; i++) {
      const a = lobes[i] - Math.PI / 2;
      const r = size * lens[i];
      ctx.lineTo(Math.cos(a - 0.19) * r * 0.42, Math.sin(a - 0.19) * r * 0.42);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a + 0.19) * r * 0.42, Math.sin(a + 0.19) * r * 0.42);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = Math.max(1.5, size * 0.05);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    // Delicate central veins
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.42)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i < 6; i++) {
      const a = lobes[i] - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.06);
      ctx.lineTo(Math.cos(a) * size * lens[i] * 0.65, Math.sin(a) * size * lens[i] * 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Helper: draw one iconic fan-shaped notched ginkgo leaf
  function drawGinkgoLeaf(ctx, cx, cy, size, rot, fill, edge) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.28);
    ctx.quadraticCurveTo(-size * 0.55, -size * 0.12, -size * 0.88, -size * 0.52);
    ctx.quadraticCurveTo(-size * 0.45, -size * 1.05, -size * 0.06, -size * 0.86);
    ctx.lineTo(0, -size * 0.56); // classic biloba center notch!
    ctx.lineTo(size * 0.06, -size * 0.86);
    ctx.quadraticCurveTo(size * 0.45, -size * 1.05, size * 0.88, -size * 0.52);
    ctx.quadraticCurveTo(size * 0.55, -size * 0.12, 0, size * 0.28);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = Math.max(1.5, size * 0.055);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  // Maple canopy cluster card
  {
    const { c, ctx } = makeCanvas(256, 256);
    const rng = createRng(51);
    const cols = ['#d84824', '#e86826', '#f28a2e', '#c6321e', '#f5a83c'];
    for (let i = 0; i < 19; i++) {
      const a = (i / 19) * Math.PI * 2 + rng() * 0.5;
      const dist = i < 5 ? rng() * 28 : 28 + rng() * 58;
      const x = 128 + Math.cos(a) * dist;
      const y = 128 + Math.sin(a) * dist;
      const s = 26 + rng() * 22;
      drawMapleLeaf(ctx, x, y, s, rng() * Math.PI * 2, cols[i % cols.length], '#6e1d16');
    }
    T.mapleCluster = finishTex(c);
  }
  // Single maple leaf (for falling particles & ground scatter)
  {
    const { c, ctx } = makeCanvas(128, 128);
    drawMapleLeaf(ctx, 64, 72, 48, 0, '#f2702a', '#7c2015');
    T.mapleLeaf = finishTex(c);
  }

  // Ginkgo canopy cluster card
  {
    const { c, ctx } = makeCanvas(256, 256);
    const rng = createRng(52);
    const cols = ['#f5c832', '#ffe052', '#e8ad22', '#ffd23d', '#ffea75'];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + rng() * 0.4;
      const dist = i < 6 ? rng() * 28 : 26 + rng() * 62;
      const x = 128 + Math.cos(a) * dist;
      const y = 128 + Math.sin(a) * dist;
      const s = 24 + rng() * 20;
      drawGinkgoLeaf(ctx, x, y, s, rng() * Math.PI * 2, cols[i % cols.length], '#8a5d10');
    }
    T.ginkgoCluster = finishTex(c);
  }
  // Single ginkgo leaf
  {
    const { c, ctx } = makeCanvas(128, 128);
    drawGinkgoLeaf(ctx, 64, 86, 52, 0, '#ffd845', '#8c5e10');
    T.ginkgoLeaf = finishTex(c);
  }

  // Pine needle fan cluster (for leaning Japanese black pine)
  {
    const { c, ctx } = makeCanvas(256, 256);
    const rng = createRng(53);
    for (let k = 0; k < 14; k++) {
      const cx = 64 + rng() * 128;
      const cy = 78 + rng() * 116;
      const count = 18;
      for (let i = 0; i < count; i++) {
        const a = -Math.PI + (i / (count - 1)) * Math.PI + (rng() - 0.5) * 0.25;
        const len = 34 + rng() * 26;
        ctx.strokeStyle = i % 3 === 0 ? '#44784d' : i % 3 === 1 ? '#2d5839' : '#1f3f29';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
      }
    }
    T.pineCluster = finishTex(c);
  }

  // Bamboo leaf spray
  {
    const { c, ctx } = makeCanvas(256, 256);
    const rng = createRng(54);
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * 0.85 + (i / 15) * Math.PI * 1.1 + (rng() - 0.5) * 0.25;
      const ox = 110 + (rng() - 0.5) * 70;
      const oy = 110 + (rng() - 0.5) * 70;
      const len = 54 + rng() * 44;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(a);
      ctx.fillStyle = i % 3 === 0 ? '#84ad54' : i % 3 === 1 ? '#648f40' : '#4a702e';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.4, -10, len, 0);
      ctx.quadraticCurveTo(len * 0.4, 10, 0, 0);
      ctx.fill();
      ctx.strokeStyle = '#334e20';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
    T.bambooCluster = finishTex(c);
  }

  // 14. Storytelling Calligraphy & Signage (using installed Noto Serif CJK JP)
  const serifJP = '"Noto Serif CJK JP", "Noto Serif CJK SC", serif';

  // Torii plaque: 星秋神社
  {
    const { c, ctx } = makeCanvas(192, 320);
    ctx.fillStyle = '#241b1a';
    ctx.fillRect(0, 0, 192, 320);
    ctx.strokeStyle = '#d9a948';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, 172, 300);
    ctx.fillStyle = '#f2cb68';
    ctx.font = `bold 56px ${serifJP}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['星', '秋', '神', '社'].forEach((ch, i) => ctx.fillText(ch, 96, 68 + i * 62));
    T.toriiPlaque = finishTex(c);
  }

  // Shrine name stone pillar
  {
    const { c, ctx } = makeCanvas(128, 384);
    ctx.fillStyle = '#b6b1a8';
    ctx.fillRect(0, 0, 128, 384);
    ctx.fillStyle = '#3c3834';
    ctx.font = `bold 54px ${serifJP}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['星', '秋', '神', '社'].forEach((ch, i) => ctx.fillText(ch, 64, 78 + i * 74));
    T.stonePillar = finishTex(c);
  }

  // Tokonoma hanging scroll (kakejiku): crescent moon, stars & red maple branch
  {
    const { c, ctx } = makeCanvas(256, 448);
    // Silk brocade border
    ctx.fillStyle = '#c4a97d';
    ctx.fillRect(0, 0, 256, 448);
    ctx.fillStyle = '#4f5d52';
    ctx.fillRect(16, 42, 224, 356);
    // Inner cream washi
    const g = ctx.createLinearGradient(0, 62, 0, 378);
    g.addColorStop(0, '#f5eedb');
    g.addColorStop(1, '#ede1c4');
    ctx.fillStyle = g;
    ctx.fillRect(28, 62, 200, 316);
    // Golden crescent moon
    ctx.fillStyle = '#e5b74a';
    ctx.beginPath();
    ctx.arc(148, 146, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3ebd6';
    ctx.beginPath();
    ctx.arc(166, 134, 34, 0, Math.PI * 2);
    ctx.fill();
    // Little golden stars
    ctx.fillStyle = '#d49e32';
    [[78, 122], [98, 152], [116, 108], [182, 186]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    });
    // Ink branch
    ctx.strokeStyle = '#3c2b24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(28, 290);
    ctx.quadraticCurveTo(105, 255, 195, 215);
    ctx.stroke();
    drawMapleLeaf(ctx, 112, 256, 20, -0.5, '#c93824', '#6d1c14');
    drawMapleLeaf(ctx, 152, 232, 17, 0.3, '#e36324', '#6d1c14');
    drawMapleLeaf(ctx, 84, 278, 15, 0.8, '#b5281c', '#6d1c14');
    // Calligraphy & red seal
    ctx.fillStyle = '#2d2320';
    ctx.font = `bold 32px ${serifJP}`;
    ctx.textAlign = 'center';
    ctx.fillText('秋', 70, 195);
    ctx.fillText('星', 70, 234);
    ctx.fillStyle = '#c43424';
    ctx.fillRect(62, 246, 16, 16);
    T.scroll = finishTex(c);
  }

  // Unfinished easel painting (courtyard, fruit-tart pond & vermilion torii, half-sketched!)
  {
    const { c, ctx } = makeCanvas(384, 300);
    ctx.fillStyle = '#f8f2e4'; // raw primed canvas
    ctx.fillRect(0, 0, 384, 300);
    // Soft painted autumn sky (unfinished brushstrokes on right edge)
    const sg = ctx.createLinearGradient(0, 0, 0, 140);
    sg.addColorStop(0, '#8cc2e8');
    sg.addColorStop(1, '#fae3bf');
    ctx.fillStyle = sg;
    ctx.fillRect(14, 14, 340, 130);
    // Golden ginkgo wash
    ctx.fillStyle = '#f0bc38';
    ctx.beginPath(); ctx.arc(118, 92, 54, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd95e';
    ctx.beginPath(); ctx.arc(102, 78, 36, 0, Math.PI * 2); ctx.fill();
    // Red maple wash
    ctx.fillStyle = '#d44324';
    ctx.beginPath(); ctx.arc(286, 110, 42, 0, Math.PI * 2); ctx.fill();
    // Green moss courtyard
    ctx.fillStyle = '#7e9d4f';
    ctx.fillRect(14, 140, 310, 135);
    // Fruit-tart pond in foreground
    ctx.fillStyle = '#d99e4e';
    ctx.beginPath(); ctx.ellipse(152, 232, 78, 34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3cb4e0';
    ctx.beginPath(); ctx.ellipse(152, 228, 66, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8ad13b';
    ctx.beginPath(); ctx.ellipse(128, 228, 12, 6, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(168, 224, 10, 5, -0.1, 0, Math.PI * 2); ctx.fill();
    // Vermilion torii on right
    ctx.fillStyle = '#cf3f24';
    ctx.fillRect(246, 114, 10, 74);
    ctx.fillRect(298, 114, 10, 74);
    ctx.fillRect(232, 108, 90, 10);
    ctx.fillRect(240, 126, 74, 7);
    // Unfinished corner pencil sketch lines & unpainted cream canvas patch
    ctx.fillStyle = '#f8f2e4';
    ctx.beginPath();
    ctx.moveTo(300, 290); ctx.lineTo(384, 290); ctx.lineTo(384, 125); ctx.lineTo(332, 210);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(72, 60, 55, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(220, 250); ctx.lineTo(360, 228);
    ctx.moveTo(240, 268); ctx.lineTo(352, 250);
    ctx.stroke();
    // Subtle canvas border
    ctx.strokeStyle = '#d4c8b2';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 380, 296);
    T.easelPainting = finishTex(c);
  }

  // Star chart / celestial map (deep indigo & gold filigree)
  {
    const { c, ctx } = makeCanvas(384, 256);
    const rng = createRng(61);
    ctx.fillStyle = '#1d2b46';
    ctx.fillRect(0, 0, 384, 256);
    ctx.strokeStyle = '#d9b45c';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 364, 236);
    // Twin celestial hemispheres
    [110, 274].forEach((cx) => {
      ctx.strokeStyle = 'rgba(226, 190, 104, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, 128, 76, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, 128, 52, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, 128, 28, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 6;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * 76, 128 - Math.sin(a) * 76);
        ctx.lineTo(cx + Math.cos(a) * 76, 128 + Math.sin(a) * 76);
        ctx.stroke();
      }
      // Constellation lines
      ctx.strokeStyle = '#9fe3ff';
      ctx.lineWidth = 1.6;
      let px = cx - 40, py = 110;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (let i = 0; i < 6; i++) {
        px = cx + (rng() - 0.5) * 105;
        py = 128 + (rng() - 0.5) * 105;
        ctx.lineTo(px, py);
        ctx.fillStyle = '#fff5c8';
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
      ctx.stroke();
    });
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#ffe794' : '#ffffff';
      ctx.beginPath();
      ctx.arc(20 + rng() * 344, 20 + rng() * 216, 0.8 + rng() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    T.starChart = finishTex(c);
  }

  // Moon phase chart
  {
    const { c, ctx } = makeCanvas(256, 128);
    ctx.fillStyle = '#212d44';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d4af56';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 244, 116);
    for (let i = 0; i < 5; i++) {
      const cx = 38 + i * 45;
      ctx.fillStyle = '#f5d97a';
      ctx.beginPath(); ctx.arc(cx, 64, 15, 0, Math.PI * 2); ctx.fill();
      if (i !== 2) {
        ctx.fillStyle = '#212d44';
        const off = i < 2 ? -10 + i * 5 : 10 - (4 - i) * 5;
        ctx.beginPath(); ctx.arc(cx + off, 64, 13.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    T.moonChart = finishTex(c);
  }

  // Open observation notebook & sketch pages
  {
    const { c, ctx } = makeCanvas(256, 176);
    ctx.fillStyle = '#f7f0de';
    ctx.fillRect(0, 0, 256, 176);
    ctx.fillStyle = '#d8ccb2';
    ctx.fillRect(126, 0, 4, 176);
    // Left page: star diagram
    ctx.strokeStyle = '#2c3d59';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(64, 72, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(38, 62); ctx.lineTo(66, 48); ctx.lineTo(86, 78); ctx.lineTo(54, 92); ctx.stroke();
    // Right page: neat handwritten lines
    ctx.strokeStyle = '#4a3d35';
    for (let y = 26; y < 152; y += 14) {
      ctx.beginPath(); ctx.moveTo(144, y); ctx.lineTo(234 - (y % 28 === 0 ? 18 : 0), y); ctx.stroke();
    }
    T.notebook = finishTex(c);
  }

  // Individual sketch sheets (maple, torii, constellation)
  T.sketches = [0, 1, 2].map((idx) => {
    const { c, ctx } = makeCanvas(128, 160);
    ctx.fillStyle = '#faf4e6';
    ctx.fillRect(0, 0, 128, 160);
    ctx.strokeStyle = '#d9ceb8';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 124, 156);
    if (idx === 0) {
      drawMapleLeaf(ctx, 64, 82, 36, 0.25, '#e05828', '#52221a');
    } else if (idx === 1) {
      ctx.strokeStyle = '#c43d24'; ctx.lineWidth = 5;
      ctx.strokeRect(38, 52, 8, 68); ctx.strokeRect(82, 52, 8, 68);
      ctx.fillStyle = '#c43d24'; ctx.fillRect(24, 44, 80, 10); ctx.fillRect(32, 66, 64, 6);
    } else {
      ctx.strokeStyle = '#2c4a78'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(28, 98); ctx.lineTo(52, 64); ctx.lineTo(78, 72); ctx.lineTo(100, 44); ctx.stroke();
      ctx.fillStyle = '#e3b030';
      [[28, 98], [52, 64], [78, 72], [100, 44]].forEach(([x, y]) => {
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      });
    }
    return finishTex(c);
  });

  // Vintage clock face
  {
    const { c, ctx } = makeCanvas(128, 128);
    ctx.fillStyle = '#fbf4e2';
    ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3122'; ctx.lineWidth = 6; ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.strokeStyle = '#33221a'; ctx.lineWidth = i % 3 === 0 ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42);
      ctx.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
      ctx.stroke();
    }
    // ~3:40 late afternoon!
    ctx.strokeStyle = '#221814'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(90, 74); ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(42, 88); ctx.stroke();
    T.clockFace = finishTex(c);
  }

  // Gold-lacquered credenza (maki-e) door front
  {
    const { c, ctx } = makeCanvas(256, 128);
    ctx.fillStyle = '#331c16';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d4a342';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 114, 112);
    ctx.strokeRect(134, 8, 114, 112);
    ctx.strokeStyle = '#e5bd64';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(18, 100); ctx.quadraticCurveTo(85, 78, 120, 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(138, 42); ctx.quadraticCurveTo(185, 80, 238, 96); ctx.stroke();
    drawMapleLeaf(ctx, 76, 62, 16, 0.3, '#e8bf60', null);
    drawMapleLeaf(ctx, 182, 66, 15, -0.4, '#e8bf60', null);
    T.makie = finishTex(c);
  }

  // Ema wooden plaques (4 cute painted designs incl. stars!)
  T.ema = [0, 1, 2, 3].map((idx) => {
    const { c, ctx } = makeCanvas(128, 96);
    ctx.fillStyle = '#e6c592';
    ctx.fillRect(0, 0, 128, 96);
    ctx.strokeStyle = '#8c6236';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 122, 90);
    if (idx === 0) {
      // Golden star wish
      ctx.fillStyle = '#25395c'; ctx.fillRect(10, 10, 108, 76);
      ctx.fillStyle = '#ffd954';
      ctx.beginPath(); ctx.arc(64, 48, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#25395c';
      ctx.beginPath(); ctx.arc(72, 42, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff2a6';
      ctx.beginPath(); ctx.arc(38, 34, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(92, 62, 4, 0, Math.PI * 2); ctx.fill();
    } else if (idx === 1) {
      drawMapleLeaf(ctx, 42, 52, 22, -0.3, '#d13a24', '#6b1c12');
      ctx.fillStyle = '#3c291e'; ctx.font = `bold 20px ${serifJP}`;
      ctx.fillText('星願', 72, 54);
    } else if (idx === 2) {
      ctx.fillStyle = '#d13f24';
      ctx.fillRect(36, 36, 6, 42); ctx.fillRect(68, 36, 6, 42);
      ctx.fillRect(26, 30, 58, 7); ctx.fillRect(32, 44, 46, 5);
      ctx.fillStyle = '#f2bc2e'; ctx.beginPath(); ctx.arc(96, 34, 10, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#d97b29'; ctx.beginPath(); ctx.arc(64, 52, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6e0'; ctx.beginPath(); ctx.arc(58, 48, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(70, 48, 3, 0, Math.PI * 2); ctx.fill();
    }
    return finishTex(c);
  });

  // Painted sake barrels (komodaru)
  T.sake = [
    { bg: '#213a5e', accent: '#e8b948', text: '星乃泉' },
    { bg: '#9e2620', accent: '#f5d97e', text: '秋楓' },
    { bg: '#f4ece0', accent: '#c93a24', text: '月影' },
  ].map((s) => {
    const { c, ctx } = makeCanvas(256, 128);
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#d9c398'; // straw binding top & bottom
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillRect(0, 110, 256, 18);
    ctx.strokeStyle = s.accent;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(128, 64, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = s.accent;
    ctx.font = `bold 24px ${serifJP}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.text, 128, 64);
    return finishTex(c);
  });

  // Inari red vertical banner
  {
    const { c, ctx } = makeCanvas(96, 256);
    ctx.fillStyle = '#cf3620';
    ctx.fillRect(0, 0, 96, 256);
    ctx.fillStyle = '#fff5e4';
    ctx.font = `bold 32px ${serifJP}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['奉', '納', '稲', '荷'].forEach((ch, i) => ctx.fillText(ch, 48, 48 + i * 52));
    T.inariBanner = finishTex(c);
  }

  // Flower stall handwritten little wooden sign
  {
    const { c, ctx } = makeCanvas(192, 128);
    ctx.fillStyle = '#334038'; // cozy chalkboard panel
    ctx.fillRect(0, 0, 192, 128);
    ctx.strokeStyle = '#a37146';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 182, 118);
    ctx.fillStyle = '#fff7e8';
    ctx.font = `bold 26px ${serifJP}`;
    ctx.textAlign = 'center';
    ctx.fillText('本日の花', 96, 54);
    ctx.fillStyle = '#f5c26b';
    ctx.font = `18px ${serifJP}`;
    ctx.fillText('❀ 季節の切り花 ❀', 96, 92);
    T.flowerSign = finishTex(c);
  }

  // Orrery projected constellation glow decal (for ceiling & walls!)
  {
    const { c, ctx } = makeCanvas(512, 512);
    const rng = createRng(77);
    // Faint glowing concentric celestial rings
    ctx.strokeStyle = 'rgba(130, 215, 255, 0.24)';
    ctx.lineWidth = 2;
    [90, 165, 225].forEach((r) => {
      ctx.beginPath(); ctx.arc(256, 256, r, 0, Math.PI * 2); ctx.stroke();
    });
    // Crisp glowing constellation patterns
    const groups = [
      [[140, 150], [185, 128], [220, 165], [202, 208], [156, 195]],
      [[305, 125], [352, 148], [380, 195], [336, 218]],
      [[155, 320], [198, 292], [248, 315], [282, 362], [235, 390]],
      [[312, 305], [362, 290], [392, 338], [352, 378]],
    ];
    for (const g of groups) {
      ctx.strokeStyle = 'rgba(155, 228, 255, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      g.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      for (const [x, y] of g) {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, 12);
        rg.addColorStop(0, 'rgba(255, 248, 214, 1)');
        rg.addColorStop(0.35, 'rgba(128, 222, 255, 0.78)');
        rg.addColorStop(1, 'rgba(128, 222, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (let i = 0; i < 65; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * 238;
      const x = 256 + Math.cos(a) * r;
      const y = 256 + Math.sin(a) * r;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 236, 168, 0.88)' : 'rgba(165, 232, 255, 0.85)';
      ctx.beginPath(); ctx.arc(x, y, 1.5 + rng() * 2.4, 0, Math.PI * 2); ctx.fill();
    }
    T.constellationProj = finishTex(c);
  }

  // Soft stylized anime puff (for steam, smoke, mist, dust)
  {
    const { c, ctx } = makeCanvas(128, 128);
    const rg = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    rg.addColorStop(0, 'rgba(255,255,255,0.92)');
    rg.addColorStop(0.55, 'rgba(255,255,255,0.62)');
    rg.addColorStop(0.82, 'rgba(255,255,255,0.18)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 128, 128);
    T.puff = finishTex(c);
  }

  // Crisp glowing 4-point star sparkle sprite (for orrery & god-ray motes)
  {
    const { c, ctx } = makeCanvas(64, 64);
    const rg = ctx.createRadialGradient(32, 32, 0, 32, 32, 28);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.3, 'rgba(255,244,196,0.72)');
    rg.addColorStop(1, 'rgba(255,244,196,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(32, 4); ctx.lineTo(36, 28); ctx.lineTo(60, 32); ctx.lineTo(36, 36);
    ctx.lineTo(32, 60); ctx.lineTo(28, 36); ctx.lineTo(4, 32); ctx.lineTo(28, 28);
    ctx.closePath();
    ctx.fill();
    T.sparkle = finishTex(c);
  }

  // Brass armillary ring tick markings
  {
    const { c, ctx } = makeCanvas(512, 64);
    ctx.fillStyle = '#e0b250';
    ctx.fillRect(0, 0, 512, 64);
    ctx.strokeStyle = '#6e4c14';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 4, 512, 56);
    for (let x = 0; x < 512; x += 8) {
      const h = x % 32 === 0 ? 18 : 10;
      ctx.beginPath(); ctx.moveTo(x, 6); ctx.lineTo(x, 6 + h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x, 58 - h); ctx.stroke();
    }
    T.brassTicks = finishTex(c, { repeat: [2, 1] });
  }

  // Subtle moss painterly ground texture
  {
    const { c, ctx } = makeCanvas(512, 512);
    const rng = createRng(88);
    ctx.fillStyle = '#739148';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 360; i++) {
      const cols = ['#84a451', '#65833d', '#587534', '#94b35d'];
      ctx.fillStyle = cols[i % cols.length];
      ctx.globalAlpha = 0.25 + rng() * 0.2;
      ctx.beginPath();
      ctx.arc(rng() * 512, rng() * 512, 4 + rng() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    T.moss = finishTex(c, { repeat: [3, 3] });
  }

  // Gravel texture (sando & atelier pad)
  {
    const { c, ctx } = makeCanvas(256, 256);
    const rng = createRng(89);
    ctx.fillStyle = '#cfc7ba';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) {
      const v = 162 + Math.floor(rng() * 68);
      ctx.fillStyle = `rgb(${v + 4},${v},${v - 5})`;
      ctx.fillRect(rng() * 256, rng() * 256, 2 + rng() * 3, 2 + rng() * 3);
    }
    T.gravel = finishTex(c, { repeat: [3, 3] });
  }

  // Warm ribbed paper lantern texture (glowing amber core + delicate bamboo ribs)
  {
    const { c, ctx } = makeCanvas(128, 128);
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#f5c068');
    g.addColorStop(0.5, '#fff0be');
    g.addColorStop(1, '#e8a44c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(130, 74, 34, 0.36)';
    ctx.lineWidth = 2;
    for (let y = 12; y < 120; y += 12) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    }
    T.lanternRib = finishTex(c);
  }

  return T;
}
