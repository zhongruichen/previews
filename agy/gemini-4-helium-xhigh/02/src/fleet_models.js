// Procedural shared-1-voxel-grid ship & weapon builders.
// All ships use the unified "折刃层甲" (Stepped Cleaved-Fin / Terraced Bifurcation) motif:
//   - Twin forward-swept split prows flanking recessed axial trenches
//   - Overlapping terraced ceramic-titanium armor plates (quiet broad faces + concentrated detail at breaks)
//   - Cool deep indigo-slate substructure visible in grooves & ribs
//   - Muted vermilion-oxide accent bands along leading shoulders & hangar/missile gates
//   - Solar amber propulsion / weapon cores; glacial cyan sensor/bridge accents
//
// Shared coordinate convention: +Z forward (bow), -Z aft (stern), +Y up, -X starboard, +X port.

import { VoxelGrid, PAL } from './voxel.js';
import { hash3 } from './math.js';

function panelTone(x, y, z, primary = PAL.HULL_MAIN) {
  // Architectural longitudinal strakes & hull plating bands (zero noisy camo patches!)
  const strake = Math.floor(z / 42);
  const tier = Math.floor(y / 14);
  const h = hash3(0, tier, strake, 701);
  if (h < 0.18) return PAL.HULL_MID;
  if (h < 0.30) return PAL.HULL_LIGHT;
  return primary;
}

