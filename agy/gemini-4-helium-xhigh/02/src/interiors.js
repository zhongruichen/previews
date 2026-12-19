// Four monumental shared-1-voxel-grid interior spaces carrying the unified "折刃层甲" motif:
//   1. Bridge Command Hall:              136 W x 136 D x 64 H
//   2. Reactor Core Atrium:              260 W x 260 D x 260 H (with 4 rotating containment ring meshes)
//   3. Through-Hangar Bay (in flagship): 370 L x 104 W x 56 H  (with movable abstract gantry clamps)
//   4. Energy Ordnance Corridor:         360 L x 104 W x 72 H  (with gliding energy blocks, converging arms, aperture ring)
// Zero humans, zero humanoid robots — purely monumental architectural spacecraft concepts.

import { VoxelGrid, PAL } from './voxel.js';

// ---- 1. THE BRIDGE (136 W x 136 D x 64 H, local origin at center floor y=0) ----
export function buildBridge() {
  const g = new VoxelGrid();
  const HW = 68, HD = 68, H = 64;

  // Stepped amphitheater floor (low center well -> side raised command terraces!)
  for (let z = -HD; z <= HD; z++) {
    for (let x = -HW; x <= HW; x++) {
      const dist = Math.hypot(x, z - 8);
      const ax = Math.abs(x);
      let fy = 0;
      if (ax > 46) fy = 12;
      else if (ax > 30 && z < 44) fy = 6;
      else if (z < -36 && ax > 18) fy = 8;
      // Floor deck tile & glowing subtle guide inlays
      let fm = (Math.abs(x) % 16 === 0 || Math.abs(z) % 16 === 0) ? PAL.DARK_FRAME : PAL.DARK_DEEP;
      if (ax === 29 || ax === 45) fm = PAL.METAL_TRIM;
      if (dist > 22 && dist < 24 && z > -20) fm = PAL.CYAN_DIM;
      if (ax === 14 && z > 18 && z < 60 && z % 8 < 5) fm = PAL.AMBER_DIM;
      g._setRaw(x, fy, z, fm);
      // Fill riser walls cleanly so terraces look solid
      if (ax === 31 && fy === 6) g.box(x, 0, z, x, 6, z, PAL.DARK_FRAME);
      if (ax === 47 && fy === 12) g.box(x, 6, z, x, 12, z, PAL.HULL_MID);
      if (ax === 47 && z % 14 < 6 && fy === 12) g.box(x, 4, z, x, 5, z, PAL.AMBER_MID);
      // Sub-floor recess under dais
      if (dist > 16 && dist < 20 && fy === 0 && (Math.abs(x) % 6 < 2)) g._setRaw(x, 1, z, PAL.AMBER_DIM);
    }
  }

  // Rear & side towering faceted armor walls (forward z=+68 is wide open panoramic window!)
  for (let y = 0; y <= H; y++) {
    // Side walls curving slightly inward near ceiling
    const xIn = HW - Math.max(0, Math.floor((y - 36) * 0.55));
    for (let z = -HD; z <= HD; z++) {
      const isRib = ((z + 100) % 22) < 4;
      const m = isRib ? PAL.HULL_MID : ((y > 24 && y < 38) ? PAL.HULL_DARK_PANEL : PAL.DARK_FRAME);
      g.setSym(xIn, y, z, m);
      if (isRib) {
        g.box(xIn - 4, y, z, xIn - 1, y, z, PAL.DARK_DEEP, true);
        if (y % 18 === 12) g.setSym(xIn - 4, y, z, PAL.AMBER_MID);
      }
      // Subtle recessed observation strip & vermilion identity band on side walls
      if (y === 19 || y === 20) g.setSym(xIn - 1, y, z, PAL.ACCENT_RED);
      if (y === 34 && z % 16 < 10 && z < 48) g.setSym(xIn - 1, y, z, PAL.CYAN_MID);
    }
    // Rear bulkhead wall with grand recessed command entrance arch
    const zBack = -HD;
    const hwTop = HW - Math.max(0, Math.floor((y - 36) * 0.55));
    for (let x = -hwTop; x <= hwTop; x++) {
      if (Math.abs(x) < 16 && y > 8 && y < 30) continue; // recessed dark corridor opening
      g._setRaw(x, y, zBack, (Math.abs(x) % 20 < 4) ? PAL.HULL_MID : PAL.DARK_FRAME);
    }
  }
  // Recessed dark entry hall behind rear bulkhead
  g.hollowBox(-18, 6, -HD - 22, 18, 32, -HD, PAL.DARK_DEEP, 2);
  g.box(-10, 30, -HD - 20, 10, 31, -HD - 2, PAL.AMBER_MID);

  // Soaring vaulted overhead arch ribs spanning across entire 136-voxel width!
  for (const rz of [-48, -24, 0, 24, 48]) {
    for (let x = -60; x <= 60; x++) {
      const f = Math.abs(x) / 60;
      const ry = Math.round(H - 6 - f * f * 18);
      g.box(x, ry - 4, rz - 3, x, H, rz + 3, PAL.HULL_MID);
      g.box(x, ry - 6, rz - 2, x, ry - 4, rz + 2, PAL.DARK_FRAME);
      if (Math.abs(x) < 38 && Math.abs(x) % 10 < 5) {
        g._setRaw(x, ry - 6, rz, PAL.AMBER_MID);
      }
    }
  }
  // Ceiling dark coffered deck above ribs (open skylight strips near front)
  for (let z = -HD; z <= HD; z++) {
    for (let x = -54; x <= 54; x++) {
      const isBand = Math.abs(x) % 18 < 3 || z % 24 === 0;
      if (z > 40 && Math.abs(x) < 32 && Math.abs(x) > 8) continue; // glass skylight letting starlight in!
      g._setRaw(x, H, z, isBand ? PAL.DARK_FRAME : PAL.DARK_DEEP);
    }
  }

  // Grand Panoramic Forward Viewport Frame at z = +68 (open to live fleet outside!)
  // Heavy angled brow, thick armored sill, bifurcated diagonal cantilevered mullions!
  g.box(-HW, 0, HD - 4, HW, 11, HD + 2, PAL.HULL_MID);
  g.box(-HW, 11, HD - 6, HW, 13, HD + 3, PAL.ACCENT_RED); // bold identity chin stripe
  g.box(-HW, 53, HD - 5, HW, H, HD + 3, PAL.HULL_LIGHT);
  g.box(-HW, 50, HD - 7, HW, 53, HD + 3, PAL.DARK_FRAME);
  // Two grand bifurcated diagonal window piers echoing flagship silhouette
  g.beam(-28, 12, HD - 1, -20, 52, HD - 1, 2.5, PAL.DARK_FRAME, false);
  g.beam( 28, 12, HD - 1,  20, 52, HD - 1, 2.5, PAL.DARK_FRAME, false);
  g.beam(-52, 12, HD - 2, -46, 52, HD - 2, 2.2, PAL.METAL_DARK, false);
  g.beam( 52, 12, HD - 2,  46, 52, HD - 2, 2.2, PAL.METAL_DARK, false);
  // Overhead central split prow spine hanging slightly down into viewport crest
  g.box(-6, 46, HD - 10, 6, 54, HD + 2, PAL.HULL_MAIN);
  g.box(-2, 44, HD - 8, 2, 47, HD + 2, PAL.AMBER_MID);
  // Clean razor-open panoramic viewport (subtle thin tinted border strips only — ZERO stipple/blocking!)
  for (let x = -60; x <= 60; x++) {
    if (g.get(x, 14, HD) === 0) g._setRaw(x, 14, HD, PAL.GLASS_BLUE);
    if (g.get(x, 49, HD) === 0) g._setRaw(x, 49, HD, PAL.GLASS_BLUE);
  }

  // ---- Central Command Dais & Holographic Projector Well ----
  g.cylinder(0, 1, 6, 17, 0, 2, 'y', PAL.DARK_FRAME);
  g.cylinder(0, 3, 6, 15, 11, 2, 'y', PAL.HULL_MAIN);
  g.cylinder(0, 5, 6, 13, 0, 1, 'y', PAL.DARK_DEEP);
  g.cylinder(0, 6, 6, 12, 10, 0.5, 'y', PAL.CYAN_MID);
  // Stepped low projector core petals cradling the floating 3D fleet hologram
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + Math.PI * 0.25;
    const px = Math.round(Math.cos(a) * 14);
    const pz = Math.round(6 + Math.sin(a) * 14);
    g.box(px - 2, 2, pz - 2, px + 2, 9, pz + 2, PAL.METAL_DARK);
    g.set(px, 9, pz, PAL.AMBER_HOT);
  }
  // Forward command tactical pedestal
  g.box(-10, 1, 26, 10, 7, 34, PAL.HULL_MAIN);
  g.box(-9, 7, 27, 9, 9, 32, PAL.DARK_FRAME);
  g.box(-7, 9, 28, 7, 9, 30, PAL.CYAN_HOT);

  // ---- Multi-Tiered Console Monolith Arrays (flanking left & right + upper galleries!) ----
  const consolePanels = []; // world coords for luminous floating display overlays in vfx.js
  for (const side of [-1, 1]) {
    // Lower mid-terrace consoles (y=6 base, angled inward facing dais!)
    for (const cz of [-22, -4, 14, 32]) {
      const cx = side * 36;
      g.box(cx - 4, 6, cz - 5, cx + 4, 12, cz + 5, PAL.HULL_MAIN);
      g.box(cx - 3, 12, cz - 4, cx + 3, 14, cz + 4, PAL.DARK_FRAME);
      g._setRaw(cx - side * 2, 14, cz, PAL.CYAN_MID);
      g._setRaw(cx - side * 2, 14, cz + 2, PAL.AMBER_MID);
      consolePanels.push({ pos: [cx - side * 4.5, 21, cz], size: [11, 7], side });
    }
    // Upper amphitheater gallery consoles (y=12 base) + foreground tall sensor pillars!
    for (const cz of [-34, -12, 10, 32, 48]) {
      const cx = side * 54;
      g.box(cx - 5, 12, cz - 6, cx + 5, 19, cz + 6, PAL.HULL_MID);
      g.box(cx - 4, 19, cz - 5, cx + 4, 21, cz + 5, PAL.DARK_DEEP);
      g.box(cx - side * 3, 21, cz - 4, cx - side * 3, 22, cz + 4, PAL.CYAN_DIM);
      if (cz === 10 || cz === -34) {
        // Tall overhead flanking equipment monolith sweeping close to camera edges!
        g.box(cx - 2, 19, cz - 3, cx + 2, 44, cz + 3, PAL.DARK_FRAME);
        g.box(cx - side * 2, 24, cz - 1, cx - side * 2, 40, cz + 1, PAL.ACCENT_RED);
      }
      consolePanels.push({ pos: [cx - side * 6, 30, cz], size: [14, 9], side });
    }
  }
  // Overhead suspended wide tactical display arc framing upper center view
  consolePanels.push({ pos: [0, 40, 28], size: [34, 10], side: 0 });
  consolePanels.push({ pos: [-26, 36, 40], size: [18, 9], side: -0.6 });
  consolePanels.push({ pos: [ 26, 36, 40], size: [18, 9], side:  0.6 });

  return {
    mesh: g.buildMesh(),
    consolePanels,
    holoOrigin: [0, 18, 8],
  };
}

