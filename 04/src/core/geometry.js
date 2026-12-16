import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const outlineMaterialCache = new Map();

/**
 * 获取缓存的三渲二反面描边材质（着色墨线：深褐紫，非纯黑）
 */
export function getOutlineMaterial(colorHex = 0x2b2234) {
  if (!outlineMaterialCache.has(colorHex)) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.BackSide,
      depthWrite: true,
    });
    outlineMaterialCache.set(colorHex, mat);
  }
  return outlineMaterialCache.get(colorHex);
}

/**
 * 为关键圆润/主体网格添加纤细着色墨线描边（Inverted Hull）
 */
export function addToonOutline(mesh, scale = 1.028, colorHex = 0x2b2234) {
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(colorHex));
  outline.scale.setScalar(scale);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;
  mesh.add(outline);
  return outline;
}

/**
 * 创建带阴影与可选描边的网格
 */
export function makeMesh(geometry, material, {
  position = null,
  rotation = null,
  scale = null,
  castShadow = true,
  receiveShadow = true,
  outline = false,
  outlineScale = 1.028,
  name = '',
} = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  if (name) mesh.name = name;
  if (position) mesh.position.set(position[0], position[1], position[2]);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  if (scale) {
    if (typeof scale === 'number') mesh.scale.setScalar(scale);
    else mesh.scale.set(scale[0], scale[1], scale[2]);
  }
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  if (outline) addToonOutline(mesh, outlineScale);
  return mesh;
}

/**
 * 创建沿 3D 样条的变径有机管状几何体（树干、树枝、银杏树根、松枝、茶壶嘴等）
 */
export function createTaperedTube(points, radiusStart, radiusEnd, tubularSegments = 16, radialSegments = 8, twist = 0) {
  const curve = points instanceof THREE.Curve
    ? points
    : new THREE.CatmullRomCurve3(points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))));

  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    const radius = radiusStart + (radiusEnd - radiusStart) * u;
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const vRatio = j / radialSegments;
      const theta = vRatio * Math.PI * 2 + twist * u;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      N.x = cos * normal.x + sin * binormal.x;
      N.y = cos * normal.y + sin * binormal.y;
      N.z = cos * normal.z + sin * binormal.z;
      N.normalize();

      v.copy(P).addScaledVector(N, radius);
      positions.push(v.x, v.y, v.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(vRatio, u);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

/**
 * 安全合并多个几何体（自动统一非索引与 UV 属性）
 */
export function mergeGeometriesSafe(geometries) {
  const prepared = geometries.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  prepared.forEach((g) => g.dispose());
  return merged;
}

/**
 * 创建掌状枫叶几何体（5 裂片剪影，清晰区别于银杏扇叶）
 */
export function createMapleLeafGeometry(size = 0.16) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -size * 0.45);
  shape.lineTo(size * 0.12, -size * 0.15);
  shape.lineTo(size * 0.55, -size * 0.18);
  shape.lineTo(size * 0.30, size * 0.02);
  shape.lineTo(size * 0.48, size * 0.34);
  shape.lineTo(size * 0.16, size * 0.20);
  shape.lineTo(0, size * 0.58);
  shape.lineTo(-size * 0.16, size * 0.20);
  shape.lineTo(-size * 0.48, size * 0.34);
  shape.lineTo(-size * 0.30, size * 0.02);
  shape.lineTo(-size * 0.55, -size * 0.18);
  shape.lineTo(-size * 0.12, -size * 0.15);
  shape.closePath();
  const geom = new THREE.ShapeGeometry(shape, 1);
  geom.rotateX(-Math.PI * 0.5);
  return geom;
}

/**
 * 创建扇形二裂银杏叶几何体（清晰区别于枫叶）
 */
export function createGinkgoLeafGeometry(size = 0.15) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -size * 0.45);
  shape.quadraticCurveTo(size * 0.48, -size * 0.05, size * 0.44, size * 0.32);
  shape.quadraticCurveTo(size * 0.20, size * 0.48, size * 0.03, size * 0.24);
  shape.lineTo(0, size * 0.16);
  shape.lineTo(-size * 0.03, size * 0.24);
  shape.quadraticCurveTo(-size * 0.20, size * 0.48, -size * 0.44, size * 0.32);
  shape.quadraticCurveTo(-size * 0.48, -size * 0.05, 0, -size * 0.45);
  const geom = new THREE.ShapeGeometry(shape, 3);
  geom.rotateX(-Math.PI * 0.5);
  return geom;
}

/**
 * B: 安全释放缓存的描边材质池
 */
export function disposeGeometryResources() {
  for (const mat of outlineMaterialCache.values()) {
    if (mat && typeof mat.dispose === 'function') {
      mat.dispose();
    }
  }
  outlineMaterialCache.clear();
}

export const dispose = disposeGeometryResources;