// Flagship: "天棱" Skyridge-class Sovereign Dreadnought
// Length: 1,100 voxels (z = -550..+550)
// Width:  ~336 voxels (x = -168..+168)
// Height: ~186 voxels (y = -74..+112)
// Features:
//   - Giant bifurcated bow mandibles + recessed axial canyon housing the colossal Spinal Beam Main Cannon
//   - Terraced overlapping shoulder carapace plates, longitudinal cooling canyons, exposed dark truss ribs
//   - Sculpted stepped ventral keel & belly ribs
//   - Carved real 370-voxel-long starboard Through-Hangar opening (x in [-156..-50], z in [-210..+160])
//   - Hollow recessed dorsal citadel window slot aligned for the Bridge interior
//   - Retreating tiered stern cowls with 6 colossal deep-throat thrusters + 4 maneuvering vents
export function buildFlagship() {
  const g = new VoxelGrid();

  // ---- 1. CENTRAL ARMOURED SPINE & INNER HULL CORE (z = -520..+290) ----
  // Thick hollow central keel extending forward into the spinal cannon root.
  for (let z = -520; z <= 290; z++) {
    const fBow = z > 100 ? (z - 100) / 190 : 0;
    const fStern = z < -310 ? (-310 - z) / 210 : 0;

    // Width & height modulation along length (clear dramatic waist & broad midship shoulder!)
    let hw = 78;
    let yTop = 44;
    let yBot = -46;

    if (z > 100) {
      hw = Math.round(78 - fBow * 14);
      yTop = Math.round(44 - fBow * 12);
      yBot = Math.round(-46 + fBow * 14);
    } else if (z > -180) {
      // Broad muscular midship
      hw = 82 - Math.round(Math.abs(z + 40) * 0.04);
      yTop = 46;
      yBot = -50;
    } else if (z > -310) {
      // Slight sculpted waist before broad stern cowl
      const w = Math.sin(((z + 310) / 130) * Math.PI);
      hw = Math.round(80 + w * 14);
      yTop = Math.round(44 + w * 6);
      yBot = Math.round(-46 - w * 4);
    } else {
      // Retreating stern block
      hw = Math.round(92 - fStern * 16);
      yTop = Math.round(48 - fStern * 12);
      yBot = Math.round(-48 + fStern * 10);
    }

    const chamfer = 12 + Math.round((Math.abs(z) % 80 < 6) ? 2 : 0);

    // Inner dark substructure core every 2nd Z or solid shell walls (fast & hollow!)
    const isBand = ((z + 600) % 44) < 5;
    const matShell = isBand ? PAL.DARK_FRAME : panelTone(0, 0, z, PAL.HULL_MAIN);

    // Build hollow octagonal core cross-section (stepped thicker at outer skin)
    // Skip right-hand (starboard -X) outer wall inside hangar cavity z in [-210..+160]!
    const inHangarZ = z >= -210 && z <= 160;
    for (let y = yBot; y <= yTop; y++) {
      const dTop = yTop - y, dBot = y - yBot;
      const yCh = Math.min(dTop, dBot);
      const maxX = yCh < chamfer ? hw - (chamfer - yCh) : hw;
      const isEdgeY = dTop < 3 || dBot < 3;

      // Port side (+X)
      const portStart = isEdgeY ? 0 : Math.max(0, maxX - 3);
      for (let x = portStart; x <= maxX; x++) {
        let m = (dTop < 2 && x < 24 && z > -280 && z < 100) ? PAL.HULL_LIGHT : matShell;
        if (isBand && x >= maxX - 2 && !isEdgeY) m = PAL.DARK_DEEP;
        if (dBot < 2 && x < 18) m = PAL.DARK_FRAME;
        g._setRaw(x, y, z, m);
      }

      // Starboard side (-X): solid backbone stopping at x = -46 along hangar cavity so interior tunnel stays 100% hollow!
      const stLimit = inHangarZ ? Math.min(maxX, 46) : maxX;
      const stStart = isEdgeY ? 0 : Math.max(0, stLimit - 3);
      for (let x = stStart; x <= stLimit; x++) {
        let m = (inHangarZ && x >= stLimit - 2) ? PAL.DARK_FRAME : matShell;
        if (dTop < 2 && x < 24 && z > -280 && z < 100) m = PAL.HULL_LIGHT;
        if (isBand && x >= stLimit - 2 && !isEdgeY) m = PAL.DARK_DEEP;
        g._setRaw(-x, y, z, m);
      }
    }

    // Ventral spine ridge & stepped keel ribs (dramatic underside architecture!)
    const keelDrop = Math.round(16 + (z > -260 && z < 160 ? 10 : 0) - fStern * 12 - fBow * 10);
    const keelW = Math.round(24 - fBow * 8);
    if (keelDrop > 3) {
      const kMat = (z % 28 === 0 || Math.abs(z % 28) < 4) ? PAL.DARK_FRAME : PAL.HULL_MID;
      g.box(-keelW, yBot - keelDrop, z, keelW, yBot, z, kMat);
      // Outer recessed keel blade trim
      if (z % 18 < 6 && z > -340 && z < 200) {
        g.box(keelW - 3, yBot - keelDrop + 2, z, keelW + 4, yBot - 2, z, PAL.DARK_DEEP, true);
      }
      // Subtle ventral amber docking strip
      if (z > -240 && z < 180 && z % 26 < 10) {
        g._setRaw(0, yBot - keelDrop, z, PAL.AMBER_MID);
      }
    }

    // Dorsal armor spine terrace + dark expansion trenches
    if (z > -320 && z < 240) {
      const spW = Math.round(38 - (z > 100 ? (z - 100) * 0.1 : 0));
      const spH = yTop + ((z > -160 && z < 120) ? 10 : 6);
      const tMat = ((z + 500) % 60 < 8) ? PAL.DARK_FRAME : PAL.HULL_LIGHT;
      g.box(10, yTop, z, spW, spH, z, tMat, true);
      // Central recessed spine trench with dark grating & glowing seams
      g.box(-9, yTop, z, 9, yTop + 3, z, PAL.DARK_DEEP);
      if (z % 34 < 8) {
        g._setRaw(-10, yTop + 2, z, PAL.AMBER_MID);
        g._setRaw(10, yTop + 2, z, PAL.AMBER_MID);
      }
    }
  }

  // ---- 2. BIFURCATED TWIN-PROW MANDIBLES (z = +200..+550) ----
  // Iconic massive split bow framing the open central canyon and spinal cannon!
  for (let z = 190; z <= 550; z++) {
    const f = (z - 190) / 360; // 0 -> 1 tip
    // Sharp chisel-bevel nose taper on final 38 voxels (no blunt flat slab end-cap!)
    const tipF = z > 512 ? (z - 512) / 38 : 0;
    const xInner = Math.round(28 + Math.sin(f * Math.PI * 0.9) * 14 + tipF * 6);
    const xOuter = Math.round(126 - Math.pow(f, 1.35) * 62 + Math.sin(f * Math.PI * 2.2) * 8 - tipF * tipF * 18);
    const yTop = Math.round(42 - f * 26 + (f < 0.25 ? (0.25 - f) * 28 : 0) - tipF * 9);
    const yBot = Math.round(-40 + f * 28 + tipF * 7);
    const stepOff = Math.round(Math.max(0, 12 - f * 8));

    const isBulk = ((z - 190) % 44) < 3;
    const isBand = (z >= 360 && z <= 394) || (z >= 472 && z <= 488);
    const isGap = (z >= 310 && z <= 345) || (z >= 420 && z <= 442); // dramatic through-notch vents!

    for (let y = yBot; y <= yTop; y++) {
      const dT = yTop - y, dB = y - yBot;
      const ch = Math.min(dT, dB);
      const localOuter = ch < 6 ? xOuter - (6 - ch) * 2 : xOuter;
      const localInner = ch < 4 ? xInner + (4 - ch) : xInner;
      if (localOuter <= localInner) continue;

      const shellY = dT < 3 || dB < 3;
      for (let x = localInner; x <= localOuter; x++) {
        const edgeX = x < localInner + 3 || x > localOuter - 3;
        if (!shellY && !edgeX && !isBulk) continue;
        // Cut vertical ventilation notch cleanly through mid-blade!
        if (isGap && Math.abs(y) < 10 && x > localInner + 8 && x < localOuter - 6) continue;

        let mat = panelTone(x, y, z, PAL.HULL_LIGHT);
        if (z > 542 && Math.abs(y) < 2) mat = PAL.AMBER_MID; // crisp recessed nose beacon line
        else if (z > 536) mat = PAL.METAL_DARK;
        else if (x < localInner + 3 && !shellY) mat = PAL.DARK_FRAME; // dark inner canyon walls!
        else if (dB < 3) mat = PAL.HULL_COOL;
        else if (isBand && dT < 4 && x > localInner + 4) mat = PAL.ACCENT_RED;
        else if (isBulk) mat = PAL.METAL_DARK;
        g.setSym(x, y, z, mat);
      }
    }

    // Upper terraced overlapping prow carapace plate (clean solid accent bands!)
    if (z >= 210 && z <= 495) {
      const pf = (z - 210) / 285;
      const px0 = xInner + 6;
      const px1 = Math.round(xOuter + stepOff - pf * 14);
      const py0 = yTop + 1;
      const py1 = yTop + Math.round(13 - pf * 9);
      const isPlateRed = z >= 360 && z <= 394;
      const plateMat = isPlateRed ? PAL.ACCENT_RED : ((z >= 290 && z <= 300) ? PAL.DARK_FRAME : PAL.HULL_CREAM);
      if (px1 > px0 && py1 >= py0) {
        g.box(px0, py0, z, px1, py1, z, plateMat, true);
        if (z % 24 < 16 && !isPlateRed) g.box(px0 + 2, yTop, z, px1 - 4, yTop, z, PAL.DARK_DEEP, true);
      }
    }

    // Lower forward-swept jaw fin under each mandible
    if (z >= 230 && z <= 480) {
      const lf = (z - 230) / 250;
      const lx0 = xInner + 4;
      const lx1 = Math.round(xOuter - 10 - lf * 10);
      const ly0 = yBot - Math.round(11 - lf * 8);
      if (lx1 > lx0) {
        g.box(lx0, ly0, z, lx1, yBot - 1, z, (z % 30 < 5) ? PAL.DARK_FRAME : PAL.HULL_MID, true);
      }
    }

    // Glowing recessed inner-canyon sensor/capacitor rails flanking the spinal cannon!
    if (z >= 260 && z <= 520 && z % 12 < 8) {
      g.setSym(xInner + 1, 0, z, PAL.AMBER_MID);
      g.setSym(xInner + 1, -1, z, PAL.AMBER_DIM);
    }
    // Cross-bracing armored arch ribs spanning over far-back root of bow canyon
    if (z === 248 || z === 292) {
      g.box(-xInner, yTop - 6, z, xInner, yTop + 4, z + 6, PAL.METAL_DARK);
      g.box(-xInner, yTop + 4, z, xInner, yTop + 7, z + 6, PAL.HULL_MAIN);
    }
  }

  // Twin vertical razor prow fin-blades rising subtly at the tips of the split bow
  for (let z = 395; z <= 548; z++) {
    const f = (z - 395) / 153;
    const h = Math.round(Math.sin(f * Math.PI) * 18);
    const fx = Math.round(48 + (1 - f) * 16);
    if (h > 1) {
      g.box(fx, 10, z, fx + 4, 12 + h, z, f > 0.72 ? PAL.ACCENT_RED : PAL.HULL_MAIN, true);
      g.setSym(fx + 2, 12 + h, z, PAL.METAL_BRIGHT);
    }
  }

  // ---- 3. COLOSSAL SPINAL BEAM MAIN CANNON (z = +110..+505) ----
  // Occupies the largest weapon volume on the flagship!
  // Stepped heavy breech housing -> twin magnetic rail barrels -> deep glowing charge cavity -> open caliper muzzle
  g.box(-26, -24, 110, 26, 26, 226, PAL.DARK_FRAME);
  g.box(-22, -20, 116, 22, 28, 220, PAL.METAL_DARK);
  g.hollowBox(-24, -18, 124, 24, 24, 232, PAL.HULL_MID, 3);
  g.box(-14, 25, 130, 14, 34, 210, PAL.ACCENT_RED); // bold breech crest stripe

  // Parallel giant upper/lower & left/right magnetic accelerator rails extending to z=505
  for (let z = 200; z <= 505; z++) {
    const f = (z - 200) / 305;
    const flare = z > 460 ? (z - 460) * 0.25 : 0; // open caliper muzzle!
    const collar = ((z - 200) % 44) < 8;
    const railX = Math.round(11 + flare);
    const railY = Math.round(10 + flare * 0.5);

    // Quad accelerator rails framing open glowing barrel core
    g.box(railX - 4, -railY - 3, z, railX + 5, -railY + 3, z, collar ? PAL.METAL_BRIGHT : PAL.METAL_DARK, true);
    g.box(railX - 4,  railY - 3, z, railX + 5,  railY + 3, z, collar ? PAL.METAL_BRIGHT : PAL.METAL_DARK, true);
    if (collar) {
      // Heavy ribbed magnetic clamp collars circling the gun barrel
      g.hollowBox(-railX - 8, -railY - 6, z, railX + 8, railY + 6, z, PAL.HULL_DARK_PANEL, 2);
      g.box(-railX - 9, -2, z, railX + 9, 2, z, PAL.DARK_DEEP);
      g.setSym(railX + 8, railY + 4, z, PAL.AMBER_MID);
    }

    // Dynamic animated charge slots (mat 9 -> sweeps incandescent amber breech->muzzle!)
    if (z % 6 < 4) {
      g.setSym(railX - 3, 0, z, PAL.CANNON_SLOT);
      g.setSym(railX - 3, 1, z, PAL.CANNON_SLOT);
      g.setSym(railX - 3, -1, z, PAL.CANNON_SLOT);
      g.box(-3, railY - 1, z, 3, railY - 1, z, PAL.CANNON_SLOT);
      g.box(-3, -railY + 1, z, 3, -railY + 1, z, PAL.CANNON_SLOT);
    }
    // Clear dark aperture cavity inside barrel with hot glowing emitter core deep at z=320..360
    if (z >= 300 && z <= 345) {
      g.box(-5, -5, z, 5, 5, z, PAL.AMBER_HOT);
    }
  }
  // Armored side cowlings gripping breech
  for (let z = 180; z <= 310; z++) {
    g.box(20, -14, z, 28, 16, z, (z % 24 < 6) ? PAL.DARK_FRAME : PAL.HULL_MAIN, true);
  }

  // ---- 4. BROAD TERRACED OUTRIGGER WINGS / SHOULDER SPONSONS (x = ±92..±168, z = -340..+240) ----
  // Separated from core by deep longitudinal cooling canyons & diagonal structural ribs!
  // On starboard (-X), forms the cavernous 370-voxel-long THROUGH-HANGAR shell!
  for (let z = -340; z <= 240; z++) {
    const f = (z + 340) / 580; // 0 aft -> 1 fwd
    const wCurve = Math.sin(Math.pow(f, 0.82) * Math.PI);
    const xOut = Math.round(112 + wCurve * 56);
    const xIn = (z >= -210 && z <= 160) ? 104 : 96; // outer wall starts outside core, leaving deep canyon!
    const yT = Math.round(28 + wCurve * 16);
    const yB = Math.round(-36 - wCurve * 10);
    const isRib = ((z + 400) % 42) < 6;
    const isAccent = (z >= 100 && z <= 145) || (z >= -240 && z <= -214);

    // Port Wing (+X): solid thick armored terrace wing with hollow internal cooling bays & glowing vents
    g.box(xIn, yT - 3, z, xOut, yT, z, isAccent ? PAL.ACCENT_RED : panelTone(120, yT, z, PAL.HULL_MAIN));
    g.box(xIn, yB, z, xOut, yB + 3, z, isRib ? PAL.DARK_FRAME : PAL.HULL_COOL);
    g.box(xOut - 5, yB, z, xOut, yT, z, isRib ? PAL.DARK_DEEP : panelTone(xOut, 0, z, PAL.HULL_MID));
    g.box(xIn, yB, z, xIn + 3, yT, z, PAL.DARK_FRAME);

    // Upper stepped armor layer hovering over port shoulder
    if (z > -220 && z < 160) {
      const shW = Math.round(wCurve * 34);
      g.box(xIn + 8, yT + 4, z, xIn + 14 + shW, yT + 9, z, (z % 48 < 10) ? PAL.DARK_FRAME : PAL.HULL_LIGHT);
      // Connecting vertical pillars creating shadow trench under raised plate
      if (isRib) g.box(xIn + 10, yT, z, xIn + 16 + shW * 0.5, yT + 4, z, PAL.METAL_DARK);
    }

    // Port glowing recessed cooling slit vents
    if (z > -240 && z < 140 && Math.abs(z) % 28 < 12) {
      g._setRaw(xOut, 0, z, PAL.AMBER_MID);
      g._setRaw(xOut, -1, z, PAL.AMBER_DIM);
    }

    // Transverse heavy truss bridges crossing Port cooling canyon (between core x=82 and wing x=96)
    if (isRib && z > -290 && z < 190) {
      g.box(74, -18, z, xIn + 2, 18, z, PAL.DARK_FRAME);
      g.box(76, 16, z, xIn + 2, 22, z, PAL.METAL_TRIM);
      g.box(76, -24, z, xIn + 2, -18, z, PAL.METAL_DARK);
    } else if (z > -260 && z < 180 && z % 30 < 8) {
      // Glowing deep trench light deep inside canyon
      g._setRaw(88, 0, z, PAL.AMBER_DIM);
    }

    // Starboard Wing (-X): FORMS THE ACTUAL EXTERIOR SHELL OF THE 370-VOXEL THROUGH-HANGAR!
    // Open front launch mouth at z=+160 and open rear recovery gate at z=-210!
    const inHangar = z >= -210 && z <= 160;
    if (inHangar) {
      const sbOut = Math.max(154, xOut);
      // Wide cavernous roof & floor spanning x = -46 .. -sbOut!
      g.box(-sbOut, yT - 5, z, -46, yT, z, isAccent ? PAL.ACCENT_RED : panelTone(-120, yT, z, PAL.HULL_MAIN));
      g.box(-sbOut, yB, z, -46, yB + 5, z, isRib ? PAL.DARK_FRAME : PAL.HULL_COOL);
      // Outer starboard armored wall with dramatic recessed slit viewports!
      const isViewport = ((z + 200) % 58) > 16 && ((z + 200) % 58) < 42;
      if (isViewport) {
        g.box(-sbOut, yB, z, -sbOut + 4, -10, z, PAL.HULL_MID);
        g.box(-sbOut, 10, z, -sbOut + 4, yT, z, PAL.HULL_MID);
        // Dark pillar frame every 12 voxels along window slot so real bay glows visibly from outside!
        if (z % 12 < 3) g.box(-sbOut, -10, z, -sbOut + 3, 10, z, PAL.DARK_FRAME);
      } else {
        g.box(-sbOut, yB, z, -sbOut + 5, yT, z, isRib ? PAL.DARK_DEEP : panelTone(-sbOut, 0, z, PAL.HULL_MID));
      }
      // Upper raised starboard shoulder carapace (matching silhouette with port side!)
      if (z > -200 && z < 150) {
        const shW = Math.round(wCurve * 34);
        g.box(-xIn - 14 - shW, yT + 4, z, -xIn - 8, yT + 9, z, (z % 48 < 10) ? PAL.DARK_FRAME : PAL.HULL_LIGHT);
        if (isRib) g.box(-xIn - 16 - shW * 0.5, yT, z, -xIn - 10, yT + 4, z, PAL.METAL_DARK);
      }
      // Glowing amber hangar exterior approach beacon strips at both gates
      if (z >= 148 || z <= -198) {
        g._setRaw(-sbOut, -12, z, PAL.AMBER_HOT);
        g._setRaw(-sbOut, 12, z, PAL.AMBER_HOT);
      }
    } else {
      // Fore/aft wing fairings flanking the hangar mouths
      g.box(-xOut, yT - 3, z, -xIn, yT, z, isAccent ? PAL.ACCENT_RED : panelTone(-120, yT, z, PAL.HULL_MAIN));
      g.box(-xOut, yB, z, -xIn, yB + 3, z, isRib ? PAL.DARK_FRAME : PAL.HULL_COOL);
      g.box(-xOut, yB, z, -xOut + 5, yT, z, isRib ? PAL.DARK_DEEP : panelTone(-xOut, 0, z, PAL.HULL_MID));
      if (isRib && z > -290 && z < 210) {
        g.box(-xIn - 2, -18, z, -74, 18, z, PAL.DARK_FRAME);
      }
    }
  }

  // Hangar entrance & exit giant terraced portal frames (flanking x=-152..-46 at z=+160 and z=-210)
  for (const gz of [-210, 160]) {
    const dir = gz > 0 ? 1 : -1;
    for (let s = 0; s < 3; s++) {
      const z = gz + dir * s * 4;
      g.box(-148, 22 + s * 2, z, -46, 28 + s * 3, z + 2, s === 1 ? PAL.ACCENT_RED : PAL.METAL_DARK);
      g.box(-148, -34 - s * 2, z, -46, -28 - s * 2, z + 2, PAL.DARK_FRAME);
      g.box(-146, -28, z, -138, 22, z + 2, PAL.METAL_TRIM);
    }
    // High-visibility cyan approach guide strip lines running onto hangar lip!
    for (let i = 0; i < 6; i++) {
      const lx = -130 + i * 14;
      g.box(lx, -27, gz + dir * 2, lx + 4, -27, gz + dir * 10, PAL.CYAN_MID);
      g.box(lx, 21, gz + dir * 2, lx + 4, 21, gz + dir * 10, PAL.AMBER_MID);
    }
  }

  // ---- 5. DORSAL CITADEL & BRIDGE SUPERSTRUCTURE (z = -180..+178, y = +46..+112) ----
  // Stepped armored ziggurat crowning the flagship; hollow front window slot mirrors the real Bridge interior!
  for (let z = -180; z <= 178; z++) {
    const f = (z + 180) / 358;
    const hw = Math.round(58 - Math.pow(Math.max(0, (z - 40) / 140), 1.4) * 14 - Math.pow(Math.max(0, (-z - 20) / 160), 1.3) * 16);
    const yBase = 46;
    const yTop = Math.round(92 + (z > -40 && z < 140 ? 18 : Math.sin(f * Math.PI) * 12));
    const isSteppedRib = (z % 28 === 0 || (z + 280) % 28 < 4);

    if (z >= 150 && z <= 178) {
      // Forward panoramic command bridge face — wide armored brow + recessed glowing cyan viewport band!
      g.box(-hw, yBase, z, hw, 68, z, PAL.HULL_MAIN);
      g.box(-hw, 88, z, hw, yTop, z, PAL.HULL_LIGHT);
      if (z === 168) {
        // Recessed towering panoramic window slot
        g.box(-hw + 10, 69, z, hw - 10, 87, z, PAL.GLASS_BLUE);
        // Bifurcated window mullions matching Bridge interior
        g.box(-20, 68, z, -17, 88, z, PAL.DARK_FRAME);
        g.box(17, 68, z, 20, 88, z, PAL.DARK_FRAME);
        g.box(-3, 76, z, 3, 88, z, PAL.METAL_DARK);
        g.box(-hw + 6, 89, z + 2, hw - 6, 92, z + 6, PAL.HULL_CREAM); // sharp visor eyebrow
        g.box(-hw + 6, 65, z + 2, hw - 6, 68, z + 5, PAL.ACCENT_RED); // accent chin strip
      }
      g.box(hw - 6, 68, z, hw, 88, z, PAL.DARK_FRAME, true);
    } else {
      // Tiered ziggurat citadel shell
      g.hollowBox(-hw, yBase, z, hw, yTop, z, isSteppedRib ? PAL.DARK_FRAME : panelTone(0, yTop, z, PAL.HULL_MAIN), 3);
      // Quiet broad angled cheek terrace
      if (z > -120 && z < 130) {
        g.box(hw - 2, yBase + 4, z, hw + 10, yBase + 16, z, isSteppedRib ? PAL.DARK_DEEP : PAL.HULL_MID, true);
      }
      // Subtle cyan interior observation slits along citadel flanks
      if (z > 20 && z < 140 && z % 16 < 8) {
        g.setSym(hw, 74, z, PAL.CYAN_MID);
        g.setSym(hw, 75, z, PAL.CYAN_DIM);
      }
    }
  }
  // Swept-aft twin dorsal sensor/antenna fins crowning citadel (clean non-overlapping blades!)
  for (let i = 0; i < 42; i++) {
    const z = -50 - i * 2;
    const h = 110 + i * 1.1;
    const w = 16 + Math.floor(i * 0.22);
    g.box(w, 96, z, w + 4, Math.round(h), z + 1, i > 28 ? PAL.ACCENT_RED : PAL.HULL_LIGHT, true);
    g.box(w + 1, 96, z - 1, w + 3, Math.round(h) - 2, z - 1, PAL.METAL_DARK, true);
  }
  g.box(-6, 108, -28, 6, 128, 12, PAL.DARK_FRAME);
  g.box(-2, 128, -20, 2, 142, 4, PAL.METAL_TRIM);
  g.setSym(1, 142, -8, PAL.AMBER_HOT);

  // ---- 6. RETREATING TIERED STERN COWL & 6 COLOSSAL THRUSTER NOZZLES (z = -550..-300) ----
  const nozzles = [
    // 2 Primary mammoth center-flank nozzles
    { x: -46, y: 0, z: -538, rOuter: 27, rInner: 21, depth: 56 },
    { x:  46, y: 0, z: -538, rOuter: 27, rInner: 21, depth: 56 },
    // 4 Flanking secondary main nozzles
    { x: -96, y: 12, z: -486, rOuter: 18, rInner: 13, depth: 44 },
    { x:  96, y: 12, z: -486, rOuter: 18, rInner: 13, depth: 44 },
    { x: -92, y: -18, z: -474, rOuter: 16, rInner: 11, depth: 40 },
    { x:  92, y: -18, z: -474, rOuter: 16, rInner: 11, depth: 40 },
    // 4 Trim vernier vents
    { x: -24, y: 32, z: -514, rOuter: 9, rInner: 6, depth: 24 },
    { x:  24, y: 32, z: -514, rOuter: 9, rInner: 6, depth: 24 },
    { x: -24, y: -32, z: -514, rOuter: 9, rInner: 6, depth: 24 },
    { x:  24, y: -32, z: -514, rOuter: 9, rInner: 6, depth: 24 },
  ];

  // Layered armored stern collar shelves retreating aft around the nozzles
  for (let layer = 0; layer < 3; layer++) {
    const lz0 = -360 - layer * 56;
    const lz1 = lz0 - 44;
    const lw = 128 - layer * 16;
    const lh = 56 - layer * 6;
    g.hollowBox(-lw, -lh, lz1, lw, lh, lz0, layer === 1 ? PAL.DARK_FRAME : PAL.HULL_MID, 4);
    if (layer === 1) {
      g.box(-lw - 2, lh - 4, lz1 + 10, lw + 2, lh + 1, lz0 - 10, PAL.ACCENT_RUST);
    }
  }
  // Sleek continuous swept stabilizer fins (replacing chunky stepped bricks!)
  for (let fz = -370; fz >= -520; fz--) {
    const f = (-370 - fz) / 150;
    const xBase = Math.round(118 - f * 12);
    const yTopIn = Math.round(48 + f * 30);
    const yBotIn = Math.round(-44 - f * 16);
    g.box(xBase - 5, 36, fz, xBase + 2, yTopIn, fz, f > 0.72 ? PAL.ACCENT_RED : PAL.HULL_LIGHT, true);
    g.box(xBase - 5, yBotIn, fz, xBase + 2, -32, fz, PAL.HULL_COOL, true);
  }
  // Rear stern dark bulkhead plate
  g.box(-80, -40, -502, 80, 40, -482, PAL.DARK_DEEP);

  // Carve & sculpt each deep multi-tiered thruster bell with glowing engine core!
  for (const nz of nozzles) {
    // Clear deep inner throat
    const hl = Math.ceil(nz.depth * 0.5);
    g.cylinder(nz.x, nz.y, nz.z + hl, nz.rInner - 1, 0, hl + 4, 'z', PAL.EMPTY);
    // Stepped outer armored collar ring + bright lip
    g.cylinder(nz.x, nz.y, nz.z + 10, nz.rOuter + 3, nz.rInner, 16, 'z', PAL.DARK_FRAME);
    g.cylinder(nz.x, nz.y, nz.z + 2, nz.rOuter, nz.rInner - 1, 8, 'z', PAL.METAL_DARK);
    g.cylinder(nz.x, nz.y, nz.z - 2, nz.rOuter - 2, nz.rInner - 1, 2, 'z', PAL.METAL_TRIM);
    // Baffle ribs inside throat
    for (let b = 8; b < nz.depth - 12; b += 12) {
      g.cylinder(nz.x, nz.y, nz.z + b, nz.rInner + 1, nz.rInner - 2, 1.5, 'z', PAL.DARK_DEEP);
    }
    // Glowing inner engine throat wall + bright white-gold reactor disc at very bottom!
    g.cylinder(nz.x, nz.y, nz.z + nz.depth - 12, nz.rInner, nz.rInner - 2, 10, 'z', PAL.ENGINE_RIM);
    g.cylinder(nz.x, nz.y, nz.z + nz.depth - 4, nz.rInner - 1, 0, 3, 'z', PAL.ENGINE_CORE);
  }

  // ---- 7. PULSE TURRET MOUNT PADS (recessed cradles for solid & hovering turrets) ----
  const pulsePads = [
    // Dorsal terraces (solid mounts)
    { x: -58, y: 52, z:  180, hover: false, side: -1 },
    { x:  58, y: 52, z:  180, hover: false, side:  1 },
    { x: -64, y: 54, z:   50, hover: false, side: -1 },
    { x:  64, y: 54, z:   50, hover: false, side:  1 },
    { x: -72, y: 52, z: -120, hover: false, side: -1 },
    { x:  72, y: 52, z: -120, hover: false, side:  1 },
    { x: -82, y: 52, z: -260, hover: false, side: -1 },
    { x:  82, y: 52, z: -260, hover: false, side:  1 },
    // Hovering flank pylon-synced floating turrets! (spaced visibly outside hull shell)
    { x: -168, y: 48, z:  185, hover: true, side: -1 },
    { x:  168, y: 48, z:  185, hover: true, side:  1 },
    { x: -186, y: 36, z:  -30, hover: true, side: -1 },
    { x:  186, y: 36, z:  -30, hover: true, side:  1 },
    { x: -162, y: 26, z: -230, hover: true, side: -1 },
    { x:  162, y: 26, z: -230, hover: true, side:  1 },
  ];
  for (const p of pulsePads) {
    if (!p.hover) {
      g.cylinder(p.x, p.y - 6, p.z, 13, 0, 5, 'y', PAL.DARK_FRAME);
      g.cylinder(p.x, p.y - 2, p.z, 11, 8, 2, 'y', PAL.METAL_TRIM);
    } else {
      // Glowing cyan/amber stabilizer node on nearby wing edge facing hovering turret
      const edgeX = p.side * 140;
      g.box(edgeX - 4, p.y - 16, p.z - 8, edgeX + 4, p.y - 10, p.z + 8, PAL.DARK_FRAME);
      g.box(edgeX - 2, p.y - 10, p.z - 4, edgeX + 2, p.y - 9, p.z + 4, PAL.CYAN_MID);
    }
  }

  return {
    mesh: g.buildMesh(),
    nozzles: nozzles.map(n => ({ pos: [n.x, n.y, n.z], r: n.rInner })),
    pulsePads,
    beamMuzzle: [0, 0, 504],
    hangarPortals: { rear: [-102, -6, -210], front: [-102, -6, 160] },
    shieldScale: [198, 126, 598],
  };
}

