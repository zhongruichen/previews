import * as THREE from 'three';
import { GLOBAL_UNIFORMS } from '../core/materials.js';
import { POOL } from '../core/layout.js';
import { getSoftGlowTexture } from '../core/textures.js';

/**
 * 1. 水果塔果冻池水顶面着色器（清透蓝果冻 + 色块平涂波光/倒影 + 阵风细纹 + 岸边泡沫 + 落叶涟漪 + 氛围染色）
 */
export function createJellyWaterMaterial() {
  const ripples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0));
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunVis: GLOBAL_UNIFORMS.uSunVis,
      uWaterMoodTint: GLOBAL_UNIFORMS.uWaterMoodTint,
      uPoolCenter: { value: new THREE.Vector2(POOL.x, POOL.z) },
      uPoolRadius: { value: POOL.innerRadius },
      uRipples: { value: ripples },
      uWindGust: { value: 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w = sin(wp.x * 1.35 + uTime * 1.33) * 0.006
                + cos(wp.z * 1.65 - uTime * 2.02) * 0.005
                + sin((wp.x + wp.z) * 0.9 + uTime * 0.85) * 0.004;
        wp.y += w;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunVis;
      uniform vec3 uWaterMoodTint;
      uniform vec2 uPoolCenter;
      uniform float uPoolRadius;
      uniform vec4 uRipples[8];
      uniform float uWindGust;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec2 poolDelta = vWorldPos.xz - uPoolCenter;
        float dist = length(poolDelta);
        float edgeRatio = clamp(dist / uPoolRadius, 0.0, 1.0);

        // 三阶果冻清透蓝渐变（岸边清亮天蓝 -> 中心果冻钴蓝）
        vec3 shallowCol = vec3(0.48, 0.86, 0.98);
        vec3 midCol = vec3(0.22, 0.67, 0.90);
        vec3 deepCol = vec3(0.14, 0.48, 0.78);
        vec3 baseCol = mix(deepCol, midCol, smoothstep(0.25, 0.65, edgeRatio));
        baseCol = mix(baseCol, shallowCol, smoothstep(0.72, 0.96, edgeRatio));

        // 色块化平涂波光
        vec2 p = vWorldPos.xz * 1.25;
        float waveA = sin(p.x * 2.3 + uTime * 1.1 + cos(p.y * 1.9 - uTime * 0.8));
        float waveB = cos(p.y * 2.5 - uTime * 0.9 + sin(p.x * 2.1 + uTime * 1.2));
        float celSparkle = step(0.68, (waveA * waveB) * 0.5 + 0.5);
        baseCol = mix(baseCol, vec3(0.86, 0.97, 1.0), celSparkle * 0.45 * uSunVis);

        // 阵风掠过水面时的细腻高频动态风纹波光
        if (uWindGust > 0.001) {
          vec2 gp = vWorldPos.xz * 4.8;
          float g1 = sin(gp.x * 2.1 + gp.y * 1.15 + uTime * 5.2);
          float g2 = cos(gp.x * 1.4 - gp.y * 2.6 + uTime * 4.1);
          float windGlint = smoothstep(0.62, 0.88, (g1 * g2) * 0.5 + 0.5);
          baseCol = mix(baseCol, vec3(0.92, 0.99, 1.0), windGlint * clamp(uWindGust, 0.0, 1.0) * 0.32 * uSunVis);
        }

        // 色块化秋景倒影暗示（暖金银杏与朱红鸟居色块）
        float reflBand = step(0.45, sin(vWorldPos.x * 0.85 + sin(vWorldPos.z * 1.4 + uTime * 0.9) * 0.4));
        vec3 autumnRefl = mix(vec3(0.95, 0.78, 0.35), vec3(0.86, 0.32, 0.22), smoothstep(-1.0, 2.5, vWorldPos.x));
        baseCol = mix(baseCol, autumnRefl, reflBand * 0.14 * uSunVis);

        // 塔皮岸边平涂白沫边（防 atan(0,0) 奇点）
        float poolAngle = atan(poolDelta.y, abs(poolDelta.x) + abs(poolDelta.y) < 1e-5 ? 1e-5 : poolDelta.x);
        float foam = smoothstep(0.92, 0.985, edgeRatio + sin(poolAngle * 18.0 + uTime * 1.6) * 0.015);
        baseCol = mix(baseCol, vec3(0.95, 0.99, 1.0), foam * 0.75);

        // 落叶涟漪扩散环
        float rippleAlpha = 0.0;
        for (int i = 0; i < 8; i++) {
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age >= 0.0 && age < 2.2) {
            float life = clamp(1.0 - age / 2.2, 0.0, 1.0);
            float rad = 0.04 + 0.42 * (1.0 - pow(life, 2.0));
            float d = abs(length(vWorldPos.xz - rp.xy) - rad);
            float ring = smoothstep(0.032, 0.008, d) * pow(life, 1.4);
            rippleAlpha = max(rippleAlpha, ring);
          }
        }
        baseCol = mix(baseCol, vec3(0.97, 1.0, 1.0), rippleAlpha * 0.85);

        // 按午后 / 黄昏 / 观星夜氛围调制水面与泡沫亮度色调
        baseCol *= uWaterMoodTint;

        float alpha = mix(0.68, 0.46, smoothstep(0.55, 0.96, edgeRatio));
        alpha = max(alpha, max(foam * 0.85, rippleAlpha * 0.9));
        gl_FragColor = vec4(baseCol, alpha);
      }
    `,
  });
}

/**
 * 2. 水池前缘与切角垂直断面果冻水着色器（与水面波函数同步，无缝闭合 + 氛围染色）
 */
export function createWaterCrossSectionMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunVis: GLOBAL_UNIFORMS.uSunVis,
      uWaterMoodTint: GLOBAL_UNIFORMS.uWaterMoodTint,
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // 仅顶部行随水面波同步起伏
        if (uv.y > 0.95) {
          float w = sin(wp.x * 1.35 + uTime * 1.33) * 0.006
                  + cos(wp.z * 1.65 - uTime * 2.02) * 0.005
                  + sin((wp.x + wp.z) * 0.9 + uTime * 0.85) * 0.004;
          wp.y += w;
        }
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uSunVis;
      uniform vec3 uWaterMoodTint;
      varying vec2 vUv;
      void main() {
        vec3 topCol = vec3(0.45, 0.84, 0.98);
        vec3 botCol = vec3(0.16, 0.50, 0.82);
        vec3 col = mix(botCol, topCol, smoothstep(0.0, 1.0, vUv.y));
        // 动漫玻璃/果冻切面斜向高光条
        float diag = fract(vUv.x * 2.2 - vUv.y * 0.65);
        float sheen = (step(0.18, diag) - step(0.24, diag)) + (step(0.28, diag) - step(0.30, diag));
        col += vec3(0.75, 0.95, 1.0) * sheen * 0.24 * uSunVis;
        // 顶部水线亮边
        float topLine = smoothstep(0.94, 0.99, vUv.y);
        col = mix(col, vec3(0.94, 0.99, 1.0), topLine * 0.72);
        // 随氛围调制断面色泽
        col *= uWaterMoodTint;
        gl_FragColor = vec4(col, mix(0.56, 0.42, vUv.y));
      }
    `,
  });
}

