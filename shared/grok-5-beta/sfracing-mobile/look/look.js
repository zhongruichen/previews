// Look for the SF Racing lite client: the game's 10:30 sky, sun, aerial haze, tone curve, reflections, bay water
// and cheap materials for the baked tiles. Assets sit beside this file.
// Scene light is pre-exposed (sunlit mid grey lands near 0.2), so renderer.toneMappingExposure stays 1.

import { createPost, createEnv, createProbe, createSkyVis, SKYVIS } from './post.js';

const M = {"sunDir":[0.6199,0.6232,0.4768],"sun":[4.5758,4.1938,3.6252],"irr":[0.3098,0.4783,0.7399],"ground":[0.1711,0.1575,0.1384],"hazeA":[0.4965,0.6801,0.8987],"hazeB":[0.0374,0.0283,0.0101],"hazeC":[0.0596,0.0729,0.0316]};
const SHORE = [-2816,-5632,2304,-1280];
const GG = [-2043.366, -3308.662, -0.097854, -0.995201]; // Golden Gate frame: origin and forward axis

const TUNE = {
  exposure: 1.0,
  sun: 1.25,         // multiplier on the calibrated beam
  sunWhite: 0.45,    // share of the beam's warmth removed, as the game's white balance does
  ambient: 1.55,     // multiplier on sky irradiance for world surfaces (game: 1.5 plus bounce)
  ambWhite: 0.3,   // share of the blue cast removed from ambient
  bounce: 1.0,
  env: 1.0,          // reflection strength on PBR materials (cars)
  envLift: 2.6,      // the game shows the sky about this much brighter than its light
  haze: 0.5,
  hazeGain: 0.85,
  sat: 1.1,
  leaf: 0.24,         // share of saturation taken out of loud greens
  contrast: 1.06,
  water: 1.0,
  carFill: 0.35,
  carFillGain: 1.2,
  car: [0.3, 0.18, 1.0, 1.3],      // paint: fill on top, fill on sides, sun, coat
  car3: [0.45, 0.4, 0.08, 1.4],    // paint knee and headroom, glass limit, fill level
  car2: [0.5, 0.6, 0.95, 0.35],     // trim fill at the ground, glass reflection, neutral share of fill, glass body
  skyAO: 1.0,
  shadeWarm: 0.12,   // share of the blue cast taken out of fill light on roads
  grass: [0.68, 0.25, 1.0, 0.0],   // grass: gain, desaturation, strength
};

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const white = (c, k, s = 1) => { const l = lum(c); return c.map((v) => (v + (l - v) * k) * s); };
const f = (v) => (+v).toFixed(5);
const v3 = (c) => `vec3(${c.map(f).join(',')})`;

// GT7 curve (Polyphony Digital, MIT) with the game's photo settings.
const PEAK = 2.5, LIN = 0.444, ALPHA = 0.1, GK = (LIN - 1) / (ALPHA - 1);
const TONE = `
vec3 lkCurve(vec3 x){
  x=max(x*2.5,0.0);
  vec3 toe=mix(0.538*pow(x/0.538,vec3(1.3)),x,smoothstep(0.0,0.538,x));
  vec3 sh=${f(PEAK * LIN + PEAK * GK)}+${f(-PEAK * GK * Math.exp(LIN / GK))}*exp(x*${f(-1 / (GK * PEAK))});
  return min(mix(toe,sh,step(${f(LIN * PEAK)},x)),2.5)*0.4;
}
vec3 CustomToneMapping( vec3 color ) {
  vec3 c=max(color*toneMappingExposure,0.0);
  const vec3 W=vec3(0.2126,0.7152,0.0722);
  float L=max(dot(c,W),1e-5);
  // mild contrast about mid grey, with an open toe
  float s=log2(L/0.18);
  float g=exp2((s*(${f(TUNE.contrast)}-1.0))+0.15*(1.0-smoothstep(-6.0,-2.0,s)));
  c*=g; L*=g;
  vec3 a=lkCurve(c);
  float Lt=lkCurve(vec3(L)).x;
  vec3 b=c*(Lt/L);
  vec3 o=mix(a,b,0.45*(1.0-smoothstep(1.5,6.0,L)));
  float Lo=dot(o,W);
  o=max(mix(vec3(Lo),o,${f(TUNE.sat)}),0.0);
  { // foliage and turf: pull loud greens toward olive
    float gm=max(o.r,max(o.g,o.b)), gn=min(o.r,min(o.g,o.b));
    float gk=smoothstep(0.02,0.2,(o.g-max(o.r,o.b))/max(gm,1e-3))*smoothstep(0.3,0.75,(gm-gn)/max(gm,1e-3));
    o=mix(o,vec3(Lo)*vec3(1.06,1.0,0.86),gk*${f(TUNE.leaf)});
  }
  // warm light, cool shade
  o*=mix(vec3(0.985,1.0,1.03),vec3(1.015,1.0,0.98),smoothstep(0.05,0.5,Lo));
  return clamp(o,0.0,1.0);
}`;

const sh = Math.hypot(M.sunDir[0], M.sunDir[2]);
const HAZE = `
vec3 lkHaze(vec3 d){
  float q=dot(normalize(d.xz+1e-5),vec2(${f(M.sunDir[0] / sh)},${f(M.sunDir[2] / sh)}));
  float p=max(q,0.0); p*=p; p*=p;
  return (${v3(M.hazeA)}+${v3(M.hazeB)}*q+${v3(M.hazeC)}*p)*${f(TUNE.hazeGain)};
}
// Opacity of the air along d (camera to point) from height y0. Fitted to the game: .04 at 150 m, .11 at 300, .18 at 800, .30 at 5 km, .48 at 10 km.
float lkAir(vec3 d,float y0,float k){
  float r=length(d);
  float h=max(0.5*(y0+y0+d.y),0.0);
  float low=exp(-h/260.0);
  float coast=0.2*(1.0-exp(-max(r-80.0,0.0)/420.0))*mix(0.45,1.0,low);
  float far=1.0-exp(-r*0.000052*mix(0.6,1.0,exp(-h/1500.0)));
  return clamp((1.0-(1.0-coast)*(1.0-far))*k,0.0,1.0);
}`;

const FOG = {
  fog_pars_vertex: `#ifdef USE_FOG\nvarying vec3 vLkRay;\n#endif`,
  fog_vertex: `#ifdef USE_FOG\nvLkRay=(vec4(mvPosition.xyz,0.0)*viewMatrix).xyz;\n#endif`,
  fog_pars_fragment: `#ifdef USE_FOG\nuniform vec3 fogColor; varying vec3 vLkRay;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear; uniform float fogFar;\n#endif\n${HAZE}\n#endif`,
  fog_fragment: `#ifdef USE_FOG
  {
    #ifdef FOG_EXP2
    float lkK=fogDensity;
    #else
    float lkK=1.0;
    #endif
    float fogFactor=lkAir(vLkRay,cameraPosition.y,lkK);
    vec3 lkH=lkHaze(vLkRay);
    #if defined( TONE_MAPPING )
    gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(lkH,1.0)).rgb,fogFactor);
    #else
    gl_FragColor.rgb=mix(gl_FragColor.rgb,lkH/(1.0-lkH*0.85)*0.9,fogFactor);
    #endif
  }
#endif`,
};

const SKY_UV = `
uniform sampler2D tSky;
vec3 lkSky(vec3 d,float bias){
  float e=asin(clamp(d.y,0.0,1.0));
  float u=atan(d.z,d.x)*0.15915494+0.5;
  float u2=fract(u+0.5)-0.5;
  vec2 uv=vec2(u,sqrt(e*0.63661977));
  vec2 a=vec2(u2,uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv),ex=dFdx(a),ey=dFdy(a);
  if(abs(ex.x)+abs(ey.x)<abs(dx.x)+abs(dy.x)){dx=ex;dy=ey;}
  float s=exp2(bias);
  return textureGrad(tSky,uv,dx*s,dy*s).rgb;
}`;

const OUT = `
#if defined( TONE_MAPPING )
vec3 lkOut(vec3 c){ return linearToOutputTexel(vec4(c,1.0)).rgb; }
vec3 lkTone(vec3 c){ return toneMapping(c); }
#else
// Off-screen (the reflection probe) wants scene light: undo the curve roughly.
vec3 lkOut(vec3 c){ c=clamp(c,0.0,0.97); c=c/(1.0-c*0.85)*0.9; return mix(vec3(dot(c,vec3(0.2126,0.7152,0.0722))),c,0.6)*1.15; }
vec3 lkTone(vec3 c){ return c/(0.9+c*0.94); }
#endif`;

function loadImage(url) {
  return new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('look: cannot load ' + url)); i.src = url; });
}