// Close Escort: "铁幕" Bulwark-class Frigate (近卫舰)
// Length: 168 voxels (z = -84..+84) -> ~1/6.5 of Flagship 1100!
// Width:   82 voxels (x = -41..+41)
// Height:  48 voxels (y = -22..+26)
// Silhouette: Compact, thick, armored bifurcated wedge-catamaran with 6 prominent CIWS blisters!
export function buildCloseEscort() {
  const g = new VoxelGrid();

  for (let z = -84; z <= 84; z++) {
    const f = (z + 84) / 168;
    const hw = Math.round(z > 30 ? 36 - (z - 30) * 0.25 : 32 + Math.sin(f * Math.PI) * 10);
    const yT = Math.round(20 - (z > 40 ? (z - 40) * 0.24 : 0));
    const yB = Math.round(-18 + (z > 40 ? (z - 40) * 0.2 : 0));
    const isBand = (z > 14 && z < 26) || (z > -46 && z < -38);
    const isRib = (Math.abs(z) % 20) < 3;

    // Compact split bow trench from z = +34..+84
    const inner = z > 34 ? Math.round(8 + (z - 34) * 0.08) : 0;
    for (let y = yB; y <= yT; y++) {
      const ch = Math.min(yT - y, y - yB);
      const maxX = ch < 4 ? hw - (4 - ch) : hw;
      for (let x = inner; x <= maxX; x++) {
        const edge = y < yB + 2 || y > yT - 2 || x > maxX - 2 || (inner > 0 && x < inner + 2);
        if (!edge && !isRib) continue;
        let m = panelTone(x, y, z, PAL.HULL_MAIN);
        if (isRib) m = PAL.DARK_FRAME;
        else if (isBand && y > yT - 3 && x > inner + 3) m = PAL.ACCENT_RED;
        else if (y < yB + 3) m = PAL.HULL_COOL;
        else if (inner > 0 && x < inner + 2) m = PAL.DARK_DEEP;
        g.setSym(x, y, z, m);
      }
    }
    // Stubby thick cheek armor sponsons
    if (z >= -48 && z <= 36) {
      g.box(hw - 6, -12, z, hw + 4, 10, z, isRib ? PAL.DARK_FRAME : PAL.HULL_MID, true);
      if (z > -32 && z < 16 && z % 14 < 6) g.setSym(hw + 4, 0, z, PAL.AMBER_MID);
    }
    // Armored spine ridge
    if (z >= -66 && z <= 32) {
      g.box(-10, yT, z, 10, yT + 6, z, z % 18 < 4 ? PAL.DARK_FRAME : PAL.HULL_LIGHT);
      if (z === 18) g.box(-8, yT + 2, z, 8, yT + 5, z + 6, PAL.GLASS_BLUE);
    }
    // Short stubby ventral keel
    if (z >= -52 && z <= 42) {
      g.box(-8, yB - 6, z, 8, yB, z, PAL.DARK_FRAME);
    }
  }
  // Twin thick recessed stern thrusters
  const nozzles = [
    { x: -18, y: 0, z: -84, r: 9 },
    { x:  18, y: 0, z: -84, r: 9 },
  ];
  for (const nz of nozzles) {
    g.cylinder(nz.x, nz.y, nz.z + 10, nz.r + 3, nz.r, 11, 'z', PAL.DARK_FRAME);
    g.cylinder(nz.x, nz.y, nz.z + 2, nz.r + 1, nz.r - 1, 3, 'z', PAL.METAL_TRIM);
    g.cylinder(nz.x, nz.y, nz.z + 12, nz.r - 1, 0, 10, 'z', PAL.EMPTY);
    g.cylinder(nz.x, nz.y, nz.z + 18, nz.r - 1, 0, 3, 'z', PAL.ENGINE_CORE);
  }
  // 6 prominent CIWS mounting pedestals
  const ciwsPads = [
    { x: -24, y: 21, z:  28 }, { x:  24, y: 21, z:  28 },
    { x: -28, y: 16, z: -18 }, { x:  28, y: 16, z: -18 },
    { x:   0, y: 27, z:  -4 },
    { x:   0, y: -23, z:  6 },
  ];
  for (const p of ciwsPads) {
    g.cylinder(p.x, p.y - 2, p.z, 6, 0, 2, 'y', PAL.DARK_FRAME);
  }
  // Compact dorsal fin blades
  g.box(14, 18, -68, 17, 30, -34, PAL.HULL_LIGHT, true);
  g.box(14, 24, -70, 17, 30, -56, PAL.ACCENT_RED, true);

  return {
    mesh: g.buildMesh(),
    nozzles: nozzles.map(n => ({ pos: [n.x, n.y, n.z], r: n.r - 1 })),
    ciwsPads,
    shieldScale: [52, 36, 98],
  };
}

