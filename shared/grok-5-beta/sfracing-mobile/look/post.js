// Screen-space ambient occlusion, contact shadows and final grade. Wraps renderer.render for the main scene.
const VS = `varying vec2 vUv; void main(){ vUv=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.0,1.0); }`;
const DEPTH = `
uniform highp sampler2D tDepth; uniform vec4 uProj; uniform vec2 uPx;
float linZ(vec2 uv){ float d=texture2D(tDepth,uv).x; return uProj.w/(d*2.0-1.0+uProj.z); }
vec3 vpos(vec2 uv){ float z=linZ(uv); return vec3((uv*2.0-1.0)*uProj.xy*z,-z); }`;

const AO = `${DEPTH}
varying vec2 vUv; uniform vec3 uL; uniform vec4 uK; uniform sampler2D tCol;
void main(){
  vec2 uv=(floor(vUv/uPx)+0.5)*uPx;
  vec3 P=vpos(uv); float z=-P.z;
  // b, a: luma and coverage of nearby geometry, blurred for local contrast
  float cov=z<3000.0?1.0:0.0;
  float lum=dot(texture2D(tCol,vUv).rgb,vec3(0.2126,0.7152,0.0722))*cov;
  if(z>uK.w){ gl_FragColor=vec4(1.0,1.0,lum,cov); return; }
  vec3 r=vpos(uv+vec2(uPx.x,0.0))-P, l=P-vpos(uv-vec2(uPx.x,0.0)), t=vpos(uv+vec2(0.0,uPx.y))-P, b=P-vpos(uv-vec2(0.0,uPx.y));
  vec3 dx=abs(r.z)<abs(l.z)?r:l, dy=abs(t.z)<abs(b.z)?t:b;
  vec3 N=normalize(cross(dx,dy));
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  float R=clamp(0.9+z*0.09,0.9,12.0);
  vec2 rs=0.5*R/(z*uProj.xy);
  rs=min(rs,vec2(0.12*uProj.y/uProj.x,0.12));
  float occ=0.0;
  for(int i=0;i<NAO;i++){
    float fi=float(i)+0.5, a=fi*2.39996+n*6.2832, k=fi/float(NAO);
    vec2 o=vec2(cos(a),sin(a))*rs*(k*k*0.85+0.08);
    vec3 v=vpos(uv+o)-P; float d2=dot(v,v)+1e-5;
    float c=dot(v,N)*inversesqrt(d2);
    occ+=max(c-0.1,0.0)*smoothstep(0.004,0.03,d2)*(1.0-smoothstep(R*R*0.6,R*R*3.0,d2));
  }
  float ao=clamp(1.0-occ/float(NAO)*uK.x,0.0,1.0);
  ao=mix(ao,1.0,smoothstep(uK.w*0.6,uK.w,z));
  float sh=1.0;
  #if NCS>0
  if(z<45.0&&dot(N,uL)>0.05){
    float len=0.4+z*0.02; vec3 S=P+N*(0.06+z*0.003);
    for(int i=0;i<NCS;i++){
      vec3 Q=S+uL*len*((float(i)+n)/float(NCS));
      vec2 q=(Q.xy/(-Q.z))/uProj.xy*0.5+0.5;
      float dz=-Q.z-linZ(q);
      if(dz>0.09+z*0.004&&dz<0.45+z*0.01){ sh=0.0; break; }
    }
    sh=mix(sh,1.0,smoothstep(25.0,45.0,z));
  }
  #endif
  gl_FragColor=vec4(ao,sh,lum,cov);
}`;

const BLUR = `${DEPTH}
varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uDir;
void main(){
  float z=linZ(vUv); vec4 m=texture2D(tIn,vUv); vec2 acc=m.rg, wide=m.ba; float ws=1.0, ww=1.0;
  for(int i=1;i<=4;i++) for(int s=-1;s<=1;s+=2){
    float fi=float(i);
    vec2 q=vUv+uDir*fi*float(s);
    float g=exp(-fi*fi*0.12);
    float w=g*max(1.0-abs(linZ(q)-z)/(0.06*z+0.1),0.0);
    acc+=texture2D(tIn,q).rg*w; ws+=w;
    wide+=texture2D(tIn,vUv+uDir*fi*2.5*float(s)).ba*g; ww+=g;
  }
  gl_FragColor=vec4(acc/ws,wide/ww);
}`;