// ---- 2. REACTOR CORE ATRIUM (260 W x 260 D x 260 H, centered at 0,0,0) ----
export function buildReactorAtrium() {
  const g = new VoxelGrid();
  const R = 128; // inner wall octagonal radius (~256 wide!)
  const HH = 130; // height -130..+130 (260 tall!)

  // Fast clean outer octagonal enclosure using box segments along 8 directions
  const tierYs = [-104, -62, -20, 22, 64, 106];
  for (let y = -HH; y <= HH; y++) {
    const isBand = ((y + 200) % 42) < 5;
    const wallMat = isBand ? PAL.HULL_DARK_PANEL : PAL.DARK_DEEP;
    // Cardinal X/Z walls (leave subtle vertical glowing cooling conduits!)
    if (y % 2 === 0 || isBand) {
      g.box(-R, y, -70, -R + 3, y, 70, wallMat);
      g.box( R - 3, y, -70,  R, y, 70, wallMat);
      g.box(-70, y, -R,  70, y, -R + 3, wallMat);
      g.box(-70, y,  R - 3,  70, y,  R, wallMat);
    }
  }
  // 8 Monumental Vertical Corner Buttress Columns rising full 260-voxel height!
  const cols = [
    [-92, -92], [92, -92], [-92, 92], [92, 92],
    [-122, -48], [122, -48], [-122, 48], [122, 48],
    [-48, -122], [48, -122], [-48, 122], [48, 122],
  ];
  for (const [cx, cz] of cols) {
    g.box(cx - 7, -HH, cz - 7, cx + 7, HH, cz + 7, PAL.DARK_FRAME);
    g.box(cx - 5, -HH, cz - 5, cx + 5, HH, cz + 5, PAL.HULL_MID);
    for (const ty of tierYs) {
      g.box(cx - 9, ty - 3, cz - 9, cx + 9, ty + 4, cz + 9, PAL.HULL_LIGHT);
      g.box(cx - 9, ty + 4, cz - 9, cx + 9, ty + 6, cz + 9, PAL.ACCENT_RED);
    }
    // Glowing vertical conduit strips racing up every pillar (animated!)
    const sx = cx > 0 ? cx - 7 : cx + 7;
    const sz = cz > 0 ? cz - 7 : cz + 7;
    for (let y = -116; y <= 116; y++) {
      if (y % 4 < 3) {
        g._setRaw(sx, y, cz, PAL.CONDUIT_AMBER);
        g._setRaw(cx, y, sz, PAL.CONDUIT_AMBER);
      }
    }
  }

  // Deep illuminated abyssal floor pit & cavernous ceiling vault ribs
  g.cylinder(0, -HH, 0, R, 34, 4, 'y', PAL.DARK_DEEP);
  g.cylinder(0, -HH + 3, 0, 56, 36, 2, 'y', PAL.AMBER_DIM);
  g.cylinder(0, -HH + 2, 0, 34, 0, 2, 'y', PAL.AMBER_HOT);
  g.cylinder(0, HH - 3, 0, R, 38, 4, 'y', PAL.DARK_DEEP);
  g.cylinder(0, HH - 6, 0, 52, 38, 2, 'y', PAL.METAL_DARK);
  g.cylinder(0, HH - 5, 0, 38, 0, 2, 'y', PAL.ENERGY_GLASS_AMBER);

  // ---- 6 Towering Cantilevered Gallery Tiers (wide open air void between ring r=98..126 and core r=32!) ----
  for (let ti = 0; ti < tierYs.length; ti++) {
    const ty = tierYs[ti];
    const innerR = (ti % 2 === 0) ? 98 : 106; // alternating overhang depth for staggering silhouette!
    // Ring deck & underside armor collar
    g.cylinder(0, ty, 0, 126, innerR, 2, 'y', PAL.HULL_MID);
    g.cylinder(0, ty - 3, 0, 124, innerR + 4, 2, 'y', PAL.DARK_FRAME);
    g.cylinder(0, ty + 2, 0, innerR + 3, innerR, 1, 'y', ti === 2 || ti === 3 ? PAL.ACCENT_RED : PAL.METAL_TRIM);
    // Warm amber safety rim glow hugging underside of every gallery tier!
    for (let a = 0; a < 48; a++) {
      if (a % 3 === 2) continue;
      const th = (a / 48) * Math.PI * 2;
      const gx = Math.round(Math.cos(th) * (innerR + 1));
      const gz = Math.round(Math.sin(th) * (innerR + 1));
      g._setRaw(gx, ty - 2, gz, PAL.CONDUIT_AMBER);
    }
    // Truncated cantilevered inspection walkways extending boldly toward the void!
    for (let k = 0; k < 4; k++) {
      const th = k * Math.PI * 0.5 + (ti % 2) * (Math.PI * 0.25);
      const x0 = Math.round(Math.cos(th) * innerR), z0 = Math.round(Math.sin(th) * innerR);
      const x1 = Math.round(Math.cos(th) * (innerR - 20)), z1 = Math.round(Math.sin(th) * (innerR - 20));
      g.beam(x0, ty, z0, x1, ty, z1, 3.2, PAL.HULL_LIGHT);
      g.beam(x0, ty - 3, z0, x1, ty - 1, z1, 1.8, PAL.DARK_FRAME);
      g._setRaw(x1, ty + 1, z1, PAL.AMBER_HOT);
    }
  }

  // ---- 4 Pairs of Monumental Diagonal Buttress Struts plunging from walls to Core Mounts! ----
  for (let k = 0; k < 4; k++) {
    const th = k * Math.PI * 0.5 + Math.PI * 0.25;
    const cx = Math.cos(th), cz = Math.sin(th);
    // Lower plunging diagonal struts (-90 -> -34)
    g.beam(cx * 116, -96, cz * 116, cx * 40, -34, cz * 40, 4.5, PAL.HULL_MAIN);
    g.beam(cx * 116, -101, cz * 116, cx * 40, -39, cz * 40, 2.8, PAL.DARK_FRAME);
    g.beam(cx * 110, -90, cz * 110, cx * 40, -29, cz * 40, 0.9, PAL.CONDUIT_AMBER);
    // Upper soaring diagonal struts (+96 -> +36)
    g.beam(cx * 116, 98, cz * 116, cx * 40, 38, cz * 40, 4.5, PAL.HULL_MAIN);
    g.beam(cx * 116, 103, cz * 116, cx * 40, 43, cz * 40, 2.8, PAL.DARK_FRAME);
    g.beam(cx * 110, 92, cz * 110, cx * 40, 33, cz * 40, 0.9, PAL.CONDUIT_AMBER);
  }

  // ---- Central Reactor Core: Sculpted Bifurcated Exo-Cage + Glowing Lattice Column ----
  // Outer thick segmented armor collar rings top & bottom
  g.cylinder(0, -48, 0, 46, 26, 10, 'y', PAL.DARK_FRAME);
  g.cylinder(0, -40, 0, 42, 24, 4, 'y', PAL.HULL_LIGHT);
  g.cylinder(0, 48, 0, 46, 26, 10, 'y', PAL.DARK_FRAME);
  g.cylinder(0, 40, 0, 42, 24, 4, 'y', PAL.HULL_LIGHT);
  // 8 curving vertical exo-cage ribs cradling glowing plasma crystal heart
  for (let k = 0; k < 8; k++) {
    const th = (k / 8) * Math.PI * 2;
    const x = Math.cos(th), z = Math.sin(th);
    g.beam(x * 34, -124, z * 34, x * 40, -44, z * 40, 2.5, PAL.METAL_DARK);
    g.beam(x * 40, -44, z * 40, x * 32, 0, z * 32, 2.2, k % 2 === 0 ? PAL.HULL_LIGHT : PAL.DARK_FRAME);
    g.beam(x * 32, 0, z * 32, x * 40, 44, z * 40, 2.2, k % 2 === 0 ? PAL.HULL_LIGHT : PAL.DARK_FRAME);
    g.beam(x * 40, 44, z * 40, x * 34, 124, z * 34, 2.5, PAL.METAL_DARK);
    if (k % 2 === 0) g.beam(x * 30, -90, z * 30, x * 28, 90, z * 28, 0.9, PAL.CONDUIT_AMBER);
  }
  // Rich amber-gold lattice energy heart (keeps dark exo-cage & rotating containment rings razor-sharp!)
  for (let y = -110; y <= 110; y++) {
    const waist = 11 + Math.round(Math.cos(y * 0.032) * 7);
    if (y % 6 < 2) g.cylinder(0, y, 0, waist, 0, 1, 'y', Math.abs(y) < 34 ? PAL.AMBER_MID : PAL.AMBER_DIM);
    else if (y % 6 === 3) g.cylinder(0, y, 0, waist - 2, 0, 1, 'y', PAL.DARK_FRAME);
    // Translucent outer amber crystal sleeve (exact 1-voxel grid!)
    if (y % 6 === 0) g.cylinder(0, y, 0, waist + 5, waist + 2, 1, 'y', PAL.ENERGY_GLASS_AMBER);
  }

  // ---- 4 Independent Counter-Rotating Voxel Containment Rings! ----
  const buildRing = (rOut, rIn, h, teeth, accent) => {
    const rg = new VoxelGrid();
    rg.cylinder(0, 0, 0, rOut, rIn, h, 'y', PAL.DARK_FRAME);
    rg.cylinder(0, h + 1, 0, rOut - 2, rIn + 1, 1, 'y', accent ? PAL.ACCENT_RED : PAL.HULL_LIGHT);
    rg.cylinder(0, -h - 1, 0, rOut - 2, rIn + 1, 1, 'y', PAL.HULL_MID);
    for (let i = 0; i < teeth; i++) {
      const th = (i / teeth) * Math.PI * 2;
      const ox = Math.round(Math.cos(th) * (rOut + 4)), oz = Math.round(Math.sin(th) * (rOut + 4));
      rg.box(ox - 4, -h - 2, oz - 4, ox + 4, h + 2, oz + 4, PAL.METAL_TRIM);
      const ix = Math.round(Math.cos(th) * (rIn - 1)), iz = Math.round(Math.sin(th) * (rIn - 1));
      rg.box(ix - 2, -h + 1, iz - 2, ix + 2, h - 1, iz + 2, PAL.AMBER_HOT);
    }
    return rg.buildMesh();
  };

  return {
    mesh: g.buildMesh(),
    rings: [
      { mesh: buildRing(66, 54, 4, 12, true),  y: -12, tilt: [ 0.14,  0.00], speed:  0.34 },
      { mesh: buildRing(78, 66, 3, 16, false), y:  18, tilt: [-0.22,  0.10], speed: -0.24 },
      { mesh: buildRing(58, 48, 3,  8, false), y:  52, tilt: [ 0.08, -0.18], speed:  0.48 },
      { mesh: buildRing(72, 60, 4, 12, true),  y: -52, tilt: [-0.10,  0.15], speed: -0.30 },
    ],
  };
}