// Forward Escort: "长戟" Halberd-class Vanguard Missile Cruiser (前卫舰)
// Length: 204 voxels (z = -102..+102) -> ~1/5.4 of Flagship 1100!
// Width:  124 voxels (x = -62..+62)
// Height:  34 voxels (y = -14..+20)
// Silhouette: Sleek, broad, stretched outrigger trimaran with open wing struts & 16 missile launch bays!
export function buildForwardEscort() {
  const g = new VoxelGrid();

  // Slender bifurcated spear fuselage
  for (let z = -102; z <= 102; z++) {
    const f = (z + 102) / 204;
    const hw = Math.round(z > 10 ? 20 - (z - 10) * 0.1 : 18 + Math.sin(f * Math.PI) * 6);
    const yT = Math.round(12 - (z > 40 ? (z - 40) * 0.08 : 0));
    const yB = Math.round(-10 + (z > 40 ? (z - 40) * 0.06 : 0));
    const inner = z > 42 ? 6 : 0; // slender split bow fork!
    const isBand = (z > 30 && z < 44) || (z > -62 && z < -54);

    for (let y = yB; y <= yT; y++) {
      for (let x = inner; x <= hw; x++) {
        const edge = y <= yB + 1 || y >= yT - 1 || x >= hw - 2 || (inner > 0 && x <= inner + 1);
        if (!edge && z % 24 > 2) continue;
        let m = panelTone(x, y, z, PAL.HULL_LIGHT);
        if (isBand && y >= yT - 2) m = PAL.ACCENT_RED;
        else if (inner > 0 && x <= inner + 1) m = PAL.DARK_DEEP;
        else if (y <= yB + 2) m = PAL.HULL_COOL;
        g.setSym(x, y, z, m);
      }
    }
    if (z > -40 && z < 26) {
      g.box(-8, yT, z, 8, yT + 4, z, z === 18 ? PAL.GLASS_BLUE : PAL.HULL_MAIN);
    }
    // Glowing dorsal channel
    if (z > 46 && z < 96 && z % 8 < 5) g.setSym(inner + 1, 0, z, PAL.AMBER_MID);
  }

  // Forward-swept open truss wing-struts linking central spine to wide outer missile wings!
  for (let i = 0; i <= 36; i++) {
    const f = i / 36;
    const x = 18 + Math.round(f * 32);
    const zFront = Math.round(14 - f * 22);
    const zRear = Math.round(-46 - f * 18);
    g.box(x, -4, zFront - 8, x + 2, 4, zFront + 6, PAL.DARK_FRAME, true);
    g.box(x, -5, zRear - 6, x + 2, 5, zRear + 8, PAL.METAL_DARK, true);
    g.box(x, 3, zFront - 6, x + 2, 6, zFront + 4, PAL.HULL_MAIN, true);
  }

  // Twin broad outer missile-pod wing hulls (x = ±42..±62, z = -72..+38)
  const missileBays = [];
  for (let z = -72; z <= 38; z++) {
    const isEnd = z < -62 || z > 24;
    const x0 = 42, x1 = isEnd ? 58 : 62;
    g.hollowBox(x0, -8, z, x1, 9, z, PAL.HULL_MAIN, 2, true);
    // Vermilion leading trim & crisp dark launch bays on top/front face
    if (z > 28) g.box(x0 + 2, 5, z, x1 - 2, 9, z, PAL.ACCENT_RED, true);
    if (z > -66 && z < 32 && z % 12 === 0) {
      g.box(x0 + 1, 8, z - 4, x1 - 1, 10, z + 4, PAL.DARK_DEEP, true);
      g.setSym(x0 + 2, 9, z, PAL.AMBER_MID);
    }
    // Thin swept outer wingtip razor fin
    if (z > -72 && z < 26) {
      g.box(x1 + 1, -2, z, x1 + 4, 2, z, z > 10 ? PAL.ACCENT_RED : PAL.HULL_COOL, true);
    }
  }
  // Record exact 16 missile launch bay coords (8 port + 8 starboard)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      missileBays.push({ pos: [side * 52, 11, -56 + i * 12], side });
    }
  }

  // Sleek long twin stern pods + 2 center nozzles
  const nozzles = [
    { x: -10, y: 0, z: -102, r: 7 },
    { x:  10, y: 0, z: -102, r: 7 },
    { x: -51, y: 0, z: -74,  r: 5 },
    { x:  51, y: 0, z: -74,  r: 5 },
  ];
  for (const nz of nozzles) {
    g.cylinder(nz.x, nz.y, nz.z + 8, nz.r + 2, nz.r, 9, 'z', PAL.DARK_FRAME);
    g.cylinder(nz.x, nz.y, nz.z + 2, nz.r + 1, nz.r - 1, 2, 'z', PAL.METAL_TRIM);
    g.cylinder(nz.x, nz.y, nz.z + 10, nz.r - 1, 0, 8, 'z', PAL.EMPTY);
    g.cylinder(nz.x, nz.y, nz.z + 14, nz.r - 1, 0, 2, 'z', PAL.ENGINE_CORE);
  }

  return {
    mesh: g.buildMesh(),
    nozzles: nozzles.map(n => ({ pos: [n.x, n.y, n.z], r: n.r - 1 })),
    missileBays,
    shieldScale: [74, 26, 118],
  };
}

