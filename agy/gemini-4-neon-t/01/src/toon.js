import * as THREE from 'three';
import { PALETTE, ATELIER, POND } from './config.js';

// Shared global shader uniforms updated every frame in animation.js
export const GLOBAL_UNIFORMS = {
  uTime: { value: 0 },
  // Late-afternoon warm sun from back-center-left/west-ish shining diagonally forward through ginkgo onto pond
  // (Carefully angled so god rays fall through ginkgo crown onto courtyard & pond, NOT across atelier front)
  uSunDir: { value: new THREE.Vector3(-0.22, 0.62, -0.75).normalize() },
  uShadowTint: { value: new THREE.Color(PALETTE.shadowTint) },
  uRimColor: { value: new THREE.Color(PALETTE.rimWarm) },
  // Traveling cloud shadow band across the diorama (XZ)
  uCloudCenter: { value: new THREE.Vector2(-40, -40) },
  uCloudRadius: { value: new THREE.Vector2(13.5, 9.5) },
  uCloudStrength: { value: 0.0 },
  // Wind gust traveling wave from torii (+X, +Z) toward atelier (-X, -Z)
  uGustWave: { value: -100.0 },
  uGustStrength: { value: 0.0 },
  // Global pond-caustic projection strength (dimmed by clouds)
  uCausticFactor: { value: 1.0 },
  uInkColor: { value: new THREE.Color(PALETTE.ink) },
  uOutlineScale: { value: 1.0 },
};