const COMP = `${DEPTH}
varying vec2 vUv; uniform sampler2D tCol,tAO; uniform vec4 uK,uG,uH;
const vec3 W=vec3(0.2126,0.7152,0.0722);
void main(){
  vec3 c=texture2D(tCol,vUv).rgb;
  vec3 n0=texture2D(tCol,vUv+uPx*vec2(1.0,0.0)).rgb, n1=texture2D(tCol,vUv-uPx*vec2(1.0,0.0)).rgb;
  vec3 n2=texture2D(tCol,vUv+uPx*vec2(0.0,1.0)).rgb, n3=texture2D(tCol,vUv-uPx*vec2(0.0,1.0)).rgb;
  float L0=dot(c,W), e0=dot(n0,W), e1=dot(n1,W), e2=dot(n2,W), e3=dot(n3,W);
  float hi=max(L0,max(max(e0,e1),max(e2,e3))), lo=min(L0,min(min(e0,e1),min(e2,e3)));
  float edge=0.0;
  #ifdef FXAA
  // Edge smoothing in place of multisampling.
  if(hi-lo>max(0.05,hi*0.14)){
    float a0=dot(texture2D(tCol,vUv+uPx*vec2(-1.0,-1.0)).rgb,W), a1=dot(texture2D(tCol,vUv+uPx*vec2(1.0,-1.0)).rgb,W);
    float a2=dot(texture2D(tCol,vUv+uPx*vec2(-1.0,1.0)).rgb,W), a3=dot(texture2D(tCol,vUv+uPx*vec2(1.0,1.0)).rgb,W);
    vec2 d=vec2(-((a0+a1)-(a2+a3)),(a0+a2)-(a1+a3));
    float red=max((a0+a1+a2+a3)*0.03125,1.0/128.0);
    d=clamp(d/(min(abs(d.x),abs(d.y))+red),-6.0,6.0)*uPx;
    vec3 A=0.5*(texture2D(tCol,vUv-d/6.0).rgb+texture2D(tCol,vUv+d/6.0).rgb);
    vec3 B=A*0.5+0.25*(texture2D(tCol,vUv-d*0.5).rgb+texture2D(tCol,vUv+d*0.5).rgb);
    float lb=dot(B,W);
    c=(lb<lo||lb>hi)?A:B;
    // isolated pixels and one-pixel seams blend toward their surroundings
    vec3 avg4=(n0+n1+n2+n3)*0.25;
    float sub=clamp(abs(dot(avg4,W)-L0)/(hi-lo),0.0,1.0);
    c=mix(c,avg4,sub*sub*0.6);
    edge=1.0;
  }
  #endif
  float z=linZ(vUv);
  vec4 a=texture2D(tAO,vUv);
  float geo=z<20000.0?1.0-smoothstep(600.0,4000.0,z)*0.5:0.0;
  if(z<uK.w){
    // occlusion belongs mostly to the fill light
    float k=mix(1.0,a.r,mix(1.0,0.6,smoothstep(0.35,0.8,L0)));
    k*=mix(1.0,a.g,uK.y*smoothstep(0.2,0.45,L0));
    if(uG.w>0.5){ gl_FragColor=vec4(a.rg,1.0,1.0); return; }
    c*=mix(vec3(k)*vec3(0.97,1.0,1.04),vec3(1.0),k*k*k);
  }
  // local contrast over a few pixels, then fine sharpening away from smoothed edges
  if(a.a>0.2){
    float avg=a.b/a.a;
    float dl=clamp(L0-avg,-0.25,0.25);
    c*=max(0.5,1.0+dl*uH.x*geo*smoothstep(0.2,0.7,a.a)/max(L0,0.25));
  }
  c+=clamp((L0-(e0+e1+e2+e3)*0.25)*uH.y,-0.05,0.05)*geo*(1.0-edge);
  // grade: deeper shadows, brighter highlights, vibrance, gentle vignette
  float L=dot(c,W);
  float Lc=clamp(L,0.0,1.0);
  const float P0=0.46;
  // contrast eases off in opened-up shade, and the deepest blacks keep some detail
  float cx=uG.x*(1.0-uH.w*0.4);
  float S=Lc<P0?P0*pow(Lc/P0,1.0+cx):P0+(1.0-P0)*(1.0-pow((1.0-Lc)/(1.0-P0),1.0+cx*uH.z*(1.0-uH.w*0.6)));
  S+=0.045*(1.0-smoothstep(0.0,0.3,Lc))*smoothstep(0.0,0.06,Lc);
  float L2=mix(Lc,S,geo);
  c*=L2/max(Lc,1e-3);
  float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b));
  c=mix(vec3(L2),c,1.0+uG.y*geo*(1.0-clamp((mx-mn)*1.4,0.0,1.0)));
  vec2 v=vUv-0.5; c*=1.0-uG.z*smoothstep(0.15,0.75,dot(v,v)*2.0);
  gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);
}`;