// Small Boat / Utility Shuttle: "梭萤" Dart Craft (小艇)
// Length: 26 voxels (z = -13..+13) -> 1/42 of Flagship 1100! (within 1/30..1/50!)
export function buildBoat() {
  const g = new VoxelGrid();
  for (let z = -13; z <= 13; z++) {
    const hw = z > 4 ? 5 : (z > -6 ? 7 : 6);
    const inner = z > 6 ? 2 : 0; // mini bifurcated nose!
    for (let y = -3; y <= 3; y++) {
      for (let x = inner; x <= hw; x++) {
        if (Math.abs(y) === 3 && x > hw - 2) continue;
        let m = PAL.HULL_LIGHT;
        if (y === -3) m = PAL.DARK_FRAME;
        else if (x === hw && z > -4 && z < 4) m = PAL.ACCENT_RED;
        else if (z > 0 && z < 7 && y === 2 && x <= 2) m = PAL.GLASS_BLUE;
        g.setSym(x, y, z, m);
      }
    }
  }
  // Tiny swept wingtips
  g.box(6, -1, -9, 9, 1, -1, PAL.HULL_MID, true);
  g.setSym(9, 0, -4, PAL.ACCENT_RED);
  // Twin glowing stern micro-nozzles
  g.box(-4, -1, -13, -2, 1, -12, PAL.ENGINE_CORE);
  g.box( 2, -1, -13,  4, 1, -12, PAL.ENGINE_CORE);
  return { mesh: g.buildMesh() };
}