// Crisp stepped cel-shading gradient maps
function makeGradientMap(steps) {
  const n = steps.length;
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const v = Math.round(steps[i] * 255);
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const GRAD_3 = makeGradientMap([0.34, 0.72, 1.0]);
export const GRAD_4 = makeGradientMap([0.28, 0.56, 0.84, 1.0]);
export const GRAD_SOFT = makeGradientMap([0.38, 0.62, 0.82, 0.96, 1.0]);
export const GRAD_2 = makeGradientMap([0.42, 1.0]);

// Material pool cache for simple solid colors to reduce state switches
const solidMatCache = new Map();

/**
 * Create a unified cel-shaded Japanese anime material with:
 * - Stepped toon bands (real Three.js shadow casting & receiving)
 * - Cool blue-violet shadow tint
 * - Warm golden stepped Fresnel rim light (backlit aware)
 * - Sweeping cloud shadow modulation
 * - Optional backlit translucency (leaves, petals, washi)
 * - Optional wind vertex sway
 * - Optional animated pool caustics (for tart rim, under-engawa, atelier ceiling)
 */
export function createToonMaterial(opts = {}) {
  const {
    color = 0xffffff,
    map = null,
    alphaMap = null,
    bumpMap = null,
    bumpScale = 0.02,
    emissive = 0x000000,
    emissiveMap = null,
    emissiveIntensity = 0.0,
    transparent = false,
    opacity = 1.0,
    alphaTest = 0.0,
    side = THREE.FrontSide,
    depthWrite = !transparent,
    vertexColors = false,
    gradient = '3', // '2' | '3' | '4' | 'soft'
    rimStrength = 0.24,
    rimColor = null,
    shadowStrength = 0.30,
    translucency = 0.0,
    translucencyColor = 0xff9436,
    windAmp = 0.0,
    windFreq = 1.9,
    windHeightBase = 0.0,
    caustics = false,
    specStrength = 0.0, // crisp flat anime specular patch (for glazed tiles, brass, polished engawa)
    specPower = 26.0,
    specColor = 0xfff3d4,
    ignoreCloud = false,
    sphereNormalCenter = null, // optional vec3 for Ghibli painterly canopy shading
    polygonOffset = false,
    polygonOffsetFactor = 0,
    polygonOffsetUnits = 0,
  } = opts;

  const gradMap =
    gradient === '2' ? GRAD_2 :
    gradient === '4' ? GRAD_4 :
    gradient === 'soft' ? GRAD_SOFT : GRAD_3;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    alphaMap,
    bumpMap,
    bumpScale,
    emissive,
    emissiveMap,
    emissiveIntensity,
    transparent,
    opacity,
    alphaTest,
    side,
    depthWrite,
    vertexColors,
    gradientMap: gradMap,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
  });

  const hasWind = windAmp > 0.0001;
  const hasSpec = specStrength > 0.0001;
  const hasTrans = translucency > 0.0001;
  const hasSphereN = !!sphereNormalCenter;
  const hasRim = rimStrength > 0.0001;
  const cacheKey = `animeToon_w${hasWind ? 1 : 0}_s${hasSpec ? 1 : 0}_t${hasTrans ? 1 : 0}_c${caustics ? 1 : 0}_n${hasSphereN ? 1 : 0}_i${ignoreCloud ? 1 : 0}_r${hasRim ? 1 : 0}`;

  mat.customProgramCacheKey = () => cacheKey;
  mat.userData.animeUniforms = {
    uRimStrength: { value: rimStrength },
    uRimColorLocal: { value: new THREE.Color(rimColor !== null ? rimColor : PALETTE.rimWarm) },
    uShadowStrength: { value: shadowStrength },
    uTranslucency: { value: translucency },
    uTransColor: { value: new THREE.Color(translucencyColor) },
    uWindAmp: { value: windAmp },
    uWindFreq: { value: windFreq },
    uWindBase: { value: windHeightBase },
    uSpecStrength: { value: specStrength },
    uSpecPower: { value: specPower },
    uSpecColor: { value: new THREE.Color(specColor) },
    uSphereCenter: { value: sphereNormalCenter ? sphereNormalCenter.clone() : new THREE.Vector3() },
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, GLOBAL_UNIFORMS, mat.userData.animeUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uGustWave;
        uniform float uGustStrength;
        uniform float uWindAmp;
        uniform float uWindFreq;
        uniform float uWindBase;
        varying vec3 vAnimeWorldPos;
        varying vec3 vAnimeWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${hasWind ? `
        vec4 _wTmp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          _wTmp = instanceMatrix * _wTmp;
        #endif
        _wTmp = modelMatrix * _wTmp;
        float _hMask = clamp(transformed.y - uWindBase, 0.0, 2.5);
        float _phase = _wTmp.x * 0.72 + _wTmp.z * 0.58;
        // Traveling gust front from (+X, +Z) toward (-X, -Z)
        float _waveCoord = -(_wTmp.x * 0.65 + _wTmp.z * 0.76);
        float _gustLocal = uGustStrength * exp(-pow((_waveCoord - uGustWave) * 0.19, 2.0));
        float _sway = (sin(uTime * uWindFreq + _phase) * 0.65 + sin(uTime * (uWindFreq * 1.83) + _phase * 1.7) * 0.35) * uWindAmp;
        _sway += _gustLocal * uWindAmp * 3.1 * (0.65 + 0.35 * sin(uTime * 6.4 + _phase * 2.1));
        transformed.x -= _sway * _hMask * 0.72;
        transformed.z -= _sway * _hMask * 0.69;
        ` : ''}`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 _awp = vec4(transformed, 1.0);
        vec3 _awn = objectNormal;
        #ifdef USE_INSTANCING
          _awp = instanceMatrix * _awp;
          _awn = mat3(instanceMatrix) * _awn;
        #endif
        _awp = modelMatrix * _awp;
        vAnimeWorldPos = _awp.xyz;
        vAnimeWorldNormal = normalize(mat3(modelMatrix) * _awn);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uShadowTint;
        uniform vec2 uCloudCenter;
        uniform vec2 uCloudRadius;
        uniform float uCloudStrength;
        uniform float uCausticFactor;
        uniform float uRimStrength;
        uniform vec3 uRimColorLocal;
        uniform float uShadowStrength;
        uniform float uTranslucency;
        uniform vec3 uTransColor;
        uniform float uSpecStrength;
        uniform float uSpecPower;
        uniform vec3 uSpecColor;
        varying vec3 vAnimeWorldPos;
        varying vec3 vAnimeWorldNormal;`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 _N = normalize(vAnimeWorldNormal);
          if (!gl_FrontFacing) _N = -_N;
          vec3 _V = normalize(cameraPosition - vAnimeWorldPos);
          vec3 _L = normalize(uSunDir);

          // Soft-stepped traveling cloud shadow in XZ
          float _cloud = 0.0;
          ${ignoreCloud ? '' : `
          vec2 _cd = (vAnimeWorldPos.xz - uCloudCenter) / uCloudRadius;
          float _cShape = length(_cd) + 0.14 * sin(_cd.x * 3.8 + uTime * 0.15) * cos(_cd.y * 3.2);
          _cloud = (1.0 - smoothstep(0.55, 1.08, _cShape)) * uCloudStrength;
          // Inside the atelier, keep shadows slightly deeper so the glowing orrery pops
          float _inRoom = step(${ATELIER.xMin.toFixed(2)}, vAnimeWorldPos.x) * step(vAnimeWorldPos.x, ${ATELIER.xMax.toFixed(2)})
                        * step(${ATELIER.zMin.toFixed(2)}, vAnimeWorldPos.z) * step(vAnimeWorldPos.z, ${ATELIER.zMax.toFixed(2)})
                        * step(${ATELIER.floorY.toFixed(2)}, vAnimeWorldPos.y) * step(vAnimeWorldPos.y, ${(ATELIER.ridgeY - 0.1).toFixed(2)});
          float _cloudDim = mix(1.0, 0.62 - 0.14 * _inRoom, _cloud);
          outgoingLight = mix(outgoingLight * uShadowTint * 1.38, outgoingLight, mix(1.0, 0.72, _cloud)) * _cloudDim;
          `}

          // Cool blue-violet tint inside darker shadowed areas
          float _lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
          float _darkMask = 1.0 - smoothstep(0.06, 0.36, _lum);
          outgoingLight = mix(outgoingLight, outgoingLight * (vec3(0.76, 0.79, 1.08)) + uShadowTint * 0.045, _darkMask * uShadowStrength);

          // Slight warm-sky hemisphere bounce from below/above for anime crispness
          float _sunVis = 1.0 - _cloud * 0.88;

          ${hasRim ? `
          // Crisp anime stepped golden rim light on backlit / sun-grazed silhouettes
          float _fres = 1.0 - max(dot(_N, _V), 0.0);
          float _sunWrap = smoothstep(-0.35, 0.55, dot(_N, _L) + 0.35 * max(dot(-_V, _L), 0.0));
          float _rimBand = smoothstep(0.56, 0.70, _fres) * _sunWrap * _sunVis;
          outgoingLight += uRimColorLocal * (_rimBand * uRimStrength);
          ` : ''}

          ${hasTrans ? `
          // Warm glowing backlit leaf / petal / washi translucency
          float _back = pow(clamp(dot(_V, -_L + _N * 0.38), 0.0, 1.0), 2.2);
          float _tBand = smoothstep(0.18, 0.78, _back) * _sunVis;
          outgoingLight += uTransColor * (_tBand * uTranslucency);
          ` : ''}

          ${hasSpec ? `
          // Flat cel-stepped specular highlight
          vec3 _H = normalize(_L + _V);
          float _nh = pow(max(dot(_N, _H), 0.0), uSpecPower);
          float _sBand = smoothstep(0.32, 0.42, _nh) * _sunVis;
          outgoingLight += uSpecColor * (_sBand * uSpecStrength);
          ` : ''}

          ${caustics ? `
          // Stylized anime pool caustic shimmer projected onto tart inner crust, under-engawa & atelier ceiling
          vec2 _cp = vAnimeWorldPos.xz * 1.65 + vec2(uTime * 0.42, -uTime * 0.31);
          float _w1 = sin(_cp.x * 2.1 + sin(_cp.y * 1.9 + uTime * 0.7));
          float _w2 = sin(_cp.y * 2.4 - cos(_cp.x * 2.0 - uTime * 0.85));
          float _cv = smoothstep(0.62, 0.78, abs(_w1 * _w2));
          float _dPond = length(vAnimeWorldPos.xz - vec2(${POND.cx.toFixed(2)}, ${POND.cz.toFixed(2)}));
          float _cMask = smoothstep(14.0, 2.0, _dPond);
          outgoingLight += vec3(0.45, 0.86, 1.0) * (_cv * 0.16 * _cMask * uCausticFactor * _sunVis);
          ` : ''}
        }
        #include <opaque_fragment>`
      );
  };

  return mat;
}

