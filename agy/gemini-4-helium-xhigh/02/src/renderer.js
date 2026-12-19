// WebGL2 Multi-Pass HDR Renderer:
//   - Optional 2048x2048 Directional Shadow Map (PCF 3x3)
//   - 4x MSAA RGBA16F HDR Scene Pass (falls back cleanly to non-MSAA if unavailable)
//   - 5-Level Dual-Filter Kawase HDR Bloom Pyramid
//   - ACES Filmic Tone Mapping + FXAA Anti-Aliasing
//   - Hardware instancing for voxel meshes, streamlined shield shells, beams/plumes/bolts, and dynamic billboards/ribbons

import {
  VOXEL_VERT, VOXEL_FRAG,
  SHADOW_VERT, SHADOW_FRAG,
  SKY_VERT, SKY_FRAG,
  SHIELD_VERT, SHIELD_FRAG,
  BEAM_VERT, BEAM_FRAG,
  PARTICLE_VERT, PARTICLE_FRAG,
  POST_VERT, BLOOM_PRE_FRAG, BLOOM_DOWN_FRAG, BLOOM_UP_FRAG, TONEMAP_FRAG, FXAA_FRAG,
} from './shaders.js';
import { mat4Identity, mat4Multiply, mat4Ortho, mat4LookAt } from './math.js';

function compileShader(gl, type, src, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh);
    console.error(`[Shader Error: ${label}]`, info);
    throw new Error(`Shader compile error (${label}): ${info}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, label + '.vs');
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, label + '.fs');
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    console.error(`[Link Error: ${label}]`, info);
    throw new Error(`Program link error (${label}): ${info}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    const name = info.name.replace(/\[0\]$/, '');
    uniforms[name] = gl.getUniformLocation(prog, name);
  }
  return { prog, u: uniforms };
}