/**
 * 3. A2 柔和菲涅尔体积光柱着色器（强化边缘羽化、轻盈克制、随黄昏暖化与观星夜淡出）
 */
export function createGodRayMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunVis: GLOBAL_UNIFORMS.uSunVis,
      uMoodDusk: GLOBAL_UNIFORMS.uMoodDusk,
      uMoodNight: GLOBAL_UNIFORMS.uMoodNight,
      uColor: { value: new THREE.Color(0xffdca0) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunVis;
      uniform float uMoodDusk;
      uniform float uMoodNight;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec3 nDir = length(vNormal) > 1e-5 ? normalize(vNormal) : vec3(0.0, 1.0, 0.0);
        vec3 vDir = length(vViewDir) > 1e-5 ? normalize(vViewDir) : vec3(0.0, 0.0, 1.0);
        // 强化柔和菲涅尔边缘羽化，消除柱体硬切边
        float ndv = clamp(abs(dot(nDir, vDir)), 0.0, 1.0);
        float edge = pow(smoothstep(0.08, 0.96, ndv), 2.35);
        float vFade = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.58, vUv.y);
        float bands = 0.78 + 0.22 * smoothstep(0.18, 0.82, sin(vUv.x * 15.7 + uTime * 0.22));
        float moodVis = 1.0 - uMoodNight * 0.86;
        vec3 rayCol = mix(uColor, vec3(1.0, 0.68, 0.42), uMoodDusk * 0.75);
        float alpha = edge * vFade * bands * 0.095 * uSunVis * moodVis;
        gl_FragColor = vec4(rayCol, alpha);
      }
    `,
  });
}

/**
 * 4. A2 观星球发光星球着色器（压制核心过曝、保留深蓝与暖金星云层次，防止吞没黄铜环）
 */
export function createOrreryPlanetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uPulse: GLOBAL_UNIFORMS.uOrreryPulse,
      uStudioCloud: GLOBAL_UNIFORMS.uStudioCloud,
      uMoodNight: GLOBAL_UNIFORMS.uMoodNight,
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulse;
      uniform float uStudioCloud;
      uniform float uMoodNight;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vec3 p = length(vPos) > 1e-5 ? normalize(vPos) : vec3(0.0, 1.0, 0.0);
        // 双层流动星云纹理（深靛蓝底 + 钴青流带 + 微妙暖金星脉）
        float flowA = sin(p.x * 5.6 + uTime * 0.75 + sin(p.y * 4.8 - uTime * 0.52))
                    * cos(p.z * 5.8 - uTime * 0.62 + cos(p.x * 3.8 + uTime * 0.44));
        float flowB = sin(p.y * 9.0 - uTime * 0.48 + cos(p.z * 7.5 + p.x * 4.2));
        float band = smoothstep(-0.30, 0.42, flowA);
        float dust = smoothstep(0.15, 0.75, flowB * 0.5 + 0.5);

        vec3 abyssBlue = vec3(0.08, 0.20, 0.54);
        vec3 cerulean = vec3(0.20, 0.56, 0.88);
        vec3 cyanMist = vec3(0.42, 0.82, 0.96);
        vec3 nebulaViolet = vec3(0.28, 0.26, 0.62);
        vec3 warmGold = vec3(0.96, 0.84, 0.56);

        vec3 col = mix(abyssBlue, cerulean, band);
        col = mix(col, cyanMist, smoothstep(0.28, 0.76, flowA) * 0.58);
        col = mix(col, nebulaViolet, dust * (1.0 - band) * 0.38);

        // 精致暖金星云丝与星尘微光
        float goldVein = smoothstep(0.56, 0.84, flowA * 0.72 + flowB * 0.35);
        col = mix(col, warmGold, goldVein * 0.72);

        vec3 nDir = length(vNormal) > 1e-5 ? normalize(vNormal) : vec3(0.0, 1.0, 0.0);
        vec3 vDir = length(vViewDir) > 1e-5 ? normalize(vViewDir) : vec3(0.0, 0.0, 1.0);
        float fresnel = pow(clamp(1.0 - dot(nDir, vDir), 0.0, 1.0), 2.4);
        col += mix(cyanMist, warmGold, 0.62) * fresnel * 0.46;

        // 适度收敛高光上限并进行柔和肩部压缩，防止死白吞没黄铜环与中央星云纹理
        float rawBoost = 0.92 + uStudioCloud * 0.22 + uPulse * 0.36 + uMoodNight * 0.14;
        float boost = min(rawBoost, 1.38);
        vec3 hdrCol = col * boost;
        vec3 finalCol = hdrCol / (vec3(1.0) + hdrCol * 0.22);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * 5. A2 径向柔和微光圆形粒子材质（星尘/浮尘/祈愿光点用，彻底告别硬边方形粒子）
 */
export function createSoftGlowParticleMaterial(colorHex = 0xfff2cc, {
  size = 0.14,
  opacity = 0.85,
  blending = THREE.AdditiveBlending,
  vertexColors = false,
  sizeAttenuation = true,
} = {}) {
  return new THREE.PointsMaterial({
    color: colorHex,
    map: getSoftGlowTexture(),
    size,
    opacity,
    transparent: true,
    depthWrite: false,
    blending,
    vertexColors,
    sizeAttenuation,
    alphaTest: 0.005,
  });
}

/**
 * 6. 三渲二热气 / 青烟丝带着色器（柔化边缘羽化与克制透明度）
 */
export function createSteamMaterial(colorHex = 0xfaf6ee, opacity = 0.38) {
  const softOpacity = opacity > 0.42 ? Math.min(0.42, opacity * 0.72) : opacity;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: softOpacity },
      uWindTilt: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: `
      uniform float uTime;
      uniform vec2 uWindTilt;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float h = uv.y;
        pos.x += sin(h * 6.2 - uTime * 2.1) * 0.055 * h + uWindTilt.x * h * h * 0.55;
        pos.z += cos(h * 5.0 - uTime * 1.7) * 0.045 * h + uWindTilt.y * h * h * 0.55;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float w = clamp(1.0 - abs(vUv.x - 0.5) * 2.0, 0.0, 1.0);
        float n = sin(vUv.y * 10.0 - uTime * 2.2) * 0.5 + 0.5;
        float shape = smoothstep(0.05, 0.78, w * (0.68 + 0.32 * n));
        float fade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
        float softAlpha = smoothstep(0.04, 0.72, shape * fade) * uOpacity;
        if (softAlpha < 0.01) discard;
        gl_FragColor = vec4(uColor, softAlpha);
      }
    `,
  });
}

/**
 * 7. A1 线性空间晴秋渐变天空 + 柔和手绘卷云 + 三段氛围（午后 / 逢魔黄昏 / 蓝调观星夜微星）穹顶着色器
 */
export function createSkyDomeMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunDir: GLOBAL_UNIFORMS.uSunDir,
      uMoodBlend: { value: new THREE.Vector3(1.0, 0.0, 0.0) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uMoodBlend;
      varying vec3 vWorldDir;

      vec3 srgbToLinear(vec3 c) {
        return pow(max(c, vec3(0.0)), vec3(2.2));
      }

      // 确定性 3D 哈希（用于观星夜程序化微星，避免球极畸变）
      float hash31(vec3 p) {
        p = fract(p * vec3(443.8975, 397.2973, 491.1871));
        p += dot(p, p.yxz + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      float starLayer(vec3 dir, float scale, float threshold, float time) {
        vec3 p = dir * scale;
        vec3 id = floor(p);
        vec3 f = fract(p) - 0.5;
        float h = hash31(id);
        if (h < threshold) return 0.0;
        vec3 jitter = vec3(
          hash31(id + 1.7) - 0.5,
          hash31(id + 3.1) - 0.5,
          hash31(id + 5.3) - 0.5
        ) * 0.52;
        float dist = length(f - jitter);
        float radius = mix(0.11, 0.22, (h - threshold) / max(1e-4, 1.0 - threshold));
        float dotMask = smoothstep(radius, 0.0, dist);
        float twinkle = 0.62 + 0.38 * sin(time * (1.1 + h * 2.2) + h * 62.8318);
        return dotMask * twinkle;
      }

      void main() {
        vec3 d = length(vWorldDir) > 1e-5 ? normalize(vWorldDir) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, 0.0, 1.0);

        float wAft = uMoodBlend.x;
        float wDusk = uMoodBlend.y;
        float wNight = uMoodBlend.z;
        float wSum = max(1e-4, wAft + wDusk + wNight);
        wAft /= wSum;
        wDusk /= wSum;
        wNight /= wSum;

        // 1) 默认晴秋午后（线性空间）：清透钴蓝天顶 -> 柔和晴蓝中天 -> 暖浅地平线 -> 柔蓝地平线下雾
        vec3 aftZenith = srgbToLinear(vec3(0.24, 0.52, 0.88));
        vec3 aftMid = srgbToLinear(vec3(0.46, 0.71, 0.94));
        vec3 aftHorizon = srgbToLinear(vec3(0.88, 0.83, 0.75));
        vec3 aftBelowMist = srgbToLinear(vec3(0.56, 0.73, 0.88));
        vec3 aftNadir = srgbToLinear(vec3(0.36, 0.54, 0.74));

        // 2) 逢魔黄昏（线性空间）：深暮靛紫天顶 -> 玫瑰珊瑚中天 -> 暖金杏色晚霞地平线
        vec3 duskZenith = srgbToLinear(vec3(0.16, 0.14, 0.36));
        vec3 duskMid = srgbToLinear(vec3(0.66, 0.34, 0.46));
        vec3 duskHorizon = srgbToLinear(vec3(0.96, 0.56, 0.30));
        vec3 duskBelowMist = srgbToLinear(vec3(0.38, 0.24, 0.38));
        vec3 duskNadir = srgbToLinear(vec3(0.16, 0.13, 0.26));

        // 3) 蓝调观星夜（直接深邃线性值）：深靛蓝星空 -> 静谧夜幕 -> 冷蓝夜雾
        vec3 nightZenith = vec3(0.004, 0.009, 0.028);
        vec3 nightMid = vec3(0.009, 0.018, 0.052);
        vec3 nightHorizon = vec3(0.016, 0.030, 0.072);
        vec3 nightBelowMist = vec3(0.008, 0.015, 0.040);
        vec3 nightNadir = vec3(0.003, 0.007, 0.020);

        vec3 zenith = aftZenith * wAft + duskZenith * wDusk + nightZenith * wNight;
        vec3 midSky = aftMid * wAft + duskMid * wDusk + nightMid * wNight;
        vec3 horizon = aftHorizon * wAft + duskHorizon * wDusk + nightHorizon * wNight;
        vec3 belowMist = aftBelowMist * wAft + duskBelowMist * wDusk + nightBelowMist * wNight;
        vec3 nadir = aftNadir * wAft + duskNadir * wDusk + nightNadir * wNight;

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.25, h));
        col = mix(col, zenith, smoothstep(0.22, 0.74, h));

        // 俯视地平线下（d.y < 0）柔滑过渡到淡晴雾蓝 / 暮紫雾 / 深蓝夜雾
        if (d.y < 0.0) {
          float down = clamp(-d.y, 0.0, 1.0);
          vec3 lowerCol = mix(horizon, belowMist, smoothstep(0.0, 0.30, down));
          col = mix(lowerCol, nadir, smoothstep(0.26, 0.86, down));
        }

        // 斜阳暖金光晕（线性空间；黄昏偏橘金晚霞，观星夜淡化为微弱月晕，严控亮度不触发 Bloom）
        vec3 sunDir = length(uSunDir) > 1e-5 ? normalize(uSunDir) : vec3(0.0, 1.0, 0.0);
        float sunDot = clamp(dot(d, sunDir), 0.0, 1.0);
        vec3 glowCol = srgbToLinear(vec3(0.95, 0.80, 0.52)) * wAft
                     + srgbToLinear(vec3(1.00, 0.56, 0.28)) * wDusk
                     + srgbToLinear(vec3(0.32, 0.46, 0.76)) * wNight;
        float glowPower = mix(0.24, 0.40, wDusk) * (1.0 - wNight * 0.72);
        col += glowCol * pow(sunDot, 8.0) * glowPower;
        float discStrength = (0.36 * wAft + 0.44 * wDusk + 0.16 * wNight);
        vec3 discCol = srgbToLinear(vec3(0.98, 0.93, 0.80)) * wAft
                     + srgbToLinear(vec3(1.00, 0.78, 0.50)) * wDusk
                     + srgbToLinear(vec3(0.76, 0.85, 0.96)) * wNight;
        col += discCol * smoothstep(0.991, 0.998, sunDot) * discStrength;

        // 低频柔和确定性手绘卷云（从 d.y > 0.02 开始可见，随 uTime 缓慢飘移，绝不过曝触发 Bloom）
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.26);
          float drift = uTime * 0.012;
          vec2 warp = vec2(
            sin(cuv.y * 1.15 - drift * 0.7) * 0.55,
            cos(cuv.x * 0.95 + drift * 0.5) * 0.45
          );
          vec2 wuv = cuv + warp;
          float n1 = sin(wuv.x * 1.15 + drift + sin(wuv.y * 1.65) * 0.45);
          float n2 = cos(wuv.y * 1.45 - drift * 0.85 + cos(wuv.x * 1.25) * 0.35);
          float n3 = sin((wuv.x * 0.7 - wuv.y * 0.9) * 2.1 + drift * 1.2);
          float cloudField = (n1 * n2) * 0.38 + n3 * 0.18 + 0.5;
          float altFade = smoothstep(0.02, 0.24, d.y) * smoothstep(0.92, 0.46, d.y);
          float cirrus = smoothstep(0.52, 0.84, cloudField) * altFade;

          vec3 aftCloud = srgbToLinear(vec3(0.96, 0.94, 0.90));
          vec3 duskCloud = srgbToLinear(vec3(0.96, 0.64, 0.44));
          vec3 nightCloud = vec3(0.022, 0.036, 0.072);
          vec3 cloudCol = aftCloud * wAft + duskCloud * wDusk + nightCloud * wNight;
          float cloudOpacity = mix(0.62, 0.22, wNight);
          col = mix(col, cloudCol, cirrus * cloudOpacity);
        }

        // 蓝调观星夜：柔和程序化闪烁微星点（向下延展至 d.y > -0.28 并平滑压暗，俯视全景亦有星海感）
        if (wNight > 0.005 && d.y > -0.28) {
          float aboveHorizon = smoothstep(0.0, 0.20, d.y);
          float belowHorizonFade = smoothstep(-0.28, 0.02, d.y) * 0.45;
          float starFade = mix(belowHorizonFade, 1.0, aboveHorizon);
          float s1 = starLayer(d, 78.0, 0.952, uTime);
          float s2 = starLayer(d, 136.0, 0.968, uTime * 1.15 + 4.2);
          float colorHash = hash31(floor(d * 78.0) + 9.1);
          vec3 starTint = mix(vec3(0.68, 0.80, 1.0), vec3(1.0, 0.86, 0.62), colorHash);
          col += starTint * (s1 * 0.72 + s2 * 0.42) * starFade * wNight;
        }

        // 严格压制天空亮度上限，避免触发 Bloom（阈值 1.08）
        col = min(col, vec3(0.98));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