// ---- 3. THROUGH-HANGAR BAY DETAILS (370 L x 104 W x 56 H) ----
// Positioned EXACTLY inside the carved starboard wing pocket of the Flagship!
// Coordinates: x in [-150..-48], y in [-30..+24], z in [-208..+158]
export function buildHangarDetails() {
  const g = new VoxelGrid();
  const X0 = -148, X1 = -50; // center X = -99
  const CX = -99;
  const YF = -29, YC = 22;
  const Z0 = -206, Z1 = 156;

  // Floor runway deck guides & recessed drainage channels spanning full 362 voxels!
  for (let z = Z0; z <= Z1; z++) {
    // Central bright cyan launch rail & dashed amber taxi lanes
    if (z % 10 < 6) g.box(CX - 1, YF, z, CX + 1, YF, z, PAL.CYAN_MID);
    if (z % 14 < 8) {
      g._setRaw(CX - 22, YF, z, PAL.AMBER_MID);
      g._setRaw(CX + 22, YF, z, PAL.AMBER_MID);
    }
    // Low raised curb rails framing docking alcoves
    g.box(X0 + 18, YF, z, X0 + 20, YF + 1, z, PAL.DARK_FRAME);
    g.box(X1 - 20, YF, z, X1 - 18, YF + 1, z, PAL.DARK_FRAME);
    // Overhead ceiling light spines
    if (z % 12 < 8) {
      g._setRaw(CX - 14, YC, z, PAL.AMBER_MID);
      g._setRaw(CX + 14, YC, z, PAL.AMBER_MID);
    }
  }

  // 12 Terraced Docking Alcoves (6 along port wall x=-50, 6 along starboard wall x=-148)
  const bayZs = [-165, -112, -59, 6, 59, 112];
  const parkedBoats = [];
  for (const bz of bayZs) {
    for (const side of [-1, 1]) {
      const bxWall = side < 0 ? X0 + 2 : X1 - 2;
      const bIn = side < 0 ? X0 + 24 : X1 - 24;
      const xMin = Math.min(bxWall, bIn), xMax = Math.max(bxWall, bIn);
      // Heavy stepped alcove divider pillars
      for (const dz of [-22, 22]) {
        g.box(xMin, YF, bz + dz - 2, xMax, YC, bz + dz + 2, PAL.DARK_FRAME);
        g.box(bIn - 2, YF, bz + dz - 3, bIn + 2, YC - 8, bz + dz + 3, PAL.HULL_MID);
        g.box(bIn - 2, YF + 8, bz + dz - 3, bIn + 2, YF + 12, bz + dz + 3, PAL.ACCENT_RED);
        g._setRaw(bIn + (side < 0 ? 2 : -2), YF + 16, bz + dz, PAL.AMBER_HOT);
      }
      // Illuminated recessed repair back-wall & bay floor pad
      g.box(xMin, YF + 1, bz - 16, xMax, YF + 1, bz + 16, PAL.DARK_DEEP);
      g.box(bxWall - 1, YF + 6, bz - 12, bxWall + 1, YF + 18, bz + 12, PAL.DARK_DEEP);
      g.box(bxWall, YF + 12, bz - 8, bxWall, YF + 14, bz + 8, PAL.CYAN_DIM);
      // Record parked boat slot (alternate bays hold parked 26v craft!)
      if ((side < 0 && (bz === -165 || bz === -59 || bz === 59)) ||
          (side > 0 && (bz === -112 || bz === 6 || bz === 112))) {
        parkedBoats.push({
          pos: [side < 0 ? X0 + 18 : X1 - 18, YF + 6, bz],
          yaw: side < 0 ? -Math.PI * 0.35 : Math.PI * 0.35,
        });
      }
    }
  }

  // 5 Massive Overhead Spanning Gantry Cross-Bridges (framing vertical scale & rhythm!)
  const gantryZs = [-142, -78, -28, 36, 98];
  for (const gz of gantryZs) {
    g.box(X0 + 2, YC - 10, gz - 5, X1 - 2, YC, gz + 5, PAL.DARK_FRAME);
    g.box(X0 + 4, YC - 6, gz - 6, X1 - 4, YC - 2, gz + 6, PAL.HULL_LIGHT);
    g.box(CX - 28, YC - 10, gz - 6, CX + 28, YC - 8, gz + 6, PAL.ACCENT_RED);
    // Glowing gantry down-lights
    g.box(CX - 18, YC - 11, gz - 1, CX - 10, YC - 11, gz + 1, PAL.AMBER_HOT);
    g.box(CX + 10, YC - 11, gz - 1, CX + 18, YC - 11, gz + 1, PAL.AMBER_HOT);
  }

  // Mid-Depth Secondary Partition Portal Gate at z = -28 (divides hangar into grand near/far chambers!)
  g.box(X0 + 2, YF, -34, X0 + 28, YC, -22, PAL.HULL_MID);
  g.box(X1 - 28, YF, -34, X1 - 2, YC, -22, PAL.HULL_MID);
  g.box(X0 + 26, YF + 24, -36, X1 - 26, YC, -20, PAL.DARK_FRAME);
  g.box(CX - 18, YF + 24, -37, CX + 18, YF + 27, -19, PAL.ACCENT_RED);
  g.box(X0 + 28, YF, -35, X0 + 30, YF + 24, -21, PAL.AMBER_DIM);
  g.box(X1 - 30, YF, -35, X1 - 28, YF + 24, -21, PAL.AMBER_DIM);

  // Abstract non-humanoid movable maintenance clamp arms (pure stepped geometric calipers!)
  const buildGantryArm = () => {
    const ag = new VoxelGrid();
    ag.box(-2, 0, -2, 2, 16, 2, PAL.METAL_DARK);
    ag.box(-6, -2, -3, 6, 3, 3, PAL.HULL_LIGHT);
    ag.box(-6, -12, -2, -4, 0, 2, PAL.DARK_FRAME);
    ag.box( 4, -12, -2,  6, 0, 2, PAL.DARK_FRAME);
    ag._setRaw(-5, -12, 0, PAL.AMBER_HOT);
    ag._setRaw( 5, -12, 0, PAL.AMBER_HOT);
    return ag.buildMesh();
  };

  return {
    mesh: g.buildMesh(),
    armMesh: buildGantryArm(),
    armRails: [-142, -78, 36, 98].map((gz, i) => ({ z: gz, y: YC - 22, cx: CX, phase: i * 1.4 })),
    parkedBoats,
  };
}

