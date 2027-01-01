// One KTX2 loader and one texture cache for the client and every add-on.
import * as THREE from '../vendor/three.js';

export const isKtx2 = (url) => /\.ktx2($|[?#])/i.test(String(url));

export function createTextures(renderer, vendorBase, { aniso = 4 } = {}) {
  const ktx2 = new THREE.KTX2Loader().setTranscoderPath(vendorBase + 'basis/').setWorkerLimit(2).detectSupport(renderer);
  const plain = new THREE.TextureLoader();
  const cache = new Map();
  const maxAniso = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());

  function loadTexture(url, o = {}) {
    const href = new URL(url, o.base || document.baseURI).href;
    const key = [href, o.srgb, o.flipY, o.repeat].join('|');
    if (cache.has(key)) return cache.get(key);
    const k = isKtx2(href);
    const p = (k ? ktx2 : plain).loadAsync(href).then((t) => {
      if (o.srgb !== undefined) t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      else if (!k) t.colorSpace = THREE.SRGBColorSpace;
      if (!k) t.flipY = !!o.flipY;
      if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(o.anisotropy ?? maxAniso, renderer.capabilities.getMaxAnisotropy());
      t.userData.shared = true;
      t.needsUpdate = true;
      return t;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
    return p;
  }
  return { ktx2, loadTexture };
}