// Fast cached solid-color toon material for small repeated props
export function getSolidToon(color, extra = {}) {
  const key = `${color}_${extra.rimStrength ?? 0.22}_${extra.specStrength ?? 0}_${extra.gradient ?? '3'}_${extra.shadowStrength ?? 0.3}_${extra.side ?? 0}_${extra.caustics ? 1 : 0}`;
  let m = solidMatCache.get(key);
  if (!m) {
    m = createToonMaterial({ color, ...extra });
    solidMatCache.set(key, m);
  }
  return m;
}

// Compute averaged smooth normals by rounded vertex position so sharp boxes extrude without split corners
const smoothGeoCache = new WeakMap();
function getSmoothNormalGeometry(geometry) {
  let cached = smoothGeoCache.get(geometry);
  if (cached) return cached;

  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  if (!pos) return geometry;
  if (!norm) geometry.computeVertexNormals();
  const nAttr = geometry.attributes.normal;

  const map = new Map();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nAttr, i);
    const key = `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
    let acc = map.get(key);
    if (!acc) {
      acc = new THREE.Vector3();
      map.set(key, acc);
    }
    acc.add(n);
  }
  for (const acc of map.values()) {
    if (acc.lengthSq() > 1e-8) acc.normalize();
  }

  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
    const acc = map.get(key);
    out[i * 3] = acc.x;
    out[i * 3 + 1] = acc.y;
    out[i * 3 + 2] = acc.z;
  }

  const clone = geometry.clone();
  clone.setAttribute('aOutlineNormal', new THREE.BufferAttribute(out, 3));
  smoothGeoCache.set(geometry, clone);
  return clone;
}

const outlineMatCache = new Map();
function getOutlineMaterial(thickness, color = PALETTE.ink) {
  const key = `${thickness.toFixed(4)}_${color}`;
  let mat = outlineMatCache.get(key);
  if (!mat) {
    mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uThickness: { value: thickness },
        uColor: { value: new THREE.Color(color) },
        uOutlineScale: GLOBAL_UNIFORMS.uOutlineScale,
      },
      vertexShader: `
        attribute vec3 aOutlineNormal;
        uniform float uThickness;
        uniform float uOutlineScale;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float dist = length(cameraPosition - wp.xyz);
          // Delicate, consistent ink width across panorama & close-ups
          float w = uThickness * uOutlineScale * clamp(dist * 0.048, 0.36, 1.65);
          vec3 n = length(aOutlineNormal) > 0.01 ? normalize(aOutlineNormal) : normal;
          vec3 extruded = position + n * w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        void main() {
          gl_FragColor = vec4(uColor, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    outlineMatCache.set(key, mat);
  }
  return mat;
}

