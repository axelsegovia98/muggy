import * as THREE from 'three';
import {
  MUG_R_OUT,
  MUG_R_IN,
  MUG_HEIGHT,
  createCeramicMaterial,
  applyFinishToMaterial,
} from './cylindricalWrap.js';

/**
 * Builds the stoneware mug body (LatheGeometry with foot ring and rounded rim)
 * plus an ergonomic oval-section handle centered at theta = 0 (+X side).
 */
export function createMugBase({ color = '#EFE9DF', finish = 'glossy' } = {}) {
  const group = new THREE.Group();
  group.name = 'mug-base';

  const halfH = MUG_HEIGHT / 2;
  const profile = [
    new THREE.Vector2(0.0, -halfH + 0.16),
    new THREE.Vector2(2.75, -halfH + 0.16),
    new THREE.Vector2(2.92, -halfH + 0.04),
    new THREE.Vector2(3.15, -halfH),
    new THREE.Vector2(3.58, -halfH),
    new THREE.Vector2(3.74, -halfH + 0.07),
    new THREE.Vector2(3.96, -halfH + 0.24),
    new THREE.Vector2(MUG_R_OUT - 0.04, -halfH + 0.44),
    new THREE.Vector2(MUG_R_OUT, -halfH + 0.65),
    new THREE.Vector2(MUG_R_OUT, halfH - 0.34),
    new THREE.Vector2(MUG_R_OUT - 0.04, halfH - 0.12),
    new THREE.Vector2(MUG_R_OUT - 0.14, halfH - 0.02),
    new THREE.Vector2((MUG_R_OUT + MUG_R_IN) * 0.5, halfH + 0.03),
    new THREE.Vector2(MUG_R_IN + 0.11, halfH - 0.02),
    new THREE.Vector2(MUG_R_IN + 0.02, halfH - 0.14),
    new THREE.Vector2(MUG_R_IN, halfH - 0.34),
    new THREE.Vector2(MUG_R_IN, -halfH + 0.95),
    new THREE.Vector2(MUG_R_IN - 0.18, -halfH + 0.65),
    new THREE.Vector2(MUG_R_IN - 0.55, -halfH + 0.52),
    new THREE.Vector2(0.0, -halfH + 0.5),
  ];

  const bodyGeo = new THREE.LatheGeometry(profile, 96);
  bodyGeo.computeVertexNormals();

  const bodyMaterial = createCeramicMaterial({ color, finish });
  const footMaterial = createCeramicMaterial({
    color: '#CFC5B6',
    finish: 'matte',
    roughness: 0.88,
    clearcoat: 0.0,
  });

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMaterial);
  bodyMesh.name = 'mug-body';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Subtle unglazed stoneware base ring visible when tilting the mug upward
  const footRingGeo = new THREE.RingGeometry(3.12, 3.6, 64);
  footRingGeo.rotateX(Math.PI / 2);
  const footRingMesh = new THREE.Mesh(footRingGeo, footMaterial);
  footRingMesh.position.y = -halfH - 0.002;
  group.add(footRingMesh);

  // Ergonomic ceramic handle at +X (theta = 0)
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(MUG_R_OUT - 0.25, 2.75, 0),
    new THREE.Vector3(MUG_R_OUT + 1.55, 2.95, 0),
    new THREE.Vector3(MUG_R_OUT + 2.85, 1.95, 0),
    new THREE.Vector3(MUG_R_OUT + 3.02, -0.05, 0),
    new THREE.Vector3(MUG_R_OUT + 2.48, -2.02, 0),
    new THREE.Vector3(MUG_R_OUT + 1.25, -2.78, 0),
    new THREE.Vector3(MUG_R_OUT - 0.25, -2.7, 0),
  ]);

  const handleGeo = new THREE.TubeGeometry(handleCurve, 56, 0.46, 24, false);
  // Flatten cross-section subtly along Z for a real ceramic strap handle feel
  const hPos = handleGeo.getAttribute('position');
  for (let i = 0; i < hPos.count; i++) {
    hPos.setZ(i, hPos.getZ(i) * 1.48);
  }
  hPos.needsUpdate = true;
  handleGeo.computeVertexNormals();

  const handleMesh = new THREE.Mesh(handleGeo, bodyMaterial);
  handleMesh.name = 'mug-handle';
  handleMesh.castShadow = true;
  handleMesh.receiveShadow = true;
  group.add(handleMesh);

  // Small flared ceramic join collars where handle merges into wall
  for (const [yJoin, tilt] of [
    [2.75, -0.14],
    [-2.7, 0.14],
  ]) {
    const collarGeo = new THREE.CylinderGeometry(0.56, 0.72, 0.42, 24);
    collarGeo.rotateZ(-Math.PI / 2 + tilt);
    collarGeo.scale(1, 1.0, 1.38);
    const collar = new THREE.Mesh(collarGeo, bodyMaterial);
    collar.position.set(MUG_R_OUT + 0.04, yJoin, 0);
    collar.castShadow = true;
    collar.receiveShadow = true;
    group.add(collar);
  }

  return {
    group,
    bodyMesh,
    handleMesh,
    setColor(hex) {
      bodyMaterial.color.set(hex);
    },
    setFinish(nextFinish) {
      applyFinishToMaterial(bodyMaterial, nextFinish);
    },
  };
}
