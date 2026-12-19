// WebGL2 GLSL ES 3.00 shaders for the voxel fleet showcase.

export const VOXEL_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColorAO;
layout(location = 3) in vec2 aMeta; // x = matId/255, y = emis/255

// Instanced attributes (when uInstanced == 1)
layout(location = 4) in vec4 iRow0;
layout(location = 5) in vec4 iRow1;
layout(location = 6) in vec4 iRow2;
layout(location = 7) in vec4 iRow3;
// iState: x = shieldAlpha, y = shieldWave, z = engineBoost, w = scorchOrFlash
layout(location = 8) in vec4 iState;

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uShadowVP;
uniform int uInstanced;
uniform vec4 uGlobalState; // x = shieldAlpha, y = shieldWave, z = engineBoost, w = scorchOrFlash

out vec3 vWorldPos;
out vec3 vObjPos;
out vec3 vNormal;
out vec3 vColor;
out float vAO;
out float vMat;
out float vEmis;
out vec4 vShadowCoord;
out vec4 vState;

void main() {
  mat4 M = uModel;
  vec4 st = uGlobalState;
  if (uInstanced == 1) {
    M = mat4(iRow0, iRow1, iRow2, iRow3);
    st = iState;
  }
  vec4 wp = M * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vObjPos = aPos;
  vNormal = normalize(mat3(M) * aNormal);
  vColor = aColorAO.rgb;
  vAO = aColorAO.a;
  vMat = floor(aMeta.x * 255.0 + 0.5);
  vEmis = aMeta.y;
  vState = st;
  vShadowCoord = uShadowVP * wp;
  gl_Position = uViewProj * wp;
}
`;

export const VOXEL_FRAG = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vObjPos;
in vec3 vNormal;
in vec3 vColor;
in float vAO;
in float vMat;
in float vEmis;
in vec4 vShadowCoord;
in vec4 vState;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform float uTime;
uniform float uShadowStrength;
uniform sampler2D uShadowMap;
uniform int uUseShadow;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform vec3 uFogCenter;
uniform int uTransPass; // 0 = opaque, 1 = transparent
uniform float uConduitSpeed;
uniform float uChargeProgress; // 0..1 spinal cannon sweep
uniform float uConduitMode;    // 0 = default Z, 1 = reactor radial/Y, 2 = corridor Z
uniform float uSunIntensity;
uniform float uEmissiveScale;
uniform vec3 uRimTint;
uniform float uInteriorMode;   // 1 suppresses distant space sun bounce inside closed rooms

// Dynamic point lights: up to 12
uniform int uLightCount;
uniform vec4 uLightPosR[12]; // xyz = pos, w = radius
uniform vec4 uLightColI[12]; // rgb = linear color, w = intensity

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float calcShadow(vec4 sc, float ndl) {
  if (uUseShadow == 0 || uShadowStrength <= 0.001) return 1.0;
  vec3 p = sc.xyz / sc.w * 0.5 + 0.5;
  if (p.x < 0.01 || p.x > 0.99 || p.y < 0.01 || p.y > 0.99 || p.z < 0.0 || p.z > 1.0) return 1.0;
  float bias = max(0.0065 * (1.0 - ndl), 0.0028);
  vec2 texel = 1.0 / vec2(textureSize(uShadowMap, 0));
  float occ = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      float d = texture(uShadowMap, p.xy + vec2(x, y) * texel).r;
      occ += (p.z - bias > d) ? 1.0 : 0.0;
    }
  }
  return 1.0 - (occ / 9.0) * uShadowStrength;
}

vec3 ggxEval(vec3 N, vec3 V, vec3 L, vec3 albedo, float rough, float metal) {
  float ndl = max(dot(N, L), 0.0);
  if (ndl <= 0.0) return vec3(0.0);
  vec3 H = normalize(V + L);
  float ndv = max(dot(N, V), 0.001);
  float ndh = max(dot(N, H), 0.0);
  float hdv = max(dot(H, V), 0.0);
  float a = max(rough * rough, 0.04);
  float a2 = a * a;
  float denom = (ndh * ndh * (a2 - 1.0) + 1.0);
  float D = a2 / max(3.14159265 * denom * denom, 0.0001);
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - hdv, 5.0);
  float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float G = (ndv / (ndv * (1.0 - k) + k)) * (ndl / (ndl * (1.0 - k) + k));
  vec3 spec = (D * F * G) / max(4.0 * ndv * ndl, 0.001);
  vec3 diff = (1.0 - F) * (1.0 - metal) * albedo / 3.14159265;
  return (diff + spec) * ndl;
}

void main() {
  int mat = int(vMat);
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  if (!gl_FrontFacing && uTransPass == 1) N = -N;

  // Convert sRGB palette color to linear
  vec3 baseCol = pow(max(vColor, vec3(0.0001)), vec3(2.2));

  // Subtle voxel-grid edge bevel & panel variation (fades out completely via fwidth to eliminate aliasing!)
  vec3 fw = fwidth(vObjPos);
  float maxFw = max(fw.x, max(fw.y, fw.z));
  float edgeFade = 1.0 - smoothstep(0.06, 0.34, maxFw);
  vec3 an = abs(N);
  vec2 fuv = an.x > 0.5 ? vObjPos.yz : (an.y > 0.5 ? vObjPos.xz : vObjPos.xy);
  vec2 cell = fract(fuv);
  float dEdge = min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y));
  float bevelGroove = smoothstep(0.0, 0.09, dEdge);
  float edgeHighlight = (1.0 - smoothstep(0.02, 0.11, dEdge)) * edgeFade;

  // Subtle architectural panel variation (clean spacecraft finish, no camo noise!)
  vec3 cellId = floor(vObjPos - N * 0.02);
  float blockVar = (hash21(cellId.xy + cellId.z * 17.3) - 0.5);
  float bigPanelVar = (hash21(floor(cellId.xy * 0.06) + floor(cellId.z * 0.04) * 31.7) - 0.5);

  float rough = 0.48;
  float metal = 0.18;
  vec3 emis = vec3(0.0);
  float alpha = 1.0;

  if (mat == 0) {
    // Main armor ceramic-titanium: wide soft satin specular, ultra-subtle machined seams
    rough = 0.38;
    metal = 0.24;
    baseCol *= 1.0 + bigPanelVar * 0.04 + blockVar * 0.018 * edgeFade;
    baseCol *= mix(1.0, 0.96 + 0.04 * bevelGroove, edgeFade * 0.7);
  } else if (mat == 1) {
    // Dark slate structural subframe: absorbs light, subtle rib bevel
    rough = 0.58;
    metal = 0.38;
    baseCol *= 1.0 + bigPanelVar * 0.04 + blockVar * 0.02 * edgeFade;
    baseCol *= mix(1.0, 0.93 + 0.07 * bevelGroove, edgeFade * 0.75);
  } else if (mat == 2) {
    // Brushed gunmetal alloy trim: crisp metallic highlight
    rough = 0.24;
    metal = 0.86;
    baseCol *= 1.0 + blockVar * 0.03 * edgeFade;
  } else if (mat == 3) {
    // Accent painted vermilion-oxide stripe (clean satin finish)
    rough = 0.40;
    metal = 0.14;
    baseCol *= 1.0 + bigPanelVar * 0.025;
  } else if (mat == 4 || mat == 5) {
    // Fixed HDR emissive solar amber / glacial cyan
    rough = 0.2;
    metal = 0.0;
    float boost = (mat == 4 ? 2.15 : 1.95) * uEmissiveScale;
    emis = baseCol * vEmis * boost;
  } else if (mat == 6) {
    // Translucent armored glass / viewport / canopy — crystal clear center, crisp Fresnel rim!
    rough = 0.10;
    metal = 0.08;
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    alpha = clamp(0.05 + fres * 0.28, 0.04, 0.42);
    emis = vec3(0.06, 0.22, 0.34) * fres * 0.85;
  } else if (mat == 7) {
    // Asteroid basalt & stepped strata
    rough = 0.86;
    metal = 0.05;
    float strata = 0.5 + 0.5 * sin(vObjPos.y * 0.14 + vObjPos.x * 0.04 + bigPanelVar * 2.5);
    baseCol *= (0.94 + 0.28 * strata) * (1.0 + blockVar * 0.06 * edgeFade);
  } else if (mat == 8) {
    // Molten fault plane face: crisp charred basalt with controlled deep crimson-amber lava seams!
    rough = mix(0.84, 0.42, clamp(vState.w, 0.0, 1.0));
    metal = 0.06;
    float scorch = clamp(vState.w, 0.0, 1.25);
    float ridgeN = abs(sin(vObjPos.x * 0.22 + vObjPos.y * 0.26) * cos(vObjPos.z * 0.19 - vObjPos.y * 0.15));
    float crack = smoothstep(0.0, 0.55, 1.0 - ridgeN);
    float hotVein = pow(crack, 2.2);
    vec3 coolRock = vec3(0.075, 0.065, 0.06);
    vec3 magma = mix(vec3(0.95, 0.14, 0.015), vec3(2.35, 0.78, 0.14), clamp(hotVein * scorch, 0.0, 1.0));
    baseCol = mix(coolRock, vec3(0.18, 0.07, 0.04), min(scorch, 1.0));
    emis = magma * scorch * (0.38 + hotVein * 0.78);
  } else if (mat == 9) {
    // Spinal beam cannon charge slot (sweeps from breech z=200 toward muzzle z=505)
    rough = 0.22;
    metal = 0.2;
    float normZ = clamp((vObjPos.z - 190.0) / 315.0, 0.0, 1.0);
    float sweep = smoothstep(normZ - 0.10, normZ + 0.04, uChargeProgress);
    float pulse = 0.8 + 0.2 * sin(vObjPos.z * 0.12 - uTime * 14.0);
    emis = vec3(1.0, 0.56, 0.14) * (0.28 + sweep * 3.8 * pulse);
    if (uChargeProgress > 0.92) emis += vec3(0.9, 0.65, 0.25) * (uChargeProgress - 0.92) * 14.0;
  } else if (mat == 10) {
    // Engine inner throat (boost flares bright incandescent white-gold from inside out)
    rough = 0.2;
    float boost = max(vState.z, 1.0);
    float flicker = 0.92 + 0.08 * sin(uTime * 16.0 + vObjPos.x * 0.35 + vObjPos.y * 0.41);
    vec3 hotCol = mix(vec3(1.0, 0.48, 0.10), vec3(1.0, 0.88, 0.58), clamp((boost - 0.8) * 0.75, 0.0, 1.0));
    emis = hotCol * vEmis * (1.3 + boost * 1.35) * flicker;
  } else if (mat == 11) {
    // Dynamic conduit pulse strip (Reactor atrium & Ordnance corridor)
    rough = 0.2;
    float coord = (uConduitMode > 0.5 && uConduitMode < 1.5) ? (vObjPos.y * 0.045 + length(vObjPos.xz) * 0.03) : (vObjPos.z * 0.045);
    float wave = pow(0.5 + 0.5 * sin(coord * 2.4 - uTime * uConduitSpeed), 5.0);
    float wave2 = pow(0.5 + 0.5 * sin(coord * 1.1 - uTime * uConduitSpeed * 0.55 + 2.0), 3.0);
    emis = baseCol * vEmis * (0.75 + wave * 2.6 + wave2 * 0.8) * uEmissiveScale;
  } else if (mat == 12) {
    // Translucent glowing energy block (voxel crystal in reactor & ordnance corridor)
    rough = 0.15;
    metal = 0.05;
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float pulse = 0.86 + 0.14 * sin(uTime * 3.8 + vObjPos.z * 0.06 + vObjPos.y * 0.04);
    alpha = clamp(0.42 + fres * 0.35, 0.34, 0.82);
    emis = baseCol * (1.05 + fres * 1.25) * pulse * uEmissiveScale;
  }

  // Soft AO shaping (keeps deep grooves velvety while open hull stays luminous)
  float ao = mix(0.32, 1.0, vAO);
  float aoSpec = mix(0.48, 1.0, vAO);

  // Key directional sunlight (softened inside enclosed interiors)
  float ndl = max(dot(N, uSunDir), 0.0);
  float shadow = calcShadow(vShadowCoord, ndl);
  vec3 sun = ggxEval(N, V, uSunDir, baseCol, rough, metal) * uSunColor * uSunIntensity * shadow;

  // Hemisphere ambient bounce (cool indigo sky, deeper shadow slate ground)
  float hemi = 0.5 + 0.5 * N.y;
  vec3 ambColor = mix(uAmbGround, uAmbSky, hemi);
  vec3 ambient = baseCol * ambColor * ao * (1.0 - metal * 0.55);

  // Subtle rim light to carve silhouettes against deep space
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 rim = uRimTint * fresnel * (uInteriorMode > 0.5 ? 0.18 : 0.42) * aoSpec * mix(0.55, 1.0, 0.5 + 0.5 * dot(N, uSunDir));

  // Crisp metallic edge highlight on voxel corners (only at close/mid range, subtle!)
  vec3 bevelGlint = vec3(0.0);
  if (edgeHighlight > 0.005 && (mat <= 3 || mat == 7)) {
    vec3 rimCol = mix(vec3(0.84, 0.90, 1.0), baseCol, 0.55);
    float specGate = 0.2 + 0.8 * ndl * shadow;
    bevelGlint = rimCol * edgeHighlight * specGate * (mat == 2 ? 0.22 : (mat == 0 ? 0.065 : 0.045));
  }

  // Dynamic event point lights (muzzle flash, beam glow, shield reflection, reactor core, hangar sun)
  vec3 dyn = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    if (i >= uLightCount) break;
    vec3 lp = uLightPosR[i].xyz;
    float r = max(uLightPosR[i].w, 1.0);
    vec3 lc = uLightColI[i].rgb;
    float li = uLightColI[i].w;
    vec3 toL = lp - vWorldPos;
    float d2 = dot(toL, toL);
    if (d2 > r * r) continue;
    float d = sqrt(d2);
    float att = clamp(1.0 - d / r, 0.0, 1.0);
    att = att * att * (1.0 / (1.0 + d2 * 0.000018));
    vec3 L = toL / max(d, 0.001);
    dyn += ggxEval(N, V, L, baseCol, rough, metal) * lc * (li * att) * mix(0.55, 1.0, ao);
  }

  // Shield activation wave lighting tint reflected across hull terraces
  vec3 shieldBounce = vec3(0.0);
  float shAlpha = vState.x;
  float shWave = vState.y;
  if (shAlpha > 0.01 && mat <= 3) {
    float normZ = clamp((vObjPos.z + 550.0) / 1100.0, 0.0, 1.0);
    float waveBand = exp(-pow((normZ - shWave) * 7.5, 2.0));
    float sheen = 0.14 + waveBand * 0.72;
    shieldBounce = vec3(0.18, 0.72, 0.96) * sheen * shAlpha * (0.45 + 0.55 * fresnel) * aoSpec;
  }

  vec3 col = ambient + sun + rim + bevelGlint + dyn + shieldBounce + emis;

  // Subtle spatial depth fog (used inside huge interiors & far cosmic haze)
  if (uFogDensity > 0.0) {
    float dist = length(vWorldPos - uFogCenter);
    float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.35));
    col = mix(col, uFogColor, clamp(fog, 0.0, 0.78));
  }

  fragColor = vec4(col, alpha);
}
`;