// Flagship Pulse Turret (rotatable yaw/pitch voxel twin-cannon)
export function buildPulseTurret() {
  const g = new VoxelGrid();
  // Armored octagonal turret housing
  g.box(-10, 0, -10, 10, 8, 9, PAL.HULL_MAIN);
  g.box(-8, 8, -8, 8, 12, 6, PAL.HULL_LIGHT);
  g.box(-11, 2, -8, 11, 6, 4, PAL.DARK_FRAME);
  g.box(-4, 11, -6, 4, 13, 3, PAL.ACCENT_RED);
  // Twin heavy pulse barrels protruding forward (+Z)
  for (const sx of [-5, 5]) {
    g.box(sx - 2, 3, 6, sx + 2, 7, 26, PAL.METAL_DARK);
    g.box(sx - 1, 4, 10, sx + 1, 6, 22, PAL.DARK_DEEP);
    g.setSym(sx, 5, 25, PAL.AMBER_HOT);
    g.box(sx - 2, 2, 16, sx + 2, 8, 18, PAL.METAL_TRIM);
  }
  return { mesh: g.buildMesh(), muzzleOffset: [0, 5, 27] };
}

// Close Escort CIWS Rapid-Fire Point Defense Turret
export function buildCiwsTurret() {
  const g = new VoxelGrid();
  g.box(-4, 0, -4, 4, 5, 4, PAL.HULL_MAIN);
  g.box(-3, 5, -3, 3, 7, 2, PAL.DARK_FRAME);
  g.setSym(1, 6, 0, PAL.ACCENT_RED);
  // Short stubby twin rapid-fire barrels
  g.box(-3, 2, 4, -2, 3, 12, PAL.METAL_BRIGHT);
  g.box( 2, 2, 4,  3, 3, 12, PAL.METAL_BRIGHT);
  g._setRaw(-2, 2, 12, PAL.AMBER_MID);
  g._setRaw( 2, 2, 12, PAL.AMBER_MID);
  return { mesh: g.buildMesh(), muzzleOffset: [0, 2.5, 13] };
}

// Physical Voxel Missile (14 voxels long, strictly on shared 1-voxel grid!)
export function buildMissile() {
  const g = new VoxelGrid();
  for (let z = -7; z <= 7; z++) {
    const r = z > 4 ? 1 : 2;
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (Math.abs(x) === 2 && Math.abs(y) === 2) continue;
        let m = PAL.HULL_LIGHT;
        if (z > 3) m = PAL.ACCENT_RED;
        else if (z < -4) m = PAL.DARK_FRAME;
        g._setRaw(x, y, z, m);
      }
    }
  }
  // Cruciform rear tail fins
  g.box(-4, 0, -6, 4, 0, -2, PAL.METAL_TRIM);
  g.box(0, -4, -6, 0, 4, -2, PAL.METAL_TRIM);
  // Glowing amber booster tail
  g.box(-1, -1, -7, 1, 1, -7, PAL.AMBER_HOT);
  return { mesh: g.buildMesh() };
}