const METER = `${DEPTH}
varying vec2 vUv; uniform sampler2D tCol;
void main(){
  float s=0.0, w=0.0;
  for(int i=0;i<4;i++){ vec2 q=vUv+(vec2(float(i/2),float(i-2*(i/2)))-0.5)*vec2(0.03,0.05);
    if(linZ(q)<3000.0){ s+=dot(texture2D(tCol,q).rgb,vec3(0.2126,0.7152,0.0722)); w+=1.0; } }
  gl_FragColor=vec4(s/4.0,w/4.0,0.0,1.0);
}`;

export function createPost({ THREE, renderer, scene, camera, sunDir, high, msaa }) {
  const G = { ao: 2.6, contact: 0.6, range: 320, contrast: 0.24, lift: 1.1, clarity: 0.6, sharpen: 0.45, vibrance: 0.36, vignette: 0.06, key: 0.48, adapt: 1.5, dead: 0.35, evMin: -0.2, evMax: 1.6, ev: 0.1 };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(geo); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
  const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const aa = !!renderer.getContext().getContextAttributes()?.antialias;
  // Multisampling costs 32 bytes a pixel here; phones smooth edges in the final pass.
  const samples = aa && (msaa ?? high) ? 4 : 0;
  const rt = new THREE.WebGLRenderTarget(4, 4, { samples, depthTexture: depth, stencilBuffer: false });
  rt.texture.colorSpace = renderer.outputColorSpace; rt.texture.internalFormat = 'RGBA8';
  rt.isXRRenderTarget = true; // keeps tone mapping and output encoding as on the canvas
  const aoRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), bRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const U = { tDepth: { value: depth }, tCol: { value: rt.texture }, tAO: { value: aoRT.texture }, uProj: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() }, uL: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector4() }, uG: { value: new THREE.Vector4() }, uH: { value: new THREE.Vector4() } };
  const mk = (fs, defines = {}, u = U) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const aoM = mk(AO, { NAO: high ? 12 : 8, NCS: high ? 8 : 6 }), compM = mk(COMP, aa && !samples ? { FXAA: 1 } : {});
  const bx = mk(BLUR, {}, { ...U, tIn: { value: aoRT.texture }, uDir: { value: new THREE.Vector2() } }), by = mk(BLUR, {}, { ...U, tIn: { value: bRT.texture }, uDir: { value: new THREE.Vector2() } });
  const MW = 16, MH = 10, mRT = new THREE.WebGLRenderTarget(MW, MH, { depthBuffer: false }), mM = mk(METER), mBuf = new Uint8Array(MW * MH * 4);
  let seen = 0, ev = 0, goal = 0, reading = false, n = 0, snap = 3, clock = performance.now(), gone = false;
  const base = renderer.toneMappingExposure;
  function meter() {
    const used = ev;
    pass(mM, mRT);
    const take = () => {
      let s = 0, w = 0;
      for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const k = (j * MW + i) * 4, c = 1.5 - Math.abs((i + 0.5) / MW - 0.5) * 2; const cov = mBuf[k + 1] / 255; if (cov <= 0) continue; const l = mBuf[k] / 255 / cov, q = c * cov * (0.5 + l * 2); s += l * q; w += q; }
      if (w < 3) return;
      const L = Math.max(0.05, s / w);
      // Stops between this view, at fixed exposure, and the key. One stop moves display luma by about 2^(1/2.6).
      const gap = used + 2.6 * Math.log2(G.key / L);
      seen = gap;
      // Sunlit streets keep the fixed exposure; shaded ones open up.
      goal = Math.min(G.evMax, Math.max(G.evMin, gap > 0 ? Math.max(0, gap - G.dead) * G.adapt : Math.min(0, gap + G.dead) * 0.4));
    };
    if (snap > 0 || !renderer.readRenderTargetPixelsAsync) { renderer.readRenderTargetPixels(mRT, 0, 0, MW, MH, mBuf); take(); ev = goal; snap--; return; }
    reading = true;
    renderer.readRenderTargetPixelsAsync(mRT, 0, 0, MW, MH, mBuf).then(() => { if (!gone) take(); }, () => {}).finally(() => (reading = false));
  }
  const size = new THREE.Vector2();
  const orig = renderer.render;
  let on = true, busy = false, w = 0, h = 0;
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); orig.call(renderer, qs, qc); };
  function render(s, c) {
    if (!on || busy || s !== scene || c !== camera || renderer.getRenderTarget() !== null || renderer.xr?.isPresenting) return orig.call(renderer, s, c);
    busy = true;
    const info = renderer.info, auto = info.autoReset;
    try {
      renderer.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) {
        w = size.x; h = size.y; rt.setSize(w, h);
        const k = Math.min(0.5, (high ? 900 : 720) / Math.max(w, h));
        aoRT.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
        bRT.setSize(aoRT.width, aoRT.height); bx.uniforms.uDir.value.set(1 / aoRT.width, 0); by.uniforms.uDir.value.set(0, 1 / aoRT.height);
        U.uPx.value.set(1 / w, 1 / h);
      }
      const now = performance.now(), dt = Math.min(0.25, (now - clock) / 1000); clock = now;
      ev += (goal - ev) * (1 - Math.exp(-dt * 2.5));
      renderer.toneMappingExposure = base * Math.pow(2, ev + G.ev);
      renderer.setRenderTarget(rt);
      orig.call(renderer, s, c);
      info.autoReset = false;
      const e = c.projectionMatrix.elements;
      U.uProj.value.set(1 / e[0], 1 / e[5], e[10], e[14]);
      U.uL.value.copy(sunDir).transformDirection(c.matrixWorldInverse);
      U.uK.value.set(G.ao, G.contact, 0, G.range); U.uG.value.set(G.contrast, G.vibrance, G.vignette, G.debug || 0); U.uH.value.set(G.clarity, G.sharpen, G.lift, Math.min(1, Math.max(0, ev)));
      const calls = info.render.calls, tris = info.render.triangles;
      if (snap > 0 || (n++ % 6 === 0 && !reading)) meter();
      pass(aoM, aoRT); pass(bx, bRT); pass(by, aoRT); pass(compM, null);
      info.render.calls = calls; info.render.triangles = tris;
    } catch (err) {
      console.warn('look: post disabled', err); on = false; renderer.toneMappingExposure = base;
      renderer.setRenderTarget(null); orig.call(renderer, s, c);
    } finally { info.autoReset = auto; renderer.setRenderTarget(null); busy = false; }
  }
  renderer.render = render;
  const free = () => { rt.dispose(); depth.dispose(); aoRT.dispose(); bRT.dispose(); w = h = 0; };
  return {
    grade: G, snap() { snap = 3; }, get ev() { return ev; }, get gap() { return seen; },
    get bytes() { return w * h * (8 + samples * 8) + aoRT.width * aoRT.height * 8 * (w ? 1 : 0); },
    set enabled(v) { on = !!v; if (!on) { renderer.toneMappingExposure = base; free(); } else snap = 2; }, get enabled() { return on; },
    dispose() { on = false; gone = true; renderer.toneMappingExposure = base; mRT.dispose(); mM.dispose(); if (renderer.render === render) renderer.render = orig; free(); bx.dispose(); by.dispose(); aoM.dispose(); compM.dispose(); geo.dispose(); },
  };
}