export const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 4) in vec4 iRow0;
layout(location = 5) in vec4 iRow1;
layout(location = 6) in vec4 iRow2;
layout(location = 7) in vec4 iRow3;
uniform mat4 uModel;
uniform mat4 uShadowVP;
uniform int uInstanced;
void main() {
  mat4 M = (uInstanced == 1) ? mat4(iRow0, iRow1, iRow2, iRow3) : uModel;
  gl_Position = uShadowVP * M * vec4(aPos, 1.0);
}
`;

export const SHADOW_FRAG = `#version 300 es
precision highp float;
void main() {}
`;

// Cosmos skybox shader: layered midnight nebula, warm copper/slate dust bands, multi-scale starfield, key star, crescent planet limb
export const SKY_VERT = `#version 300 es
precision highp float;
out vec2 vUV;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.9999, 1.0);
}
`;

export const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vUV;
uniform mat4 uInvViewProj;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uDarken; // 0 in space, higher inside closed rooms
out vec4 fragColor;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}

float fbm(vec3 p) {
  float s = 0.0, a = 0.52;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.06 + vec3(13.7, 7.1, 19.3);
    a *= 0.5;
  }
  return s;
}

float starLayer(vec3 d, float scale, float thresh) {
  vec3 p = d * scale;
  vec3 id = floor(p);
  vec3 gv = fract(p) - 0.5;
  float h = hash31(id);
  if (h < thresh) return 0.0;
  vec3 jitter = (vec3(hash31(id + 1.3), hash31(id + 2.7), hash31(id + 5.1)) - 0.5) * 0.62;
  float dist = length(gv - jitter);
  float bright = (h - thresh) / (1.0 - thresh);
  return smoothstep(0.11, 0.012, dist) * (0.35 + bright * bright * 2.4);
}

void main() {
  vec4 wp = uInvViewProj * vec4(vUV * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(wp.xyz / wp.w);

  // Base deep midnight cosmos gradient (rich dark velvet contrast!)
  vec3 col = mix(vec3(0.004, 0.007, 0.015), vec3(0.010, 0.018, 0.036), 0.5 + 0.5 * d.y);

  // Inclined galactic nebula band
  vec3 gd = normalize(vec3(d.x * 0.85 + d.y * 0.52, -d.x * 0.52 + d.y * 0.85, d.z));
  float band = exp(-pow((gd.y + sin(gd.z * 2.4) * 0.14) * 3.1, 2.0));
  float n1 = fbm(d * 2.8 + vec3(1.2, -0.4, 2.8));
  float n2 = fbm(d * 5.8 - vec3(2.4, 1.5, -0.9));
  float dust = smoothstep(0.36, 0.72, n2);

  vec3 nebCool = vec3(0.036, 0.078, 0.148);
  vec3 nebTeal = vec3(0.022, 0.095, 0.132);
  vec3 nebWarm = vec3(0.145, 0.068, 0.046);

  float cloud = band * pow(n1, 1.45);
  col += mix(nebCool, nebTeal, smoothstep(0.3, 0.8, n2)) * cloud * 1.05;
  col += nebWarm * band * smoothstep(0.54, 0.88, n1) * (1.0 - dust * 0.65) * 0.65;
  col *= 1.0 - band * dust * 0.48;

  // Far crescent planet limb: razor-thin atmospheric glow strictly on the sunlit arc!
  vec3 planetDir = normalize(vec3(0.60, -0.20, 0.77));
  float pAng = acos(clamp(dot(d, planetDir), -1.0, 1.0));
  float pRad = 0.31;
  if (pAng < pRad + 0.022) {
    vec3 rimDir = normalize(d - planetDir * dot(d, planetDir));
    float sunSide = smoothstep(-0.18, 0.68, dot(rimDir, uSunDir));
    float limb = exp(-pow((pAng - pRad) / 0.0042, 2.0));
    float softAtmo = exp(-pow(max(pAng - pRad, 0.0) / 0.012, 2.0)) * step(pRad - 0.002, pAng);
    if (pAng < pRad) {
      vec3 up = normalize(cross(planetDir, vec3(0, 1, 0)));
      vec3 side = cross(up, planetDir);
      vec2 pp = vec2(dot(d, up), dot(d, side)) / sin(pRad);
      float pz = sqrt(max(0.0, 1.0 - dot(pp, pp)));
      vec3 pn = normalize(up * pp.x + side * pp.y - planetDir * pz);
      float pSun = max(dot(pn, uSunDir), 0.0);
      float bands = 0.5 + 0.5 * sin(pp.y * 20.0 + fbm(pn * 5.0) * 3.0);
      vec3 surf = mix(vec3(0.05, 0.09, 0.15), vec3(0.20, 0.17, 0.14), bands) * (0.015 + pSun * 0.42);
      col = mix(col, surf, smoothstep(pRad, pRad - 0.002, pAng));
    }
    vec3 atmoCol = mix(vec3(0.06, 0.24, 0.42), vec3(0.55, 0.44, 0.32), sunSide * 0.45);
    col += atmoCol * (limb * 0.95 + softAtmo * 0.25) * (0.05 + sunSide * sunSide * 1.15);
  }

  // Multi-scale crisp stars with varied Kelvin tint
  float s1 = starLayer(d, 72.0, 0.968);
  float s2 = starLayer(d, 158.0, 0.976);
  float s3 = starLayer(d, 270.0, 0.985) * 0.6;
  float sTemp = hash31(floor(d * 72.0));
  vec3 starCol = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.90, 0.74), sTemp);
  col += starCol * (s1 + s2 * 0.85 + s3);

  // Key solar star glow & subtle horizontal anamorphic streak
  float sDot = max(dot(d, uSunDir), 0.0);
  col += vec3(1.0, 0.92, 0.76) * pow(sDot, 900.0) * 6.5;
  col += vec3(1.0, 0.74, 0.44) * pow(sDot, 48.0) * 0.85;
  col += vec3(0.45, 0.32, 0.24) * pow(sDot, 6.0) * 0.16;

  col *= (1.0 - uDarken);
  fragColor = vec4(col, 1.0);
}
`;