function createStreamlinedShieldGeo(gl, segU = 36, segV = 22) {
  // Elongated double-faceted carapace ellipsoid fitting ship silhouette (z in [-1, 1], x/y in [-1, 1])
  const pos = [];
  const norm = [];
  const idx = [];
  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    const phi = v * Math.PI;
    const z = Math.cos(phi);
    const sinP = Math.sin(phi);
    // Slightly tapered bow (+Z) & broader aft shoulder
    const taper = 0.72 + 0.28 * Math.sin(v * Math.PI * 0.92 + 0.12);
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const th = u * Math.PI * 2;
      const x = Math.cos(th) * sinP * taper;
      const y = Math.sin(th) * sinP * taper * 0.95;
      pos.push(x, y, z);
      const nx = Math.cos(th) * sinP;
      const ny = Math.sin(th) * sinP;
      const nz = Math.cos(phi);
      const nl = Math.hypot(nx, ny, nz) || 1;
      norm.push(nx / nl, ny / nl, nz / nl);
    }
  }
  const stride = segU + 1;
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * stride + i;
      const b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const pb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const nb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(norm), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  // Per-instance buffers (matrix + state)
  const matBuf = gl.createBuffer();
  const stateBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, matBuf);
  for (let r = 0; r < 4; r++) {
    gl.enableVertexAttribArray(4 + r);
    gl.vertexAttribPointer(4 + r, 4, gl.FLOAT, false, 64, r * 16);
    gl.vertexAttribDivisor(4 + r, 1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, stateBuf);
  gl.enableVertexAttribArray(8);
  gl.vertexAttribPointer(8, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(8, 1);

  gl.bindVertexArray(null);
  return { vao, count: idx.length, matBuf, stateBuf };
}

function createBeamCylinderGeo(gl, segU = 18, segZ = 8) {
  // Unit tube: x,y unit circle radius 1, z in [0, 1]
  const pos = [];
  const norm = [];
  const idx = [];
  for (let j = 0; j <= segZ; j++) {
    const z = j / segZ;
    for (let i = 0; i <= segU; i++) {
      const th = (i / segU) * Math.PI * 2;
      const x = Math.cos(th), y = Math.sin(th);
      pos.push(x, y, z);
      norm.push(x, y, 0);
    }
  }
  const stride = segU + 1;
  for (let j = 0; j < segZ; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * stride + i;
      const b = a + stride;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const pb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const nb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(norm), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  const matBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, matBuf);
  for (let r = 0; r < 4; r++) {
    gl.enableVertexAttribArray(4 + r);
    gl.vertexAttribPointer(4 + r, 4, gl.FLOAT, false, 64, r * 16);
    gl.vertexAttribDivisor(4 + r, 1);
  }
  const colBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
  gl.enableVertexAttribArray(8);
  gl.vertexAttribPointer(8, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(8, 1);

  const parBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, parBuf);
  gl.enableVertexAttribArray(9);
  gl.vertexAttribPointer(9, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(9, 1);

  gl.bindVertexArray(null);
  return { vao, count: idx.length, matBuf, colBuf, parBuf };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL 2 is required.');
    this.gl = gl;

    this.hasFloatRT = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.hasFloatLinear = !!gl.getExtension('OES_texture_float_linear');
    this.maxSamples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
    // Avoid MSAA issues on some software GL drivers; still crisp with FXAA
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    this.isSoftware = /swiftshader|llvmpipe|software/i.test(rendererStr);
    this.msaaSamples = (this.hasFloatRT && !this.isSoftware && this.maxSamples >= 4) ? 4 : 0;

    this.programs = {
      voxel: createProgram(gl, VOXEL_VERT, VOXEL_FRAG, 'voxel'),
      shadow: createProgram(gl, SHADOW_VERT, SHADOW_FRAG, 'shadow'),
      sky: createProgram(gl, SKY_VERT, SKY_FRAG, 'sky'),
      shield: createProgram(gl, SHIELD_VERT, SHIELD_FRAG, 'shield'),
      beam: createProgram(gl, BEAM_VERT, BEAM_FRAG, 'beam'),
      particle: createProgram(gl, PARTICLE_VERT, PARTICLE_FRAG, 'particle'),
      bloomPre: createProgram(gl, POST_VERT, BLOOM_PRE_FRAG, 'bloomPre'),
      bloomDown: createProgram(gl, POST_VERT, BLOOM_DOWN_FRAG, 'bloomDown'),
      bloomUp: createProgram(gl, POST_VERT, BLOOM_UP_FRAG, 'bloomUp'),
      tonemap: createProgram(gl, POST_VERT, TONEMAP_FRAG, 'tonemap'),
      fxaa: createProgram(gl, POST_VERT, FXAA_FRAG, 'fxaa'),
    };

    this.emptyVAO = gl.createVertexArray();
    this.shieldGeo = createStreamlinedShieldGeo(gl, 36, 22);
    this.beamGeo = createBeamCylinderGeo(gl, 18, 6);

    // Dynamic particle/ribbon VAO
    this.particleVAO = gl.createVertexArray();
    this.particleVBO = gl.createBuffer();
    gl.bindVertexArray(this.particleVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVBO);
    const stride = 10 * 4; // pos(3), uv(2), color(4), mode(1)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
    gl.bindVertexArray(null);

    // Shadow map (2048x2048)
    this.shadowSize = this.isSoftware ? 1024 : 2048;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.width = 0;
    this.height = 0;
    this.sceneFBO = null;
    this.msaaFBO = null;
    this.bloomLevels = [];
    this.ldrFBO = null;

    this.shadowVP = mat4Identity();
    this.identityMat = mat4Identity();
  }

  resize(width, height) {
    width = Math.max(2, Math.min(3840, Math.round(width)));
    height = Math.max(2, Math.min(2160, Math.round(height)));
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this._rebuildTargets();
  }

  _createTex(w, h, internalFormat, format, type) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  _destroyTargets() {
    const gl = this.gl;
    if (this.sceneFBO) gl.deleteFramebuffer(this.sceneFBO);
    if (this.sceneColor) gl.deleteTexture(this.sceneColor);
    if (this.sceneDepth) gl.deleteRenderbuffer(this.sceneDepth);
    if (this.msaaFBO) gl.deleteFramebuffer(this.msaaFBO);
    if (this.msaaColor) gl.deleteRenderbuffer(this.msaaColor);
    if (this.msaaDepth) gl.deleteRenderbuffer(this.msaaDepth);
    if (this.ldrFBO) gl.deleteFramebuffer(this.ldrFBO);
    if (this.ldrColor) gl.deleteTexture(this.ldrColor);
    for (const lv of this.bloomLevels) {
      gl.deleteFramebuffer(lv.fbo);
      gl.deleteTexture(lv.tex);
      gl.deleteFramebuffer(lv.upFbo);
      gl.deleteTexture(lv.upTex);
    }
    this.bloomLevels = [];
  }

  _rebuildTargets() {
    const gl = this.gl;
    this._destroyTargets();
    const w = this.width, h = this.height;
    const hdrIF = this.hasFloatRT ? gl.RGBA16F : gl.RGBA8;
    const hdrType = this.hasFloatRT ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    // Resolve HDR FBO
    this.sceneColor = this._createTex(w, h, hdrIF, gl.RGBA, hdrType);
    this.sceneDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    this.sceneFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneColor, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.sceneDepth);

    // Optional MSAA renderbuffer FBO
    if (this.msaaSamples > 0) {
      this.msaaColor = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaColor);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.msaaSamples, hdrIF, w, h);
      this.msaaDepth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaDepth);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.msaaSamples, gl.DEPTH_COMPONENT24, w, h);
      this.msaaFBO = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaaFBO);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msaaColor);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msaaDepth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        this.msaaSamples = 0;
        gl.deleteFramebuffer(this.msaaFBO);
        gl.deleteRenderbuffer(this.msaaColor);
        gl.deleteRenderbuffer(this.msaaDepth);
        this.msaaFBO = null;
      }
    }

    // 5-level Bloom pyramid
    let bw = Math.max(2, w >> 1), bh = Math.max(2, h >> 1);
    for (let i = 0; i < 5; i++) {
      const tex = this._createTex(bw, bh, hdrIF, gl.RGBA, hdrType);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

      const upTex = this._createTex(bw, bh, hdrIF, gl.RGBA, hdrType);
      const upFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, upFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, upTex, 0);

      this.bloomLevels.push({ w: bw, h: bh, tex, fbo, upTex, upFbo });
      bw = Math.max(2, bw >> 1);
      bh = Math.max(2, bh >> 1);
    }

    // LDR target for tonemap -> FXAA
    this.ldrColor = this._createTex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    this.ldrFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ldrFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.ldrColor, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  uploadVoxelMesh(submesh) {
    if (!submesh) return null;
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, submesh.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const nb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nb);
    gl.bufferData(gl.ARRAY_BUFFER, submesh.normals, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, 0, 0);

    const cb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cb);
    gl.bufferData(gl.ARRAY_BUFFER, submesh.colorAO, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 0, 0);

    const mb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mb);
    gl.bufferData(gl.ARRAY_BUFFER, submesh.meta, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, true, 0, 0);

    // Instance buffers (created lazily/shared for all meshes so switching is seamless)
    const iMatBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, iMatBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 64, gl.DYNAMIC_DRAW);
    for (let r = 0; r < 4; r++) {
      gl.enableVertexAttribArray(4 + r);
      gl.vertexAttribPointer(4 + r, 4, gl.FLOAT, false, 64, r * 16);
      gl.vertexAttribDivisor(4 + r, 1);
    }
    const iStateBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, iStateBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 16, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(8);
    gl.vertexAttribPointer(8, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(8, 1);

    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, submesh.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return {
      vao,
      indexCount: submesh.indexCount,
      iMatBuf,
      iStateBuf,
      matCap: 1,
    };
  }

  uploadModel(built) {
    return {
      opaque: this.uploadVoxelMesh(built.opaque),
      transparent: this.uploadVoxelMesh(built.transparent),
      bounds: built.bounds,
      voxelCount: built.voxelCount,
    };
  }

  _bindVoxelCommon(progObj, ctx) {
    const gl = this.gl;
    const u = progObj.u;
    gl.uniformMatrix4fv(u.uViewProj, false, ctx.viewProj);
    gl.uniformMatrix4fv(u.uShadowVP, false, this.shadowVP);
    gl.uniform3fv(u.uCamPos, ctx.camPos);
    gl.uniform3fv(u.uSunDir, ctx.sunDir);
    gl.uniform3fv(u.uSunColor, ctx.sunColor);
    gl.uniform3fv(u.uAmbSky, ctx.ambSky);
    gl.uniform3fv(u.uAmbGround, ctx.ambGround);
    gl.uniform1f(u.uTime, ctx.time);
    gl.uniform1f(u.uShadowStrength, ctx.shadowStrength ?? 0.65);
    gl.uniform1i(u.uUseShadow, ctx.useShadow ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(u.uShadowMap, 0);
    gl.uniform1f(u.uFogDensity, ctx.fogDensity ?? 0);
    gl.uniform3fv(u.uFogColor, ctx.fogColor ?? [0.02, 0.03, 0.06]);
    gl.uniform3fv(u.uFogCenter, ctx.fogCenter ?? ctx.camPos);
    gl.uniform1f(u.uConduitSpeed, ctx.conduitSpeed ?? 3.6);
    gl.uniform1f(u.uChargeProgress, ctx.chargeProgress ?? 0);
    gl.uniform1f(u.uConduitMode, ctx.conduitMode ?? 0);
    gl.uniform1f(u.uSunIntensity, ctx.sunIntensity ?? 2.6);
    gl.uniform1f(u.uEmissiveScale, ctx.emissiveScale ?? 1.0);
    gl.uniform3fv(u.uRimTint, ctx.rimTint ?? [0.35, 0.56, 0.85]);
    gl.uniform1f(u.uInteriorMode, ctx.interiorMode ? 1.0 : 0.0);

    const lights = ctx.lights || [];
    const lc = Math.min(12, lights.length);
    gl.uniform1i(u.uLightCount, lc);
    if (lc > 0) {
      const posR = new Float32Array(12 * 4);
      const colI = new Float32Array(12 * 4);
      for (let i = 0; i < lc; i++) {
        const L = lights[i];
        posR[i * 4 + 0] = L.pos[0];
        posR[i * 4 + 1] = L.pos[1];
        posR[i * 4 + 2] = L.pos[2];
        posR[i * 4 + 3] = L.radius;
        colI[i * 4 + 0] = L.color[0];
        colI[i * 4 + 1] = L.color[1];
        colI[i * 4 + 2] = L.color[2];
        colI[i * 4 + 3] = L.intensity;
      }
      gl.uniform4fv(u.uLightPosR, posR);
      gl.uniform4fv(u.uLightColI, colI);
    }
  }

  _drawMesh(mesh, modelMat, globalState, instances, progObj, isShadow = false) {
    if (!mesh) return;
    const gl = this.gl;
    const u = progObj.u;
    gl.bindVertexArray(mesh.vao);
    if (instances && instances.count > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.iMatBuf);
      gl.bufferData(gl.ARRAY_BUFFER, instances.matrices, gl.DYNAMIC_DRAW);
      if (!isShadow) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.iStateBuf);
        gl.bufferData(gl.ARRAY_BUFFER, instances.states, gl.DYNAMIC_DRAW);
      }
      gl.uniform1i(u.uInstanced, 1);
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0, instances.count);
    } else if (!instances) {
      gl.uniform1i(u.uInstanced, 0);
      gl.uniformMatrix4fv(u.uModel, false, modelMat || this.identityMat);
      if (!isShadow) gl.uniform4fv(u.uGlobalState, globalState || [0, 0, 1, 0]);
      gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    }
  }

  // Main render entry point: renders complete frame to canvas
  renderFrame(ctx) {
    const gl = this.gl;
    const { drawList, shields, beams, additiveParticles, alphaParticles } = ctx;

    // 1. Optional Directional Shadow Map Pass
    if (ctx.useShadow && ctx.shadowTarget) {
      const st = ctx.shadowTarget;
      const rad = ctx.shadowRadius || 760;
      const sunEye = [
        st[0] + ctx.sunDir[0] * (rad * 1.8),
        st[1] + ctx.sunDir[1] * (rad * 1.8),
        st[2] + ctx.sunDir[2] * (rad * 1.8),
      ];
      const sView = mat4LookAt(sunEye, st, [0, 1, 0]);
      const sProj = mat4Ortho(-rad, rad, -rad * 0.72, rad * 0.72, 20, rad * 4.2);
      mat4Multiply(sProj, sView, this.shadowVP);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      const sp = this.programs.shadow;
      gl.useProgram(sp.prog);
      gl.uniformMatrix4fv(sp.u.uShadowVP, false, this.shadowVP);
      for (const item of drawList) {
        if (!item.castShadow || !item.model.opaque) continue;
        this._drawMesh(item.model.opaque, item.matrix, null, item.instances, sp, true);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // 2. Main HDR Scene Pass (MSAA if enabled)
    const targetFBO = this.msaaSamples > 0 ? this.msaaFBO : this.sceneFBO;
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFBO);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(ctx.clearColor?.[0] ?? 0.008, ctx.clearColor?.[1] ?? 0.012, ctx.clearColor?.[2] ?? 0.025, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 2a. Cosmos Skybox (background depth)
    if (!ctx.skipSky) {
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      const sk = this.programs.sky;
      gl.useProgram(sk.prog);
      gl.uniformMatrix4fv(sk.u.uInvViewProj, false, ctx.invViewProj);
      gl.uniform3fv(sk.u.uSunDir, ctx.sunDir);
      gl.uniform1f(sk.u.uTime, ctx.time);
      gl.uniform1f(sk.u.uDarken, ctx.skyDarken ?? 0.0);
      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 2b. Opaque Voxel Geometry
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.disable(gl.BLEND);

    const vp = this.programs.voxel;
    gl.useProgram(vp.prog);
    this._bindVoxelCommon(vp, ctx);
    gl.uniform1i(vp.u.uTransPass, 0);

    for (const item of drawList) {
      if (!item.model.opaque) continue;
      if (item.override) {
        if (item.override.chargeProgress !== undefined) gl.uniform1f(vp.u.uChargeProgress, item.override.chargeProgress);
        if (item.override.conduitMode !== undefined) gl.uniform1f(vp.u.uConduitMode, item.override.conduitMode);
        if (item.override.conduitSpeed !== undefined) gl.uniform1f(vp.u.uConduitSpeed, item.override.conduitSpeed);
        if (item.override.emissiveScale !== undefined) gl.uniform1f(vp.u.uEmissiveScale, item.override.emissiveScale);
        if (item.override.fogDensity !== undefined) gl.uniform1f(vp.u.uFogDensity, item.override.fogDensity);
        if (item.override.interiorMode !== undefined) gl.uniform1f(vp.u.uInteriorMode, item.override.interiorMode ? 1.0 : 0.0);
        if (item.override.useShadow !== undefined) gl.uniform1i(vp.u.uUseShadow, item.override.useShadow ? 1 : 0);
        if (item.override.sunIntensity !== undefined) gl.uniform1f(vp.u.uSunIntensity, item.override.sunIntensity);
      }
      this._drawMesh(item.model.opaque, item.matrix, item.state, item.instances, vp, false);
      if (item.override) {
        gl.uniform1f(vp.u.uChargeProgress, ctx.chargeProgress ?? 0);
        gl.uniform1f(vp.u.uConduitMode, ctx.conduitMode ?? 0);
        gl.uniform1f(vp.u.uConduitSpeed, ctx.conduitSpeed ?? 3.6);
        gl.uniform1f(vp.u.uEmissiveScale, ctx.emissiveScale ?? 1.0);
        gl.uniform1f(vp.u.uFogDensity, ctx.fogDensity ?? 0);
        gl.uniform1f(vp.u.uInteriorMode, ctx.interiorMode ? 1.0 : 0.0);
        gl.uniform1i(vp.u.uUseShadow, ctx.useShadow ? 1 : 0);
        gl.uniform1f(vp.u.uSunIntensity, ctx.sunIntensity ?? 2.6);
      }
    }

    // Optional depth clear hook between exterior background and foreground interior overlay (not normally needed if spatially positioned!)

    // 2c. Translucent Voxel Pass (glass viewports, canopies, crystal energy blocks)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniform1i(vp.u.uTransPass, 1);
    for (const item of drawList) {
      if (!item.model.transparent) continue;
      if (item.override) {
        if (item.override.emissiveScale !== undefined) gl.uniform1f(vp.u.uEmissiveScale, item.override.emissiveScale);
        if (item.override.interiorMode !== undefined) gl.uniform1f(vp.u.uInteriorMode, item.override.interiorMode ? 1.0 : 0.0);
      }
      this._drawMesh(item.model.transparent, item.matrix, item.state, item.instances, vp, false);
      if (item.override) {
        gl.uniform1f(vp.u.uEmissiveScale, ctx.emissiveScale ?? 1.0);
        gl.uniform1f(vp.u.uInteriorMode, ctx.interiorMode ? 1.0 : 0.0);
      }
    }

    // 2d. Alpha-blended Particles (smoke / missile vapor trails)
    if (alphaParticles && alphaParticles.vertexCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const pp = this.programs.particle;
      gl.useProgram(pp.prog);
      gl.uniformMatrix4fv(pp.u.uViewProj, false, ctx.viewProj);
      gl.bindVertexArray(this.particleVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVBO);
      gl.bufferData(gl.ARRAY_BUFFER, alphaParticles.data, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, alphaParticles.vertexCount);
    }

    // 2e. Volumetric Beams, Engine Plumes, Pulse Bolts & CIWS Tracers (Additive!)
    gl.blendFunc(gl.ONE, gl.ONE);
    if (beams && beams.count > 0) {
      const bp = this.programs.beam;
      gl.useProgram(bp.prog);
      gl.uniformMatrix4fv(bp.u.uViewProj, false, ctx.viewProj);
      gl.uniform3fv(bp.u.uCamPos, ctx.camPos);
      gl.uniform1f(bp.u.uTime, ctx.time);
      gl.bindVertexArray(this.beamGeo.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.beamGeo.matBuf);
      gl.bufferData(gl.ARRAY_BUFFER, beams.matrices, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.beamGeo.colBuf);
      gl.bufferData(gl.ARRAY_BUFFER, beams.colors, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.beamGeo.parBuf);
      gl.bufferData(gl.ARRAY_BUFFER, beams.params, gl.DYNAMIC_DRAW);
      gl.drawElementsInstanced(gl.TRIANGLES, this.beamGeo.count, gl.UNSIGNED_SHORT, 0, beams.count);
    }

    // 2f. Additive Flares, Shock Rings, Speed Motes, Sparks, Holo Lines/Panels
    if (additiveParticles && additiveParticles.vertexCount > 0) {
      const pp = this.programs.particle;
      gl.useProgram(pp.prog);
      gl.uniformMatrix4fv(pp.u.uViewProj, false, ctx.viewProj);
      gl.bindVertexArray(this.particleVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleVBO);
      gl.bufferData(gl.ARRAY_BUFFER, additiveParticles.data, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, additiveParticles.vertexCount);
    }

    // 2g. Fleet-Wide Energy Shields (Additive Fresnel shells!)
    if (shields && shields.count > 0) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const sp = this.programs.shield;
      gl.useProgram(sp.prog);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, ctx.viewProj);
      gl.uniform3fv(sp.u.uCamPos, ctx.camPos);
      gl.uniform1f(sp.u.uTime, ctx.time);
      gl.bindVertexArray(this.shieldGeo.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.shieldGeo.matBuf);
      gl.bufferData(gl.ARRAY_BUFFER, shields.matrices, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.shieldGeo.stateBuf);
      gl.bufferData(gl.ARRAY_BUFFER, shields.states, gl.DYNAMIC_DRAW);
      gl.drawElementsInstanced(gl.TRIANGLES, this.shieldGeo.count, gl.UNSIGNED_SHORT, 0, shields.count);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);

    // Resolve MSAA -> sceneFBO
    if (this.msaaSamples > 0) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaaFBO);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sceneFBO);
      gl.blitFramebuffer(0, 0, this.width, this.height, 0, 0, this.width, this.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }

    // 3. HDR Dual-Filter Bloom Pyramid
    gl.bindVertexArray(this.emptyVAO);
    const L0 = this.bloomLevels[0];
    gl.bindFramebuffer(gl.FRAMEBUFFER, L0.fbo);
    gl.viewport(0, 0, L0.w, L0.h);
    const pre = this.programs.bloomPre;
    gl.useProgram(pre.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneColor);
    gl.uniform1i(pre.u.uTex, 0);
    gl.uniform2f(pre.u.uTexel, 1 / this.width, 1 / this.height);
    gl.uniform1f(pre.u.uThreshold, ctx.bloomThreshold ?? 0.92);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const dn = this.programs.bloomDown;
    gl.useProgram(dn.prog);
    gl.uniform1i(dn.u.uTex, 0);
    for (let i = 1; i < this.bloomLevels.length; i++) {
      const prev = this.bloomLevels[i - 1];
      const cur = this.bloomLevels[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, cur.fbo);
      gl.viewport(0, 0, cur.w, cur.h);
      gl.bindTexture(gl.TEXTURE_2D, prev.tex);
      gl.uniform2f(dn.u.uTexel, 1 / prev.w, 1 / prev.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    const up = this.programs.bloomUp;
    gl.useProgram(up.prog);
    gl.uniform1i(up.u.uTex, 0);
    // Upsample from smallest to largest, accumulating energy
    for (let i = this.bloomLevels.length - 1; i >= 0; i--) {
      const cur = this.bloomLevels[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, cur.upFbo);
      gl.viewport(0, 0, cur.w, cur.h);
      gl.disable(gl.BLEND);
      if (i === this.bloomLevels.length - 1) {
        gl.bindTexture(gl.TEXTURE_2D, cur.tex);
        gl.uniform2f(up.u.uTexel, 1 / cur.w, 1 / cur.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        const lower = this.bloomLevels[i + 1];
        gl.bindTexture(gl.TEXTURE_2D, lower.upTex);
        gl.uniform2f(up.u.uTexel, 1 / lower.w, 1 / lower.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindTexture(gl.TEXTURE_2D, cur.tex);
        gl.uniform2f(up.u.uTexel, 1 / cur.w, 1 / cur.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.BLEND);
      }
    }

    // 4. ACES Tonemap -> LDR FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ldrFBO);
    gl.viewport(0, 0, this.width, this.height);
    const tm = this.programs.tonemap;
    gl.useProgram(tm.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneColor);
    gl.uniform1i(tm.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, L0.upTex);
    gl.uniform1i(tm.u.uBloom, 1);
    gl.uniform1f(tm.u.uExposure, ctx.exposure ?? 1.05);
    gl.uniform1f(tm.u.uBloomStrength, ctx.bloomStrength ?? 0.24);
    gl.uniform1f(tm.u.uVignette, ctx.vignette ?? 0.22);
    gl.uniform1f(tm.u.uWarmth, ctx.warmth ?? 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 5. Crisp FXAA -> Default Backbuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    const fx = this.programs.fxaa;
    gl.useProgram(fx.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.ldrColor);
    gl.uniform1i(fx.u.uTex, 0);
    gl.uniform2f(fx.u.uTexel, 1 / this.width, 1 / this.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
