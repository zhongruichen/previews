import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * 轻量三渲二后处理管线（WebGL2 MSAA + 选择性克制 Bloom + 导出 DPR=1 自适应 + 上下文恢复重建 + 安全释放）
 */
export class PostPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.isExport = false;
    this._disposed = false;
    this.lastSceneRenderStats = { calls: 0, triangles: 0 };

    this._createComposerAndPasses();
    this.resize(this.width, this.height, false);
  }

  _createComposerAndPasses() {
    const samples = this.renderer.capabilities.isWebGL2
      ? Math.min(4, this.renderer.capabilities.maxSamples || 0)
      : 0;
    this.renderTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.HalfFloatType,
      samples,
    });
    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.renderPass = new RenderPass(this.scene, this.camera);

    // 在主场景 RenderPass 之后、后处理全屏 Quad 之前捕获真实主场景渲染统计
    const origRenderPass = this.renderPass.render.bind(this.renderPass);
    this.renderPass.render = (r, writeBuffer, readBuffer, deltaTime, maskActive) => {
      origRenderPass(r, writeBuffer, readBuffer, deltaTime, maskActive);
      this.lastSceneRenderStats.calls = r.info.render.calls;
      this.lastSceneRenderStats.triangles = r.info.render.triangles;
    };

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(this.width / 2)), Math.max(1, Math.floor(this.height / 2))),
      0.38, // 克制二次元星辉微光
      0.45,
      1.08  // 高阈值，防止天空与体积光泛白过曝
    );
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  /** WebGL 上下文恢复后丢弃已失效的旧 GL 句柄并重建全新后处理管线 */
  rebuildAfterContextRestore(width = this.width, height = this.height, isExport = this.isExport) {
    if (this._disposed) return;

    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.isExport = isExport;

    // 丢失上下文后的旧 RenderTarget / Pass 句柄已无效，直接解除引用避免调用 .dispose() 触发报错
    this.bloomPass = null;
    this.outputPass = null;
    this.renderPass = null;
    this.composer = null;
    this.renderTarget = null;

    this._createComposerAndPasses();
    this.resize(this.width, this.height, this.isExport);
  }

  resize(width, height, isExport = this.isExport) {
    if (this._disposed) return;
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.isExport = isExport;

    // 导出模式统一强制 DPR = 1；实时模式限制最大等效像素面积不超过 4K（3840×2160），防止高分屏预导出阶段显存激增
    const rawDpr = window.devicePixelRatio || 1;
    const maxRealtimeArea = 3840 * 2160;
    const areaCapDpr = Math.sqrt(maxRealtimeArea / Math.max(1, this.width * this.height));
    const dpr = isExport ? 1 : Math.max(1, Math.min(rawDpr, 2, areaCapDpr));

    if (this.renderer.getPixelRatio() !== dpr) {
      this.renderer.setPixelRatio(dpr);
    }
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.width, this.height);
  }

  render() {
    if (this._disposed) return;
    this.composer.render();
  }

  /** B: 安全释放后处理管线中的所有 RenderTarget 与 Pass 资源 */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    const safeDispose = (obj) => {
      if (obj && typeof obj.dispose === 'function') {
        obj.dispose();
      }
    };

    safeDispose(this.bloomPass);
    safeDispose(this.outputPass);
    safeDispose(this.renderPass);
    if (this.composer) {
      safeDispose(this.composer.renderTarget1);
      safeDispose(this.composer.renderTarget2);
      safeDispose(this.composer);
    }
    safeDispose(this.renderTarget);
  }
}