// Energy Shield shader: streamlined hex-chevron translucent shell with activation sweep & bright edge rim
export const SHIELD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
// Instanced matrix & shield state (x=alpha, y=wavePos01, z=pulse, w=seed)
layout(location = 4) in vec4 iRow0;
layout(location = 5) in vec4 iRow1;
layout(location = 6) in vec4 iRow2;
layout(location = 7) in vec4 iRow3;
layout(location = 8) in vec4 iState;

uniform mat4 uViewProj;
out vec3 vLocalPos;
out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vState;

void main() {
  mat4 M = mat4(iRow0, iRow1, iRow2, iRow3);
  vLocalPos = aPos;
  vec4 wp = M * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  // Normal for ellipsoid scale: use inverse-transpose approx via cofactor of 3x3
  vec3 c0 = iRow0.xyz, c1 = iRow1.xyz, c2 = iRow2.xyz;
  mat3 adj = mat3(cross(c1, c2), cross(c2, c0), cross(c0, c1));
  vNormal = normalize(adj * aNormal);
  vState = iState;
  gl_Position = uViewProj * wp;
}
`;

export const SHIELD_FRAG = `#version 300 es
precision highp float;
in vec3 vLocalPos;
in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vState;
uniform vec3 uCamPos;
uniform float uTime;
out vec4 fragColor;