export async function createLook(ctx) {
  const { THREE, renderer, scene, camera } = ctx;
  const wj = ctx.worldJson || {};
  const low = ctx.quality === 'low' || ctx.quality === 0;
  const here = (n) => new URL(n, import.meta.url).href;
  const [skyImg, envImg, waveImg, grainImg, shoreImg, macroImg, detA, detB] = await Promise.all(['sky.jpg', 'env.png', 'waves.png', 'grain.png', 'shore.png', 'macro.jpg', 'detail_a.jpg', 'detail_b.jpg'].map((n, i) => (low && i > 5 ? null : loadImage(here(n)))));
  const owned = [];
  const own = (o) => (owned.push(o), o);
  const saved = { tm: renderer.toneMapping, ex: renderer.toneMappingExposure, env: scene.environment, envI: scene.environmentIntensity, fog: scene.fog, bg: scene.background, chunks: {} };

  // ---- global shader patches
  const CH = THREE.ShaderChunk;
  const patch = (k, v) => { saved.chunks[k] = CH[k]; CH[k] = v; };
  for (const k in FOG) patch(k, FOG[k]);
  const stub = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (CH.tonemapping_pars_fragment.includes(stub)) { patch('tonemapping_pars_fragment', CH.tonemapping_pars_fragment.replace(stub, TONE)); renderer.toneMapping = THREE.CustomToneMapping; }
  else renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TUNE.exposure;

  const tex = (img, srgb, rep) => {
    const t = own(new THREE.Texture(img));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  const tSky = tex(skyImg, true, false), tWave = tex(waveImg, false, true), tGrain = tex(grainImg, false, true);
  tWave.anisotropy = low ? 1 : 4; tGrain.anisotropy = low ? 1 : 4;
  const tShore = tex(shoreImg, false, false); tShore.flipY = false; tShore.wrapS = THREE.ClampToEdgeWrapping; tShore.generateMipmaps = false; tShore.minFilter = THREE.LinearFilter;
  const tMacro = tex(macroImg, false, true), tDetA = detA ? tex(detA, false, true) : tGrain, tDetB = detB ? tex(detB, false, true) : tGrain;
  tDetA.anisotropy = tDetB.anisotropy = low ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // ---- light
  const sunDir = new THREE.Vector3(...M.sunDir).normalize();
  // Without cast shadows, a softer balance keeps shaded walls readable.
  const sunC = white(M.sun, TUNE.sunWhite, low ? 1.1 : TUNE.sun);
  const ambC = white(M.irr, TUNE.ambWhite, low ? 1.85 : TUNE.ambient);
  const gndC = M.ground.map((v) => v * Math.PI * TUNE.bounce * 0.8);
  let sun = ctx.sun && ctx.sun.isLight ? ctx.sun : null;
  const madeSun = !sun;
  const sunWas = sun ? { c: sun.color.clone(), i: sun.intensity, p: sun.position.clone() } : null;
  if (!sun) { sun = new THREE.DirectionalLight(); scene.add(sun, sun.target); }
  const peak = Math.max(...sunC);
  sun.color.setRGB(sunC[0] / peak, sunC[1] / peak, sunC[2] / peak);
  sun.intensity = peak;
  let reach = Math.max(50, sun.position.distanceTo(sun.target.position) || 150);
  const aim = () => { sun.position.copy(sun.target.position).addScaledVector(sunDir, reach); sun.updateMatrixWorld(); };
  aim();
  // Other fill lights the client made would double the ambient.
  const muted = [];
  scene.traverse((o) => { if ((o.isAmbientLight || o.isHemisphereLight) && o.visible) { o.visible = false; muted.push(o); } });

  // ---- environment
  const cv = document.createElement('canvas'); cv.width = envImg.width; cv.height = envImg.height;
  const g2 = cv.getContext('2d', { willReadFrequently: true }); g2.drawImage(envImg, 0, 0);
  const px = g2.getImageData(0, 0, cv.width, cv.height).data;
  const EW = cv.width, EH = cv.height * 2, ed = new Uint16Array(EW * EH * 4), H16 = THREE.DataUtils.toHalfFloat;
  const sunAz = Math.atan2(sunDir.z, sunDir.x);
  const gnd = M.ground.map((v) => v * 1.1);
  const skyRow = (x, y) => { const i = (y * EW + x) * 4; return [0, 1, 2].map((c) => 8 * (px[i + c] / 255) ** 2); };
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) {
    const el = ((y + 0.5) / EH - 0.5) * Math.PI, az = ((x + 0.5) / EW - 0.5) * 2 * Math.PI; // row 0 is down
    let c;
    if (el >= 0) {
      const row = Math.min(cv.height - 1, Math.floor((1 - el / (Math.PI / 2)) * cv.height));
      c = white(skyRow(x, row), 0.35).map((v) => { v *= TUNE.envLift; return v / (1 + v / 6); });
      // a low, broken skyline so paint has a horizon line to reflect
      const top = 0.035 + 0.03 * Math.sin(az * 3 + 1) + 0.02 * Math.sin(az * 11) + 0.012 * Math.sin(az * 37 + 2);
      if (el < top) { const lit = 0.55 + 0.45 * Math.cos(az - sunAz + Math.PI); const b = 0.8 + 0.2 * Math.sin(az * 90); c = [0, 1, 2].map((k) => (gnd[k] * 1.6 * lit * b) * 0.75 + c[k] * 0.25); }
    } else {
      const t = Math.min(1, -el * 6);
      const hor = skyRow(x, cv.height - 2);
      c = [0, 1, 2].map((k) => gnd[k] * (0.6 + 0.4 * t) + hor[k] * 0.12 * (1 - t));
    }
    const i = (y * EW + x) * 4; ed[i] = H16(c[0]); ed[i + 1] = H16(c[1]); ed[i + 2] = H16(c[2]); ed[i + 3] = 0x3c00;
  }
  const et = new THREE.DataTexture(ed, EW, EH, THREE.RGBAFormat, THREE.HalfFloatType);
  et.mapping = THREE.EquirectangularReflectionMapping; et.minFilter = et.magFilter = THREE.LinearFilter; et.needsUpdate = true;
  const useProbe = !low && ctx.lookProbe !== false && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  const env = own(createEnv({ THREE, renderer, equirect: et, capture: useProbe }));
  et.dispose();
  scene.environment = env.texture; scene.environmentIntensity = TUNE.env;

  scene.fog = new THREE.FogExp2(new THREE.Color(...M.hazeA), TUNE.haze);
  scene.background = null;

  // ---- sky dome
  const domeGeo = own(new THREE.SphereGeometry(1, 32, 16));
  const domeMat = own(new THREE.ShaderMaterial({
    uniforms: { tSky: { value: tSky }, uSun: { value: sunDir } },
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
      #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position=vec4(p.xy,0.0,p.w);
      #else
      gl_Position=p.xyww;
      #endif
    }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; ${SKY_UV} ${OUT}
    void main(){
      vec3 d=normalize(vD);
      vec3 c=lkSky(d,0.0);
      // a deeper blue through the band the chase camera sees
      float band=smoothstep(0.03,0.16,d.y)*(1.0-smoothstep(0.3,0.6,d.y))*smoothstep(0.1,0.3,c.b-c.r);
      c*=mix(vec3(1.0),vec3(0.84,0.9,0.98),band);
      float cs=dot(d,uSun);
      float disc=smoothstep(0.99985,0.99993,cs);
      c=mix(c,vec3(1.0,0.98,0.94),disc)+vec3(0.10,0.08,0.05)*pow(max(cs,0.0),900.0);
      gl_FragColor=vec4(lkOut(min(c,1.0)),1.0);
    }`,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  }));
  const dome = new THREE.Mesh(domeGeo, domeMat); dome.name = 'look.sky'; dome.frustumCulled = false; dome.renderOrder = 1000;
  scene.add(dome);

  // ---- water
  const level = wj.water?.level ?? 0.969;
  const wGeo = own(new THREE.RingGeometry(0.0005, 1, 48, 12).rotateX(-Math.PI / 2));
  { const a = wGeo.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), r = Math.hypot(x, z), k = r < 0.001 ? 0 : Math.pow(r, 4) / r; a.setXYZ(i, x * k, 0, z * k); } }
  const irrH = [0, 1, 2].map((i) => (sunC[i] * sunDir.y + ambC[i]) / Math.PI);
  const wMat = own(new THREE.ShaderMaterial({
    defines: low ? { LK_LOW: 1 } : {},
    uniforms: { tSky: { value: tSky }, tWave: { value: tWave }, tGrain: { value: tGrain }, tShore: { value: tShore }, uT: { value: 0 }, uR: { value: 1 }, uSun: { value: sunDir }, uSunC: { value: new THREE.Vector3(...sunC) }, uIrr: { value: new THREE.Vector3(...irrH).multiplyScalar(TUNE.water) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform sampler2D tWave,tGrain,tShore; uniform float uT,uR; uniform vec3 uSun,uSunC,uIrr;
    ${SKY_UV} ${HAZE} ${OUT}
    const vec4 SB=vec4(${SHORE.map(f).join(',')});
    void main(){
      vec3 ray=vW-cameraPosition; float r=length(ray); vec3 V=-ray/r;
      vec2 p=vW.xz;
      vec2 su=(p-SB.xy)/(SB.zw-SB.xy);
      vec3 sh=texture2D(tShore,su).rgb;
      vec2 ed=min(su,1.0-su)*vec2(SB.z-SB.x,SB.w-SB.y);
      float inside=smoothstep(0.0,400.0,min(ed.x,ed.y));
      sh=mix(vec3(1.0,1.0,mix(0.55,0.25,smoothstep(-2500.0,1500.0,p.x))),sh,inside);
      float depth=sh.r*sh.r*32.0, shore=sh.g*sh.g*512.0, expo=sh.b;

      vec3 broad=texture2D(tGrain,p/2600.0+vec2(uT*0.0008,0.0)).rgb-0.5;
      // wind streaks drawn out along the westerly
      vec2 wp=vec2(p.x*0.35,p.y);
      vec3 mid=texture2D(tGrain,wp/520.0+vec2(-uT*0.004,uT*0.001)).rgb-0.5;
      float gust=clamp(0.5+broad.b*1.8+mid.g*1.3,0.0,1.0);
      vec2 q=p+mid.gb*8.0;
      const mat2 M1=mat2(0.8,0.6,-0.6,0.8), M2=mat2(0.28,-0.96,0.96,0.28);
      float sea=mix(0.55,1.35,smoothstep(0.05,0.55,expo))*mix(0.6,1.0,smoothstep(0.0,60.0,shore));
      vec3 sw=texture2D(tWave,q/140.0+vec2(-uT*0.022,uT*0.004)).xyz-0.5;
      vec3 a=texture2D(tWave,q/21.0+vec2(-uT*0.05,uT*0.008)).xyz-0.5;
      vec3 b=texture2D(tWave,(M1*q)/33.0+vec2(-uT*0.032,-uT*0.012)).xyz-0.5;
      vec2 s=(a.xy+(b.xy*M1)*0.9)*mix(0.6,1.25,gust)+sw.xy*mix(0.3,1.1,expo);
      float fine=0.0;
      #ifndef LK_LOW
      vec3 c3=texture2D(tWave,(M2*q)/4.9+vec2(-uT*0.1,uT*0.04)).xyz-0.5;
      fine=c3.z;
      s+=(c3.xy*M2)*0.75*(1.0-smoothstep(15.0,100.0,r));
      #endif
      float far=smoothstep(60.0,1800.0,r);
      float amp=0.27*sea*mix(1.0,0.5,far);
      vec3 N=normalize(vec3(-s.x*amp,1.0,-s.y*amp));
      float nv=max(dot(N,V),0.0);
      float F=0.02+0.98*pow(1.0-nv,5.0);
      F=min(F,mix(0.85,0.58,smoothstep(150.0,2500.0,r)));
      vec3 R=reflect(-V,N); R.y=abs(R.y)+0.015+0.05*far;
      R=normalize(R);
      vec3 refl=lkSky(R,2.0+far*1.5);
      #ifndef LK_LOW
      // land standing across the water darkens the reflection
      vec2 rd=normalize(R.xz+1e-5);
      float reachL=clamp(18.0/max(R.y,0.03),40.0,900.0);
      vec2 lu=(p+rd*reachL-SB.xy)/(SB.zw-SB.xy);
      float land=1.0-smoothstep(0.0,0.12,texture2D(tShore,lu).g);
      lu=(p+rd*reachL*0.4-SB.xy)/(SB.zw-SB.xy);
      land=max(land,1.0-smoothstep(0.0,0.1,texture2D(tShore,lu).g));
      refl=mix(refl,vec3(0.10,0.11,0.10),land*0.6*inside);
      #endif

      // body colour of the game's water: blue-green at the Gate, turbid green-grey in the bay
      float bay=smoothstep(-1500.0,4000.0,p.x);
      vec3 deep=mix(vec3(0.006,0.032,0.050),vec3(0.022,0.042,0.038),bay);
      float steep=smoothstep(0.05,0.4,V.y);
      deep*=mix(vec3(1.0),vec3(1.35,1.6,1.55),steep*0.8);
      deep=mix(deep,deep*vec3(1.25,1.3,0.95),clamp(0.5+broad.g*2.0,0.0,1.0)*0.6);
      deep*=1.0+mid.b*0.35;
      float nearS=1.0-smoothstep(10.0,160.0,shore);
      deep=mix(deep,vec3(0.026,0.052,0.044)*(0.8+0.6*steep),nearS*0.6);
      float path=depth*(1.0+1.0/sqrt(1.0-(1.0-V.y*V.y)*0.56));
      vec3 Tr=exp(-mix(vec3(1.1,0.62,0.68),vec3(1.3,0.95,1.25),bay)*(path+0.8));
      vec3 alb=deep*(1.0-Tr)+vec3(0.09,0.09,0.07)*Tr;
      // light through wave crests
      float crest=clamp(sw.z*2.5+a.z*1.5,0.0,1.0);
      float thru=pow(max(dot(normalize(vec3(-V.x,0.0,-V.z)),normalize(vec3(uSun.x,0.0,uSun.z))),0.0),3.0);
      vec3 body=alb*uIrr*(0.9+2.5*(dot(N,uSun)-uSun.y))+vec3(0.004,0.026,0.026)*uIrr*crest*(0.25+thru)*sea*0.6;

      vec3 Hh=normalize(V+uSun);
      float nh=max(dot(N,Hh),0.0);
      float gl=pow(nh,mix(2400.0,500.0,far))*mix(14.0,2.0,far)+pow(nh,80.0)*0.06;
      vec3 spec=uSunC*gl*(0.25+F*3.0);

      // foam: surf where swell arrives, whitecaps in gusts
      float fn=texture2D(tGrain,p/7.0+vec2(uT*0.01,0.0)).g+fine*0.8+a.z*0.6+0.5;
      float lap=0.5+0.5*sin(uT*0.9-shore*0.35+mid.g*12.0);
      float surf=smoothstep(0.3,0.55,expo)*smoothstep(6.0,14.0,shore)*(1.0-smoothstep(20.0,70.0,shore))*smoothstep(0.8,1.0,lap)*inside;
      float caps=smoothstep(0.42,0.62,a.z+b.z*0.8+sw.z*0.5)*smoothstep(0.45,0.9,gust)*smoothstep(0.1,0.5,expo)*(1.0-far*0.8);
      float foam=clamp(max(surf*0.6,caps*0.7)*smoothstep(0.4,0.75,fn),0.0,1.0)*(1.0-smoothstep(800.0,2500.0,r));

      vec3 col=lkTone(body+spec*(1.0-foam));
      col=mix(col,refl*0.88,F);
      col=mix(col,lkTone(vec3(0.62)*uIrr),foam);
      float air=lkAir(ray,cameraPosition.y,${f(TUNE.haze)});
      air=max(air,smoothstep(uR*0.6,uR*0.98,r));
      gl_FragColor=vec4(lkOut(mix(col,lkHaze(ray),air)),1.0);
    }`,
    fog: false,
  }));
  const water = new THREE.Mesh(wGeo, wMat); water.name = 'look.water'; water.frustumCulled = false; water.renderOrder = 500;
  const wR = Math.min(40000, (camera.far || 30000) * 0.95); water.scale.set(wR, 1, wR); wMat.uniforms.uR.value = wR; water.position.y = level;
  scene.add(water);

  // ---- sun shadows: one cascade fitted ahead of the car
  const tier = low ? 'low' : ctx.quality === 'high' || ctx.quality === 'ultra' ? 'high' : 'mid';
  const SH = { low: { size: 1024, r: 32, every: 2 }, mid: { size: 2048, r: 36, every: 1 }, high: { size: 2048, r: 44, every: 1 } }[tier];
  // [casts, receives] per kind
  const CAST = { roads: [0, 1], markings: [0, 1], terrain: [0, 1], city: [1, 1], bridge: [1, 1], far: [0, 0], hills: [0, 0], other: [1, 1], prop: [1, 1], tree: [1, 0], car: [1, 1], traffic: [1, 1], vehicle: [1, 1], none: [0, 0] };
  const shadowsOn = ctx.lookShadows !== false && ctx.shadows !== false && (!low || ctx.lookShadows === true);
  const smWas = { on: renderer.shadowMap.enabled, type: renderer.shadowMap.type, auto: renderer.shadowMap.autoUpdate, cast: sun.castShadow };
  const casters = new Set(), foreign = new Map(), lent = new Set();
  let shadowLevel = shadowsOn ? 2 : 0; // 2 full, 1 car and nearby only, 0 off
  const DEPTH = 400; let fat = null;
  if (shadowsOn) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    sun.castShadow = true; sun.shadow.mapSize.set(SH.size, SH.size);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    // 16-bit depth (6 mm over 400 m) and a one-byte colour attachment nothing reads: 3 bytes a texel in place of 8.
    if (!renderer.capabilities.reversedDepthBuffer) {
      const dt = new THREE.DepthTexture(SH.size, SH.size, THREE.UnsignedShortType);
      dt.name = 'look.shadowMap'; dt.format = THREE.DepthFormat; dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
      sun.shadow.map = new THREE.WebGLRenderTarget(SH.size, SH.size, { format: THREE.RedFormat, depthTexture: dt, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    }
    const c = sun.shadow.camera; c.left = c.bottom = -SH.r; c.right = c.top = SH.r; c.near = 1; c.far = DEPTH; c.updateProjectionMatrix();
    const texel = (2 * SH.r) / SH.size;
    sun.shadow.bias = -0.04 / DEPTH; sun.shadow.normalBias = texel * 1.2; sun.shadow.radius = 0.9;
    reach = 320;
    if (!sun.target.parent) scene.add(sun.target);
    // Fade out at the edge of the cascade instead of cutting off.
    const sp = CH.shadowmap_pars_fragment;
    // Four fixed taps: crisper than three's rotated noise, and thin casters keep a steady edge.
    const crisp = sp.replace(/float phi = interleavedGradientNoise[\s\S]*?\) \* 0\.2;/, `vec2 o=texelSize*0.6*shadowRadius;
      shadow=0.25*(texture(shadowMap,vec3(shadowCoord.xy+o,shadowCoord.z))+texture(shadowMap,vec3(shadowCoord.xy-o,shadowCoord.z))+texture(shadowMap,vec3(shadowCoord.xy+vec2(o.x,-o.y),shadowCoord.z))+texture(shadowMap,vec3(shadowCoord.xy+vec2(-o.x,o.y),shadowCoord.z)));`);
    const faded = crisp.replace('return mix( 1.0, shadow, shadowIntensity );', 'vec2 lkE=abs(shadowCoord.xy-0.5)*2.0; shadow=mix(shadow,1.0,smoothstep(0.84,0.99,max(lkE.x,lkE.y)));\nreturn mix( 1.0, shadow, shadowIntensity );');
    if (faded !== sp) patch('shadowmap_pars_fragment', faded);
    // Cables and rails thinner than a texel drop out of the map; swell them a little.
    fat = own(new THREE.MeshDepthMaterial()); fat.shadowSide = THREE.DoubleSide;
    fat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 fn=normalize(normal+1e-4), fs=${v3(M.sunDir)}; float sc=max(length(modelMatrix[0].xyz),1e-6); transformed+=((fn-fs*dot(fn,fs))*${f(texel * 1.8)}-fs*${f(texel * 3)})/sc; }`); };
    fat.customProgramCacheKey = () => 'lookfat';
  }
  // Sky fill for every Lambert material, including other modules'. PBR materials take theirs from the environment.
  const fill = new THREE.HemisphereLight(new THREE.Color(...ambC), new THREE.Color(...gndC), 1); fill.name = 'look.fill';
  scene.add(fill);
  {
    const lm = CH.lights_fragment_maps, call = 'irradiance += getIBLIrradiance( geometryNormal );';
    // A local probe darkens the fill on vehicles in streets; part of it stays open sky.
    if (lm.includes(call)) patch('lights_fragment_maps', lm.replace(call, `#ifndef LAMBERT\n{ vec3 lkI=getIBLIrradiance(geometryNormal); vec3 lkFn=inverseTransformDirection(geometryNormal,viewMatrix); irradiance+=mix(lkI,mix(${v3(gndC)},${v3(ambC)},lkFn.y*0.5+0.5)*envMapIntensity*${f(TUNE.carFillGain)},${f(TUNE.carFill)}); }\n#endif`));
    const lb = CH.lights_fragment_begin, i = lb.indexOf('NUM_HEMI_LIGHTS > 0');
    const j = lb.indexOf('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', i);
    if (i >= 0 && j >= 0) { const t = 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );'; patch('lights_fragment_begin', lb.slice(0, j) + `#if !(defined(STANDARD) && defined(USE_ENVMAP))\n${t}\n#endif` + lb.slice(j + t.length)); }
  }
  const custom = (m) => m && Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') && !m.userData?.look;
  const between = (s, a, b) => { const i = s.indexOf(a); if (i < 0) return null; const j = s.indexOf(b, i + a.length); return j < 0 ? null : s.slice(i + a.length, j); };
  // Reads what another module's onBeforeCompile does, so that its displaced vertices can cast shadows too.
  function adopt(m) {
    if (foreign.has(m)) return foreign.get(m);
    const info = { moves: false, depth: null };
    foreign.set(m, info);
    try {
      const lib = THREE.ShaderLib[m.isMeshStandardMaterial ? 'standard' : m.isMeshPhongMaterial ? 'phong' : 'lambert'];
      const probe = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} };
      m.onBeforeCompile(probe, renderer);
      const V = probe.vertexShader;
      const pars = between(V, '#include <common>', '#include <batching_pars_vertex>');
      const nrm = between(V, '#include <beginnormal_vertex>', '#include <morphnormal_vertex>');
      const beg = between(V, '#include <normal_vertex>', '#include <morphtarget_vertex>');
      info.moves = beg != null && /transformed\s*[-+*]?=/.test(beg);
      if (info.moves && pars != null && !(m.alphaTest > 0)) {
        const d = own(new THREE.MeshDepthMaterial());
        d.shadowSide = THREE.DoubleSide;
        d.onBeforeCompile = (s) => {
          for (const k in probe.uniforms) s.uniforms[k] = probe.uniforms[k];
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + pars).replace('#include <begin_vertex>', 'vec3 objectNormal=vec3(0.0,1.0,0.0);\n' + (nrm || '') + '\n' + beg);
        };
        d.customProgramCacheKey = () => 'lookdepth:' + m.customProgramCacheKey();
        info.depth = d;
      }
    } catch (e) { console.warn('look: left material alone', e); }
    return info;
  }
  function shade(o, k, opts) {
    const m = [].concat(o.material)[0];
    if (o.userData?.lookKeep && !opts) return; // its owner manages shadows
    let [c, r] = CAST[k] || CAST.prop;
    if (opts) { if (opts.cast != null) c = opts.cast; if (opts.receive != null) r = opts.receive; }
    const u = o.userData || {};
    if (u.castShadow != null) c = u.castShadow; else if (u.cast != null) c = u.cast;
    if (u.receiveShadow != null) r = u.receiveShadow;
    if (!shadowsOn || !m) return;
    if (m.isMeshBasicMaterial || m.isShaderMaterial || (m.transparent && m.depthWrite === false)) { o.castShadow = false; o.receiveShadow = false; return; }
    if (custom(m)) {
      const info = adopt(m);
      if (info.moves && !o.customDepthMaterial) { if (info.depth) { o.customDepthMaterial = info.depth; lent.add(o); } else c = 0; }
    }
    o.castShadow = !!c; o.receiveShadow = !!r;
    if (c && k === 'bridge' && fat && o.geometry?.attributes.normal) { o.customDepthMaterial = fat; lent.add(o); }
    if (c && k === 'bridge' && o.geometry && !o.userData.lkWide && !/near/.test(o.name)) {
      // The client culls far casters at 70% of their radius, which drops the ends of the long bridge.
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      g.boundingSphere.radius *= 1.45; o.userData.lkWide = true;
    }
  }

  // ---- materials
  const U = { tGrain: { value: tGrain }, tA: { value: tDetA }, tB: { value: tDetB }, tMacro: { value: tMacro }, lkAmb: { value: new THREE.Vector3(...ambC) }, lkGnd: { value: new THREE.Vector3(...gndC) }, lkSunW: { value: sunDir }, lkSunC: { value: new THREE.Vector3(...sunC) }, tSky: { value: tSky } };
  U.lkGrass = { value: new THREE.Vector4(...TUNE.grass) };
  // Shadow of the bridge's east cable and suspenders on the deck, beyond the reach of the shadow map.
  const gs_ = sunDir.x * GG[2] + sunDir.z * GG[3], gt_ = -sunDir.x * GG[3] + sunDir.z * GG[2];
  const FARSHADE = `
float lkBand(float d,float hw,float fw){ fw=max(fw,0.004); return clamp((min(d+fw*0.5,hw)-max(d-fw*0.5,-hw))/fw,0.0,1.0); }
float lkCable(float s){
  float q=(s-639.6)/639.6;
  if(abs(q)<1.0) return 85.4+141.0*q*q;
  float o=clamp((abs(q)-1.0)*639.6/347.0,0.0,1.0);
  return 227.0-160.0*o*(1.25-0.25*o);
}
float lkFarShade(vec3 p){
  const vec2 F=vec2(${GG[2]},${GG[3]});
  vec2 q=p.xz-vec2(${GG[0]},${GG[1]});
  float s=dot(q,F), t=dot(q,vec2(-F.y,F.x));
  float fw=fwidth(s)+fwidth(t);
  if(abs(t)>10.5||p.y<60.0) return 0.0;
  const vec3 L=vec3(${f(gs_)},${f(sunDir.y)},${f(gt_)});
  float d=(13.7-t)/L.z, hs=p.y+d*L.y, ss=s+d*L.x;
  if(d<=0.0||ss<-345.0||ss>1620.0) return 0.0;
  float hc=lkCable(ss), soft=fw+d*0.006;
  float e=(fract((ss+320.19)/15.24+0.5)-0.5)*15.24;
  return max(lkBand(hs-hc,0.5,soft),hs<hc?lkBand(e,0.16,soft+0.05)*0.8:0.0);
}`;
  const GRASS = `{
    // calm the loudest greens toward the game's olive turf
    float gl=dot(alb,vec3(0.2126,0.7152,0.0722));
    float gm=max(alb.r,max(alb.g,alb.b)), gn=min(alb.r,min(alb.g,alb.b));
    float gk=smoothstep(0.0,0.12,(alb.g-alb.r)/max(gm,1e-3))*smoothstep(0.35,0.7,(gm-gn)/max(gm,1e-3))*lkGrass.z;
    vec3 turf=mix(alb,vec3(gl)*vec3(1.12,1.02,0.62),lkGrass.y)*mix(1.0,lkGrass.x,smoothstep(0.03,0.12,gl));
    alb=mix(alb,turf,gk);
  }`;
  // Close-up detail from the game's scanned surfaces. Each block edits alb and may set bump (light modulation).
  const DETAIL = {
    roads: `{
      float mc=texture2D(tGrain,lkP.xz/90.0).b-0.5;
      float d1=texture2D(tA,lkP.xz/2.6).r-0.5;
      alb*=1.0+d1*0.35*near+mc*0.2;
      gloss=1.0-mc;
    }`,
    roadsTex: `{
      float mc=texture2D(tGrain,lkP.xz/90.0).b-0.5;
      alb*=1.0+mc*0.2;
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
      alb*=mix(1.1,1.0,smoothstep(0.12,0.2,dot(alb,vec3(0.2126,0.7152,0.0722))));
      alb=mix(alb,vec3(dot(alb,vec3(0.2126,0.7152,0.0722)))*vec3(1.04,1.0,0.93),0.5*step(alb.b,alb.r));
      #endif
      gloss=1.0-mc;
    }`,
    markings: `{
      vec3 d1=texture2D(tA,lkP.xz/2.6).rgb-0.5;
      float mc=texture2D(tMacro,lkP.xz/23.0).b-0.5;
      alb*=1.0+d1.r*0.4*near-max(mc,0.0)*0.4;
    }`,
    terrain: `{
      vec3 mc=texture2D(tMacro,lkP.xz/70.0).rgb-0.5;
      float mx=max(alb.r,max(alb.g,alb.b)), mn=min(alb.r,min(alb.g,alb.b));
      float sat=(mx-mn)/max(mx,1e-3);
      float green=smoothstep(0.02,0.14,(alb.g-alb.r)/max(mx,1e-3))+smoothstep(0.25,0.45,sat)*step(alb.b,alb.g)*0.6;
      green=clamp(green,0.0,1.0);
      float paved=(1.0-smoothstep(0.08,0.2,sat))*smoothstep(0.85,0.97,lkN.y);
      float steep=1.0-smoothstep(0.6,0.85,lkN.y);
      vec3 an=abs(lkN);
      vec2 uv=steep>0.5?(an.x>an.z?lkP.zy:lkP.xy):lkP.xz;
      vec3 g1=texture2D(tB,uv/2.4).rgb-0.5;
      vec3 g2=texture2D(tB,mat2(0.6,0.8,-0.8,0.6)*uv/13.0).rgb-0.5;
      float pv=texture2D(tA,uv/2.8).b-0.5;
      float sandy=smoothstep(0.18,0.32,mx)*(1.0-green);
      float k=mix(mix(g1.g*mix(0.8,0.35,sandy),g1.r,green)*0.9,pv*0.7,paved);
      k=mix(k*mix(1.0,0.5,paved),g1.b,steep)*near;
      k+=mix(mix(g2.g,g2.r,green),g2.b*1.3,steep)*0.6*mid*(1.0-paved*0.6);
      k+=mc.g*0.35;
      alb*=max(0.25,1.0+k);
      alb=mix(alb,alb*vec3(1.3,1.06,0.72),green*(0.55+clamp(mc.g*1.5,-0.25,0.35)));
      bump=k*0.35;
    }${GRASS}`,
    city: `{
      vec3 an=abs(lkN);
      vec2 uv=an.y>0.6?lkP.xz:(an.x>an.z?lkP.zy:lkP.xy);
      float flat_=step(0.6,an.y);
      vec3 d1=texture2D(tA,uv/mix(4.0,2.8,flat_)).rgb-0.5;
      float mc=texture2D(tMacro,uv/31.0).r-0.5;
      alb*=1.0+d1.b*mix(0.35,0.8,flat_)*near+mc*mix(0.18,0.35,flat_);
    }`,
    bridge: `{
      vec3 an=abs(lkN);
      vec2 uv=an.y>0.6?lkP.xz:(an.x>an.z?lkP.zy:lkP.xy);
      alb*=1.0+(texture2D(tMacro,uv/vec2(14.0,60.0)).r-0.5)*0.3+(texture2D(tA,uv/4.0).b-0.5)*0.25*near;
    }`,
  };
  const baked = Array.isArray(wj.textures); // newer bakes: calibrated road colours and clean asphalt
  const KINDS = {
    roads: { sheen: 0.06, tint: baked ? [1.55 * 1.08, 1.44 * 1.03, 1.24 * 0.97] : [1.3, 1.25, 1.17] }, // the baker divides out (1.55, 1.44, 1.24)
    markings: { sheen: 0.04, tint: [0.9, 0.9, 0.88], mark: 1 },
    terrain: { sheen: 0, tint: [1.06, 1.03, 0.95] },
    city: { sheen: 0.03, tint: [1, 1, 1] },
    bridge: { sheen: 0.05, tint: [1, 1, 1] },
    far: { sheen: 0, tint: [1.04, 1.02, 0.97] },
    hills: { sheen: 0, tint: [0.7, 0.68, 0.8] },
    prop: { sheen: 0, tint: [1, 1, 1] },
    other: { sheen: 0, tint: [1, 1, 1] },
  };
  const solid = new Set();
  let vis = null;
  if (!low && ctx.lookAO !== false && renderer.extensions.has('EXT_color_buffer_float')) vis = createSkyVis({ THREE, renderer, meshes: () => { for (const c of solid) { let p = c.o; while (p.parent) p = p.parent; if (p === scene) c.seen = true; else if (c.seen) solid.delete(c); } return solid; } });
  if (vis) Object.assign(U, vis.U);
  const cache = new Map();
  const aniso = low ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  function lambert(src, kind, geo, shared) {
    const K = KINDS[kind] || KINDS.prop;
    let map = src.map || null;
    if (map && map.anisotropy < aniso) { map.anisotropy = aniso; map.needsUpdate = true; }
    const textured = !!map && (kind === 'roads' || kind === 'markings');
    const key = [kind, map?.uuid, src.aoMap?.uuid, src.lightMap?.uuid, src.emissive?.getHex(), src.emissiveMap?.uuid, src.color?.getHex(), src.vertexColors, src.side, src.transparent, src.opacity, src.alphaTest, !!geo.attributes.color, !!geo.attributes.normal].join('|');
    if (cache.has(key)) return cache.get(key);
    const m = new THREE.MeshLambertMaterial({
      name: src.name, map, color: (src.color ? src.color.clone() : new THREE.Color(1, 1, 1)).multiply(new THREE.Color(...K.tint)),
      vertexColors: !!src.vertexColors || (!!geo.attributes.color && src.vertexColors !== false && !src.map),
      side: src.side, transparent: src.transparent, opacity: src.opacity, depthWrite: src.depthWrite, alphaTest: src.alphaTest, alphaMap: src.alphaMap || null,
      flatShading: !!src.flatShading || !geo.attributes.normal, emissive: src.emissive || 0x000000, emissiveMap: src.emissiveMap || null, emissiveIntensity: src.emissiveIntensity ?? 1,
      aoMap: src.aoMap || null, aoMapIntensity: src.aoMapIntensity ?? 1, lightMap: src.lightMap || null, lightMapIntensity: src.lightMapIntensity ?? 1,
    });
    if (K.mark) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
    const nm = (src.name || '').toLowerCase();
    let dk = textured && kind === 'roads' ? 'roadsTex' : kind;
    if (map && /facade/.test(nm)) dk = 'facade'; // detailed facades carry their own surface
    const rd = !low && dk === 'roadsTex';
    const turf = kind === 'other' || (kind === 'far' && !/city|skyline/.test(nm)) || kind === 'hills' || (kind === 'terrain' && low);
    const grain = !low && !!DETAIL[dk], useVis = !!vis && kind !== 'far' && kind !== 'hills' && kind !== 'bridge';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLkW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvLkW=(vec4(mvPosition.xyz,0.0)*viewMatrix).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vLkW; uniform sampler2D tGrain,tA,tB,tMacro; uniform vec3 lkAmb,lkGnd,lkSunW,lkSunC; uniform vec4 lkGrass;\n${K.sheen ? SKY_UV : ''}${useVis ? SKYVIS : ''}${rd ? FARSHADE : ''}`)
        .replace('#include <map_fragment>', dk === 'roadsTex' && !baked ? `
        #ifdef USE_MAP
        { // keep the fine grain of the baked asphalt and calm its blotches
          vec3 tx=texture2D(map,vMapUv).rgb, lo=textureLod(map,vMapUv,5.0).rgb, av=textureLod(map,vMapUv,12.0).rgb;
          diffuseColor.rgb*=av*(1.0+(lo/max(av,vec3(0.02))-1.0)*0.3)*(1.0+(tx/max(lo,vec3(0.02))-1.0)*0.55);
        }
        #endif` : '#include <map_fragment>')
        .replace('#include <lights_fragment_maps>', '').replace('#include <aomap_fragment>', '')
        .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', `
        vec3 lkN=inverseTransformDirection(normal,viewMatrix);
        vec3 lkP=cameraPosition+vLkW;
        vec3 alb=diffuseColor.rgb;
        float bump=0.0, gloss=1.0, dist=length(vLkW);
        ${grain ? `float near=1.0-smoothstep(25.0,90.0,dist), mid=1.0-smoothstep(80.0,400.0,dist);
        ${DETAIL[dk]}` : ''}
        ${turf ? GRASS : ''}
        float up=lkN.y*0.5+0.5;
        vec3 amb=mix(lkGnd,lkAmb,up);
        // light bounced off sunlit ground onto walls that face away from the sun
        amb+=lkSunC*lkGnd*0.12*(1.0-abs(lkN.y))*(0.5-0.5*dot(lkN,lkSunW));
        #ifdef USE_AOMAP
        amb*=(texture2D(aoMap,vAoMapUv).r-1.0)*aoMapIntensity+1.0;
        #endif
        #ifdef USE_LIGHTMAP
        amb+=texture2D(lightMap,vLightMapUv).rgb*lightMapIntensity;
        #endif
        vec3 direct=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(1e-3));
        ${useVis ? `{ vec2 sv=lkVis(lkP,lkN); amb*=max(1.0-(1.0-sv.x)*${f(TUNE.skyAO)},0.25); direct*=sv.y; }` : ''}
        ${rd ? `{
          amb=mix(amb,vec3(dot(amb,vec3(0.2126,0.7152,0.0722)))*vec3(1.04,1.0,0.95),${f(TUNE.shadeWarm)});
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          vec2 se=abs(vDirectionalShadowCoord[0].xy-0.5)*2.0;
          float outside=receiveShadow?smoothstep(0.8,0.99,max(se.x,se.y)):0.0;
          float fsh=lkFarShade(lkP);
          direct*=1.0-fsh*outside;
          #endif
        }` : ''}
        vec3 outgoingLight=(direct*(1.0+bump)+amb*RECIPROCAL_PI)*alb+totalEmissiveRadiance;
        ${K.sheen ? `{
          vec3 V=normalize(-vLkW);
          float fr=${f(K.sheen)}*pow(1.0-max(dot(lkN,V),0.0),5.0);
          vec3 R=reflect(-V,lkN); R.y=max(R.y,0.05);
          vec3 sk=lkSky(normalize(R),5.0);
          ${rd ? 'sk=mix(sk,vec3(dot(sk,vec3(0.2126,0.7152,0.0722)))*vec3(1.05,1.0,0.93),0.5);' : ''}
          outgoingLight+=sk*fr*1.5*clamp(gloss,0.4,1.6);
        }` : ''}`);
    };
    m.customProgramCacheKey = () => 'look:' + dk + (grain ? 'g' : '') + (turf ? 't' : '');
    m.userData.look = 1;
    if (shared) { const d = m.dispose.bind(m); m.dispose = () => {}; cache.set(key, m); owned.push({ dispose: d }); } // outlives any one tile
    return m;
  }
  const kindOf = (o, kind) => {
    if (KINDS[kind] && kind !== 'far') return kind;
    for (let n = o, i = 0; n && i < 3; n = n.parent, i++) {
      const s = ((n.material?.name || '') + ' ' + (n.name || '')).toLowerCase();
      if (/marking/.test(s)) return 'markings';
      if (/bridge_road/.test(s)) return 'far';
      if (/asphalt/.test(s) && kind !== 'far') return 'roads';
      if (/bridge/.test(s)) return 'bridge';
      if (kind === 'far') return /hills|distant/.test(s) ? 'hills' : 'far';
      if (/road/.test(s)) return 'roads';
      if (/terrain/.test(s)) return 'terrain';
      if (/city|build|facade|wall|structure/.test(s)) return 'city';
    }
    return kind === 'far' ? 'far' : kind === 'tile' || !kind ? 'other' : 'prop';
  };
  // Car finish. Paint gets a crisper coat and more shape in the base; trim darkens toward the ground; glass reflects less.
  const finished = new Map(), blobs = new Map();
  const carU = { lkCar: { value: new THREE.Vector4(...TUNE.car) }, lkCar2: { value: new THREE.Vector4(...TUNE.car2) }, lkCar3: { value: new THREE.Vector4(...TUNE.car3) } };
  const carPars = `varying vec3 vLkP; uniform vec4 lkCar,lkCar2,lkCar3;
