import * as THREE from 'three';
import { mergeGeometriesSafe } from './geometry.js';

/**
 * 共享静态几何与反面描边合批器（画室建筑 / 画室室内模式）
 * 按 material + castShadow + receiveShadow 分桶，静态描边合并为单个 OutlineBatch，
 * 小件（< smallShadowThreshold）自动关闭 castShadow。
 */
export function batchStaticSubtree(root, {
  exclude = null,
  outlineBatchName = 'OutlineBatch',
  batchPrefix = 'StaticBatch',
  smallShadowThreshold = 0.25,
  preserveInteractive = null,
} = {}) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();

  const matIds = new Map();
  let nextMatId = 1;
  const buckets = new Map();
  const excludedSet = exclude instanceof Set ? exclude : new Set(exclude || []);

  function walk(obj) {
    if (excludedSet.has(obj)) return;
    if (obj !== root && !preserveInteractive && (obj.userData?.interactive || obj.userData?.interactiveType)) {
      return;
    }

    if (obj.isMesh && !obj.isInstancedMesh && !obj.isSkinnedMesh) {
      const mat = obj.material;
      if (mat && !Array.isArray(mat) && obj.geometry) {
        relMatrix.multiplyMatrices(invRoot, obj.matrixWorld);
        if (relMatrix.determinant() > 0) {
          const isOutline = Boolean(obj.userData?.isOutline);
          let castShadow = isOutline ? false : Boolean(obj.castShadow);
          const receiveShadow = isOutline ? false : Boolean(obj.receiveShadow);

          if (castShadow && smallShadowThreshold > 0) {
            if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
            if (obj.geometry.boundingBox) {
              tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
              tmpBox.getSize(tmpSize);
              if (Math.max(tmpSize.x, tmpSize.y, tmpSize.z) < smallShadowThreshold) {
                castShadow = false;
                obj.castShadow = false;
              }
            }
          }

          let matId = matIds.get(mat);
          if (!matId) {
            matId = nextMatId++;
            matIds.set(mat, matId);
          }
          const key = isOutline
            ? `outline:${matId}`
            : `${matId}:${castShadow ? 1 : 0}:${receiveShadow ? 1 : 0}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = { material: mat, castShadow, receiveShadow, isOutline, entries: [] };
            buckets.set(key, bucket);
          }
          bucket.entries.push({ mesh: obj, matrix: relMatrix.clone() });
        }
      }
    }

    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      walk(children[i]);
    }
  }

  walk(root);

  const removedGeoms = new Set();
  const removedMeshes = new Set();
  let batchIdx = 0;

  for (const bucket of buckets.values()) {
    if (bucket.entries.length < 2) continue;

    const geoms = [];
    const wantVertexColors = Boolean(bucket.material.vertexColors);
    for (let i = 0; i < bucket.entries.length; i++) {
      const { mesh, matrix } = bucket.entries[i];
      const g = mesh.geometry.clone();
      g.applyMatrix4(matrix);
      if (wantVertexColors) {
        if (!g.attributes.color) {
          const count = g.attributes.position.count;
          const arr = new Float32Array(count * 3);
          arr.fill(1);
          g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        }
      } else if (g.attributes.color) {
        g.deleteAttribute('color');
      }
      geoms.push(g);
      removedGeoms.add(mesh.geometry);
      removedMeshes.add(mesh);
    }

    const mergedGeo = mergeGeometriesSafe(geoms);
    for (let i = 0; i < geoms.length; i++) geoms[i].dispose();
    if (!mergedGeo) continue;

    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    if (bucket.isOutline) {
      mergedMesh.name = outlineBatchName;
      mergedMesh.userData.isOutline = true;
    } else {
      mergedMesh.name = `${batchPrefix}_${batchIdx++}`;
    }
    if (preserveInteractive) {
      mergedMesh.userData.interactive = preserveInteractive;
    }
    root.add(mergedMesh);
  }

  for (const m of removedMeshes) {
    if (m.parent) m.parent.remove(m);
  }

  const stillUsedGeoms = new Set();
  root.traverse((obj) => {
    if (obj.geometry) stillUsedGeoms.add(obj.geometry);
  });
  for (const g of removedGeoms) {
    if (!stillUsedGeoms.has(g)) {
      g.dispose();
    }
  }
}

function extractGroupGeometries(geom, materials) {
  const src = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!src.attributes.normal) src.computeVertexNormals();
  const posAttr = src.attributes.position;
  const normAttr = src.attributes.normal;
  const uvAttr = src.attributes.uv;
  const results = [];
  for (let i = 0; i < src.groups.length; i++) {
    const grp = src.groups[i];
    const mat = materials[grp.materialIndex];
    if (!mat || grp.count <= 0) continue;
    const start = grp.start;
    const end = Math.min(posAttr.count, start + grp.count);
    const vertCount = end - start;
    if (vertCount <= 0) continue;
    const sub = new THREE.BufferGeometry();
    sub.setAttribute('position', new THREE.Float32BufferAttribute(posAttr.array.slice(start * 3, end * 3), 3));
    sub.setAttribute('normal', new THREE.Float32BufferAttribute(normAttr.array.slice(start * 3, end * 3), 3));
    if (uvAttr) {
      sub.setAttribute('uv', new THREE.Float32BufferAttribute(uvAttr.array.slice(start * 2, end * 2), 2));
    } else {
      sub.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertCount * 2), 2));
    }
    results.push({ geom: sub, material: mat });
  }
  src.dispose();
  return results;
}

function isBatchableMaterial(mat) {
  return Boolean(mat && !mat.isShaderMaterial && !mat.transparent);
}

/**
 * 共享静态几何与反面描边合批器（支持多材质分组拆分，用于花摊水池与庭院植被模块）
 */
export function batchStaticSubtreeMultiMat(rootGroup, excludedRoots, namePrefix = 'StaticBatch') {
  rootGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const buckets = new Map();

  function addToBucket(key, meta, entry) {
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: meta.material,
        castShadow: meta.castShadow,
        receiveShadow: meta.receiveShadow,
        isOutline: meta.isOutline,
        hasMultiMat: false,
        entries: [],
      };
      buckets.set(key, bucket);
    }
    if (entry.fromMultiMat) bucket.hasMultiMat = true;
    bucket.entries.push(entry);
  }

  function visit(obj) {
    if (excludedRoots && excludedRoots.has(obj)) return;
    if (!obj.visible) return;

    if (obj.isMesh && !obj.isInstancedMesh && !obj.isSkinnedMesh && obj.geometry) {
      const isOutline = Boolean(obj.userData && obj.userData.isOutline);
      const hasNonOutlineChild = obj.children.some((c) => !(c.userData && c.userData.isOutline));

      if (obj.renderOrder === 0 && obj.frustumCulled !== false && obj.matrixWorld.determinant() >= 0) {
        if (isOutline) {
          if (!Array.isArray(obj.material) && isBatchableMaterial(obj.material)) {
            const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
            const key = `outline_${obj.material.uuid}`;
            addToBucket(
              key,
              { material: obj.material, castShadow: false, receiveShadow: false, isOutline: true },
              { mesh: obj, relMat, subGeom: null, fromMultiMat: false }
            );
          }
        } else if (!hasNonOutlineChild) {
          if (Array.isArray(obj.material)) {
            const allOk = obj.material.length > 0 && obj.material.every(isBatchableMaterial);
            if (allOk && obj.geometry.groups && obj.geometry.groups.length > 0) {
              const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
              const subs = extractGroupGeometries(obj.geometry, obj.material);
              for (let i = 0; i < subs.length; i++) {
                const { geom: subGeom, material: subMat } = subs[i];
                const key = `mesh_${subMat.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}`;
                addToBucket(
                  key,
                  { material: subMat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, isOutline: false },
                  { mesh: obj, relMat, subGeom, fromMultiMat: true }
                );
              }
            }
          } else if (isBatchableMaterial(obj.material)) {
            const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
            const key = `mesh_${obj.material.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}`;
            addToBucket(
              key,
              { material: obj.material, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, isOutline: false },
              { mesh: obj, relMat, subGeom: null, fromMultiMat: false }
            );
          }
        }
      }
    }

    for (let i = 0; i < obj.children.length; i++) {
      visit(obj.children[i]);
    }
  }

  visit(rootGroup);

  const batchContainer = new THREE.Group();
  batchContainer.name = `${namePrefix}_StaticBatches`;
  const removedMeshes = new Set();
  let batchIdx = 0;
  let outlineIdx = 0;

  for (const bucket of buckets.values()) {
    const shouldMerge = bucket.isOutline
      ? bucket.entries.length >= 2
      : (bucket.entries.length >= 2 || bucket.hasMultiMat);

    if (!shouldMerge) {
      for (let i = 0; i < bucket.entries.length; i++) {
        if (bucket.entries[i].subGeom) bucket.entries[i].subGeom.dispose();
      }
      continue;
    }

    const geomsToMerge = [];
    for (let i = 0; i < bucket.entries.length; i++) {
      const entry = bucket.entries[i];
      const g = entry.subGeom ? entry.subGeom : entry.mesh.geometry.clone();
      g.applyMatrix4(entry.relMat);
      geomsToMerge.push(g);
      removedMeshes.add(entry.mesh);
    }

    const merged = mergeGeometriesSafe(geomsToMerge);
    for (let i = 0; i < geomsToMerge.length; i++) {
      geomsToMerge[i].dispose();
    }

    if (!merged) continue;

    const batchedMesh = new THREE.Mesh(merged, bucket.material);
    batchedMesh.name = bucket.isOutline
      ? `${namePrefix}_StaticOutline_${outlineIdx++}`
      : `${namePrefix}_StaticBatch_${batchIdx++}`;
    batchedMesh.castShadow = bucket.isOutline ? false : bucket.castShadow;
    batchedMesh.receiveShadow = bucket.isOutline ? false : bucket.receiveShadow;
    if (bucket.isOutline) {
      batchedMesh.userData.isOutline = true;
    }
    batchContainer.add(batchedMesh);
  }

  if (batchContainer.children.length > 0) {
    for (const m of removedMeshes) {
      if (m.parent) m.parent.remove(m);
    }
    rootGroup.add(batchContainer);

    const liveGeoms = new Set();
    rootGroup.traverse((obj) => {
      if (obj.geometry) liveGeoms.add(obj.geometry);
    });
    for (const m of removedMeshes) {
      if (m.geometry && !liveGeoms.has(m.geometry)) {
        m.geometry.dispose();
        liveGeoms.add(m.geometry);
      }
    }
  }
}