/**
 * Attach a crisp, gap-free inverse-hull anime ink outline child to a mesh.
 */
export function addOutline(mesh, thickness = 0.022, color = PALETTE.ink) {
  if (!mesh || !mesh.geometry) return null;
  const geo = getSmoothNormalGeometry(mesh.geometry);
  const om = new THREE.Mesh(geo, getOutlineMaterial(thickness, color));
  om.castShadow = false;
  om.receiveShadow = false;
  om.name = `${mesh.name || 'mesh'}_outline`;
  mesh.add(om);
  return om;
}

/**
 * Convenience: create a shadow-casting toon mesh with optional outline.
 */
export function makeMesh(geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive !== false;
  if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale !== undefined) {
    if (Array.isArray(opts.scale)) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    else m.scale.setScalar(opts.scale);
  }
  if (opts.outline) {
    addOutline(m, typeof opts.outline === 'number' ? opts.outline : 0.02, opts.outlineColor || PALETTE.ink);
  }
  if (opts.name) m.name = opts.name;
  return m;
}

/**
 * Set custom shadow flags on all meshes inside a group (ignoring outlines).
 */
export function setShadows(root, cast = true, receive = true) {
  root.traverse((obj) => {
    if (obj.isMesh && !obj.name.endsWith('_outline')) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
    }
  });
}

