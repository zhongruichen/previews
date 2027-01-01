// Memory and triangle budgets per tier, and texture downscaling to stay inside them.
import * as THREE from '../vendor/three.js';

// radius/tileMB: tile streaming. back: share of the radius kept behind the car. detail: distance beyond which small tile detail is hidden.
// cells: distance beyond which prop cells are hidden. shadow/traffic/life: 0 leaves the add-on's own choice.
// tex: largest texture area in megapixels per class; 0 = unlimited.
export const BUDGETS = {
  low: { radius: 260, back: 0.6, tileMB: 60, detail: 100, sidewalk: true, cells: 180, shadow: 1024, traffic: 14, life: 10, city: 0.4, dropFar: /^forest/,
    tex: { far: 0.6, atlas: 1.1, plain: 1.1, ground: 0.3, marks: 0.7, terrain: 0.07, terrainFar: 0.07, props: 1.2, leaves: 1.1, minor: 0.6, traffic: 0.8, mask: 0.2, sky: 1.1, other: 1.1 } },
  mid: { radius: 500, back: 0.6, tileMB: 150, detail: 220, cells: 450, shadow: 0, traffic: 0, life: 0, city: 0.75,
    tex: { far: 1.1, atlas: 0, plain: 1.1, ground: 0, marks: 0, terrain: 0, terrainFar: 0.27, props: 0, leaves: 1.1, minor: 1.2, traffic: 0, mask: 0, sky: 0, other: 4.7 } },
  high: { radius: 800, back: 1, tileMB: 300, detail: 600, cells: 0, shadow: 0, traffic: 0, life: 0, city: 1, tex: {} },
};
export const TEX_EDGE = { low: 1024, mid: 2048, high: 4096 };
export const budgetFor = (q) => BUDGETS[q] || BUDGETS.mid;

export const texBytes = (t) => {
  const im = t && t.image;
  if (t && t.isCompressedTexture) return (t.mipmaps || []).reduce((a, m) => a + ((m.data && m.data.byteLength) || 0), 0);
  return im && im.width ? im.width * im.height * (t.generateMipmaps === false ? 4 : 5.33) : 0;
};

function target(im, mp) {
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
  if (!mp || !w || !h || w * h <= mp * 1.05e6) return null;
  // Whole halvings keep atlas cells aligned.
  let k = 1;
  while ((w * h) / (k * k) > mp * 1.05e6 && k < 8) k *= 2;
  return [Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k))];
}
const drawable = (im) => im && !im.data && ((typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) || (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement));

function viaCanvas(im, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, w, h);
  return c;
}

/** Replaces a texture's image with a smaller copy when it exceeds `mp` megapixels. */
export async function shrink(t, mp) {
  const im = t && t.image;
  if (!mp || !drawable(im) || t.isCompressedTexture) return t;
  const s = target(im, mp);
  if (!s) return t;
  let out = null;
  if (typeof createImageBitmap === 'function') {
    try {
      out = await createImageBitmap(im, { resizeWidth: s[0], resizeHeight: s[1], resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      if (out.width !== s[0]) { out.close(); out = null; }
    } catch (e) { out = null; }
  }
  // Bitmaps ignore flipY, so a flipped image goes through a canvas.
  if (out && t.flipY) { const c = viaCanvas(out, s[0], s[1]); out.close(); out = c; }
  if (!out) out = viaCanvas(im, s[0], s[1]);
  if (t.image !== im) return t;
  t.image = out; t.needsUpdate = true;
  if (im.close) im.close();
  return t;
}

/** Restores a shrunk texture from its encoded bytes. */
export async function upgrade(t, blob) {
  let im;
  if (typeof createImageBitmap === 'function') im = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  else { const u = URL.createObjectURL(blob); im = new Image(); im.src = u; await im.decode().finally(() => URL.revokeObjectURL(u)); }
  if (t.userData.gone) { if (im.close) im.close(); return; }
  const old = t.image;
  t.dispose(); t.image = im; t.needsUpdate = true;
  if (old && old.close) old.close();
}

/** Same, synchronously, for textures already in the scene. */
export function shrinkNow(t, mp) {
  const im = t && t.image;
  if (!mp || !drawable(im) || t.isCompressedTexture || t.isRenderTargetTexture) return;
  const s = target(im, mp);
  if (!s) return;
  t.dispose();
  t.image = viaCanvas(im, s[0], s[1]); t.needsUpdate = true;
}

const classOf = (url) => {
  const f = url.split('?')[0];
  if (/\/traffic\//.test(f)) return /_m\.|mask|rough|_orm/i.test(f) ? 'mask' : 'traffic';
  if (/\/life\//.test(f)) return 'minor';
  if (/\/props\//.test(f)) return /harbor|sign/i.test(f) ? 'minor' : /leaves/i.test(f) ? 'leaves' : 'props';
  if (/\/(look|drive|world)\//.test(f)) return null;
  return 'other';
};

/** Downscales images that add-ons load through THREE.TextureLoader. */
export function limitAddonTextures(B) {
  if (!B.tex.other) return;
  const P = THREE.TextureLoader.prototype, load = P.load;
  P.load = function (url, onLoad, onProgress, onError) {
    const c = classOf(new URL(url, document.baseURI).pathname), mp = c && B.tex[c];
    if (!mp) return load.call(this, url, onLoad, onProgress, onError);
    return load.call(this, url, (t) => { shrink(t, mp).catch(() => {}).then(() => onLoad && onLoad(t)); }, onProgress, onError);
  };
}

export function worldClass(name, kind) {
  if (kind === 'far' || /\/far\//.test(name)) return 'far';
  if (/mark/.test(name)) return 'marks';
  if (/asphalt|concrete|walk|struct|flute|road/.test(name)) return 'ground';
  return /\/atlas\./.test(name) ? 'plain' : 'atlas';
}

/** Keeps only casters that can reach the shadow cascade. */
const _c = new THREE.Vector3();
export function cullCasters(root, x, z, reach) {
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const u = o.userData;
    if (u.liteCast === undefined) { if (!o.castShadow) return; u.liteCast = true; }
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const bs = g.boundingSphere, e = o.matrixWorld.elements;
    _c.copy(bs.center).applyMatrix4(o.matrixWorld);
    const r = bs.radius * Math.hypot(e[0], e[1], e[2]);
    o.castShadow = Math.hypot(_c.x - x, _c.z - z) - r * 0.7 < reach;
  });
}
