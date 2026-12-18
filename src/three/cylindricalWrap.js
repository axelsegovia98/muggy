import * as THREE from 'three';

export const MUG_R_OUT = 4.1;
export const MUG_R_IN = 3.65;
export const MUG_HEIGHT = 9.6;
export const RELIEF_EMBED = 0.09;

const FINISH_PRESETS = {
  glossy: { roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.08 },
  satin: { roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.24 },
  matte: { roughness: 0.68, clearcoat: 0.08, clearcoatRoughness: 0.55 },
};

/**
 * Returns ceramic finish PBR values for a named glaze preset.
 */
export function getFinishPreset(finish = 'glossy') {
  return FINISH_PRESETS[finish] || FINISH_PRESETS.glossy;
}

/**
 * Applies a named glaze preset to an existing MeshPhysicalMaterial,
 * honoring optional per-material offsets stored in userData.
 */
export function applyFinishToMaterial(material, finish = 'glossy') {
  if (!material || !material.isMeshPhysicalMaterial) return;
  const preset = getFinishPreset(finish);
  const overrides = material.userData?.finishOverrides || {};
  material.roughness = overrides.roughness ?? Math.min(1, Math.max(0.04, preset.roughness + (overrides.roughnessDelta ?? 0)));
  material.clearcoat = overrides.clearcoat ?? Math.min(1, Math.max(0, preset.clearcoat + (overrides.clearcoatDelta ?? 0)));
  material.clearcoatRoughness = overrides.clearcoatRoughness ?? Math.min(1, Math.max(0.03, preset.clearcoatRoughness + (overrides.clearcoatRoughnessDelta ?? 0)));
  material.needsUpdate = true;
}

/**
 * Creates a glazed ceramic MeshPhysicalMaterial calibrated for studio lighting.
 */
export function createCeramicMaterial({
  color,
  finish = 'glossy',
  roughness,
  metalness = 0.02,
  map = null,
  bumpMap = null,
  bumpScale = 0.03,
  clearcoat,
  clearcoatRoughness,
  emissive = 0x000000,
  emissiveIntensity = 0,
  side = THREE.FrontSide,
  roughnessDelta = 0,
  clearcoatDelta = 0,
  clearcoatRoughnessDelta = 0,
} = {}) {
  const preset = getFinishPreset(finish);
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: roughness ?? Math.min(1, Math.max(0.04, preset.roughness + roughnessDelta)),
    metalness,
    map,
    bumpMap,
    bumpScale,
    clearcoat: clearcoat ?? Math.min(1, Math.max(0, preset.clearcoat + clearcoatDelta)),
    clearcoatRoughness: clearcoatRoughness ?? Math.min(1, Math.max(0.03, preset.clearcoatRoughness + clearcoatRoughnessDelta)),
    emissive,
    emissiveIntensity,
    side,
  });
  mat.userData.finishOverrides = {
    roughness,
    clearcoat,
    clearcoatRoughness,
    roughnessDelta,
    clearcoatDelta,
    clearcoatRoughnessDelta,
  };
  return mat;
}

function interpolateVec3(a, b) {
  return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
}

function interpolateVec2(a, b) {
  return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
}