/**
 * Clear late-afternoon Japanese anime sky dome with thin wispy drifting cirrus clouds.
 */
export function createSkyDome() {
  const geo = new THREE.SphereGeometry(140, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uSunDir: GLOBAL_UNIFORMS.uSunDir,
      uCloudStrength: GLOBAL_UNIFORMS.uCloudStrength,
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uCloudStrength;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 sun = normalize(uSunDir);
        float h = d.y;

        // Crisp clear late-afternoon Japanese anime sky (true linear RGB for ACES + sRGB!)
        // Vivid azure zenith -> luminous pale-blue mid -> warm apricot-gold horizon -> soft sky-blue lower backdrop
        vec3 zenith  = vec3(0.06, 0.24, 0.64);
        vec3 midSky  = vec3(0.20, 0.48, 0.84);
        vec3 lowSky  = vec3(0.42, 0.66, 0.90);
        vec3 horizon = vec3(0.95, 0.72, 0.48);
        vec3 lower   = vec3(0.32, 0.52, 0.76);
        vec3 nadir   = vec3(0.18, 0.34, 0.58);

        vec3 col;
        if (h >= 0.0) {
          col = mix(horizon, lowSky, smoothstep(0.0, 0.16, h));
          col = mix(col, midSky, smoothstep(0.14, 0.42, h));
          col = mix(col, zenith, smoothstep(0.38, 0.82, h));
        } else {
          // Keep elevated overview backdrop a dreamy soft sunlit sky-blue warming gently near horizon
          col = mix(horizon, lowSky, smoothstep(0.0, -0.14, h));
          col = mix(col, lower, smoothstep(-0.12, -0.42, h));
          col = mix(col, nadir, smoothstep(-0.40, -0.88, h));
        }

        // Warm golden afternoon solar glow & clean stepped sun halo
        float sunDot = max(dot(d, sun), 0.0);
        float sunVis = 1.0 - uCloudStrength * 0.55;
        col += vec3(0.95, 0.56, 0.22) * pow(sunDot, 3.8) * 0.36 * sunVis;
        col += vec3(1.0, 0.78, 0.44) * pow(sunDot, 18.0) * 0.42 * sunVis;
        float sunDisc = smoothstep(0.9960, 0.9985, sunDot);
        col = mix(col, vec3(1.0, 0.96, 0.84), sunDisc * sunVis);

        // Thin delicate wispy cirrus clouds in the clear autumn sky (also softly reflected in low elevated horizon)
        if (h > -0.22) {
          float hh = abs(h) + 0.26;
          vec2 uv = d.xz / hh * 1.35 + vec2(uTime * 0.008, -uTime * 0.003);
          float streak = fbm(vec2(uv.x * 2.2, uv.y * 0.58));
          float detail = fbm(vec2(uv.x * 4.8 - 1.3, uv.y * 1.7));
          float c = smoothstep(0.50, 0.74, streak * 0.72 + detail * 0.38);
          float cBand = smoothstep(0.14, 0.42, c) * 0.55 + smoothstep(0.50, 0.80, c) * 0.45;
          float fade = smoothstep(-0.22, 0.08, h) * (1.0 - smoothstep(0.70, 0.95, h));
          vec3 cloudCol = mix(vec3(0.96, 0.92, 0.88), vec3(1.0, 0.78, 0.56), pow(sunDot, 1.8) * 0.72);
          col = mix(col, cloudCol, cBand * fade * 0.62);
        }

        // Soft warm-violet veil on passing cloud moments
        col = mix(col, col * vec3(0.88, 0.90, 0.98), uCloudStrength * 0.22);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SkyDome';
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Create 3 warm golden volumetric-style anime god rays slanting from the back sun
 * through the ginkgo crown down onto the courtyard & dessert pond (NOT across atelier front).
 */
export function createGodRays() {
  const group = new THREE.Group();
  group.name = 'GodRays';

  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: GLOBAL_UNIFORMS.uTime,
      uCloudStrength: GLOBAL_UNIFORMS.uCloudStrength,
      uColor: { value: new THREE.Color(0xffe19c) },
      uOpacity: { value: 0.14 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uCloudStrength;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        // Taper top & bottom cleanly
        float vFade = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        // Edge softness (cylinder Fresnel)
        float edge = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 1.45);
        // Subtle stylized anime ray streaks
        float streak = 0.72 + 0.28 * step(0.15, sin(vUv.x * 18.84 + uTime * 0.22));
        float vis = (1.0 - uCloudStrength * 0.86);
        float a = vFade * edge * streak * uOpacity * vis;
        if (a < 0.002) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });

  // Sun direction points FROM origin TO sun (-0.36, 0.56, -0.74),
  // so rays travel along (+0.36, -0.56, +0.74) through ginkgo (~0, 9.5, -5.2) toward pond/courtyard!
  const rayDir = GLOBAL_UNIFORMS.uSunDir.value.clone().negate().normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, rayDir.clone().negate());

  const specs = [
    // Anchored inside the ginkgo crown (~(-0.15, 9.2, -5.15)), slanting forward onto courtyard & pond (not across atelier front)
    { source: [-0.85, 9.4, -4.6], rt: 0.62, rb: 1.85, len: 14.8 },
    { source: [0.35, 9.6, -5.2],  rt: 0.72, rb: 2.05, len: 15.6 },
    { source: [1.45, 8.9, -4.7],  rt: 0.50, rb: 1.52, len: 13.8 },
  ];

  for (const s of specs) {
    const geo = new THREE.CylinderGeometry(s.rt, s.rb, s.len, 18, 1, true);
    const m = new THREE.Mesh(geo, rayMat);
    const center = new THREE.Vector3(...s.source).addScaledVector(rayDir, s.len * 0.48);
    m.position.copy(center);
    m.quaternion.copy(quat);
    m.renderOrder = 6;
    group.add(m);
  }

  // Dedicated gentle skylight beam falling through atelier circular skylight onto the orrery!
  const skyRayMat = rayMat.clone();
  skyRayMat.uniforms = {
    uTime: GLOBAL_UNIFORMS.uTime,
    uCloudStrength: GLOBAL_UNIFORMS.uCloudStrength,
    uColor: { value: new THREE.Color(0xffecc0) },
    uOpacity: { value: 0.16 },
  };
  const skyGeo = new THREE.CylinderGeometry(0.42, 0.92, 4.1, 16, 1, true);
  const skyRay = new THREE.Mesh(skyGeo, skyRayMat);
  const skyTop = new THREE.Vector3(ATELIER.skylightX, 5.95, ATELIER.skylightZ);
  const skyBot = new THREE.Vector3(ATELIER.orreryX, 2.35, ATELIER.orreryZ);
  skyRay.position.copy(skyTop).lerp(skyBot, 0.5);
  skyRay.quaternion.setFromUnitVectors(up, skyTop.clone().sub(skyBot).normalize());
  skyRay.renderOrder = 6;
  group.add(skyRay);

  return { group, rayMat, skyRayMat };
}
