import * as THREE from 'three';
import {
  MUG_R_OUT,
  createCeramicMaterial,
  applyFinishToMaterial,
  wrapGeometryToCylinder,
  normalizeExtrudeFrontUVs,
  transformLocalRelief,
  updateReliefScale,
  disposeObjectTree,
} from '../three/cylindricalWrap.js';
import { createYugiohCardBackBumpMap } from './yugiohTexture.js';
import yugiohCardUrl from '../../references/1/04-carta-yugioh.jpg';

/**
 * Helper to create a curved cylindrical TubeGeometry directly inside local relief coords (u, v, w),
 * so wrapping handles the cylinder curvature and relief scaling cleanly.
 */
function buildLocalTube(
  points,
  radius,
  tubularSegments = 20,
  radialSegments = 12,
  { capStart = true, capEnd = true } = {}
) {
  const curve = new THREE.CatmullRomCurve3(points.map(([u, v, w]) => new THREE.Vector3(u, v, w)));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const parts = [geo];

  if (capStart) {
    const startCap = new THREE.SphereGeometry(radius, radialSegments, 10);
    startCap.translate(...points[0]);
    parts.push(startCap);
  }
  if (capEnd) {
    const endCap = new THREE.SphereGeometry(radius, radialSegments, 10);
    endCap.translate(...points[points.length - 1]);
    parts.push(endCap);
  }
  return mergeSimpleGeometries(parts);
}

/**
 * Builds a tapered organic tube along a 3D curve in local (u, v, w) coords using a radius function.
 * Great for razor-sharp swept-back blood fins, dynamic sleeves, and spear tips.
 */