function edgeLengthXY(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function subdivideTriangleList(tris, hasUV, maxEdge, maxTris) {
  let current = tris;
  for (let pass = 0; pass < 5; pass++) {
    let changed = false;
    const next = [];
    for (let i = 0; i < current.length; i++) {
      const tri = current[i];
      const [p0, p1, p2] = tri.p;
      const d01 = edgeLengthXY(p0, p1);
      const d12 = edgeLengthXY(p1, p2);
      const d20 = edgeLengthXY(p2, p0);
      const longest = Math.max(d01, d12, d20);

      if (longest > maxEdge && current.length + next.length < maxTris) {
        changed = true;
        const [u0, u1, u2] = hasUV ? tri.uv : [null, null, null];
        if (d01 >= d12 && d01 >= d20) {
          const pm = interpolateVec3(p0, p1);
          const um = hasUV ? interpolateVec2(u0, u1) : null;
          next.push({ p: [p0, pm, p2], uv: hasUV ? [u0, um, u2] : null, mat: tri.mat });
          next.push({ p: [pm, p1, p2], uv: hasUV ? [um, u1, u2] : null, mat: tri.mat });
        } else if (d12 >= d01 && d12 >= d20) {
          const pm = interpolateVec3(p1, p2);
          const um = hasUV ? interpolateVec2(u1, u2) : null;
          next.push({ p: [p0, p1, pm], uv: hasUV ? [u0, u1, um] : null, mat: tri.mat });
          next.push({ p: [p0, pm, p2], uv: hasUV ? [u0, um, u2] : null, mat: tri.mat });
        } else {
          const pm = interpolateVec3(p2, p0);
          const um = hasUV ? interpolateVec2(u2, u0) : null;
          next.push({ p: [p0, p1, pm], uv: hasUV ? [u0, u1, um] : null, mat: tri.mat });
          next.push({ p: [pm, p1, p2], uv: hasUV ? [um, u1, u2] : null, mat: tri.mat });
        }
      } else {
        next.push(tri);
      }
    }
    current = next;
    if (!changed || current.length >= maxTris) break;
  }
  return current;
}

/**
 * Subdivides triangles whose XY span exceeds maxEdge while preserving UVs and material groups.
 */
export function subdivideGeometry(geometry, maxEdge = 0.26, maxTris = 60000) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const posAttr = nonIndexed.getAttribute('position');
  const uvAttr = nonIndexed.getAttribute('uv');
  const hasUV = Boolean(uvAttr);
  const vertCount = posAttr.count;
  const triCount = Math.floor(vertCount / 3);

  const triMat = new Int32Array(triCount);
  if (nonIndexed.groups.length > 0) {
    for (const g of nonIndexed.groups) {
      const startTri = Math.floor(g.start / 3);
      const endTri = Math.min(triCount, Math.floor((g.start + g.count) / 3));
      for (let t = startTri; t < endTri; t++) {
        triMat[t] = g.materialIndex ?? 0;
      }
    }
  }

  const tris = [];
  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    tris.push({
      p: [
        [posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0)],
        [posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1)],
        [posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2)],
      ],
      uv: hasUV
        ? [
            [uvAttr.getX(i0), uvAttr.getY(i0)],
            [uvAttr.getX(i1), uvAttr.getY(i1)],
            [uvAttr.getX(i2), uvAttr.getY(i2)],
          ]
        : null,
      mat: triMat[t],
    });
  }

  const subdivided = subdivideTriangleList(tris, hasUV, maxEdge, maxTris);
  if (nonIndexed.groups.length > 0) {
    subdivided.sort((a, b) => a.mat - b.mat);
  }

  const outPos = new Float32Array(subdivided.length * 9);
  const outUV = hasUV ? new Float32Array(subdivided.length * 6) : null;
  for (let t = 0; t < subdivided.length; t++) {
    const tri = subdivided[t];
    for (let k = 0; k < 3; k++) {
      const pIdx = t * 9 + k * 3;
      outPos[pIdx] = tri.p[k][0];
      outPos[pIdx + 1] = tri.p[k][1];
      outPos[pIdx + 2] = tri.p[k][2];
      if (hasUV) {
        const uIdx = t * 6 + k * 2;
        outUV[uIdx] = tri.uv[k][0];
        outUV[uIdx + 1] = tri.uv[k][1];
      }
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  if (hasUV) {
    result.setAttribute('uv', new THREE.BufferAttribute(outUV, 2));
  }

  if (nonIndexed.groups.length > 0 && subdivided.length > 0) {
    let runStart = 0;
    let currentMat = subdivided[0].mat;
    for (let t = 1; t < subdivided.length; t++) {
      if (subdivided[t].mat !== currentMat) {
        result.addGroup(runStart * 3, (t - runStart) * 3, currentMat);
        runStart = t;
        currentMat = subdivided[t].mat;
      }
    }
    result.addGroup(runStart * 3, (subdivided.length - runStart) * 3, currentMat);
  }

  nonIndexed.dispose();
  return result;
}

/**
 * Normalizes ExtrudeGeometry UVs from raw (u, v) coordinates into [0, 1] using full un-cut bounds.
 */
export function normalizeExtrudeFrontUVs(geometry, minU, maxU, minV, maxV) {
  const posAttr = geometry.getAttribute('position');
  let uvAttr = geometry.getAttribute('uv');
  if (!uvAttr) {
    uvAttr = new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2);
    geometry.setAttribute('uv', uvAttr);
  }
  const spanU = maxU - minU || 1;
  const spanV = maxV - minV || 1;
  for (let i = 0; i < posAttr.count; i++) {
    const u = (posAttr.getX(i) - minU) / spanU;
    const v = (posAttr.getY(i) - minV) / spanV;
    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
  return geometry;
}

/**
 * Applies a 2D transform (rotate around Z, then translate in u, v, w) to local relief geometry
 * prior to cylindrical wrapping.
 */
export function transformLocalRelief(geometry, { rotZ = 0, tx = 0, ty = 0, tz = 0 } = {}) {
  const mat = new THREE.Matrix4();
  const rot = new THREE.Matrix4().makeRotationZ(rotZ);
  const tr = new THREE.Matrix4().makeTranslation(tx, ty, tz);
  mat.multiplyMatrices(tr, rot);
  geometry.applyMatrix4(mat);
  return geometry;
}

/**
 * Computes crease-angle smooth vertex normals on non-indexed BufferGeometry so
 * curved porcelain faces are silky smooth while sharp bevels stay crisp.
 */
export function computeSmoothCreaseNormals(geometry, creaseAngleDeg = 48) {
  geometry.computeVertexNormals();
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const count = posAttr.count;
  const cosThreshold = Math.cos((creaseAngleDeg * Math.PI) / 180);

  // Store original per-vertex face normals
  const faceNormals = new Float32Array(normAttr.array);
  const buckets = new Map();

  for (let i = 0; i < count; i++) {
    const key = `${Math.round(posAttr.getX(i) * 400)},${Math.round(posAttr.getY(i) * 400)},${Math.round(posAttr.getZ(i) * 400)}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(i);
  }

  for (const list of buckets.values()) {
    if (list.length <= 1) continue;
    for (let a = 0; a < list.length; a++) {
      const ia = list[a];
      const nax = faceNormals[ia * 3];
      const nay = faceNormals[ia * 3 + 1];
      const naz = faceNormals[ia * 3 + 2];

      let sx = 0;
      let sy = 0;
      let sz = 0;

      for (let b = 0; b < list.length; b++) {
        const ib = list[b];
        const nbx = faceNormals[ib * 3];
        const nby = faceNormals[ib * 3 + 1];
        const nbz = faceNormals[ib * 3 + 2];
        const dot = nax * nbx + nay * nby + naz * nbz;
        if (dot >= cosThreshold) {
          sx += nbx;
          sy += nby;
          sz += nbz;
        }
      }

      const len = Math.hypot(sx, sy, sz) || 1;
      normAttr.setXYZ(ia, sx / len, sy / len, sz / len);
    }
  }

  normAttr.needsUpdate = true;
}

/**
 * Maps local relief coordinates (u = arc length, v = height, w = outward protrusion)
 * onto the outer curved cylinder wall of the mug. Stores source coords for live relief scaling.
 */
export function wrapGeometryToCylinder(
  geometry,
  { theta0 = 0, y0 = 0, reliefScale = 1.0, subdivide = true, maxEdge = 0.24, embed = RELIEF_EMBED } = {}
) {
  const work = subdivide ? subdivideGeometry(geometry, maxEdge) : geometry;
  const posAttr = work.getAttribute('position');
  const coords = new Float32Array(posAttr.array.length);
  coords.set(posAttr.array);

  for (let i = 0; i < posAttr.count; i++) {
    const u = coords[i * 3];
    const v = coords[i * 3 + 1];
    const w = coords[i * 3 + 2];
    const r = MUG_R_OUT - embed + w * reliefScale;
    const theta = theta0 + u / MUG_R_OUT;
    posAttr.setXYZ(i, r * Math.cos(theta), y0 + v, -r * Math.sin(theta));
  }

  posAttr.needsUpdate = true;
  work.userData.cylindricalSource = { coords, theta0, y0, embed };
  if (work.index) {
    work.computeVertexNormals();
  } else {
    computeSmoothCreaseNormals(work, 48);
  }
  work.computeBoundingSphere();
  return work;
}

/**
 * Live-updates radial protrusion of every wrapped ceramic mesh inside rootObject.
 */
export function updateReliefScale(rootObject, reliefScale) {
  rootObject.traverse((node) => {
    if (!node.isMesh || !node.geometry?.userData?.cylindricalSource) return;
    const { coords, theta0, y0, embed } = node.geometry.userData.cylindricalSource;
    const posAttr = node.geometry.getAttribute('position');
    const baseEmbed = embed ?? RELIEF_EMBED;
    for (let i = 0; i < posAttr.count; i++) {
      const u = coords[i * 3];
      const v = coords[i * 3 + 1];
      const w = coords[i * 3 + 2];
      const r = MUG_R_OUT - baseEmbed + w * reliefScale;
      const theta = theta0 + u / MUG_R_OUT;
      posAttr.setXYZ(i, r * Math.cos(theta), y0 + v, -r * Math.sin(theta));
    }
    posAttr.needsUpdate = true;
    if (node.geometry.index) {
      node.geometry.computeVertexNormals();
    } else {
      computeSmoothCreaseNormals(node.geometry, 48);
    }
    node.geometry.computeBoundingSphere();
  });
}

/**
 * Disposes all geometries and materials under an Object3D subtree.
 */
export function disposeObjectTree(rootObject) {
  if (!rootObject) return;
  const disposedMaterials = new Set();
  const disposedTextures = new Set();
  rootObject.traverse((node) => {
    if (node.geometry) {
      node.geometry.dispose();
    }
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (disposedMaterials.has(mat)) continue;
        disposedMaterials.add(mat);
        for (const key of ['map', 'bumpMap', 'normalMap', 'roughnessMap']) {
          const tex = mat[key];
          if (tex && !disposedTextures.has(tex)) {
            disposedTextures.add(tex);
            tex.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}
