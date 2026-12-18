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
import { createYugiohCardBackTextures } from './yugiohTexture.js';

/**
 * Helper to create a curved cylindrical TubeGeometry directly inside local relief coords (u, v, w),
 * so wrapping handles the cylinder curvature and relief scaling cleanly.
 */
function buildLocalTube(points, radius, tubularSegments = 20, radialSegments = 12, { capStart = true, capEnd = true } = {}) {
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

function addWrappedMesh(parent, geometry, material, wrapOptions, { castShadow = true, receiveShadow = true } = {}) {
  const wrapped = wrapGeometryToCylinder(geometry, wrapOptions);
  geometry.dispose();
  const mesh = new THREE.Mesh(wrapped, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * 1. CHOSO'S HANDS IN CONVERGENCE / PIERCING BLOOD POSE (theta0 = 38 deg, right beside the handle)
 */
function buildChosoHandsLayer(materials, reliefScale) {
  const group = new THREE.Group();
  group.name = 'choso-hands';
  const theta0 = THREE.MathUtils.degToRad(39);
  const y0 = 0.24;
  const wrapOpts = { theta0, y0, reliefScale, maxEdge: 0.2 };

  // Rounded tubular sorcerer kimono sleeves emerging organically beside the handle
  const lowerSleeve = buildLocalTube(
    [
      [-2.18, -0.34, 0.26],
      [-1.65, -0.32, 0.3],
      [-1.12, -0.28, 0.28],
    ],
    0.5,
    18,
    16
  );
  lowerSleeve.scale(1.0, 1.0, 0.85);
  addWrappedMesh(group, lowerSleeve, materials.cuff, wrapOpts);

  const upperSleeve = buildLocalTube(
    [
      [-2.12, 0.42, 0.42],
      [-1.58, 0.44, 0.48],
      [-1.08, 0.4, 0.44],
    ],
    0.52,
    18,
    16
  );
  upperSleeve.scale(1.0, 1.0, 0.88);
  addWrappedMesh(group, upperSleeve, materials.cuff, wrapOpts);

  // Sculpted sleeve cuff hems with subtle fabric fold ridge
  for (const [vOff, wOff] of [
    [-0.28, 0.36],
    [0.4, 0.56],
  ]) {
    const hem = buildLocalTube(
      [
        [-1.16, vOff - 0.48, wOff - 0.1],
        [-1.08, vOff, wOff + 0.08],
        [-1.14, vOff + 0.48, wOff - 0.1],
      ],
      0.115,
      16,
      12
    );
    addWrappedMesh(group, hem, materials.cuffTrim, wrapOpts);
  }

  // Tapered sculptural wrists bridging cuffs into palms
  const lowerWrist = buildLocalTube(
    [
      [-1.22, -0.3, 0.28],
      [-0.75, -0.32, 0.32],
    ],
    0.34,
    12,
    14
  );
  lowerWrist.scale(1.0, 1.0, 0.72);
  addWrappedMesh(group, lowerWrist, materials.skinShadow, wrapOpts);

  const upperWrist = buildLocalTube(
    [
      [-1.14, 0.38, 0.42],
      [-0.68, 0.38, 0.48],
    ],
    0.36,
    12,
    14
  );
  upperWrist.scale(1.0, 1.0, 0.76);
  addWrappedMesh(group, upperWrist, materials.skin, wrapOpts);

  // Softly domed ceramic palms (lower right hand cradling beneath, upper left pressed over top)
  const lowerPalm = new THREE.SphereGeometry(0.68, 22, 16);
  lowerPalm.scale(1.22, 0.78, 0.46);
  lowerPalm.rotateZ(0.08);
  lowerPalm.translate(-0.18, -0.36, 0.26);
  addWrappedMesh(group, lowerPalm, materials.skinShadow, { ...wrapOpts, subdivide: false });

  const upperPalm = new THREE.SphereGeometry(0.7, 22, 16);
  upperPalm.scale(1.22, 0.8, 0.52);
  upperPalm.rotateZ(-0.08);
  upperPalm.translate(-0.12, 0.4, 0.46);
  addWrappedMesh(group, upperPalm, materials.skin, { ...wrapOpts, subdivide: false });

  // Lower cupped fingers curving forward & slightly up around the Convergence orb
  const lowerFingerDefs = [
    [
      [0.24, -0.66, 0.28],
      [0.64, -0.64, 0.4],
      [1.06, -0.46, 0.5],
      [1.26, -0.22, 0.54],
    ],
    [
      [0.3, -0.44, 0.32],
      [0.74, -0.4, 0.45],
      [1.16, -0.24, 0.54],
      [1.35, -0.05, 0.58],
    ],
    [
      [0.28, -0.22, 0.33],
      [0.74, -0.18, 0.46],
      [1.14, -0.08, 0.54],
      [1.32, 0.08, 0.58],
    ],
    [
      [0.2, -0.04, 0.3],
      [0.62, -0.04, 0.42],
      [0.98, 0.04, 0.5],
      [1.14, 0.14, 0.52],
    ],
  ];
  for (const pts of lowerFingerDefs) {
    const fGeo = buildLocalTube(pts, 0.12, 16, 12);
    addWrappedMesh(group, fGeo, materials.skinShadow, wrapOpts);
  }

  // Lower braced thumb
  const lowerThumb = buildLocalTube(
    [
      [-0.5, -0.62, 0.34],
      [0.02, -0.78, 0.48],
      [0.52, -0.66, 0.58],
      [0.82, -0.44, 0.62],
    ],
    0.14,
    14,
    12
  );
  addWrappedMesh(group, lowerThumb, materials.skinShadow, wrapOpts);

  // Upper articulated fingers arching firmly over the blood orb
  const upperFingerDefs = [
    [
      [0.26, 0.72, 0.56],
      [0.7, 0.7, 0.68],
      [1.1, 0.52, 0.72],
      [1.28, 0.28, 0.66],
    ],
    [
      [0.34, 0.5, 0.62],
      [0.8, 0.46, 0.74],
      [1.22, 0.28, 0.76],
      [1.38, 0.08, 0.68],
    ],
    [
      [0.34, 0.28, 0.62],
      [0.8, 0.24, 0.74],
      [1.18, 0.12, 0.74],
      [1.34, -0.04, 0.66],
    ],
    [
      [0.28, 0.08, 0.58],
      [0.68, 0.04, 0.68],
      [1.04, -0.04, 0.68],
      [1.18, -0.14, 0.62],
    ],
  ];
  for (const pts of upperFingerDefs) {
    const fGeo = buildLocalTube(pts, 0.12, 16, 12);
    addWrappedMesh(group, fGeo, materials.skin, wrapOpts);
  }

  // Knuckle accent ridge across upper palm for crisp sculpted silhouette
  const knuckles = buildLocalTube(
    [
      [0.28, 0.74, 0.64],
      [0.38, 0.42, 0.7],
      [0.34, 0.1, 0.66],
    ],
    0.095,
    12,
    10
  );
  addWrappedMesh(group, knuckles, materials.skin, wrapOpts);

  // Upper braced thumb sealing the top-front side
  const upperThumb = buildLocalTube(
    [
      [-0.42, 0.72, 0.58],
      [0.08, 0.86, 0.72],
      [0.54, 0.72, 0.76],
      [0.84, 0.46, 0.72],
    ],
    0.145,
    14,
    12
  );
  addWrappedMesh(group, upperThumb, materials.skin, wrapOpts);

  // Sculpted compressed Convergence Blood Orb nestled between the cupped fingertips
  const orbGeo = new THREE.SphereGeometry(0.45, 24, 18);
  orbGeo.scale(1.06, 1.0, 0.88);
  orbGeo.translate(1.12, 0.04, 0.58);
  addWrappedMesh(group, orbGeo, materials.blood, { ...wrapOpts, subdivide: false });

  // Pressurized crimson muzzle ring wrapping around the orb exit
  const ring1 = buildLocalTube(
    [
      [0.98, 0.44, 0.58],
      [1.26, 0.3, 0.8],
      [1.36, -0.14, 0.58],
      [1.06, -0.36, 0.38],
      [0.92, 0.1, 0.42],
      [0.98, 0.44, 0.58],
    ],
    0.072,
    24,
    10,
    { capStart: false, capEnd: false }
  );
  addWrappedMesh(group, ring1, materials.bloodHighlight, wrapOpts);

  return group;
}

/**
 * Shared height trajectory y(theta) for the wrapping Piercing Blood stream
 * so the blood jet, guitar break, and Yu-Gi-Oh! card slice stay perfectly aligned.
 */
function bloodPathY(thetaDeg) {
  const rad = THREE.MathUtils.degToRad(thetaDeg);
  if (thetaDeg <= 152) {
    const t = THREE.MathUtils.clamp((thetaDeg - 54) / (152 - 54), 0, 1);
    return THREE.MathUtils.lerp(0.28, 0.1, 0.5 - 0.5 * Math.cos(Math.PI * t)) + Math.sin(rad * 3) * 0.05;
  }
  if (thetaDeg <= 256) {
    const t = (thetaDeg - 152) / (256 - 152);
    return THREE.MathUtils.lerp(0.1, -0.18, 0.5 - 0.5 * Math.cos(Math.PI * t)) + Math.sin(rad * 4) * 0.04;
  }
  const t = THREE.MathUtils.clamp((thetaDeg - 256) / (326 - 256), 0, 1);
  return THREE.MathUtils.lerp(-0.18, 0.16, 0.5 - 0.5 * Math.cos(Math.PI * t));
}

/**
 * Builds a tapered cylindrical relief ribbon/stream directly in local (u, v, w) coords around theta0 = 0
 * so wrapGeometryToCylinder wraps it smoothly across ~288 degrees around the mug.
 */
function buildTaperedStreamGeometry({ startDeg, endDeg, steps, radiusFn, wCenterFn, spiralPhase = 0, spiralAmp = 0, spiralFreq = 0 }) {
  const radialSegs = 12;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const deg = THREE.MathUtils.lerp(startDeg, endDeg, t);
    const u = THREE.MathUtils.degToRad(deg) * MUG_R_OUT;
    const baseV = bloodPathY(deg);
    const r = radiusFn(t, deg);
    const wCenter = wCenterFn(t, deg);

    const spiralAngle = spiralPhase + t * Math.PI * 2 * spiralFreq;
    const dv = spiralAmp * Math.sin(spiralAngle);
    const dw = spiralAmp * Math.cos(spiralAngle) * 0.55;

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const pv = baseV + dv + r * Math.sin(phi);
      // Squash slightly inward so base w stays flush/embedded inside mug wall while ridge protrudes cleanly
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
 * 2. WRAPPING PIERCING BLOOD STREAM IN 3D CERAMIC RELIEF (54 deg -> 342 deg)
 */
function buildBloodStreamLayer(materials, reliefScale) {
  const group = new THREE.Group();
  group.name = 'choso-blood';
  const wrapOpts = { theta0: 0, y0: 0, reliefScale, subdivide: false };

  // Main high-pressure ceramic blood jet wrapping nearly all the way around the mug
  const mainJet = buildTaperedStreamGeometry({
    startDeg: 54,
    endDeg: 326,
    steps: 140,
    radiusFn: (t, deg) => {
      const muzzleFlare = Math.exp(-Math.pow(t * 7.5, 2)) * 0.12;
      const guitarSurge = Math.exp(-Math.pow((deg - 152) / 9, 2)) * 0.08;
      const cardSurge = Math.exp(-Math.pow((deg - 256) / 8, 2)) * 0.07;
      const tipTaper = t > 0.86 ? 1 - Math.pow((t - 0.86) / 0.14, 1.45) * 0.92 : 1;
      const wave = 0.24 + 0.035 * Math.sin(t * Math.PI * 16);
      return Math.max(0.02, (wave + muzzleFlare + guitarSurge + cardSurge) * tipTaper);
    },
    wCenterFn: (t) => {
      const tipTaper = t > 0.88 ? 1 - ((t - 0.88) / 0.12) * 0.72 : 1;
      return 0.34 * tipTaper;
    },
  });
  addWrappedMesh(group, mainJet, materials.blood, wrapOpts);

  // Dual helical shockwave ribbons twisting around the main blood jet
  for (const phase of [0, Math.PI]) {
    const ribbon = buildTaperedStreamGeometry({
      startDeg: 58,
      endDeg: 314,
      steps: 120,
      radiusFn: (t) => 0.068 * (1 - t * 0.55),
      wCenterFn: () => 0.38,
      spiralPhase: phase,
      spiralAmp: 0.26,
      spiralFreq: 7.5,
    });
    addWrappedMesh(group, ribbon, materials.bloodHighlight, wrapOpts);
  }

  // Explosive splash crowns right at the guitar shatter (152 deg) & Yu-Gi-Oh! slice (256 deg)
  const addSplashBurst = (centerDeg, scale = 1.0) => {
    const u0 = THREE.MathUtils.degToRad(centerDeg) * MUG_R_OUT;
    const v0 = bloodPathY(centerDeg);
    const spikeAngles = [0.35, 0.95, 1.55, 2.25, -0.45, -1.05, -1.75, -2.45];
    for (let i = 0; i < spikeAngles.length; i++) {
      const ang = spikeAngles[i];
      const len = (0.72 + (i % 3) * 0.24) * scale;
      const du = Math.cos(ang) * len;
      const dv = Math.sin(ang) * len;
      const spike = buildLocalTube(
        [
          [u0, v0, 0.32],
          [u0 + du * 0.55, v0 + dv * 0.55, 0.48 * scale],
          [u0 + du, v0 + dv, 0.16],
        ],
        0.075 * scale,
        10,
        8
      );
      addWrappedMesh(group, spike, materials.bloodHighlight, { theta0: 0, y0: 0, reliefScale, maxEdge: 0.25 });
    }
  };

  addSplashBurst(152, 1.08);
  addSplashBurst(256, 0.95);

  // Scattered glossy ceramic blood droplets clinging to the mug wall along the path
  const droplets = [
    [76, 0.62, 0.11],
    [94, -0.58, 0.13],
    [116, 0.7, 0.1],
    [136, -0.78, 0.12],
    [176, 0.66, 0.14],
    [198, -0.62, 0.11],
    [224, 0.54, 0.13],
    [276, -0.72, 0.12],
    [298, 0.64, 0.1],
    [322, -0.48, 0.09],
  ];
  for (const [deg, dv, rad] of droplets) {
    const u = THREE.MathUtils.degToRad(deg) * MUG_R_OUT;
    const v = bloodPathY(deg) + dv;
    const drop = new THREE.SphereGeometry(rad, 12, 10);
    drop.scale(1.5, 0.85, 0.75);
    drop.translate(u, v, 0.12);
    addWrappedMesh(group, drop, materials.blood, wrapOpts);
  }

  return group;
}

/**
 * 3. SHATTERED 3D CERAMIC RELIEF GUITAR (theta0 = 152 deg, y0 = +0.10)
 */
function buildShatteredGuitarLayer(materials, reliefScale) {
  const group = new THREE.Group();
  group.name = 'choso-guitar';
  const theta0 = THREE.MathUtils.degToRad(152);
  const y0 = 0.1;
  const wrapOpts = { theta0, y0, reliefScale, maxEdge: 0.22 };

  const guitarTilt = -0.34; // ~ -19.5 deg stylish diagonal across the blood jet

  // --- UPPER SHATTERED HALF (pushed slightly up-left & rotated away from impact) ---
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
  addWrappedMesh(group, upperBodyGeo, [materials.guitarTop, materials.guitarMahogany], wrapOpts);

  // Upper half of dark acoustic soundhole ring
  const upperHole = new THREE.Shape();
  upperHole.absarc(0, 0.36, 0.34, 0.05, Math.PI - 0.05, false);
  upperHole.lineTo(-0.15, 0.26);
  upperHole.lineTo(0.18, 0.3);
  upperHole.closePath();
  const upperHoleGeo = new THREE.ExtrudeGeometry(upperHole, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  upperHoleGeo.translate(0, 0, 0.38);
  transformLocalRelief(upperHoleGeo, upperShift);
  addWrappedMesh(group, upperHoleGeo, materials.guitarDark, wrapOpts);

  // Cream pickguard shard beside soundhole
  const guardShape = new THREE.Shape();
  guardShape.moveTo(0.32, 0.08);
  guardShape.quadraticCurveTo(0.7, 0.14, 0.68, 0.58);
  guardShape.quadraticCurveTo(0.45, 0.62, 0.32, 0.34);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0, 0.39);
  transformLocalRelief(guardGeo, upperShift);
  addWrappedMesh(group, guardGeo, materials.guitarCream, wrapOpts);

  // Slender ceramic guitar neck + rosewood fretboard (proportioned cleanly below mug rim)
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
  addWrappedMesh(group, neckGeo, [materials.guitarDark, materials.guitarMahogany], wrapOpts);

  // Sculpted ceramic headstock
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.17, 2.74);
  headShape.lineTo(0.17, 2.74);
  headShape.lineTo(0.32, 2.94);
  headShape.lineTo(0.28, 3.5);
  headShape.quadraticCurveTo(0, 3.6, -0.28, 3.5);
  headShape.lineTo(-0.32, 2.94);
  headShape.closePath();
  const headGeo = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  headGeo.translate(0, 0, 0.09);
  transformLocalRelief(headGeo, upperShift);
  addWrappedMesh(group, headGeo, materials.guitarMahogany, wrapOpts);

  // Metallic fret bars along neck + 6 tuning pegs on headstock
  for (let f = 0; f < 6; f++) {
    const fy = 1.44 + f * 0.22;
    const fw = THREE.MathUtils.lerp(0.18, 0.145, f / 5);
    const fretGeo = new THREE.BoxGeometry(fw * 2, 0.038, 0.05);
    fretGeo.translate(0, fy, 0.42);
    transformLocalRelief(fretGeo, upperShift);
    addWrappedMesh(group, fretGeo, materials.metal, { ...wrapOpts, subdivide: false });
  }
  for (let p = 0; p < 3; p++) {
    const py = 2.96 + p * 0.19;
    for (const side of [-1, 1]) {
      const pegGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10);
      pegGeo.rotateZ(Math.PI / 2);
      pegGeo.translate(side * 0.36, py, 0.24);
      transformLocalRelief(pegGeo, upperShift);
      addWrappedMesh(group, pegGeo, materials.metal, { ...wrapOpts, subdivide: false });
    }
  }

  // Snapped upper metallic strings ending in dynamic curled breaks at impact edge
  for (let s = 0; s < 4; s++) {
    const sx = -0.11 + s * 0.075;
    const curlX = sx + (s % 2 === 0 ? -0.18 : 0.2);
    const stringPts = [
      [sx, 2.75, 0.45],
      [sx, 1.35, 0.45],
      [sx, 0.25, 0.48],
      [curlX, -0.15, 0.62],
    ];
    const sGeo = buildLocalTube(stringPts, 0.018, 14, 6);
    transformLocalRelief(sGeo, upperShift);
    addWrappedMesh(group, sGeo, materials.metal, wrapOpts);
  }

  // --- LOWER SHATTERED HALF (knocked down-right & tilted) ---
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
  addWrappedMesh(group, lowerBodyGeo, [materials.guitarTop, materials.guitarMahogany], wrapOpts);

  // Dark rosewood bridge + cream ceramic saddle on lower half
  const bridgeGeo = new THREE.BoxGeometry(0.92, 0.24, 0.11);
  bridgeGeo.translate(0, -1.02, 0.45);
  transformLocalRelief(bridgeGeo, lowerShift);
  addWrappedMesh(group, bridgeGeo, materials.guitarDark, { ...wrapOpts, subdivide: false });

  const saddleGeo = new THREE.BoxGeometry(0.68, 0.06, 0.06);
  saddleGeo.translate(0, -0.98, 0.51);
  transformLocalRelief(saddleGeo, lowerShift);
  addWrappedMesh(group, saddleGeo, materials.guitarCream, { ...wrapOpts, subdivide: false });

  // Lower snapped string stubs curling off the bridge
  for (let s = 0; s < 4; s++) {
    const sx = -0.13 + s * 0.085;
    const curlX = sx + (s % 2 === 0 ? 0.16 : -0.16);
    const stub = buildLocalTube(
      [
        [sx, -0.98, 0.52],
        [sx * 0.95, -0.45, 0.52],
        [curlX, 0.02, 0.64],
      ],
      0.018,
      10,
      6
    );
    transformLocalRelief(stub, lowerShift);
    addWrappedMesh(group, stub, materials.metal, wrapOpts);
  }

  // --- FLYING CERAMIC WOOD SPLINTERS BLASTING FORWARD (+u) ---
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
    const mat = i % 3 === 0 ? materials.guitarCream : materials.guitarTop;
    addWrappedMesh(group, sGeo, [mat, materials.guitarMahogany], wrapOpts);
  }

  return group;
}

/**
 * 4. SLICED FACE-DOWN YU-GI-OH! CARD IN 3D CERAMIC RELIEF (theta0 = 256 deg, y0 = -0.18)
 */
function buildSlicedCardLayer(materials, reliefScale) {
  const group = new THREE.Group();
  group.name = 'choso-card';
  const theta0 = THREE.MathUtils.degToRad(256);
  const y0 = -0.18;
  const wrapOpts = { theta0, y0, reliefScale, maxEdge: 0.2 };

  const W = 3.05;
  const H = 4.44;
  const halfW = W / 2;
  const halfH = H / 2;
  const cutSlope = -0.22; // Slight diagonal slice matching the blood path
  const cutLeftY = -halfW * cutSlope;
  const cutRightY = halfW * cutSlope;

  // Build Upper Halves & Lower Halves BEFORE transform so front-face UVs map identically to full card!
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
  transformLocalRelief(topGeo, { rotZ: -0.16 + 0.08, tx: -0.12, ty: 0.34, tz: 0.04 });
  addWrappedMesh(group, topGeo, [materials.yugiohFront, materials.cardEdge], wrapOpts);

  const bottomGeo = new THREE.ExtrudeGeometry(bottomShape, cardExtrudeOpts);
  normalizeExtrudeFrontUVs(bottomGeo, -halfW, halfW, -halfH, halfH);
  transformLocalRelief(bottomGeo, { rotZ: -0.16 - 0.07, tx: 0.14, ty: -0.34, tz: 0.0 });
  addWrappedMesh(group, bottomGeo, [materials.yugiohFront, materials.cardEdge], wrapOpts);

  // Thin glossy crimson blood glaze along the two severed card edges
  const topCutRim = buildLocalTube(
    [
      [-halfW, cutLeftY, 0.29],
      [0, 0, 0.3],
      [halfW, cutRightY, 0.29],
    ],
    0.04,
    12,
    8
  );
  transformLocalRelief(topCutRim, { rotZ: -0.16 + 0.08, tx: -0.12, ty: 0.34, tz: 0.04 });
  addWrappedMesh(group, topCutRim, materials.bloodHighlight, wrapOpts);

  const bottomCutRim = buildLocalTube(
    [
      [-halfW, cutLeftY, 0.29],
      [0, 0, 0.3],
      [halfW, cutRightY, 0.29],
    ],
    0.04,
    12,
    8
  );
  transformLocalRelief(bottomCutRim, { rotZ: -0.16 - 0.07, tx: 0.14, ty: -0.34, tz: 0.0 });
  addWrappedMesh(group, bottomCutRim, materials.bloodHighlight, wrapOpts);

  return group;
}

/**
 * Creates the full sculpted Choso Piercing Blood mug relief design.
 */
export function createChosoDesign({ finish = 'glossy', reliefScale = 1.0 } = {}) {
  const group = new THREE.Group();
  group.name = 'design-choso';

  const { colorMap: yugiohMap, bumpMap: yugiohBump } = createYugiohCardBackTextures();

  const materials = {
    cuff: createCeramicMaterial({ color: '#272233', finish, roughnessDelta: 0.08 }),
    cuffTrim: createCeramicMaterial({ color: '#3E364E', finish, roughnessDelta: 0.06 }),
    skin: createCeramicMaterial({ color: '#E8C3A7', finish }),
    skinShadow: createCeramicMaterial({ color: '#D3A688', finish }),
    blood: createCeramicMaterial({
      color: '#8E0818',
      finish,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      emissive: '#220206',
      emissiveIntensity: 0.35,
    }),
    bloodHighlight: createCeramicMaterial({
      color: '#B81024',
      finish,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      emissive: '#2E0308',
      emissiveIntensity: 0.4,
    }),
    guitarTop: createCeramicMaterial({ color: '#CD853F', finish }),
    guitarMahogany: createCeramicMaterial({ color: '#5E2B15', finish }),
    guitarDark: createCeramicMaterial({ color: '#26150E', finish, roughnessDelta: 0.08 }),
    guitarCream: createCeramicMaterial({ color: '#F0E6D6', finish }),
    metal: createCeramicMaterial({
      color: '#D8DDE6',
      finish,
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 0.4,
    }),
    yugiohFront: createCeramicMaterial({
      color: '#FFFFFF',
      map: yugiohMap,
      bumpMap: yugiohBump,
      bumpScale: 0.04,
      finish,
    }),
    cardEdge: createCeramicMaterial({ color: '#C6A37C', finish, roughnessDelta: 0.14 }),
  };

  const hands = buildChosoHandsLayer(materials, reliefScale);
  const blood = buildBloodStreamLayer(materials, reliefScale);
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