const vec3 LKW=vec3(0.2126,0.7152,0.0722);
// Pulls the probe's fill toward the world's, as the game does for its car.
float lkNorm(vec3 irr,vec3 n,float k){
  float want=dot(mix(${v3(gndC)},${v3(ambC)},n.y*0.5+0.5),LKW)*lkCar3.w;
  return mix(1.0,clamp(want/max(dot(irr,LKW),1e-3),0.3,2.0),k);
}`;
  const CAR_END = '#include <lights_fragment_end>';
  function finish(m, kind) {
    if (finished.has(m) || !m.isMeshStandardMaterial || m.userData?.lookKeep || m.userData?.finish) return;
    const own_ = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
    const was = { cr: m.clearcoatRoughness, obc: own_ ? m.onBeforeCompile : null, key: Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null };
    finished.set(m, was);
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey();
    if (kind === 'paint') {
      m.clearcoatRoughness = Math.min(m.clearcoatRoughness, 0.04);
    }
    const body = {
      paint: `{ vec3 pn=inverseTransformDirection(normal,viewMatrix);
        float sh=smoothstep(-0.1,1.0,pn.y); sh*=sh;
        float gnd=mix(0.55,1.0,smoothstep(0.25,0.85,vLkP.y));
        float nv=max(dot(normal,geometryViewDir),0.0);
        // shoulders and turned corners fall off
        float edge=mix(1.0,0.68,smoothstep(0.5,1.0,abs(vLkP.x)))*mix(0.75,1.0,smoothstep(0.15,0.6,nv));
        vec3 id=reflectedLight.indirectDiffuse*lkNorm(irradiance,pn,0.85);
        id=mix(id,vec3(dot(id,LKW)),lkCar2.z);
        vec3 dd=reflectedLight.directDiffuse*lkCar.z*mix(0.7,1.0,sh);
        // the base coat's reflection: calmer and less blue, leaving the crisp image to the clear coat
        vec3 is=reflectedLight.indirectSpecular*lkNorm(irradiance,pn,0.6);
        is=mix(is,vec3(dot(is,LKW)),lkCar2.z*0.8)*mix(0.4,0.55,sh)*gnd;
        vec3 dif=(id*mix(lkCar.y,lkCar.x,sh)*gnd+dd+is)*edge*ex;
        // hold bright paint below clipping so its form survives
        float dl=max(dif.r,max(dif.g,dif.b))*lkEx;
        float knee=lkCar3.x, room=lkCar3.y;
        float over=max(dl-knee,0.0);
        float held=(min(dl,knee)+room*(1.0-exp(-over/room)))/max(dl,1e-4);
        dif*=held;
        // white paint stays neutral under a blue sky
        vec3 pc=diffuseColor.rgb; float pm=max(pc.r,max(pc.g,pc.b)), pn_=min(pc.r,min(pc.g,pc.b));
        float wht=1.0-smoothstep(0.08,0.3,(pm-pn_)/max(pm,1e-3));
        dif=mix(dif,vec3(dot(dif,LKW))*vec3(1.005,1.0,0.995),wht*0.85);
        reflectedLight.indirectDiffuse=dif; reflectedLight.directDiffuse=vec3(0.0); reflectedLight.indirectSpecular=vec3(0.0);
        reflectedLight.directSpecular*=ex*0.6;
        #ifdef USE_CLEARCOAT
        vec3 cc=clearcoatSpecularIndirect*mix(0.8,lkCar.w,sh)*gnd*ex;
        cc=mix(cc,vec3(dot(cc,LKW))*vec3(1.0,1.0,1.0),0.45+0.4*wht)*mix(0.6,1.0,smoothstep(0.02,0.2,dot(dd,LKW)));
        clearcoatSpecularIndirect=cc/(1.0+dot(cc,LKW)*lkEx*2.5); clearcoatSpecularDirect*=ex;
        #endif
      }`,
      trim: `{ vec3 pn=inverseTransformDirection(normal,viewMatrix);
        float gnd=mix(lkCar2.x,1.0,smoothstep(0.15,0.9,vLkP.y));
        vec3 id=reflectedLight.indirectDiffuse*lkNorm(irradiance,pn,0.6);
        reflectedLight.indirectDiffuse=mix(id,vec3(dot(id,LKW)),lkCar2.z)*gnd*ex;
        vec3 is=reflectedLight.indirectSpecular;
        reflectedLight.indirectSpecular=mix(is,vec3(dot(is,LKW)),lkCar2.z*0.6)*mix(gnd,1.0,0.4)*ex;
        reflectedLight.directDiffuse*=ex; reflectedLight.directSpecular*=ex;
      }`,
      glass: `{ vec3 is=reflectedLight.indirectSpecular*lkCar2.y*ex;
        float il=dot(is,LKW)*lkEx;
        is*=1.0/(1.0+il/lkCar3.z);
        reflectedLight.indirectSpecular=mix(is,vec3(il/lkEx)*(1.0/(1.0+il/lkCar3.z)),0.4)*vec3(1.15,1.0,0.82);
        reflectedLight.indirectDiffuse*=lkCar2.w*ex; reflectedLight.directDiffuse*=lkCar2.w*ex; reflectedLight.directSpecular*=ex*0.6;
      }`,
    }[kind === 'wheel' ? 'trim' : kind];
    const lift = { value: kind === 'wheel' ? 0.35 : 0 };
    m.onBeforeCompile = function (s, r) {
      prev.call(this, s, r);
      Object.assign(s.uniforms, carU, { lkLift: lift });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLkP; uniform float lkLift;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLkP=position+vec3(0.0,lkLift,0.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + carPars).replace(CAR_END, `${CAR_END}
      {
      #ifdef TONE_MAPPING
      float lkEx=toneMappingExposure;
      #else
      float lkEx=1.0;
      #endif
      // The car takes only part of the auto exposure, so sunlit paint holds when the street is shaded.
      float ex=pow(lkEx,-0.75);
      ${body}
      }`);
    };
    m.customProgramCacheKey = () => 'lookcar:' + (kind === 'wheel' ? 'trim' : kind) + ':' + prevKey;
    m.userData.look = 1; m.needsUpdate = true;
  }
  function finishCar(o, m, ownFinish) {
    if (o.name === 'contact-shadow' && o.userData.op != null && !blobs.has(o)) {
      // When the sun casts a real shadow, keep the soft one tight under the body.
      if (!shadowsOn) return;
      blobs.set(o, o.userData.op);
      const wide = o.userData.op < 0.58;
      o.userData.op = wide ? 0.25 : 0.9;
      if (wide) o.scale.set(0.78, 1, 0.86);
      m.opacity = o.userData.op;
      return;
    }
    if (m.isMeshPhysicalMaterial && m.clearcoat > 0 && !custom(m)) return finish(m, 'paint');
    if (ownFinish && o.name !== 'plate') return; // this car shades its own trim and glass
    if (o.name === 'glass') return finish(m, 'glass');
    if (o.name === 'gloss' || o.name === 'matte' || o.name === 'metal' || o.name === 'plate') return finish(m, 'trim');
    if (o.name === 'tire' || o.name === 'rim') return finish(m, 'wheel');
  }
  function unpaint() {
    for (const [m, w] of finished) {
      if (w.cr != null) m.clearcoatRoughness = w.cr;
      if (w.obc) m.onBeforeCompile = w.obc; else delete m.onBeforeCompile;
      if (w.key) m.customProgramCacheKey = w.key; else delete m.customProgramCacheKey;
      delete m.userData.look; m.needsUpdate = true;
    }
    finished.clear();
    for (const [o, op] of blobs) { o.userData.op = o.material.opacity = op; o.scale.set(1, 1, 1); }
    blobs.clear();
  }
  const watched = new Map();
  const isTree = (o, m) => /tree|foliage|impost/i.test((o.name || '') + ' ' + (m?.name || ''));
  function dressForeign(root, kind, opts) {
    let anyCast = false, ownFinish = false;
    if (kind === 'car') root.traverse((o) => { if (o.isMesh && (o.userData.lookCast ?? o.castShadow)) anyCast = true; if (o.material?.userData?.finish) ownFinish = true; });
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const m = [].concat(o.material)[0];
      if (kind === 'car') {
        // The car decides which of its parts cast.
        const was = o.userData.lookCast ?? (o.userData.lookCast = anyCast ? o.castShadow : true);
        shade(o, 'car', { cast: was, ...(opts || {}) });
        if (!low) finishCar(o, m, ownFinish);
        if (m.transparent) o.receiveShadow = false;
        return;
      }
      shade(o, kind === 'prop' && isTree(o, m) ? 'tree' : kind, opts);
    });
  }
  function applyTo(root, kind, opts) {
    if (!root || !root.traverse) return root;
    if (kind === 'car' || kind === 'traffic' || kind === 'vehicle' || kind === 'none') {
      if (kind === 'traffic') trafficRoot = root;
      dressForeign(root, kind, opts);
      if (kind === 'car') { carObj = root; fitBlob(root); }
      return root;
    }
    const addon = kind === 'city' || kind === 'buildings' || kind === 'facade';
    const world = !addon && (!kind || kind === 'tile' || kind === 'far' || (!!KINDS[kind] && kind !== 'prop'));
    root.traverse((o) => {
      if (o.userData?.hidden || o.userData?.collide === 'walls' || (world && o.name === 'walls')) { o.visible = false; return; }
      if (!o.isMesh || !o.material) return;
      const k = world ? kindOf(o, kind) : addon ? 'city' : isTree(o, [].concat(o.material)[0]) ? 'tree' : 'prop';
      if (!o.userData.lookKeep) {
        const conv = (m) => {
          if (!m || m.userData?.look || m.userData?.lookKeep || custom(m)) return m;
          if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return m;
          if (!world && !addon) return m; // plain prop materials get the world's fill from the hemisphere light
          // Anything richer than a colour map keeps its own PBR material.
          if (m.normalMap || m.roughnessMap || m.metalnessMap || m.bumpMap || m.metalness > 0.3 || m.clearcoat > 0 || m.transmission > 0 || (m.transparent && k === 'other')) return m;
          const shared = world && kind !== 'far' && (!m.map || !!m.map.userData?.shared || m.name === 'city');
          return lambert(m, k, o.geometry, shared);
        };
        o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
      }
      shade(o, o.userData?.distant ? 'far' : k, opts);
      if (vis && (world || (addon && o.castShadow)) && kind !== 'far' && k !== 'markings' && !o.isInstancedMesh && !o.material.transparent) {
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        o.updateWorldMatrix(true, false);
        solid.add({ o, s: g.boundingSphere.clone().applyMatrix4(o.matrixWorld) }); vis.invalidate();
      }
      if (o.castShadow && world && kind !== 'far' && (k === 'city' || k === 'other' || k === 'bridge')) {
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        o.updateWorldMatrix(true, false);
        casters.add({ o, s: g.boundingSphere.clone().applyMatrix4(o.matrixWorld) });
      }
    });
    if (!world) watched.set(root, { opts, n: root.children.length, kind: addon ? kind : 'prop', seen: new WeakSet(root.children) });
    dirty = true; probeStale = true;
    return root;
  }

  // ---- contact shadow for cars that bring none
  let blob = null, carObj = null;
  function fitBlob(root) {
    if (blob) { blob.removeFromParent(); }
    let has = false; root.traverse((o) => { const m = o.material; if (o.isMesh && m && m.transparent && m.depthWrite === false) has = true; });
    if (has) return;
    if (!blob) {
      const N = 64, d = new Uint8Array(N * N * 4);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = Math.abs((i + 0.5) / N * 2 - 1), y = Math.abs((j + 0.5) / N * 2 - 1), q = Math.hypot(Math.max(0, x - 0.5) / 0.5, Math.max(0, y - 0.65) / 0.35), a = Math.max(0, 1 - q); d[(j * N + i) * 4 + 3] = 255 * a * a; }
      const t = own(new THREE.DataTexture(d, N, N)); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      blob = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ map: t, color: 0, transparent: true, opacity: 0.7, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })));
      blob.name = 'look.contact'; blob.renderOrder = 1;
    }
    const box = new THREE.Box3().setFromObject(root), sz = box.getSize(new THREE.Vector3());
    const w = Math.min(sz.x, sz.z) || 2, l = Math.max(sz.x, sz.z) || 4.5;
    blob.scale.set(w * 1.35, 1, l * 1.2); blob.position.y = 0.05; root.add(blob);
  }

  // light-space basis for texel snapping
  const lx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize(), ly = new THREE.Vector3().crossVectors(sunDir, lx);
  let probeStale = false, trafficRoot = null, post = null, probe = null;
  if (!low && ctx.lookPost !== false) try { post = createPost({ THREE, renderer, scene, camera, sunDir, high: tier === 'high', msaa: ctx.lookMSAA }); } catch (e) { console.warn('look: no post', e); }
  if (useProbe)
    probe = createProbe({ THREE, renderer, scene, env, every: tier === 'high' ? 1 : 2, hide: () => [ctx.drive?.object, carObj, trafficRoot, blob] });
  let dirty = true, frame = 0, slow = 0, acc = 0, accN = 0;
  const last = new THREE.Vector3(1e9, 0, 0);
  function setShadows(level) {
    if (!shadowsOn) return;
    shadowLevel = level === true ? 2 : Math.max(0, Math.min(2, +level || 0));
    sun.shadow.intensity = shadowLevel ? 1 : 0; dirty = true;
    if (probe) probe.paused = shadowLevel < 2;
    if (post) post.enabled = shadowLevel > 0;
  }

  const fwd = new THREE.Vector3(), at = new THREE.Vector3(), was = new THREE.Vector3(1e9, 0, 0);
  let t = 0;
  function update(dt) {
    t = (t + (dt || 0)) % 3600;
    wMat.uniforms.uT.value = t;
    camera.getWorldPosition(at);
    if (was.distanceToSquared(at) > 2500) post?.snap();
    was.copy(at);
    water.position.set(at.x, level, at.z);
    frame++;
    if (frame % 10 === 0) for (const [r, w] of watched) {
      if (!r.parent) { if (w.had) watched.delete(r); continue; }
      w.had = true;
      for (const c of r.children) if (!w.seen.has(c)) { w.seen.add(c); if (w.kind === 'prop') dressForeign(c, 'prop', w.opts); else { applyTo(c, w.kind, w.opts); watched.delete(c); } }
    }
    if (shadowsOn && !renderer.shadowMap.enabled && shadowLevel) shadowLevel = 0; // the client gave them up
    if (shadowsOn && shadowLevel >= 0 && renderer.shadowMap.enabled) {
      if (dt > 0 && frame > 300 && ctx.lookAdaptive !== false) {
        acc += dt; accN++;
        if (acc > 3) { const fps = accN / acc; acc = accN = 0; slow = fps < 24 ? slow + 1 : 0; if (slow >= 3) { slow = 0; if (probe && !probe.paused) probe.paused = true; else if (post?.enabled) post.enabled = false; else if (shadowLevel > 0) setShadows(shadowLevel - 1); } }
      }
      if (shadowLevel > 0 && (dirty || frame % (shadowLevel === 2 ? SH.every : 2) === 0)) {
        camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() > 1e-6) fwd.normalize();
        const st = ctx.drive?.state;
        const near = st && Number.isFinite(st.x) && Math.hypot(st.x - at.x, st.z - at.z) < 60;
        if (near) at.set(st.x, st.y || 0, st.z); else at.y -= 2;
        // On the open bridge deck the cascade reaches further ahead.
        const gq = GG, gx = at.x - gq[0], gz = at.z - gq[1], gs = gx * gq[2] + gz * gq[3], gt = -gx * gq[3] + gz * gq[2];
        const wide = !low && at.y > 50 && gs > -700 && gs < 2100 && Math.abs(gt) < 80;
        const R_ = wide ? SH.r * 1.5 : SH.r, sc = sun.shadow.camera;
        if (sc.right !== R_) { sc.left = sc.bottom = -R_; sc.right = sc.top = R_; sc.updateProjectionMatrix(); sun.shadow.normalBias = ((2 * R_) / SH.size) * 1.2; dirty = true; }
        at.addScaledVector(fwd, R_ * (wide ? 0.75 : 0.62));
        const q = (2 * R_) / SH.size;
        const X = Math.round(at.dot(lx) / q) * q, Y = Math.round(at.dot(ly) / q) * q, Z = Math.round(at.dot(sunDir) / 8) * 8;
        sun.target.position.set(0, 0, 0).addScaledVector(lx, X).addScaledVector(ly, Y).addScaledVector(sunDir, Z);
        sun.target.updateMatrixWorld();
        if (dirty || last.distanceToSquared(sun.target.position) > 64 || frame % 20 === 0) {
          last.copy(sun.target.position);
          for (const r of watched.keys()) for (const c of r.children) {
            if (!c.isMesh || c.isInstancedMesh || !c.receiveShadow || !c.userData.lookKeep || !/cell/.test(c.name)) continue;
            const g = c.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
            const b = g.boundingSphere;
            c.castShadow = shadowLevel === 2 && Math.hypot(b.center.x - last.x, b.center.z - last.z) < b.radius + SH.r;
          }
          for (const c of casters) {
            let p = c.o; while (p.parent) p = p.parent;
            if (p !== scene) { if (c.seen) casters.delete(c); continue; }
            c.seen = true;
            const dx = c.s.center.x - last.x, dz = c.s.center.z - last.z;
            c.o.castShadow = shadowLevel === 2 && Math.hypot(dx, dz) < c.s.radius * 0.8 + R_ * 1.3 + 10;
          }
        }
        renderer.shadowMap.needsUpdate = true; dirty = false;
      } else if (shadowLevel === 0 && dirty) { renderer.shadowMap.needsUpdate = true; dirty = false; }
    }
    aim();
    if (vis) { const st = ctx.drive?.state; const p = st && Number.isFinite(st.x) && (st.x || st.z) ? st : camera.position; vis.update(p.x, p.z, dt); }
    if (probe) {
      const st = ctx.drive?.state;
      if (st && Number.isFinite(st.x) && (st.x || st.z)) {
        probe.update(st, dt, false, probeStale); probeStale = false;
      }
    }
  }
  update(0);

  function dispose() {
    post?.dispose(); probe?.dispose(); vis?.dispose();
    scene.remove(dome, water);
    if (madeSun) { scene.remove(sun, sun.target); sun.dispose?.(); }
    else { sun.color.copy(sunWas.c); sun.intensity = sunWas.i; sun.position.copy(sunWas.p); sun.castShadow = smWas.cast; if (shadowsOn) { sun.shadow.dispose(); sun.shadow.map = null; sun.shadow.intensity = 1; } }
    renderer.shadowMap.enabled = smWas.on; renderer.shadowMap.type = smWas.type; renderer.shadowMap.autoUpdate = smWas.auto;
    scene.remove(fill);
    unpaint();
    for (const o of lent) { o.customDepthMaterial = undefined; o.castShadow = false; o.receiveShadow = false; }
    blob?.removeFromParent();
    for (const o of muted) o.visible = true;
    renderer.toneMapping = saved.tm; renderer.toneMappingExposure = saved.ex;
    scene.environment = saved.env; scene.environmentIntensity = saved.envI; scene.fog = saved.fog; scene.background = saved.bg;
    Object.assign(CH, saved.chunks);
    for (const o of owned) o.dispose();
  }
  if (ctx.drive?.object) applyTo(ctx.drive.object, 'car');
  // Estimated GPU memory in MB.
  function memory() {
    const mb = (b) => Math.round(b / 1e5) / 10, tx = (t) => (t?.image ? t.image.width * t.image.height * 4 * (t.generateMipmaps ? 1.333 : 1) : 0);
    const m = sun.shadow.map;
    const r = { shadow: shadowsOn && m ? m.width * m.height * (m.depthTexture?.type === THREE.UnsignedShortType ? 3 : 8) : 0, post: post ? post.bytes : 0, env: env.bytes, skyVis: vis ? vis.bytes : 0, sky: tx(tSky), textures: tx(tWave) + tx(tGrain) + tx(tShore) + (detA ? tx(tMacro) + tx(tDetA) + tx(tDetB) : 0) };
    let sum = 0; for (const k in r) { sum += r[k]; r[k] = mb(r[k]); }
    return { ...r, total: mb(sum) };
  }
  return { update, applyTo, dispose, post, setShadows, shadowKinds: CAST, get shadowLevel() { return shadowLevel; }, sun, sunDir, envMap: env.texture, memory, sky: dome, water, tune: TUNE };
}
