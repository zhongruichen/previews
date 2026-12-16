import * as THREE from 'three';
import { STUDIO } from './layout.js';
import { getTexture } from './textures.js';

/** 统一秋日三渲二配色表 */
export const PALETTE = Object.freeze({
  // 暖秋主色
  mapleDeep: 0xb6271f,
  mapleOrange: 0xe65b28,
  mapleBright: 0xf27b35,
  ginkgoGold: 0xf2be2a,
  ginkgoBright: 0xffe066,
  persimmon: 0xee6c22,
  // 神社与庭院朱红呼应
  vermilion: 0xd43b28,
  vermilionAged: 0xc44835,
  crimsonCloth: 0xc92528,
  spiderLily: 0xea2834,
  // 地面与自然
  mossLight: 0x6f9946,
  mossDeep: 0x476b36,
  whiteSand: 0xf2ecdf,
  soilHumus: 0x453124,
  soilBrown: 0x7b543a,
  soilGravel: 0x8b7b6c,
  bedrock: 0x5c5c66,
  stone: 0x9b9892,
  stoneDark: 0x6e6d73,
  // 建筑木瓦
  darkWood: 0x7d5843,
  warmWood: 0xa8744e,
  engawaWood: 0xc48b5e,
  plasterWhite: 0xf4eee2,
  roofTile: 0x3b3f4a,
  bamboo: 0x76924a,
  bambooDry: 0xb7a063,
  // 甜点水池
  tartCrust: 0xe2a64f,
  tartToasted: 0xb96c2a,
  limeGreen: 0x8cd038,
  starfruit: 0xf4dc52,
  blueberry: 0x2e3b6e,
  silverMetal: 0xd8e0e8,
  // 观星与灯具
  brass: 0xd8a846,
  tinBucket: 0x9aa4ae,
  orreryBlue: 0x58b8ff,
  orreryGold: 0xffe394,
  lanternWarm: 0xffd27a,
  washiPaper: 0xf9f1dc,
  // 阴影冷色基准
  shadowTint: 0x44477a,
});

/** 全局共享着色器 Uniform（每帧由 main.js 统一更新） */
export const GLOBAL_UNIFORMS = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.42, 0.56, -0.71).normalize() },
  uShadowTint: { value: new THREE.Color(0x4a4d82) },
  uRimColor: { value: new THREE.Color(0xffd68a) },
  uWaterMoodTint: { value: new THREE.Color(1, 1, 1) },
  uCloudCenter: { value: new THREE.Vector2(20, 10) },
  uCloudRadius: { value: new THREE.Vector2(11.5, 9.5) },
  uStudioCloud: { value: 0.0 },
  uSunVis: { value: 1.0 },
  uOrreryPos: { value: new THREE.Vector3(STUDIO.orrery.x, STUDIO.orrery.y, STUDIO.orrery.z) },
  uOrreryRot: { value: 0.0 },
  uOrreryPulse: { value: 0.0 },
  uStarProjTex: { value: null },
  uMoodDusk: { value: 0.0 },
  uMoodNight: { value: 0.0 },
};

let toonGradientMap = null;

function getToonGradientMap() {
  if (toonGradientMap) return toonGradientMap;
  // 4 阶卡通色阶（保留干净手绘感并确保阴影带不黑死）
  const data = new Uint8Array([
    104, 104, 104, 255,
    158, 158, 158, 255,
    214, 214, 214, 255,
    255, 255, 255, 255,
  ]);
  toonGradientMap = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  toonGradientMap.minFilter = THREE.NearestFilter;
  toonGradientMap.magFilter = THREE.NearestFilter;
  toonGradientMap.generateMipmaps = false;
  toonGradientMap.needsUpdate = true;
  return toonGradientMap;
}

/**
 * 统一三渲二材质工厂
 * 自动注入：蓝紫冷调阴影混合、逆光暖金亮边、云影掠过压暗、可选焦散波光、可选室内星座投影、可选叶片背光透射、黄昏/观星夜室内暖光与星图增强
 */
