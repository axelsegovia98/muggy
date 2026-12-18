import * as THREE from 'three';
import {
  MUG_R_OUT,
  createCeramicMaterial,
  applyFinishToMaterial,
  wrapGeometryToCylinder,
  updateReliefScale,
  disposeObjectTree,
} from '../three/cylindricalWrap.js';

/**
 * Secondary relief design ("Ondas de Taller") showcasing the reusable cylindrical relief engine:
 * sculpted undulating stoneware glaze ribbons and raised ceramic medallions wrapping the mug.
 */
export function createRippleDesign({ finish = 'glossy', reliefScale = 1.0 } = {}) {
  const group = new THREE.Group();
  group.name = 'design-ripple';

  const bandMatA = createCeramicMaterial({ color: '#2F4D5C', finish });
  const bandMatB = createCeramicMaterial({ color: '#D48158', finish });
  const dotMat = createCeramicMaterial({ color: '#E8D9C5', finish });

  const buildWaveRibbon = (baseY, amp, freq, halfWidth, mat) => {
    const steps = 132;
    const radialSegs = 10;
    const positions = [];
    const indices = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const deg = THREE.MathUtils.lerp(22, 338, t);
      const u = THREE.MathUtils.degToRad(deg) * MUG_R_OUT;
      const cy = baseY + Math.sin(t * Math.PI * 2 * freq) * amp;
      const taper = t < 0.05 ? t / 0.05 : t > 0.95 ? (1 - t) / 0.05 : 1;

      for (let j = 0; j <= radialSegs; j++) {
        const phi = (j / radialSegs) * Math.PI * 2;
        const pv = cy + halfWidth * taper * Math.sin(phi);
        const pw = Math.max(0, 0.22 * taper + 0.16 * taper * Math.cos(phi));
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
        indices.push(a, b, d, b, c, d);
      }
    }

    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    raw.setIndex(indices);
    const wrapped = wrapGeometryToCylinder(raw, { theta0: 0, y0: 0, reliefScale, subdivide: false });
    raw.dispose();
    const mesh = new THREE.Mesh(wrapped, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  buildWaveRibbon(1.45, 0.55, 3, 0.26, bandMatA);
  buildWaveRibbon(-0.15, 0.65, 3, 0.3, bandMatB);
  buildWaveRibbon(-1.85, 0.45, 3, 0.24, bandMatA);

  for (let i = 0; i < 9; i++) {
    const deg = 40 + i * 35;
    const u = THREE.MathUtils.degToRad(deg) * MUG_R_OUT;
    const v = i % 2 === 0 ? 0.65 : -1.0;
    const dome = new THREE.SphereGeometry(0.24, 16, 12);
    dome.scale(1.1, 1.1, 0.65);
    dome.translate(u, v, 0.18);
    const wrapped = wrapGeometryToCylinder(dome, { theta0: 0, y0: 0, reliefScale, subdivide: false });
    dome.dispose();
    const mesh = new THREE.Mesh(wrapped, dotMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return {
    group,
    layers: null,
    setReliefScale(nextScale) {
      updateReliefScale(group, nextScale);
    },
    setFinish(nextFinish) {
      applyFinishToMaterial(bandMatA, nextFinish);
      applyFinishToMaterial(bandMatB, nextFinish);
      applyFinishToMaterial(dotMat, nextFinish);
    },
    dispose() {
      disposeObjectTree(group);
    },
  };
}