// ---- 4. ENERGY ORDNANCE & CONDUIT CORRIDOR (360 L x 104 W x 72 H) ----
// Spinal weapon-feeding gallery receding cleanly toward a blazing concentric aperture chamber!
export function buildOrdnanceCorridor() {
  const g = new VoxelGrid();
  const HW = 52, HH = 36, Z0 = -180, Z1 = 180;

  // Floor & ceiling armored shell + continuous pulsing axial conduit busbars
  for (let z = Z0; z <= Z1; z++) {
    const isFrame = ((z + 240) % 44) < 8;
    // Wide open central lane (-22..+22) for energy slugs & camera flight!
    g.box(-HW, -HH, z, HW, -HH + 3, z, isFrame ? PAL.DARK_FRAME : PAL.DARK_DEEP);
    g.box(-HW,  HH - 3, z, HW,  HH, z, isFrame ? PAL.DARK_FRAME : PAL.DARK_DEEP);
    // Flanking heavy stepped magazine walls
    g.box(-HW, -HH, z, -HW + 6, HH, z, isFrame ? PAL.HULL_MID : PAL.DARK_FRAME);
    g.box( HW - 6, -HH, z, HW, HH, z, isFrame ? PAL.HULL_MID : PAL.DARK_FRAME);

    // Upper & lower glowing animated energy conduit rails (mat 11!)
    if (z % 4 < 3) {
      g.box(-14, -HH + 4, z, -12, -HH + 4, z, PAL.CONDUIT_AMBER);
      g.box( 12, -HH + 4, z,  14, -HH + 4, z, PAL.CONDUIT_AMBER);
      g.box(-14,  HH - 4, z, -12,  HH - 4, z, PAL.CONDUIT_AMBER);
      g.box( 12,  HH - 4, z,  14,  HH - 4, z, PAL.CONDUIT_AMBER);
      g.box(-2,  -HH + 4, z,   2, -HH + 4, z, PAL.CONDUIT_CYAN);
      g.box(-2,   HH - 4, z,   2,  HH - 4, z, PAL.CONDUIT_CYAN);
    }

    // 8 Massive Repeating Terraced Structural Frame Bays receding down the 360-voxel tunnel!
    if (isFrame) {
      const fz = ((z + 240) % 44);
      const deep = fz >= 2 && fz <= 5;
      // Heavy stepped pillars pinching inward to x = ±30 (dramatic parallax close to lens!)
      g.box(-HW + 6, -HH + 3, z, -30, HH - 3, z, deep ? PAL.HULL_LIGHT : PAL.DARK_FRAME);
      g.box( 30, -HH + 3, z,  HW - 6, HH - 3, z, deep ? PAL.HULL_LIGHT : PAL.DARK_FRAME);
      // Chamfered upper/lower shoulders
      g.box(-30,  HH - 14, z, -20, HH - 3, z, deep ? PAL.ACCENT_RED : PAL.METAL_DARK);
      g.box( 20,  HH - 14, z,  30, HH - 3, z, deep ? PAL.ACCENT_RED : PAL.METAL_DARK);
      g.box(-30, -HH + 3, z, -20, -HH + 14, z, PAL.METAL_DARK);
      g.box( 20, -HH + 3, z,  30, -HH + 14, z, PAL.METAL_DARK);
      if (fz === 3 || fz === 4) {
        g.setSym(30, 0, z, PAL.AMBER_HOT);
        g.setSym(30, 14, z, PAL.AMBER_MID);
        g.setSym(30, -14, z, PAL.AMBER_MID);
      }
    } else if (((z + 240) % 44) > 16 && ((z + 240) % 44) < 34) {
      // Tall flanking vertical weapon-charge magazine columns & glowing translucent crystals!
      g.box(-46, -24, z, -36, 24, z, PAL.METAL_DARK);
      g.box( 36, -24, z,  46, 24, z, PAL.METAL_DARK);
      g.box(-35, -18, z, -34, 18, z, PAL.ENERGY_GLASS_AMBER);
      g.box( 34, -18, z,  35, 18, z, PAL.ENERGY_GLASS_AMBER);
    }
  }

  // Far Blazing Discharge Aperture Chamber Wall at z = +180 (focal target!)
  for (let y = -HH; y <= HH; y++) {
    for (let x = -HW; x <= HW; x++) {
      const d = Math.hypot(x, y);
      if (d < 24) continue;
      g._setRaw(x, y, Z1, d < 32 ? PAL.METAL_TRIM : PAL.DARK_FRAME);
    }
  }
  g.cylinder(0, 0, Z1 + 14, 28, 22, 16, 'z', PAL.DARK_DEEP);
  g.cylinder(0, 0, Z1 + 26, 24, 0, 4, 'z', PAL.WHITE_HOT);
  g.cylinder(0, 0, Z1 + 18, 25, 14, 4, 'z', PAL.AMBER_HOT);

  // Rear dark bulkhead wall closing corridor behind camera
  g.box(-HW, -HH, Z0 - 2, HW, HH, Z0, PAL.DARK_DEEP);

  // Dynamic Sub-Meshes:
  // 1. Gliding Energy Charge Block (translucent amber crystal inside dark frame cradle!)
  const bg = new VoxelGrid();
  bg.hollowBox(-6, -6, -12, 6, 6, 12, PAL.METAL_DARK, 1);
  bg.box(-5, -5, -10, 5, 5, 10, PAL.ENERGY_GLASS_AMBER);
  bg.box(-3, -3, -8, 3, 3, 8, PAL.AMBER_HOT);
  bg.box(-7, -2, -6, 7, 2, 6, PAL.DARK_FRAME);
  const blockMesh = bg.buildMesh();

  // 2. Abstract Converging Clamping Shutter Arm (paired non-humanoid stepped bracket)
  const armG = new VoxelGrid();
  armG.box(0, -18, -5, 16, 18, 5, PAL.DARK_FRAME);
  armG.box(0, -14, -4, 10, 14, 4, PAL.HULL_LIGHT);
  armG.box(0, -6, -3, 3, 6, 3, PAL.AMBER_HOT);
  armG.box(6, 12, -6, 14, 16, 6, PAL.ACCENT_RED);
  armG.box(6, -16, -6, 14, -12, 6, PAL.ACCENT_RED);
  const clampMesh = armG.buildMesh();

  // 3. Far Rotating Discharge Aperture Iris Ring
  const irisG = new VoxelGrid();
  irisG.cylinder(0, 0, 0, 34, 24, 3, 'z', PAL.METAL_DARK);
  for (let i = 0; i < 12; i++) {
    const th = (i / 12) * Math.PI * 2;
    const x = Math.round(Math.cos(th) * 28), y = Math.round(Math.sin(th) * 28);
    irisG.box(x - 3, y - 3, -4, x + 3, y + 3, 4, PAL.HULL_LIGHT);
    const ix = Math.round(Math.cos(th) * 23), iy = Math.round(Math.sin(th) * 23);
    irisG.box(ix - 2, iy - 2, -2, ix + 2, iy + 2, 2, PAL.AMBER_HOT);
  }
  const irisMesh = irisG.buildMesh();

  return {
    mesh: g.buildMesh(),
    blockMesh,
    clampMesh,
    irisMesh,
    clampZs: [-110, -22, 66, 134],
  };
}