export function createToonMaterial({
  color = 0xffffff,
  map = null,
  emissive = 0x000000,
  emissiveIntensity = 0.0,
  side = THREE.FrontSide,
  transparent = false,
  opacity = 1.0,
  alphaTest = 0.0,
  rimStrength = 0.35,
  subsurface = 0.0,
  interiorFactor = 0.0,
  causticsWeight = 0.0,
  starProjWeight = 0.0,
  vertexColors = false,
  depthWrite = true,
} = {}) {
  if (!GLOBAL_UNIFORMS.uStarProjTex.value) {
    GLOBAL_UNIFORMS.uStarProjTex.value = getTexture('constellationProj');
  }

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    emissive,
    emissiveIntensity,
    gradientMap: getToonGradientMap(),
    side,
    transparent,
    opacity,
    alphaTest,
    vertexColors,
    depthWrite,
  });

  mat.userData.toonParams = { rimStrength, subsurface, interiorFactor, causticsWeight, starProjWeight };

  mat.customProgramCacheKey = () => 'autumn-toon-v2';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = GLOBAL_UNIFORMS.uTime;
    shader.uniforms.uSunDir = GLOBAL_UNIFORMS.uSunDir;
    shader.uniforms.uShadowTint = GLOBAL_UNIFORMS.uShadowTint;
    shader.uniforms.uRimColor = GLOBAL_UNIFORMS.uRimColor;
    shader.uniforms.uCloudCenter = GLOBAL_UNIFORMS.uCloudCenter;
    shader.uniforms.uCloudRadius = GLOBAL_UNIFORMS.uCloudRadius;
    shader.uniforms.uStudioCloud = GLOBAL_UNIFORMS.uStudioCloud;
    shader.uniforms.uSunVis = GLOBAL_UNIFORMS.uSunVis;
    shader.uniforms.uOrreryPos = GLOBAL_UNIFORMS.uOrreryPos;
    shader.uniforms.uOrreryRot = GLOBAL_UNIFORMS.uOrreryRot;
    shader.uniforms.uOrreryPulse = GLOBAL_UNIFORMS.uOrreryPulse;
    shader.uniforms.uStarProjTex = GLOBAL_UNIFORMS.uStarProjTex;
    shader.uniforms.uMoodDusk = GLOBAL_UNIFORMS.uMoodDusk;
    shader.uniforms.uMoodNight = GLOBAL_UNIFORMS.uMoodNight;

    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uSubsurface = { value: subsurface };
    shader.uniforms.uInteriorFactor = { value: interiorFactor };
    shader.uniforms.uCausticsWeight = { value: causticsWeight };
    shader.uniforms.uStarProjWeight = { value: starProjWeight };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp;
        vWorldPos = wp.xyz;
        vec3 wNorm = inverseTransformDirection( transformedNormal, viewMatrix );
        vWorldNormal = length( wNorm ) > 1e-5 ? normalize( wNorm ) : vec3( 0.0, 1.0, 0.0 );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uShadowTint;
        uniform vec3 uRimColor;
        uniform vec2 uCloudCenter;
        uniform vec2 uCloudRadius;
        uniform float uStudioCloud;
        uniform float uSunVis;
        uniform vec3 uOrreryPos;
        uniform float uOrreryRot;
        uniform float uOrreryPulse;
        uniform sampler2D uStarProjTex;
        uniform float uMoodDusk;
        uniform float uMoodNight;
        uniform float uRimStrength;
        uniform float uSubsurface;
        uniform float uInteriorFactor;
        uniform float uCausticsWeight;
        uniform float uStarProjWeight;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        vec3 N = length(vWorldNormal) > 1e-5 ? normalize(vWorldNormal) : vec3(0.0, 1.0, 0.0);
        vec3 viewVec = cameraPosition - vWorldPos;
        vec3 V = length(viewVec) > 1e-5 ? normalize(viewVec) : vec3(0.0, 0.0, 1.0);
        vec3 L = length(uSunDir) > 1e-5 ? normalize(uSunDir) : vec3(0.0, 1.0, 0.0);

        // 局部云影遮蔽系数
        vec2 cDiff = (vWorldPos.xz - uCloudCenter) / uCloudRadius;
        float localCloud = 1.0 - smoothstep(0.45, 1.15, length(cDiff));
        float sunMask = 1.0 - localCloud * 0.58;
        float daySunFactor = 1.0 - uMoodNight * 0.78;

        // 蓝紫冷调阴影染色（压暗背光面并偏蓝紫，保留暗部层次避免黑死）
        float ndotl = dot(N, L);
        float shadowBand = 1.0 - smoothstep(-0.15, 0.25, ndotl);
        vec3 shadowTintCol = max(gl_FragColor.rgb * (uShadowTint * 1.45 + vec3(0.22, 0.24, 0.32)), gl_FragColor.rgb * 0.58);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, shadowTintCol, shadowBand * 0.34);

        // 云影经过局部压暗（室内受压暗幅度更高以凸显观星球）
        float cloudDim = mix(1.0, mix(0.62, 0.44, uInteriorFactor), localCloud);
        gl_FragColor.rgb *= cloudDim;

        // 黄昏 / 观星夜下柔和增强画室内部暖灯漫反射氛围
        if (uInteriorFactor > 0.001) {
          float warmInteriorLift = uMoodDusk * 0.075 + uMoodNight * 0.16;
          gl_FragColor.rgb += diffuseColor.rgb * vec3(1.0, 0.76, 0.44) * uInteriorFactor * warmInteriorLift;
        }

        // 逆光暖金色亮边（Rim Light）
        if (uRimStrength > 0.001) {
          float fresnel = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.0);
          float rimGate = smoothstep(-0.25, 0.55, ndotl) * sunMask * daySunFactor * (1.0 - uInteriorFactor * 0.65);
          float rimStep = smoothstep(0.42, 0.58, fresnel * rimGate);
          gl_FragColor.rgb += uRimColor * rimStep * uRimStrength * 0.45;
        }

        // 叶片/花瓣背光透射（Subsurface）
        if (uSubsurface > 0.001) {
          float backLit = pow(clamp(dot(V, -L + N * 0.35), 0.0, 1.0), 2.5) * sunMask * daySunFactor;
          float sssStep = smoothstep(0.25, 0.65, backLit);
          gl_FragColor.rgb += diffuseColor.rgb * vec3(1.15, 0.72, 0.28) * sssStep * uSubsurface * 0.55;
        }

        // 池水摇曳波光 Caustics（塔皮岸、檐廊底、画室天花板）
        if (uCausticsWeight > 0.001) {
          vec2 cuv = vWorldPos.xz * 0.62 + vWorldPos.y * 0.25;
          float c1 = sin(cuv.x * 3.1 + uTime * 1.4 + sin(cuv.y * 2.7 - uTime * 1.1));
          float c2 = cos(cuv.y * 3.4 - uTime * 1.2 + cos(cuv.x * 2.9 + uTime * 0.9));
          float caust = smoothstep(0.52, 0.78, (c1 * c2) * 0.5 + 0.5);
          vec3 caustCol = mix(vec3(0.68, 0.92, 1.0), vec3(0.95, 0.78, 0.62), uMoodDusk * 0.55);
          gl_FragColor.rgb += caustCol * caust * uCausticsWeight * sunMask * (0.28 * (1.0 - uMoodNight * 0.55));
        }

        // 观星球投射在天花板与墙面的旋转星座光点（黄昏/夜模式下显著提升可见度）
        if (uStarProjWeight > 0.001) {
          vec3 orreryDelta = vWorldPos - uOrreryPos;
          float orreryDist = length(orreryDelta);
          vec3 dir = orreryDist > 1e-5 ? (orreryDelta / orreryDist) : vec3(0.0, 1.0, 0.0);
          float distFade = 1.0 - smoothstep(3.8, 5.6, orreryDist);
          float facing = smoothstep(-0.05, 0.35, dot(N, -dir));
          float cs = cos(uOrreryRot);
          float sn = sin(uOrreryRot);
          vec3 rdir = vec3(dir.x * cs - dir.z * sn, dir.y, dir.x * sn + dir.z * cs);
          float azim = atan(rdir.z, abs(rdir.x) + abs(rdir.z) < 1e-5 ? 1e-5 : rdir.x);
          vec2 suv = vec2(azim / (2.0 * 3.14159265) + 0.5, asin(clamp(rdir.y, -1.0, 1.0)) / 3.14159265 + 0.5);
          vec3 starCol = texture2D(uStarProjTex, suv).rgb;
          float moodStarBoost = uMoodDusk * 0.55 + uMoodNight * 1.15;
          float starIntensity = mix(0.45, 1.45, uStudioCloud) + moodStarBoost + uOrreryPulse * 0.95;
          gl_FragColor.rgb += starCol * facing * distFade * uStarProjWeight * starIntensity * 0.85;
        }

        #include <dithering_fragment>
        `
      );
  };

  return mat;
}

/** 常用共享材质池 */
let sharedMaterials = null;
export function getSharedMaterials() {
  if (sharedMaterials) return sharedMaterials;
  sharedMaterials = {
    darkWood: createToonMaterial({ color: PALETTE.darkWood, map: getTexture('woodPlank'), rimStrength: 0.22 }),
    warmWood: createToonMaterial({ color: PALETTE.warmWood, map: getTexture('woodPlank'), rimStrength: 0.28 }),
    engawaWood: createToonMaterial({ color: PALETTE.engawaWood, map: getTexture('woodPlank'), rimStrength: 0.42, causticsWeight: 0.45 }),
    plaster: createToonMaterial({ color: PALETTE.plasterWhite, rimStrength: 0.22, interiorFactor: 0.35, starProjWeight: 0.65 }),
    studioCeiling: createToonMaterial({ color: 0x785642, map: getTexture('woodPlank'), interiorFactor: 0.85, causticsWeight: 0.55, starProjWeight: 1.0, rimStrength: 0.1 }),
    roofTile: createToonMaterial({ color: PALETTE.roofTile, rimStrength: 0.45 }),
    vermilion: createToonMaterial({ color: PALETTE.vermilion, rimStrength: 0.38 }),
    vermilionAged: createToonMaterial({ color: PALETTE.vermilionAged, rimStrength: 0.34 }),
    stone: createToonMaterial({ color: PALETTE.stone, rimStrength: 0.25 }),
    stoneDark: createToonMaterial({ color: PALETTE.stoneDark, rimStrength: 0.22 }),
    moss: createToonMaterial({ color: PALETTE.mossLight, rimStrength: 0.42, subsurface: 0.25 }),
    mossDeep: createToonMaterial({ color: PALETTE.mossDeep, rimStrength: 0.35 }),
    brass: createToonMaterial({ color: PALETTE.brass, rimStrength: 0.65, emissive: 0x3a2608, emissiveIntensity: 0.15 }),
    tin: createToonMaterial({ color: PALETTE.tinBucket, rimStrength: 0.55 }),
    washi: createToonMaterial({ color: PALETTE.washiPaper, emissive: 0xffd280, emissiveIntensity: 0.32, side: THREE.DoubleSide, transparent: true, opacity: 0.92, rimStrength: 0.2 }),
    bamboo: createToonMaterial({ color: PALETTE.bamboo, rimStrength: 0.32 }),
    bambooDry: createToonMaterial({ color: PALETTE.bambooDry, rimStrength: 0.25 }),
    tartCrust: createToonMaterial({ color: PALETTE.tartCrust, rimStrength: 0.36, causticsWeight: 0.75 }),
    tartToasted: createToonMaterial({ color: PALETTE.tartToasted, rimStrength: 0.32, causticsWeight: 0.65 }),
    silver: createToonMaterial({ color: PALETTE.silverMetal, rimStrength: 0.72 }),
    crimsonCloth: createToonMaterial({ color: PALETTE.crimsonCloth, rimStrength: 0.32, subsurface: 0.35, side: THREE.DoubleSide }),
    whiteCeramic: createToonMaterial({ color: 0xf8f5ef, rimStrength: 0.48 }),
  };
  return sharedMaterials;
}

export function updateGlobalUniforms(simCtx, cloudCenter) {
  GLOBAL_UNIFORMS.uTime.value = simCtx.t;
  GLOBAL_UNIFORMS.uCloudCenter.value.set(cloudCenter.x, cloudCenter.z);
  GLOBAL_UNIFORMS.uCloudRadius.value.set(cloudCenter.radiusX, cloudCenter.radiusZ);
  GLOBAL_UNIFORMS.uStudioCloud.value = simCtx.studioCloud;
  GLOBAL_UNIFORMS.uSunVis.value = simCtx.sunVisibility;
  GLOBAL_UNIFORMS.uOrreryRot.value = simCtx.orrery.angles[0];
  const interactOrrery = simCtx.interactions ? simCtx.interactions.orreryPulse : 0;
  GLOBAL_UNIFORMS.uOrreryPulse.value = Math.min(1.5, simCtx.orrery.pulse + interactOrrery * 0.95);
  GLOBAL_UNIFORMS.uMoodDusk.value = simCtx.mood ? simCtx.mood.dusk : 0.0;
  GLOBAL_UNIFORMS.uMoodNight.value = simCtx.mood ? simCtx.mood.night : 0.0;
}

/** WebGL Context 恢复后重新标记卡通色阶图上传 */
export function markMaterialsTexturesNeedsUpdate() {
  if (toonGradientMap) {
    toonGradientMap.needsUpdate = true;
  }
  if (GLOBAL_UNIFORMS.uStarProjTex.value) {
    GLOBAL_UNIFORMS.uStarProjTex.value.needsUpdate = true;
  }
}

/** B: 安全释放共享材质池与卡通色阶贴图 */
export function disposeMaterials() {
  if (sharedMaterials) {
    for (const mat of Object.values(sharedMaterials)) {
      if (mat && typeof mat.dispose === 'function') {
        mat.dispose();
      }
    }
    sharedMaterials = null;
  }
  if (toonGradientMap) {
    toonGradientMap.dispose();
    toonGradientMap = null;
  }
  GLOBAL_UNIFORMS.uStarProjTex.value = null;
}

export const dispose = disposeMaterials;