const cubeBytes = (s, bpp) => s * s * 6 * bpp * 1.333;

/**
 * One prefiltered environment cube, filled from the sky and later refilled in place from the scene.
 * Uses three's PMREM generator with a single source cube and a single output cube.
 */
export function createEnv({ THREE, renderer, equirect, capture }) {
  const pm = new THREE.PMREMGenerator(renderer);
  const direct = typeof pm._getSourceTarget === 'function' && typeof pm._applyPMREM === 'function' && typeof pm._allocateTarget === 'function' && !!pm._cubeMapGenerator;
  let out, src = null, bpp = 8;
  if (direct) {
    pm._setSize(256);
    const make = (packed) => {
      const o = pm._allocateTarget(), s = pm._getSourceTarget(capture);
      if (packed) for (const t of [o, s]) { t.texture.format = THREE.RGBFormat; t.texture.type = THREE.UnsignedInt101111Type; }
      return [o, s];
    };
    const packed = THREE.UnsignedInt101111Type != null && renderer.extensions.has('EXT_color_buffer_float');
    [out, src] = make(packed);
    if (packed) {
      const gl = renderer.getContext(), prev = renderer.getRenderTarget();
      let ok = true;
      for (const t of [out, src]) { renderer.setRenderTarget(t, 0); ok = ok && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; }
      renderer.setRenderTarget(prev);
      if (ok) bpp = 4; else { out.dispose(); src.dispose(); pm._sourceTarget = null; [out, src] = make(false); }
    }
    pm._cubeMapGenerator.fromTexture(equirect, src);
    pm._applyPMREM(out);
    if (!capture) { src.dispose(); pm._sourceTarget = src = null; }
  } else out = pm.fromEquirectangular(equirect);
  return {
    texture: out.texture, target: out, source: src,
    filter() { if (src) pm._applyPMREM(out); else pm.fromCubemap(this.cube.texture, out); },
    get bytes() { const s = src || this.cube; return cubeBytes(out.width, bpp) + (s ? cubeBytes(s.width, bpp) + s.width * s.width * 24 : 0); },
    dispose() { pm.dispose(); out.dispose(); },
  };
}