float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, normalize(vec2(1.0, 1.732))), p.x);
}

void main() {
  float alpha = vState.x;
  float wavePos = vState.y; // sweeps -1.1 -> +1.1 along local Z (bow is +1, stern -1)
  float seed = vState.w;
  if (alpha <= 0.004) discard;

  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  float ndv = abs(dot(N, V));
  float fres = pow(1.0 - ndv, 2.35);
  float sharpRim = pow(1.0 - ndv, 5.2);

  // Reveal shell cleanly from bow (+1) toward stern (-1) as activation wave passes
  float zNorm = vLocalPos.z;
  float revealed = smoothstep(wavePos - 0.12, wavePos + 0.06, zNorm);
  if (wavePos < -1.05) revealed = 1.0;
  float waveCrest = exp(-pow((zNorm - wavePos) * 10.5, 2.0));

  // Crisp angular hexagonal lattice (ultra-transparent front face so voxel hulls stay razor-sharp!)
  float ang = atan(vLocalPos.y, vLocalPos.x);
  vec2 huv = vec2(ang * 5.2, zNorm * 18.0 + uTime * 0.45 + seed * 3.1);
  vec2 r = vec2(1.0, 1.732);
  vec2 h = r * 0.5;
  vec2 a = mod(huv, r) - h;
  vec2 b = mod(huv - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  float hd = hexDist(gv);
  float hexLine = smoothstep(0.458, 0.496, hd);

  float ripple = 0.5 + 0.5 * sin(zNorm * 18.0 - uTime * 4.2 + seed * 6.0);
  float flow = pow(ripple, 6.0);

  // Ultra-clear center, crisp electric rim glow!
  float opacity = (0.012 + fres * 0.36 + hexLine * (0.04 + fres * 0.22) + waveCrest * 0.85 + flow * 0.06) * revealed * alpha;

  vec3 colBase = vec3(0.12, 0.70, 0.98);
  vec3 colHot  = vec3(0.66, 0.95, 1.00);
  vec3 colAmber = vec3(1.0, 0.70, 0.32);

  vec3 col = mix(colBase, colHot, sharpRim * 0.85 + waveCrest * 0.95 + hexLine * 0.22);
  float aftNode = smoothstep(-0.55, -0.95, zNorm) * 0.22;
  col = mix(col, colAmber, aftNode * (0.3 + 0.7 * sharpRim));

  fragColor = vec4(col * opacity * 1.65, clamp(opacity, 0.0, 0.82));
}
`;

// Volumetric additive beam & engine plume cylinder shader
export const BEAM_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos; // unit cylinder x,y in [-1,1], z in [0,1]
layout(location = 1) in vec3 aNormal;
layout(location = 4) in vec4 iRow0;
layout(location = 5) in vec4 iRow1;
layout(location = 6) in vec4 iRow2;
layout(location = 7) in vec4 iRow3;
layout(location = 8) in vec4 iColor; // rgb = linear color
layout(location = 9) in vec4 iParams; // x = intensity, y = mode (0=beam,1=plume,2=pulseBolt,3=ciws,4=ring), z = phase, w = len

uniform mat4 uViewProj;
out vec3 vLocal;
out vec3 vNormal;
out vec3 vWorldPos;
out vec3 vColor;
out vec4 vParams;

void main() {
  mat4 M = mat4(iRow0, iRow1, iRow2, iRow3);
  vLocal = aPos;
  vec4 wp = M * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vec3 c0 = iRow0.xyz, c1 = iRow1.xyz, c2 = iRow2.xyz;
  mat3 adj = mat3(cross(c1, c2), cross(c2, c0), cross(c0, c1));
  vNormal = normalize(adj * aNormal);
  vColor = iColor.rgb;
  vParams = iParams;
  gl_Position = uViewProj * wp;
}
`;

export const BEAM_FRAG = `#version 300 es
precision highp float;
in vec3 vLocal;
in vec3 vNormal;
in vec3 vWorldPos;
in vec3 vColor;
in vec4 vParams;
uniform vec3 uCamPos;
uniform float uTime;
out vec4 fragColor;

void main() {
  float intensity = vParams.x;
  float mode = vParams.y;
  float phase = vParams.z;
  float len = max(vParams.w, 1.0);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 N = normalize(vNormal);
  float edge = pow(abs(dot(N, V)), 1.55); // bright core down center, soft transparent edge!
  float z = vLocal.z;

  float alpha = 0.0;
  vec3 col = vColor;

  if (mode < 0.5) {
    // Sustained Spinal Beam: traveling striations + core pulse + muzzle/impact brightness
    float ang = atan(vLocal.y, vLocal.x);
    float helix = 0.65 + 0.35 * sin(z * 0.14 * len - uTime * 36.0 + ang * 3.0);
    float rings = pow(0.5 + 0.5 * sin(z * 0.045 * len - uTime * 28.0 + phase), 6.0);
    float endFade = smoothstep(0.0, 0.025, z) * smoothstep(1.0, 0.96, z);
    alpha = edge * (0.68 + helix * 0.35 + rings * 0.9) * endFade * intensity;
    col = mix(vColor, vec3(1.0, 0.97, 0.88), pow(edge, 3.0) * 0.88);
  } else if (mode < 1.5) {
    // Engine Propulsion Plume: hot dense base at z=0 tapering cleanly to transparent tail at z=1
    float taper = pow(max(1.0 - z, 0.0), 1.75);
    float coreMask = pow(abs(dot(N, V)), 1.25);
    float flicker = 0.86 + 0.14 * sin(z * 18.0 - uTime * 24.0 + phase * 11.0);
    float baseHot = exp(-z * 6.5);
    alpha = coreMask * taper * flicker * intensity;
    col = mix(vColor, vec3(1.0, 0.95, 0.78), baseHot * 0.92);
  } else if (mode < 2.5) {
    // Pulse Energy Bolt: bright capsule nose + soft tapering wake
    float nose = smoothstep(0.0, 0.25, z) * smoothstep(1.0, 0.78, z);
    float glow = pow(abs(dot(N, V)), 1.8);
    alpha = glow * nose * intensity;
    col = mix(vColor, vec3(1.0, 0.97, 0.90), smoothstep(0.45, 0.92, z) * pow(glow, 2.0));
  } else {
    // CIWS rapid-fire tracer dash: razor crisp short streak
    float dash = smoothstep(0.0, 0.12, z) * smoothstep(1.0, 0.85, z);
    float g = pow(abs(dot(N, V)), 1.1);
    alpha = g * dash * intensity;
    col = mix(vColor, vec3(1.0, 0.98, 0.90), 0.65);
  }

  fragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
}
`;

// Camera-facing additive/alpha billboard sprites & trails (glow flares, shock rings, dust, sparks, missile smoke ribbons)
export const PARTICLE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUV;
layout(location = 2) in vec4 aColor; // rgb linear, a opacity
layout(location = 3) in float aMode; // 0 = soft radial flare, 1 = crisp shock ring, 2 = ribbon/streak, 3 = star flare

uniform mat4 uViewProj;
out vec2 vUV;
out vec4 vColor;
out float vMode;

void main() {
  vUV = aUV;
  vColor = aColor;
  vMode = aMode;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const PARTICLE_FRAG = `#version 300 es
precision highp float;
in vec2 vUV;
in vec4 vColor;
in float vMode;
out vec4 fragColor;

void main() {
  vec2 p = vUV * 2.0 - 1.0;
  float r = length(p);
  float a = 0.0;
  vec3 col = vColor.rgb;

  if (vMode < 0.5) {
    // Soft radial glow / smoke puff
    float g = max(0.0, 1.0 - r);
    a = g * g * (g * 0.7 + 0.3);
  } else if (vMode < 1.5) {
    // Crisp shock ring
    float ring = exp(-pow((r - 0.74) / 0.13, 2.0));
    a = ring * smoothstep(1.0, 0.88, r);
  } else if (vMode < 2.5) {
    // Ribbon / streak: vUV.y across width (0..1), vUV.x along trail
    float w = 1.0 - abs(vUV.y * 2.0 - 1.0);
    a = pow(max(w, 0.0), 1.65);
  } else if (vMode < 3.5) {
    // Anamorphic muzzle star-flare
    float core = exp(-r * r * 14.0);
    float hx = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 2.2);
    float hy = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 3.8);
    a = clamp(core * 1.4 + hx * 0.75 + hy * 0.38, 0.0, 2.0);
  } else {
    // Textured holo / bridge UI panel
    float border = smoothstep(0.47, 0.5, max(abs(p.x * 0.5), abs(p.y * 0.5)));
    float grid = step(0.92, fract(vUV.x * 12.0)) + step(0.90, fract(vUV.y * 8.0));
    float bar = smoothstep(0.02, 0.0, abs(vUV.y - 0.72)) * step(0.1, vUV.x) * step(vUV.x, 0.86);
    float b2 = step(0.56, vUV.y) * step(vUV.y, 0.62) * step(0.12, vUV.x) * step(vUV.x, 0.45 + 0.3 * sin(vUV.x * 18.0));
    float b3 = step(0.18, vUV.y) * step(vUV.y, 0.44) * step(0.14, vUV.x) * step(vUV.x, 0.86) * (0.25 + 0.5 * step(0.7, fract(vUV.x * 20.0)));
    float scan = 0.82 + 0.18 * sin(vUV.y * 90.0);
    a = (0.14 + border * 0.85 + grid * 0.12 + bar * 0.75 + b2 * 0.5 + b3 * 0.45) * scan;
  }

  float outA = a * vColor.a;
  if (outA < 0.002) discard;
  fragColor = vec4(col * outA, clamp(outA, 0.0, 1.0));
}
`;

// Post-processing: full-screen quad vertex shader
export const POST_VERT = `#version 300 es
precision highp float;
out vec2 vUV;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

// Bright pass + 1st downsample
export const BLOOM_PRE_FRAG = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
out vec4 fragColor;

void main() {
  vec3 c = texture(uTex, vUV + uTexel * vec2(-0.5, -0.5)).rgb
         + texture(uTex, vUV + uTexel * vec2( 0.5, -0.5)).rgb
         + texture(uTex, vUV + uTexel * vec2(-0.5,  0.5)).rgb
         + texture(uTex, vUV + uTexel * vec2( 0.5,  0.5)).rgb;
  c *= 0.25;
  float luma = max(c.r, max(c.g, c.b));
  float soft = clamp((luma - uThreshold * 0.65) / max(uThreshold * 0.7, 0.001), 0.0, 1.0);
  soft = soft * soft;
  float w = max(luma - uThreshold, 0.0) + soft * uThreshold * 0.25;
  vec3 outC = luma > 0.0001 ? c * (w / luma) : vec3(0.0);
  // Clamp extreme spikes to prevent fireflies
  fragColor = vec4(min(outC, vec3(12.0)), 1.0);
}
`;

// Dual-filter separable Kawase downsample
export const BLOOM_DOWN_FRAG = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uTexel;
out vec4 fragColor;
void main() {
  vec3 s = texture(uTex, vUV).rgb * 4.0;
  s += texture(uTex, vUV + uTexel * vec2(-1.0, -1.0)).rgb;
  s += texture(uTex, vUV + uTexel * vec2( 1.0, -1.0)).rgb;
  s += texture(uTex, vUV + uTexel * vec2(-1.0,  1.0)).rgb;
  s += texture(uTex, vUV + uTexel * vec2( 1.0,  1.0)).rgb;
  fragColor = vec4(s / 8.0, 1.0);
}
`;

// Dual-filter upsample + additive blend
export const BLOOM_UP_FRAG = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uTexel;
out vec4 fragColor;
void main() {
  vec3 s = vec3(0.0);
  s += texture(uTex, vUV + uTexel * vec2(-2.0,  0.0)).rgb;
  s += texture(uTex, vUV + uTexel * vec2(-1.0,  1.0)).rgb * 2.0;
  s += texture(uTex, vUV + uTexel * vec2( 0.0,  2.0)).rgb;
  s += texture(uTex, vUV + uTexel * vec2( 1.0,  1.0)).rgb * 2.0;
  s += texture(uTex, vUV + uTexel * vec2( 2.0,  0.0)).rgb;
  s += texture(uTex, vUV + uTexel * vec2( 1.0, -1.0)).rgb * 2.0;
  s += texture(uTex, vUV + uTexel * vec2( 0.0, -2.0)).rgb;
  s += texture(uTex, vUV + uTexel * vec2(-1.0, -1.0)).rgb * 2.0;
  fragColor = vec4(s / 12.0, 1.0);
}
`;

// Final ACES Filmic Tonemap + Color Grading + Vignette + Anti-banding dither (to LDR buffer)
export const TONEMAP_FRAG = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uVignette;
uniform float uWarmth;
out vec4 fragColor;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 hdr = texture(uScene, vUV).rgb;
  vec3 bloom = texture(uBloom, vUV).rgb;
  vec3 c = (hdr + bloom * uBloomStrength) * uExposure;
  // Subtle filmic split-tone: rich cool shadows, warm luminous highlights
  c = aces(c);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += vec3(-0.008, 0.002, 0.016) * (1.0 - smoothstep(0.0, 0.35, luma));
  c += vec3(0.018, 0.008, -0.008) * smoothstep(0.55, 1.0, luma) * uWarmth;

  // Soft cinematic vignette
  vec2 vp = vUV * 2.0 - 1.0;
  float vig = 1.0 - dot(vp * vec2(0.72, 0.85), vp * vec2(0.72, 0.85)) * uVignette;
  c *= clamp(vig, 0.65, 1.0);

  // sRGB conversion + subtle anti-banding dither
  c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  fragColor = vec4(clamp(c + dither, 0.0, 1.0), 1.0);
}
`;

// Crisp FXAA pass on sRGB output to eliminate voxel edge stair-stepping
export const FXAA_FRAG = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uTexel;
out vec4 fragColor;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec3 rgbM = texture(uTex, vUV).rgb;
  vec3 rgbN = texture(uTex, vUV + vec2(0.0, -uTexel.y)).rgb;
  vec3 rgbS = texture(uTex, vUV + vec2(0.0,  uTexel.y)).rgb;
  vec3 rgbW = texture(uTex, vUV + vec2(-uTexel.x, 0.0)).rgb;
  vec3 rgbE = texture(uTex, vUV + vec2( uTexel.x, 0.0)).rgb;

  float lM = luma(rgbM), lN = luma(rgbN), lS = luma(rgbS), lW = luma(rgbW), lE = luma(rgbE);
  float lMin = min(lM, min(min(lN, lS), min(lW, lE)));
  float lMax = max(lM, max(max(lN, lS), max(lW, lE)));
  float range = lMax - lMin;
  if (range < max(0.0312, lMax * 0.125)) {
    fragColor = vec4(rgbM, 1.0);
    return;
  }

  float lNW = luma(texture(uTex, vUV + vec2(-uTexel.x, -uTexel.y)).rgb);
  float lNE = luma(texture(uTex, vUV + vec2( uTexel.x, -uTexel.y)).rgb);
  float lSW = luma(texture(uTex, vUV + vec2(-uTexel.x,  uTexel.y)).rgb);
  float lSE = luma(texture(uTex, vUV + vec2( uTexel.x,  uTexel.y)).rgb);

  vec2 dir;
  dir.x = -((lNW + lNE) - (lSW + lSE));
  dir.y =  ((lNW + lSW) - (lNE + lSE));

  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
  float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * uTexel;

  vec3 rgbA = 0.5 * (
    texture(uTex, vUV + dir * (1.0 / 3.0 - 0.5)).rgb +
    texture(uTex, vUV + dir * (2.0 / 3.0 - 0.5)).rgb
  );
  vec3 rgbB = rgbA * 0.5 + 0.25 * (
    texture(uTex, vUV + dir * -0.5).rgb +
    texture(uTex, vUV + dir *  0.5).rgb
  );
  float lB = luma(rgbB);
  fragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
}
`;