function buildTaperedLocalTube(points, radiusFn, tubularSegments = 16, radialSegments = 10, { scaleW = 0.85 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(([u, v, w]) => new THREE.Vector3(u, v, w)));
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const indices = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    const r = Math.max(0.004, radiusFn(t));

    for (let j = 0; j <= radialSegments; j++) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(phi);
      const sin = Math.sin(phi);
      const vx = p.x + r * (cos * n.x + sin * b.x);
      const vy = p.y + r * (cos * n.y + sin * b.y);
      const vz = Math.max(0.0, p.z + r * scaleW * (cos * n.z + sin * b.z));
      positions.push(vx, vy, vz);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Lightweight non-indexed geometry merger preserving position + uv attributes.
 */
function mergeSimpleGeometries(geos) {
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  let allHaveUV = true;

  for (const g of nonIndexed) {
    const pos = g.getAttribute('position');
    totalVerts += pos.count;
    if (!g.getAttribute('uv')) allHaveUV = false;
  }

  const posOut = new Float32Array(totalVerts * 3);
  const uvOut = allHaveUV ? new Float32Array(totalVerts * 2) : null;
  let offset = 0;

  for (const g of nonIndexed) {
    const pos = g.getAttribute('position');
    posOut.set(pos.array, offset * 3);
    if (allHaveUV) {
      const uv = g.getAttribute('uv');
      uvOut.set(uv.array, offset * 2);
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  if (allHaveUV) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
  }
  return merged;
}

function addWrappedMesh(
  parent,
  geometry,
  material,
  wrapOptions,
  { castShadow = true, receiveShadow = true } = {}
) {
  const wrapped = wrapGeometryToCylinder(geometry, wrapOptions);
  geometry.dispose();
  const mesh = new THREE.Mesh(wrapped, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * Applies a full 3D matrix in local relief space (u, v, w) and clamps inward w so no
 * sculpted piece pierces through the mug wall.
 */
function applyHandTransform(geometry, matrix, minW = 0.02) {
  geometry.applyMatrix4(matrix);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) < minW) {
      pos.setZ(i, minW);
    }
  }
  pos.needsUpdate = true;
  return geometry;
}

/**
 * Shared 3D pose configuration for Choso's Convergence / Piercing Blood hands:
 * diagonal upper-left -> lower-right, advancing outward toward the viewer in a
 * three-quarter frontal-top view that exposes the right hand's back (left side),
 * top edges with both parallel thumbs, and two side-by-side rows of 4 pressed fingers.
 */
function createHandsPoseConfig() {
  const theta0Deg = 40;
  const theta0 = THREE.MathUtils.degToRad(theta0Deg);
  const y0 = 0.72;

  const ry = new THREE.Matrix4().makeRotationY(-0.42);
  const rx = new THREE.Matrix4().makeRotationX(0.28);
  const rz = new THREE.Matrix4().makeRotationZ(-0.48);
  const tr = new THREE.Matrix4().makeTranslation(0.0, 0.0, 0.56);

  // handMatrix = T * Rz * Rx * Ry
  const handMatrix = new THREE.Matrix4()
    .multiplyMatrices(tr, rz)
    .multiply(rx)
    .multiply(ry);

  const nozzleTipLocal = new THREE.Vector3(1.36, 0.03, 0.0).applyMatrix4(handMatrix);
  const exitDeg = theta0Deg + THREE.MathUtils.radToDeg(nozzleTipLocal.x / MUG_R_OUT);
  const exitY = y0 + nozzleTipLocal.y;
  const exitW = Math.max(0.32, nozzleTipLocal.z);

  return {
    theta0Deg,
    theta0,
    y0,
    handMatrix,
    exitLocal: nozzleTipLocal,
    exitDeg,
    exitY,
    exitW,
  };
}

/**
 * 1. CHOSO'S HANDS IN CONVERGENCE / PIERCING BLOOD POSE (3/4 frontal-top diagonal)
 */
function buildChosoHandsLayer(materials, reliefScale, pose) {
  const group = new THREE.Group();
  group.name = 'choso-hands';
  const wrapOpts = { theta0: pose.theta0, y0: pose.y0, reliefScale, maxEdge: 0.2 };

  const addPosed = (geo, mat, opts = wrapOpts) => {
    applyHandTransform(geo, pose.handMatrix, 0.02);
    addWrappedMesh(group, geo, mat, opts);
  };

  // Compute exact transformed wrist anchors so loose kimono sleeves join seamlessly
  const rightWristAnchor = new THREE.Vector3(-0.62, 0.0, 0.16).applyMatrix4(pose.handMatrix);
  const leftWristAnchor = new THREE.Vector3(-0.56, 0.06, -0.14).applyMatrix4(pose.handMatrix);

  // Loose light-gray sorcerer kimono sleeve — right arm entering from upper-left background
  const rightSleeve = buildTaperedLocalTube(
    [
      [-1.92, 0.96, 0.12],
      [-1.38, 0.72, 0.24],
      [-0.94, 0.48, 0.34],
      [rightWristAnchor.x, rightWristAnchor.y, Math.max(0.18, rightWristAnchor.z)],
    ],
    (t) => THREE.MathUtils.lerp(0.56, 0.32, Math.pow(t, 0.85)),
    18,
    16,
    { scaleW: 0.68 }
  );
  addWrappedMesh(group, rightSleeve, materials.cuff, wrapOpts);

  // Loose light-gray kimono sleeve — left arm entering from upper-center behind the thumbs
  const leftSleeve = buildTaperedLocalTube(
    [
      [-0.98, 1.24, 0.1],
      [-0.78, 0.92, 0.18],
      [-0.64, 0.64, 0.26],
      [leftWristAnchor.x, leftWristAnchor.y, Math.max(0.1, leftWristAnchor.z)],
    ],
    (t) => THREE.MathUtils.lerp(0.5, 0.29, Math.pow(t, 0.85)),
    16,
    16,
    { scaleW: 0.62 }
  );
  addWrappedMesh(group, leftSleeve, materials.cuffShadow, wrapOpts);

  // Subtle folded sleeve cuff ridges framing the wrists
  const rightCuffFold = buildLocalTube(
    [
      [rightWristAnchor.x - 0.32, rightWristAnchor.y + 0.34, Math.max(0.12, rightWristAnchor.z - 0.08)],
      [rightWristAnchor.x - 0.1, rightWristAnchor.y + 0.08, Math.max(0.24, rightWristAnchor.z + 0.1)],
      [rightWristAnchor.x - 0.18, rightWristAnchor.y - 0.24, Math.max(0.12, rightWristAnchor.z - 0.04)],
    ],
    0.078,
    14,
    10
  );
  addWrappedMesh(group, rightCuffFold, materials.cuffTrim, wrapOpts);

  const leftCuffFold = buildLocalTube(
    [
      [leftWristAnchor.x - 0.24, leftWristAnchor.y + 0.3, Math.max(0.08, leftWristAnchor.z - 0.06)],
      [leftWristAnchor.x - 0.02, leftWristAnchor.y + 0.1, Math.max(0.14, leftWristAnchor.z + 0.08)],
      [leftWristAnchor.x + 0.18, leftWristAnchor.y - 0.16, Math.max(0.08, leftWristAnchor.z - 0.04)],
    ],
    0.07,
    12,
    10
  );
  addWrappedMesh(group, leftCuffFold, materials.cuffTrim, wrapOpts);

  // Canonical hand space: hx = fingers forward, hy = thumbs up, hz = +right hand / -left hand
  // Sculpted wrists bridging sleeves into palms
  const rightWrist = buildLocalTube(
    [
      [-0.86, 0.02, 0.16],
      [-0.4, 0.0, 0.16],
    ],
    0.26,
    12,
    14
  );
  rightWrist.scale(1.0, 1.08, 0.62);
  addPosed(rightWrist, materials.skin);

  const leftWrist = buildLocalTube(
    [
      [-0.8, 0.06, -0.15],
      [-0.38, 0.02, -0.15],
    ],
    0.25,
    12,
    14
  );
  leftWrist.scale(1.0, 1.06, 0.6);
  addPosed(leftWrist, materials.skinShadow);

  // Palms pressed flat together (right hand on +Z closer to viewer / left side, left hand on -Z)
  const rightPalm = new THREE.SphereGeometry(0.54, 22, 16);
  rightPalm.scale(1.18, 0.9, 0.34);
  rightPalm.translate(-0.08, 0.0, 0.145);
  addPosed(rightPalm, materials.skin, { ...wrapOpts, subdivide: false });

  const leftPalm = new THREE.SphereGeometry(0.53, 22, 16);
  leftPalm.scale(1.16, 0.88, 0.33);
  leftPalm.translate(-0.06, 0.01, -0.145);
  addPosed(leftPalm, materials.skinShadow, { ...wrapOpts, subdivide: false });

  // Subtle rounded knuckle mounds across the back of the right hand (natural, not a sharp bar)
  const knuckleYs = [-0.26, -0.08, 0.1, 0.27];
  for (let i = 0; i < 4; i++) {
    const kn = new THREE.SphereGeometry(0.082, 12, 10);
    kn.scale(1.15, 0.9, 0.65);
    kn.translate(0.28, knuckleYs[i], 0.22);
    addPosed(kn, materials.skin, { ...wrapOpts, subdivide: false });
  }

  // Two parallel rows of 4 straight pressed fingers pointing toward the viewer
  const fingerYs = [-0.31, -0.11, 0.09, 0.29];
  const fingerEnds = [1.02, 1.2, 1.24, 1.12];
  const fingerRadii = [0.09, 0.102, 0.104, 0.094];

  for (let i = 0; i < 4; i++) {
    const fy = fingerYs[i];
    const fxEnd = fingerEnds[i];
    const r = fingerRadii[i];

    // Right hand fingers (+Z row — closest to viewer on left side)
    const rfGeo = buildLocalTube(
      [
        [0.18, fy, 0.135],
        [0.68, fy, 0.125],
        [fxEnd, fy - 0.01, 0.112],
      ],
      r,
      14,
      10
    );
    addPosed(rfGeo, materials.skin);

    // Left hand fingers (-Z row — clearly peeking on right side in 3/4 view)
    const lfGeo = buildLocalTube(
      [
        [0.18, fy + 0.01, -0.135],
        [0.68, fy + 0.01, -0.125],
        [fxEnd + 0.015, fy, -0.112],
      ],
      r * 0.98,
      14,
      10
    );
    addPosed(lfGeo, materials.skinShadow);
  }

  // Subtle dark crease bead along palm seam between the two hands to sharpen finger separation
  const seamLine = buildLocalTube(
    [
      [0.18, 0.36, 0.0],
      [0.65, 0.37, 0.0],
      [1.14, 0.29, 0.0],
    ],
    0.024,
    12,
    8
  );
  addPosed(seamLine, materials.skinCrease);

  // Two parallel thumbs locked side by side along the upper edge (iconic 3/4 manga silhouette)
  const rightThumb = buildLocalTube(
    [
      [-0.28, 0.32, 0.165],
      [0.08, 0.49, 0.155],
      [0.48, 0.49, 0.135],
      [0.8, 0.41, 0.118],
    ],
    0.118,
    16,
    12
  );
  addPosed(rightThumb, materials.skin);

  const leftThumb = buildLocalTube(
    [
      [-0.26, 0.34, -0.15],
      [0.1, 0.5, -0.14],
      [0.5, 0.5, -0.125],
      [0.81, 0.42, -0.11],
    ],
    0.112,
    16,
    12
  );
  addPosed(leftThumb, materials.skinShadow);

  // Compact pressurized crimson blood sphere nestled cleanly right past the fingertips (zero protruding tube edge)
  const nozzleOrb = new THREE.SphereGeometry(0.118, 16, 12);
  nozzleOrb.scale(1.18, 0.96, 0.92);
  nozzleOrb.translate(1.36, 0.03, 0.0);
  addPosed(nozzleOrb, materials.blood, { ...wrapOpts, subdivide: false });

  const muzzleRing = buildLocalTube(
    [
      [1.3, 0.145, 0.0],
      [1.32, 0.03, 0.11],
      [1.3, -0.085, 0.0],
      [1.28, 0.03, -0.11],
      [1.3, 0.145, 0.0],
    ],
    0.028,
    20,
    8,
    { capStart: false, capEnd: false }
  );
  addPosed(muzzleRing, materials.bloodHighlight);

  return group;
}

/**
 * Shared height trajectory y(theta) for the thin, taut Piercing Blood beam
 * starting exactly at the transformed nozzle tip between Choso's fingertips.
 */
function bloodPathY(thetaDeg, exitDeg = 53.3, exitY = 0.05) {
  if (thetaDeg <= 152) {
    const t = THREE.MathUtils.clamp((thetaDeg - exitDeg) / (152 - exitDeg), 0, 1);
    return THREE.MathUtils.lerp(exitY, -0.04, t);
  }
  if (thetaDeg <= 256) {
    const t = (thetaDeg - 152) / (256 - 152);
    return THREE.MathUtils.lerp(-0.04, -0.32, t);
  }
  const t = THREE.MathUtils.clamp((thetaDeg - 256) / (326 - 256), 0, 1);
  return THREE.MathUtils.lerp(-0.32, -0.5, t);
}

/**
 * Builds a tapered cylindrical relief ribbon/stream directly in local (u, v, w) coords around theta0 = 0
 * so wrapGeometryToCylinder wraps it smoothly around the mug.
 */
function buildTaperedStreamGeometry({
  startDeg,
  endDeg,
  steps,
  radiusFn,
  wCenterFn,
  pathYFn = bloodPathY,
  spiralPhase = 0,
  spiralAmp = 0,
  spiralFreq = 0,
  radialSegs = 12,
}) {
  const positions = [];
  const indices = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const deg = THREE.MathUtils.lerp(startDeg, endDeg, t);
    const u = THREE.MathUtils.degToRad(deg) * MUG_R_OUT;
    const baseV = pathYFn(deg);
    const r = radiusFn(t, deg);
    const wCenter = wCenterFn(t, deg);

    const spiralAngle = spiralPhase + t * Math.PI * 2 * spiralFreq;
    const dv = spiralAmp * Math.sin(spiralAngle);
    const dw = spiralAmp * Math.cos(spiralAngle) * 0.55;

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const pv = baseV + dv + r * Math.sin(phi);
      const pw = Math.max(0.0, wCenter + dw + r * 0.92 * Math.cos(phi));
      positions.push(u, pv, pw);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * 2. THIN, HIGH-PRESSURE PIERCING BLOOD BEAM & SWEPT-BACK SPEAR TIP (exitDeg -> 326 deg)
 */
function buildBloodStreamLayer(materials, reliefScale, pose) {
  const group = new THREE.Group();
  group.name = 'choso-blood';
  const wrapOpts = { theta0: 0, y0: 0, reliefScale, subdivide: false };
  const startDeg = pose.exitDeg;
  const pathY = (deg) => bloodPathY(deg, pose.exitDeg, pose.exitY);

  // Smoothly lower beam protrusion from elevated fingertips (pose.exitW) down onto mug wall (0.30)
  const beamCenterW = (deg) => {
    const settleT = THREE.MathUtils.clamp((deg - startDeg) / 22, 0, 1);
    const smooth = 1 - Math.pow(1 - settleT, 2);
    return THREE.MathUtils.lerp(Math.min(0.84, pose.exitW * 0.86), 0.3, smooth);
  };

  // Smooth start sphere inside the blood nozzle so the jet begins seamlessly with zero open tube cap
  const jetStartSphere = new THREE.SphereGeometry(0.14, 14, 12);
  jetStartSphere.translate(THREE.MathUtils.degToRad(startDeg - 0.8) * MUG_R_OUT, pathY(startDeg - 0.8), beamCenterW(startDeg));
  addWrappedMesh(group, jetStartSphere, materials.blood, wrapOpts);

  // Main taut, razor-thin pressurized blood beam
  const mainJet = buildTaperedStreamGeometry({
    startDeg: startDeg - 0.8,
    endDeg: 317.5,
    steps: 155,
    pathYFn: pathY,
    radiusFn: (t, deg) => {
      const muzzleFlare = Math.exp(-Math.pow(t * 14, 2)) * 0.04;
      const guitarSurge = Math.exp(-Math.pow((deg - 152) / 7, 2)) * 0.032;
      const cardSurge = Math.exp(-Math.pow((deg - 256) / 6, 2)) * 0.028;
      const pulse = 0.125 + 0.016 * Math.sin(t * Math.PI * 22);
      const neckFlare = t > 0.94 ? ((t - 0.94) / 0.06) * 0.035 : 0;
      return Math.max(0.025, pulse + muzzleFlare + guitarSurge + cardSurge + neckFlare);
    },
    wCenterFn: (_, deg) => beamCenterW(deg),
  });
  addWrappedMesh(group, mainJet, materials.blood, wrapOpts);

  // Tightly wound helical high-velocity blood veins clinging close to the core beam
  for (const phase of [0, Math.PI]) {
    const vein = buildTaperedStreamGeometry({
      startDeg: startDeg + 4,
      endDeg: 315.5,
      steps: 140,
      pathYFn: pathY,
      radiusFn: (t) => 0.034 * (1 - t * 0.25),
      wCenterFn: (_, deg) => beamCenterW(deg) + 0.02,
      spiralPhase: phase,
      spiralAmp: 0.095,
      spiralFreq: 11,
      radialSegs: 8,
    });
    addWrappedMesh(group, vein, materials.bloodHighlight, wrapOpts);
  }

  // Piercing Blood Spearhead Tip (316 deg -> 326 deg): flares into sharp cone & pitch-crimson lance tip
  const spearBase = buildTaperedStreamGeometry({
    startDeg: 315.5,
    endDeg: 322.2,
    steps: 24,
    pathYFn: pathY,
    radiusFn: (t) => {
      if (t < 0.2) return THREE.MathUtils.lerp(0.145, 0.21, t / 0.2);
      return THREE.MathUtils.lerp(0.21, 0.095, (t - 0.2) / 0.8);
    },
    wCenterFn: (t) => THREE.MathUtils.lerp(0.32, 0.38, Math.sin(t * Math.PI * 0.6)),
    radialSegs: 16,
  });
  addWrappedMesh(group, spearBase, materials.blood, wrapOpts);

  const spearTip = buildTaperedStreamGeometry({
    startDeg: 320.8,
    endDeg: 326.2,
    steps: 18,
    pathYFn: pathY,
    radiusFn: (t) => Math.max(0.008, 0.125 * (1 - Math.pow(t, 0.92))),
    wCenterFn: (t) => THREE.MathUtils.lerp(0.37, 0.3, t),
    radialSegs: 14,
  });
  addWrappedMesh(group, spearTip, materials.bloodTipDark, wrapOpts);

  // Supersonic swept-back crown of crimson fins & splash tendrils flaring off the spear collar
  const collarU = THREE.MathUtils.degToRad(319.6) * MUG_R_OUT;
  const collarV = pathY(319.6);
  const finConfigs = [
    { dv: 0.72, backU: 1.05, archW: 0.54, endW: 0.2, r: 0.09 },
    { dv: -0.7, backU: 1.02, archW: 0.54, endW: 0.2, r: 0.088 },
    { dv: 0.54, backU: 0.88, archW: 0.66, endW: 0.34, r: 0.075 },
    { dv: -0.52, backU: 0.86, archW: 0.64, endW: 0.32, r: 0.075 },
    { dv: 0.88, backU: 1.24, archW: 0.42, endW: 0.14, r: 0.068 },
    { dv: -0.84, backU: 1.22, archW: 0.4, endW: 0.14, r: 0.068 },
    { dv: 0.34, backU: 0.74, archW: 0.72, endW: 0.48, r: 0.065 },
    { dv: -0.32, backU: 0.74, archW: 0.72, endW: 0.48, r: 0.065 },
    { dv: 0.62, backU: 1.18, archW: 0.3, endW: 0.12, r: 0.056 },
    { dv: -0.58, backU: 1.16, archW: 0.3, endW: 0.12, r: 0.056 },
    { dv: 0.22, backU: 0.96, archW: 0.58, endW: 0.28, r: 0.054 },
    { dv: -0.2, backU: 0.94, archW: 0.56, endW: 0.26, r: 0.054 },
  ];

  for (let i = 0; i < finConfigs.length; i++) {
    const f = finConfigs[i];
    const finGeo = buildTaperedLocalTube(
      [
        [collarU + 0.08, collarV + f.dv * 0.1, 0.34],
        [collarU - f.backU * 0.42, collarV + f.dv * 0.62, f.archW],
        [collarU - f.backU, collarV + f.dv, f.endW],
      ],
      (t) => f.r * (1 - Math.pow(t, 1.15) * 0.88),
      14,
      8
    );
    const mat = i % 3 === 0 ? materials.bloodTipDark : i % 2 === 0 ? materials.bloodHighlight : materials.blood;
    addWrappedMesh(group, finGeo, mat, { theta0: 0, y0: 0, reliefScale, maxEdge: 0.22 });
  }

  // Trailing supersonic blood droplets stripped off the rear edge of the crown
  const crownDrops = [
    [-1.42, 0.78, 0.16, 0.055],
    [-1.56, -0.68, 0.15, 0.052],
    [-1.28, 0.46, 0.24, 0.048],
    [-1.34, -0.44, 0.22, 0.045],
    [-1.68, 0.22, 0.14, 0.042],
  ];
  for (const [du, dv, w, rad] of crownDrops) {
    const drop = new THREE.SphereGeometry(rad, 10, 8);
    drop.scale(1.9, 0.75, 0.7);
    drop.translate(collarU + du, collarV + dv, w);
    addWrappedMesh(group, drop, materials.bloodHighlight, wrapOpts);
  }

  // Directional tensioned impact bursts at guitar shatter (152 deg) & Yu-Gi-Oh! slice (256 deg)
  const addImpactBurst = (centerDeg, scale = 1.0) => {
    const u0 = THREE.MathUtils.degToRad(centerDeg) * MUG_R_OUT;
    const v0 = bloodPathY(centerDeg);
    const spikeDefs = [
      [0.42, 0.76],
      [-0.25, 0.88],
      [0.85, 0.62],
      [-0.58, 0.68],
      [0.52, -0.78],
      [-0.32, -0.86],
      [0.88, -0.6],
      [-0.64, -0.64],
    ];
    for (let i = 0; i < spikeDefs.length; i++) {
      const [du, dv] = spikeDefs[i];
      const spike = buildTaperedLocalTube(
        [
          [u0, v0, 0.28],
          [u0 + du * 0.55 * scale, v0 + dv * 0.55 * scale, 0.42 * scale],
          [u0 + du * scale, v0 + dv * scale, 0.16],
        ],
        (t) => 0.068 * scale * (1 - t * 0.84),
        10,
        8
      );
      addWrappedMesh(group, spike, materials.bloodHighlight, { theta0: 0, y0: 0, reliefScale, maxEdge: 0.24 });
    }
  };

  addImpactBurst(152, 0.92);
  addImpactBurst(256, 0.82);

  // Restraint glossy ceramic blood droplets clinging along the trajectory
  const droplets = [
    [82, 0.46, 0.075],
    [104, -0.44, 0.082],
    [126, 0.5, 0.072],
    [182, 0.48, 0.085],
    [208, -0.46, 0.074],
    [234, 0.42, 0.078],
    [282, -0.5, 0.076],
    [300, 0.44, 0.068],
  ];
  for (const [deg, dv, rad] of droplets) {
    const u = THREE.MathUtils.degToRad(deg) * MUG_R_OUT;
    const v = bloodPathY(deg) + dv;
    const drop = new THREE.SphereGeometry(rad, 12, 10);
    drop.scale(1.8, 0.72, 0.68);
    drop.translate(u, v, 0.12);
    addWrappedMesh(group, drop, materials.blood, wrapOpts);
  }

  return group;
}

/**
 * 3. SHATTERED MATTE-BLACK MARTIN & CO. ACOUSTIC GUITAR (theta0 = 152 deg, y0 = -0.04)
 * Faithfully matches photo reference: matte/satin black body, silver-white rosette ring,
 * no cream pickguard, flat rectangular Martin headstock with subtle gold logo band & 6 chrome pegs,
 * black bridge with white saddle & 6 white bridge pins, 6 cut strings (3 bronze + 3 steel).
 */
function buildShatteredGuitarLayer(materials, reliefScale) {
  const group = new THREE.Group();
  group.name = 'choso-guitar';
  const theta0 = THREE.MathUtils.degToRad(152);
  const y0 = -0.04;
  const wrapOpts = { theta0, y0, reliefScale, maxEdge: 0.22 };

  const guitarTilt = -0.32;

  // --- UPPER SHATTERED HALF ---
  const upperShift = { rotZ: guitarTilt + 0.12, tx: -0.22, ty: 0.44, tz: 0.03 };

  const upperBody = new THREE.Shape();
  upperBody.moveTo(-0.88, -0.18);
  upperBody.lineTo(-0.42, 0.05);
  upperBody.lineTo(-0.1, -0.14);
  upperBody.lineTo(0.28, 0.1);
  upperBody.lineTo(0.74, -0.12);
  upperBody.lineTo(0.84, 0.2);
  upperBody.bezierCurveTo(1.02, 0.55, 0.92, 1.05, 0.36, 1.24);
  upperBody.lineTo(0.2, 1.28);
  upperBody.lineTo(-0.2, 1.28);
  upperBody.lineTo(-0.36, 1.24);
  upperBody.bezierCurveTo(-0.94, 1.05, -1.04, 0.52, -0.88, -0.18);

  const upperBodyGeo = new THREE.ExtrudeGeometry(upperBody, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 16,
  });
  transformLocalRelief(upperBodyGeo, upperShift);
  addWrappedMesh(group, upperBodyGeo, [materials.guitarBody, materials.guitarEdge], wrapOpts);

  // Dark soundhole cavity (upper half)
  const upperHole = new THREE.Shape();
  upperHole.absarc(0, 0.34, 0.33, 0.0, Math.PI, false);
  upperHole.lineTo(-0.15, 0.22);
  upperHole.lineTo(0.18, 0.26);
  upperHole.closePath();
  const upperHoleGeo = new THREE.ExtrudeGeometry(upperHole, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  upperHoleGeo.translate(0, 0, 0.38);
  transformLocalRelief(upperHoleGeo, upperShift);
  addWrappedMesh(group, upperHoleGeo, materials.guitarEdge, wrapOpts);

  // Crisp silver-white circular rosette ring around soundhole (upper broken arc)
  const upperRosettePts = [];
  for (let i = 0; i <= 14; i++) {
    const ang = THREE.MathUtils.lerp(0.06, Math.PI - 0.06, i / 14);
    upperRosettePts.push([Math.cos(ang) * 0.4, 0.34 + Math.sin(ang) * 0.4, 0.435]);
  }
  const upperRosetteGeo = buildLocalTube(upperRosettePts, 0.028, 22, 8);
  transformLocalRelief(upperRosetteGeo, upperShift);
  addWrappedMesh(group, upperRosetteGeo, materials.guitarRosette, wrapOpts);

  // Slender black fretboard & neck
  const neckShape = new THREE.Shape();
  neckShape.moveTo(-0.22, 1.24);
  neckShape.lineTo(0.22, 1.24);
  neckShape.lineTo(0.17, 2.75);
  neckShape.lineTo(-0.17, 2.75);
  neckShape.closePath();
  const neckGeo = new THREE.ExtrudeGeometry(neckShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  neckGeo.translate(0, 0, 0.08);
  transformLocalRelief(neckGeo, upperShift);
  addWrappedMesh(group, neckGeo, [materials.guitarFretboard, materials.guitarEdge], wrapOpts);

  // Flat rectangular Martin & Co. headstock
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.17, 2.74);
  headShape.lineTo(0.17, 2.74);
  headShape.lineTo(0.29, 2.86);
  headShape.lineTo(0.29, 3.54);
  headShape.lineTo(-0.29, 3.54);
  headShape.lineTo(-0.29, 2.86);
  headShape.closePath();
  const headGeo = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  headGeo.translate(0, 0, 0.09);
  transformLocalRelief(headGeo, upperShift);
  addWrappedMesh(group, headGeo, [materials.guitarBody, materials.guitarEdge], wrapOpts);

  // Subtle gold Martin & Co. logo crest stripe near top of headstock
  const logoGeo = new THREE.BoxGeometry(0.38, 0.07, 0.03);
  logoGeo.translate(0, 3.4, 0.365);
  transformLocalRelief(logoGeo, upperShift);
  addWrappedMesh(group, logoGeo, materials.guitarGold, { ...wrapOpts, subdivide: false });

  // Metallic nut at top of fretboard
  const nutGeo = new THREE.BoxGeometry(0.35, 0.045, 0.06);
  nutGeo.translate(0, 2.74, 0.42);
  transformLocalRelief(nutGeo, upperShift);
  addWrappedMesh(group, nutGeo, materials.guitarWhite, { ...wrapOpts, subdivide: false });

  // Metallic fret bars along neck
  for (let f = 0; f < 7; f++) {
    const fy = 1.38 + f * 0.195;
    const fw = THREE.MathUtils.lerp(0.195, 0.15, f / 6);
    const fretGeo = new THREE.BoxGeometry(fw * 2, 0.034, 0.045);
    fretGeo.translate(0, fy, 0.42);
    transformLocalRelief(fretGeo, upperShift);
    addWrappedMesh(group, fretGeo, materials.metal, { ...wrapOpts, subdivide: false });
  }

  // 6 chrome tuning pegs (3 per side) with flat rectangular buttons
  for (let p = 0; p < 3; p++) {
    const py = 2.95 + p * 0.18;
    for (const side of [-1, 1]) {
      const postGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.15, 10);
      postGeo.rotateZ(Math.PI / 2);
      postGeo.translate(side * 0.33, py, 0.23);
      transformLocalRelief(postGeo, upperShift);
      addWrappedMesh(group, postGeo, materials.metal, { ...wrapOpts, subdivide: false });

      const btnGeo = new THREE.BoxGeometry(0.08, 0.11, 0.06);
      btnGeo.translate(side * 0.42, py, 0.23);
      transformLocalRelief(btnGeo, upperShift);
      addWrappedMesh(group, btnGeo, materials.metal, { ...wrapOpts, subdivide: false });
    }
  }

  // 6 snapped upper strings (3 warm bronze bass + 3 steel treble) curling off impact edge
  for (let s = 0; s < 6; s++) {
    const sx = -0.145 + s * 0.058;
    const curlX = sx + (s % 2 === 0 ? -0.16 : 0.18);
    const stringPts = [
      [sx, 2.74, 0.45],
      [sx, 1.35, 0.45],
      [sx, 0.22, 0.48],
      [curlX, -0.14, 0.62],
    ];
    const sGeo = buildLocalTube(stringPts, s < 3 ? 0.017 : 0.013, 14, 6);
    transformLocalRelief(sGeo, upperShift);
    addWrappedMesh(group, sGeo, s < 3 ? materials.guitarBronze : materials.metal, wrapOpts);
  }

  // --- LOWER SHATTERED HALF ---
  const lowerShift = { rotZ: guitarTilt - 0.14, tx: 0.24, ty: -0.44, tz: 0.0 };

  const lowerBody = new THREE.Shape();
  lowerBody.moveTo(-0.88, 0.14);
  lowerBody.lineTo(-0.46, -0.08);
  lowerBody.lineTo(-0.08, 0.14);
  lowerBody.lineTo(0.32, -0.06);
  lowerBody.lineTo(0.76, 0.16);
  lowerBody.bezierCurveTo(1.28, -0.32, 1.38, -1.32, 0.85, -1.85);
  lowerBody.quadraticCurveTo(0.0, -2.18, -0.85, -1.85);
  lowerBody.bezierCurveTo(-1.38, -1.32, -1.28, -0.32, -0.88, 0.14);

  const lowerBodyGeo = new THREE.ExtrudeGeometry(lowerBody, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 16,
  });
  transformLocalRelief(lowerBodyGeo, lowerShift);
  addWrappedMesh(group, lowerBodyGeo, [materials.guitarBody, materials.guitarEdge], wrapOpts);

  // Small lower fragment of silver-white rosette peeking above lower body break
  const lowerRosettePts = [];
  for (let i = 0; i <= 8; i++) {
    const ang = THREE.MathUtils.lerp(-Math.PI * 0.78, -Math.PI * 0.22, i / 8);
    lowerRosettePts.push([Math.cos(ang) * 0.4, 0.28 + Math.sin(ang) * 0.36, 0.435]);
  }
  const lowerRosetteGeo = buildLocalTube(lowerRosettePts, 0.026, 14, 8);
  transformLocalRelief(lowerRosetteGeo, lowerShift);
  addWrappedMesh(group, lowerRosetteGeo, materials.guitarRosette, wrapOpts);

  // Black Martin-style belly bridge + white saddle + 6 white bridge pins
  const bridgeGeo = new THREE.BoxGeometry(0.96, 0.24, 0.11);
  bridgeGeo.translate(0, -1.04, 0.45);
  transformLocalRelief(bridgeGeo, lowerShift);
  addWrappedMesh(group, bridgeGeo, materials.guitarEdge, { ...wrapOpts, subdivide: false });

  const saddleGeo = new THREE.BoxGeometry(0.68, 0.055, 0.06);
  saddleGeo.translate(0, -0.97, 0.51);
  transformLocalRelief(saddleGeo, lowerShift);
  addWrappedMesh(group, saddleGeo, materials.guitarWhite, { ...wrapOpts, subdivide: false });

  for (let p = 0; p < 6; p++) {
    const px = -0.225 + p * 0.09;
    const pinGeo = new THREE.SphereGeometry(0.028, 10, 8);
    pinGeo.translate(px, -1.09, 0.525);
    transformLocalRelief(pinGeo, lowerShift);
    addWrappedMesh(group, pinGeo, materials.guitarWhite, { ...wrapOpts, subdivide: false });
  }

  // 6 lower snapped string stubs (3 bronze + 3 steel) curling off the saddle
  for (let s = 0; s < 6; s++) {
    const sx = -0.15 + s * 0.06;
    const curlX = sx + (s % 2 === 0 ? 0.16 : -0.16);
    const stub = buildLocalTube(
      [
        [sx, -0.97, 0.52],
        [sx * 0.95, -0.45, 0.52],
        [curlX, 0.02, 0.64],
      ],
      s < 3 ? 0.017 : 0.013,
      10,
      6
    );
    transformLocalRelief(stub, lowerShift);
    addWrappedMesh(group, stub, s < 3 ? materials.guitarBronze : materials.metal, wrapOpts);
  }

  // --- FLYING BLACK CERAMIC SPLINTERS BLASTING FORWARD (+u) ---
  const splinters = [
    [1.15, 0.42, 0.48, 0.55, 0.12, 0.35],
    [1.48, -0.12, 0.56, -0.4, 0.1, 0.44],
    [1.24, -0.56, 0.42, -0.82, 0.11, 0.36],
    [-1.18, 0.35, 0.38, 0.72, 0.09, 0.32],
    [-1.32, -0.32, 0.45, -0.55, 0.1, 0.38],
    [0.88, 0.78, 0.52, 0.95, 0.08, 0.28],
    [1.72, 0.22, 0.34, 0.18, 0.09, 0.32],
  ];
  for (let i = 0; i < splinters.length; i++) {
    const [sx, sy, sz, rot, wShard, hShard] = splinters[i];
    const sh = new THREE.Shape();
    sh.moveTo(-wShard, -hShard * 0.5);
    sh.lineTo(wShard * 0.4, hShard * 0.6);
    sh.lineTo(wShard, -hShard * 0.2);
    sh.closePath();
    const sGeo = new THREE.ExtrudeGeometry(sh, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    transformLocalRelief(sGeo, { rotZ: rot, tx: sx, ty: sy, tz: sz });
    const mat = i === 2 ? materials.guitarRosette : materials.guitarBody;
    addWrappedMesh(group, sGeo, [mat, materials.guitarEdge], wrapOpts);
  }

  return group;
}

/**
 * 4. SLICED OFFICIAL FACE-DOWN YU-GI-OH! CARD IN 3D CERAMIC RELIEF (theta0 = 256 deg, y0 = -0.32)
 */
function buildSlicedCardLayer(materials, reliefScale) {
  const group = new THREE.Group();
  group.name = 'choso-card';
  const theta0 = THREE.MathUtils.degToRad(256);
  const y0 = -0.32;
  const wrapOpts = { theta0, y0, reliefScale, maxEdge: 0.2 };

  const W = 3.05;
  const H = 4.44;
  const halfW = W / 2;
  const halfH = H / 2;
  const cutSlope = -0.18;
  const cutLeftY = -halfW * cutSlope;
  const cutRightY = halfW * cutSlope;

  const topShape = new THREE.Shape();
  topShape.moveTo(-halfW, cutLeftY);
  topShape.lineTo(halfW, cutRightY);
  topShape.lineTo(halfW, halfH);
  topShape.lineTo(-halfW, halfH);
  topShape.closePath();

  const bottomShape = new THREE.Shape();
  bottomShape.moveTo(-halfW, -halfH);
  bottomShape.lineTo(halfW, -halfH);
  bottomShape.lineTo(halfW, cutRightY);
  bottomShape.lineTo(-halfW, cutLeftY);
  bottomShape.closePath();

  const cardExtrudeOpts = {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 4,
  };

  const topGeo = new THREE.ExtrudeGeometry(topShape, cardExtrudeOpts);
  normalizeExtrudeFrontUVs(topGeo, -halfW, halfW, -halfH, halfH);
  transformLocalRelief(topGeo, { rotZ: -0.14 + 0.07, tx: -0.12, ty: 0.34, tz: 0.04 });
  addWrappedMesh(group, topGeo, [materials.yugiohFront, materials.cardEdge], wrapOpts);

  const bottomGeo = new THREE.ExtrudeGeometry(bottomShape, cardExtrudeOpts);
  normalizeExtrudeFrontUVs(bottomGeo, -halfW, halfW, -halfH, halfH);
  transformLocalRelief(bottomGeo, { rotZ: -0.14 - 0.06, tx: 0.14, ty: -0.34, tz: 0.0 });
  addWrappedMesh(group, bottomGeo, [materials.yugiohFront, materials.cardEdge], wrapOpts);

  // Thin glossy crimson blood glaze along the two severed card edges
  const topCutRim = buildLocalTube(
    [
      [-halfW, cutLeftY, 0.29],
      [0, 0, 0.3],
      [halfW, cutRightY, 0.29],
    ],
    0.036,
    12,
    8
  );
  transformLocalRelief(topCutRim, { rotZ: -0.14 + 0.07, tx: -0.12, ty: 0.34, tz: 0.04 });
  addWrappedMesh(group, topCutRim, materials.bloodHighlight, wrapOpts);

  const bottomCutRim = buildLocalTube(
    [
      [-halfW, cutLeftY, 0.29],
      [0, 0, 0.3],
      [halfW, cutRightY, 0.29],
    ],
    0.036,
    12,
    8
  );
  transformLocalRelief(bottomCutRim, { rotZ: -0.14 - 0.06, tx: 0.14, ty: -0.34, tz: 0.0 });
  addWrappedMesh(group, bottomCutRim, materials.bloodHighlight, wrapOpts);

  return group;
}

/**
 * Creates the full sculpted Choso Piercing Blood mug relief design refined from the 4 reference images.
 */
export function createChosoDesign({ finish = 'glossy', reliefScale = 1.0 } = {}) {
  const group = new THREE.Group();
  group.name = 'design-choso';

  const textureLoader = new THREE.TextureLoader();
  const yugiohMap = textureLoader.load(yugiohCardUrl);
  yugiohMap.colorSpace = THREE.SRGBColorSpace;
  yugiohMap.anisotropy = 8;

  const yugiohBump = createYugiohCardBackBumpMap();

  const materials = {
    cuff: createCeramicMaterial({ color: '#D4DBE3', finish, roughnessDelta: 0.1 }),
    cuffShadow: createCeramicMaterial({ color: '#B4BECB', finish, roughnessDelta: 0.12 }),
    cuffTrim: createCeramicMaterial({ color: '#9BA6B5', finish, roughnessDelta: 0.1 }),
    skin: createCeramicMaterial({ color: '#ECC8AD', finish }),
    skinShadow: createCeramicMaterial({ color: '#D6AA8B', finish }),
    skinCrease: createCeramicMaterial({ color: '#B68466', finish, roughnessDelta: 0.08 }),
    blood: createCeramicMaterial({
      color: '#7D0412',
      finish,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      emissive: '#260106',
      emissiveIntensity: 0.38,
    }),
    bloodHighlight: createCeramicMaterial({
      color: '#C81226',
      finish,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      emissive: '#38020A',
      emissiveIntensity: 0.42,
    }),
    bloodTipDark: createCeramicMaterial({
      color: '#2A0208',
      finish,
      roughness: 0.07,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      emissive: '#140104',
      emissiveIntensity: 0.25,
    }),
    guitarBody: createCeramicMaterial({ color: '#1B1C20', finish, roughnessDelta: 0.22 }),
    guitarEdge: createCeramicMaterial({ color: '#121317', finish, roughnessDelta: 0.16 }),
    guitarFretboard: createCeramicMaterial({ color: '#22242A', finish, roughnessDelta: 0.12 }),
    guitarRosette: createCeramicMaterial({ color: '#DCE2EA', finish, roughnessDelta: 0.02 }),
    guitarWhite: createCeramicMaterial({ color: '#ECEFF3', finish }),
    guitarGold: createCeramicMaterial({
      color: '#C9A46B',
      finish,
      metalness: 0.65,
      roughness: 0.28,
      clearcoat: 0.35,
    }),
    guitarBronze: createCeramicMaterial({
      color: '#C69758',
      finish,
      metalness: 0.72,
      roughness: 0.28,
      clearcoat: 0.3,
    }),
    metal: createCeramicMaterial({
      color: '#D8DDE6',
      finish,
      metalness: 0.76,
      roughness: 0.22,
      clearcoat: 0.4,
    }),
    yugiohFront: createCeramicMaterial({
      color: '#FFFFFF',
      map: yugiohMap,
      bumpMap: yugiohBump,
      bumpScale: 0.035,
      finish,
    }),
    cardEdge: createCeramicMaterial({ color: '#B87932', finish, roughnessDelta: 0.12 }),
  };

  const handsPose = createHandsPoseConfig();
  const hands = buildChosoHandsLayer(materials, reliefScale, handsPose);
  const blood = buildBloodStreamLayer(materials, reliefScale, handsPose);
  const guitar = buildShatteredGuitarLayer(materials, reliefScale);
  const card = buildSlicedCardLayer(materials, reliefScale);

  group.add(hands, blood, guitar, card);

  return {
    group,
    layers: {
      hands: { label: 'Manos de Choso', object: hands },
      blood: { label: 'Chorro de sangre', object: blood },
      guitar: { label: 'Guitarra rota', object: guitar },
      card: { label: 'Carta Yu-Gi-Oh!', object: card },
    },
    setReliefScale(nextScale) {
      updateReliefScale(group, nextScale);
    },
    setFinish(nextFinish) {
      for (const mat of Object.values(materials)) {
        applyFinishToMaterial(mat, nextFinish);
      }
    },
    setLayerVisible(key, visible) {
      const target = { hands, blood, guitar, card }[key];
      if (target) target.visible = Boolean(visible);
    },
    dispose() {
      disposeObjectTree(group);
    },
  };
}