// Local reflection probe: the scene around the car, one cube face per frame.
export function createProbe({ THREE, renderer, scene, env, hide, every = 1, step = 20 }) {
  const cube = env.source || (env.cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }));
  const cc = new THREE.CubeCamera(0.5, 1500, cube);
  cc.coordinateSystem = renderer.coordinateSystem; cc.updateCoordinateSystem();
  let face = -1, tick = 0, age = 0, live = false, dead = false, old = false, wait = 2;
  const at = new THREE.Vector3(1e9, 0, 0);
  function shoot(i) {
    const hidden = [];
    for (const o of hide()) if (o && o.visible) { o.visible = false; hidden.push(o); }
    const prev = renderer.getRenderTarget(), pf = renderer.getActiveCubeFace(), pl = renderer.getActiveMipmapLevel();
    const need = renderer.shadowMap.needsUpdate, au = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.needsUpdate = false; renderer.shadowMap.autoUpdate = false;
    cube.texture.mipmapsAutoUpdate = i === 5;
    try { renderer.setRenderTarget(cube, i); renderer.render(scene, cc.children[i]); }
    finally {
      cube.texture.mipmapsAutoUpdate = true;
      renderer.setRenderTarget(prev, pf, pl); renderer.shadowMap.needsUpdate = need; renderer.shadowMap.autoUpdate = au;
      for (const o of hidden) o.visible = true;
    }
  }
  function finish() { env.filter(); scene.environment = env.texture; live = true; face = -1; age = 0; }
  function begin(p) { at.copy(p); cc.position.set(p.x, p.y + 1.3, p.z); cc.updateMatrixWorld(true); face = 0; old = false; }
  return {
    get live() { return live; }, paused: false,
    update(p, dt, force, stale) {
      if (dead || this.paused) return;
      if (stale) old = true;
      try {
        age += dt || 0;
        const d = Math.hypot(p.x - at.x, p.z - at.z);
        if (wait-- > 0) return;
        if (force || d > 150) { begin(p); for (let i = 0; i < 6; i++) shoot(i); finish(); return; }
        if (face < 0) { if (d > step || (old && age > 1) || (age > 4 && d > 2) || (!live && age > 0.5)) begin(p); else return; }
        if (tick++ % every) return;
        shoot(face++);
        if (face === 6) finish();
      } catch (err) { console.warn('look: probe disabled', err); dead = true; }
    },
    dispose() { dead = true; if (!env.source) cube.dispose(); },
  };
}

// Sky visibility over the streets, from a top-down height map of the static city around the car.
export const SKYVIS = `
uniform sampler2D tVis; uniform vec4 uVis;
vec2 lkVis(vec3 p, vec3 n){
  if(uVis.w<=0.0) return vec2(1.0);
  vec2 uv=(p.xz+n.xz*1.2-uVis.xy)*uVis.z+0.5; uv.y=1.0-uv.y;
  vec2 e=abs(uv-0.5)*2.0; float f=(1.0-smoothstep(0.8,0.98,max(e.x,e.y)))*uVis.w;
  if(f<=0.0) return vec2(1.0);
  vec4 v=texture2D(tVis,uv);
  float above=max(p.y-v.g,0.0);
  // walls open up toward the roofline
  float o=v.r*exp(-above/max(v.b,2.0));
  return vec2(1.0-o*f, 1.0-o*f*0.35);
}`;
export function createSkyVis({ THREE, renderer, meshes }) {
  const N = 512, SPAN = 384, TOP = 600, RANGE = 700;
  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  const hRT = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const vRT = new THREE.WebGLRenderTarget(N / 2, N / 2, opt);
  const cam = new THREE.OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 1, RANGE);
  cam.up.set(0, 0, -1);
  const ws = new THREE.Scene();
  const hm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vY; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `varying float vY; void main(){ gl_FragColor=vec4(vY,0.0,0.0,1.0); }` });
  ws.overrideMaterial = hm;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const vm = new THREE.ShaderMaterial({ uniforms: { tH: { value: hRT.texture } }, depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D tH;
  void main(){
    const float M=${(1 / SPAN).toFixed(6)};
    float h=texture2D(tH,vUv).r, occ=0.0, top=0.0;
    for(int d=0;d<8;d++){
      float a=float(d)*0.785398+0.39; vec2 dir=vec2(cos(a),sin(a)); float best=0.0;
      for(int i=0;i<6;i++){
        float r=1.2*pow(1.75,float(i));
        float dh=texture2D(tH,vUv+dir*r*M).r-h;
        best=max(best,dh*inversesqrt(dh*dh+r*r)*(1.0-smoothstep(14.0,26.0,r)*0.5));
        top=max(top,min(dh,30.0));
      }
      occ+=best*best;
    }
    gl_FragColor=vec4(occ/8.0,h,top*0.6,1.0);
  }` });
  const quad = new THREE.Mesh(geo, vm); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad);
  const U = { tVis: { value: vRT.texture }, uVis: { value: new THREE.Vector4(0, 0, 1 / SPAN, 0) } };
  const pool = []; let cx = 1e9, cz = 1e9, stale = true, wait = 0, dead = false;
  const cc = new THREE.Color();
  function bake(x, z) {
    cx = Math.round(x / 16) * 16; cz = Math.round(z / 16) * 16; stale = false;
    cam.position.set(cx, TOP, cz); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld();
    ws.children.length = 0; let n = 0;
    for (const { o, s } of meshes()) {
      if (Math.abs(s.center.x - cx) > SPAN / 2 + s.radius || Math.abs(s.center.z - cz) > SPAN / 2 + s.radius) continue;
      let p = o; while (p.parent) p = p.parent; if (!p.isScene) continue;
      const m = pool[n] || (pool[n] = new THREE.Mesh(o.geometry, hm)); n++;
      m.geometry = o.geometry; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.matrixWorld.copy(o.matrixWorld); m.frustumCulled = false;
      ws.children.push(m);
    }
    const prev = renderer.getRenderTarget(), a = renderer.getClearAlpha(); renderer.getClearColor(cc);
    try {
      renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(hRT); renderer.clear(); renderer.render(ws, cam);
      renderer.setRenderTarget(vRT); renderer.render(qs, cam);
    } finally { renderer.setRenderTarget(prev); renderer.setClearColor(cc, a); ws.children.length = 0; for (const m of pool) m.geometry = geo; }
    U.uVis.value.set(cx, cz, 1 / SPAN, 1);
  }
  return {
    U, bytes: N * N * 6 + (N / 2) * (N / 2) * 8, invalidate() { stale = true; },
    update(x, z, dt) {
      if (dead) return; wait += dt || 0.016;
      const d = Math.max(Math.abs(x - cx), Math.abs(z - cz));
      if (d > 64 || (stale && wait > 1)) { wait = 0; try { bake(x, z); } catch (e) { console.warn('look: sky visibility disabled', e); dead = true; U.uVis.value.w = 0; } }
    },
    dispose() { dead = true; hRT.dispose(); vRT.dispose(); hm.dispose(); vm.dispose(); geo.dispose(); },
  };
}
